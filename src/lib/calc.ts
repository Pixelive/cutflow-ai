// Todas as contas do app ficam aqui. O Claude estima itens; quem soma é o código.
import type { Body, Sleep, Entry, Macros, MacroKey, Meal, MealItem, Plan, Range, Workout } from '../types'
import { addDays, diffDays } from './date'

export const KEYS: MacroKey[] = ['kcal', 'p', 'c', 'f']
export const LABEL: Record<MacroKey, string> = { kcal: 'Calorias', p: 'Proteína', c: 'Carboidratos', f: 'Gordura' }
export const UNIT: Record<MacroKey, string> = { kcal: 'kcal', p: 'g', c: 'g', f: 'g' }
export const zero = (): Macros => ({ kcal: 0, p: 0, c: 0, f: 0 })
export const add = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f })
export const sum = (xs: Macros[]) => xs.reduce(add, zero())
const r1 = (n: number) => Math.round(n * 10) / 10
export const scale = (m: Macros, k: number): Macros => ({ kcal: Math.round(m.kcal * k), p: r1(m.p * k), c: r1(m.c * k), f: r1(m.f * k) })

export const mealTotal = (m: Pick<Meal, 'items'>) => sum(m.items)
export const isMeal = (e: Entry): e is Meal => e.kind === 'meal'
export const isWorkout = (e: Entry): e is Workout => e.kind === 'workout'
export const isSleep = (e: Entry): e is Sleep => e.kind === 'sleep'
export const isBody = (e: Entry): e is Body => e.kind === 'body'

/** Muda os gramas e leva os macros na mesma proporção. */
export function withGrams(it: MealItem, grams: number | null): MealItem {
  if (!it.grams || grams === null) return { ...it, grams }
  return { ...it, ...scale(it, grams / it.grams), grams }
}

/** Calorias previstas pelos macros; serve para achar estimativas que não fecham. */
export const kcalFromMacros = (m: Macros) => m.p * 4 + m.c * 4 + m.f * 9
export const macrosMismatch = (m: Macros) => {
  const k = kcalFromMacros(m)
  return Math.abs(m.kcal - k) > Math.max(60, 0.2 * Math.max(m.kcal, k))
}

/** Ordena o dia: o que foi de madrugada fica no fim, não no começo. */
export const sortDay = (es: Entry[], cutoff: number) => {
  const k = (e: Entry) => { const [h, m] = e.time.split(':').map(Number); return (h < cutoff ? h + 24 : h) * 60 + m }
  return [...es].sort((a, b) => k(a) - k(b) || a.createdAt - b.createdAt)
}

export interface Day { date: string; total: Macros; meals: number; atypical: boolean; workouts: number }
export function byDay(entries: Entry[]): Map<string, Day> {
  const out = new Map<string, Day>()
  for (const e of entries) {
    if (e.kind === 'body' || e.kind === 'sleep') continue
    const d = out.get(e.date) ?? { date: e.date, total: zero(), meals: 0, atypical: false, workouts: 0 }
    if (e.kind === 'meal') { d.total = add(d.total, mealTotal(e)); d.meals++; d.atypical ||= !!e.atypical } else d.workouts++
    out.set(e.date, d)
  }
  return out
}

export type Status = 'dentro' | 'abaixo' | 'acima'
export const status = (v: number, [lo, hi]: Range): Status => { const x = Math.round(v); return x < lo ? 'abaixo' : x > hi ? 'acima' : 'dentro' }

/** Proteína: falta até o mínimo. Resto: sobra até o teto (negativo = passou). */
export const remaining = (t: Macros, tg: Plan['targets']): Macros => ({
  kcal: Math.round(tg.kcal[1] - t.kcal), p: Math.round(tg.p[0] - t.p), c: Math.round(tg.c[1] - t.c), f: Math.round(tg.f[1] - t.f),
})

export const cycleDay = (plan: Plan, date: string) => diffDays(plan.startDate, date) + 1

export interface Summary {
  logged: number; avg: Macros | null; proteinDays: number; kcalDays: number
  atypicalDays: number; avgTypical: Macros | null; workouts: number; workoutKcal: number
}
const mean = (ds: Day[]): Macros | null => {
  if (!ds.length) return null
  const s = sum(ds.map(d => d.total)); return { kcal: s.kcal / ds.length, p: s.p / ds.length, c: s.c / ds.length, f: s.f / ds.length }
}
/** Médias só sobre dias com refeição registrada. O dia em aberto fica fora das médias. */
export function summarize(entries: Entry[], plan: Plan, from: string, to: string, openDay: string): Summary {
  const inR = entries.filter(e => e.date >= from && e.date <= to)
  const days = [...byDay(inR).values()].filter(d => d.meals > 0 && d.date !== openDay)
  const ws = inR.filter(isWorkout)
  return {
    logged: days.length, avg: mean(days),
    proteinDays: days.filter(d => Math.round(d.total.p) >= plan.targets.p[0]).length,
    kcalDays: days.filter(d => status(d.total.kcal, plan.targets.kcal) === 'dentro').length,
    atypicalDays: days.filter(d => d.atypical).length, avgTypical: mean(days.filter(d => !d.atypical)),
    workouts: ws.length, workoutKcal: ws.reduce((a, w) => a + (w.kcal ?? 0), 0),
  }
}

export interface Pt { date: string; v: number }
/** Uma leitura por dia: a mais cedo, que é a mais comparável. */
export function series(entries: Entry[], key: 'weight' | 'muscle' | 'fat' | 'bone'): Pt[] {
  const m = new Map<string, { t: string; v: number }>()
  for (const e of entries) if (e.kind === 'body' && e[key] != null) {
    const o = m.get(e.date); if (!o || e.time < o.t) m.set(e.date, { t: e.time, v: e[key]! })
  }
  return [...m].map(([date, x]) => ({ date, v: x.v })).sort((a, b) => a.date.localeCompare(b.date))
}
/** Horas dormidas por noite (a maior leitura do dia, para cochilo não apagar a noite). */
export function sleepSeries(entries: Entry[]): Pt[] {
  const m = new Map<string, number>()
  for (const e of entries) if (e.kind === 'sleep' && e.minutes) m.set(e.date, Math.max(m.get(e.date) ?? 0, e.minutes / 60))
  return [...m].map(([date, v]) => ({ date, v })).sort((a, b) => a.date.localeCompare(b.date))
}
/** Média das leituras dos últimos 7 dias corridos em cada ponto. */
export const movingAvg = (pts: Pt[], days = 7): Pt[] => pts.map(p => {
  const w = pts.filter(q => q.date <= p.date && diffDays(q.date, p.date) < days)
  return { date: p.date, v: w.reduce((a, q) => a + q.v, 0) / w.length }
})

export type Projection =
  | { kind: 'poucos'; have: number; spanDays: number }
  | { kind: 'chegou' }
  | { kind: 'parado'; perWeek: number }
  | { kind: 'ok'; perWeek: number; date: string; fast: boolean }
/** Reta de mínimos quadrados nas pesagens das últimas 4 semanas. */
export function project(pts: Pt[], goal: number | null): Projection {
  const last = pts.at(-1)
  const w = last ? pts.filter(p => diffDays(p.date, last.date) <= 28) : []
  const span = w.length ? diffDays(w[0].date, last!.date) : 0
  if (!last || goal == null || w.length < 4 || span < 10) return { kind: 'poucos', have: w.length, spanDays: span }
  const xs = w.map(p => diffDays(w[0].date, p.date)), mx = xs.reduce((a, b) => a + b) / w.length, my = w.reduce((a, p) => a + p.v, 0) / w.length
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (w[i].v - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  const now = my + slope * (span - mx), perWeek = slope * 7, gap = goal - now
  if (Math.abs(gap) < 0.2) return { kind: 'chegou' }
  if (Math.abs(perWeek) < 0.1 || Math.sign(slope) !== Math.sign(gap)) return { kind: 'parado', perWeek }
  const n = Math.ceil(gap / slope)
  return n > 1500 ? { kind: 'parado', perWeek } : { kind: 'ok', perWeek, date: addDays(last.date, n), fast: -perWeek > now * 0.01 }
}
