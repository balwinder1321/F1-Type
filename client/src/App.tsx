import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Coins,
  Flag,
  LayoutDashboard,
  Map,
  Settings,
  Trophy,
  Wrench,
  Zap
} from 'lucide-react';
import { getCityById, type PlayerProfile } from '@formula-typing/shared';
import { CarPreview } from './components/CarPreview';
import {
  HeroCinematicBackground,
  WatchCinematicButton
} from './components/HeroCinematicBanner';
import { CitiesScreen } from './components/CitiesScreen';
import { GarageScreen } from './components/GarageScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { LoginScreen } from './components/LoginScreen';
import { MultiplayerArena } from './components/MultiplayerArena';
import { OfflinePracticeArena } from './components/OfflinePracticeArena';
import { ProfileSettingsScreen } from './components/ProfileSettingsScreen';
import { apiClient } from './services/apiClient';
import { signInWithGoogle, signOutFirebase } from './services/firebaseClient';
import { raceWs } from './services/wsClient';
import { soundEngine } from './audio/soundEngine';

type NavTab =
  | 'dashboard'
  | 'multiplayer'
  | 'practice'
  | 'garage'
  | 'cities'
  | 'leaderboard'
  | 'profile';

export function App() {
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [tab, setTab] = useState<NavTab>('dashboard');
  const [offlineOnlyMode, setOfflineOnlyMode] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const activateAuthenticatedProfile = useCallback((player: PlayerProfile) => {
    setProfile(player);
    setOfflineOnlyMode(false);
    setAuthError(null);
    raceWs.connect();
    soundEngine.playGameOpenOnce();
  }, []);

  // Play uploaded game-opening chime on first user interaction (respects browser autoplay policy)
  useEffect(() => {
    const onFirstGesture = () => {
      soundEngine.playGameOpenOnce();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  // Automatically restore persistent HttpOnly session cookie on this device until Logout
  useEffect(() => {
    let active = true;
    apiClient
      .getSession()
      .then((res) => {
        if (active && res.player) activateAuthenticatedProfile(res.player);
      })
      .catch(() => {
        // No active HttpOnly session yet; user stays on Login screen
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [activateAuthenticatedProfile]);

  const handleCredentialLogin = async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.login(email, password);
      activateAuthenticatedProfile(res.player);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCredentialRegister = async (
    email: string,
    password: string,
    displayName: string
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.register(email, password, displayName);
      activateAuthenticatedProfile(res.player);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { idToken } = await signInWithGoogle();
      const res = await apiClient.googleLogin(idToken);
      activateAuthenticatedProfile(res.player);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestLogin = async (driverName: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.guestLogin(driverName.trim() || 'ApexRacer');
      activateAuthenticatedProfile(res.player);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to enter guest paddock');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    raceWs.disconnect();
    try {
      await apiClient.logout();
    } catch {
      // ignore
    }
    await signOutFirebase();
    setProfile(null);
    setOfflineOnlyMode(false);
    setTab('dashboard');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen carbon-bg flex items-center justify-center">
        <div className="motorsport-card rounded-2xl px-8 py-6 text-center space-y-3">
          <img
            src="/logo.jpg"
            alt="FORMULA TYPING"
            className="h-16 mx-auto object-contain mix-blend-screen"
          />
          <div className="text-xs uppercase tracking-widest text-slate-400">
            Verifying Encrypted Device Session...
          </div>
        </div>
      </div>
    );
  }

  // Pure Offline Practice entry when not signed in
  if (!profile && offlineOnlyMode) {
    return (
      <div className="min-h-screen carbon-bg flex flex-col">
        <header className="border-b border-white/10 bg-[#0B0D10]/90 backdrop-blur px-4 sm:px-6 py-2.5 flex items-center justify-between">
          <img
            src="/logo.jpg"
            alt="FORMULA TYPING"
            className="h-10 sm:h-11 w-auto object-contain mix-blend-screen"
          />
          <button
            type="button"
            onClick={() => setOfflineOnlyMode(false)}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            Back to Sign In
          </button>
        </header>
        <main className="flex-1 mx-auto w-full max-w-6xl p-4 sm:p-6">
          <OfflinePracticeArena profile={null} />
        </main>
      </div>
    );
  }

  if (!profile) {
    return (
      <LoginScreen
        onCredentialLogin={handleCredentialLogin}
        onCredentialRegister={handleCredentialRegister}
        onGoogleLogin={handleGoogleLogin}
        onGuestLogin={handleGuestLogin}
        onOfflinePractice={() => setOfflineOnlyMode(true)}
        authError={authError}
        loading={authLoading}
      />
    );
  }

  const currentCity = getCityById(profile.currentCity);
  const currentCityWins = profile.cityProgress[profile.currentCity]?.wins ?? 0;

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'multiplayer', label: 'Online Race', icon: <Flag className="w-4 h-4" /> },
    { id: 'practice', label: 'Offline AI', icon: <Bot className="w-4 h-4" /> },
    { id: 'garage', label: 'Garage', icon: <Wrench className="w-4 h-4" /> },
    { id: 'cities', label: 'Circuits', icon: <Map className="w-4 h-4" /> },
    { id: 'leaderboard', label: 'Rankings', icon: <Trophy className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <Settings className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-screen carbon-bg flex flex-col">
      {/* Top Motorsport Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0D10]/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setTab('dashboard')}
              className="flex items-center cursor-pointer focus:outline-none"
            >
              <img
                src="/logo.jpg"
                alt="FORMULA TYPING"
                className="h-10 sm:h-11 w-auto object-contain mix-blend-screen"
              />
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#E10600] text-white shadow-md shadow-[#E10600]/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Driver Currency & Level Pill */}
          <div className="hidden lg:flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-amber-300 font-bold">
              <Coins className="w-3.5 h-3.5" /> {profile.coins}
            </div>
            <div className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 text-slate-200 font-semibold">
              {profile.displayName} • <span className="text-[#00E5FF]">LVL {profile.level}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-7xl p-4 sm:p-6">
        {tab === 'dashboard' && (
          <div className="space-y-6">
            {/* Hero Telemetry Banner with Autoplay Muted 3D Cinematic Backdrop */}
            <div className="motorsport-card rounded-2xl p-6 sm:p-8 grid lg:grid-cols-5 gap-6 items-center relative overflow-hidden">
              <HeroCinematicBackground />
              <div className="relative z-10 lg:col-span-3 space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  <Zap className="w-3.5 h-3.5" /> Active Circuit: {currentCity.name} (Stage{' '}
                  {currentCity.order}/7)
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-black text-white">
                  WELCOME BACK, {profile.displayName.toUpperCase()}
                </h1>
                <p className="text-sm sm:text-base text-slate-300 max-w-xl">
                  {currentCity.description} Progress:{' '}
                  <strong className="text-white">
                    {currentCityWins}/{currentCity.winsRequiredToUnlockNext} ranked wins
                  </strong>{' '}
                  in {currentCity.name} to unlock the next international circuit.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setTab('multiplayer')}
                    className="racing-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 font-display text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    <Flag className="w-4 h-4" /> Enter Online Race
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('practice')}
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-5 py-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <Bot className="w-4 h-4" /> Offline AI Practice
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('garage')}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10 cursor-pointer"
                  >
                    <Wrench className="w-4 h-4" /> Customize Car
                  </button>
                  <WatchCinematicButton />
                </div>
              </div>

              <div className="relative z-10 lg:col-span-2 flex flex-col items-center justify-center rounded-xl bg-black/55 backdrop-blur-sm border border-white/10 p-4">
                <CarPreview car={profile.car} width={340} height={120} animate boostPreview={false} />
                <div className="mt-2 text-xs text-slate-400 font-display uppercase tracking-wider">
                  Chassis #{profile.car.raceNumber} • {profile.car.bodyId.toUpperCase()}
                </div>
              </div>
            </div>

            {/* Quick Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="motorsport-card rounded-xl p-4">
                <div className="text-xs uppercase text-slate-400">Best Speed</div>
                <div className="font-display text-2xl font-black text-[#00E5FF] mt-1">
                  {profile.bestWpm} <span className="text-xs font-normal text-slate-400">WPM</span>
                </div>
              </div>
              <div className="motorsport-card rounded-xl p-4">
                <div className="text-xs uppercase text-slate-400">Avg Accuracy</div>
                <div className="font-display text-2xl font-black text-emerald-400 mt-1">
                  {profile.avgAccuracy}%
                </div>
              </div>
              <div className="motorsport-card rounded-xl p-4">
                <div className="text-xs uppercase text-slate-400">Online Wins</div>
                <div className="font-display text-2xl font-black text-white mt-1">
                  {profile.wins}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    / {profile.totalRaces} races
                  </span>
                </div>
              </div>
              <div className="motorsport-card rounded-xl p-4">
                <div className="text-xs uppercase text-slate-400">Garage Bank</div>
                <div className="font-display text-2xl font-black text-amber-300 mt-1">
                  {profile.coins} <span className="text-xs font-normal text-slate-400">Coins</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'multiplayer' && (
          <MultiplayerArena profile={profile} onProfileUpdated={setProfile} />
        )}

        {tab === 'practice' && <OfflinePracticeArena profile={profile} />}

        {tab === 'garage' && <GarageScreen profile={profile} onProfileUpdated={setProfile} />}

        {tab === 'cities' && (
          <CitiesScreen
            profile={profile}
            onProfileUpdated={setProfile}
            onGoRace={() => setTab('multiplayer')}
          />
        )}

        {tab === 'leaderboard' && <LeaderboardScreen currentPlayerId={profile.id} />}

        {tab === 'profile' && (
          <ProfileSettingsScreen
            profile={profile}
            onProfileUpdated={setProfile}
            onLogout={() => void handleLogout()}
          />
        )}
      </main>
    </div>
  );
}

export default App;
