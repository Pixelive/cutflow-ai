const nf = (d: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 })
const n0 = nf(0), n1 = nf(1), n2 = nf(2)
export const int = (n: number) => n0.format(Math.round(n) || 0)
export const dec = (n: number) => n1.format(n)
export const kg = (n: number) => n2.format(n) + ' kg'
export const signed = (n: number, d = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + nf(d).format(Math.abs(n))
/** Aceita "72,35", "72.35" e "1.800". */
export function toNum(s: string): number | null {
  let t = s.trim().replace(/\s/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t); return Number.isFinite(n) ? n : null
}
export const hm = (min: number) => { const m = Math.round(min); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` }
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
