import type { CityConfig, CityId } from './types.js';

export const CITIES: CityConfig[] = [
  {
    id: 'miami',
    order: 1,
    name: 'Miami',
    circuitName: 'Biscayne Sunset Boulevard',
    country: 'USA',
    difficulty: 'Beginner',
    tier: 1,
    raceDurationSec: 30,
    targetDistance: 950,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 120,
    rewardCoinsParticipation: 45,
    rewardXpWin: 150,
    rewardXpParticipation: 60,
    description: 'Sun-drenched palm boulevards and fast coastal straights. Clean beginner sentences.',
    theme: {
      skyTop: '#160B29',
      skyBottom: '#FF5E3A',
      horizonGlow: '#FF9E44',
      skylineColor: '#1E1436',
      skylineAccent: '#00E5FF',
      trackAsphalt: '#1E222B',
      trackLaneLine: '#F5F7FA',
      kerbPrimary: '#E10600',
      kerbSecondary: '#FFFFFF',
      sceneryStyle: 'palms',
      weatherEffect: 'heat-shimmer'
    }
  },
  {
    id: 'monaco',
    order: 2,
    name: 'Monaco',
    circuitName: 'Monte Carlo Harbor Chicane',
    country: 'Monaco',
    difficulty: 'Intermediate',
    tier: 2,
    raceDurationSec: 35,
    targetDistance: 1150,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 170,
    rewardCoinsParticipation: 65,
    rewardXpWin: 210,
    rewardXpParticipation: 85,
    description: 'Tight Riviera harbor barriers and technical chicanes. Longer rhythmic phrases.',
    theme: {
      skyTop: '#0B1B36',
      skyBottom: '#2B5876',
      horizonGlow: '#6DD5FA',
      skylineColor: '#132642',
      skylineAccent: '#FFD166',
      trackAsphalt: '#222733',
      trackLaneLine: '#E2E8F0',
      kerbPrimary: '#E10600',
      kerbSecondary: '#F8FAFC',
      sceneryStyle: 'harbor',
      weatherEffect: 'sparkle'
    }
  },
  {
    id: 'singapore',
    order: 3,
    name: 'Singapore',
    circuitName: 'Marina Bay Floodlit Street',
    country: 'Singapore',
    difficulty: 'Advanced',
    tier: 3,
    raceDurationSec: 35,
    targetDistance: 1220,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 230,
    rewardCoinsParticipation: 85,
    rewardXpWin: 280,
    rewardXpParticipation: 110,
    description: 'Midnight floodlights gleaming off tropical skyscrapers. Punctuation and pace.',
    theme: {
      skyTop: '#050814',
      skyBottom: '#10203D',
      horizonGlow: '#00F5D4',
      skylineColor: '#0A1328',
      skylineAccent: '#00F5D4',
      trackAsphalt: '#191D26',
      trackLaneLine: '#CBD5E1',
      kerbPrimary: '#FF2A55',
      kerbSecondary: '#FFFFFF',
      sceneryStyle: 'marina',
      weatherEffect: 'sparkle'
    }
  },
  {
    id: 'tokyo',
    order: 4,
    name: 'Tokyo',
    circuitName: 'Shuto Neon Expressway',
    country: 'Japan',
    difficulty: 'Expert',
    tier: 4,
    raceDurationSec: 40,
    targetDistance: 1450,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 300,
    rewardCoinsParticipation: 110,
    rewardXpWin: 360,
    rewardXpParticipation: 140,
    description: 'Rain-slicked midnight asphalt under towering neon signs. Technical vocabulary.',
    theme: {
      skyTop: '#070417',
      skyBottom: '#230938',
      horizonGlow: '#FF2E93',
      skylineColor: '#0E0A24',
      skylineAccent: '#FF2E93',
      trackAsphalt: '#161922',
      trackLaneLine: '#94A3B8',
      kerbPrimary: '#FF2E93',
      kerbSecondary: '#00F0FF',
      sceneryStyle: 'neon',
      weatherEffect: 'rain'
    }
  },
  {
    id: 'london',
    order: 5,
    name: 'London',
    circuitName: 'Thames Floodlit Grand Ring',
    country: 'United Kingdom',
    difficulty: 'Professional',
    tier: 5,
    raceDurationSec: 40,
    targetDistance: 1520,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 380,
    rewardCoinsParticipation: 135,
    rewardXpWin: 450,
    rewardXpParticipation: 175,
    description: 'Misty Thames riverside straights with sweeping corners and complex syntax.',
    theme: {
      skyTop: '#0B1117',
      skyBottom: '#23313E',
      horizonGlow: '#94A3B8',
      skylineColor: '#141D26',
      skylineAccent: '#F59E0B',
      trackAsphalt: '#1B2028',
      trackLaneLine: '#E2E8F0',
      kerbPrimary: '#E10600',
      kerbSecondary: '#FFFFFF',
      sceneryStyle: 'mist',
      weatherEffect: 'fog'
    }
  },
  {
    id: 'saopaulo',
    order: 6,
    name: 'São Paulo',
    circuitName: 'Interlagos Storm Crest',
    country: 'Brazil',
    difficulty: 'Master',
    tier: 6,
    raceDurationSec: 45,
    targetDistance: 1750,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 470,
    rewardCoinsParticipation: 165,
    rewardXpWin: 560,
    rewardXpParticipation: 215,
    description: 'High-elevation storm front over sweeping climbs. Numbers, punctuation, and speed.',
    theme: {
      skyTop: '#09111A',
      skyBottom: '#1F3A3D',
      horizonGlow: '#10B981',
      skylineColor: '#102026',
      skylineAccent: '#FBBF24',
      trackAsphalt: '#1A1F26',
      trackLaneLine: '#F1F5F9',
      kerbPrimary: '#10B981',
      kerbSecondary: '#FBBF24',
      sceneryStyle: 'elevation',
      weatherEffect: 'storm'
    }
  },
  {
    id: 'india',
    order: 7,
    name: 'India',
    circuitName: 'Buddh Golden Twilight GP',
    country: 'India',
    difficulty: 'Grandmaster',
    tier: 7,
    raceDurationSec: 45,
    targetDistance: 1850,
    winsRequiredToUnlockNext: 3,
    rewardCoinsWin: 600,
    rewardCoinsParticipation: 210,
    rewardXpWin: 720,
    rewardXpParticipation: 260,
    description: 'The ultimate endurance showdown beneath blazing saffron twilight. Maximum precision required.',
    theme: {
      skyTop: '#160A18',
      skyBottom: '#8C2D19',
      horizonGlow: '#FF9933',
      skylineColor: '#24121E',
      skylineAccent: '#FF9933',
      trackAsphalt: '#1D1D24',
      trackLaneLine: '#FFFBEB',
      kerbPrimary: '#FF9933',
      kerbSecondary: '#138808',
      sceneryStyle: 'twilight',
      weatherEffect: 'dust'
    }
  }
];

export const CITY_MAP: Record<CityId, CityConfig> = CITIES.reduce(
  (acc, city) => {
    acc[city.id] = city;
    return acc;
  },
  {} as Record<CityId, CityConfig>
);

export function getCityById(cityId: CityId): CityConfig {
  return CITY_MAP[cityId] ?? CITIES[0];
}

export function getNextCity(cityId: CityId): CityConfig | null {
  const current = getCityById(cityId);
  return CITIES.find((c) => c.order === current.order + 1) ?? null;
}
