import React, { useState } from 'react';
import { CheckCircle2, Flag, Lock, MapPin, Timer, Trophy } from 'lucide-react';
import { CITIES, type CityId, type PlayerProfile } from '@formula-typing/shared';
import { apiClient } from '../services/apiClient';

interface CitiesScreenProps {
  profile: PlayerProfile;
  onProfileUpdated: (profile: PlayerProfile) => void;
  onGoRace: () => void;
}

export const CitiesScreen: React.FC<CitiesScreenProps> = ({
  profile,
  onProfileUpdated,
  onGoRace
}) => {
  const [busyCity, setBusyCity] = useState<CityId | null>(null);

  const handleSelectCity = async (cityId: CityId) => {
    setBusyCity(cityId);
    try {
      const res = await apiClient.selectCity(cityId);
      onProfileUpdated(res.player);
      onGoRace();
    } finally {
      setBusyCity(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-black tracking-wide text-white">
          WORLD TOUR CIRCUITS
        </h2>
        <p className="text-sm text-slate-400">
          Win 3 online ranked races in your current city to unlock the next international circuit.
        </p>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {CITIES.map((city) => {
          const prog = profile.cityProgress[city.id] ?? {
            wins: 0,
            races: 0,
            bestWpm: 0,
            unlocked: city.id === 'miami'
          };
          const unlocked = city.id === 'miami' || prog.unlocked;
          const isCurrent = profile.currentCity === city.id;
          const pct = Math.min(100, Math.round((prog.wins / city.winsRequiredToUnlockNext) * 100));

          return (
            <div
              key={city.id}
              className={`motorsport-card rounded-2xl overflow-hidden flex flex-col border transition ${
                isCurrent
                  ? 'border-[#E10600]'
                  : unlocked
                  ? 'border-white/10 hover:border-white/25'
                  : 'border-white/5 opacity-65'
              }`}
            >
              {/* Atmospheric City Header */}
              <div
                className="h-24 p-4 flex flex-col justify-between relative"
                style={{
                  background: `linear-gradient(135deg, ${city.theme.skyTop}, ${city.theme.skyBottom})`
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded bg-black/50 px-2 py-0.5 font-display text-[10px] font-bold uppercase text-white">
                    Stage {city.order} • {city.difficulty}
                  </span>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" /> UNLOCKED
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                      <Lock className="w-3 h-3" /> LOCKED
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display text-xl font-black text-white drop-shadow">
                    {city.name.toUpperCase()}
                  </h3>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#00E5FF]">
                    <MapPin className="w-3.5 h-3.5" /> {city.circuitName} ({city.country})
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{city.description}</p>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center rounded-lg bg-black/40 p-2 border border-white/5 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Duration</div>
                      <div className="font-bold text-white flex items-center justify-center gap-1">
                        <Timer className="w-3 h-3 text-[#E10600]" /> {city.raceDurationSec}s
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Best WPM</div>
                      <div className="font-bold text-[#00E5FF]">{prog.bestWpm}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Win Prize</div>
                      <div className="font-bold text-amber-300">{city.rewardCoinsWin}c</div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span className="flex items-center gap-1">
                        <Trophy className="w-3 h-3 text-amber-400" /> City Wins
                      </span>
                      <span className="text-white font-semibold">
                        {prog.wins} / {city.winsRequiredToUnlockNext} to unlock next
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#E10600] to-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked || busyCity === city.id}
                    onClick={() => handleSelectCity(city.id)}
                    className={`w-full rounded-lg py-2.5 font-display text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition ${
                      unlocked
                        ? 'racing-btn-primary text-white cursor-pointer'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    {!unlocked
                      ? 'Win 3 in Previous City'
                      : busyCity === city.id
                      ? 'Selecting...'
                      : `Race ${city.name}`}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
