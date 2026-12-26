import { useEffect, useRef, useState } from 'react'
import type { Pt } from '../lib/calc'
import { diffDays, fmtShort } from '../lib/date'
import type { Range } from '../types'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(0)
  useEffect(() => { const ro = new ResizeObserver(e => setW(Math.floor(e[0].contentRect.width))); ro.observe(ref.current!); return () => ro.disconnect() }, [])
  return [ref, w] as const
}
function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(s => s >= raw)!
  const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out
}
const xLabels = (dates: string[], x: (d: string) => number, w: number) => {
  const out: string[] = []; for (const d of [...dates].reverse()) if (!out.length || Math.min(x(out.at(-1)!), w - 22) - x(d) > 72) out.push(d)
  return out.map(d => { const px = x(d); return <text key={d} x={Math.min(Math.max(px, 22), w - 22)} y="100%" dy={-4} textAnchor="middle">{fmtShort(d)}</text> })
}

/** Pontos = leituras; linha = média de 7 dias. */
export function Trend({ raw, avg, fmt, label, h = 210 }: { raw: Pt[]; avg: Pt[]; fmt(v: number): string; label: string; h?: number }) {
  const [ref, w] = useWidth(), [hi, setHi] = useState<number | null>(null)
  const L = 40, R = 14, T = 12, B = 28, vs = raw.map(p => p.v), pad = Math.max(0.4, (Math.max(...vs) - Math.min(...vs)) * 0.12)
  const lo = Math.min(...vs) - pad, top = Math.max(...vs) + pad, first = raw[0].date, span = Math.max(1, diffDays(first, raw.at(-1)!.date))
  const x = (d: string) => (raw.length === 1 ? (L + w - R) / 2 : L + (diffDays(first, d) / span) * (w - L - R)), y = (v: number) => T + (1 - (v - lo) / (top - lo)) * (h - T - B)
  const pick = (cx: number) => { let b = 0; raw.forEach((p, i) => { if (Math.abs(x(p.date) - cx) < Math.abs(x(raw[b].date) - cx)) b = i }); setHi(b) }
  const p = hi == null ? null : raw[hi]
  return (
    <div className="chart" ref={ref} tabIndex={0} role="group" aria-label={`${label}. Use as setas para ler cada ponto.`} onBlur={() => setHi(null)}
      onKeyDown={e => { const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (s) { e.preventDefault(); setHi(i => Math.min(raw.length - 1, Math.max(0, (i ?? (s > 0 ? -1 : raw.length)) + s))) } }}>
      {w > 0 && <svg width={w} height={h} aria-hidden onPointerMove={e => pick(e.nativeEvent.offsetX)} onPointerDown={e => pick(e.nativeEvent.offsetX)} onPointerLeave={() => setHi(null)}>
        {ticks(lo, top).map(v => <g key={v}><line className="grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v)} dy=".35em" textAnchor="end">{String(v).replace('.', ',')}</text></g>)}
        {xLabels(raw.map(q => q.date), x, w)}
        {p && <line className="cross" x1={x(p.date)} x2={x(p.date)} y1={T} y2={h - B} />}
        <polyline className="line" points={avg.map(q => `${x(q.date)},${y(q.v)}`).join(' ')} />
        {raw.map((q, i) => <circle key={q.date} className={i === hi ? 'dot on' : 'dot'} cx={x(q.date)} cy={y(q.v)} r={i === hi ? 6 : 4} />)}
      </svg>}
      {p && <div className="tip" role="status" style={{ left: Math.min(Math.max(x(p.date), 76), w - 76) }}><b>{fmt(p.v)}</b><span>{fmtShort(p.date)}</span><span>média {fmt(avg[hi!].v)}</span></div>}
    </div>
  )
}
export interface Bar { date: string; v: number | null; atypical?: boolean }
/** Barras por dia com a faixa da meta ao fundo. */
export function DayBars({ data, range, fmt, label, h = 190 }: { data: Bar[]; range: Range; fmt(v: number): string; label: string; h?: number }) {
  const [ref, w] = useWidth(), [hi, setHi] = useState<number | null>(null)
  const L = 44, R = 4, T = 10, B = 28, top = Math.max(range[1] * 1.15, ...data.map(d => d.v ?? 0)) * 1.04, bw = (w - L - R) / data.length
  const y = (v: number) => T + (1 - v / top) * (h - T - B), x = (d: string) => L + (data.findIndex(q => q.date === d) + 0.5) * bw
  const pick = (cx: number) => setHi(Math.min(data.length - 1, Math.max(0, Math.floor((cx - L) / bw)))), p = hi == null ? null : data[hi]
  return (
    <div className="chart" ref={ref} tabIndex={0} role="group" aria-label={`${label}. Use as setas para ler cada dia.`} onBlur={() => setHi(null)}
      onKeyDown={e => { const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (s) { e.preventDefault(); setHi(i => Math.min(data.length - 1, Math.max(0, (i ?? (s > 0 ? -1 : data.length)) + s))) } }}>
      {w > 0 && <svg width={w} height={h} aria-hidden onPointerMove={e => pick(e.nativeEvent.offsetX)} onPointerDown={e => pick(e.nativeEvent.offsetX)} onPointerLeave={() => setHi(null)}>
        <rect className="band" x={L} width={Math.max(0, w - L - R)} y={y(range[1])} height={y(range[0]) - y(range[1])} />
        {ticks(0, top, 3).map(v => <g key={v}><line className="grid" x1={L} x2={w - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v)} dy=".35em" textAnchor="end">{v}</text></g>)}
        {data.map((d, i) => { if (!d.v) return null; const bwid = Math.max(2, Math.min(28, bw - 2)), X = L + i * bw + (bw - bwid) / 2, Y = y(d.v), r = Math.min(4, bwid / 2)
          return <path key={d.date} className={`bar${d.atypical ? ' atyp' : ''}${hi != null && hi !== i ? ' dim' : ''}`} d={`M${X},${y(0)}V${Y + r}Q${X},${Y} ${X + r},${Y}H${X + bwid - r}Q${X + bwid},${Y} ${X + bwid},${Y + r}V${y(0)}Z`} /> })}
        {xLabels(data.map(d => d.date), x, w)}
      </svg>}
      {p && <div className="tip" role="status" style={{ left: Math.min(Math.max(x(p.date), 76), w - 76) }}><b>{p.v ? fmt(p.v) : 'Sem registro'}</b><span>{fmtShort(p.date)}</span>{p.atypical && <span>dia atípico</span>}</div>}
    </div>
  )
}
