// Sugestões que não dependem do Claude: combina a sua memória de alimentos com o saldo do dia.
import type { Food, Macros, NextOption } from '../types'
import { add, scale } from './calc'
import { dec } from './format'

const isProtein = (x: Food) => x.p >= 6 && x.p * 4 >= x.kcal * 0.4
const isSide = (x: Food) => !isProtein(x) && x.c * 4 >= x.kcal * 0.5 && x.kcal >= 30

export function suggest(foods: Food[], left: Macros, take = 3): NextOption[] {
  if (left.kcal < 60) return []
  const goalP = Math.min(Math.max(left.p, 0), 50), goalK = Math.min(left.kcal, 600)
  const prots = foods.filter(isProtein), sides: (Food | null)[] = [null, ...foods.filter(isSide)]
  const all: { score: number; key: string; side: string; o: NextOption }[] = []
  for (const a of prots) for (const b of sides) for (const qa of [0.5, 1, 1.5, 2, 3]) for (const qb of b ? [0.5, 1, 1.5] : [0]) {
    const m = b ? add(scale(a, qa), scale(b, qb)) : scale(a, qa)
    if (m.kcal > left.kcal || m.f > Math.max(left.f, 0) + 0.5 || m.c > Math.max(left.c, 0) + 3) continue
    const score = Math.abs(m.p - goalP) * 3 + Math.abs(m.kcal - goalK) * 0.12 + (qa > 2 ? 12 : 0) + (b ? 0 : 8)
    const q = (x: Food, k: number) => (x.grams ? `${dec(Math.round(x.grams * k))} g` : `${dec(k)} × ${x.portion}`)
    all.push({
      score, key: a.id, side: b?.id ?? '',
      o: { ...m, name: b ? `${a.name} + ${b.name}` : a.name, how: b ? `${q(a, qa)} e ${q(b, qb)}` : q(a, qa) },
    })
  }
  all.sort((x, y) => x.score - y.score)
  const out: typeof all = []
  for (const x of all) {
    if (out.some(y => y.key === x.key || (x.side && y.side === x.side))) continue
    out.push(x); if (out.length === take) break
  }
  return out.map(x => x.o)
}
