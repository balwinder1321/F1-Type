import React, { useEffect, useRef, useState } from 'react';
import { Flame, Keyboard, ShieldAlert, Zap } from 'lucide-react';
import { PHYSICS_CONSTANTS } from '@formula-typing/shared';

interface TypingConsoleProps {
  sentences: string[];
  sentenceIndex: number;
  charIndex: number;
  disabled: boolean;
  wpm: number;
  accuracy: number;
  speed: number;
  boostMeter: number;
  boostActive: boolean;
  combo: number;
  remainingMs: number;
  errorFlash: boolean;
  warningMessage?: string | null;
  onCharTyped: (char: string) => void;
  onActivateBoost: () => void;
}

const TOUCH_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['SHIFT', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '.', ','],
  ['SPACE']
];

export const TypingConsole: React.FC<TypingConsoleProps> = ({
  sentences,
  sentenceIndex,
  charIndex,
  disabled,
  wpm,
  accuracy,
  speed,
  boostMeter,
  boostActive,
  combo,
  remainingMs,
  errorFlash,
  warningMessage,
  onCharTyped,
  onActivateBoost
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [mobileValue, setMobileValue] = useState('');
  const [showVirtualKeyboard, setShowVirtualKeyboard] = useState(false);
  const [shiftActive, setShiftActive] = useState(false);

  const currentSentence = sentences[sentenceIndex] || '';
  const nextSentence = sentences[sentenceIndex + 1] || '';
  const canBoost = !disabled && !boostActive && boostMeter >= PHYSICS_CONSTANTS.BOOST_MIN_ACTIVATION;

  useEffect(() => {
    if (!disabled) {
      inputRef.current?.focus();
    }
  }, [disabled, sentenceIndex]);

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if (disabled || !e.isTrusted) return;
      if (e.key === 'Enter' || (e.key === 'Tab' && canBoost)) {
        e.preventDefault();
        if (canBoost) onActivateBoost();
        return;
      }
      // If user is typing anywhere on page without focusing the input, route single printable keys
      if (
        document.activeElement !== inputRef.current &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.length === 1
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        onCharTyped(e.key);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [disabled, canBoost, onActivateBoost, onCharTyped]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled || !e.nativeEvent.isTrusted) {
      setMobileValue('');
      return;
    }
    const val = e.target.value;
    setMobileValue('');
    if (!val) return;
    // Block multi-char paste bursts
    if (val.length > 2) return;
    onCharTyped(val[val.length - 1]);
  };

  const handleVirtualKey = (key: string) => {
    if (disabled) return;
    if (key === 'SHIFT') {
      setShiftActive((s) => !s);
      return;
    }
    if (key === 'SPACE') {
      onCharTyped(' ');
      return;
    }
    const ch = shiftActive ? key.toUpperCase() : key;
    if (shiftActive) setShiftActive(false);
    onCharTyped(ch);
  };

  const secondsLeft = Math.max(0, remainingMs / 1000).toFixed(1);
  const kmh = Math.round(speed * 7.4);

  return (
    <div className="motorsport-card rounded-xl p-4 sm:p-5 space-y-4">
      {/* Live Telemetry Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Timer</div>
          <div
            className={`font-display text-xl font-bold ${
              remainingMs <= 5000 ? 'text-[#E10600]' : 'text-white'
            }`}
          >
            {secondsLeft}s
          </div>
        </div>

        <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Speed</div>
          <div className="font-display text-xl font-bold text-white">
            {kmh} <span className="text-xs font-normal text-slate-400">KM/H</span>
          </div>
        </div>

        <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Typing Pace</div>
          <div className="font-display text-xl font-bold text-[#00E5FF]">
            {wpm} <span className="text-xs font-normal text-slate-400">WPM</span>
          </div>
        </div>

        <div className="rounded-lg bg-black/40 border border-white/5 px-3 py-2">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">Accuracy</div>
          <div className="font-display text-xl font-bold text-emerald-400">{accuracy}%</div>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-lg bg-black/40 border border-white/5 px-3 py-2 flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Streak</div>
            <div className="font-display text-xl font-bold text-amber-400 flex items-center gap-1">
              <Flame className="w-4 h-4" />
              {combo}x
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowVirtualKeyboard((v) => !v)}
            title="Toggle On-Screen Keyboard"
            className={`rounded-md p-1.5 border transition ${
              showVirtualKeyboard
                ? 'border-[#E10600] bg-[#E10600]/20 text-white'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            <Keyboard className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Nitro Boost Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex-1">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[#00E5FF]" />
              Nitro Boost Meter {boostActive ? '— ENGAGED!' : ''}
            </span>
            <span className="font-mono-code text-xs text-[#00E5FF]">{boostMeter}%</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-black/60 border border-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                boostActive
                  ? 'bg-gradient-to-r from-[#00E5FF] via-white to-[#00E5FF]'
                  : canBoost
                  ? 'bg-gradient-to-r from-cyan-500 to-[#00E5FF]'
                  : 'bg-gradient-to-r from-[#E10600] to-amber-500'
              }`}
              style={{ width: `${boostActive ? 100 : boostMeter}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!canBoost}
          onClick={onActivateBoost}
          className={`px-4 py-2 rounded-lg font-display text-xs font-bold tracking-wider uppercase transition cursor-pointer ${
            canBoost
              ? 'bg-[#00E5FF] text-black nitro-ready hover:brightness-110'
              : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
          }`}
        >
          {boostActive ? 'BOOSTING!' : canBoost ? 'FIRE NITRO [ENTER]' : 'NITRO (50%+)'}
        </button>
      </div>

      {warningMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{warningMessage}</span>
        </div>
      )}

      {/* Active Sentence Display + Tap-to-Focus Input */}
      <div
        onClick={() => inputRef.current?.focus()}
        className={`relative cursor-text rounded-xl border p-4 sm:p-5 transition-colors ${
          errorFlash
            ? 'border-[#E10600] bg-[#E10600]/10'
            : 'border-white/15 bg-[#090B0F] hover:border-white/25'
        }`}
      >
        <div className="font-mono-code text-base sm:text-xl leading-relaxed tracking-wide select-none break-words">
          {currentSentence.split('').map((ch, idx) => {
            if (idx < charIndex) {
              return (
                <span key={idx} className="text-emerald-400">
                  {ch}
                </span>
              );
            }
            if (idx === charIndex) {
              return (
                <span
                  key={idx}
                  className={`rounded px-0.5 underline decoration-2 ${
                    errorFlash
                      ? 'bg-[#E10600] text-white decoration-white'
                      : 'bg-[#00E5FF]/25 text-white decoration-[#00E5FF]'
                  }`}
                >
                  {ch === ' ' ? '␣' : ch}
                </span>
              );
            }
            return (
              <span key={idx} className="text-slate-400">
                {ch}
              </span>
            );
          })}
        </div>

        {nextSentence && (
          <div className="mt-3 border-t border-white/5 pt-2 font-mono-code text-xs sm:text-sm text-slate-500 truncate select-none">
            NEXT: {nextSentence}
          </div>
        )}

        {/* Dedicated Accessible Input for Desktop & Mobile Native Keyboard */}
        <div className="mt-3 flex items-center gap-2">
          <label htmlFor="ft-typing-input" className="sr-only">
            Race Typing Input
          </label>
          <input
            id="ft-typing-input"
            name="typingInput"
            ref={inputRef}
            type="text"
            value={mobileValue}
            disabled={disabled}
            onChange={handleInputChange}
            onPaste={(e) => e.preventDefault()}
            onDrop={(e) => e.preventDefault()}
            onCopy={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={
              disabled
                ? 'Wait for lights out...'
                : 'Tap here & type the highlighted text (paste disabled)...'
            }
            className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 font-mono-code text-sm text-white placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
      </div>

      {/* Optional On-Screen Touch Keyboard for Mobile / Tablet */}
      {showVirtualKeyboard && (
        <div className="rounded-xl border border-white/10 bg-black/60 p-2.5 space-y-1.5 select-none">
          {TOUCH_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex justify-center gap-1">
              {row.map((key) => {
                const display =
                  key === 'SPACE'
                    ? 'SPACE'
                    : key === 'SHIFT'
                    ? shiftActive
                      ? 'SHIFT ●'
                      : 'SHIFT'
                    : shiftActive
                    ? key.toUpperCase()
                    : key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleVirtualKey(key)}
                    className={`rounded-md border border-white/10 bg-[#181E27] py-2.5 text-xs font-bold text-white active:bg-[#E10600] ${
                      key === 'SPACE'
                        ? 'flex-1 max-w-[220px]'
                        : key === 'SHIFT'
                        ? 'px-3 bg-slate-800'
                        : 'flex-1 max-w-[38px]'
                    }`}
                  >
                    {display}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
