const p2 = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const hhmm = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
const utc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }
/** Dias de a até b, sem erro de horário de verão. */
export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 864e5)
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

/** Dia "do usuário": de madrugada ainda é o dia anterior. */
export const logicalToday = (cutoff: number, now = new Date()) =>
  now.getHours() < cutoff ? addDays(iso(now), -1) : iso(now)

/** Segunda-feira da semana. */
export const weekStart = (s: string) => addDays(s, -((parse(s).getDay() + 6) % 7))
export const monthStart = (s: string) => s.slice(0, 8) + '01'

const f = (o: Intl.DateTimeFormatOptions) => { const x = new Intl.DateTimeFormat('pt-BR', o); return (s: string) => x.format(parse(s)).replace(/\./g, '') }
export const fmtShort = f({ day: 'numeric', month: 'short' })
export const fmtLong = f({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtMonth = f({ month: 'long', year: 'numeric' })
export const fmtFull = f({ day: 'numeric', month: 'long', year: 'numeric' })
