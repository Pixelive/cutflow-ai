import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import type { MacroKey, Plan } from '../types'
import { useApp } from '../ctx'
import { kcalFromMacros, LABEL, UNIT } from '../lib/calc'
import { isDate } from '../lib/date'
import { int } from '../lib/format'
import { backup } from '../lib/normalize'
import { MODELS } from '../services/ai'
import { Field, Num, Seg } from '../components/ui'

const STRAT = [['cutting', 'Cutting'], ['reversa', 'Dieta reversa'], ['manutencao', 'Manutenção']] as const
export function PlanForm({ initial, onSave, cta }: { initial: Plan; onSave(p: Plan): void; cta: string }) {
  const [p, setP] = useState(initial), set = (x: Partial<Plan>) => setP(q => ({ ...q, ...x }))
  const t = p.targets, mid = (k: MacroKey) => (t[k][0] + t[k][1]) / 2, k = kcalFromMacros({ kcal: 0, p: mid('p'), c: mid('c'), f: mid('f') })
  const bad = !isDate(p.startDate) ? 'Escolha a data de início.' : p.cycleDays < 1 ? 'O ciclo precisa de pelo menos 1 dia.' : (Object.keys(t) as MacroKey[]).some(x => t[x][0] > t[x][1] || t[x][1] <= 0) ? 'Em cada meta, o mínimo não pode passar do máximo.' : ''
  return <>
    <section className="card"><h2>Ciclo</h2>
      <Seg label="Estratégia" options={STRAT} value={p.strategy} onChange={v => set({ strategy: v })} />
      <div className="row g3"><Field label="Nome do ciclo"><input id="pl-name" value={p.name} onChange={e => set({ name: e.target.value })} /></Field><Field label="Início"><input id="pl-start" type="date" value={p.startDate} onChange={e => set({ startDate: e.target.value })} /></Field><Num label="Duração" unit="dias" value={p.cycleDays} onChange={v => set({ cycleDays: Math.min(730, Math.round(v ?? 0)) })} /></div>
      <div className="row g4"><Num label="Peso inicial" unit="kg" value={p.startWeight} onChange={v => set({ startWeight: v })} /><Num label="Peso meta" unit="kg" value={p.goalWeight} onChange={v => set({ goalWeight: v })} /><Num label="Músculo inicial" unit="kg" value={p.startMuscle} onChange={v => set({ startMuscle: v })} /><Num label="Gordura inicial" unit="kg" value={p.startFat} onChange={v => set({ startFat: v })} /></div>
      <div className="row g3"><Num label="Treinos de força por semana" value={p.workoutsPerWeek} onChange={v => set({ workoutsPerWeek: Math.round(v ?? 0) })} /><Field label="O dia vira às"><select id="pl-cut" value={p.dayCutoffHour} onChange={e => set({ dayCutoffHour: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map(h => <option key={h} value={h}>{h}h</option>)}</select></Field></div>
      <p className="hint">O que você registrar antes desse horário conta para o dia anterior.</p>
    </section>
    <section className="card"><h2>Metas diárias</h2>
      <div className="targets">{(['kcal', 'p', 'c', 'f'] as MacroKey[]).map(m => <fieldset key={m}><legend>{LABEL[m]} ({UNIT[m]})</legend><Num bare label={`${LABEL[m]}, mínimo`} value={t[m][0]} onChange={v => set({ targets: { ...t, [m]: [v ?? 0, t[m][1]] } })} /><span>a</span><Num bare label={`${LABEL[m]}, máximo`} value={t[m][1]} onChange={v => set({ targets: { ...t, [m]: [t[m][0], v ?? 0] } })} /></fieldset>)}</div>
      <p className="hint">O meio das faixas de macros soma {int(k)} kcal.{k > t.kcal[1] * 1.03 || k < t.kcal[0] * 0.97 ? ' Isso fica fora da sua faixa de calorias: vale ajustar uma das metas.' : ' Está de acordo com a sua faixa de calorias.'}</p>
      {t.kcal[1] > 0 && t.kcal[0] < 1200 && <p className="warn">Menos de 1.200 kcal por dia só com acompanhamento profissional.</p>}
      {bad && <p className="err" role="alert">{bad}</p>}
      <div className="actions"><button className="primary" disabled={!!bad} onClick={() => onSave(p)}>{cta}</button></div>
    </section>
  </>
}
export function ImportButton({ label = 'Importar backup' }: { label?: string }) {
  const { store, today, attempt, toast } = useApp(), ref = useRef<HTMLInputElement>(null)
  async function read(f?: File) {
    if (!f) return
    try { const b = backup(JSON.parse(await f.text()), today); await attempt(() => store.restore(b), `Importado: ${b.entries.length} registros e ${b.foods.length} alimentos`) }
    catch { toast('Este arquivo não é um backup do CutFlow.') }
  }
  return <><button className="ghost" onClick={() => ref.current?.click()}><Upload /> {label}</button><input ref={ref} type="file" accept=".json,application/json" hidden onChange={e => { read(e.target.files?.[0]); e.target.value = '' }} /></>
}
export default function PlanScreen() {
  const { store, plan, attempt, startDemo } = useApp()
  return <div className="wrap page"><h1>Plano</h1>
    <PlanForm initial={plan} cta="Salvar plano" onSave={p => attempt(() => store.savePlan({ ...p, rules: plan.rules }), 'Plano salvo')} />
    <ClaudeCard />
    <section className="card"><h2>Seus dados</h2><p>{store.mode === 'claude' ? 'Ficam guardados neste app, na sua conta do Claude, e aparecem em todos os seus aparelhos.' : store.mode === 'local' ? 'Ficam só neste navegador. Se limpar os dados do navegador, eles somem: exporte um JSON de vez em quando em Relatórios.' : 'Você está vendo dados de exemplo. Nada é salvo.'}</p>
      <div className="actions"><ImportButton />{store.mode !== 'demo' && <button className="ghost" onClick={startDemo}>Ver com dados de exemplo</button>}</div><p className="hint">Importar soma ao que já existe e atualiza registros repetidos.</p></section>
  </div>
}
function ClaudeCard() {
  const { ai, keyCfg, setKey, toast, store } = useApp(), [c, setC] = useState(keyCfg)
  if (__ARTIFACT__) return <section className="card"><h2>Claude</h2><p>{ai?.mode === 'conta' ? 'Ligado à sua conta do Claude. Não precisa de chave: cada análise conta no uso normal do seu plano.' : store.mode === 'demo' ? 'No exemplo, as respostas são prontas e não usam sua conta.' : 'O Claude não respondeu. Abra este app pelo claude.ai com a sua conta e autorize o uso.'}</p></section>
  return <section className="card"><h2>Claude</h2>
    <p>{keyCfg.key || keyCfg.baseURL ? 'Conectado neste aparelho.' : 'Cole uma chave da API do Claude para ligar as análises.'} Crie a chave em <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">platform.claude.com</a>, de preferência com um limite de gasto mensal.</p>
    <form onSubmit={e => { e.preventDefault(); setKey({ ...c, key: c.key.trim(), baseURL: c.baseURL.trim() }); toast('Conexão salva neste aparelho') }}>
      <div className="row g3"><Field label="Chave da API"><input id="api-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" value={c.key} onChange={e => setC({ ...c, key: e.target.value })} /></Field>
        <Field label="Modelo"><select id="api-model" value={c.model} onChange={e => setC({ ...c, model: e.target.value })}>{MODELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Proxy (opcional)"><input id="api-proxy" type="url" placeholder="https://…" value={c.baseURL} onChange={e => setC({ ...c, baseURL: e.target.value })} /></Field></div>
      <p className="hint">A chave fica só neste navegador e vai direto para a Anthropic, nunca para o GitHub nem para o arquivo exportado. Com um proxy seu, a chave pode ficar no servidor e este campo fica vazio.</p>
      <div className="actions"><button className="primary">Salvar conexão</button>{keyCfg.key && <button type="button" className="ghost danger" onClick={() => { const n = { ...c, key: '' }; setC(n); setKey(n); toast('Chave apagada deste aparelho') }}>Apagar chave</button>}</div>
    </form></section>
}
