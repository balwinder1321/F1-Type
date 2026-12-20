import React, { useState } from 'react';
import { Check, Coins, Lock, Palette, Save, Wrench, Zap } from 'lucide-react';
import {
  CAR_BODIES,
  DECALS,
  getUpgradeCost,
  PAINT_SCHEMES,
  UPGRADE_SPECS,
  type CarBodyId,
  type CarCustomization,
  type DecalId,
  type PaintScheme,
  type PlayerProfile,
  type UpgradeKey
} from '@formula-typing/shared';
import { apiClient } from '../services/apiClient';
import { CarPreview } from './CarPreview';

interface GarageScreenProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
}

const COLOR_PRESETS = [
  { name: 'Crimson Red', primary: '#E10600', secondary: '#151922', accent: '#F5F7FA' },
  { name: 'Cyan Apex', primary: '#0284C7', secondary: '#0F172A', accent: '#38BDF8' },
  { name: 'Papaya Gold', primary: '#F97316', secondary: '#18181B', accent: '#FACC15' },
  { name: 'Emerald Works', primary: '#059669', secondary: '#062119', accent: '#D1FAE5' },
  { name: 'Stealth Carbon', primary: '#27272A', secondary: '#09090B', accent: '#E10600' },
  { name: 'Electric Violet', primary: '#7C3AED', secondary: '#1E1B4B', accent: '#F472B6' }
];

export const GarageScreen: React.FC<GarageScreenProps> = ({
  profile,
  onProfileUpdated
}) => {
  const [draftCar, setDraftCar] = useState<CarCustomization>(profile.car);
  const [boostPreview, setBoostPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2800);
  };

  const handleSaveDesign = async () => {
    setBusy(true);
    try {
      const res = await apiClient.updateCar(draftCar);
      onProfileUpdated(res.player);
      showToast('Car livery & chassis saved!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockBody = async (bodyId: CarBodyId) => {
    setBusy(true);
    try {
      const res = await apiClient.unlockBody(bodyId);
      onProfileUpdated(res.player);
      setDraftCar((c) => ({ ...c, bodyId }));
      showToast('New chassis unlocked!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unlock failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUpgrade = async (stat: UpgradeKey) => {
    setBusy(true);
    try {
      const res = await apiClient.upgradeStat(stat);
      onProfileUpdated(res.player);
      showToast(`${stat.toUpperCase()} upgraded!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upgrade failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black tracking-wide text-white">
            GARAGE & PERFORMANCE LAB
          </h2>
          <p className="text-sm text-slate-400">
            Customize your Formula chassis and tune competitive upgrades.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-sm font-bold text-amber-300">
            <Coins className="w-4 h-4" />
            {profile.coins} Coins
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveDesign}
            className="racing-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 font-display text-xs font-bold uppercase text-white cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> Save Livery
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-sm text-[#00E5FF] flex items-center gap-2">
          <Check className="w-4 h-4" /> {statusMsg}
        </div>
      )}

      {/* Live 2D Car Bay */}
      <div className="motorsport-card rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="font-display text-xs uppercase tracking-widest text-slate-400">
            Live 2D Aero Preview — #{draftCar.raceNumber}
          </span>
          <button
            type="button"
            onClick={() => setBoostPreview((b) => !b)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold uppercase cursor-pointer transition ${
              boostPreview
                ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> {boostPreview ? 'Nitro Active' : 'Test Nitro Flame'}
          </button>
        </div>

        <div className="flex items-center justify-center rounded-xl bg-gradient-to-b from-[#090B0E] to-[#131822] border border-white/5 py-6 px-4">
          <CarPreview car={draftCar} width={440} height={154} animate boostPreview={boostPreview} />
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Livery & Chassis Customizer */}
        <div className="motorsport-card rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2 font-display text-sm font-bold uppercase text-white">
            <Palette className="w-4 h-4 text-[#E10600]" /> Paint, Decals & Chassis
          </div>

          {/* Chassis Designs */}
          <div>
            <div className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
              Original 2D Chassis Designs
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {CAR_BODIES.map((body) => {
                const owned = profile.unlockedBodies.includes(body.id);
                const active = draftCar.bodyId === body.id;
                return (
                  <div
                    key={body.id}
                    className={`rounded-xl border p-3 transition ${
                      active
                        ? 'border-[#E10600] bg-[#E10600]/15'
                        : 'border-white/10 bg-black/35'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold text-white">{body.name}</span>
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => setDraftCar((c) => ({ ...c, bodyId: body.id }))}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                            active ? 'bg-[#E10600] text-white' : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {active ? 'Equipped' : 'Select'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || profile.coins < body.unlockCost}
                          onClick={() => handleUnlockBody(body.id)}
                          className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 disabled:opacity-40 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" /> {body.unlockCost}c
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{body.tagline}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Color Pickers */}
          <div>
            <div className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
              Full Color Picker & Team Presets
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() =>
                    setDraftCar((c) => ({
                      ...c,
                      primaryColor: p.primary,
                      secondaryColor: p.secondary,
                      accentColor: p.accent
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/30 cursor-pointer"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.primary }} />
                  {p.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['primaryColor', 'Primary'],
                  ['secondaryColor', 'Secondary'],
                  ['accentColor', 'Accent'],
                  ['wheelColor', 'Wheels']
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  htmlFor={`ft-color-${field}`}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs text-slate-300 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    id={`ft-color-${field}`}
                    name={field}
                    type="color"
                    value={draftCar[field]}
                    onChange={(e) => setDraftCar((c) => ({ ...c, [field]: e.target.value }))}
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Paint Scheme & Decals */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ft-paint-scheme" className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                Paint Scheme
              </label>
              <select
                id="ft-paint-scheme"
                name="paintScheme"
                value={draftCar.paintScheme}
                onChange={(e) =>
                  setDraftCar((c) => ({ ...c, paintScheme: e.target.value as PaintScheme }))
                }
                className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
              >
                {PAINT_SCHEMES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ft-decal-select" className="block text-xs uppercase tracking-wider text-slate-400 mb-1.5">
                Decal & Race Number
              </label>
              <div className="flex gap-2">
                <select
                  id="ft-decal-select"
                  name="decal"
                  value={draftCar.decal}
                  onChange={(e) =>
                    setDraftCar((c) => ({ ...c, decal: e.target.value as DecalId }))
                  }
                  className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-sm text-white"
                >
                  {DECALS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <label htmlFor="ft-race-number" className="sr-only">
                  Race Number
                </label>
                <input
                  id="ft-race-number"
                  name="raceNumber"
                  type="number"
                  min={1}
                  max={99}
                  value={draftCar.raceNumber}
                  onChange={(e) =>
                    setDraftCar((c) => ({
                      ...c,
                      raceNumber: Math.max(1, Math.min(99, Number(e.target.value) || 1))
                    }))
                  }
                  className="w-16 rounded-lg border border-white/15 bg-black/60 px-2 py-2 text-center font-display text-sm text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Performance Upgrades */}
        <div className="motorsport-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-sm font-bold uppercase text-white">
              <Wrench className="w-4 h-4 text-[#00E5FF]" /> Competitive Performance Upgrades
            </div>
            <span className="text-[11px] text-slate-400">Balanced PvP Curve</span>
          </div>

          <div className="space-y-3">
            {UPGRADE_SPECS.map((spec) => {
              const lvl = profile.upgrades[spec.key];
              const isMax = lvl >= spec.maxLevel;
              const cost = getUpgradeCost(spec.key, lvl);
              return (
                <div
                  key={spec.key}
                  className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-bold text-white">
                        {spec.label}{' '}
                        <span className="text-xs font-normal text-[#00E5FF]">
                          • {spec.statLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">{spec.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || isMax || profile.coins < cost}
                      onClick={() => handleUpgrade(spec.key)}
                      className={`shrink-0 rounded-lg px-3.5 py-2 font-display text-xs font-bold uppercase cursor-pointer transition ${
                        isMax
                          ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                          : profile.coins >= cost
                          ? 'bg-[#E10600] text-white hover:brightness-110'
                          : 'bg-white/5 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? 'MAXED' : `Upgrade (${cost}c)`}
                    </button>
                  </div>

                  {/* Level pips */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {Array.from({ length: spec.maxLevel }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-2 rounded-sm ${
                          i < lvl ? 'bg-gradient-to-r from-[#E10600] to-amber-400' : 'bg-white/10'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
