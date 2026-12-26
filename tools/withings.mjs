#!/usr/bin/env node
// Traz as pesagens da Withings para o formato do CutFlow. Sem dependências.
//   node tools/withings.mjs login             conecta a conta (uma vez)
//   node tools/withings.mjs pull [AAAA-MM-DD] mostra, em JSON, só o que ainda não foi importado
//   node tools/withings.mjs done id1 id2 ...  marca como importado (não volta, mesmo se apagado no app)
//   node tools/withings.mjs status
// Senha e tokens ficam só em ~/.cutflow/withings.json, fora do projeto, e nunca são impressos.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const DIR = process.env.CUTFLOW_DIR || join(homedir(), '.cutflow'), FILE = join(DIR, 'withings.json')
const API = process.env.WITHINGS_API || 'https://wbsapi.withings.net'
const CALLBACK = 'https://pixelive.github.io/cutflow-ai/withings.html', PORT = 8765
const load = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')) } catch (e) { if (e.code === 'ENOENT') return {}; throw new Error(`Não consegui ler ${FILE}.`) } }
// Grava em arquivo novo e troca: uma queda no meio não perde o token.
const store = c => { mkdirSync(DIR, { recursive: true, mode: 0o700 }); writeFileSync(FILE + '.tmp', JSON.stringify(c, null, 1), { mode: 0o600 }); renameSync(FILE + '.tmp', FILE) }

async function call(path, body, token) {
  const r = await fetch(API + path, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: new URLSearchParams(body), signal: AbortSignal.timeout(20000) })
  const j = await r.json().catch(() => ({ status: r.status }))
  if (j.status !== 0) throw Object.assign(new Error(`A Withings respondeu com o erro ${j.status}.`), { status: j.status })
  return j.body
}
const keep = (c, t) => { Object.assign(c, { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000 }); store(c) }
const token = (c, extra) => call('/v2/oauth2', { action: 'requesttoken', client_id: c.id, client_secret: c.secret, ...extra })

function ask(label, hidden) {
  return new Promise((ok, no) => {
    const i = process.stdin; let v = ''
    if (!i.isTTY) return no(new Error('Rode o login em um terminal.'))
    process.stdout.write(label); i.setRawMode(true); i.resume(); i.setEncoding('utf8')
    const end = () => { i.setRawMode(false); i.pause(); i.off('data', on); process.stdout.write('\n') }
    const on = d => { for (const ch of d.replace(/\x1b\[20[01]~/g, '')) {
      if (ch === '\u0003') { end(); return no(new Error('Cancelado.')) }
      if (ch === '\r' || ch === '\n') { end(); return ok(v.trim()) }
      if (ch === '\b' || ch === '\u007f') { if (v) { v = v.slice(0, -1); process.stdout.write('\b \b') } } else if (ch >= ' ') { v += ch; process.stdout.write(hidden ? '*' : ch) }
    } }
    i.on('data', on)
  })
}
async function login() {
  const c = load()
  console.log('Cole os dados do seu aplicativo em developer.withings.com. Eles ficam só neste computador.')
  c.id = await ask('Client ID: '); c.secret = await ask('Client secret (aparece como *): ', true)
  if (!c.id || !c.secret) throw new Error('Faltou o Client ID ou o secret.')
  const state = randomBytes(24).toString('hex')
  const url = 'https://account.withings.com/oauth2_user/authorize2?' + new URLSearchParams({ response_type: 'code', client_id: c.id, scope: 'user.metrics', redirect_uri: CALLBACK, state })
  await new Promise((ok, no) => {
    const s = createServer(async (q, r) => {
      const u = new URL(q.url, 'http://127.0.0.1'), say = (n, t) => { r.writeHead(n, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }); r.end(`<meta charset="utf-8"><body style="font:20px system-ui;padding:3em">${t}`) }
      if (u.pathname !== '/' || u.searchParams.get('state') !== state) return say(400, 'Pedido desconhecido.')
      let err
      try {
        if (!u.searchParams.get('code')) throw new Error('A autorização foi recusada.')
        keep(c, await token(c, { grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: CALLBACK }))
        say(200, 'Withings conectada. Pode fechar esta aba.')
      } catch (e) { err = e; say(500, 'Não deu certo. Veja a mensagem no terminal.') }
      clearTimeout(t); s.close(); err ? no(err) : ok()
    })
    const t = setTimeout(() => { s.close(); no(new Error('O tempo acabou (5 min). Rode o login de novo.')) }, 3e5)
    s.on('error', no); s.listen(PORT, '127.0.0.1', () => {
      console.log('\nAutorize no navegador. Se ele não abrir, copie este endereço:\n' + url + '\n')
      if (process.platform === 'win32') execFile('rundll32', ['url.dll,FileProtocolHandler', url], () => {}); else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => {})
    })
  })
  console.log('Withings conectada.')
}

const r2 = n => Math.round(n * 100) / 100
/** Grupo de medidas da Withings -> registro do CutFlow (ou null se não for pesagem). */
export function toEntry(g, tz) {
  const v = t => { const m = g.measures.find(x => x.type === t); return m ? r2(m.value * 10 ** m.unit) : null }
  const weight = v(1); if (!weight) return null
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(g.date * 1000).map(x => [x.type, x.value]))
  const ratio = v(6)
  return { id: `withings-${g.grpid}`, kind: 'body', date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, title: 'Balança Withings', weight, fat: v(8) ?? (ratio ? r2(weight * ratio / 100) : null), muscle: v(76), bone: v(88), createdAt: g.date * 1000 }
}
async function pull(since) {
  const c = load(); if (!c.refresh) throw new Error('Ainda não conectado. Rode: node tools/withings.mjs login')
  if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error('Use a data no formato AAAA-MM-DD.')
  const renew = async () => { try { keep(c, await token(c, { grant_type: 'refresh_token', refresh_token: c.refresh })) } catch (e) { throw e.status ? new Error(`${e.message} Talvez seja preciso rodar o login de novo.`) : e } }
  if (Date.now() > c.expires - 60000) await renew()
  // Sem data: relê os últimos 14 dias, para pegar pesagens que sincronizaram atrasadas.
  const startdate = since ? Math.floor(new Date(since + 'T00:00:00').getTime() / 1000) : Math.floor(Date.now() / 1000) - 14 * 86400
  const seen = new Set(c.done ?? []), out = []; let offset = 0
  for (let page = 0, retried = false; page < 50; page++) {
    let b
    try { b = await call('/measure', { action: 'getmeas', category: 1, meastypes: '1,6,8,76,88', startdate, enddate: Math.floor(Date.now() / 1000), ...(offset ? { offset } : {}) }, c.access) }
    catch (e) { if ((e.status === 401 || e.status === 343) && !retried) { retried = true; await renew(); page--; continue } if (e.status === 100) break; throw e }
    for (const g of b.measuregrps ?? []) { const e = toEntry(g, b.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone); if (e && !seen.has(e.id)) out.push(e) }
    if (!b.more) break
    offset = b.offset
  }
  out.sort((a, b) => a.createdAt - b.createdAt)
  console.log(JSON.stringify({ novos: out.length, ops: out.slice(0, 50).map(data => ({ op: 'set', path: `entries/${data.id}`, data })) }))
}
function done(ids) {
  if (!ids.length || ids.some(i => !/^withings-\d+$/.test(i))) throw new Error('Informe os ids no formato withings-123.')
  const c = load(); c.done = [...new Set([...(c.done ?? []), ...ids])]; store(c); console.log(`${ids.length} marcados.`)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...a] = process.argv.slice(2)
  try {
    if (cmd === 'login') await login(); else if (cmd === 'pull') await pull(a[0]); else if (cmd === 'done') done(a)
    else if (cmd === 'status') { const c = load(); console.log(c.refresh ? `Conectado. ${c.done?.length ?? 0} pesagens importadas.` : 'Não conectado.') } else throw new Error('Comandos: login, pull, done, status')
  } catch (e) { console.error(e.name === 'TimeoutError' || e.message === 'fetch failed' ? 'Sem resposta da Withings. Confira a internet.' : e.message); process.exitCode = 1 }
}
