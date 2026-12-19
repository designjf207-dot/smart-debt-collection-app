"use client";

import { useMemo, useState } from "react";
import type { ForecastPoint } from "@/lib/analytics";
import { dayMonth, money, numberFormat } from "@/lib/format";

export function ForecastChart({ points, minimumCash }: { points: ForecastPoint[]; minimumCash: number }) {
  const [active, setActive] = useState<number | null>(null);
  const width = 920;
  const height = 320;
  const margin = { top: 30, right: 28, bottom: 48, left: 28 };
  const values = points.flatMap((point) => [point.opening, point.closing, minimumCash]);
  const min = Math.min(0, ...values) * 1.12;
  const max = Math.max(1, ...values) * 1.12;
  const x = (index: number) => margin.left + (index / Math.max(1, points.length - 1)) * (width - margin.left - margin.right);
  const y = (value: number) => margin.top + ((max - value) / (max - min || 1)) * (height - margin.top - margin.bottom);
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(point.closing)}`).join(" ");
  const area = `${line} L ${x(points.length - 1)} ${y(min)} L ${x(0)} ${y(min)} Z`;
  const zeroY = y(0);
  const minimumY = y(minimumCash);
  const selected = active === null ? null : points[active];

  return (
    <div className="forecast-chart-wrap">
      {selected && (
        <div className="chart-tooltip" style={{ insetInlineStart: `${Math.min(78, Math.max(8, (active! / points.length) * 100))}%` }}>
          <span>الأسبوع {numberFormat.format(selected.week)} · {dayMonth(selected.start)}</span>
          <b>{money(selected.closing)}</b>
          <small>تحصيل متوقع {money(selected.inflow)} · مصروف {money(selected.outflow)}</small>
        </div>
      )}
      <svg className="forecast-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="الرصيد النقدي المتوقع خلال اثني عشر أسبوعاً" direction="ltr">
        <defs>
          <linearGradient id="cash-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#187c64" stopOpacity="0.24" /><stop offset="100%" stopColor="#187c64" stopOpacity="0.01" /></linearGradient>
          <linearGradient id="cash-line" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#187c64" /><stop offset="1" stopColor="#75a931" /></linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((step) => {
          const gridY = margin.top + step * (height - margin.top - margin.bottom);
          return <line key={step} x1={margin.left} x2={width - margin.right} y1={gridY} y2={gridY} className="chart-grid-line" />;
        })}
        {min < 0 && <rect x={margin.left} y={zeroY} width={width - margin.left - margin.right} height={height - margin.bottom - zeroY} className="deficit-zone" />}
        <line x1={margin.left} x2={width - margin.right} y1={minimumY} y2={minimumY} className="minimum-line" />
        <text x={width - margin.right} y={minimumY - 8} textAnchor="end" className="minimum-label">الحد الآمن {money(minimumCash, true)}</text>
        <path d={area} fill="url(#cash-area)" />
        <path d={line} fill="none" stroke="url(#cash-line)" className="cash-line" />
        {points.map((point, index) => (
          <g key={point.week} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} tabIndex={0} className="chart-point-group" aria-label={`الأسبوع ${point.week}: ${money(point.closing)}`}>
            <rect x={x(index) - 28} y={margin.top} width="56" height={height - margin.top - margin.bottom} fill="transparent" />
            <circle cx={x(index)} cy={y(point.closing)} r={active === index ? 7 : 4.5} className={point.closing < minimumCash ? "chart-point danger" : "chart-point"} />
            <text x={x(index)} y={height - 19} textAnchor="middle" className="chart-x-label">{index % 2 === 0 ? dayMonth(point.start) : `أ${point.week}`}</text>
          </g>
        ))}
      </svg>
      <div className="chart-legend"><span><i className="legend-line green" /> الرصيد المتوقع</span><span><i className="legend-line dashed" /> الحد الأدنى الآمن</span><span>المبالغ احتمالية حسب سلوك السداد</span></div>
    </div>
  );
}

export function AgingChart({ buckets }: { buckets: Array<{ key: string; label: string; amount: number; count: number }> }) {
  const max = Math.max(1, ...buckets.map((bucket) => bucket.amount));
  const colors = ["#aacf6a", "#e8bd55", "#e9974d", "#df6c52", "#ba4747"];
  return (
    <div className="aging-chart">
      {buckets.map((bucket, index) => (
        <div className="aging-column" key={bucket.key}>
          <div className="aging-value">{money(bucket.amount, true)}</div>
          <div className="aging-track"><div className="aging-fill" style={{ height: `${Math.max(3, (bucket.amount / max) * 100)}%`, background: colors[index] }}><span>{numberFormat.format(bucket.count)}</span></div></div>
          <div className="aging-label">{bucket.label}</div>
        </div>
      ))}
    </div>
  );
}

export function MonthlyBars({ data }: { data: Array<{ label: string; collected: number; invoiced: number }> }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.collected, item.invoiced]));
  return (
    <div className="monthly-bars">
      {data.map((item) => (
        <div className="month-bar-group" key={item.label}>
          <div className="month-bar-values"><span>{money(item.collected, true)}</span></div>
          <div className="month-bar-pair">
            <div className="month-bar invoiced" style={{ height: `${Math.max(2, (item.invoiced / max) * 100)}%` }} title={`المفوتر ${money(item.invoiced)}`} />
            <div className="month-bar collected" style={{ height: `${Math.max(2, (item.collected / max) * 100)}%` }} title={`المحصل ${money(item.collected)}`} />
          </div>
          <b>{item.label}</b>
        </div>
      ))}
      <div className="monthly-legend"><span><i className="invoiced-dot" /> المفوتر</span><span><i className="collected-dot" /> المحصل</span></div>
    </div>
  );
}

export function Sparkline({ values, tone = "green" }: { values: number[]; tone?: "green" | "orange" }) {
  const path = useMemo(() => {
    const min = Math.min(...values);
    const max = Math.max(...values);
    return values.map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 120;
      const y = 34 - ((value - min) / (max - min || 1)) * 28;
      return `${index ? "L" : "M"}${x},${y}`;
    }).join(" ");
  }, [values]);
  return <svg className={`sparkline ${tone}`} viewBox="0 0 120 40" aria-hidden="true"><path d={path} /><circle r="3" cx="120" cy={Number(path.split("L").at(-1)?.split(",")[1] ?? 20)} /></svg>;
}
