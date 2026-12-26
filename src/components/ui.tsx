import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { toNum } from '../lib/format'

const show = (v: number | null) => (v == null ? '' : String(Math.round(v * 100) / 100).replace('.', ','))
export function Num({ label, value, onChange, unit, bare, id }: { label: string; value: number | null; onChange(v: number | null): void; unit?: string; bare?: boolean; id?: string }) {
  const [t, setT] = useState(show(value)), auto = useId(), focused = useRef(false)
  useEffect(() => { if (!focused.current) setT(show(value)) }, [value])
  const input = <input id={id ?? auto} inputMode="decimal" autoComplete="off" aria-label={bare ? label : undefined} value={t}
    aria-invalid={!!t.trim() && toNum(t) == null}
    onFocus={e => { focused.current = true; e.target.select() }} onBlur={() => { focused.current = false; setT(show(value)) }}
    onChange={e => { setT(e.target.value); const n = toNum(e.target.value); onChange(n == null ? null : Math.max(0, n)) }} />
  return bare ? input : <label className="field" htmlFor={id ?? auto}><span>{label}{unit && <small> ({unit})</small>}</span>{input}</label>
}
/** Duração em horas e minutos, guardada em minutos. */
export function Hours({ label, value, onChange }: { label: string; value: number | null; onChange(v: number | null): void }) {
  const h = value == null ? null : Math.floor(value / 60), m = value == null ? null : Math.round(value % 60)
  const set = (a: number | null, b: number | null) => onChange(a == null && b == null ? null : (a ?? 0) * 60 + (b ?? 0))
  return <fieldset className="field hours"><legend>{label}</legend><Num bare label={`${label}, horas`} value={h} onChange={v => set(v, m)} /><span>h</span><Num bare label={`${label}, minutos`} value={m} onChange={v => set(h, v)} /><span>min</span></fieldset>
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>

export function Sheet({ title, onClose, children, foot }: { title: string; onClose(): void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}>
      <header><h2>{title}</h2><button className="icon" aria-label="Fechar" onClick={onClose}><X /></button></header>
      <div className="sheet-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </dialog>
  )
}
export function Seg<T extends string>({ options, value, onChange, label }: { options: readonly (readonly [T, string])[]; value: T; onChange(v: T): void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([k, l]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}</div>
}
const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((x, i) => (x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <strong key={i}>{x.slice(2, -2)}</strong> : x))
/** Texto do Claude: títulos, listas e negrito. Nunca vira HTML. */
export function Md({ text }: { text: string }) {
  const out: ReactNode[] = []; let li: ReactNode[] = []
  const flush = () => { if (li.length) { out.push(<ul key={out.length}>{li}</ul>); li = [] } }
  text.split('\n').forEach((raw, i) => {
    const s = raw.trim(), b = s.match(/^(?:[-•*]|\d+[.)])\s+(.*)/), h = s.match(/^#{1,4}\s+(.*)/)
    if (b) { li.push(<li key={i}>{inline(b[1])}</li>); return }
    flush(); if (h) out.push(<h3 key={out.length}>{inline(h[1])}</h3>); else if (s) out.push(<p key={out.length}>{inline(s)}</p>)
  }); flush()
  return <div className="md">{out}</div>
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>
