import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Apple, BookOpen, ChartNoAxesColumn, CircleGauge, PersonStanding, Settings } from 'lucide-react'
import type { AppState, Entry, Kind } from './types'
import { AppCtx, type Ctx, type Tab } from './ctx'
import { draft } from './draft'
import { hhmm, logicalToday } from './lib/date'
import { starterFoods } from './lib/foods'
import { uid } from './lib/format'
import { defaultPlan, plan as cleanPlan } from './lib/normalize'
import { accountAI, demoAI, keyAI, loadKey, saveKey, type AI, type KeyConfig } from './services/ai'
import { ClaudeStore, DemoStore, LocalStore, type Store } from './services/store'
import Editor from './components/Editor'
import BodyScreen from './screens/BodyScreen'
import Diary from './screens/Diary'
import Foods from './screens/Foods'
import PlanScreen, { ImportButton, PlanForm } from './screens/PlanScreen'
import Reports from './screens/Reports'
import Today from './screens/Today'

const TABS = [['hoje', 'Hoje', CircleGauge], ['diario', 'Diário', BookOpen], ['alimentos', 'Comidas', Apple], ['corpo', 'Corpo', PersonStanding], ['relatorios', 'Relatórios', ChartNoAxesColumn]] as const
const NONE: AppState = { ready: false, plan: null, entries: [], foods: [], reports: [], chats: {} }
const nosub = () => () => {}, none = () => NONE

export default function App() {
  const [real, setReal] = useState<Store | null>(null), [demo, setDemo] = useState<DemoStore | null>(null), [fail, setFail] = useState(''), [slow, setSlow] = useState(false)
  const [realAI, setAI] = useState<AI | null>(null), [keyCfg, setCfg] = useState<KeyConfig>(loadKey)
  const store = demo ?? real, state = useSyncExternalStore(store?.subscribe ?? nosub, store?.get ?? none)
  const [tab, setTab] = useState<Tab>((draft.tab as Tab) || 'hoje'), [clock, setClock] = useState(Date.now()), [picked, setPicked] = useState<string | null>(null)
  const [ed, setEd] = useState<{ entry: Entry; thumb?: string; question?: string; isNew?: boolean; onSaved?: () => void } | null>(null)
  const [msg, setMsg] = useState<{ text: string; undo?: () => void } | null>(null), timer = useRef(0), pop = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let on = true
    if (__ARTIFACT__) {
      window.claude?.use('db').then(db => { if (!on) return; if (db) setReal(new ClaudeStore(db, () => setFail('Perdi a conexão com os seus dados. Recarregue a página.'))); else setFail('Abra este app pelo claude.ai, com a sua conta, para ver seus dados.') })
      if (!window.claude) setFail('Abra este app pelo claude.ai para ver seus dados.')
      accountAI().then(a => on && setAI(a)).catch(() => {})
    } else LocalStore.open().then(s => on && setReal(s), () => setFail('Este navegador não deixou guardar dados. Saia do modo privado e tente de novo.'))
    const t = setInterval(() => setClock(Date.now()), 30_000)
    return () => { on = false; clearInterval(t) }
  }, [])
  // Popover para o aviso aparecer por cima da janela de edição aberta.
  useEffect(() => { const el = pop.current; if (!el) return; if (el.matches(':popover-open')) el.hidePopover(); if (msg) el.showPopover() }, [msg])
  useEffect(() => { if (state.ready) return; const t = setTimeout(() => setSlow(true), 10_000); return () => clearTimeout(t) }, [state.ready])
  useEffect(() => { if (!__ARTIFACT__) { let on = true; keyAI(keyCfg).then(a => on && setAI(a)); return () => { on = false } } }, [keyCfg])

  const today = logicalToday(state.plan?.dayCutoffHour ?? 4, new Date(clock))
  const plan = useMemo(() => (state.plan ? cleanPlan(state.plan, today) : defaultPlan(today)), [state.plan, today])
  const toast = useCallback((text: string, undo?: () => void) => { clearTimeout(timer.current); setMsg({ text, undo }); timer.current = window.setTimeout(() => setMsg(null), undo ? 8000 : 3500) }, [])
  const attempt = useCallback(async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok); return true }
    catch (e: any) { toast(e?.code === 'quota_exceeded' ? 'O espaço do app encheu. Exporte um backup e apague registros antigos.' : 'Não consegui salvar. Confira a internet e tente de novo.'); return false }
  }, [toast])
  const go = (t: Tab) => { draft.tab = t; setTab(t); setPicked(null); window.scrollTo(0, 0) }

  if (!store || !state.ready) return <main className="boot"><div><h1>CutFlow</h1><p role="status">{fail || (slow ? 'Seus dados estão demorando para chegar. Continuo tentando.' : 'Abrindo seus dados…')}</p></div></main>
  const ai = demo ? DEMO_AI : realAI
  const ctx: Ctx = {
    store, state, plan, today, ai, keyCfg, toast, attempt, go, day: picked ?? today, openDay: setPicked,
    setKey: c => { try { saveKey(c) } catch { toast('Este navegador não guardou a chave.') } setCfg(c) },
    edit: (entry, o) => setEd({ entry, ...o }),
    blank: (kind: Kind, date = today) => {
      const b = { id: uid(), date, time: hhmm(), title: '', createdAt: Date.now() }
      setEd({ isNew: true, entry: kind === 'meal' ? { ...b, kind, items: [] } : kind === 'workout' ? { ...b, kind, type: 'forca', minutes: null, kcal: null, km: null } : kind === 'sleep' ? { ...b, kind, minutes: null, deep: null, rem: null, light: null, awake: null, score: null } : { ...b, kind, weight: null, muscle: null, fat: null, bone: null } })
    },
    remove: e => { attempt(() => store.deleteEntry(e.id)).then(ok => ok && toast('Registro excluído', () => attempt(() => store.saveEntry(e)))) },
    startDemo: () => { setDemo(new DemoStore(today)); go('hoje') }, exitDemo: () => { setDemo(null); go('hoje') },
  }
  const Screen = { hoje: Today, diario: Diary, alimentos: Foods, corpo: BodyScreen, relatorios: Reports, plano: PlanScreen }[tab]
  return <AppCtx.Provider value={ctx}>
    {!state.plan ? setup() : <>
      <header className="bar-top"><div className="wrap"><b className="logo">CutFlow</b>
        <nav aria-label="Principal">{TABS.map(([k, l, I]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><I /><span>{l}</span></button>)}</nav>
        <button className="icon gear" aria-label="Plano e configurações" aria-current={tab === 'plano' ? 'page' : undefined} onClick={() => go('plano')}><Settings /></button></div></header>
      {demo && <div className="demo">Dados de exemplo, nada é salvo. <button className="link" onClick={ctx.exitDemo}>Sair do exemplo</button></div>}
      {fail && <div className="demo" role="alert">{fail}</div>}
      <main key={store.mode + tab}><Screen /></main>
    </>}
    {ed && <Editor key={ed.entry.id} {...ed} onClose={() => setEd(null)} />}
    <div className="toast" popover="manual" ref={pop} role="status">{msg && <>{msg.text}{msg.undo && <button className="link" onClick={() => { msg.undo!(); setMsg(null) }}>Desfazer</button>}</>}</div>
  </AppCtx.Provider>

  function setup() {
    return <main className="wrap page"><h1>Vamos montar seu plano</h1><p className="intro">Você pode mudar tudo depois. Se já tem um arquivo do CutFlow, importe e pule esta parte.</p>
      <div className="actions"><ImportButton /><button className="ghost" onClick={ctx.startDemo}>Ver com dados de exemplo</button></div>
      <PlanForm initial={defaultPlan(today)} cta="Começar" onSave={p => attempt(async () => { for (const f of starterFoods()) await store!.saveFood(f); await store!.savePlan(p) }, 'Plano criado')} /></main>
  }
}
const DEMO_AI = demoAI()
