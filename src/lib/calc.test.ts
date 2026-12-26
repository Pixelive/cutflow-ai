import { describe, expect, it } from 'vitest'
import type { Entry, Meal } from '../types'
import * as C from './calc'
import { addDays, diffDays, logicalToday, weekStart } from './date'
import { toNum } from './format'
import { backup, defaultPlan, entry, plan as nPlan } from './normalize'
import { suggest } from './suggest'
import { starterFoods } from './foods'
import { toCSV } from './export'
import { toEntry } from '../services/ai'

const plan = { ...defaultPlan('2026-03-01'), goalWeight: 80, targets: { kcal: [1600, 1800], p: [190, 210], c: [120, 150], f: [40, 50] } as any }
const meal = (date: string, kcal: number, p: number, x: Partial<Meal> = {}): Meal => ({ id: date + kcal + (x.time ?? ''), kind: 'meal', date, time: '12:00', title: 'x', createdAt: 0, items: [{ name: 'a', grams: 100, kcal, p, c: 0, f: 0 }], ...x })
const body = (date: string, weight: number, time = '07:00'): Entry => ({ id: date + time, kind: 'body', date, time, title: '', createdAt: 0, weight, muscle: null, fat: null, bone: null })

describe('datas', () => {
  it('conta o dia do ciclo com o primeiro dia = 1', () => { expect(C.cycleDay(plan, '2026-03-01')).toBe(1); expect(C.cycleDay(plan, '2026-03-26')).toBe(26) })
  it('atravessa mês, ano e horário de verão', () => { expect(diffDays('2026-12-01', '2027-01-29')).toBe(59); expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); expect(diffDays('2026-09-30', '2026-10-31')).toBe(31) })
  it('madrugada pertence ao dia anterior', () => { expect(logicalToday(4, new Date(2026, 2, 10, 1, 30))).toBe('2026-03-09'); expect(logicalToday(4, new Date(2026, 2, 10, 4, 0))).toBe('2026-03-10') })
  it('semana começa na segunda', () => { expect(weekStart('2026-12-27')).toBe('2026-12-21'); expect(weekStart('2026-12-21')).toBe('2026-12-21') })
})
describe('dia', () => {
  it('soma e calcula o saldo', () => {
    const t = C.byDay([meal('2026-03-02', 500, 60), meal('2026-03-02', 700, 70, { time: '19:00' })]).get('2026-03-02')!.total
    expect(t.kcal).toBe(1200); expect(C.remaining(t, plan.targets)).toEqual({ kcal: 600, p: 60, c: 150, f: 50 })
  })
  it('classifica nas bordas da faixa', () => { expect(C.status(1600, [1600, 1800])).toBe('dentro'); expect(C.status(1800.4, [1600, 1800])).toBe('dentro'); expect(C.status(1801, [1600, 1800])).toBe('acima'); expect(C.status(1599, [1600, 1800])).toBe('abaixo') })
  it('põe a ceia da madrugada no fim', () => expect(C.sortDay([meal('d', 1, 1, { time: '00:40' }), meal('d', 2, 1, { time: '08:00' })], 4).map(e => e.time)).toEqual(['08:00', '00:40']))
  it('gramas levam os macros juntos', () => expect(C.withGrams({ name: '', grams: 100, kcal: 165, p: 31, c: 0, f: 3.6 }, 150)).toMatchObject({ grams: 150, kcal: 248, p: 46.5, f: 5.4 }))
  it('acha macros que não fecham', () => { expect(C.macrosMismatch({ kcal: 500, p: 10, c: 10, f: 5 })).toBe(true); for (const f of starterFoods()) expect(C.macrosMismatch(f), f.name).toBe(false) })
})
describe('períodos', () => {
  it('deixa o dia aberto fora e separa atípicos', () => {
    const s = C.summarize([meal('2026-03-02', 1700, 200), meal('2026-03-03', 2700, 100, { atypical: true }), meal('2026-03-04', 300, 20)], plan, '2026-03-02', '2026-03-08', '2026-03-04')
    expect(s).toMatchObject({ logged: 2, proteinDays: 1, kcalDays: 1, atypicalDays: 1 }); expect(s.avg!.kcal).toBe(2200); expect(s.avgTypical!.kcal).toBe(1700)
  })
  it('usa a pesagem mais cedo do dia e média de 7 dias corridos', () => {
    const p = C.series([body('2026-03-01', 91), body('2026-03-01', 92, '20:00'), body('2026-03-05', 90), body('2026-03-08', 88)], 'weight')
    expect(p.map(x => x.v)).toEqual([91, 90, 88]); expect(C.movingAvg(p).map(x => x.v)).toEqual([91, 90.5, 89])
  })
  it('projeta a data da meta', () => {
    const pts = Array.from({ length: 15 }, (_, i) => ({ date: addDays('2026-03-01', i), v: 90 - i * 0.1 }))
    const r = C.project(pts, 80); expect(r.kind).toBe('ok'); if (r.kind === 'ok') { expect(r.perWeek).toBeCloseTo(-0.7); expect(Math.abs(diffDays('2026-03-15', r.date) - 86)).toBeLessThanOrEqual(1); expect(r.fast).toBe(false) }
  })
  it('não projeta com poucos dados nem na direção errada', () => {
    expect(C.project([{ date: '2026-03-01', v: 90 }], 80).kind).toBe('poucos'); expect(C.project([], 80).kind).toBe('poucos')
    expect(C.project(Array.from({ length: 15 }, (_, i) => ({ date: addDays('2026-03-01', i), v: 90 + i * 0.1 })), 80).kind).toBe('parado')
  })
})
describe('entradas externas', () => {
  it('lê números em português', () => { expect(toNum('72,35')).toBe(72.35); expect(toNum('1.800')).toBe(1800); expect(toNum('72.35')).toBe(72.35); expect(toNum('')).toBeNull(); expect(toNum('abc')).toBeNull() })
  it('limpa a resposta do Claude', () => {
    const { entry: e } = toEntry({ kind: 'meal', title: 'T', time: '25:99', items: [{ name: 'x', grams: '50', kcal: '100', p: -3, c: 'abc', f: null }], message: 'oi', next: 'x' }, { id: 'a', date: '2026-03-01', time: '09:00' })
    expect(e).toMatchObject({ kind: 'meal', items: [{ grams: 50, kcal: 100, p: 0, c: 0, f: 0 }] })
    expect(() => toEntry({ kind: 'nada' }, { id: 'a', date: '2026-03-01', time: '09:00' })).toThrow(); expect(() => toEntry(null, { id: 'a', date: '2026-03-01', time: '09:00' })).toThrow()
  })
  it('treino e balança', () => {
    const b = { id: 'a', date: '2026-03-01', time: '09:00' }
    expect(toEntry({ kind: 'workout', title: '', workout: { type: 'patins', minutes: 40, kcal: 300, km: 8 } }, b).entry).toMatchObject({ type: 'patins', km: 8 })
    expect(toEntry({ kind: 'body', body: { weight: 72.35, muscle: null } }, b).entry).toMatchObject({ weight: 72.35, muscle: null, fat: null })
  })
  it('sono fica no dia de acordar, não soma comida e sai no CSV', () => {
    const { entry: e } = toEntry({ kind: 'sleep', time: '06:40', sleep: { minutes: 432, deep: 70, score: 300 } }, { id: 'a', date: '2026-03-01', time: '09:00' })
    expect(e).toMatchObject({ kind: 'sleep', time: '06:40', minutes: 432, rem: null, score: 100 }); expect(C.byDay([e]).size).toBe(0)
    expect(C.sleepSeries([e, { ...e, id: 'b', minutes: 30 } as Entry])).toEqual([{ date: '2026-03-01', v: 7.2 }])
    expect(toCSV([e]).split('\r\n')[1]).toContain(',432,70,,,,100'); expect(toCSV([e]).split('\r\n')[1].split(',').length).toBe(23)
  })
  it('recusa arquivo estranho e data impossível', () => { expect(() => backup({}, '2026-03-01')).toThrow(); expect(entry({ kind: 'meal', date: '2026-02-30' })).toBeNull(); expect(nPlan({ targets: { p: [210, 190] } }, '2026-03-01').targets.p).toEqual([190, 210]) })
  it('CSV escapa texto e fórmula', () => { const s = toCSV([meal('2026-03-01', 1, 1, { title: '=A1, "x"' })]); expect(s).toContain('"\'=A1, ""x"""') ; const [h, r] = s.split('\r\n'); expect(h.split(',').length).toBe(23); expect(r.split(',').length).toBe(24) })
})
describe('sugestões', () => {
  it('sempre cabem no saldo', () => {
    for (const left of [{ kcal: 600, p: 60, c: 60, f: 20 }, { kcal: 250, p: 30, c: 10, f: 3 }, { kcal: 1800, p: 190, c: 150, f: 50 }]) {
      const o = suggest(starterFoods(), left); expect(o.length).toBeGreaterThan(1)
      for (const x of o) { expect(x.kcal).toBeLessThanOrEqual(left.kcal); expect(x.f).toBeLessThanOrEqual(left.f + 0.5) }
    }
    expect(suggest(starterFoods(), { kcal: -100, p: 10, c: 0, f: 0 })).toEqual([])
  })
})
