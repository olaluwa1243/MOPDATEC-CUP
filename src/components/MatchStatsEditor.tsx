'use client';

import { Match } from '@/lib/types';

type StatKey =
  | 'home_yellow'
  | 'away_yellow'
  | 'home_red'
  | 'away_red'
  | 'home_corners'
  | 'away_corners';

interface Props {
  match: Match;
  homeName: string;
  awayName: string;
  onChange: (patch: Partial<Match>) => void;
}

function Stepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, value - 1))}
        className="h-7 w-7 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
      >
        -
      </button>
      <span className="w-6 text-center text-sm font-bold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="h-7 w-7 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
      >
        +
      </button>
    </div>
  );
}

export default function MatchStatsEditor({ match, homeName, awayName, onChange }: Props) {
  const rows: { label: string; home: StatKey; away: StatKey; chip: string }[] = [
    { label: 'Yellow cards', home: 'home_yellow', away: 'away_yellow', chip: 'bg-yellow-400' },
    { label: 'Red cards', home: 'home_red', away: 'away_red', chip: 'bg-red-600' },
    { label: 'Corners', home: 'home_corners', away: 'away_corners', chip: 'bg-emerald-600' },
  ];

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
        <span className="truncate text-left">{homeName}</span>
        <span className="text-center">Stats</span>
        <span className="truncate text-right">{awayName}</span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <div className="flex justify-start">
              <Stepper
                value={match[r.home]}
                onChange={(n) => onChange({ [r.home]: n } as Partial<Match>)}
              />
            </div>
            <div className="flex w-24 items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <span className={`inline-block h-3 w-2.5 rounded-[2px] ${r.chip}`} />
              {r.label}
            </div>
            <div className="flex justify-end">
              <Stepper
                value={match[r.away]}
                onChange={(n) => onChange({ [r.away]: n } as Partial<Match>)}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
