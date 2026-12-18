import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  app: { isPackaged: false, whenReady: vi.fn().mockResolvedValue(undefined), on: vi.fn(), setAppUserModelId: vi.fn() },
  loadFile: vi.fn().mockResolvedValue(undefined),
  loadURL: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('electron', () => ({
  app: electron.app,
  BrowserWindow: class {
    once = vi.fn()
    loadFile = electron.loadFile
    loadURL = electron.loadURL
  }
}))

vi.mock('../src/main/platform/ipc-handlers', () => ({ registerIpcHandlers: vi.fn() }))

afterEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

describe('Electron window loading', () => {
  const devUrl = 'http://localhost:5173'

  it.each([
    { dev: false, packaged: true },
    { dev: false, packaged: false },
    { dev: true, packaged: true }
  ])('loads local HTML with DEV=$dev and isPackaged=$packaged', async ({ dev, packaged }) => {
    electron.app.isPackaged = packaged
    vi.stubEnv('DEV', dev)
    vi.stubEnv('ELECTRON_RENDERER_URL', devUrl)

    await import('../src/main/index')

    expect(electron.loadFile).toHaveBeenCalledWith(join(import.meta.dirname, '../src/renderer/index.html'))
    expect(electron.loadURL).not.toHaveBeenCalled()
  })

  it('loads the dev server during unpackaged development', async () => {
    electron.app.isPackaged = false
    vi.stubEnv('DEV', true)
    vi.stubEnv('ELECTRON_RENDERER_URL', devUrl)

    await import('../src/main/index')

    expect(electron.loadURL).toHaveBeenCalledWith(devUrl)
    expect(electron.loadFile).not.toHaveBeenCalled()
  })
})
