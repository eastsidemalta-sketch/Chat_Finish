"use client";

import type { ReactNode } from "react";

import { formatPct, PRESET_LABELS } from "@/lib/analytics-dashboard";
import type { DatePreset } from "@/lib/analytics-dashboard";

export function ComparisonPill({
  label,
  pct,
}: {
  label: string;
  pct: number | null;
}) {
  if (pct === null) {
    return (
      <span className="text-sm text-gray-500">
        vs {label}: <span className="font-medium text-black">—</span>
      </span>
    );
  }
  const up = pct > 0;
  const down = pct < 0;
  return (
    <span className="text-sm text-gray-500">
      vs {label}:{" "}
      <span
        className={`font-semibold ${
          up ? "text-emerald-600" : down ? "text-rose-600" : "text-gray-700"
        }`}
      >
        {formatPct(pct)}
        {up ? " ↑" : down ? " ↓" : ""}
      </span>
    </span>
  );
}

export function KpiCard({
  title,
  value,
  sub,
  comparison,
}: {
  title: string;
  value: string;
  sub?: string;
  comparison?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
        {title}
      </p>
      <p className="mt-1 text-2xl font-semibold text-black">{value}</p>
      {sub ? <p className="mt-0.5 text-sm text-gray-500">{sub}</p> : null}
      {comparison ? <div className="mt-2">{comparison}</div> : null}
    </div>
  );
}

export function SectionCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-black">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function SimpleLineChart({
  points,
  height = 120,
}: {
  points: { label: string; count: number }[];
  height?: number;
}) {
  if (points.length === 0) {
    return (
      <p className="text-sm text-gray-500">Nessun dato nel periodo.</p>
    );
  }
  const max = Math.max(1, ...points.map((p) => p.count));
  const w = 100;
  const h = height;
  const pad = 4;
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const coords = points.map((p, i) => {
    const x = pad + i * step;
    const y = h - pad - (p.count / max) * (h - pad * 2);
    return `${x},${y}`;
  });
  const polyline = coords.join(" ");

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-32 w-full min-w-[280px]"
        preserveAspectRatio="none"
      >
        <polyline
          fill="none"
          stroke="#111827"
          strokeWidth="0.8"
          points={polyline}
        />
        {points.map((p, i) => {
          const x = pad + i * step;
          const y = h - pad - (p.count / max) * (h - pad * 2);
          return (
            <circle key={p.label} cx={x} cy={y} r="1.2" fill="#111827" />
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-gray-500">
        {points.map((p) => (
          <span key={p.label} title={p.label}>
            {p.label.slice(5)}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SimpleBarChart({
  items,
}: {
  items: { label: string; value: number }[];
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-2">
      {items.map((row) => (
        <div key={row.label} className="flex items-center gap-2">
          <span className="w-24 shrink-0 text-sm text-gray-600">{row.label}</span>
          <div className="h-6 min-w-0 flex-1 rounded bg-gray-100">
            <div
              className="h-full rounded bg-gray-800"
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
          <span className="w-10 text-right text-sm tabular-nums text-black">
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function FunnelSteps({
  steps,
}: {
  steps: { label: string; count: number }[];
}) {
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <div className="space-y-3">
        {steps.map((s, i) => {
        const next = steps[i + 1];
        const drop =
          next !== undefined && s.count > 0
            ? (((s.count - next.count) / s.count) * 100).toFixed(0)
            : null;
        return (
          <div key={s.label}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-black">{s.label}</span>
              <span className="tabular-nums text-gray-700">{s.count}</span>
            </div>
            <div className="mt-1 h-8 rounded-lg bg-gray-100">
              <div
                className="h-full rounded-lg bg-gray-800"
                style={{ width: `${(s.count / max) * 100}%` }}
              />
            </div>
            {drop !== null && next !== undefined ? (
              <p className="mt-1 text-xs text-gray-500">
                Drop-off verso il passo successivo: {drop}%
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function DataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: (string | number)[][];
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-gray-500">Nessuna riga.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            {columns.map((c) => (
              <th key={c} className="pb-2 pr-4 font-medium text-gray-600">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-gray-100">
              {row.map((cell, j) => (
                <td key={j} className="py-2 pr-4 text-black">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DatePresetSelect({
  value,
  onChange,
}: {
  value: DatePreset;
  onChange: (v: DatePreset) => void;
}) {
  const presets: DatePreset[] = [
    "today",
    "yesterday",
    "last7",
    "currentMonth",
    "last30",
    "lastMonth",
    "currentYear",
    "lastYear",
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {presets.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          className={`rounded-lg border px-3 py-1.5 text-sm transition ${
            value === p
              ? "border-black bg-black text-white"
              : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"
          }`}
        >
          {PRESET_LABELS[p]}
        </button>
      ))}
    </div>
  );
}
