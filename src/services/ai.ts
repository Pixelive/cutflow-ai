import type { ChatMsg, Entry } from '../types'
import { entry, option } from '../lib/normalize'
import { base64 } from '../lib/image'
import { FORMAT, SCHEMA } from './prompt'

export interface Analysis { entry: Entry; question: string }
export interface AI {
  mode: 'conta' | 'chave' | 'demo'
  images: boolean
  analyze(prompt: string, images: Blob[], signal: AbortSignal): Promise<unknown>
  ask(system: string, msgs: Pick<ChatMsg, 'role' | 'text'>[], onText: (t: string) => void, signal: AbortSignal): Promise<string>
}
export class AIError extends Error { constructor(msg: string, public cancelled = false) { super(msg) } }

const COPY: Record<string, string> = {
  not_granted: 'Você não autorizou o app a usar o Claude. Recarregue a página e toque em permitir.',
  rate_limited: 'Você chegou ao limite de uso do Claude por agora. Tente mais tarde ou preencha à mão.',
  session_expired: 'Sua sessão do Claude expirou. Entre de novo e tente outra vez.',
  sampling_disabled: 'O Claude não está disponível para esta conta.',
  images_unavailable: 'Fotos não funcionam nesta tela. Descreva em texto, ou abra o app pelo claude.ai.',
  image_rejected: 'Não consegui ler essa imagem. Tente outra foto ou um print.',
  refused: 'O Claude não quis analisar este conteúdo. Tente descrever de outro jeito.',
  invalid_json: 'A resposta veio incompleta. Tente analisar de novo.',
  prompt_too_large: 'Texto grande demais. Envie em partes.',
}
const GENERIC = 'Não consegui falar com o Claude. Confira a internet e tente de novo.'

/** Usa a conta Claude de quem abriu o Artifact. Não existe chave. */
export async function accountAI(): Promise<AI | null> {
  const sample = await window.claude?.use('sample')
  if (!sample) return null
  const lim = await sample.limits().catch(() => null)
  const wrap = async <T,>(p: Promise<T>): Promise<T> => {
    try { return await p } catch (e: any) { throw new AIError(COPY[e?.code] ?? GENERIC, e?.code === 'cancelled') }
  }
  return {
    mode: 'conta', images: !!lim?.images,
    analyze: (prompt, images, signal) => wrap(sample.json(`${prompt}\n\n${FORMAT}`, { signal, cache: false, ...(images.length ? { images } : {}) })),
    ask: async (system, msgs, onText, signal) => (await wrap<any>(sample([{ role: 'user', content: system }, ...msgs.map(x => ({ role: x.role, content: x.text }))], { signal, cache: false, onText: (u: any) => onText(u.text) }))).text,
  }
}

export interface KeyConfig { key: string; model: string; baseURL: string }
export const MODELS = [
  ['claude-opus-5-6', 'Opus 5.6: mais capaz'],
  ['claude-sonnet-5-6', 'Sonnet 5.6: metade do preço'],
  ['claude-haiku-5-5', 'Haiku 5.5: o mais barato'],
] as const
const CFG = 'cutflow:claude'
export const loadKey = (): KeyConfig => {
  const d = { key: '', model: MODELS[0][0] as string, baseURL: '' }
  try { return { ...d, ...JSON.parse(localStorage.getItem(CFG) ?? '{}') } } catch { return d }
}
export const saveKey = (c: KeyConfig) => localStorage.setItem(CFG, JSON.stringify(c))

/** Chave de API do próprio usuário, direto do navegador ou por um proxy dele. */
export async function keyAI(cfg: KeyConfig): Promise<AI | null> {
  if (__ARTIFACT__ || (!cfg.key && !cfg.baseURL)) return null
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  // dangerouslyAllowBrowser: a chave é do próprio dono do aparelho e fica só nele.
  const client = new Anthropic({ apiKey: cfg.key || 'via-proxy', dangerouslyAllowBrowser: true, ...(cfg.baseURL ? { baseURL: cfg.baseURL } : {}) })
  const fb = cfg.model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01' as const], fallbacks: 'default' as const }
  const fail = (e: unknown): never => {
    if (e instanceof AIError) throw e
    if (e instanceof Anthropic.APIUserAbortError) throw new AIError('Cancelado', true)
    if (e instanceof Anthropic.AuthenticationError) throw new AIError('A chave da API não foi aceita. Confira em Plano > Claude.')
    if (e instanceof Anthropic.PermissionDeniedError) throw new AIError('Esta chave não tem permissão para usar este modelo.')
    if (e instanceof Anthropic.RateLimitError) throw new AIError('Limite de uso da API atingido. Espere um pouco e tente de novo.')
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) throw new AIError('Sua conta da API está sem créditos.')
    if (e instanceof Anthropic.APIConnectionError) throw new AIError(GENERIC)
    if (e instanceof Anthropic.APIError) throw new AIError(`A API do Claude devolveu um erro (${e.status ?? 'sem código'}). Tente de novo.`)
    throw new AIError(GENERIC)
  }
  const check = (r: { stop_reason: string | null }) => {
    if (r.stop_reason === 'refusal') throw new AIError(COPY.refused)
    if (r.stop_reason === 'schema_enforcement_failed' || r.stop_reason === 'max_tokens') throw new AIError(COPY.invalid_json)
  }
  return {
    mode: 'chave', images: true,
    async analyze(prompt, images, signal) {
      try {
        const pics = await Promise.all(images.map(async b => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: await base64(b) } })))
        const r = await client.beta.messages.stream({
          model: cfg.model, max_tokens: 16000, ...fb, output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
          messages: [{ role: 'user', content: [...pics, { type: 'text', text: prompt }] }],
        }, { signal }).finalMessage()
        check(r)
        const text = r.content.map(b => (b.type === 'text' ? b.text : '')).join('')
        try { return JSON.parse(text) } catch { throw new AIError(COPY.invalid_json) }
      } catch (e) { return fail(e) }
    },
    async ask(system, msgs, onText, signal) {
      try {
        const st = client.beta.messages.stream({ model: cfg.model, max_tokens: 16000, ...fb, output_config: { effort: 'medium' }, system, messages: msgs.map(x => ({ role: x.role, content: x.text })) }, { signal })
        st.on('text', (_d, all) => onText(all))
        const r = await st.finalMessage(); check(r)
        const text = r.content.map(b => (b.type === 'text' ? b.text : '')).join('')
        if (!text) throw new AIError(GENERIC)
        return text
      } catch (e) { return fail(e) }
    },
  }
}

const nap = (ms: number, s: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); s.addEventListener('abort', () => { clearTimeout(t); no(new AIError('', true)) }) })
/** Respostas prontas para o modo de exemplo; não chama o Claude. */
export const demoAI = (): AI => ({
  mode: 'demo', images: true,
  async analyze(prompt, _i, signal) {
    await nap(700, signal)
    const base = { time: null, items: [], atypical: false, workout: null, body: null, sleep: null, confidence: 'media', question: '', next: [] }
    if (/É um treino/.test(prompt)) return { ...base, kind: 'workout', title: 'Patins (exemplo)', workout: { type: 'patins', minutes: 50, kcal: 400, km: 9 }, message: 'Resposta de exemplo, sem usar o Claude.' }
    if (/É uma noite/.test(prompt)) return { ...base, kind: 'sleep', title: 'Sono (exemplo)', time: '06:40', sleep: { minutes: 432, deep: 70, rem: 95, light: 267, awake: 28, score: 79 }, message: 'Resposta de exemplo, sem usar o Claude.' }
    if (/É uma medição/.test(prompt)) return { ...base, kind: 'body', title: 'Balança (exemplo)', body: { weight: 81.8, muscle: 59.6, fat: 18.9, bone: 3.2 }, message: 'Resposta de exemplo, sem usar o Claude.' }
    return { ...base, kind: 'meal', title: 'Wrap de frango (exemplo)', items: [{ name: 'Wrap proteico', grams: 45, kcal: 130, p: 12, c: 10, f: 4 }, { name: 'Frango desfiado', grams: 120, kcal: 198, p: 37, c: 0, f: 4.3 }, { name: 'Queijo light', grams: 21, kcal: 55, p: 6, c: 0.3, f: 3.2 }], message: 'Resposta de exemplo, sem usar o Claude: supus 120 g de frango sem óleo.', next: [{ name: 'Iogurte proteico com morangos', how: '170 g de iogurte e 150 g de morangos', kcal: 153, p: 18, c: 16, f: 0.8 }] }
  },
  async ask(_s, _m, onText, signal) { await nap(500, signal); const t = 'Esta é uma resposta de exemplo. Com o Claude ligado, ele responde aqui olhando seus registros do dia, da semana e a sua tendência de peso.'; onText(t); return t },
})

/** Resposta do Claude -> registro válido e editável. */
export function toEntry(raw: any, base: { id: string; date: string; time: string }): Analysis {
  const e = entry({ ...base, kind: raw?.kind, title: raw?.title, coach: raw?.message, createdAt: Date.now(), items: raw?.items, atypical: raw?.atypical, confidence: raw?.confidence, ...(raw?.kind === 'workout' ? raw.workout : raw?.kind === 'body' ? raw.body : raw?.kind === 'sleep' ? raw.sleep : {}), ...(raw?.time && /^\d\d:\d\d$/.test(raw.time) ? { time: raw.time } : {}) })
  if (!e) throw new AIError(COPY.invalid_json)
  if (e.kind === 'meal' && Array.isArray(raw.next)) e.next = raw.next.slice(0, 3).map(option)
  return { entry: e, question: typeof raw.question === 'string' ? raw.question.slice(0, 400) : '' }
}
