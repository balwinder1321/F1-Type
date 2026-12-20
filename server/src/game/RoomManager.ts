import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  applyCharacterInput,
  calculateAccuracy,
  calculateWpm,
  createInitialRacerSimState,
  getCityById,
  PHYSICS_CONSTANTS,
  stepRacerPhysics,
  tryActivateBoost,
  type CityId,
  type PlayerProfile,
  type RaceFinishedPayload,
  type RacePlayerResult,
  type RacerPublicState,
  type RacerSimState,
  type RoomPublicSnapshot,
  type RoomStatus,
  type WsServerMessage
} from '@formula-typing/shared';
import { config } from '../config.js';
import type { PlayerRepository } from '../db/repository.js';
import type { RedisCoordinator } from '../scaling/redisCoordinator.js';
import { getRaceSentenceSequence } from '../services/sentenceService.js';

interface InternalRacer {
  playerId: string;
  profile: PlayerProfile;
  ws: WebSocket | null;
  reconnectToken: string;
  lane: number;
  ready: boolean;
  connected: boolean;
  sim: RacerSimState;
  sentences: string[];
  sentenceIndex: number;
  charIndex: number;
  recentKeyTimes: number[];
  cheatFlags: number;
  disconnectTimer: NodeJS.Timeout | null;
}

interface InternalRoom {
  roomId: string;
  roomCode: string | null;
  isPrivate: boolean;
  cityId: CityId;
  status: RoomStatus;
  hostPlayerId: string;
  maxPlayers: number;
  countdownRemainingMs: number;
  raceStartedAt: number | null;
  raceElapsedMs: number;
  raceDurationMs: number;
  targetDistance: number;
  racers: Map<string, InternalRacer>;
  tickTimer: NodeJS.Timeout | null;
  lastTickAt: number;
  createdAt: number;
}

export interface ClientSession {
  ws: WebSocket;
  player: PlayerProfile | null;
  roomId: string | null;
  reconnectToken: string | null;
  isAlive: boolean;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private codeToRoomId = new Map<string, string>();
  private reconnectIndex = new Map<string, { roomId: string; playerId: string }>();
  private repo: PlayerRepository;
  private coordinator: RedisCoordinator;

  constructor(repo: PlayerRepository, coordinator: RedisCoordinator) {
    this.repo = repo;
    this.coordinator = coordinator;
  }

  getStats() {
    let connectedPlayers = 0;
    for (const room of this.rooms.values()) {
      for (const r of room.racers.values()) {
        if (r.connected) connectedPlayers++;
      }
    }
    return {
      activeRooms: this.rooms.size,
      connectedRacers: connectedPlayers
    };
  }

  listPublicOpenRooms(): RoomPublicSnapshot[] {
    const out: RoomPublicSnapshot[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && room.status === 'waiting' && room.racers.size < room.maxPlayers) {
        out.push(this.toPublicSnapshot(room));
      }
    }
    return out;
  }

  private send(ws: WebSocket | null, msg: WsServerMessage): void {
    if (!ws || ws.readyState !== 1) return;
    ws.send(JSON.stringify(msg));
  }

  private broadcast(room: InternalRoom, msg: WsServerMessage): void {
    const encoded = JSON.stringify(msg);
    for (const racer of room.racers.values()) {
      if (racer.ws && racer.ws.readyState === 1) {
        racer.ws.send(encoded);
      }
    }
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      if (!this.codeToRoomId.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private computePositions(room: InternalRoom): RacerPublicState[] {
    const list = Array.from(room.racers.values());
    list.sort((a, b) => {
      if (a.sim.finished && b.sim.finished) {
        return (a.sim.finishTimeMs ?? 0) - (b.sim.finishTimeMs ?? 0);
      }
      if (a.sim.finished) return -1;
      if (b.sim.finished) return 1;
      return b.sim.distance - a.sim.distance;
    });

    return list.map((r, idx) => ({
      playerId: r.playerId,
      displayName: r.profile.displayName,
      car: r.profile.car,
      upgrades: r.profile.upgrades,
      lane: r.lane,
      distance: Number(r.sim.distance.toFixed(2)),
      progress: Number(
        Math.min(100, (r.sim.distance / room.targetDistance) * 100).toFixed(1)
      ),
      speed: Number(r.sim.speed.toFixed(1)),
      wpm: calculateWpm(r.sim.correctChars, room.raceElapsedMs),
      accuracy: calculateAccuracy(r.sim.correctChars, r.sim.totalChars),
      boostMeter: Math.round(r.sim.boostMeter),
      boostActive: r.sim.boostActive,
      combo: r.sim.combo,
      finished: r.sim.finished,
      finishTimeMs: r.sim.finishTimeMs,
      position: idx + 1,
      connected: r.connected,
      ready: r.ready
    }));
  }

  private toPublicSnapshot(room: InternalRoom): RoomPublicSnapshot {
    return {
      roomId: room.roomId,
      roomCode: room.roomCode,
      isPrivate: room.isPrivate,
      cityId: room.cityId,
      status: room.status,
      hostPlayerId: room.hostPlayerId,
      maxPlayers: room.maxPlayers,
      countdownRemainingMs: Math.max(0, Math.round(room.countdownRemainingMs)),
      raceElapsedMs: Math.round(room.raceElapsedMs),
      raceDurationMs: room.raceDurationMs,
      racers: this.computePositions(room)
    };
  }

  private assertCityUnlocked(profile: PlayerProfile, cityId: CityId): void {
    const progress = profile.cityProgress[cityId];
    if (cityId !== 'miami' && !progress?.unlocked) {
      throw new Error(`City "${getCityById(cityId).name}" is locked. Win 3 races in the previous city to unlock it.`);
    }
  }

  async tryReconnect(
    session: ClientSession,
    player: PlayerProfile,
    reconnectToken?: string
  ): Promise<boolean> {
    if (!reconnectToken) return false;
    const entry = this.reconnectIndex.get(reconnectToken);
    if (!entry || entry.playerId !== player.id) return false;

    const room = this.rooms.get(entry.roomId);
    if (!room || room.status === 'finished') {
      this.reconnectIndex.delete(reconnectToken);
      return false;
    }

    const racer = room.racers.get(player.id);
    if (!racer) return false;

    if (racer.disconnectTimer) {
      clearTimeout(racer.disconnectTimer);
      racer.disconnectTimer = null;
    }

    racer.ws = session.ws;
    racer.connected = true;
    racer.profile = player;
    session.roomId = room.roomId;
    session.reconnectToken = racer.reconnectToken;

    this.send(session.ws, {
      type: 'room_joined',
      room: this.toPublicSnapshot(room),
      reconnectToken: racer.reconnectToken
    });

    if (room.status === 'countdown' || room.status === 'racing') {
      this.send(session.ws, {
        type: 'sentence_batch',
        startIndex: racer.sentenceIndex,
        sentences: racer.sentences.slice(racer.sentenceIndex)
      });
    }

    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
    return true;
  }

  async createRoom(
    session: ClientSession,
    cityId: CityId,
    isPrivate: boolean,
    maxPlayers = config.maxPlayersPerRoom
  ): Promise<void> {
    if (!session.player) throw new Error('Not authenticated');
    this.assertCityUnlocked(session.player, cityId);

    if (session.roomId) {
      await this.leaveRoom(session);
    }

    const city = getCityById(cityId);
    const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
    const roomCode = this.generateRoomCode();

    const room: InternalRoom = {
      roomId,
      roomCode,
      isPrivate,
      cityId,
      status: 'waiting',
      hostPlayerId: session.player.id,
      maxPlayers: Math.max(2, Math.min(6, maxPlayers)),
      countdownRemainingMs: 0,
      raceStartedAt: null,
      raceElapsedMs: 0,
      raceDurationMs: city.raceDurationSec * 1000,
      targetDistance: city.targetDistance,
      racers: new Map(),
      tickTimer: null,
      lastTickAt: Date.now(),
      createdAt: Date.now()
    };

    this.rooms.set(roomId, room);
    this.codeToRoomId.set(roomCode, roomId);

    await this.addRacerToRoom(room, session, true);
    await this.syncRoomDirectory(room);
  }

  async matchmake(session: ClientSession, cityId: CityId): Promise<void> {
    if (!session.player) throw new Error('Not authenticated');
    this.assertCityUnlocked(session.player, cityId);

    if (session.roomId) {
      await this.leaveRoom(session);
    }

    // Find an open public room for the requested city
    let targetRoom: InternalRoom | null = null;
    for (const room of this.rooms.values()) {
      if (
        !room.isPrivate &&
        room.cityId === cityId &&
        room.status === 'waiting' &&
        room.racers.size < room.maxPlayers
      ) {
        targetRoom = room;
        break;
      }
    }

    if (!targetRoom) {
      await this.createRoom(session, cityId, false, config.maxPlayersPerRoom);
      return;
    }

    await this.addRacerToRoom(targetRoom, session, false);
    await this.syncRoomDirectory(targetRoom);
  }

  async joinRoomByCode(session: ClientSession, rawCode: string): Promise<void> {
    if (!session.player) throw new Error('Not authenticated');
    const code = rawCode.trim().toUpperCase();
    const roomId = this.codeToRoomId.get(code);
    if (!roomId) throw new Error(`Room code "${code}" was not found.`);

    const room = this.rooms.get(roomId);
    if (!room) throw new Error(`Room "${code}" is no longer active.`);
    if (room.status !== 'waiting') throw new Error('That race has already started.');
    if (room.racers.size >= room.maxPlayers) throw new Error('That room is full.');

    this.assertCityUnlocked(session.player, room.cityId);

    if (session.roomId) {
      await this.leaveRoom(session);
    }

    await this.addRacerToRoom(room, session, false);
    await this.syncRoomDirectory(room);
  }

  private async addRacerToRoom(
    room: InternalRoom,
    session: ClientSession,
    ready: boolean
  ): Promise<void> {
    const player = session.player!;
    const usedLanes = new Set(Array.from(room.racers.values()).map((r) => r.lane));
    let lane = 0;
    while (usedLanes.has(lane)) lane++;

    const reconnectToken = crypto.randomBytes(16).toString('hex');
    const racer: InternalRacer = {
      playerId: player.id,
      profile: player,
      ws: session.ws,
      reconnectToken,
      lane,
      ready,
      connected: true,
      sim: createInitialRacerSimState(),
      sentences: [],
      sentenceIndex: 0,
      charIndex: 0,
      recentKeyTimes: [],
      cheatFlags: 0,
      disconnectTimer: null
    };

    room.racers.set(player.id, racer);
    this.reconnectIndex.set(reconnectToken, { roomId: room.roomId, playerId: player.id });
    session.roomId = room.roomId;
    session.reconnectToken = reconnectToken;

    this.send(session.ws, {
      type: 'room_joined',
      room: this.toPublicSnapshot(room),
      reconnectToken
    });
    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });

    // Auto-start countdown in public matchmaking once >= 2 players are in room and ready
    if (!room.isPrivate && room.racers.size >= 2 && room.status === 'waiting') {
      const allReady = Array.from(room.racers.values()).every((r) => r.ready);
      if (allReady) {
        await this.beginCountdown(room);
      }
    }
  }

  async setReady(session: ClientSession, ready: boolean): Promise<void> {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    if (!room || room.status !== 'waiting') return;

    const racer = room.racers.get(session.player.id);
    if (!racer) return;
    racer.ready = ready;

    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });

    if (room.racers.size >= 2 && Array.from(room.racers.values()).every((r) => r.ready)) {
      await this.beginCountdown(room);
    }
  }

  async startRaceRequest(session: ClientSession): Promise<void> {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    if (!room || room.status !== 'waiting') return;

    if (room.hostPlayerId !== session.player.id) {
      throw new Error('Only the room host can manually start the race.');
    }

    await this.beginCountdown(room);
  }

  private async beginCountdown(room: InternalRoom): Promise<void> {
    if (room.status !== 'waiting') return;
    room.status = 'countdown';
    room.countdownRemainingMs = 3500;
    room.raceElapsedMs = 0;

    // Issue independent randomized sentence sequences per racer
    await Promise.all(
      Array.from(room.racers.values()).map(async (racer) => {
        racer.sim = createInitialRacerSimState();
        racer.sentenceIndex = 0;
        racer.charIndex = 0;
        racer.recentKeyTimes = [];
        racer.cheatFlags = 0;
        racer.sentences = await getRaceSentenceSequence(room.cityId, 18);
        this.send(racer.ws, {
          type: 'sentence_batch',
          startIndex: 0,
          sentences: racer.sentences
        });
      })
    );

    room.lastTickAt = Date.now();
    room.tickTimer = setInterval(() => {
      void this.tickRoom(room);
    }, 50);

    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
    await this.syncRoomDirectory(room);
  }

  async handleTypeChar(
    session: ClientSession,
    payload: { sentenceIndex: number; charIndex: number; char: string }
  ): Promise<void> {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    if (!room || room.status !== 'racing') return;

    const racer = room.racers.get(session.player.id);
    if (!racer || racer.sim.finished) return;

    // Anti-cheat 1: Single printable character enforcement (no pasted blocks)
    if (typeof payload.char !== 'string' || payload.char.length !== 1) {
      racer.cheatFlags++;
      this.send(racer.ws, {
        type: 'type_ack',
        sentenceIndex: racer.sentenceIndex,
        charIndex: racer.charIndex,
        correct: false,
        speed: racer.sim.speed,
        boostMeter: racer.sim.boostMeter,
        combo: racer.sim.combo,
        wpm: calculateWpm(racer.sim.correctChars, room.raceElapsedMs),
        accuracy: calculateAccuracy(racer.sim.correctChars, racer.sim.totalChars),
        rejectedReason: 'Paste or multi-character input is disabled.'
      });
      return;
    }

    // Anti-cheat 2: Cursor sync validation
    if (payload.sentenceIndex !== racer.sentenceIndex || payload.charIndex !== racer.charIndex) {
      return;
    }

    // Anti-cheat 3: Sliding-window human cadence check
    const now = Date.now();
    racer.recentKeyTimes.push(now);
    if (racer.recentKeyTimes.length > 12) {
      racer.recentKeyTimes.shift();
    }
    if (racer.recentKeyTimes.length === 12) {
      const spanMs = now - racer.recentKeyTimes[0];
      const cps = (11 * 1000) / Math.max(1, spanMs);
      const intervals: number[] = [];
      for (let i = 1; i < racer.recentKeyTimes.length; i++) {
        intervals.push(racer.recentKeyTimes[i] - racer.recentKeyTimes[i - 1]);
      }
      const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const variance =
        intervals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / intervals.length;
      const stdDev = Math.sqrt(variance);

      if (cps > PHYSICS_CONSTANTS.MAX_SUSTAINED_BURST_CPS || (mean < 240 && stdDev < 1.5)) {
        racer.cheatFlags++;
        this.send(racer.ws, {
          type: 'type_ack',
          sentenceIndex: racer.sentenceIndex,
          charIndex: racer.charIndex,
          correct: false,
          speed: racer.sim.speed,
          boostMeter: racer.sim.boostMeter,
          combo: racer.sim.combo,
          wpm: calculateWpm(racer.sim.correctChars, room.raceElapsedMs),
          accuracy: calculateAccuracy(racer.sim.correctChars, racer.sim.totalChars),
          rejectedReason:
            cps > PHYSICS_CONSTANTS.MAX_SUSTAINED_BURST_CPS
              ? 'Automated typing burst detected.'
              : 'Robotic fixed-interval input detected.'
        });
        return;
      }
    }

    const activeSentence = racer.sentences[racer.sentenceIndex];
    if (!activeSentence) return;

    const expectedChar = activeSentence[racer.charIndex];
    const isCorrect = payload.char === expectedChar;

    applyCharacterInput(racer.sim, isCorrect, racer.profile.upgrades, room.raceElapsedMs);

    if (isCorrect) {
      racer.charIndex += 1;
      if (racer.charIndex >= activeSentence.length) {
        racer.sentenceIndex += 1;
        racer.charIndex = 0;

        // Top up sentence buffer dynamically if racer is blazing fast
        if (racer.sentenceIndex >= racer.sentences.length - 4) {
          const more = await getRaceSentenceSequence(room.cityId, 10);
          const startIndex = racer.sentences.length;
          racer.sentences.push(...more);
          this.send(racer.ws, {
            type: 'sentence_batch',
            startIndex,
            sentences: more
          });
        }
      }
    }

    this.send(racer.ws, {
      type: 'type_ack',
      sentenceIndex: racer.sentenceIndex,
      charIndex: racer.charIndex,
      correct: isCorrect,
      speed: Number(racer.sim.speed.toFixed(1)),
      boostMeter: Math.round(racer.sim.boostMeter),
      combo: racer.sim.combo,
      wpm: calculateWpm(racer.sim.correctChars, room.raceElapsedMs),
      accuracy: calculateAccuracy(racer.sim.correctChars, racer.sim.totalChars)
    });
  }

  handleActivateBoost(session: ClientSession): void {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    if (!room || room.status !== 'racing') return;

    const racer = room.racers.get(session.player.id);
    if (!racer) return;

    tryActivateBoost(racer.sim, racer.profile.upgrades);
  }

  private async tickRoom(room: InternalRoom): Promise<void> {
    const now = Date.now();
    const dtMs = Math.min(200, Math.max(10, now - room.lastTickAt));
    room.lastTickAt = now;

    if (room.status === 'countdown') {
      room.countdownRemainingMs -= dtMs;
      if (room.countdownRemainingMs <= 0) {
        room.countdownRemainingMs = 0;
        room.status = 'racing';
        room.raceStartedAt = now;
        room.raceElapsedMs = 0;
      }
      this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
      return;
    }

    if (room.status === 'racing') {
      room.raceElapsedMs = now - (room.raceStartedAt ?? now);

      let allFinished = true;
      for (const racer of room.racers.values()) {
        stepRacerPhysics(
          racer.sim,
          dtMs,
          room.targetDistance,
          room.raceElapsedMs,
          racer.profile.upgrades
        );
        if (!racer.sim.finished && racer.connected) {
          allFinished = false;
        }
      }

      if (allFinished || room.raceElapsedMs >= room.raceDurationMs) {
        await this.finishRace(room);
        return;
      }

      this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
    }
  }

  private async finishRace(room: InternalRoom): Promise<void> {
    if (room.status === 'finished') return;
    room.status = 'finished';
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }

    const city = getCityById(room.cityId);
    const ranked = this.computePositions(room);
    const isCompetitivePvp = room.racers.size >= 2;
    const results: RacePlayerResult[] = [];
    const updatedProfiles = new Map<string, PlayerProfile>();

    for (const r of ranked) {
      const racer = room.racers.get(r.playerId);
      if (!racer) continue;

      const won = isCompetitivePvp && r.position === 1;
      const podiumBonus = r.position === 1 ? 1 : r.position === 2 ? 0.72 : r.position === 3 ? 0.55 : 0.4;
      const coinsEarned = won
        ? city.rewardCoinsWin
        : Math.max(city.rewardCoinsParticipation, Math.round(city.rewardCoinsWin * podiumBonus * 0.6));
      const xpEarned = won
        ? city.rewardXpWin
        : Math.max(city.rewardXpParticipation, Math.round(city.rewardXpWin * podiumBonus * 0.65));

      let cityUnlocked: CityId | null = null;
      try {
        const persisted = await this.repo.recordRaceFinish({
          playerId: racer.playerId,
          roomId: room.roomId,
          cityId: room.cityId,
          position: r.position,
          wpm: r.wpm,
          accuracy: r.accuracy,
          distance: r.distance,
          finishTimeMs: r.finishTimeMs,
          won,
          coinsEarned,
          xpEarned
        });
        updatedProfiles.set(racer.playerId, persisted.profile);
        cityUnlocked = persisted.cityUnlocked;
      } catch (err) {
        console.error('[Room] Failed to persist race finish:', err);
      }

      results.push({
        playerId: r.playerId,
        displayName: r.displayName,
        position: r.position,
        wpm: r.wpm,
        accuracy: r.accuracy,
        progress: r.progress,
        distance: r.distance,
        finishTimeMs: r.finishTimeMs,
        coinsEarned,
        xpEarned,
        cityUnlocked
      });
    }

    const payload: RaceFinishedPayload = {
      roomId: room.roomId,
      cityId: room.cityId,
      results
    };

    for (const racer of room.racers.values()) {
      this.reconnectIndex.delete(racer.reconnectToken);
      this.send(racer.ws, {
        type: 'race_finished',
        payload,
        updatedProfile: updatedProfiles.get(racer.playerId)
      });
    }

    await this.coordinator.unregisterRoom(room.roomId, room.roomCode);
    if (room.roomCode) this.codeToRoomId.delete(room.roomCode);
    this.rooms.delete(room.roomId);
  }

  async leaveRoom(session: ClientSession): Promise<void> {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    session.roomId = null;

    if (!room) return;
    const racer = room.racers.get(session.player.id);
    if (racer) {
      if (racer.disconnectTimer) clearTimeout(racer.disconnectTimer);
      this.reconnectIndex.delete(racer.reconnectToken);
      room.racers.delete(session.player.id);
    }

    this.send(session.ws, { type: 'room_left' });

    if (room.racers.size === 0) {
      await this.cleanupRoom(room);
      return;
    }

    if (room.hostPlayerId === session.player.id) {
      const nextHost = room.racers.values().next().value;
      if (nextHost) room.hostPlayerId = nextHost.playerId;
    }

    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
    await this.syncRoomDirectory(room);
  }

  handleDisconnect(session: ClientSession): void {
    if (!session.player || !session.roomId) return;
    const room = this.rooms.get(session.roomId);
    if (!room) return;

    const racer = room.racers.get(session.player.id);
    if (!racer) return;

    racer.connected = false;
    racer.ws = null;

    if (room.status === 'waiting') {
      // Remove immediately in waiting lobby if no active race
      void this.leaveRoom(session);
      return;
    }

    // 30-second disconnect recovery window mid-race
    racer.disconnectTimer = setTimeout(() => {
      if (!racer.connected) {
        this.reconnectIndex.delete(racer.reconnectToken);
        room.racers.delete(racer.playerId);
        if (room.racers.size === 0) {
          void this.cleanupRoom(room);
        } else {
          this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
        }
      }
    }, 30000);

    this.broadcast(room, { type: 'room_state', room: this.toPublicSnapshot(room) });
  }

  private async cleanupRoom(room: InternalRoom): Promise<void> {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
    for (const racer of room.racers.values()) {
      if (racer.disconnectTimer) clearTimeout(racer.disconnectTimer);
      this.reconnectIndex.delete(racer.reconnectToken);
    }
    if (room.roomCode) this.codeToRoomId.delete(room.roomCode);
    this.rooms.delete(room.roomId);
    await this.coordinator.unregisterRoom(room.roomId, room.roomCode);
  }

  private async syncRoomDirectory(room: InternalRoom): Promise<void> {
    await this.coordinator.registerRoom({
      roomId: room.roomId,
      roomCode: room.roomCode,
      cityId: room.cityId,
      nodeId: config.nodeId,
      playerCount: room.racers.size,
      maxPlayers: room.maxPlayers,
      status: room.status
    });
  }
}
