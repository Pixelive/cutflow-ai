// Camada de dados. A tela só conhece a interface Store; para usar outro banco
// (Supabase, SQLite), basta escrever outra classe com estes métodos.
import type { AppState, Chat, Entry, Food, Plan, Report } from '../types'
import type { Backup } from '../lib/normalize'
import { demoState } from '../lib/demo'

export interface Store {
  mode: 'claude' | 'local' | 'demo'
  get(): AppState
  subscribe(fn: () => void): () => void
  savePlan(p: Plan): Promise<void>
  saveEntry(e: Entry, thumb?: string): Promise<void>
  deleteEntry(id: string): Promise<void>
  saveFood(f: Food): Promise<void>
  deleteFood(id: string): Promise<void>
  saveReport(r: Report): Promise<void>
  deleteReport(id: string): Promise<void>
  saveChat(date: string, c: Chat): Promise<void>
  thumb(id: string): Promise<string | null>
  restore(b: Backup): Promise<void>
}
type Col = 'config' | 'entries' | 'foods' | 'reports' | 'chats'
const COLS: Col[] = ['config', 'entries', 'foods', 'reports', 'chats']
const empty = (): AppState => ({ ready: false, plan: null, entries: [], foods: [], reports: [], chats: {} })
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

abstract class Base implements Store {
  abstract mode: Store['mode']
  protected docs: Record<Col, Map<string, any>> = { config: new Map(), entries: new Map(), foods: new Map(), reports: new Map(), chats: new Map() }
  protected ready = false
  private state = empty()
  private subs = new Set<() => void>()
  protected abstract put(path: Col | 'thumbs', id: string, data: any): Promise<void>
  protected abstract del(path: Col | 'thumbs', id: string): Promise<void>
  abstract thumb(id: string): Promise<string | null>

  get = () => this.state
  subscribe = (fn: () => void) => { this.subs.add(fn); return () => { this.subs.delete(fn) } }
  protected emit() {
    const d = this.docs
    this.state = {
      ready: this.ready, plan: d.config.get('plan') ?? null, entries: [...d.entries.values()],
      foods: [...d.foods.values()].sort((a: Food, b: Food) => a.name.localeCompare(b.name, 'pt-BR')),
      reports: [...d.reports.values()].sort((a: Report, b: Report) => b.createdAt - a.createdAt), chats: Object.fromEntries(d.chats),
    }
    this.subs.forEach(f => f())
  }
  savePlan(p: Plan) { return this.put('config', 'plan', p) }
  async saveEntry(e: Entry, thumb?: string) {
    if (thumb) await this.put('thumbs', e.id, { src: thumb })
    await this.put('entries', e.id, e)
  }
  // A miniatura fica guardada para o "Desfazer" funcionar.
  deleteEntry(id: string) { return this.del('entries', id) }
  saveFood(f: Food) { return this.put('foods', f.id, f) }
  deleteFood(id: string) { return this.del('foods', id) }
  saveReport(r: Report) { return this.put('reports', r.id, r) }
  deleteReport(id: string) { return this.del('reports', id) }
  saveChat(date: string, c: Chat) { return this.put('chats', date, c) }
  async restore(b: Backup) {
    if (b.plan) await this.savePlan(b.plan)
    // O backup não leva fotos: mantém a marca só onde a miniatura já existe aqui.
    const jobs = [
      ...b.entries.map(e => () => this.put('entries', e.id, { ...e, hasThumb: !!this.docs.entries.get(e.id)?.hasThumb })),
      ...b.foods.map(f => () => this.saveFood(f)), ...b.reports.map(r => () => this.saveReport(r)),
    ]
    for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(j => j()))
  }
}

/** Banco do Artifact: sincroniza entre aparelhos e pode ser lido nas conversas com o Claude. */
export class ClaudeStore extends Base {
  mode = 'claude' as const
  private thumbs = new Map<string, Promise<string | null>>()
  constructor(private db: any, onError: (code: string) => void) {
    super()
    const seen = new Set<Col>()
    for (const col of COLS) db.collection(col).onSnapshot((snap: any) => {
      this.docs[col] = new Map(snap.docs.map((d: any) => [d.id, d.data()]))
      if (!snap.metadata.fromCache) seen.add(col)
      this.ready ||= seen.size === COLS.length
      this.emit()
    }, (e: any) => onError(e?.code ?? 'unavailable'))
  }
  protected put(c: string, id: string, data: any) { if (c === 'thumbs') this.thumbs.delete(id); return this.db.doc(`${c}/${id}`).set(plain(data)) }
  protected del(c: string, id: string) { return this.db.doc(`${c}/${id}`).delete() }
  thumb(id: string) {
    let p = this.thumbs.get(id)
    if (!p) { p = this.db.doc(`thumbs/${id}`).get().then((s: any) => (s.exists ? s.data().src : null)).catch(() => { this.thumbs.delete(id); return null }) as Promise<string | null>; this.thumbs.set(id, p) }
    return p
  }
}

/** IndexedDB: os dados ficam só neste aparelho. */
export class LocalStore extends Base {
  mode = 'local' as const
  private constructor(private idb: IDBDatabase) { super() }
  static async open(): Promise<LocalStore> {
    const idb = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('cutflow', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('docs')
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
    })
    const s = new LocalStore(idb), os = idb.transaction('docs').objectStore('docs')
    const wait = <T,>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) })
    for (const c of COLS) {
      const range = IDBKeyRange.bound(c + '/', c + '/\uffff')
      const [ks, vs] = await Promise.all([wait(os.getAllKeys(range)), wait(os.getAll(range))])
      ks.forEach((k, i) => s.docs[c].set(String(k).slice(c.length + 1), vs[i]))
    }
    navigator.storage?.persist?.().catch(() => {})
    s.ready = true; s.emit(); return s
  }
  private run(fn: (o: IDBObjectStore) => void) {
    return new Promise<void>((ok, no) => { const t = this.idb.transaction('docs', 'readwrite'); fn(t.objectStore('docs')); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error) })
  }
  protected async put(c: Col | 'thumbs', id: string, data: any) { await this.run(o => o.put(plain(data), `${c}/${id}`)); if (c !== 'thumbs') { this.docs[c].set(id, data); this.emit() } }
  protected async del(c: Col | 'thumbs', id: string) { await this.run(o => o.delete(`${c}/${id}`)); if (c !== 'thumbs') { this.docs[c].delete(id); this.emit() } }
  thumb(id: string) { return new Promise<string | null>(ok => { const r = this.idb.transaction('docs').objectStore('docs').get('thumbs/' + id); r.onsuccess = () => ok(r.result?.src ?? null); r.onerror = () => ok(null) }) }
}

/** Dados inventados em memória; some ao sair. */
export class DemoStore extends Base {
  mode = 'demo' as const
  private t = new Map<string, string>()
  constructor(today: string) {
    super(); const s = demoState(today)
    this.docs.config.set('plan', s.plan); s.entries.forEach(e => this.docs.entries.set(e.id, e)); s.foods.forEach(f => this.docs.foods.set(f.id, f))
    this.ready = true; this.emit()
  }
  protected async put(c: Col | 'thumbs', id: string, data: any) { if (c === 'thumbs') this.t.set(id, data.src); else { this.docs[c].set(id, data); this.emit() } }
  protected async del(c: Col | 'thumbs', id: string) { if (c !== 'thumbs') { this.docs[c].delete(id); this.emit() } }
  async thumb(id: string) { return this.t.get(id) ?? null }
}
