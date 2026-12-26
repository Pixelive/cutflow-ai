import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Send, Square, X } from 'lucide-react'
import type { ChatMsg } from '../types'
import { useApp } from '../ctx'
import { draft } from '../draft'
import { hhmm } from '../lib/date'
import { uid } from '../lib/format'
import { forClaude, thumb } from '../lib/image'
import { AIError, toEntry } from '../services/ai'
import { analysisPrompt, askPrompt, context, type Hint } from '../services/prompt'
import { Md, Seg } from './ui'

const KINDS = [['auto', 'Automático'], ['meal', 'Refeição'], ['workout', 'Treino'], ['body', 'Balança'], ['sleep', 'Sono'], ['ask', 'Pergunta']] as const
const PH: Record<Hint | 'ask', string> = {
  auto: 'Ex.: almocei 180 g de frango, arroz e salada com um fio de azeite',
  meal: 'O que você comeu? Pode mandar só a foto.', workout: 'Ex.: 50 min de patins treinando freio, 9 km. Ou só o print.',
  sleep: 'Mande o print do Samsung Health ou digite: dormi 7h20, nota 78', body: 'Mande o print da balança ou digite: peso 90,2, músculo 64', ask: 'Ex.: o que janto para fechar a proteína sem estourar a gordura?',
}
type Pic = { id: string; file: Blob; url: string }

export default function Composer() {
  const { ai, state, plan, today, store, edit, blank, attempt, go } = useApp()
  const [kind, setKind] = useState<Hint | 'ask'>('auto'), [text, setText] = useState(draft.text), [pics, setPics] = useState<Pic[]>([])
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [live, setLive] = useState('')
  const ctl = useRef<AbortController | null>(null), file = useRef<HTMLInputElement>(null)
  useEffect(() => { draft.text = text }, [text])
  useEffect(() => () => ctl.current?.abort(), [])
  const chat = state.chats[today]?.messages ?? []
  const canPics = !!ai?.images && kind !== 'ask'

  async function pick(files: Iterable<File>) {
    setErr('')
    for (const f of [...files].slice(0, 3 - pics.length)) {
      try { const b = await forClaude(f); setPics(p => [...p, { id: uid(), file: b, url: URL.createObjectURL(b) }].slice(0, 3)) }
      catch { setErr('Não consegui abrir essa imagem. Tente um JPG, PNG ou um print.') }
    }
  }
  const clear = () => { pics.forEach(p => URL.revokeObjectURL(p.url)); setPics([]); setText(''); setErr('') }
  async function run() {
    const t = text.trim(); if (!ai || busy || (!t && !(canPics && pics.length))) return
    const c = (ctl.current = new AbortController()); setBusy(true); setErr(''); setLive('')
    try {
      const ctx = context(state, plan, today, today)
      if (kind === 'ask') {
        const msgs: ChatMsg[] = [...chat, { role: 'user', text: t, at: Date.now() }]
        const a = await ai.ask(askPrompt(ctx), msgs.slice(-11).filter((m, i) => i > 0 || m.role === 'user'), setLive, c.signal)
        if (await attempt(() => store.saveChat(today, { messages: [...msgs, { role: 'assistant' as const, text: a, at: Date.now() }].slice(-60) }))) setText('')
      } else {
        const imgs = canPics ? pics.map(p => p.file) : []
        const raw = await ai.analyze(analysisPrompt(ctx, t, kind, imgs.length, hhmm()), imgs, c.signal)
        const r = toEntry(raw, { id: uid(), date: today, time: hhmm() })
        edit(r.entry, { isNew: true, question: r.question, thumb: imgs.length ? await thumb(imgs[0]) : undefined, onSaved: clear })
      }
    } catch (e) { if (!(e instanceof AIError && e.cancelled)) setErr(e instanceof AIError ? e.message : 'Algo deu errado. Tente de novo.') }
    finally { setBusy(false); setLive('') }
  }
  return (
    <section className="card composer" aria-label="Novo registro">
      <h2>Registrar ou perguntar</h2>
      <Seg label="Tipo de registro" options={KINDS} value={kind} onChange={k => { setKind(k); setErr('') }} />
      {kind === 'ask' && (chat.length > 0 || busy) && <div className="chat" aria-live="polite">
        {chat.slice(-6).map(m => <div key={m.at + m.role} className={`msg ${m.role}`}><Md text={m.text} /></div>)}
        {busy && <><div className="msg user">{text}</div><div className="msg assistant">{live ? <Md text={live} /> : 'Pensando…'}</div></>}
      </div>}
      <textarea id="composer" rows={3} aria-label="Mensagem" placeholder={PH[kind]} value={text} disabled={busy} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run() }}
        onPaste={e => { const f = [...e.clipboardData.files].filter(x => x.type.startsWith('image/')); if (f.length && canPics) { e.preventDefault(); pick(f) } }} />
      {canPics && pics.length > 0 && <div className="pics">{pics.map(p => <span key={p.id}><img src={p.url} alt="Imagem anexada" /><button className="icon" aria-label="Remover imagem" disabled={busy} onClick={() => { URL.revokeObjectURL(p.url); setPics(x => x.filter(y => y.id !== p.id)) }}><X /></button></span>)}</div>}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions">
        {canPics && <button className="ghost" disabled={busy || pics.length >= 3} onClick={() => file.current?.click()}><ImagePlus /> Foto ou print</button>}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={e => { if (e.target.files) pick(e.target.files); e.target.value = '' }} />
        {kind !== 'ask' && <button className="ghost" disabled={busy} onClick={() => blank(kind === 'auto' ? 'meal' : kind)}>Preencher à mão</button>}
        {busy ? <button className="primary" onClick={() => ctl.current?.abort()}><Square /> Parar</button>
          : <button className="primary" disabled={!ai || (!text.trim() && !(canPics && pics.length))} onClick={run}><Send /> {kind === 'ask' ? 'Perguntar' : 'Analisar com Claude'}</button>}
      </div>
      {busy && kind !== 'ask' && <p className="hint" role="status">O Claude está analisando. Costuma levar de alguns segundos a um minuto.</p>}
      {!ai && <p className="hint">{__ARTIFACT__ ? 'Conectando ao Claude… Se demorar, abra este app pelo claude.ai com a sua conta. Você já pode preencher à mão.' : <>O Claude ainda não está ligado neste aparelho. <button className="link" onClick={() => go('plano')}>Conectar a chave</button> ou preencha à mão.</>}</p>}
    </section>
  )
}
