import type { AppState, Entry } from '../types'
import { mealTotal, sortDay } from './calc'

export const toJSON = (s: AppState) => JSON.stringify({ app: 'cutflow', version: 1, exportedAt: new Date().toISOString(), plan: s.plan, entries: s.entries, foods: s.foods, reports: s.reports }, null, 1)

const cell = (v: unknown) => {
  if (v == null) return ''
  if (typeof v === 'number') return String(Math.round(v * 100) / 100)
  let t = String(v); if (/^[=+\-@\t]/.test(t)) t = "'" + t // evita que a planilha leia texto como fórmula
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}
export function toCSV(entries: Entry[]): string {
  const head = ['data', 'hora', 'tipo', 'titulo', 'itens', 'kcal', 'proteina_g', 'carbo_g', 'gordura_g', 'atipico', 'minutos', 'km', 'kcal_treino', 'peso_kg', 'musculo_kg', 'gordura_kg', 'osso_kg', 'sono_min', 'sono_profundo_min', 'sono_rem_min', 'sono_leve_min', 'sono_acordado_min', 'sono_nota']
  const rows = sortDay(entries, 0).sort((a, b) => a.date.localeCompare(b.date)).map(e => {
    const b = [e.date, e.time, { meal: 'refeicao', workout: 'treino', body: 'balanca', sleep: 'sono' }[e.kind], e.title]
    if (e.kind === 'meal') { const t = mealTotal(e); return [...b, e.items.map(i => `${i.name}${i.grams ? ` ${i.grams}g` : ''}`).join('; '), t.kcal, t.p, t.c, t.f, e.atypical ? 'sim' : '', '', '', '', '', '', '', ''] }
    if (e.kind === 'workout') return [...b, '', '', '', '', '', '', e.minutes, e.km, e.kcal, '', '', '', '']
    if (e.kind === 'body') return [...b, '', '', '', '', '', '', '', '', '', e.weight, e.muscle, e.fat, e.bone]
    return [...b, ...Array(13).fill(''), e.minutes, e.deep, e.rem, e.light, e.awake, e.score]
  })
  return '\uFEFF' + [head, ...rows].map(r => head.map((_, i) => cell(r[i])).join(',')).join('\r\n')
}
export async function save(filename: string, text: string, type: string): Promise<void> {
  if (__ARTIFACT__) {
    const d = await window.claude?.use('downloads')
    if (!d) throw new Error('O download não está disponível aqui. Abra o app pelo claude.ai no navegador.')
    await d.save({ filename, data: new Blob([text], { type }) }); return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4)
}
