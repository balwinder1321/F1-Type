import React, { useState } from 'react';
import { Bot, Gauge, KeyRound, Lock, Mail, ShieldCheck, Sparkles, UserPlus, Zap } from 'lucide-react';
import { DEFAULT_CAR_CUSTOMIZATION } from '@formula-typing/shared';
import { isFirebaseConfigured } from '../services/firebaseClient';
import { CarPreview } from './CarPreview';

interface LoginScreenProps {
  onCredentialLogin: (email: string, password: string) => Promise<void>;
  onCredentialRegister: (email: string, password: string, displayName: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onGuestLogin: (driverName: string) => Promise<void>;
  onOfflinePractice: () => void;
  authError: string | null;
  loading: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onCredentialLogin,
  onCredentialRegister,
  onGoogleLogin,
  onGuestLogin,
  onOfflinePractice,
  authError,
  loading
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'guest'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [guestName, setGuestName] = useState('ApexRacer');
  const fbReady = isFirebaseConfigured();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      void onCredentialLogin(email, password);
    } else if (mode === 'register') {
      void onCredentialRegister(email, password, displayName);
    } else {
      void onGuestLogin(guestName);
    }
  };

  return (
    <div className="min-h-screen carbon-bg flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-8 items-center">
        {/* Hero Pitch & Live Silhouette */}
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E10600]/40 bg-[#E10600]/15 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-[#FF5A52]">
            <Zap className="w-3.5 h-3.5" /> Real-Time 2D Typing Motorsport
          </div>

          <img
            src="/logo.jpg"
            alt="FORMULA TYPING"
            className="w-full max-w-md rounded-xl object-contain mix-blend-screen drop-shadow-[0_10px_25px_rgba(225,6,0,0.3)]"
          />

          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            Every accurate keystroke pushes your Formula chassis down the straight. Chain streaks to
            charge nitro boost, out-pace live online rivals across 7 international circuits, and tune
            your custom livery.
          </p>

          <div className="motorsport-card rounded-2xl p-5 border border-white/10">
            <CarPreview
              car={{ ...DEFAULT_CAR_CUSTOMIZATION, paintScheme: 'two-tone' }}
              width={400}
              height={140}
              animate
              boostPreview
            />
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-white/5 p-3 border border-white/5">
              <Gauge className="w-4 h-4 text-[#00E5FF] mb-1" />
              <div className="font-bold text-white">30s Miami Sprint</div>
              <div className="text-slate-400">Authoritative 20Hz</div>
            </div>
            <div className="rounded-lg bg-white/5 p-3 border border-white/5">
              <Sparkles className="w-4 h-4 text-amber-400 mb-1" />
              <div className="font-bold text-white">7 World Cities</div>
              <div className="text-slate-400">3 wins to unlock</div>
            </div>
            <div className="rounded-lg bg-white/5 p-3 border border-white/5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 mb-1" />
              <div className="font-bold text-white">HttpOnly Auth</div>
              <div className="text-slate-400">Zero key exposure</div>
            </div>
          </div>
        </div>

        {/* Auth Panel */}
        <div className="motorsport-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">DRIVER AUTHENTICATION</h2>
            <p className="text-xs text-slate-400 mt-1">
              Encrypted HttpOnly session stays signed in on this device until you sign out.
            </p>
          </div>

          {authError && (
            <div className="rounded-lg border border-[#E10600]/60 bg-[#E10600]/15 px-4 py-3 text-sm text-red-200">
              {authError}
            </div>
          )}

          {/* Google Sign-In */}
          <button
            type="button"
            disabled={loading || !fbReady}
            onClick={() => void onGoogleLogin()}
            className={`w-full rounded-xl py-3 px-5 font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-3 transition ${
              fbReady
                ? 'bg-white text-black hover:bg-slate-100 cursor-pointer'
                : 'bg-white/10 text-slate-400 border border-white/10 cursor-not-allowed'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            {fbReady
              ? 'Continue with Google Account'
              : 'Google Sign-In (Add VITE_FIREBASE_* to client/.env)'}
          </button>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/50 p-1 border border-white/10 text-xs font-bold uppercase">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`rounded-lg py-2 transition cursor-pointer ${
                mode === 'login' ? 'bg-[#E10600] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`rounded-lg py-2 transition cursor-pointer ${
                mode === 'register' ? 'bg-[#E10600] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => setMode('guest')}
              className={`rounded-lg py-2 transition cursor-pointer ${
                mode === 'guest' ? 'bg-[#E10600] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Quick Guest
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode !== 'guest' ? (
              <>
                {mode === 'register' && (
                  <div>
                    <label htmlFor="ft-display-name" className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                      Public Racing Alias (2–18 chars)
                    </label>
                    <input
                      id="ft-display-name"
                      name="displayName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={18}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="TurboShadow"
                      className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="ft-email" className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                    Email Address (Private — Never Shown to Racers)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="ft-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="driver@example.com"
                      className="w-full rounded-xl border border-white/15 bg-black/50 pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ft-password" className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                    Password (Min 8 characters)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="ft-password"
                      name="password"
                      type="password"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/15 bg-black/50 pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="ft-guest-name" className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                  Anonymous Racing Alias
                </label>
                <input
                  id="ft-guest-name"
                  name="guestName"
                  type="text"
                  value={guestName}
                  minLength={2}
                  maxLength={18}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter Driver Name"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 text-sm text-white focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="racing-btn-primary w-full rounded-xl py-3 font-display text-xs font-bold uppercase tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {mode === 'login' && <KeyRound className="w-4 h-4" />}
              {mode === 'register' && <UserPlus className="w-4 h-4" />}
              {loading
                ? 'Securing Session...'
                : mode === 'login'
                ? 'Sign In & Remember Device'
                : mode === 'register'
                ? 'Create Secured Account'
                : 'Enter as Guest'}
            </button>
          </form>

          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={onOfflinePractice}
              className="w-full rounded-xl border border-emerald-500/35 bg-emerald-500/10 py-2.5 px-4 font-display text-xs font-bold uppercase tracking-wider text-emerald-300 hover:bg-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Bot className="w-4 h-4" /> Play Offline Practice (No Server Needed)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
