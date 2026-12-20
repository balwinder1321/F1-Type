import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CITIES,
  DEFAULT_CAR_CUSTOMIZATION,
  DEFAULT_UPGRADES,
  getCityById,
  getNextCity,
  type CarBodyId,
  type CarCustomization,
  type CarUpgrades,
  type CityId,
  type CityProgress,
  type LeaderboardEntry,
  type PlayerProfile
} from '@formula-typing/shared';
import { hashPassword, verifyPassword } from '../auth/session.js';
import { config } from '../config.js';

function createInitialCityProgress(): Record<CityId, CityProgress> {
  const map = {} as Record<CityId, CityProgress>;
  for (const city of CITIES) {
    map[city.id] = {
      wins: 0,
      races: 0,
      bestWpm: 0,
      unlocked: city.id === 'miami'
    };
  }
  return map;
}

export function calculateLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 80)) + 1);
}

export interface RaceFinishUpdateInput {
  playerId: string;
  roomId: string;
  cityId: CityId;
  position: number;
  wpm: number;
  accuracy: number;
  distance: number;
  finishTimeMs: number | null;
  won: boolean;
  coinsEarned: number;
  xpEarned: number;
}

export interface PlayerRepository {
  readonly mode: 'supabase' | 'local';
  findOrCreateByFirebaseUid(
    firebaseUid: string,
    suggestedDisplayName: string,
    isGuest: boolean
  ): Promise<PlayerProfile>;
  registerWithCredentials(
    email: string,
    password: string,
    displayName: string
  ): Promise<PlayerProfile>;
  loginWithCredentials(email: string, password: string): Promise<PlayerProfile>;
  getById(playerId: string): Promise<PlayerProfile | null>;
  updateDisplayName(playerId: string, displayName: string): Promise<PlayerProfile>;
  updateCar(playerId: string, car: CarCustomization): Promise<PlayerProfile>;
  updateCurrentCity(playerId: string, cityId: CityId): Promise<PlayerProfile>;
  applyUpgrade(
    playerId: string,
    upgrades: CarUpgrades,
    newCoins: number
  ): Promise<PlayerProfile>;
  unlockCarBody(
    playerId: string,
    bodyId: CarBodyId,
    newCoins: number
  ): Promise<PlayerProfile>;
  recordRaceFinish(input: RaceFinishUpdateInput): Promise<{
    profile: PlayerProfile;
    cityUnlocked: CityId | null;
  }>;
  getLeaderboard(limit?: number): Promise<LeaderboardEntry[]>;
}

interface SupabasePlayerRow {
  id: string;
  firebase_uid: string | null;
  email: string | null;
  password_hash: string | null;
  display_name: string;
  avatar_color: string;
  xp: number;
  level: number;
  coins: number;
  wins: number;
  losses: number;
  total_races: number;
  best_wpm: number;
  avg_accuracy: number;
  current_city: CityId;
  city_progress: Record<CityId, CityProgress>;
  car_customization: CarCustomization;
  car_upgrades: CarUpgrades;
  unlocked_bodies: CarBodyId[];
  created_at: string;
  updated_at: string;
}

/**
 * Strips all private PII (email, password_hash, firebase_uid) before returning profile.
 */
function rowToProfile(row: SupabasePlayerRow): PlayerProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarColor: row.avatar_color,
    xp: row.xp,
    level: row.level,
    coins: row.coins,
    wins: row.wins,
    losses: row.losses,
    totalRaces: row.total_races,
    bestWpm: row.best_wpm,
    avgAccuracy: row.avg_accuracy,
    currentCity: row.current_city,
    cityProgress: row.city_progress ?? createInitialCityProgress(),
    car: row.car_customization ?? { ...DEFAULT_CAR_CUSTOMIZATION },
    upgrades: row.car_upgrades ?? { ...DEFAULT_UPGRADES },
    unlockedBodies: row.unlocked_bodies ?? ['veloce-mk1'],
    isGuest: Boolean(row.firebase_uid?.startsWith('guest_')),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

class SupabaseRepository implements PlayerRepository {
  readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.client = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }

  async findOrCreateByFirebaseUid(
    firebaseUid: string,
    suggestedDisplayName: string
  ): Promise<PlayerProfile> {
    const { data: existing, error: findErr } = await this.client
      .from('players')
      .select('*')
      .eq('firebase_uid', firebaseUid)
      .maybeSingle<SupabasePlayerRow>();

    if (findErr) throw new Error(`Supabase lookup failed: ${findErr.message}`);
    if (existing) return rowToProfile(existing);

    const { data: created, error: createErr } = await this.client
      .from('players')
      .insert({
        firebase_uid: firebaseUid,
        display_name: suggestedDisplayName,
        avatar_color: DEFAULT_CAR_CUSTOMIZATION.primaryColor,
        coins: 180,
        city_progress: createInitialCityProgress(),
        car_customization: DEFAULT_CAR_CUSTOMIZATION,
        car_upgrades: DEFAULT_UPGRADES,
        unlocked_bodies: ['veloce-mk1']
      })
      .select('*')
      .single<SupabasePlayerRow>();

    if (createErr || !created) {
      throw new Error(`Supabase player create failed: ${createErr?.message || 'unknown'}`);
    }
    return rowToProfile(created);
  }

  async registerWithCredentials(
    email: string,
    password: string,
    displayName: string
  ): Promise<PlayerProfile> {
    const normalizedEmail = email.trim().toLowerCase();
    const { data: existing } = await this.client
      .from('players')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (existing) {
      throw new Error('An account with this email already exists.');
    }

    const passwordHash = hashPassword(password);
    const { data: created, error } = await this.client
      .from('players')
      .insert({
        email: normalizedEmail,
        password_hash: passwordHash,
        display_name: displayName,
        avatar_color: DEFAULT_CAR_CUSTOMIZATION.primaryColor,
        coins: 180,
        city_progress: createInitialCityProgress(),
        car_customization: DEFAULT_CAR_CUSTOMIZATION,
        car_upgrades: DEFAULT_UPGRADES,
        unlocked_bodies: ['veloce-mk1']
      })
      .select('*')
      .single<SupabasePlayerRow>();

    if (error || !created) {
      throw new Error(error?.message || 'Registration failed');
    }
    return rowToProfile(created);
  }

  async loginWithCredentials(email: string, password: string): Promise<PlayerProfile> {
    const normalizedEmail = email.trim().toLowerCase();
    const { data: row, error } = await this.client
      .from('players')
      .select('*')
      .eq('email', normalizedEmail)
      .maybeSingle<SupabasePlayerRow>();

    if (error || !row || !row.password_hash || !verifyPassword(password, row.password_hash)) {
      throw new Error('Invalid email or password.');
    }
    return rowToProfile(row);
  }

  async getById(playerId: string): Promise<PlayerProfile | null> {
    const { data, error } = await this.client
      .from('players')
      .select('*')
      .eq('id', playerId)
      .maybeSingle<SupabasePlayerRow>();
    if (error) throw new Error(error.message);
    return data ? rowToProfile(data) : null;
  }

  async updateDisplayName(playerId: string, displayName: string): Promise<PlayerProfile> {
    const { data, error } = await this.client
      .from('players')
      .update({ display_name: displayName })
      .eq('id', playerId)
      .select('*')
      .single<SupabasePlayerRow>();
    if (error || !data) throw new Error(error?.message || 'Failed to update display name');
    return rowToProfile(data);
  }

  async updateCar(playerId: string, car: CarCustomization): Promise<PlayerProfile> {
    const { data, error } = await this.client
      .from('players')
      .update({ car_customization: car, avatar_color: car.primaryColor })
      .eq('id', playerId)
      .select('*')
      .single<SupabasePlayerRow>();
    if (error || !data) throw new Error(error?.message || 'Failed to save car design');
    return rowToProfile(data);
  }

  async updateCurrentCity(playerId: string, cityId: CityId): Promise<PlayerProfile> {
    const { data, error } = await this.client
      .from('players')
      .update({ current_city: cityId })
      .eq('id', playerId)
      .select('*')
      .single<SupabasePlayerRow>();
    if (error || !data) throw new Error(error?.message || 'Failed to switch city');
    return rowToProfile(data);
  }

  async applyUpgrade(
    playerId: string,
    upgrades: CarUpgrades,
    newCoins: number
  ): Promise<PlayerProfile> {
    const { data, error } = await this.client
      .from('players')
      .update({ car_upgrades: upgrades, coins: newCoins })
      .eq('id', playerId)
      .select('*')
      .single<SupabasePlayerRow>();
    if (error || !data) throw new Error(error?.message || 'Failed to apply upgrade');
    return rowToProfile(data);
  }

  async unlockCarBody(
    playerId: string,
    bodyId: CarBodyId,
    newCoins: number
  ): Promise<PlayerProfile> {
    const current = await this.getById(playerId);
    if (!current) throw new Error('Player not found');
    const unlockedBodies = Array.from(new Set([...current.unlockedBodies, bodyId]));
    const { data, error } = await this.client
      .from('players')
      .update({ unlocked_bodies: unlockedBodies, coins: newCoins })
      .eq('id', playerId)
      .select('*')
      .single<SupabasePlayerRow>();
    if (error || !data) throw new Error(error?.message || 'Failed to unlock car body');
    return rowToProfile(data);
  }

  async recordRaceFinish(input: RaceFinishUpdateInput): Promise<{
    profile: PlayerProfile;
    cityUnlocked: CityId | null;
  }> {
    const current = await this.getById(input.playerId);
    if (!current) throw new Error('Player not found');

    const computed = computePostRaceProfile(current, input);

    const { data, error } = await this.client
      .from('players')
      .update({
        xp: computed.profile.xp,
        level: computed.profile.level,
        coins: computed.profile.coins,
        wins: computed.profile.wins,
        losses: computed.profile.losses,
        total_races: computed.profile.totalRaces,
        best_wpm: computed.profile.bestWpm,
        avg_accuracy: computed.profile.avgAccuracy,
        city_progress: computed.profile.cityProgress
      })
      .eq('id', input.playerId)
      .select('*')
      .single<SupabasePlayerRow>();

    if (error || !data) throw new Error(error?.message || 'Failed to update player race stats');

    await this.client.from('race_history').insert({
      room_id: input.roomId,
      city_id: input.cityId,
      player_id: input.playerId,
      position: input.position,
      wpm: input.wpm,
      accuracy: input.accuracy,
      distance: input.distance,
      finish_time_ms: input.finishTimeMs,
      coins_earned: input.coinsEarned,
      xp_earned: input.xpEarned
    });

    return { profile: rowToProfile(data), cityUnlocked: computed.cityUnlocked };
  }

  async getLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    const { data, error } = await this.client
      .from('public_leaderboard')
      .select('*')
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data ?? []).map((r, idx) => ({
      rank: Number(r.rank ?? idx + 1),
      playerId: String(r.player_id),
      displayName: String(r.display_name),
      wins: Number(r.wins),
      bestWpm: Number(r.best_wpm),
      avgAccuracy: Number(r.avg_accuracy),
      xp: Number(r.xp),
      level: Number(r.level),
      carBody: (r.car_body || 'veloce-mk1') as CarBodyId,
      primaryColor: String(r.primary_color || '#E10600')
    }));
  }
}

function computePostRaceProfile(
  current: PlayerProfile,
  input: RaceFinishUpdateInput
): { profile: PlayerProfile; cityUnlocked: CityId | null } {
  const nextTotal = current.totalRaces + 1;
  const nextXp = current.xp + input.xpEarned;
  const nextCoins = current.coins + input.coinsEarned;
  const nextAvgAcc = Math.round(
    (current.avgAccuracy * current.totalRaces + input.accuracy) / nextTotal
  );

  const cityProgress = { ...current.cityProgress };
  const cityEntry = {
    ...(cityProgress[input.cityId] ?? { wins: 0, races: 0, bestWpm: 0, unlocked: true })
  };
  cityEntry.races += 1;
  if (input.won) cityEntry.wins += 1;
  cityEntry.bestWpm = Math.max(cityEntry.bestWpm, input.wpm);
  cityProgress[input.cityId] = cityEntry;

  let cityUnlocked: CityId | null = null;
  const cityCfg = getCityById(input.cityId);
  const nextCity = getNextCity(input.cityId);
  if (
    nextCity &&
    cityEntry.wins >= cityCfg.winsRequiredToUnlockNext &&
    !cityProgress[nextCity.id]?.unlocked
  ) {
    cityProgress[nextCity.id] = {
      ...(cityProgress[nextCity.id] ?? { wins: 0, races: 0, bestWpm: 0, unlocked: true }),
      unlocked: true
    };
    cityUnlocked = nextCity.id;
  }

  return {
    cityUnlocked,
    profile: {
      ...current,
      xp: nextXp,
      level: calculateLevelFromXp(nextXp),
      coins: nextCoins,
      wins: current.wins + (input.won ? 1 : 0),
      losses: current.losses + (input.won ? 0 : 1),
      totalRaces: nextTotal,
      bestWpm: Math.max(current.bestWpm, input.wpm),
      avgAccuracy: nextAvgAcc,
      cityProgress,
      updatedAt: new Date().toISOString()
    }
  };
}

interface LocalCredentialRecord {
  playerId: string;
  passwordHash: string;
}

interface LocalStoreData {
  uidToId: Record<string, string>;
  emailToCreds: Record<string, LocalCredentialRecord>;
  players: Record<string, PlayerProfile>;
}

class LocalJsonRepository implements PlayerRepository {
  readonly mode = 'local' as const;
  private filePath: string;
  private data: LocalStoreData = { uidToId: {}, emailToCreds: {}, players: {} };

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'players.json');
    if (fs.existsSync(this.filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<LocalStoreData>;
        this.data = {
          uidToId: parsed.uidToId ?? {},
          emailToCreds: parsed.emailToCreds ?? {},
          players: parsed.players ?? {}
        };
      } catch {
        this.data = { uidToId: {}, emailToCreds: {}, players: {} };
      }
    }
  }

  private persist(): void {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  private createFreshProfile(displayName: string, isGuest: boolean): PlayerProfile {
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      displayName,
      avatarColor: DEFAULT_CAR_CUSTOMIZATION.primaryColor,
      xp: 0,
      level: 1,
      coins: 180,
      wins: 0,
      losses: 0,
      totalRaces: 0,
      bestWpm: 0,
      avgAccuracy: 100,
      currentCity: 'miami',
      cityProgress: createInitialCityProgress(),
      car: { ...DEFAULT_CAR_CUSTOMIZATION },
      upgrades: { ...DEFAULT_UPGRADES },
      unlockedBodies: ['veloce-mk1'],
      isGuest,
      createdAt: now,
      updatedAt: now
    };
  }

  async findOrCreateByFirebaseUid(
    firebaseUid: string,
    suggestedDisplayName: string,
    isGuest: boolean
  ): Promise<PlayerProfile> {
    const existingId = this.data.uidToId[firebaseUid];
    if (existingId && this.data.players[existingId]) {
      return this.data.players[existingId];
    }

    const profile = this.createFreshProfile(suggestedDisplayName, isGuest);
    this.data.uidToId[firebaseUid] = profile.id;
    this.data.players[profile.id] = profile;
    this.persist();
    return profile;
  }

  async registerWithCredentials(
    email: string,
    password: string,
    displayName: string
  ): Promise<PlayerProfile> {
    const normalizedEmail = email.trim().toLowerCase();
    if (this.data.emailToCreds[normalizedEmail]) {
      throw new Error('An account with this email already exists.');
    }
    const profile = this.createFreshProfile(displayName, false);
    this.data.players[profile.id] = profile;
    this.data.emailToCreds[normalizedEmail] = {
      playerId: profile.id,
      passwordHash: hashPassword(password)
    };
    this.persist();
    return profile;
  }

  async loginWithCredentials(email: string, password: string): Promise<PlayerProfile> {
    const normalizedEmail = email.trim().toLowerCase();
    const cred = this.data.emailToCreds[normalizedEmail];
    if (!cred || !verifyPassword(password, cred.passwordHash)) {
      throw new Error('Invalid email or password.');
    }
    const profile = this.data.players[cred.playerId];
    if (!profile) {
      throw new Error('Account profile not found.');
    }
    return profile;
  }

  async getById(playerId: string): Promise<PlayerProfile | null> {
    return this.data.players[playerId] ?? null;
  }

  async updateDisplayName(playerId: string, displayName: string): Promise<PlayerProfile> {
    const p = this.data.players[playerId];
    if (!p) throw new Error('Player not found');
    p.displayName = displayName;
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  }

  async updateCar(playerId: string, car: CarCustomization): Promise<PlayerProfile> {
    const p = this.data.players[playerId];
    if (!p) throw new Error('Player not found');
    p.car = car;
    p.avatarColor = car.primaryColor;
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  }

  async updateCurrentCity(playerId: string, cityId: CityId): Promise<PlayerProfile> {
    const p = this.data.players[playerId];
    if (!p) throw new Error('Player not found');
    p.currentCity = cityId;
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  }

  async applyUpgrade(
    playerId: string,
    upgrades: CarUpgrades,
    newCoins: number
  ): Promise<PlayerProfile> {
    const p = this.data.players[playerId];
    if (!p) throw new Error('Player not found');
    p.upgrades = upgrades;
    p.coins = newCoins;
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  }

  async unlockCarBody(
    playerId: string,
    bodyId: CarBodyId,
    newCoins: number
  ): Promise<PlayerProfile> {
    const p = this.data.players[playerId];
    if (!p) throw new Error('Player not found');
    p.unlockedBodies = Array.from(new Set([...p.unlockedBodies, bodyId]));
    p.coins = newCoins;
    p.updatedAt = new Date().toISOString();
    this.persist();
    return p;
  }

  async recordRaceFinish(input: RaceFinishUpdateInput): Promise<{
    profile: PlayerProfile;
    cityUnlocked: CityId | null;
  }> {
    const p = this.data.players[input.playerId];
    if (!p) throw new Error('Player not found');
    const result = computePostRaceProfile(p, input);
    this.data.players[input.playerId] = result.profile;
    this.persist();
    return result;
  }

  async getLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    return Object.values(this.data.players)
      .sort((a, b) => b.wins - a.wins || b.bestWpm - a.bestWpm || b.xp - a.xp)
      .slice(0, limit)
      .map((p, idx) => ({
        rank: idx + 1,
        playerId: p.id,
        displayName: p.displayName,
        wins: p.wins,
        bestWpm: p.bestWpm,
        avgAccuracy: p.avgAccuracy,
        xp: p.xp,
        level: p.level,
        carBody: p.car.bodyId,
        primaryColor: p.car.primaryColor
      }));
  }
}

export function createRepository(): PlayerRepository {
  if (config.supabase.url && config.supabase.serviceRoleKey) {
    console.log('[DB] Using Supabase PostgreSQL repository');
    return new SupabaseRepository(config.supabase.url, config.supabase.serviceRoleKey);
  }
  console.log('[DB] SUPABASE_URL not set; using local JSON persistence (server/data/players.json)');
  return new LocalJsonRepository(path.resolve(process.cwd(), 'data'));
}
