import { afterAll, beforeAll, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toEntry } from './withings.mjs'

const dir = mkdtempSync(join(tmpdir(), 'cutflow-')), reqs = []; let srv, api
const m = (type, value, unit = -2) => ({ type, value, unit })
const groups = [{ grpid: 1, date: 1772319600, measures: [m(1, 7235), m(8, 1810), m(76, 5120), m(88, 290)] }, { grpid: 2, date: 1772406000, measures: [m(4, 178)] }]
beforeAll(async () => {
  srv = createServer((q, r) => { let b = ''; q.on('data', d => (b += d)); q.on('end', () => {
    const p = Object.fromEntries(new URLSearchParams(b)); reqs.push({ url: q.url, auth: q.headers.authorization, ...p })
    const send = x => r.end(JSON.stringify(x))
    if (q.url === '/v2/oauth2') return send({ status: 0, body: { access_token: 'novo', refresh_token: 'r2', expires_in: 10800 } })
    if (q.headers.authorization !== 'Bearer novo') return send({ status: 343 })
    send({ status: 0, body: p.offset ? { timezone: 'Australia/Perth', measuregrps: [{ grpid: 3, date: 1772492400, measures: [m(1, 7200), m(6, 250, -1)] }] } : { timezone: 'Australia/Perth', measuregrps: groups, more: 1, offset: 9 } })
  }) })
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); api = `http://127.0.0.1:${srv.address().port}`
  writeFileSync(join(dir, 'withings.json'), JSON.stringify({ id: 'x', secret: 'segredo', access: 'velho', refresh: 'r1', expires: Date.now() + 1e7 }))
})
afterAll(() => { srv.close(); rmSync(dir, { recursive: true }) })
const run = (...a) => new Promise(ok => execFile(process.execPath, ['tools/withings.mjs', ...a], { env: { ...process.env, CUTFLOW_DIR: dir, WITHINGS_API: api } }, (e, out, err) => ok({ out, err, code: e?.code ?? 0 })))

it('converte medidas e usa o fuso da conta', () => {
  expect(toEntry(groups[0], 'Australia/Perth')).toMatchObject({ id: 'withings-1', date: '2026-03-01', time: '07:00', weight: 72.35, fat: 18.1, muscle: 51.2, bone: 2.9 })
  expect(toEntry(groups[1], 'Australia/Perth')).toBeNull()
})
it('renova o token vencido, lê todas as páginas e não repete o já importado', async () => {
  const a = await run('pull'), j = JSON.parse(a.out)
  expect(j.ops.map(o => o.path)).toEqual(['entries/withings-1', 'entries/withings-3']); expect(j.ops[1].data).toMatchObject({ fat: 18, muscle: null })
  expect(JSON.parse(readFileSync(join(dir, 'withings.json'), 'utf8')).refresh).toBe('r2'); expect(a.out + a.err).not.toMatch(/segredo|novo"|r2/)
  await run('done', 'withings-1'); expect(JSON.parse((await run('pull')).out).ops.map(o => o.path)).toEqual(['entries/withings-3'])
})
it('recusa entrada errada', async () => { expect((await run('done', '../x')).code).toBe(1); expect((await run('pull', 'ontem')).code).toBe(1) })
