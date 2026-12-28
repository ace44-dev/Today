import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { compact, pctText, share, useCountUp } from "./analytics-utils";
import "./analytics.css";

/* ---------- Umumiy yordamchilar ---------- */

export function Num({ value, format }: { value: number; format: (value: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const niceMax = (value: number) => {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const base = value / exp;
  const step = base <= 1 ? 1 : base <= 2 ? 2 : base <= 5 ? 5 : 10;
  return step * exp;
};

/* ---------- Area (chiziqli) grafik ---------- */

export type LineSeries = { name: string; color: string; values: number[]; area?: boolean };

/** Silliq (monoton) egri chiziq: ketma-ket nuqtalardan Bezier yo'li. */
function smoothPath(points: [number, number][]) {
  if (points.length < 2) return points.length ? `M${points[0][0]},${points[0][1]}` : "";
  const n = points.length;
  const dx: number[] = [], dy: number[] = [], slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1][0] - points[i][0]);
    dy.push(points[i + 1][1] - points[i][1]);
    slope.push(dy[i] / (dx[i] || 1));
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i++) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tangent.push(slope[n - 2]);
  let path = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    path += ` C${points[i][0] + h},${points[i][1] + tangent[i] * h} ${points[i + 1][0] - h},${points[i + 1][1] - tangent[i + 1] * h} ${points[i + 1][0]},${points[i + 1][1]}`;
  }
  return path;
}

export function AreaChart({ labels, series, height = 260, format = compact }: { labels: string[]; series: LineSeries[]; height?: number; format?: (value: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const left = 44, right = 12, top = 12, bottom = 26;
  const innerW = Math.max(10, width - left - right);
  const innerH = height - top - bottom;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const x = (i: number) => left + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1));
  const y = (v: number) => top + innerH - (v / max) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 70))));

  function onMove(event: React.PointerEvent<SVGRectElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
  }

  return (
    <div ref={ref} className="an-area" style={{ height }}>
      {width > 0 && n > 0 && (
        <svg width={width} height={height} role="img" aria-label="Dinamika grafigi" onPointerLeave={() => setHover(null)}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.name} id={`an-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity=".28" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} className="an-grid-line" />
              <text x={left - 8} y={y(t) + 4} textAnchor="end" className="an-axis">{format(t)}</text>
            </g>
          ))}
          {labels.map((label, i) => i % every === 0 && <text key={label + i} x={x(i)} y={height - 6} textAnchor="middle" className="an-axis">{label}</text>)}
          {series.map((s, i) => {
            const pts = s.values.map((v, j) => [x(j), y(v)] as [number, number]);
            const line = smoothPath(pts);
            return (
              <g key={s.name}>
                {s.area && n > 1 && <path d={`${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#an-grad-${i})`} className="an-area-fill" />}
                <path d={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="an-line" style={{ animationDelay: `${i * 120}ms` }} />
                {n === 1 && <circle cx={pts[0][0]} cy={pts[0][1]} r={4} fill={s.color} />}
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={top} y2={y(0)} className="an-cross" />
              {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.5} />)}
            </g>
          )}
          <rect x={left} y={top} width={innerW} height={innerH} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} />
        </svg>
      )}
      {hover !== null && width > 0 && (
        <div className="an-tip" style={{ left: Math.min(Math.max(x(hover), 90), width - 90), top: 4 }}>
          <b>{labels[hover]}</b>
          {series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{format(s.values[hover])}</em></span>)}
        </div>
      )}
    </div>
  );
}

/* ---------- Ustunli grafik ---------- */

export type ColumnItem = { label: string; parts: { key: string; name: string; value: number; color: string }[]; tip?: string };

export function Columns({ items, height = 220, format = compact, max: fixedMax, every }: { items: ColumnItem[]; height?: number; format?: (value: number) => string; max?: number; every?: number }) {
  const totals = items.map((item) => item.parts.reduce((sum, part) => sum + part.value, 0));
  const max = fixedMax ?? niceMax(Math.max(0, ...totals));
  const step = every ?? Math.max(1, Math.ceil(items.length / 8));
  return (
    <div className="an-cols" style={{ height }} role="img" aria-label="Ustunli grafik">
      {items.map((item, index) => (
        <div key={item.label + index} className="an-col" title={item.tip ?? `${item.label}\n${item.parts.map((p) => `${p.name}: ${format(p.value)}`).join("\n")}`}>
          <div className="an-col-track">
            <div className="an-col-bar" style={{ height: `${Math.max(totals[index] > 0 ? 2 : 0, (totals[index] / max) * 100)}%`, "--i": index } as CSSProperties}>
              {item.parts.map((part) => part.value > 0 && <i key={part.key} style={{ flexGrow: part.value, background: part.color }} />)}
            </div>
          </div>
          {index % step === 0 && <span>{item.label}</span>}
        </div>
      ))}
    </div>
  );
}

/* ---------- Doira (donut) ---------- */

export type DonutPart = { label: string; value: number; color: string; sub?: string };

export function Donut({ parts, center, size = 176, thickness = 22, format = (v: number) => String(v) }: { parts: DonutPart[]; center?: ReactNode; size?: number; thickness?: number; format?: (value: number) => string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = (size - thickness) / 2;
  let offset = 0;
  return (
    <div className="an-donut">
      <div className="an-donut-ring" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Taqsimot">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eaeff6" strokeWidth={thickness} />
          {total > 0 && parts.map((part, index) => {
            const pct = (part.value / total) * 100;
            const circle = (
              <circle key={part.label} cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={part.color} strokeWidth={thickness} pathLength={100}
                strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="an-arc"
                style={{ "--pct": Math.max(0, pct - (parts.length > 1 ? 0.8 : 0)), animationDelay: `${index * 140}ms` } as CSSProperties} />
            );
            offset += pct;
            return circle;
          })}
        </svg>
        {center && <div className="an-donut-center">{center}</div>}
      </div>
      <ul className="an-donut-legend">
        {parts.map((part) => (
          <li key={part.label}>
            <i style={{ background: part.color }} />
            <span>{part.label}{part.sub && <small>{part.sub}</small>}</span>
            <b>{format(part.value)}</b>
            <em>{pctText(share(part.value, total))}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Voronka ---------- */

export function Funnel({ steps }: { steps: { label: string; value: number; color: string }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ul className="an-funnel">
      {steps.map((step, index) => {
        const prev = index > 0 ? steps[index - 1].value : null;
        return (
          <li key={step.label}>
            <div className="an-funnel-head">
              <span>{step.label}</span>
              <b>{step.value}</b>
              {prev !== null && prev > 0 && <em>{pctText(share(step.value, prev))}</em>}
            </div>
            <div className="an-funnel-track"><u style={{ width: `${Math.max(step.value > 0 ? 3 : 0, (step.value / top) * 100)}%`, background: step.color, "--i": index } as CSSProperties} /></div>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Foizli gorizontal ro'yxat ---------- */

export function Shares({ rows, format, empty = "Bu davrda ma’lumot yöq." }: { rows: { label: string; value: number; extra?: string }[]; format: (value: number) => string; empty?: string }) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (rows.length === 0 || total === 0) return <p className="an-empty">{empty}</p>;
  const top = Math.max(...rows.map((row) => row.value));
  return (
    <ul className="an-shares">
      {rows.map((row, index) => (
        <li key={row.label}>
          <div><span>{row.label}{row.extra && <small>{row.extra}</small>}</span><b>{format(row.value)}<em>{pctText(share(row.value, total))}</em></b></div>
          <i><u style={{ width: `${(row.value / top) * 100}%`, "--i": index } as CSSProperties} /></i>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Kichik halqa (progress ring) ---------- */

export function Ring({ value, label, sub, color = "#1f9d6a", size = 132 }: { value: number; label: string; sub?: ReactNode; color?: string; size?: number }) {
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="an-ring">
      <div className="an-donut-ring" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${pct}%`}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eaeff6" strokeWidth={stroke} />
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" pathLength={100}
            transform={`rotate(-90 ${size / 2} ${size / 2})`} className="an-arc" style={{ "--pct": pct } as CSSProperties} />
        </svg>
        <div className="an-donut-center"><strong>{pctText(Math.round(value * 10) / 10)}</strong></div>
      </div>
      <div className="an-ring-text"><b>{label}</b>{sub && <span>{sub}</span>}</div>
    </div>
  );
}
