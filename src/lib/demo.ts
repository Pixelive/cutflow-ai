// Dados inventados, só para conhecer o app. Nunca são gravados.
import type { AppState, Entry, MealItem } from '../types'
import { addDays } from './date'
import { starterFoods } from './foods'
import { scale } from './calc'
import { defaultPlan } from './normalize'

export function demoState(today: string): AppState {
  const start = addDays(today, -25), foods = starterFoods(), entries: Entry[] = []
  const plan = { ...defaultPlan(start), name: 'Ciclo de exemplo', startWeight: 84, startMuscle: 60, startFat: 20.5, goalWeight: 77, workoutsPerWeek: 4 }
  const it = (id: string, k: number): MealItem => { const f = foods.find(x => x.id === id)!; return { name: f.name, grams: f.grams && Math.round(f.grams * k), ...scale(f, k) } }
  const w = (i: number) => Math.sin(i * 2.3) * 0.35 + Math.cos(i * 1.1) * 0.25
  for (let i = 0; i <= 25; i++) {
    const date = addDays(start, i), last = i === 25, id = (s: string) => `demo-${i}-${s}`
    if (i === 9) continue
    const meal = (s: string, time: string, title: string, items: MealItem[], atypical = false) =>
      entries.push({ id: id(s), kind: 'meal', date, time, title, items, createdAt: i * 10, confidence: 'media', ...(atypical ? { atypical } : {}) })
    meal('a', '07:40', 'Café da manhã', [it('iogurte', 1.5), it('morango', 1), it('whey', 1), it('cappuccino', 1)])
    meal('b', '12:30', 'Almoço', [it('frango', 1.7 + w(i) * 0.4), it('arroz', 1.1)])
    if (!last) {
      if (i % 7 === 5) meal('c', '20:10', 'Kebab com amigos', [{ name: 'Kebab de frango', grams: 420, kcal: 890, p: 48, c: 82, f: 39 }], true)
      else meal('c', '19:20', 'Jantar', [it('bolar', 1.7), it('wrap', 1), it('queijo-light', 1), it('banana', 1)])
      if (i % 3 === 0) meal('d', '00:35', 'Antes de dormir', [it('iogurte', 1), it('whey', 0.5)])
    }
    if (i % 2 === 0) entries.push({ id: id('t'), kind: 'workout', date, time: '17:30', title: i % 6 === 0 ? 'Patins: freios e resistência' : 'Treino de força', type: i % 6 === 0 ? 'patins' : 'forca', minutes: 55, kcal: i % 6 === 0 ? 430 : 310, km: i % 6 === 0 ? 9.5 : null, createdAt: i * 10 })
    entries.push({ id: id('s'), kind: 'sleep', date, time: '06:40', title: 'Sono', minutes: Math.round(425 + w(i) * 80), deep: 68, rem: 92, light: null, awake: 25, score: Math.round(77 + w(i) * 15), createdAt: i * 10 })
    if (i % 2 === 0 || last) entries.push({ id: id('p'), kind: 'body', date, time: '06:50', title: 'Balança', weight: +(84 - i * 0.082 + w(i)).toFixed(2), muscle: +(60 - i * 0.012 + w(i + 3) * 0.7).toFixed(1), fat: +(20.5 - i * 0.066 - w(i + 3) * 0.5).toFixed(1), bone: 3.2, createdAt: i * 10 })
  }
  return { ready: true, plan: { ...plan, targets: { kcal: [1700, 1900], p: [150, 170], c: [140, 180], f: [45, 60] } }, entries, foods, reports: [], chats: {} }
}
