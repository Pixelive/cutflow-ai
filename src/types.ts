export interface Macros { kcal: number; p: number; c: number; f: number }
export type MacroKey = keyof Macros
export type Range = [number, number]

export interface Plan {
  name: string
  startDate: string // AAAA-MM-DD
  cycleDays: number
  startWeight: number | null
  startMuscle: number | null
  startFat: number | null
  goalWeight: number | null
  targets: Record<MacroKey, Range>
  workoutsPerWeek: number
  strategy: 'cutting' | 'reversa' | 'manutencao'
  /** Antes desta hora, um registro novo conta para o dia anterior. */
  dayCutoffHour: number
  /** Preferências e regras que o Claude lê em toda análise. */
  rules: string
}

export interface MealItem extends Macros { name: string; grams: number | null }
export interface NextOption extends Macros { name: string; how: string }

interface EntryBase {
  id: string
  date: string // dia a que pertence, mesmo que tenha sido de madrugada
  time: string // HH:MM
  title: string
  note?: string
  coach?: string // comentário do Claude
  hasThumb?: boolean
  createdAt: number
}
export interface Meal extends EntryBase {
  kind: 'meal'
  items: MealItem[]
  confidence?: 'alta' | 'media' | 'baixa'
  atypical?: boolean
  next?: NextOption[]
}
export interface Workout extends EntryBase {
  kind: 'workout'
  type: 'forca' | 'patins' | 'corrida' | 'cardio' | 'outro'
  minutes: number | null
  kcal: number | null
  km: number | null
}
export interface Body extends EntryBase {
  kind: 'body'
  weight: number | null
  muscle: number | null
  fat: number | null
  bone: number | null
}
/** Sono da noite que terminou em `date`; `time` é a hora de acordar. */
export interface Sleep extends EntryBase {
  kind: 'sleep'
  minutes: number | null // dormindo, sem contar o tempo acordado
  deep: number | null
  rem: number | null
  light: number | null
  awake: number | null
  score: number | null
}
export type Entry = Meal | Workout | Body | Sleep
export type Kind = Entry['kind']

export interface Food extends Macros {
  id: string
  name: string
  portion: string
  grams: number | null
  note?: string
  /** Valor aproximado que ainda não foi conferido no rótulo. */
  check?: boolean
}
export interface ChatMsg { role: 'user' | 'assistant'; text: string; at: number }
export interface Chat { messages: ChatMsg[] }
export interface Report { id: string; title: string; text: string; createdAt: number }

export interface AppState {
  ready: boolean
  plan: Plan | null
  entries: Entry[]
  foods: Food[]
  reports: Report[]
  chats: Record<string, Chat>
}
