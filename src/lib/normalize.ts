// Nada que vem do Claude ou de um arquivo entra no app sem passar por aqui.
import type { AppState, Body, Sleep, Entry, Food, Macros, Meal, MealItem, NextOption, Plan, Range, Workout } from '../types'
import { isDate, isTime } from './date'
import { uid } from './format'

type Obj = Record<string, any>
const obj = (x: unknown): Obj => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : {})
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const str = (x: unknown, max = 200) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '').slice(0, max)
const num = (x: unknown, hi: number): number => { const n = Number(x); return Number.isFinite(n) ? Math.min(hi, Math.max(0, n)) : 0 }
const opt = (x: unknown, hi: number): number | null => (x == null || x === '' || !(Number(x) > 0) ? null : Math.min(hi, Number(x)))
const id = (x: unknown) => (typeof x === 'string' && /^[\w-]{1,80}$/.test(x) ? x : uid())
const macros = (o: Obj): Macros => ({ kcal: num(o.kcal, 9999), p: num(o.p, 999), c: num(o.c, 1999), f: num(o.f, 999) })

export const item = (x: unknown): MealItem => { const o = obj(x); return { name: str(o.name) || 'Item', grams: opt(o.grams, 9999), ...macros(o) } }
export const option = (x: unknown): NextOption => { const o = obj(x); return { name: str(o.name), how: str(o.how, 300), ...macros(o) } }
export const food = (x: unknown): Food => {
  const o = obj(x)
  return { id: id(o.id), name: str(o.name) || 'Alimento', portion: str(o.portion) || '1 porção', grams: opt(o.grams, 9999), ...macros(o), ...(o.note ? { note: str(o.note) } : {}), ...(o.check ? { check: true } : {}) }
}
const TYPES = ['forca', 'patins', 'corrida', 'cardio', 'outro']
export function entry(x: unknown): Entry | null {
  const o = obj(x)
  if (!isDate(o.date)) return null
  const base = {
    id: id(o.id), date: o.date, time: isTime(o.time) ? o.time : '12:00', title: str(o.title), createdAt: Number(o.createdAt) || Date.now(),
    ...(o.note ? { note: str(o.note, 1000) } : {}), ...(o.coach ? { coach: str(o.coach, 3000) } : {}), ...(o.hasThumb ? { hasThumb: true } : {}),
  }
  if (o.kind === 'meal') return {
    ...base, kind: 'meal', title: base.title || 'Refeição', items: arr(o.items).slice(0, 60).map(item),
    ...(['alta', 'media', 'baixa'].includes(o.confidence) ? { confidence: o.confidence } : {}), ...(o.atypical ? { atypical: true } : {}),
    ...(arr(o.next).length ? { next: arr(o.next).slice(0, 3).map(option) } : {}),
  } satisfies Meal
  if (o.kind === 'workout') return { ...base, kind: 'workout', title: base.title || 'Treino', type: TYPES.includes(o.type) ? o.type : 'outro', minutes: opt(o.minutes, 1440), kcal: opt(o.kcal, 9999), km: opt(o.km, 999) } satisfies Workout
  if (o.kind === 'body') return { ...base, kind: 'body', title: base.title || 'Balança', weight: opt(o.weight, 400), muscle: opt(o.muscle, 200), fat: opt(o.fat, 300), bone: opt(o.bone, 20) } satisfies Body
  if (o.kind === 'sleep') return { ...base, kind: 'sleep', title: base.title || 'Sono', minutes: opt(o.minutes, 1440), deep: opt(o.deep, 1440), rem: opt(o.rem, 1440), light: opt(o.light, 1440), awake: opt(o.awake, 1440), score: opt(o.score, 100) } satisfies Sleep
  return null
}
export const defaultPlan = (startDate: string): Plan => ({
  name: 'Meu ciclo', startDate, cycleDays: 60, startWeight: null, startMuscle: null, startFat: null, goalWeight: null,
  targets: { kcal: [1800, 2000], p: [120, 150], c: [150, 200], f: [50, 65] }, workoutsPerWeek: 3, strategy: 'cutting', dayCutoffHour: 4, rules: '',
})
export function plan(x: unknown, today: string): Plan {
  const o = obj(x), d = defaultPlan(today), t = obj(o.targets)
  const range = (v: unknown, def: Range, hi: number): Range => {
    const a = arr(v); if (a.length !== 2) return def
    const l = num(a[0], hi), h = num(a[1], hi); return l <= h ? [l, h] : [h, l]
  }
  return {
    name: str(o.name) || d.name, startDate: isDate(o.startDate) ? o.startDate : d.startDate, cycleDays: Math.round(num(o.cycleDays, 730)) || 60,
    startWeight: opt(o.startWeight, 400), startMuscle: opt(o.startMuscle, 200), startFat: opt(o.startFat, 300), goalWeight: opt(o.goalWeight, 400),
    targets: { kcal: range(t.kcal, d.targets.kcal, 9999), p: range(t.p, d.targets.p, 999), c: range(t.c, d.targets.c, 1999), f: range(t.f, d.targets.f, 999) },
    workoutsPerWeek: Math.round(num(o.workoutsPerWeek, 21)), strategy: ['cutting', 'reversa', 'manutencao'].includes(o.strategy) ? o.strategy : 'cutting',
    dayCutoffHour: o.dayCutoffHour == null ? 4 : Math.round(num(o.dayCutoffHour, 8)), rules: str(o.rules, 6000),
  }
}
export type Backup = Pick<AppState, 'plan' | 'entries' | 'foods' | 'reports'>
export function backup(x: unknown, today: string): Backup {
  const o = obj(x)
  if (o.app !== 'cutflow') throw new Error('Este arquivo não é um backup do CutFlow.')
  return {
    plan: o.plan ? plan(o.plan, today) : null, entries: arr(o.entries).map(entry).filter(e => e !== null), foods: arr(o.foods).map(food),
    reports: arr(o.reports).map(r => { const q = obj(r); return { id: id(q.id), title: str(q.title), text: str(q.text, 20000), createdAt: Number(q.createdAt) || Date.now() } }),
  }
}
