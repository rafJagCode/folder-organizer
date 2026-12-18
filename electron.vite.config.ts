import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { aliases } from './vite.aliases.ts'

export default defineConfig({
  main: {
    resolve: { alias: aliases },
    build: {
      externalizeDeps: false,
      license: true
    }
  },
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
    publicDir: false,
    build: { license: true },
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
              // Radix inserts style elements for scrollbar handling.
              content: "default-src 'self'; connect-src 'none'; style-src-elem 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'"
            },
            injectTo: 'head-prepend'
          }
        ]
      }
    ]
  }
})
