import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Flag,
  Globe,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  Wifi
} from 'lucide-react';
import {
  CITIES,
  getCityById,
  type CityId,
  type PlayerProfile,
  type RaceFinishedPayload,
  type RoomPublicSnapshot,
  type WsServerMessage
} from '@formula-typing/shared';
import { soundEngine } from '../audio/soundEngine';
import { RaceTrackCanvas } from '../phaser/RaceTrackCanvas';
import { apiClient } from '../services/apiClient';
import { raceWs } from '../services/wsClient';
import { TypingConsole } from './TypingConsole';

interface MultiplayerArenaProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

export const MultiplayerArena: React.FC<MultiplayerArenaProps> = ({
  profile,
  onProfileUpdated
}) => {
  const [wsStatus, setWsStatus] = useState(raceWs.status);
  const [selectedCity, setSelectedCity] = useState<CityId>(profile.currentCity || 'miami');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [room, setRoom] = useState<RoomPublicSnapshot | null>(null);
  const [openRooms, setOpenRooms] = useState<RoomPublicSnapshot[]>([]);
  const [sentences, setSentences] = useState<string[]>([]);
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [errorFlash, setErrorFlash] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [antiCheatBanner, setAntiCheatBanner] = useState<string | null>(null);
  const [raceResult, setRaceResult] = useState<RaceFinishedPayload | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const prevStatusRef = useRef<string>('waiting');
  const lastCountdownSecRef = useRef<number>(4);

  const refreshOpenRooms = useCallback(async () => {
    try {
      const res = await apiClient.getOpenRooms();
      setOpenRooms(res.rooms);
    } catch {
      // ignore transient network errors
    }
  }, []);

  const inRoom = Boolean(room);

  useEffect(() => {
    if (inRoom) return;
    void refreshOpenRooms();
    const timer = window.setInterval(() => {
      void refreshOpenRooms();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [inRoom, refreshOpenRooms]);

  useEffect(() => {
    const unsubStatus = raceWs.onStatus((s) => setWsStatus(s));
    const unsubMsg = raceWs.onMessage((msg: WsServerMessage) => {
      switch (msg.type) {
        case 'room_joined':
          setRoom(msg.room);
          setRaceResult(null);
          setErrorBanner(null);
          setSentences([]);
          setSentenceIndex(0);
          setCharIndex(0);
          prevStatusRef.current = msg.room.status;
          break;

        case 'room_state':
          setRoom(msg.room);
          if (msg.room.status === 'countdown') {
            const sec = Math.ceil(msg.room.countdownRemainingMs / 1000);
            if (sec < lastCountdownSecRef.current && sec >= 1) {
              lastCountdownSecRef.current = sec;
              soundEngine.playCountdownBeep(false);
            }
          }
          if (msg.room.status === 'racing') {
            const me = msg.room.racers.find((r) => r.playerId === profile.id);
            if (me) {
              soundEngine.updateEngineSpeed(me.speed, me.boostActive);
            }
          }
          if (prevStatusRef.current !== 'racing' && msg.room.status === 'racing') {
            soundEngine.playCountdownBeep(true);
            lastCountdownSecRef.current = 4;
          }
          prevStatusRef.current = msg.room.status;
          break;

        case 'sentence_batch':
          setSentences((prev) => {
            if (msg.startIndex === 0) return msg.sentences;
            const copy = [...prev];
            msg.sentences.forEach((s, i) => {
              copy[msg.startIndex + i] = s;
            });
            return copy;
          });
          break;

        case 'type_ack':
          setSentenceIndex(msg.sentenceIndex);
          setCharIndex(msg.charIndex);
          if (msg.rejectedReason) {
            setAntiCheatBanner(msg.rejectedReason);
            window.setTimeout(() => setAntiCheatBanner(null), 2500);
          }
          if (!msg.correct) {
            soundEngine.playKeyError();
            setErrorFlash(true);
            window.setTimeout(() => setErrorFlash(false), 180);
          } else {
            soundEngine.playKeyHit(msg.combo);
          }
          break;

        case 'race_finished': {
          setRaceResult(msg.payload);
          if (msg.updatedProfile) {
            onProfileUpdated(msg.updatedProfile);
          }
          const myRes = msg.payload.results.find((r) => r.playerId === profile.id);
          soundEngine.playFinish(myRes?.position === 1);
          break;
        }

        case 'room_left':
          soundEngine.stopEngineLoop();
          setRoom(null);
          setSentences([]);
          setSentenceIndex(0);
          setCharIndex(0);
          void refreshOpenRooms();
          break;

        case 'error':
          setErrorBanner(msg.message);
          window.setTimeout(() => setErrorBanner(null), 4000);
          break;
      }
    });

    return () => {
      unsubStatus();
      unsubMsg();
      soundEngine.stopEngineLoop();
    };
  }, [onProfileUpdated, profile.id, refreshOpenRooms]);

  const handleCharTyped = useCallback(
    (char: string) => {
      if (!room || room.status !== 'racing') return;
      raceWs.send({
        type: 'type_char',
        sentenceIndex,
        charIndex,
        char,
        clientTs: Date.now()
      });
    },
    [room, sentenceIndex, charIndex]
  );

  const handleActivateBoost = useCallback(() => {
    if (!room || room.status !== 'racing') return;
    soundEngine.playBoost();
    raceWs.send({ type: 'activate_boost', clientTs: Date.now() });
  }, [room]);

  const activeCity = useMemo(
    () => getCityById(room?.cityId ?? selectedCity),
    [room?.cityId, selectedCity]
  );

  const localRacer = room?.racers.find((r) => r.playerId === profile.id);

  const copyRoomCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Post-Race Results View
  if (raceResult) {
    const myRes = raceResult.results.find((r) => r.playerId === profile.id);
    const isPvp = raceResult.results.length >= 2;
    return (
      <div className="motorsport-card rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#E10600]/20 p-3 text-[#E10600]">
              <Trophy className="w-8 h-8" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-black text-white">
                RACE RESULTS — P{myRes?.position ?? 1}
              </h2>
              <p className="text-sm text-slate-400">
                {getCityById(raceResult.cityId).name} •{' '}
                {isPvp ? 'Ranked Multiplayer Race' : 'Solo Time Trial (2+ racers needed for PvP Win)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {myRes && (
              <div className="flex items-center gap-3 rounded-lg bg-black/40 border border-white/10 px-4 py-2 text-sm">
                <span className="text-amber-400 font-bold">+{myRes.coinsEarned} Coins</span>
                <span className="text-[#00E5FF] font-bold">+{myRes.xpEarned} XP</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setRaceResult(null);
                setRoom(null);
              }}
              className="racing-btn-primary rounded-lg px-5 py-2.5 font-display text-xs font-bold uppercase text-white cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </div>

        {myRes?.cityUnlocked && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-emerald-300 font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            NEW CIRCUIT UNLOCKED: {getCityById(myRes.cityUnlocked).name.toUpperCase()}!
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                <th className="py-2 pr-4">Pos</th>
                <th className="py-2 pr-4">Racer</th>
                <th className="py-2 pr-4">WPM</th>
                <th className="py-2 pr-4">Accuracy</th>
                <th className="py-2 pr-4">Progress</th>
                <th className="py-2 pr-4">Rewards</th>
              </tr>
            </thead>
            <tbody>
              {raceResult.results.map((r) => (
                <tr
                  key={r.playerId}
                  className={`border-b border-white/5 ${
                    r.playerId === profile.id ? 'bg-[#E10600]/10 font-bold text-white' : 'text-slate-300'
                  }`}
                >
                  <td className="py-3 pr-4 font-display text-[#E10600]">P{r.position}</td>
                  <td className="py-3 pr-4">{r.displayName}</td>
                  <td className="py-3 pr-4 font-mono-code text-[#00E5FF]">{r.wpm}</td>
                  <td className="py-3 pr-4">{r.accuracy}%</td>
                  <td className="py-3 pr-4">
                    {r.progress}% ({Math.round(r.distance)}m)
                  </td>
                  <td className="py-3 pr-4 text-xs text-amber-300">
                    +{r.coinsEarned}c / +{r.xpEarned}xp
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Active Room: Countdown or Racing
  if (room && (room.status === 'countdown' || room.status === 'racing')) {
    const remainingMs = Math.max(0, room.raceDurationMs - room.raceElapsedMs);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Authoritative Server • Room {room.roomCode} • {activeCity.name}</span>
          </div>
          <button
            type="button"
            onClick={() => raceWs.send({ type: 'leave_room' })}
            className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 hover:bg-white/10"
          >
            Leave Race
          </button>
        </div>

        {room.status === 'countdown' && (
          <div className="rounded-xl border border-[#E10600]/50 bg-[#E10600]/15 py-3 text-center">
            <span className="font-display text-2xl sm:text-3xl font-black tracking-widest text-white">
              LIGHTS OUT IN {Math.max(1, Math.ceil(room.countdownRemainingMs / 1000))}...
            </span>
          </div>
        )}

        <RaceTrackCanvas
          cityId={room.cityId}
          racers={room.racers}
          localPlayerId={profile.id}
          targetDistance={activeCity.targetDistance}
          status={room.status}
        />

        <TypingConsole
          sentences={sentences}
          sentenceIndex={sentenceIndex}
          charIndex={charIndex}
          disabled={room.status !== 'racing'}
          wpm={localRacer?.wpm ?? 0}
          accuracy={localRacer?.accuracy ?? 100}
          speed={localRacer?.speed ?? 0}
          boostMeter={localRacer?.boostMeter ?? 0}
          boostActive={localRacer?.boostActive ?? false}
          combo={localRacer?.combo ?? 0}
          remainingMs={remainingMs}
          errorFlash={errorFlash}
          warningMessage={antiCheatBanner}
          onCharTyped={handleCharTyped}
          onActivateBoost={handleActivateBoost}
        />
      </div>
    );
  }

  // Active Room: Waiting Lobby
  if (room && room.status === 'waiting') {
    const isHost = room.hostPlayerId === profile.id;
    return (
      <div className="motorsport-card rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF] mb-1">
              {room.isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
              {room.isPrivate ? 'Private Room Lobby' : 'Public Matchmaking Lobby'}
            </div>
            <h2 className="font-display text-2xl font-black text-white">
              {activeCity.name.toUpperCase()} — {activeCity.circuitName}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {room.roomCode && (
              <button
                type="button"
                onClick={() => copyRoomCode(room.roomCode!)}
                className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/50 px-4 py-2 font-mono-code text-sm font-bold text-white hover:border-[#00E5FF] cursor-pointer"
              >
                CODE: <span className="text-[#00E5FF]">{room.roomCode}</span>
                <Copy className="w-4 h-4 text-slate-400" />
                {copiedCode && <span className="text-xs text-emerald-400">Copied!</span>}
              </button>
            )}
            <button
              type="button"
              onClick={() => raceWs.send({ type: 'leave_room' })}
              className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              Leave
            </button>
          </div>
        </div>

        {errorBanner && (
          <div className="rounded-lg border border-[#E10600] bg-[#E10600]/15 px-4 py-2.5 text-sm text-red-200">
            {errorBanner}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {room.racers.map((r) => (
            <div
              key={r.playerId}
              className={`rounded-xl border p-4 flex items-center justify-between ${
                r.playerId === profile.id
                  ? 'border-[#E10600]/70 bg-[#E10600]/10'
                  : 'border-white/10 bg-black/35'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: r.car.primaryColor }}
                  />
                  <span className="font-bold text-white">{r.displayName}</span>
                  {r.playerId === room.hostPlayerId && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      HOST
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Lane {r.lane + 1} • {r.connected ? 'Connected' : 'Reconnecting...'}
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                  r.ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'
                }`}
              >
                {r.ready ? 'READY' : 'WAITING'}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
          <div className="text-xs text-slate-400">
            {room.racers.length < 2
              ? 'Waiting for another real racer to join for Ranked PvP — or host can start a solo warm-up run.'
              : 'When all racers are READY, countdown starts automatically!'}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => raceWs.send({ type: 'set_ready', ready: !(localRacer?.ready ?? false) })}
              className={`rounded-lg border px-5 py-2.5 font-display text-xs font-bold uppercase cursor-pointer ${
                localRacer?.ready
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                  : 'border-white/20 bg-white/5 text-white hover:bg-white/10'
              }`}
            >
              {localRacer?.ready ? 'Ready ✓' : 'Mark Ready'}
            </button>

            {isHost && (
              <button
                type="button"
                onClick={() => raceWs.send({ type: 'start_race' })}
                className="racing-btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-2.5 font-display text-xs font-bold uppercase text-white cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {room.racers.length >= 2 ? 'Start Race' : 'Start Solo Run'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Multiplayer Hub (Matchmaking / Create Room / Join Code / Open Rooms)
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black tracking-wide text-white">
            ONLINE MULTIPLAYER PADDOCK
          </h2>
          <p className="text-sm text-slate-400">
            Real-time WebSocket racing. Win 3 ranked races per city to unlock the next circuit.
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
            wsStatus === 'connected'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
          }`}
        >
          <Wifi className="w-3.5 h-3.5" />
          {wsStatus === 'connected' ? `Server Connected (${raceWs.latencyMs}ms)` : `WS: ${wsStatus}`}
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-lg border border-[#E10600] bg-[#E10600]/15 px-4 py-2.5 text-sm text-red-200">
          {errorBanner}
        </div>
      )}

      {/* Circuit Selection */}
      <div className="motorsport-card rounded-xl p-5 space-y-3">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Select Unlocked Circuit
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {CITIES.map((c) => {
            const prog = profile.cityProgress[c.id];
            const unlocked = c.id === 'miami' || Boolean(prog?.unlocked);
            const selected = selectedCity === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!unlocked}
                onClick={() => setSelectedCity(c.id)}
                className={`rounded-xl border p-3 text-left transition ${
                  !unlocked
                    ? 'border-white/5 bg-black/25 opacity-50 cursor-not-allowed'
                    : selected
                    ? 'border-[#E10600] bg-[#E10600]/20 text-white cursor-pointer'
                    : 'border-white/10 bg-black/40 text-slate-300 hover:border-white/25 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold">{c.name}</span>
                  {!unlocked && <Lock className="w-3 h-3 text-slate-500" />}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{c.difficulty}</div>
                <div className="text-[10px] text-[#00E5FF] mt-1">
                  {prog?.wins ?? 0}/{c.winsRequiredToUnlockNext} Wins
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Matchmaking & Private Room Cards */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="motorsport-card rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#00E5FF] font-display text-sm font-bold uppercase">
            <Globe className="w-4 h-4" /> Public Matchmaking
          </div>
          <p className="text-sm text-slate-300">
            Jump straight into an open {getCityById(selectedCity).name} grid against live online racers.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={wsStatus !== 'connected'}
              onClick={() => raceWs.send({ type: 'matchmake', cityId: selectedCity })}
              className="racing-btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-3 font-display text-xs font-bold uppercase text-white cursor-pointer disabled:opacity-50"
            >
              <Flag className="w-4 h-4" /> Find Public Race
            </button>
          </div>
        </div>

        <div className="motorsport-card rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-display text-sm font-bold uppercase">
            <Users className="w-4 h-4" /> Private Room & Code Join
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={wsStatus !== 'connected'}
              onClick={() =>
                raceWs.send({ type: 'create_room', cityId: selectedCity, isPrivate: true })
              }
              className="rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 font-display text-xs font-bold uppercase text-white hover:bg-white/15 cursor-pointer disabled:opacity-50"
            >
              Create Private Room
            </button>

            <div className="flex flex-1 min-w-[200px] gap-2">
              <label htmlFor="ft-room-code" className="sr-only">
                Room Code
              </label>
              <input
                id="ft-room-code"
                name="roomCode"
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                maxLength={8}
                className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 font-mono-code text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
              <button
                type="button"
                disabled={wsStatus !== 'connected' || joinCodeInput.trim().length < 4}
                onClick={() => raceWs.send({ type: 'join_room', roomCode: joinCodeInput.trim() })}
                className="rounded-lg bg-[#00E5FF] px-4 py-2 font-display text-xs font-bold uppercase text-black hover:brightness-110 cursor-pointer disabled:opacity-40"
              >
                Join
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live Open Rooms Browser */}
      <div className="motorsport-card rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-300">
            Open Public Grids ({openRooms.length})
          </h3>
          <button
            type="button"
            onClick={() => void refreshOpenRooms()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {openRooms.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 py-6 text-center text-sm text-slate-500">
            No public lobbies waiting right now. Click &ldquo;Find Public Race&rdquo; to open a grid!
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {openRooms.map((r) => {
              const unlocked = r.cityId === 'miami' || profile.cityProgress[r.cityId]?.unlocked;
              return (
                <div
                  key={r.roomId}
                  className="rounded-xl border border-white/10 bg-black/40 p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      {getCityById(r.cityId).name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {r.racers.length}/{r.maxPlayers} Racers • Code {r.roomCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!unlocked || !r.roomCode}
                    onClick={() => r.roomCode && raceWs.send({ type: 'join_room', roomCode: r.roomCode })}
                    className="rounded-lg bg-[#E10600] px-3 py-1.5 font-display text-xs font-bold uppercase text-white disabled:opacity-40 cursor-pointer"
                  >
                    {unlocked ? 'Join' : 'Locked'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
