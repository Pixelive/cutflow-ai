import { createContext, useContext } from 'react'
import type { AppState, Entry, Kind, Plan } from './types'
import type { Store } from './services/store'
import type { AI, KeyConfig } from './services/ai'

export type Tab = 'hoje' | 'diario' | 'alimentos' | 'corpo' | 'relatorios' | 'plano'
export interface Ctx {
  store: Store; state: AppState; plan: Plan; today: string
  ai: AI | null; keyCfg: KeyConfig; setKey(c: KeyConfig): void
  toast(msg: string, undo?: () => void): void
  /** Executa uma gravação e avisa se falhar. Devolve se deu certo. */
  attempt(fn: () => Promise<unknown>, ok?: string): Promise<boolean>
  edit(e: Entry, o?: { thumb?: string; question?: string; isNew?: boolean; onSaved?: () => void }): void
  blank(kind: Kind, date?: string): void
  remove(e: Entry): void
  go(t: Tab): void; day: string; openDay(d: string): void
  startDemo(): void; exitDemo(): void
}
export const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)
