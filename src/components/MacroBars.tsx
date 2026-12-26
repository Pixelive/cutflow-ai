import { KEYS, LABEL, UNIT, remaining, status } from '../lib/calc'
import { int } from '../lib/format'
import type { Macros, Plan } from '../types'

const ST = { dentro: 'Dentro', abaixo: 'Abaixo', acima: 'Acima' }
export default function MacroBars({ total, plan, open }: { total: Macros; plan: Plan; open: boolean }) {
  const left = remaining(total, plan.targets)
  return <ul className="macros">{KEYS.map(k => {
    const [lo, hi] = plan.targets[k], max = Math.max(hi * 1.2, total[k]) || 1, st = status(total[k], [lo, hi]), tone = k === 'p' && st === 'acima' ? 'dentro' : st
    const say = k === 'p' ? (left.p > 0 ? `faltam ${int(left.p)} g` : 'mínimo batido') : left[k] >= 0 ? `sobram ${int(left[k])} ${UNIT[k]}` : `${int(-left[k])} ${UNIT[k]} acima`
    return <li key={k}>
      <div><b>{LABEL[k]}</b><span className={`pill ${open && st === 'abaixo' ? 'open' : tone}`}>{open ? say : ST[st]}</span></div>
      <div className="bar" role="img" aria-label={`${LABEL[k]}: ${int(total[k])} ${UNIT[k]} de uma meta de ${lo} a ${hi}`}>
        <i className="zone" style={{ left: `${(lo / max) * 100}%`, width: `${((hi - lo) / max) * 100}%` }} /><i className={`fill ${tone}`} style={{ width: `${(total[k] / max) * 100}%` }} />
      </div>
      <div className="sub"><span><b>{int(total[k])}</b> {UNIT[k]}</span><span>meta {int(lo)}–{int(hi)}</span></div>
    </li>
  })}</ul>
}
