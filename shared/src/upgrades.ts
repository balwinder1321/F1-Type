import type { CarBodyId, CarCustomization, CarUpgrades, DecalId, PaintScheme } from './types.js';

export interface CarBodySpec {
  id: CarBodyId;
  name: string;
  tagline: string;
  unlockCost: number;
  aeroStyle: 'classic' | 'swept' | 'twin-fin' | 'prototype';
}

export const CAR_BODIES: CarBodySpec[] = [
  {
    id: 'veloce-mk1',
    name: 'Veloce Mk1',
    tagline: 'Balanced single-seater chassis inspired by classic silhouette aero.',
    unlockCost: 0,
    aeroStyle: 'classic'
  },
  {
    id: 'apex-aerox',
    name: 'Apex Aero-X',
    tagline: 'Sculpted low-drag sidepods with extended rear louver wing.',
    unlockCost: 350,
    aeroStyle: 'swept'
  },
  {
    id: 'stratos-gtr',
    name: 'Stratos GT-R',
    tagline: 'Aggressive twin-element front splitter and shark-fin airbox.',
    unlockCost: 700,
    aeroStyle: 'twin-fin'
  },
  {
    id: 'hyperion-v10',
    name: 'Hyperion V10',
    tagline: 'Flagship carbon-weave prototype built for Grandmaster circuits.',
    unlockCost: 1200,
    aeroStyle: 'prototype'
  }
];

export const PAINT_SCHEMES: { id: PaintScheme; label: string }[] = [
  { id: 'solid', label: 'Factory Gloss' },
  { id: 'stripe', label: 'Apex Racing Stripe' },
  { id: 'two-tone', label: 'Two-Tone Aero' },
  { id: 'carbon-split', label: 'Carbon Split' },
  { id: 'chevron', label: 'Velocity Chevron' }
];

export const DECALS: { id: DecalId; label: string }[] = [
  { id: 'number', label: 'Race Number' },
  { id: 'lightning', label: 'Volt Bolt' },
  { id: 'star', label: 'Apex Star' },
  { id: 'wing-crest', label: 'Wing Crest' },
  { id: 'none', label: 'Clean Chassis' }
];

export const DEFAULT_CAR_CUSTOMIZATION: CarCustomization = {
  bodyId: 'veloce-mk1',
  primaryColor: '#E10600',
  secondaryColor: '#151922',
  accentColor: '#F5F7FA',
  wheelColor: '#9CA3AF',
  paintScheme: 'two-tone',
  decal: 'number',
  raceNumber: 7
};

export const DEFAULT_UPGRADES: CarUpgrades = {
  engine: 1,
  turbo: 1,
  tyres: 1,
  gearbox: 1
};

export type UpgradeKey = keyof CarUpgrades;

export interface UpgradeSpec {
  key: UpgradeKey;
  label: string;
  statLabel: string;
  description: string;
  maxLevel: number;
  baseCost: number;
}

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: 'engine',
    label: 'Engine',
    statLabel: 'Acceleration',
    description: 'Increases top speed ceiling and acceleration per accurate keystroke.',
    maxLevel: 5,
    baseCost: 140
  },
  {
    key: 'turbo',
    label: 'Turbo',
    statLabel: 'Boost Power',
    description: 'Amplifies nitro boost thrust and extends active boost duration.',
    maxLevel: 5,
    baseCost: 150
  },
  {
    key: 'tyres',
    label: 'Tyres',
    statLabel: 'Handling & Grip',
    description: 'Reduces speed penalty on typing mistakes and improves corner stability.',
    maxLevel: 5,
    baseCost: 130
  },
  {
    key: 'gearbox',
    label: 'Gearbox',
    statLabel: 'Throttle Response',
    description: 'Sharpens launch speed and builds boost meter faster on streaks.',
    maxLevel: 5,
    baseCost: 145
  }
];

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const spec = UPGRADE_SPECS.find((s) => s.key === key);
  if (!spec || currentLevel >= spec.maxLevel) return 0;
  return Math.round(spec.baseCost * Math.pow(1.65, currentLevel - 1));
}

/**
 * Balanced competitive upgrade multipliers:
 * Level 1 = 1.00, Level 5 = ~1.12..1.16 so typing skill always decides races.
 */
export function getUpgradeMultipliers(upgrades: CarUpgrades) {
  const clamp = (v: number) => Math.max(1, Math.min(5, Math.round(v || 1)));
  const engine = clamp(upgrades.engine);
  const turbo = clamp(upgrades.turbo);
  const tyres = clamp(upgrades.tyres);
  const gearbox = clamp(upgrades.gearbox);

  return {
    engineAccelMult: 1 + (engine - 1) * 0.032, // up to +12.8%
    turboPowerMult: 1 + (turbo - 1) * 0.06,   // up to +24% boost thrust
    turboDurationMs: 2600 + (turbo - 1) * 280, // 2.6s -> 3.72s
    tyresRetention: 0.72 + (tyres - 1) * 0.045, // mistake retains 72% -> 90% speed
    gearboxBoostGain: 1 + (gearbox - 1) * 0.07, // +0% -> +28% boost charge rate
    gearboxLaunchSpeed: (gearbox - 1) * 2.2     // immediate launch edge
  };
}
