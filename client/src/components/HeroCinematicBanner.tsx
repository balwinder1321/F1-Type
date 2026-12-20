import React, { useState } from 'react';
import { Film, X } from 'lucide-react';

interface HeroCinematicBackgroundProps {
  className?: string;
}

/**
 * Modular, non-blocking autoplay muted looping 3D MP4 hero backdrop
 * with poster fallback and subtle dark motorsport overlay.
 */
export const HeroCinematicBackground: React.FC<HeroCinematicBackgroundProps> = ({
  className = ''
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-2xl ${className}`}
    >
      <video
        className="h-full w-full object-cover opacity-45 scale-[1.02]"
        src="/videos/formula-typing-intro.mp4"
        poster="/videos/formula-typing-poster.jpg"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
      />
      {/* Subtle dark motorsport gradient overlay for crisp text & button contrast */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D10]/95 via-[#0B0D10]/80 to-[#0B0D10]/60" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D10]/90 via-transparent to-[#0B0D10]/40" />
    </div>
  );
};

export const WatchCinematicButton: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-[#E10600]/40 bg-[#E10600]/15 px-4 py-3 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-[#E10600]/30 transition cursor-pointer"
      >
        <Film className="w-4 h-4 text-[#E10600]" /> Watch 3D Intro
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-5xl rounded-2xl border border-white/15 bg-[#0B0D10] p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="font-display text-xs font-bold uppercase tracking-widest text-slate-300">
                FORMULA TYPING — 30s 3D Grand Prix Cinematic (1920×1080)
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-[#E10600] hover:text-white cursor-pointer"
                aria-label="Close Cinematic"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              className="w-full aspect-video rounded-xl bg-black"
              src="/videos/formula-typing-intro.mp4"
              poster="/videos/formula-typing-poster.jpg"
              controls
              autoPlay
              playsInline
            />
          </div>
        </div>
      )}
    </>
  );
};
