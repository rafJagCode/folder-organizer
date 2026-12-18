import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { aliases } from './vite.aliases.ts'

export default defineConfig({
  main: { resolve: { alias: aliases } },
  preload: {
    resolve: { alias: aliases },
    build: {
      rolldownOptions: {
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    resolve: { alias: aliases },
    plugins: [
      react(),
      {
        name: 'renderer-content-security-policy',
        apply: 'build',
        transformIndexHtml: () => [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: "default-src 'self'; object-src 'none'; base-uri 'none'"
            },
            injectTo: 'head-prepend'
          }
        ]
      }
    ]
  }
})
