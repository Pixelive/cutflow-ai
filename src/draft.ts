// O que estava sendo digitado sobrevive a uma atualização do app.
export const draft = { text: '', tab: '' }
export function restoreDraft(d: any) {
  if (typeof d?.text === 'string') draft.text = d.text
  if (typeof d?.tab === 'string') draft.tab = d.tab
  window.claude?.hot?.snapshot(() => ({ ...draft }))
}
