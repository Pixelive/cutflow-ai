import { useEffect, useState } from 'react'
import { Dumbbell, Moon, Scale, Utensils } from 'lucide-react'
import type { Entry } from '../types'
import { useApp } from '../ctx'
import { mealTotal } from '../lib/calc'
import { dec, hm, int, kg } from '../lib/format'

function Thumb({ e }: { e: Entry }) {
  const { store } = useApp(), [src, setSrc] = useState<string | null>(null)
  useEffect(() => { let on = true; if (e.hasThumb) store.thumb(e.id).then(s => on && setSrc(s && /^data:image\/jpeg;base64,/.test(s) ? s : null)); return () => { on = false } }, [e.id, e.hasThumb, store])
  if (src) return <img className="thumb" src={src} alt="" />
  const I = e.kind === 'meal' ? Utensils : e.kind === 'workout' ? Dumbbell : e.kind === 'sleep' ? Moon : Scale
  return <span className={`thumb k-${e.kind}`}><I /></span>
}
export default function EntryRow({ e, cutoff }: { e: Entry; cutoff: number }) {
  const { edit } = useApp()
  const late = e.kind !== 'sleep' && Number(e.time.slice(0, 2)) < cutoff
  let big = '', sub = ''
  if (e.kind === 'meal') { const t = mealTotal(e); big = `${int(t.kcal)} kcal`; sub = `P ${int(t.p)} · C ${int(t.c)} · G ${int(t.f)}` }
  else if (e.kind === 'workout') { big = e.kcal ? `~${int(e.kcal)} kcal` : e.minutes ? `${int(e.minutes)} min` : ''; sub = [e.minutes && e.kcal && `${int(e.minutes)} min`, e.km && `${dec(e.km)} km`].filter(Boolean).join(' · ') }
  else if (e.kind === 'sleep') { big = e.minutes ? hm(e.minutes) : ''; sub = [e.score && `nota ${int(e.score)}`, e.deep && `profundo ${hm(e.deep)}`].filter(Boolean).join(' · ') }
  else { big = e.weight ? kg(e.weight) : ''; sub = [e.muscle && `músculo ${dec(e.muscle)}`, e.fat && `gordura ${dec(e.fat)}`].filter(Boolean).join(' · ') }
  return (
    <li><button className="entry" onClick={() => edit(e)}>
      <Thumb e={e} />
      <span className="what"><b>{e.title}</b><small>{e.time}{late && ' (madrugada)'}{e.kind === 'meal' && e.atypical && ' · fora do plano'}{e.kind === 'meal' && e.items.length > 0 && ` · ${e.items.map(i => i.name).join(', ')}`}</small></span>
      <span className="nums"><b>{big}</b><small>{sub}</small></span>
    </button></li>
  )
}
