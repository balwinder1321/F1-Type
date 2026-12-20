import { getUpgradeMultipliers } from './upgrades.js';
import type { CarUpgrades } from './types.js';

export const PHYSICS_CONSTANTS = {
  BASE_MAX_SPEED: 44,          // units/sec at ~110 WPM without boost
  SPEED_PER_CHAR_HIT: 4.8,     // instant throttle impulse per accurate char
  DRAG_PER_SEC: 0.42,          // natural speed decay factor when idle
  BOOST_ADD_SPEED: 16,         // extra speed during nitro boost
  BOOST_MIN_ACTIVATION: 50,    // minimum meter % required to trigger boost
  BOOST_CHARGE_BASE: 2.3,      // base % per correct char
  BOOST_CHARGE_COMBO_MAX: 2.0, // extra % from high combo
  MIN_KEYSTROKE_INTERVAL_MS: 18, // physical impossibility threshold for sustained bots
  MAX_SUSTAINED_BURST_CPS: 28,   // > 28 chars/sec over 10 chars = macro/paste
  WORLDS_FASTEST_WPM_CAP: 240
} as const;

export interface RacerSimState {
  distance: number;
  speed: number;
  boostMeter: number;
  boostActive: boolean;
  boostRemainingMs: number;
  combo: number;
  correctChars: number;
  totalChars: number;
  finished: boolean;
  finishTimeMs: number | null;
}

export function createInitialRacerSimState(): RacerSimState {
  return {
    distance: 0,
    speed: 0,
    boostMeter: 0,
    boostActive: false,
    boostRemainingMs: 0,
    combo: 0,
    correctChars: 0,
    totalChars: 0,
    finished: false,
    finishTimeMs: null
  };
}

export function calculateWpm(correctChars: number, elapsedMs: number): number {
  if (elapsedMs <= 500 || correctChars <= 0) return 0;
  const minutes = Math.max(elapsedMs / 60000, 1 / 60); // floor 1s to avoid initial spike
  const rawWpm = (correctChars / 5) / minutes;
  return Math.min(PHYSICS_CONSTANTS.WORLDS_FASTEST_WPM_CAP, Math.round(rawWpm));
}

export function calculateAccuracy(correctChars: number, totalChars: number): number {
  if (totalChars <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((correctChars / totalChars) * 100)));
}

export function applyCharacterInput(
  state: RacerSimState,
  correct: boolean,
  upgrades: CarUpgrades,
  elapsedMs: number
): RacerSimState {
  if (state.finished) return state;

  const mult = getUpgradeMultipliers(upgrades);
  state.totalChars += 1;

  if (correct) {
    state.correctChars += 1;
    state.combo += 1;

    const wpm = calculateWpm(state.correctChars, Math.max(elapsedMs, 1500));
    const targetSpeed = Math.min(
      PHYSICS_CONSTANTS.BASE_MAX_SPEED * mult.engineAccelMult,
      (14 + wpm * 0.31) * mult.engineAccelMult
    );

    const impulse =
      PHYSICS_CONSTANTS.SPEED_PER_CHAR_HIT * mult.engineAccelMult +
      (state.combo === 1 ? mult.gearboxLaunchSpeed : 0);

    state.speed = Math.min(targetSpeed + 6, Math.max(state.speed + impulse, 10));

    if (!state.boostActive) {
      const comboBonus = Math.min(
        PHYSICS_CONSTANTS.BOOST_CHARGE_COMBO_MAX,
        state.combo * 0.08
      );
      const gain = (PHYSICS_CONSTANTS.BOOST_CHARGE_BASE + comboBonus) * mult.gearboxBoostGain;
      state.boostMeter = Math.min(100, state.boostMeter + gain);
    }
  } else {
    state.combo = 0;
    state.speed = Math.max(2, state.speed * mult.tyresRetention);
  }

  return state;
}

export function tryActivateBoost(state: RacerSimState, upgrades: CarUpgrades): boolean {
  if (state.finished || state.boostActive) return false;
  if (state.boostMeter < PHYSICS_CONSTANTS.BOOST_MIN_ACTIVATION) return false;

  const mult = getUpgradeMultipliers(upgrades);
  const chargeFraction = state.boostMeter / 100;
  state.boostActive = true;
  state.boostRemainingMs = Math.round(mult.turboDurationMs * (0.55 + 0.45 * chargeFraction));
  state.boostMeter = 0;
  state.speed += PHYSICS_CONSTANTS.BOOST_ADD_SPEED * mult.turboPowerMult * 0.65;
  return true;
}

export function stepRacerPhysics(
  state: RacerSimState,
  dtMs: number,
  targetDistance: number,
  raceElapsedMs: number,
  upgrades: CarUpgrades
): RacerSimState {
  if (state.finished) return state;

  const dtSec = dtMs / 1000;
  const mult = getUpgradeMultipliers(upgrades);

  if (state.boostActive) {
    state.boostRemainingMs -= dtMs;
    const boostTop =
      PHYSICS_CONSTANTS.BASE_MAX_SPEED * mult.engineAccelMult +
      PHYSICS_CONSTANTS.BOOST_ADD_SPEED * mult.turboPowerMult;
    state.speed = Math.min(boostTop, state.speed + 26 * mult.turboPowerMult * dtSec);
    if (state.boostRemainingMs <= 0) {
      state.boostActive = false;
      state.boostRemainingMs = 0;
    }
  } else {
    // Aerodynamic drag pulls speed down when player pauses typing
    const dragFactor = Math.max(0, 1 - PHYSICS_CONSTANTS.DRAG_PER_SEC * dtSec);
    state.speed = state.speed * dragFactor;
    if (state.speed < 0.15) state.speed = 0;
  }

  state.distance = Math.min(targetDistance, state.distance + state.speed * dtSec);

  if (state.distance >= targetDistance && !state.finished) {
    state.finished = true;
    state.finishTimeMs = Math.round(raceElapsedMs);
  }

  return state;
}
