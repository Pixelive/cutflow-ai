import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useApp } from '../ctx'
import { byDay, cycleDay, sortDay, zero } from '../lib/calc'
import { addDays, fmtLong, isDate } from '../lib/date'
import EntryRow from '../components/EntryRow'
import MacroBars from '../components/MacroBars'
import { Empty } from '../components/ui'

export default function Diary() {
  const { state, plan, today, day, openDay, blank } = useApp()
  const es = sortDay(state.entries.filter(e => e.date === day), plan.dayCutoffHour), d = byDay(es).get(day), n = cycleDay(plan, day)
  return <div className="wrap page">
    <h1>Diário</h1>
    <div className="daynav">
      <button className="icon" aria-label="Dia anterior" onClick={() => openDay(addDays(day, -1))}><ChevronLeft /></button>
      <div><b>{fmtLong(day)}</b><small>{n >= 1 && n <= plan.cycleDays ? `Dia ${n} do ciclo` : 'Fora do ciclo'}{day === today && ', hoje'}</small></div>
      <button className="icon" aria-label="Próximo dia" onClick={() => openDay(addDays(day, 1))}><ChevronRight /></button>
      <input id="diary-date" type="date" aria-label="Escolher dia" value={day} onChange={e => isDate(e.target.value) && openDay(e.target.value)} />
      {day !== today && <button className="ghost" onClick={() => openDay(today)}>Hoje</button>}
    </div>
    <div className="cols flush">
      <section className="card"><h2>Registros</h2>
        {es.length ? <ul className="entries">{es.map(e => <EntryRow key={e.id} e={e} cutoff={plan.dayCutoffHour} />)}</ul> : <Empty>Nenhum registro neste dia.</Empty>}
        <div className="actions"><button className="ghost" onClick={() => blank('meal', day)}><Plus /> Refeição</button><button className="ghost" onClick={() => blank('workout', day)}><Plus /> Treino</button><button className="ghost" onClick={() => blank('body', day)}><Plus /> Balança</button><button className="ghost" onClick={() => blank('sleep', day)}><Plus /> Sono</button></div>
      </section>
      <section className="card"><h2>Totais do dia</h2>{d?.meals || day === today ? <MacroBars total={d?.total ?? zero()} plan={plan} open={day === today} /> : <Empty>Os totais aparecem quando houver uma refeição.</Empty>}</section>
    </div>
  </div>
}
