import { useMemo, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type { Meal, NextOption } from '../types'
import { useApp } from '../ctx'
import { byDay, cycleDay, isMeal, movingAvg, remaining, series, sortDay, summarize, zero } from '../lib/calc'
import { addDays, diffDays, fmtLong, fmtShort } from '../lib/date'
import { dec, int, kg, signed } from '../lib/format'
import { option } from '../lib/normalize'
import { suggest } from '../lib/suggest'
import { AIError } from '../services/ai'
import { analysisPrompt, context } from '../services/prompt'
import Composer from '../components/Composer'
import EntryRow from '../components/EntryRow'
import MacroBars from '../components/MacroBars'
import { Empty } from '../components/ui'

export default function Today() {
  const { state, plan, today } = useApp()
  const days = useMemo(() => byDay(state.entries), [state.entries])
  const total = days.get(today)?.total ?? zero(), left = remaining(total, plan.targets), n = cycleDay(plan, today)
  const list = sortDay(state.entries.filter(e => e.date === today), plan.dayCutoffHour)
  return <>
    <section className="hero">
      <div className="wrap">
        <div className="lead">
          <p>{fmtLong(today)}</p>
          <h1><strong>{int(Math.abs(left.kcal))}</strong> kcal {left.kcal >= 0 ? 'livres hoje' : 'acima do teto'}</h1>
          <p>{int(total.kcal)} consumidas de {int(plan.targets.kcal[0])}–{int(plan.targets.kcal[1])}. {left.p > 0 ? `Faltam ${int(left.p)} g de proteína.` : 'Proteína do dia batida.'}</p>
        </div>
        <Track n={n} />
      </div>
    </section>
    <div className="wrap cols">
      <div><Composer />
        <section className="card"><h2>Hoje</h2>{list.length ? <ul className="entries">{list.map(e => <EntryRow key={e.id} e={e} cutoff={plan.dayCutoffHour} />)}</ul> : <Empty>Nada registrado ainda. O primeiro registro do dia aparece aqui.</Empty>}</section>
      </div>
      <div>
        <section className="card"><h2>Consumido e saldo</h2><MacroBars total={total} plan={plan} open /></section>
        <Next />
        <Numbers n={n} />
      </div>
    </div>
  </>
}

/** A pista do ciclo: uma rodinha por dia. */
function Track({ n }: { n: number }) {
  const { state, plan, today } = useApp(), days = useMemo(() => byDay(state.entries), [state.entries])
  let hit = 0, logged = 0
  const dots = Array.from({ length: plan.cycleDays }, (_, i) => {
    const date = addDays(plan.startDate, i), d = days.get(date), meals = !!d?.meals, ok = meals && Math.round(d!.total.p) >= plan.targets.p[0]
    if (meals) logged++; if (ok) hit++
    return <i key={i} className={`${ok ? 'ok' : meals ? 'log' : date < today ? 'miss' : ''}${date === today ? ' now' : ''}`} />
  })
  return <div className="track">
    <b>{n < 1 ? `Começa em ${1 - n} ${n === 0 ? 'dia' : 'dias'}` : n > plan.cycleDays ? `Ciclo de ${plan.cycleDays} dias concluído` : `Dia ${n} de ${plan.cycleDays}`}</b>
    <div role="img" aria-label={`${logged} dias registrados, ${hit} com a proteína batida`}>{dots}</div>
    <small><i className="ok" /> proteína batida <i className="log" /> registrado <i className="miss" /> sem registro</small>
  </div>
}

function Next() {
  const { state, plan, today, ai } = useApp()
  const [mine, setMine] = useState<{ at: string; opts: NextOption[] } | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), ctl = useRef<AbortController | null>(null)
  const meals = sortDay(state.entries.filter(e => isMeal(e) && e.date === today), plan.dayCutoffHour) as Meal[]
  const total = byDay(meals).get(today)?.total ?? zero(), left = remaining(total, plan.targets)
  const stamp = JSON.stringify([today, total]), last = [...meals].sort((a, b) => a.createdAt - b.createdAt).at(-1)
  // O código confere o teto: opção do Claude que não cabe no saldo não aparece.
  const fits = (o: NextOption) => o.name && o.kcal <= left.kcal + 20 && o.f <= Math.max(0, left.f) + 3
  const fromClaude = (mine?.at === stamp ? mine.opts : last?.next ?? []).filter(fits)
  const opts = fromClaude.length ? fromClaude : suggest(state.foods, left)
  const done = left.kcal < 60
  async function more() {
    if (busy) return ctl.current?.abort()
    const c = (ctl.current = new AbortController()); setBusy(true); setErr('')
    try {
      const p = analysisPrompt(context(state, plan, today, today), 'Ainda não comi. Não registre nada: use kind "meal" com items vazio e preencha só next com 3 opções variadas para a próxima refeição, dentro do saldo atual.', 'meal', 0, '')
      const r = (await ai!.analyze(p, [], c.signal)) as any, o = (Array.isArray(r?.next) ? r.next : []).slice(0, 3).map(option).filter(fits)
      if (o.length) setMine({ at: stamp, opts: o }); else setErr('Nenhuma ideia nova coube no saldo. Mantive as atuais.')
    } catch (e) { if (!(e instanceof AIError && e.cancelled)) setErr(e instanceof AIError ? e.message : 'Não deu certo. Tente de novo.') } finally { setBusy(false) }
  }
  return <section className="card next">
    <h2>Próxima refeição</h2>
    <p className="say">{done
      ? left.kcal >= 0 ? 'Dia fechado nas calorias. Descanse e siga amanhã.' : `Você passou ${int(-left.kcal)} kcal do teto. Tudo bem: o que conta é a média da semana. Amanhã volte à meta normal, sem compensar.`
      : `${left.p > 0 ? `Busque ${int(left.p)} g de proteína` : 'Proteína já batida'}, com até ${int(left.kcal)} kcal e ${int(Math.max(0, left.f))} g de gordura.`}</p>
    {!done && <ul>{opts.map((o, i) => <li key={i}><b>{o.name}</b><span>{o.how}</span><small>{int(o.kcal)} kcal · P {int(o.p)} · C {int(o.c)} · G {int(o.f)}</small></li>)}</ul>}
    {!done && !opts.length && <Empty>Nenhuma combinação da sua memória cabe no saldo. Um alimento magro e pequeno resolve.</Empty>}
    {last?.coach && <details><summary>Comentário do Claude sobre {last.title}</summary><p>{last.coach}</p></details>}
    {err && <p className="err" role="alert">{err}</p>}
    {ai && !done && <button className="ghost" onClick={more}><RefreshCw className={busy ? 'spin' : ''} /> {busy ? 'Pensando… (parar)' : 'Outras ideias do Claude'}</button>}
  </section>
}

function Numbers({ n }: { n: number }) {
  const { state, plan, today } = useApp()
  const w = series(state.entries, 'weight'), avg = movingAvg(w), cur = avg.at(-1), s = summarize(state.entries, plan, plan.startDate, today, today)
  const start = plan.startWeight ?? w[0]?.v, stale = w.length ? diffDays(w.at(-1)!.date, today) : 0
  return <section className="card stats">
    <div><small>Peso (média de 7 dias)</small><b>{cur ? kg(Math.round(cur.v * 10) / 10) : '–'}</b><span>{cur ? (stale > 7 ? `última pesagem em ${fmtShort(w.at(-1)!.date)}` : plan.goalWeight ? (Math.abs(cur.v - plan.goalWeight) < 0.1 ? "na meta" : `a ${dec(Math.abs(cur.v - plan.goalWeight))} kg da meta (${kg(plan.goalWeight)})`) : '') : 'registre a primeira pesagem'}</span></div>
    <div><small>Desde o início</small><b>{cur && start ? `${signed(cur.v - start)} kg` : '–'}</b><span>{start ? `começou em ${kg(start)}` : ''}</span></div>
    <div><small>Dias concluídos</small><b>{Math.max(0, Math.min(plan.cycleDays, n - 1))}</b><span>de {plan.cycleDays}</span></div>
    <div><small>Proteína batida</small><b>{s.logged ? `${Math.round((s.proteinDays / s.logged) * 100)}%` : '–'}</b><span>{s.logged ? `${s.proteinDays} de ${s.logged} dias registrados` : 'sem dias fechados ainda'}</span></div>
  </section>
}
