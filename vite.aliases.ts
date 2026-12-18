import { fileURLToPath } from 'node:url'

export const aliases = {
  '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
  '@core': fileURLToPath(new URL('./src/main/core', import.meta.url)),
  '@renderer': fileURLToPath(new URL('./src/renderer/src', import.meta.url))
}
