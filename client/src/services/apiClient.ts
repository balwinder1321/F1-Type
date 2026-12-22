import type {
  CarBodyId,
  CarCustomization,
  CityId,
  LeaderboardEntry,
  PlayerProfile,
  RoomPublicSnapshot,
  UpgradeKey
} from '@formula-typing/shared';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include', // Sends HttpOnly ft_session cookie automatically
    headers
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Multiplayer backend server is not connected (set VITE_API_URL in Vercel). You can play Offline AI Practice anytime!'
    );
  }

  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const apiClient = {
  health: () =>
    apiRequest<{
      status: string;
      dbMode: string;
      scalingMode: string;
      openRouterEnabled: boolean;
      activeRooms: number;
      connectedRacers: number;
    }>('/api/health'),

  getSession: () => apiRequest<{ authenticated: boolean; player: PlayerProfile | null }>('/api/auth/me'),

  register: (email: string, password: string, displayName: string) =>
    apiRequest<{ player: PlayerProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName })
    }),

  login: (email: string, password: string) =>
    apiRequest<{ player: PlayerProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    }),

  googleLogin: (idToken: string) =>
    apiRequest<{ player: PlayerProfile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    }),

  guestLogin: (guestName: string) =>
    apiRequest<{ player: PlayerProfile }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ guestName })
    }),

  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getProfile: () => apiRequest<{ player: PlayerProfile }>('/api/profile/me'),

  updateDisplayName: (displayName: string) =>
    apiRequest<{ player: PlayerProfile }>('/api/profile/display-name', {
      method: 'PATCH',
      body: JSON.stringify({ displayName })
    }),

  updateCar: (car: CarCustomization) =>
    apiRequest<{ player: PlayerProfile }>('/api/profile/car', {
      method: 'PATCH',
      body: JSON.stringify(car)
    }),

  upgradeStat: (stat: UpgradeKey) =>
    apiRequest<{ player: PlayerProfile }>('/api/profile/upgrade', {
      method: 'POST',
      body: JSON.stringify({ stat })
    }),

  unlockBody: (bodyId: CarBodyId) =>
    apiRequest<{ player: PlayerProfile }>('/api/profile/unlock-body', {
      method: 'POST',
      body: JSON.stringify({ bodyId })
    }),

  selectCity: (cityId: CityId) =>
    apiRequest<{ player: PlayerProfile }>('/api/profile/city', {
      method: 'PATCH',
      body: JSON.stringify({ cityId })
    }),

  getLeaderboard: () => apiRequest<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard'),

  getOpenRooms: () => apiRequest<{ rooms: RoomPublicSnapshot[] }>('/api/rooms')
};
