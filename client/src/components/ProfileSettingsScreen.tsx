import React, { useState } from 'react';
import { LogOut, Shield, UserCheck, Volume2, VolumeX } from 'lucide-react';
import type { PlayerProfile } from '@formula-typing/shared';
import { soundEngine } from '../audio/soundEngine';
import { apiClient } from '../services/apiClient';

interface ProfileSettingsScreenProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onLogout: () => void;
}

export const ProfileSettingsScreen: React.FC<ProfileSettingsScreenProps> = ({
  profile,
  onProfileUpdated,
  onLogout
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [soundEnabled, setSoundEnabled] = useState(soundEngine.enabled);
  const [volume, setVolume] = useState(soundEngine.volume);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiClient.updateDisplayName(displayName.trim());
      onProfileUpdated(res.player);
      setMessage('Racing alias updated!');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleSound = (next: boolean) => {
    setSoundEnabled(next);
    soundEngine.enabled = next;
  };

  const updateVolume = (v: number) => {
    setVolume(v);
    soundEngine.volume = v;
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-2xl font-black tracking-wide text-white">
          DRIVER PROFILE & SETTINGS
        </h2>
        <p className="text-sm text-slate-400">
          Your public identity uses only your racing alias — never your Gmail address.
        </p>
      </div>

      <div className="motorsport-card rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
          <Shield className="w-4 h-4 shrink-0" />
          <span>
            Privacy Active: Public ID <code className="font-mono-code">{profile.id.slice(0, 8)}</code> •{' '}
            {profile.isGuest ? 'Local/Guest Session' : 'Verified Google Account (Email Hidden)'}
          </span>
        </div>

        <form onSubmit={handleSaveName} className="space-y-3">
          <label htmlFor="ft-profile-alias" className="block text-xs uppercase tracking-wider text-slate-400">
            Public Racing Display Name (2–18 chars)
          </label>
          <div className="flex flex-wrap gap-3">
            <input
              id="ft-profile-alias"
              name="displayName"
              type="text"
              value={displayName}
              minLength={2}
              maxLength={18}
              onChange={(e) => setDisplayName(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-white/15 bg-black/50 px-3.5 py-2.5 text-white focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="racing-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 font-display text-xs font-bold uppercase text-white cursor-pointer"
            >
              <UserCheck className="w-4 h-4" /> Save Alias
            </button>
          </div>
          {message && <p className="text-xs text-[#00E5FF]">{message}</p>}
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
          <div className="rounded-lg bg-black/40 p-3">
            <div className="text-[11px] text-slate-400 uppercase">Total Races</div>
            <div className="font-display text-xl font-bold text-white">{profile.totalRaces}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-3">
            <div className="text-[11px] text-slate-400 uppercase">Wins / Losses</div>
            <div className="font-display text-xl font-bold text-emerald-400">
              {profile.wins} / {profile.losses}
            </div>
          </div>
          <div className="rounded-lg bg-black/40 p-3">
            <div className="text-[11px] text-slate-400 uppercase">Peak WPM</div>
            <div className="font-display text-xl font-bold text-[#00E5FF]">{profile.bestWpm}</div>
          </div>
          <div className="rounded-lg bg-black/40 p-3">
            <div className="text-[11px] text-slate-400 uppercase">Avg Accuracy</div>
            <div className="font-display text-xl font-bold text-white">{profile.avgAccuracy}%</div>
          </div>
        </div>
      </div>

      {/* Audio & Account Controls */}
      <div className="motorsport-card rounded-xl p-6 space-y-4">
        <h3 className="font-display text-sm font-bold uppercase text-white">Audio Telemetry</h3>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => toggleSound(!soundEnabled)}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold cursor-pointer ${
              soundEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-white/5 text-slate-400'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Racing SFX Enabled' : 'Muted'}
          </button>

          <div className="flex items-center gap-3 flex-1 max-w-xs">
            <label htmlFor="ft-sfx-volume" className="text-xs text-slate-400">
              Volume
            </label>
            <input
              id="ft-sfx-volume"
              name="sfxVolume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => updateVolume(Number(e.target.value))}
              className="flex-1 accent-[#E10600]"
            />
          </div>
        </div>

        <div className="border-t border-white/10 pt-4 flex justify-end">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
