import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '@formula-typing/shared';
import { apiClient } from '../services/apiClient';

interface LeaderboardScreenProps {
  currentPlayerId: string;
}

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({ currentPlayerId }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getLeaderboard();
      setEntries(res.leaderboard);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-black tracking-wide text-white">
            GLOBAL LEADERBOARD
          </h2>
          <p className="text-sm text-slate-400">
            Public anonymous racing rankings — email identities are never exposed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="motorsport-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-black/40 border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-4">Level</th>
                <th className="py-3 px-4">Wins</th>
                <th className="py-3 px-4">Best WPM</th>
                <th className="py-3 px-4">Avg Accuracy</th>
                <th className="py-3 px-4">XP</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    {loading ? 'Loading telemetry...' : 'No ranked races recorded yet.'}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isMe = entry.playerId === currentPlayerId;
                  return (
                    <tr
                      key={entry.playerId}
                      className={`border-b border-white/5 ${
                        isMe ? 'bg-[#E10600]/15 text-white font-semibold' : 'text-slate-300'
                      }`}
                    >
                      <td className="py-3 px-4 font-display">
                        {entry.rank <= 3 ? (
                          <span className="inline-flex items-center gap-1 text-amber-400">
                            <Trophy className="w-3.5 h-3.5" /> #{entry.rank}
                          </span>
                        ) : (
                          `#${entry.rank}`
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-3 w-3 rounded-full ring-1 ring-white/25"
                            style={{ backgroundColor: entry.primaryColor }}
                          />
                          <span>{entry.displayName}</span>
                          {isMe && (
                            <span className="rounded bg-[#E10600] px-1.5 py-0.5 text-[10px] font-bold">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">LVL {entry.level}</td>
                      <td className="py-3 px-4 font-bold text-emerald-400">{entry.wins}</td>
                      <td className="py-3 px-4 font-mono-code text-[#00E5FF]">{entry.bestWpm}</td>
                      <td className="py-3 px-4">{entry.avgAccuracy}%</td>
                      <td className="py-3 px-4 text-slate-400">{entry.xp}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
