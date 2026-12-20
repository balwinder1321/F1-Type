import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCharacterInput,
  calculateAccuracy,
  calculateWpm,
  CITIES,
  createInitialRacerSimState,
  DEFAULT_UPGRADES,
  generateSentenceSequence,
  getUpgradeCost,
  getUpgradeMultipliers,
  stepRacerPhysics,
  tryActivateBoost
} from '../src/index.ts';

test('Miami is Level 1 with 30s race duration and 7 total cities', () => {
  assert.equal(CITIES.length, 7);
  assert.equal(CITIES[0].id, 'miami');
  assert.equal(CITIES[0].raceDurationSec, 30);
  assert.equal(CITIES[6].id, 'india');
});

test('Typing accurately accelerates car, builds boost, and mistakes slow down', () => {
  let state = createInitialRacerSimState();
  for (let i = 0; i < 25; i++) {
    state = applyCharacterInput(state, true, DEFAULT_UPGRADES, 4000);
  }
  assert.ok(state.speed > 10);
  assert.equal(state.combo, 25);
  assert.ok(state.boostMeter >= 50);

  const speedBeforeError = state.speed;
  state = applyCharacterInput(state, false, DEFAULT_UPGRADES, 4200);
  assert.equal(state.combo, 0);
  assert.ok(state.speed < speedBeforeError);
});

test('Boost activates when meter >= 50% and advances distance faster', () => {
  let state = createInitialRacerSimState();
  state.boostMeter = 75;
  state.speed = 20;
  const activated = tryActivateBoost(state, DEFAULT_UPGRADES);
  assert.equal(activated, true);
  assert.equal(state.boostActive, true);
  assert.equal(state.boostMeter, 0);

  stepRacerPhysics(state, 500, 950, 5000, DEFAULT_UPGRADES);
  assert.ok(state.distance > 10);
});

test('WPM and accuracy calculations stay bounded', () => {
  assert.equal(calculateWpm(50, 10000), 60);
  assert.equal(calculateAccuracy(95, 100), 95);
  assert.equal(calculateAccuracy(0, 0), 100);
});

test('Upgrades remain competitive and costs scale smoothly', () => {
  const lvl1 = getUpgradeMultipliers({ engine: 1, turbo: 1, tyres: 1, gearbox: 1 });
  const lvl5 = getUpgradeMultipliers({ engine: 5, turbo: 5, tyres: 5, gearbox: 5 });
  assert.ok(lvl5.engineAccelMult > lvl1.engineAccelMult);
  assert.ok(lvl5.engineAccelMult < 1.2);
  assert.ok(getUpgradeCost('engine', 1) > 0);
  assert.equal(getUpgradeCost('engine', 5), 0);
});

test('Sentence generator returns independent randomized sequences without back-to-back repeats', () => {
  const seq = generateSentenceSequence('miami', 12);
  assert.equal(seq.length, 12);
  for (let i = 1; i < seq.length; i++) {
    assert.notEqual(seq[i], seq[i - 1]);
  }
});
