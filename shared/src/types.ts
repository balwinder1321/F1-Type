export type CityId =
  | 'miami'
  | 'monaco'
  | 'singapore'
  | 'tokyo'
  | 'london'
  | 'saopaulo'
  | 'india';

export type DifficultyLabel =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Expert'
  | 'Professional'
  | 'Master'
  | 'Grandmaster';

export type CarBodyId = 'veloce-mk1' | 'apex-aerox' | 'stratos-gtr' | 'hyperion-v10';
export type PaintScheme = 'solid' | 'stripe' | 'two-tone' | 'carbon-split' | 'chevron';
export type DecalId = 'none' | 'number' | 'lightning' | 'star' | 'wing-crest';

export interface CarCustomization {
  bodyId: CarBodyId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  wheelColor: string;
  paintScheme: PaintScheme;
  decal: DecalId;
  raceNumber: number;
}

export interface CarUpgrades {
  engine: number;  // 1..5: acceleration
  turbo: number;   // 1..5: boost power & duration
  tyres: number;   // 1..5: grip & mistake speed retention
  gearbox: number; // 1..5: launch & acceleration response
}

export interface CityProgress {
  wins: number;
  races: number;
  bestWpm: number;
  unlocked: boolean;
}

export interface PlayerProfile {
  id: string; // public opaque player UUID (never exposes email)
  displayName: string;
  avatarColor: string;
  xp: number;
  level: number;
  coins: number;
  wins: number;
  losses: number;
  totalRaces: number;
  bestWpm: number;
  avgAccuracy: number;
  currentCity: CityId;
  cityProgress: Record<CityId, CityProgress>;
  car: CarCustomization;
  upgrades: CarUpgrades;
  unlockedBodies: CarBodyId[];
  isGuest?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CityTheme {
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  skylineColor: string;
  skylineAccent: string;
  trackAsphalt: string;
  trackLaneLine: string;
  kerbPrimary: string;
  kerbSecondary: string;
  sceneryStyle: 'palms' | 'harbor' | 'marina' | 'neon' | 'mist' | 'elevation' | 'twilight';
  weatherEffect: 'none' | 'heat-shimmer' | 'sparkle' | 'rain' | 'fog' | 'storm' | 'dust';
}

export interface CityConfig {
  id: CityId;
  order: number;
  name: string;
  circuitName: string;
  country: string;
  difficulty: DifficultyLabel;
  tier: number; // 1..7
  raceDurationSec: number;
  targetDistance: number; // abstract track units (e.g. 1000m)
  winsRequiredToUnlockNext: number;
  rewardCoinsWin: number;
  rewardCoinsParticipation: number;
  rewardXpWin: number;
  rewardXpParticipation: number;
  description: string;
  theme: CityTheme;
}

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'adaptive';

export interface PracticeSettings {
  cityId: CityId;
  botDifficulty: BotDifficulty;
  botCount: number;
  soundEnabled: boolean;
  soundVolume: number;
}

export type RoomStatus = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface RacerPublicState {
  playerId: string;
  displayName: string;
  car: CarCustomization;
  upgrades: CarUpgrades;
  lane: number;
  distance: number;
  progress: number; // 0..100
  speed: number; // current speed units/sec
  wpm: number;
  accuracy: number;
  boostMeter: number; // 0..100
  boostActive: boolean;
  combo: number;
  finished: boolean;
  finishTimeMs: number | null;
  position: number; // 1..N
  connected: boolean;
  ready: boolean;
  isBot?: boolean;
}

export interface RoomPublicSnapshot {
  roomId: string;
  roomCode: string | null;
  isPrivate: boolean;
  cityId: CityId;
  status: RoomStatus;
  hostPlayerId: string;
  maxPlayers: number;
  countdownRemainingMs: number;
  raceElapsedMs: number;
  raceDurationMs: number;
  racers: RacerPublicState[];
}

export interface RacePlayerResult {
  playerId: string;
  displayName: string;
  position: number;
  wpm: number;
  accuracy: number;
  progress: number;
  distance: number;
  finishTimeMs: number | null;
  coinsEarned: number;
  xpEarned: number;
  cityUnlocked?: CityId | null;
  isBot?: boolean;
}

export interface RaceFinishedPayload {
  roomId: string;
  cityId: CityId;
  results: RacePlayerResult[];
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  displayName: string;
  wins: number;
  bestWpm: number;
  avgAccuracy: number;
  xp: number;
  level: number;
  carBody: CarBodyId;
  primaryColor: string;
}

// --- WebSocket Protocol ---
export type WsClientMessage =
  | { type: 'auth'; token?: string; guestName?: string; reconnectToken?: string }
  | { type: 'matchmake'; cityId: CityId }
  | { type: 'create_room'; cityId: CityId; isPrivate: boolean; maxPlayers?: number }
  | { type: 'join_room'; roomCode: string }
  | { type: 'leave_room' }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'start_race' }
  | {
      type: 'type_char';
      sentenceIndex: number;
      charIndex: number;
      char: string;
      clientTs: number;
    }
  | { type: 'activate_boost'; clientTs: number }
  | { type: 'ping'; clientTs: number };

export type WsServerMessage =
  | { type: 'authenticated'; player: PlayerProfile; reconnectToken: string }
  | { type: 'room_joined'; room: RoomPublicSnapshot; reconnectToken: string }
  | { type: 'room_state'; room: RoomPublicSnapshot }
  | {
      type: 'sentence_batch';
      startIndex: number;
      sentences: string[];
    }
  | {
      type: 'type_ack';
      sentenceIndex: number;
      charIndex: number;
      correct: boolean;
      speed: number;
      boostMeter: number;
      combo: number;
      wpm: number;
      accuracy: number;
      rejectedReason?: string;
    }
  | { type: 'race_finished'; payload: RaceFinishedPayload; updatedProfile?: PlayerProfile }
  | { type: 'room_left' }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong'; clientTs: number; serverTs: number };
