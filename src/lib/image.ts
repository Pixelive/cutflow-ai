async function draw(file: Blob, max: number): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k))
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  return c
}
/** Foto reduzida para enviar ao Claude (também remove localização e outros metadados). */
export async function forClaude(file: Blob): Promise<Blob> {
  const c = await draw(file, 1400)
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('foto'))), 'image/jpeg', 0.85))
}
/** Miniatura de poucos KB, a única cópia da foto que o app guarda. */
export const thumb = async (file: Blob) => (await draw(file, 220)).toDataURL('image/jpeg', 0.6)
export const base64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(b)
})
