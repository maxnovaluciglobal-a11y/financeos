import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'

// Skew Protection de Vercel (C-49): con la protección activa en el proyecto,
// Vercel expone VERCEL_DEPLOYMENT_ID al build. El index.html pide el CSS y las
// fuentes con ?dpl=<id> (renderBuiltUrl); los módulos JS van sin query (ver
// abajo) y los fija la cookie __vdpl que pone main.jsx al arrancar. En un build
// local DPL queda vacío y todo sale igual que antes.
const DPL = process.env.VERCEL_SKEW_PROTECTION_ENABLED === '1' ? (process.env.VERCEL_DEPLOYMENT_ID || '') : ''

export default defineConfig({
  base: '/app/',
  // AND-5 (ronda 3): MOYIQ_STORE_BUILD=1 en la compilación de las tiendas (src/native/storeBuild.js).
  define: { __VERCEL_DPL__: JSON.stringify(DPL), __STORE_BUILD__: JSON.stringify(process.env.MOYIQ_STORE_BUILD === '1') },
  resolve: {
    // V4: la app no usa Realtime ni Storage de Supabase, pero supabase-js los
    // importa siempre (~87 kB minificados, ~23 kB gzip, con phoenix e iceberg-js)
    // y no se pueden eliminar por tree-shaking porque los crea en su constructor.
    // Verificado por src/core/supabaseStubs/supabaseStubs.test.js.
    alias: [
      { find: /^@supabase\/realtime-js$/, replacement: fileURLToPath(new URL('./src/core/supabaseStubs/realtime.js', import.meta.url)) },
      { find: /^@supabase\/storage-js$/, replacement: fileURLToPath(new URL('./src/core/supabaseStubs/storage.js', import.meta.url)) },
    ],
  },
  experimental: {
    renderBuiltUrl(filename, { hostType }) {
      // Nunca en JS: la entrada con ?dpl y los chunks importándola sin query
      // son dos módulos distintos para el navegador (dos instancias de React
      // y del contexto: "useApp debe usarse dentro de AppProvider"). Los JS
      // quedan fijados por la cookie __vdpl.
      if (!DPL || hostType === 'js' || /\.m?js$/.test(filename)) return undefined
      return `/app/${filename}?dpl=${DPL}`
    },
  },
  build: {
    outDir: 'dist/app',
    rollupOptions: {
      output: {
        // Auditoría 360, ING-1/C-32: con `manualChunks` en forma de objeto,
        // Rollup metía react, jsx-runtime y otras dependencias compartidas
        // (tslib, events, @babel/runtime, lodash…) dentro de los chunks `pdf`
        // y `charts`, y la entrada los precargaba (~590 kB gzip) en cada
        // apertura, incluso en la pantalla de acceso. Ahora solo react va a
        // un chunk manual; PDF, gráficos y exceljs se parten solos por los
        // import() de las páginas lazy. El nombre pdf-/charts-/exceljs- lo
        // pone chunkFileNames (el service worker excluye pdf-* y exceljs-* del
        // precache). Lo verifica scripts/bundleBudget.test.js.
        manualChunks(id) {
          // Solo el react de la raíz: @react-pdf trae su propio scheduler anidado.
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id) && !id.includes('@react-pdf')) return 'vendor'
          if (/node_modules\/idb\//.test(id)) return 'idb'
          return undefined
        },
        chunkFileNames(chunk) {
          const ids = chunk.moduleIds || []
          if (ids.some(id => id.includes('node_modules/@react-pdf/'))) return 'assets/pdf-[hash].js'
          if (ids.some(id => id.includes('node_modules/exceljs/'))) return 'assets/exceljs-[hash].js'
          if (ids.some(id => id.includes('node_modules/recharts/'))) return 'assets/charts-[hash].js'
          // Velas de la ficha del activo (Inversiones, F0): solo al abrir la ficha.
          if (ids.some(id => id.includes('node_modules/lightweight-charts/'))) return 'assets/tvcharts-[hash].js'
          return 'assets/[name]-[hash].js'
        }
      }
    }
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // H14 (ola A11): un solo registro del SW, el de src/main.jsx (antes el
      // plugin inyectaba además registerSW.js y quedaba registrado dos veces).
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon.ico', 'notification-96.png'],
      manifest: {
        // `lang: 'es'` explícito (C20 de la auditoría de branding, 23-nov-2026):
        // sin él vite-plugin-pwa publica su valor por defecto, "en", aunque la
        // descripción, los accesos directos y las capturas del manifest están en
        // español. La interfaz sigue en el idioma del usuario (<html lang> en
        // tiempo de ejecución); esto solo describe los textos del manifest.
        lang: 'es', dir: 'ltr',
        name: 'moyiq', short_name: 'moyiq',
        // PRD-9: descripción, id estable y categoría para la ficha de instalación.
        id: '/app/', description: 'Finanzas personales en dos monedas, con tus datos en tu dispositivo.',
        categories: ['finance', 'productivity'],
        // Nivel 3: barra y arranque en morado 700 (el ícono es lupa blanca sobre
        // morado, así que el splash de Android queda continuo con el de index.html).
        theme_color: '#2D1D59', background_color: '#2D1D59',
        display: 'standalone', start_url: '/app/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-192-maskable.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        // MKT-13: capturas para la ficha de instalación (Chrome/Android las
        // muestran al instalar) y accesos directos del ícono. Las capturas son
        // del demo (datos ficticios) y viven fuera del precache (globIgnores).
        screenshots: [
          { src: 'screenshots/narrow-inicio.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Inicio: cuánto queda del mes, gastos por categoría y próximos pagos' },
          { src: 'screenshots/narrow-movimientos.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Movimientos: gastos del mes, pagos fijos y disponible' },
          { src: 'screenshots/wide-inicio.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'Inicio en escritorio' },
        ],
        // Fase 3 (3.1, LatAm P5): mantener presionado el ícono → «Registrar
        // gasto» abre el "+" directo (utils/autoEntry.js, addRouteSearch; la
        // ruta /app/add la sirven el SW con navigateFallback y vercel.json).
        // Mismos destinos que los accesos directos de la app nativa
        // (moyiq://add?type=…, moyiq://page/recurring). Android muestra 4.
        shortcuts: [
          { name: 'Registrar gasto', short_name: 'Gasto', url: '/app/add?type=expense', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Registrar ingreso', short_name: 'Ingreso', url: '/app/add?type=income', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Pagos fijos', short_name: 'Pagos fijos', url: '/app/?page=recurring', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Importar movimientos', short_name: 'Importar', url: '/app/?open=import', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] },
        ],
        // "Compartir a moyiq" (P4, decisión 8: solo dentro del teléfono, sin
        // servidor). Con la PWA instalada en Android (Chrome), moyiq aparece en
        // la hoja de compartir: un mensaje de WhatsApp o un SMS del banco abre
        // /app/share?text=… y el "+" con el texto interpretado en el dispositivo
        // (utils/shareIntake.js). GET: con la PWA instalada el service worker
        // responde la navegación con el index precacheado (navigateFallback), así
        // que el texto no llega a Vercel; sin SW, vercel.json (/app/(.*)) sirve el
        // mismo index. main.jsx limpia la URL antes del primer render.
        // Solo texto (Fase 3, 3.3, revisado el 18-dic-2026): aceptar imágenes
        // exige method POST + enctype multipart y que el SW atienda ese POST.
        // El SW lo genera Workbox (generateSW) y no hay ningún handler propio
        // de POST; si el SW no está al mando (datos del sitio borrados, primer
        // arranque), el POST con la foto o el mensaje iría a Vercel, que además
        // responde 405 a un POST sobre un archivo estático. Las imágenes entran
        // solo por la app nativa (moyiq://share?image=…).
        share_target: {
          action: '/app/share',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        // FIX pantalla negra (2026-07-11): el SW nuevo toma control INMEDIATO al
        // instalarse (skipWaiting) y reclama las pestañas abiertas (clientsClaim).
        // Sin esto, el SW viejo seguía sirviendo chunks precacheados de una versión
        // anterior hasta que el usuario cerraba la app por completo — en iOS esos
        // chunks se desalojan del caché y la navegación quedaba en negro.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // ?dpl=<deploy> (Skew Protection, C-49) no cambia el archivo: el
        // precache lo ignora para seguir sirviendo offline.
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^dpl$/],
        // Inyecta los listeners de push/notificationclick al SW autogenerado,
        // sin tocar la lógica de caché/offline (ver public/push-sw.js).
        importScripts: ['push-sw.js'],
        navigateFallback: '/app/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/(?!app)/],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // El precache por defecto trae TODOS los chunks en la primera visita, sin
        // importar qué página use el usuario — el motor de PDF (@react-pdf/renderer,
        // usado solo en Reports/Advisor) y exceljs (usado solo si se sube un .xlsx en
        // Import) no deberían bajar solo por abrir el Dashboard. Quedan afuera del
        // precache inicial; la regla runtimeCaching de /app/assets/.* de abajo los
        // cachea igual, recién la primera vez que la página que los usa se visita
        // de verdad. pdf.worker (pdfjs-dist) ya queda afuera por su extensión .mjs,
        // que no matchea los globPatterns por defecto — mismo resultado, sin listarlo acá.
        // woff2 se suma a los patrones por defecto (js, wasm, css, html) para que
        // Inter latin quede en el precache y la app sin conexión no caiga a
        // system-ui (revisión Entrega 1, B1). latin-ext (unicode-range de
        // fonts.css) se baja solo si una página lo pide.
        globPatterns: ['**/*.{js,wasm,css,html,woff2}'],
        globIgnores: ['**/pdf-*.js', '**/exceljs-*.js', '**/tvcharts-*.js', '**/email/**', '**/fonts/pdf/**', '**/screenshots/**', '**/fonts/*latin-ext*'],
        runtimeCaching: [
          {
            // Chunks JS/CSS lazy de la propia app — stale-while-revalidate
            urlPattern: /\/app\/assets\/.*/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'fos-assets',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      }
    })
  ]
})
