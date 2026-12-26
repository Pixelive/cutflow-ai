import { useState } from 'react'
import { BookmarkPlus, Plus, Trash2 } from 'lucide-react'
import type { Body, Sleep, Entry, Meal, MealItem, Workout } from '../types'
import { useApp } from '../ctx'
import { macrosMismatch, mealTotal, withGrams } from '../lib/calc'
import { isDate, isTime } from '../lib/date'
import { dec, int, uid } from '../lib/format'
import { Field, Hours, Num, Sheet } from './ui'

const TITLE = { meal: 'Refeição', workout: 'Treino', body: 'Balança', sleep: 'Sono' }
const CONF = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' }
export const WTYPES = [['forca', 'Força'], ['patins', 'Patins'], ['corrida', 'Corrida'], ['cardio', 'Cardio'], ['outro', 'Outro']] as const

export default function Editor({ entry, thumb, question, isNew, onClose, onSaved }: { entry: Entry; thumb?: string; question?: string; isNew?: boolean; onClose(): void; onSaved?(): void }) {
  const { store, attempt, remove } = useApp()
  const [e, setE] = useState<Entry>(entry), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const set = (p: Partial<Meal> | Partial<Workout> | Partial<Body> | Partial<Sleep>) => setE(x => ({ ...x, ...p }) as Entry)
  async function save() {
    if (!isDate(e.date) || !isTime(e.time)) return setErr('Confira o dia e o horário.')
    if (e.kind === 'meal' && !e.items.length) return setErr('Adicione pelo menos um item.')
    if (e.kind === 'body' && [e.weight, e.muscle, e.fat, e.bone].every(v => v == null)) return setErr('Preencha pelo menos um valor da balança.')
    if (e.kind === 'sleep' && !e.minutes) return setErr('Preencha o tempo dormido.')
    setBusy(true)
    const clean = { ...e, title: e.title.trim() || TITLE[e.kind], ...(thumb ? { hasThumb: true } : {}) } as Entry
    // Se a comida mudou, as ideias calculadas antes deixam de valer.
    if (!isNew && clean.kind === 'meal' && entry.kind === 'meal' && JSON.stringify(clean.items) !== JSON.stringify(entry.items)) delete clean.next
    const ok = await attempt(() => store.saveEntry(clean, thumb), 'Salvo')
    setBusy(false); if (ok) { onSaved?.(); onClose() }
  }
  return (
    <Sheet title={isNew ? `Conferir ${TITLE[e.kind].toLowerCase()}` : `Editar ${TITLE[e.kind].toLowerCase()}`} onClose={onClose}
      foot={<>
        {err && <p className="err" role="alert">{err}</p>}
        {!isNew && <button className="ghost danger" onClick={() => { remove(entry); onClose() }}><Trash2 /> Excluir</button>}
        <button className="primary" disabled={busy} onClick={save}>{busy ? 'Salvando…' : isNew ? 'Confirmar e salvar' : 'Salvar'}</button>
      </>}>
      {(thumb || e.coach) && <div className="coach">{thumb && <img src={thumb} alt="Foto enviada" />}<div>{e.coach && <p>{e.coach}</p>}{question && <p className="ask"><b>Para acertar melhor:</b> {question} Ajuste os números abaixo se precisar.</p>}</div></div>}
      <div className="row g3">
        <Field label="Nome"><input id="ed-title" value={e.title} onChange={x => set({ title: x.target.value })} /></Field>
        <Field label="Conta para o dia"><input id="ed-date" type="date" value={e.date} onChange={x => set({ date: x.target.value })} /></Field>
        <Field label="Horário"><input id="ed-time" type="time" value={e.time} onChange={x => set({ time: x.target.value })} /></Field>
      </div>
      {e.kind === 'meal' && <Items m={e} set={set} />}
      {e.kind === 'workout' && <div className="row g4">
        <Field label="Tipo"><select id="ed-type" value={e.type} onChange={x => set({ type: x.target.value as Workout['type'] })}>{WTYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Num label="Duração" unit="min" value={e.minutes} onChange={v => set({ minutes: v })} />
        <Num label="Gasto estimado" unit="kcal" value={e.kcal} onChange={v => set({ kcal: v })} />
        <Num label="Distância" unit="km" value={e.km} onChange={v => set({ km: v })} />
      </div>}
      {e.kind === 'body' && <div className="row g4">
        <Num label="Peso" unit="kg" value={e.weight} onChange={v => set({ weight: v })} />
        <Num label="Massa muscular" unit="kg" value={e.muscle} onChange={v => set({ muscle: v })} />
        <Num label="Gordura" unit="kg" value={e.fat} onChange={v => set({ fat: v })} />
        <Num label="Massa óssea" unit="kg" value={e.bone} onChange={v => set({ bone: v })} />
      </div>}
      {e.kind === 'sleep' && <><div className="row g3">
        <Hours label="Dormindo" value={e.minutes} onChange={v => set({ minutes: v })} />
        <Hours label="Acordado" value={e.awake} onChange={v => set({ awake: v })} />
        <Num label="Pontuação" unit="0 a 100" value={e.score} onChange={v => set({ score: v == null ? null : Math.min(100, v) })} />
      </div><div className="row g3">
        <Hours label="Profundo" value={e.deep} onChange={v => set({ deep: v })} />
        <Hours label="REM" value={e.rem} onChange={v => set({ rem: v })} />
        <Hours label="Leve" value={e.light} onChange={v => set({ light: v })} />
      </div><p className="hint">O dia é o da manhã em que você acordou, e o horário é o de acordar.</p></>}
      <Field label="Observação"><input id="ed-note" value={e.note ?? ''} onChange={x => set({ note: x.target.value })} /></Field>
    </Sheet>
  )
}

function Items({ m, set }: { m: Meal; set(p: Partial<Meal>): void }) {
  const { state, store, attempt } = useApp()
  // Chaves estáveis: remover uma linha não pode trocar o que está digitado nas outras.
  const [keys, setKeys] = useState(() => m.items.map(() => uid()))
  const upd = (i: number, it: MealItem) => set({ items: m.items.map((x, j) => (j === i ? it : x)) })
  const push = (it: MealItem) => { set({ items: [...m.items, it] }); setKeys(k => [...k, uid()]) }
  const drop = (i: number) => { set({ items: m.items.filter((_, j) => j !== i) }); setKeys(k => k.filter((_, j) => j !== i)) }
  const t = mealTotal(m)
  return <>
    <div className="items">
      <div className="it head" aria-hidden><span>Item</span><span>g</span><span>kcal</span><span>P</span><span>C</span><span>G</span><span /></div>
      {m.items.map((it, i) => <div className="it" key={keys[i]}>
        <input id={`it-${i}`} aria-label="Nome do item" value={it.name} onChange={e => upd(i, { ...it, name: e.target.value })} />
        {([['grams', 'g', 'Gramas'], ['kcal', 'kcal', 'Calorias'], ['p', 'P', 'Proteína'], ['c', 'C', 'Carboidratos'], ['f', 'G', 'Gordura']] as const).map(([k, short, l]) =>
          <label className="mini" key={k}><small aria-hidden>{short}</small><Num bare label={`${l} de ${it.name}`} value={it[k]} onChange={v => upd(i, k === 'grams' ? (v ? withGrams(it, v) : it) : { ...it, [k]: v ?? 0 })} /></label>)}
        <span className="acts">
          <button className="icon" title="Guardar na memória" aria-label={`Guardar ${it.name} na memória`} onClick={() => attempt(() => store.saveFood({ ...it, id: uid(), portion: it.grams ? `${dec(it.grams)} g` : '1 porção' }), 'Guardado na memória de alimentos')}><BookmarkPlus /></button>
          <button className="icon" aria-label={`Remover ${it.name}`} onClick={() => drop(i)}><X2 /></button>
        </span>
        {macrosMismatch(it) && <p className="warn">Os macros deste item não fecham com as calorias. Se não houver álcool, confira.</p>}
      </div>)}
      <div className="total"><b>Total</b><span>{int(t.kcal)} kcal</span><span>P {dec(t.p)} g</span><span>C {dec(t.c)} g</span><span>G {dec(t.f)} g</span></div>
    </div>
    <div className="addrow">
      <select id="ed-food" aria-label="Adicionar da memória" value="" onChange={e => { const f = state.foods.find(x => x.id === e.target.value); if (f) push({ name: f.name, grams: f.grams, kcal: f.kcal, p: f.p, c: f.c, f: f.f }) }}>
        <option value="">Adicionar da memória…</option>{state.foods.map(f => <option key={f.id} value={f.id}>{f.name} ({f.portion})</option>)}
      </select>
      <button className="ghost" onClick={() => push({ name: '', grams: null, kcal: 0, p: 0, c: 0, f: 0 })}><Plus /> Item em branco</button>
    </div>
    <label className="check"><input id="ed-atyp" type="checkbox" checked={!!m.atypical} onChange={e => set({ atypical: e.target.checked })} /> Refeição social ou fora do plano</label>
    <p className="hint">{m.confidence ? `${CONF[m.confidence]}. ` : ''}Valores de fotos e restaurantes são estimativas. Mudar os gramas recalcula os macros do item.</p>
  </>
}
const X2 = () => <Trash2 />
