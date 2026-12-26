/// <reference types="vite/client" />
declare const __ARTIFACT__: boolean
interface Window {
  claude?: {
    use(name: string): Promise<any>
    hot?: { data?: any; snapshot(fn: () => unknown): void; ready?(fn: (data: any) => void): void }
  }
}
