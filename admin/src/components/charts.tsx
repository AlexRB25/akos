"use client";

import { useState, type ReactNode } from "react";

/** Mark color for single-series charts (Akos red). */
const MARK = "#D0131A";

export function StatTile({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const niceMax = (value: number) => {
  if (value <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / step) * step;
};

/**
 * Vertical bars over days (one series, so the title names it and there is no legend). Thin bars with a 2px gap,
 * rounded data ends on the baseline, three recessive gridlines, a tooltip per bar and a table view.
 */
export function DayBars({ title, data }: { title: string; data: { day: string; value: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const label = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", day: "numeric", month: "short" });

  return (
    <section className="card">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-base">{title}</h2>
        <span className="text-xs text-muted">
          {total} en 30 días ·{" "}
          <button type="button" className="cursor-pointer underline" onClick={() => setTable(!table)}>
            {table ? "Ver gráfica" : "Ver tabla"}
          </button>
        </span>
      </div>
      {table ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Día</th>
                <th className="num">Cantidad</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.day}>
                  <td>{label(d.day)}</td>
                  <td className="num">{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <div className="flex h-44 gap-2">
            <div className="flex flex-col justify-between text-right text-[10px] text-muted tabular-nums">
              <span>{max}</span>
              <span>{max / 2}</span>
              <span>0</span>
            </div>
            <div className="relative flex-1">
              {[0, 0.5, 1].map((f) => (
                <div key={f} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${f * 100}%` }} />
              ))}
              <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
                {data.map((d, i) => (
                  <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
                    <div
                      className="w-full rounded-t-[4px] transition-opacity"
                      style={{
                        height: d.value ? `${Math.max(2, (d.value / max) * 100)}%` : 0,
                        background: MARK,
                        opacity: hover === null || hover === i ? 1 : 0.45,
                      }}
                    />
                  </div>
                ))}
              </div>
              {hover !== null && data[hover] && (
                <div
                  className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-panel px-2 py-1 text-xs whitespace-nowrap shadow"
                  style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
                >
                  <span className="text-muted">{label(data[hover].day)}</span> · <strong>{data[hover].value}</strong>
                </div>
              )}
            </div>
          </div>
          <div className="mt-1 flex justify-between pl-6 text-[10px] text-muted">
            <span>{data[0] && label(data[0].day)}</span>
            <span>{data.at(-1) && label(data.at(-1)!.day)}</span>
          </div>
        </div>
      )}
    </section>
  );
}

/** Horizontal ranking bars with the value as a direct label (one series). */
export function RankBars({ title, data, empty }: { title: string; data: { name: string; value: number }[]; empty: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <section className="card">
      <h2 className="mb-3 text-base">{title}</h2>
      {data.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {data.map((d) => (
            <li key={d.name} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm" title={`${d.name}: ${d.value}`}>
              <span className="truncate">{d.name}</span>
              <span className="h-2.5 rounded-r-[4px]" style={{ width: `${(d.value / max) * 100}%`, background: MARK, minWidth: 2 }} />
              <span className="text-xs text-muted tabular-nums">{d.value}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
