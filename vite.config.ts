import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/',
  plugins: [vue(), ...tailwindcss()],
  resolve: {
    alias: [{ find: '@', replacement: resolve(import.meta.dirname, 'src') }],
  },
  define: {
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
    // All views use the Composition API and plain translations. Keep the message compiler.
    __VUE_OPTIONS_API__: false,
    __VUE_I18N_LEGACY_API__: false,
    __VUE_I18N_FULL_INSTALL__: false,
  },
  optimizeDeps: {
    include: ['idb', 'jszip'],
    // mtcute loads its WASM module through the browser runtime; pre-bundling breaks that path.
    exclude: ['@mtcute/wasm'],
  },
  build: {
    target: 'esnext',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules\/(vue|vue-router|pinia)\// }],
        },
      },
    },
  },
})
