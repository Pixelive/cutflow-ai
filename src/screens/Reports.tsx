import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Sparkles, Trash2 } from 'lucide-react'
import { useApp } from '../ctx'
import { byDay, KEYS, LABEL, movingAvg, project, series, status, summarize, UNIT, type Summary } from '../lib/calc'
import { addDays, diffDays, fmtFull, fmtMonth, fmtShort, monthStart, weekStart } from '../lib/date'
import { save, toCSV, toJSON } from '../lib/export'
import { dec, int, kg, signed, uid } from '../lib/format'
import { AIError } from '../services/ai'
import { context, reportPrompt } from '../services/prompt'
import { DayBars } from '../components/Charts'
import { Empty, Md, Seg } from '../components/ui'

type P = 'semana' | 'mes' | 'ciclo'
export default function Reports() {
  const { state, plan, today, ai, store, attempt, toast } = useApp()
  const [p, setP] = useState<P>('semana'), [off, setOff] = useState(0), [busy, setBusy] = useState(false), [live, setLive] = useState(''), [err, setErr] = useState(''), ctl = useRef<AbortController | null>(null)
  const [from, to, title] = useMemo((): [string, string, string] => {
    if (p === 'semana') { const f = addDays(weekStart(today), off * 7); return [f, addDays(f, 6), `${fmtShort(f)} a ${fmtShort(addDays(f, 6))}`] }
    if (p === 'mes') { let f = monthStart(today); for (let i = 0; i > off; i--) f = monthStart(addDays(f, -1)); return [f, addDays(monthStart(addDays(f, 32)), -1), fmtMonth(f)] }
    return [plan.startDate, addDays(plan.startDate, plan.cycleDays - 1), plan.name]
  }, [p, off, today, plan])
  const days = useMemo(() => byDay(state.entries), [state.entries]), s = summarize(state.entries, plan, from, to, today)
  const bars = Array.from({ length: diffDays(from, to) + 1 }, (_, i) => { const date = addDays(from, i), d = days.get(date); return { date, v: d?.meals ? d.total.kcal : null, p: d?.meals ? d.total.p : null, atypical: d?.atypical } })
  const w = series(state.entries, 'weight'), avg = movingAvg(w), pr = project(w, plan.goalWeight), elapsed = Math.max(0, Math.min(diffDays(from, today), diffDays(from, to) + 1))
  const diff = s.avg && s.avgTypical ? s.avg.kcal - s.avgTypical.kcal : 0
  async function write() {
    const c = (ctl.current = new AbortController()); setBusy(true); setErr(''); setLive('')
    try {
      const text = await ai!.ask(reportPrompt(context(state, plan, today, today), title, stats(s, elapsed, from, to) + `\nProjeção: ${JSON.stringify(pr)}`), [{ role: 'user', text: 'Escreva o relatório.' }], setLive, c.signal)
      await attempt(() => store.saveReport({ id: uid(), title: `Relatório: ${title}`, text, createdAt: Date.now() }), 'Relatório salvo')
    } catch (e) { if (!(e instanceof AIError && e.cancelled)) setErr(e instanceof AIError ? e.message : 'Não deu certo. Tente de novo.') } finally { setBusy(false); setLive('') }
  }
  const out = (kind: 'json' | 'csv') => save(`cutflow-${today}.${kind}`, kind === 'json' ? toJSON(state) : toCSV(state.entries), kind === 'json' ? 'application/json' : 'text/csv').catch((e: any) => toast(e?.message && e instanceof Error ? e.message : 'O arquivo não foi salvo.'))
  return <div className="wrap page">
    <h1>Relatórios</h1>
    <div className="daynav"><Seg label="Período" options={[['semana', 'Semana'], ['mes', 'Mês'], ['ciclo', 'Ciclo']]} value={p} onChange={v => { setP(v); setOff(0) }} />
      {p !== 'ciclo' && <><button className="icon" aria-label="Período anterior" onClick={() => setOff(off - 1)}><ChevronLeft /></button><button className="icon" aria-label="Próximo período" disabled={off >= 0} onClick={() => setOff(off + 1)}><ChevronRight /></button></>}<b>{title}</b></div>
    <section className="card">
      <h2>{s.avg ? `Média de ${int(s.avg.kcal)} kcal por dia` : 'Ainda sem dias fechados neste período'}</h2>
      <DayBars data={bars} range={plan.targets.kcal} fmt={v => `${int(v)} kcal`} label="Calorias por dia" />
      <p className="key"><span><i className="k-band" />faixa da meta</span><span><i className="k-bar" />dia normal</span><span><i className="k-atyp" />dia fora do plano</span></p>
      <details><summary>Ver em tabela</summary><div className="scroll"><table><thead><tr><th>Dia</th><th>kcal</th><th>Proteína</th></tr></thead><tbody>{bars.filter(b => b.v).map(b => <tr key={b.date}><td>{fmtShort(b.date)}</td><td>{int(b.v!)}</td><td>{int(b.p!)} g</td></tr>)}</tbody></table></div></details>
    </section>
    <div className="cols half flush">
      <section className="card"><h2>Médias e consistência</h2>
        {s.avg ? <dl>{KEYS.map(k => { const st = status(s.avg![k], plan.targets[k]); const tone = k === 'p' && st === 'acima' ? 'dentro' : st; return <div key={k}><dt>{LABEL[k]}</dt><dd><b>{int(s.avg![k])} {UNIT[k]}</b> <span className={`pill ${tone}`}>{{ dentro: 'Dentro', abaixo: 'Abaixo', acima: 'Acima' }[st]}</span></dd></div> })}
          <div><dt>Dias registrados</dt><dd><b>{s.logged}</b> de {elapsed}</dd></div><div><dt>Proteína batida</dt><dd><b>{s.proteinDays}</b> de {s.logged}</dd></div><div><dt>Calorias na faixa</dt><dd><b>{s.kcalDays}</b> de {s.logged}</dd></div><div><dt>Treinos</dt><dd><b>{s.workouts}</b></dd></div></dl> : <Empty>As médias usam só dias já encerrados. Hoje entra amanhã.</Empty>}
        {s.avg && <p className="hint">{s.atypicalDays && s.avgTypical ? `${s.atypicalDays} ${s.atypicalDays > 1 ? 'dias' : 'dia'} fora do plano mudaram a média em ${signed(diff, 0)} kcal por dia. ` : ''}O dia de hoje entra só depois de encerrado.</p>}
      </section>
      <section className="card"><h2>{pr.kind === 'ok' ? `${kg(plan.goalWeight!)} por volta de ${fmtFull(pr.date)}` : 'Projeção até a meta'}</h2>
        {pr.kind === 'ok' && <><p>No ritmo das últimas 4 semanas: {signed(pr.perWeek, 2)} kg por semana. É uma estimativa e muda a cada pesagem.</p>{pr.fast && <p className="calm">O ritmo está acima de 1% do peso por semana. Para proteger músculo e energia, considere comer um pouco mais ou conversar com um nutricionista.</p>}</>}
        {pr.kind === 'poucos' && <Empty>{plan.goalWeight ? `Preciso de pelo menos 4 pesagens em 10 dias para projetar com honestidade. Você tem ${pr.have}.` : 'Defina um peso meta no Plano.'}</Empty>}
        {pr.kind === 'parado' && <p>O peso está estável ou indo na direção contrária ({signed(pr.perWeek, 2)} kg por semana), então ainda não dá para estimar uma data. Veja a média de calorias antes de mudar o plano.</p>}
        {pr.kind === 'chegou' && <p>Você chegou à meta. Hora de pensar em dieta reversa ou manutenção.</p>}
        {avg.length > 0 && plan.goalWeight && <p className="hint">Média atual: {dec(avg.at(-1)!.v)} kg. Meta: {kg(plan.goalWeight)}.</p>}
      </section>
    </div>
    <section className="card"><h2>Relatório do Claude</h2>
      <p className="hint">Um resumo escrito de {title}, com próximos passos.</p>
      <div className="actions">{busy ? <button className="primary" onClick={() => ctl.current?.abort()}>Parar</button> : <button className="primary" disabled={!ai || !s.logged} onClick={write}><Sparkles /> Gerar relatório</button>}</div>
      {err && <p className="err" role="alert">{err}</p>}{busy && (live ? <Md text={live} /> : <p role="status">Pensando…</p>)}
      {state.reports.map((r, i) => <details key={r.id} open={i === 0 && !busy}><summary>{r.title} ({new Date(r.createdAt).toLocaleDateString('pt-BR')})</summary><Md text={r.text} />
        <button className="ghost danger" onClick={() => attempt(() => store.deleteReport(r.id)).then(ok => ok && toast('Relatório excluído', () => attempt(() => store.saveReport(r))))}><Trash2 /> Excluir</button></details>)}
    </section>
    <section className="card"><h2>Exportar</h2><p className="hint">O JSON é o backup completo (sem fotos) e pode ser importado em Plano. O CSV abre em qualquer planilha.</p><div className="actions"><button className="ghost" onClick={() => out('json')}><Download /> JSON</button><button className="ghost" onClick={() => out('csv')}><Download /> CSV</button></div></section>
  </div>
}
const stats = (s: Summary, elapsed: number, from: string, to: string) => {
  const f = (m: Summary['avg']) => (m ? KEYS.map(k => `${LABEL[k]} ${Math.round(m[k])} ${UNIT[k]}`).join(', ') : 'sem dados')
  return `Período ${from} a ${to}; ${s.logged} dias fechados registrados de ${elapsed}.\nMédia: ${f(s.avg)}.\nMédia sem dias atípicos: ${f(s.avgTypical)} (${s.atypicalDays} atípicos).\nProteína batida em ${s.proteinDays} dias; calorias na faixa em ${s.kcalDays}.\nTreinos: ${s.workouts}, cerca de ${s.workoutKcal} kcal.`
}
