import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Food } from '../types'
import { useApp } from '../ctx'
import { dec, int, uid } from '../lib/format'
import { Empty, Field, Num, Sheet } from '../components/ui'

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export default function Foods() {
  const { state, store, plan, attempt, toast } = useApp()
  const [q, setQ] = useState(''), [ed, setEd] = useState<Food | null>(null), [rules, setRules] = useState(plan.rules)
  const list = state.foods.filter(f => norm(f.name + ' ' + (f.note ?? '')).includes(norm(q)))
  const del = (f: Food) => { setEd(null); attempt(() => store.deleteFood(f.id)).then(ok => ok && toast(`${f.name} excluído`, () => attempt(() => store.saveFood(f)))) }
  return <div className="wrap page">
    <h1>Memória de alimentos</h1>
    <p className="intro">O Claude usa estes valores sempre que reconhece um alimento seu. Os marcados para conferir são médias: ajuste com o rótulo.</p>
    <div className="cols flush">
      <section className="card">
        <div className="actions top"><input id="food-q" type="search" placeholder="Buscar alimento" aria-label="Buscar alimento" value={q} onChange={e => setQ(e.target.value)} />
          <button className="primary" onClick={() => setEd({ id: uid(), name: '', portion: '100 g', grams: 100, kcal: 0, p: 0, c: 0, f: 0 })}><Plus /> Novo</button></div>
        {list.length ? <ul className="entries">{list.map(f => <li key={f.id}><button className="entry nothumb" onClick={() => setEd(f)}>
          <span className="what"><b>{f.name}</b><small>{f.portion}{f.note && ` · ${f.note}`}{f.check && <em> · conferir rótulo</em>}</small></span>
          <span className="nums"><b>{int(f.kcal)} kcal</b><small>P {dec(f.p)} · C {dec(f.c)} · G {dec(f.f)}</small></span></button></li>)}</ul>
          : <Empty>{q ? 'Nada encontrado.' : 'Sua memória está vazia.'}</Empty>}
      </section>
      <section className="card"><h2>Preferências e regras</h2>
        <p className="hint">Molhos, restaurantes, marcas e hábitos. O Claude lê isto em toda análise.</p>
        <textarea id="rules" rows={12} aria-label="Preferências e regras" value={rules} onChange={e => setRules(e.target.value)} placeholder={'Ex.: atum sempre drenado.\nCarne sem óleo, a menos que eu diga.\nKebab: molho de alho à parte.'} />
        <div className="actions"><button className="primary" disabled={rules === plan.rules} onClick={() => attempt(() => store.savePlan({ ...plan, rules }), 'Regras salvas')}>Salvar regras</button></div>
      </section>
    </div>
    {ed && <Sheet title={ed.name || 'Novo alimento'} onClose={() => setEd(null)} foot={<>
      {state.foods.some(f => f.id === ed.id) && <button className="ghost danger" onClick={() => del(ed)}><Trash2 /> Excluir</button>}
      <button className="primary" disabled={!ed.name.trim()} onClick={async () => { if (await attempt(() => store.saveFood({ ...ed, name: ed.name.trim() }), 'Salvo')) setEd(null) }}>Salvar</button></>}>
      <div className="row g3"><Field label="Nome"><input id="fd-name" value={ed.name} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field>
        <Field label="Porção padrão"><input id="fd-portion" value={ed.portion} onChange={e => setEd({ ...ed, portion: e.target.value })} /></Field><Num label="Peso da porção" unit="g ou ml" value={ed.grams} onChange={v => setEd({ ...ed, grams: v })} /></div>
      <div className="row g4">{([['kcal', 'Calorias', 'kcal'], ['p', 'Proteína', 'g'], ['c', 'Carboidratos', 'g'], ['f', 'Gordura', 'g']] as const).map(([k, l, u]) => <Num key={k} label={l} unit={u} value={ed[k]} onChange={v => setEd({ ...ed, [k]: v ?? 0 })} />)}</div>
      <Field label="Observação"><input id="fd-note" placeholder="drenado, sem óleo, peso cru…" value={ed.note ?? ''} onChange={e => setEd({ ...ed, note: e.target.value })} /></Field>
      <label className="check"><input id="fd-check" type="checkbox" checked={!!ed.check} onChange={e => setEd({ ...ed, check: e.target.checked })} /> Ainda preciso conferir no rótulo</label>
    </Sheet>}
  </div>
}
