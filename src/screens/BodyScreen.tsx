import { Plus } from 'lucide-react'
import { useApp } from '../ctx'
import { isBody, isSleep, isWorkout, sleepSeries, movingAvg, series, summarize } from '../lib/calc'
import { fmtShort, weekStart } from '../lib/date'
import { dec, hm, int, kg, signed } from '../lib/format'
import { Trend } from '../components/Charts'
import EntryRow from '../components/EntryRow'
import { Empty } from '../components/ui'

export default function BodyScreen() {
  const { state, plan, today, blank } = useApp()
  const w = series(state.entries, 'weight'), mu = series(state.entries, 'muscle'), fa = series(state.entries, 'fat'), avg = movingAvg(w)
  const bodies = state.entries.filter(isBody).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)), logs = state.entries.filter(isWorkout).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
  const wk = summarize(state.entries, plan, weekStart(today), today, today), d = (s: typeof w) => (s.length > 1 ? s.at(-1)!.v - s.at(-2)!.v : 0)
  const sl = sleepSeries(state.entries), slAvg = movingAvg(sl), nights = state.entries.filter(isSleep).sort((a, b) => b.date.localeCompare(a.date))
  const dw = d(w), dm = d(mu), notes: string[] = []
  if (Math.abs(dw) >= 0.5) notes.push(`O peso mudou ${signed(dw)} kg desde a pesagem anterior. Variações assim costumam ser água, sal, carboidrato ou intestino, não gordura.`)
  if (dm <= -0.3) notes.push(`A balança marcou ${signed(dm)} kg de músculo. Ela calcula isso pela água do corpo: se você treina e bate a proteína, uma leitura menor não indica perda muscular. Olhe a linha, não o ponto.`)
  return <div className="wrap page">
    <h1>Corpo, treinos e sono</h1>
    <div className="calm"><b>Leia a linha, não o ponto.</b> {notes.length ? notes.join(' ') : 'Uma pesagem isolada diz pouco. Para comparar bem, pese-se de manhã, em jejum e depois do banheiro.'}</div>
    <section className="card"><div className="titlebar"><h2>{avg.length ? `Peso: média de ${dec(avg.at(-1)!.v)} kg` : 'Peso'}</h2><button className="ghost" onClick={() => blank('body')}><Plus /> Pesagem</button></div>
      {w.length ? <><Trend raw={w} avg={avg} fmt={v => kg(Math.round(v * 100) / 100)} label="Peso em kg" h={250} /><p className="key"><span><i className="k-line" />média de 7 dias</span><span><i className="k-dot" />pesagem</span></p></> : <Empty>Registre uma pesagem para começar o gráfico.</Empty>}
    </section>
    <div className="cols half flush">
      {([['Massa muscular', mu], ['Massa de gordura', fa]] as const).map(([t, s]) => <section className="card" key={t}><h2>{t}{s.length > 0 && `: ${dec(s.at(-1)!.v)} kg`}</h2>{s.length ? <Trend raw={s} avg={movingAvg(s)} fmt={v => kg(Math.round(v * 10) / 10)} label={`${t} em kg, estimada pela balança`} h={180} /> : <Empty>Sem leituras ainda.</Empty>}</section>)}
    </div>
    <section className="card"><div className="titlebar"><h2>{slAvg.length ? `Sono: média de ${hm(slAvg.at(-1)!.v * 60)}` : 'Sono'}</h2><button className="ghost" onClick={() => blank('sleep')}><Plus /> Sono</button></div>
      {sl.length ? <><Trend raw={sl} avg={slAvg} fmt={v => hm(v * 60)} label="Horas dormidas por noite" h={180} /><p className="key"><span><i className="k-line" />média de 7 dias</span><span><i className="k-dot" />noite</span></p>
        <details><summary>Ver noites</summary><ul className="entries dated">{nights.slice(0, 20).map(e => <Dated key={e.id} d={e.date}><EntryRow e={e} cutoff={0} /></Dated>)}</ul></details></> : <Empty>Mande um print do Samsung Health em Hoje, na opção Sono, para começar.</Empty>}
    </section>
    <div className="cols half flush">
      <section className="card"><div className="titlebar"><h2>Treinos: {wk.workouts} nesta semana</h2><button className="ghost" onClick={() => blank('workout')}><Plus /> Treino</button></div>
        <p className="hint">Meta de {plan.workoutsPerWeek} treinos de força por semana.{wk.workoutKcal > 0 && ` Gasto estimado na semana: ${int(wk.workoutKcal)} kcal.`} O gasto é só contexto e não aumenta o saldo de comida.</p>
        {logs.length ? <ul className="entries dated">{logs.slice(0, 20).map(e => <Dated key={e.id} d={e.date}><EntryRow e={e} cutoff={0} /></Dated>)}</ul> : <Empty>Nenhum treino registrado.</Empty>}</section>
      <section className="card"><h2>Medições</h2>{bodies.length ? <ul className="entries dated">{bodies.slice(0, 20).map(e => <Dated key={e.id} d={e.date}><EntryRow e={e} cutoff={0} /></Dated>)}</ul> : <Empty>Nenhuma medição registrada.</Empty>}</section>
    </div>
  </div>
}
const Dated = ({ d, children }: { d: string; children: React.ReactNode }) => <><li className="date">{fmtShort(d)}</li>{children}</>
