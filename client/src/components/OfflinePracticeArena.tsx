import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Flag, Play, RotateCcw, Settings2, Trophy } from 'lucide-react';
import {
  applyCharacterInput,
  calculateAccuracy,
  calculateWpm,
  CITIES,
  createInitialRacerSimState,
  DEFAULT_CAR_CUSTOMIZATION,
  DEFAULT_UPGRADES,
  generateSentenceSequence,
  getCityById,
  stepRacerPhysics,
  tryActivateBoost,
  type BotDifficulty,
  type CarCustomization,
  type CityId,
  type PlayerProfile,
  type PracticeSettings,
  type RacerPublicState,
  type RacerSimState
} from '@formula-typing/shared';
import { soundEngine } from '../audio/soundEngine';
import { RaceTrackCanvas } from '../phaser/RaceTrackCanvas';
import { TypingConsole } from './TypingConsole';

const PRACTICE_STORAGE_KEY = 'ft_practice_settings_v1';

const DEFAULT_PRACTICE: PracticeSettings = {
  cityId: 'miami',
  botDifficulty: 'medium',
  botCount: 3,
  soundEnabled: true,
  soundVolume: 0.45
};

function loadPracticeSettings(): PracticeSettings {
  try {
    const raw = localStorage.getItem(PRACTICE_STORAGE_KEY);
    if (!raw) return DEFAULT_PRACTICE;
    return { ...DEFAULT_PRACTICE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PRACTICE;
  }
}

interface BotAgent {
  id: string;
  name: string;
  car: CarCustomization;
  sim: RacerSimState;
  baseCps: number; // characters per second
  errorRate: number;
  charAccumulator: number;
}

const BOT_PRESETS: Array<{ name: string; primary: string; secondary: string; num: number }> = [
  { name: 'Apex Bot Alpha', primary: '#3B82F6', secondary: '#0F172A', num: 14 },
  { name: 'Vortex AI', primary: '#10B981', secondary: '#111827', num: 22 },
  { name: 'Phantom Telemetry', primary: '#F59E0B', secondary: '#1E293B', num: 44 },
  { name: 'Kronos Mk-II', primary: '#A855F7', secondary: '#111827', num: 88 },
  { name: 'Nova Overdrive', primary: '#EC4899', secondary: '#0F172A', num: 99 }
];

interface OfflinePracticeArenaProps {
  profile: PlayerProfile | null;
}

export const OfflinePracticeArena: React.FC<OfflinePracticeArenaProps> = ({ profile }) => {
  const [settings, setSettings] = useState<PracticeSettings>(loadPracticeSettings);
  const [phase, setPhase] = useState<'setup' | 'countdown' | 'racing' | 'finished'>('setup');
  const [countdownMs, setCountdownMs] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [sentences, setSentences] = useState<string[]>([]);
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [errorFlash, setErrorFlash] = useState(false);
  const [racers, setRacers] = useState<RacerPublicState[]>([]);

  const playerSimRef = useRef<RacerSimState>(createInitialRacerSimState());
  const botsRef = useRef<BotAgent[]>([]);
  const elapsedRef = useRef(0);
  const lastBeptSecRef = useRef(4);

  const city = useMemo(() => getCityById(settings.cityId), [settings.cityId]);
  const playerId = profile?.id ?? 'local-practice-driver';
  const playerCar = profile?.car ?? DEFAULT_CAR_CUSTOMIZATION;
  const playerUpgrades = profile?.upgrades ?? DEFAULT_UPGRADES;

  useEffect(() => {
    try {
      localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  const buildSnapshot = useCallback(
    (elapsed: number): RacerPublicState[] => {
      const pSim = playerSimRef.current;
      const list: Array<{
        id: string;
        name: string;
        car: CarCustomization;
        sim: RacerSimState;
        lane: number;
        isBot: boolean;
      }> = [
        {
          id: playerId,
          name: profile?.displayName ?? 'You (Practice)',
          car: playerCar,
          sim: pSim,
          lane: 0,
          isBot: false
        },
        ...botsRef.current.map((b, idx) => ({
          id: b.id,
          name: b.name,
          car: b.car,
          sim: b.sim,
          lane: idx + 1,
          isBot: true
        }))
      ];

      const sorted = [...list].sort((a, b) => {
        if (a.sim.finished && b.sim.finished) {
          return (a.sim.finishTimeMs ?? 0) - (b.sim.finishTimeMs ?? 0);
        }
        if (a.sim.finished) return -1;
        if (b.sim.finished) return 1;
        return b.sim.distance - a.sim.distance;
      });

      const posMap = new Map(sorted.map((item, idx) => [item.id, idx + 1]));

      return list.map((item) => ({
        playerId: item.id,
        displayName: item.name,
        car: item.car,
        upgrades: item.isBot ? DEFAULT_UPGRADES : playerUpgrades,
        lane: item.lane,
        distance: Number(item.sim.distance.toFixed(2)),
        progress: Number(Math.min(100, (item.sim.distance / city.targetDistance) * 100).toFixed(1)),
        speed: Number(item.sim.speed.toFixed(1)),
        wpm: calculateWpm(item.sim.correctChars, elapsed),
        accuracy: calculateAccuracy(item.sim.correctChars, item.sim.totalChars),
        boostMeter: Math.round(item.sim.boostMeter),
        boostActive: item.sim.boostActive,
        combo: item.sim.combo,
        finished: item.sim.finished,
        finishTimeMs: item.sim.finishTimeMs,
        position: posMap.get(item.id) ?? 1,
        connected: true,
        ready: true,
        isBot: item.isBot
      }));
    },
    [city.targetDistance, playerCar, playerId, playerUpgrades, profile?.displayName]
  );

  const startPracticeRace = () => {
    const seq = generateSentenceSequence(settings.cityId, 20);
    setSentences(seq);
    setSentenceIndex(0);
    setCharIndex(0);
    setErrorFlash(false);

    playerSimRef.current = createInitialRacerSimState();
    elapsedRef.current = 0;
    lastBeptSecRef.current = 4;

    const baseWpmByDiff: Record<BotDifficulty, number> = {
      easy: 36,
      medium: 60,
      hard: 92,
      adaptive: Math.max(45, profile?.bestWpm ? Math.round(profile.bestWpm * 0.9) : 58)
    };
    const errorByDiff: Record<BotDifficulty, number> = {
      easy: 0.08,
      medium: 0.04,
      hard: 0.018,
      adaptive: 0.035
    };

    const bots: BotAgent[] = [];
    for (let i = 0; i < settings.botCount; i++) {
      const preset = BOT_PRESETS[i % BOT_PRESETS.length];
      const wpmVariance = (i - 1) * 4 + (Math.random() * 6 - 3);
      const targetWpm = Math.max(24, baseWpmByDiff[settings.botDifficulty] + wpmVariance);
      bots.push({
        id: `bot-${i}`,
        name: preset.name,
        car: {
          ...DEFAULT_CAR_CUSTOMIZATION,
          primaryColor: preset.primary,
          secondaryColor: preset.secondary,
          raceNumber: preset.num,
          paintScheme: i % 2 === 0 ? 'two-tone' : 'chevron'
        },
        sim: createInitialRacerSimState(),
        baseCps: (targetWpm * 5) / 60,
        errorRate: errorByDiff[settings.botDifficulty],
        charAccumulator: 0
      });
    }
    botsRef.current = bots;

    setRacers(buildSnapshot(0));
    setCountdownMs(3200);
    setElapsedMs(0);
    setPhase('countdown');
  };

  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing') return;

    let lastTime = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dtMs = Math.min(100, now - lastTime);
      lastTime = now;

      if (phase === 'countdown') {
        setCountdownMs((prev) => {
          const next = prev - dtMs;
          const sec = Math.ceil(next / 1000);
          if (sec < lastBeptSecRef.current && sec >= 1) {
            lastBeptSecRef.current = sec;
            soundEngine.playCountdownBeep(false);
          }
          if (next <= 0) {
            soundEngine.playCountdownBeep(true);
            setPhase('racing');
            return 0;
          }
          return next;
        });
        return;
      }

      elapsedRef.current += dtMs;
      const currentElapsed = elapsedRef.current;
      setElapsedMs(currentElapsed);

      stepRacerPhysics(
        playerSimRef.current,
        dtMs,
        city.targetDistance,
        currentElapsed,
        playerUpgrades
      );

      // Step AI bots
      const playerRollingWpm = calculateWpm(playerSimRef.current.correctChars, currentElapsed);
      for (const bot of botsRef.current) {
        if (bot.sim.finished) continue;

        let effectiveCps = bot.baseCps;
        if (settings.botDifficulty === 'adaptive' && currentElapsed > 3000 && playerRollingWpm > 15) {
          const adaptiveWpm = playerRollingWpm * 0.96 + 4;
          effectiveCps = (adaptiveWpm * 5) / 60;
        }

        bot.charAccumulator += effectiveCps * (dtMs / 1000);
        while (bot.charAccumulator >= 1) {
          bot.charAccumulator -= 1;
          const hit = Math.random() > bot.errorRate;
          applyCharacterInput(bot.sim, hit, DEFAULT_UPGRADES, currentElapsed);
          if (bot.sim.boostMeter >= 85 && Math.random() > 0.45) {
            tryActivateBoost(bot.sim, DEFAULT_UPGRADES);
          }
        }

        stepRacerPhysics(bot.sim, dtMs, city.targetDistance, currentElapsed, DEFAULT_UPGRADES);
      }

      const snap = buildSnapshot(currentElapsed);
      setRacers(snap);
      const localNow = snap.find((r) => r.playerId === playerId);
      if (localNow) {
        soundEngine.updateEngineSpeed(localNow.speed, localNow.boostActive);
      }

      const durationMs = city.raceDurationSec * 1000;
      const allFinished = snap.every((r) => r.finished);
      if (allFinished || currentElapsed >= durationMs) {
        const localPos = snap.find((r) => r.playerId === playerId)?.position ?? 2;
        soundEngine.playFinish(localPos === 1);
        setPhase('finished');
      }
    }, 50);

    return () => {
      window.clearInterval(interval);
    };
  }, [phase, city, playerUpgrades, settings.botDifficulty, buildSnapshot, playerId]);

  useEffect(() => {
    if (phase === 'setup') {
      soundEngine.stopEngineLoop();
    }
  }, [phase]);

  useEffect(() => {
    return () => soundEngine.stopEngineLoop();
  }, []);

  const handleCharTyped = useCallback(
    (char: string) => {
      if (phase !== 'racing') return;
      const sentence = sentences[sentenceIndex];
      if (!sentence || playerSimRef.current.finished) return;

      const expected = sentence[charIndex];
      const correct = char === expected;

      applyCharacterInput(playerSimRef.current, correct, playerUpgrades, elapsedRef.current);

      if (correct) {
        soundEngine.playKeyHit(playerSimRef.current.combo);
        setErrorFlash(false);
        if (charIndex + 1 >= sentence.length) {
          const nextIdx = sentenceIndex + 1;
          setSentenceIndex(nextIdx);
          setCharIndex(0);
          if (nextIdx >= sentences.length - 4) {
            setSentences((prev) => [...prev, ...generateSentenceSequence(settings.cityId, 10)]);
          }
        } else {
          setCharIndex((c) => c + 1);
        }
      } else {
        soundEngine.playKeyError();
        setErrorFlash(true);
        window.setTimeout(() => setErrorFlash(false), 180);
      }
    },
    [phase, sentences, sentenceIndex, charIndex, playerUpgrades, settings.cityId]
  );

  const handleActivateBoost = useCallback(() => {
    if (phase !== 'racing') return;
    if (tryActivateBoost(playerSimRef.current, playerUpgrades)) {
      soundEngine.playBoost();
    }
  }, [phase, playerUpgrades]);

  const localSnapshot = racers.find((r) => r.playerId === playerId);
  const ranked = [...racers].sort((a, b) => a.position - b.position);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-xs font-semibold text-emerald-300 mb-1">
            <Bot className="w-3.5 h-3.5" /> OFFLINE AI PRACTICE • ZERO IMPACT ON ONLINE RANK
          </div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            PRACTICE ARENA — {city.name.toUpperCase()}
          </h2>
        </div>

        {phase !== 'setup' && (
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
          >
            Change Practice Setup
          </button>
        )}
      </div>

      {phase === 'setup' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="motorsport-card rounded-xl p-5 lg:col-span-2 space-y-5">
            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-300">
              <Settings2 className="w-4 h-4 text-[#E10600]" />
              Configure Offline Session
            </div>

            <div>
              <div className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
                Circuit (All circuits open for offline training)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CITIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, cityId: c.id as CityId }))}
                    className={`rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                      settings.cityId === c.id
                        ? 'border-[#E10600] bg-[#E10600]/20 text-white'
                        : 'border-white/10 bg-black/30 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display text-xs font-bold">{c.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {c.difficulty} • {c.raceDurationSec}s
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
                  AI Opponent Difficulty
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['easy', 'medium', 'hard', 'adaptive'] as BotDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, botDifficulty: d }))}
                      className={`rounded-lg border px-3 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                        settings.botDifficulty === d
                          ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                          : 'border-white/10 bg-black/30 text-slate-300'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ft-bot-count" className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
                  AI Grid Size ({settings.botCount} Bots)
                </label>
                <input
                  id="ft-bot-count"
                  name="botCount"
                  type="range"
                  min={1}
                  max={5}
                  value={settings.botCount}
                  onChange={(e) => setSettings((s) => ({ ...s, botCount: Number(e.target.value) }))}
                  className="w-full accent-[#E10600]"
                />
                <div className="flex justify-between text-xs text-slate-500 mt-1">
                  <span>1v1 Duel</span>
                  <span>6-Car Grid</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={startPracticeRace}
              className="racing-btn-primary w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg px-7 py-3 font-display text-sm font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              <Play className="w-4 h-4" /> Start Offline Practice
            </button>
          </div>

          <div className="motorsport-card rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Circuit Briefing: {city.name}
            </h3>
            <p className="text-sm text-slate-300">{city.description}</p>
            <div className="space-y-2 pt-2 text-xs text-slate-400 border-t border-white/10">
              <div className="flex justify-between">
                <span>Duration</span>
                <span className="text-white font-semibold">{city.raceDurationSec} Seconds</span>
              </div>
              <div className="flex justify-between">
                <span>Track Distance</span>
                <span className="text-white font-semibold">{city.targetDistance} Meters</span>
              </div>
              <div className="flex justify-between">
                <span>Typing Difficulty</span>
                <span className="text-[#00E5FF] font-semibold">{city.difficulty}</span>
              </div>
              <div className="flex justify-between">
                <span>Adaptive Bots</span>
                <span className="text-emerald-400 font-semibold">
                  {settings.botDifficulty === 'adaptive' ? 'Matches Your WPM' : settings.botDifficulty.toUpperCase()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {(phase === 'countdown' || phase === 'racing' || phase === 'finished') && (
        <div className="space-y-4 relative">
          {phase === 'countdown' && (
            <div className="rounded-xl border border-[#E10600]/50 bg-[#E10600]/15 py-3 text-center">
              <span className="font-display text-2xl sm:text-3xl font-black tracking-widest text-white">
                LIGHTS OUT IN {Math.max(1, Math.ceil(countdownMs / 1000))}...
              </span>
            </div>
          )}

          <RaceTrackCanvas
            cityId={settings.cityId}
            racers={racers}
            localPlayerId={playerId}
            targetDistance={city.targetDistance}
            status={phase}
          />

          {phase !== 'finished' ? (
            <TypingConsole
              sentences={sentences}
              sentenceIndex={sentenceIndex}
              charIndex={charIndex}
              disabled={phase !== 'racing'}
              wpm={localSnapshot?.wpm ?? 0}
              accuracy={localSnapshot?.accuracy ?? 100}
              speed={localSnapshot?.speed ?? 0}
              boostMeter={localSnapshot?.boostMeter ?? 0}
              boostActive={localSnapshot?.boostActive ?? false}
              combo={localSnapshot?.combo ?? 0}
              remainingMs={Math.max(0, city.raceDurationSec * 1000 - elapsedMs)}
              errorFlash={errorFlash}
              onCharTyped={handleCharTyped}
              onActivateBoost={handleActivateBoost}
            />
          ) : (
            <div className="motorsport-card rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#E10600]/20 p-3 text-[#E10600]">
                    <Trophy className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">
                      PRACTICE COMPLETE — P{localSnapshot?.position ?? 1}
                    </h3>
                    <p className="text-sm text-slate-400">
                      Offline practice stats are local only and do not affect online leaderboard.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startPracticeRace}
                    className="racing-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 font-display text-xs font-bold uppercase text-white cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> Race Again
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                      <th className="py-2 pr-4">Pos</th>
                      <th className="py-2 pr-4">Driver</th>
                      <th className="py-2 pr-4">WPM</th>
                      <th className="py-2 pr-4">Accuracy</th>
                      <th className="py-2 pr-4">Distance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((r) => (
                      <tr
                        key={r.playerId}
                        className={`border-b border-white/5 ${
                          r.playerId === playerId ? 'bg-[#E10600]/10 font-bold text-white' : 'text-slate-300'
                        }`}
                      >
                        <td className="py-2.5 pr-4 font-display text-[#E10600]">P{r.position}</td>
                        <td className="py-2.5 pr-4 flex items-center gap-2">
                          <Flag className="w-3.5 h-3.5 text-slate-400" />
                          {r.displayName}
                          {r.isBot && (
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                              AI
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 font-mono-code text-[#00E5FF]">{r.wpm}</td>
                        <td className="py-2.5 pr-4">{r.accuracy}%</td>
                        <td className="py-2.5 pr-4">{Math.round(r.distance)}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
