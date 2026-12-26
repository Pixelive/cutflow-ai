import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Dois destinos com o mesmo código:
//  - padrão: PWA no GitHub Pages (chave de API do usuário, dados no aparelho)
//  - --mode artifact: página única dentro do Claude (conta do usuário, dados sincronizados)
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact'
  return {
    base: './',
    define: { __ARTIFACT__: JSON.stringify(artifact) },
    publicDir: artifact ? false : 'public',
    build: { outDir: artifact ? 'dist-artifact' : 'dist', chunkSizeWarningLimit: 900 },
    plugins: [
      react(),
      artifact
        ? [
            {
              name: 'artifact-head',
              transformIndexHtml: (html: string) =>
                html.replace(/<!-- pwa -->[\s\S]*?<!-- \/pwa -->/, '').replace(
                  '</title>',
                  '</title>\n<meta name="claude:search" content="CutFlow AI, a food, workout and body-weight tracker in Portuguese. A person logs meals by text or photo, asks Claude to estimate calories and macros, edits the numbers and sees what is left for the day, a diary, charts and weekly reports. Bold cobalt blue and yellow. Also known as a calorie counter, macro tracker or cutting diary.">',
                ),
            },
            viteSingleFile(),
          ]
        : VitePWA({
            registerType: 'autoUpdate',
            manifest: {
              name: 'CutFlow AI', short_name: 'CutFlow', lang: 'pt-BR',
              description: 'Refeições, treinos e corpo com análise do Claude',
              theme_color: '#1c3fd7', background_color: '#1c3fd7', display: 'standalone',
              start_url: './', scope: './',
              icons: [
                { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,png}'],
              // a página de retorno da Withings não pode virar o app
              globIgnores: ['withings.html'], navigateFallbackDenylist: [/withings\.html/],
              runtimeCaching: [{ urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, handler: 'CacheFirst', options: { cacheName: 'fontes' } }],
            },
          }),
    ],
  }
})
