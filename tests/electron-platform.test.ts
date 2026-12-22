import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXCLUSIONS, IPC_CHANNELS } from '@shared/constants'
import type { AppSettings, IpcApi, OperationManifest } from '@shared/ipc'
import { registerIpcHandlers } from '../src/main/platform/ipc-handlers'
import { clearApiKey, getApiKey, hasApiKey, saveApiKey } from '../src/main/platform/secrets'
import { listManifests, loadSettings, saveManifest, saveSettings, updateManifestStatus } from '../src/main/platform/storage'

const electron = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => unknown>()
  return {
    handlers,
    app: { getPath: vi.fn<(name: string) => string>() },
    safeStorage: {
      isEncryptionAvailable: vi.fn<() => boolean>(),
      getSelectedStorageBackend: vi.fn<() => string>(),
      encryptString: vi.fn<(key: string) => Buffer>(),
      decryptString: vi.fn<(key: Buffer) => string>()
    },
    dialog: { showOpenDialog: vi.fn<() => Promise<{ canceled: boolean; filePaths: string[] }>>() },
    ipcMain: {
      handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, (...args) => handler({}, ...args))
      }
    },
    ipcRenderer: {
      invoke: async (channel: string, ...args: unknown[]) => {
        const handler = handlers.get(channel)
        if (!handler) throw new Error(`Missing IPC handler for ${channel}`)
        return handler(...args)
      }
    },
    contextBridge: { exposeInMainWorld: vi.fn<(name: string, value: IpcApi) => void>() }
  }
})

vi.mock('electron', () => electron)

const apiKey = 'test-secret-api-key'
const encryptedKey = Buffer.from([25, 30, 55, 80])
const settings: AppSettings = {
  defaultScope: 'recursive',
  exclusions: ['*.tmp'],
  deleteEmptyFolders: true,
  ai: {
    preset: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'test-model',
    allowRename: true, reasoningEffort: 'high'
  }
}

let tempPath: string
let userData: string
let rootPath: string

beforeEach(async () => {
  tempPath = await mkdtemp(join(tmpdir(), 'folder-organizer-platform-'))
  userData = join(tempPath, 'user-data')
  rootPath = join(tempPath, 'selected')
  await mkdir(rootPath)
  vi.clearAllMocks()
  electron.handlers.clear()
  electron.app.getPath.mockReturnValue(userData)
  electron.safeStorage.isEncryptionAvailable.mockReturnValue(true)
  electron.safeStorage.getSelectedStorageBackend.mockReturnValue('gnome_libsecret')
  electron.safeStorage.encryptString.mockReturnValue(encryptedKey)
  electron.safeStorage.decryptString.mockReturnValue(apiKey)
  electron.dialog.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [rootPath] })
})

afterEach(async () => {
  vi.unstubAllGlobals()
  await rm(tempPath, { recursive: true, force: true })
})

describe('platform persistence', () => {
  it('stores only encrypted key bytes and clears the key idempotently', async () => {
    await expect(getApiKey()).resolves.toBeNull()
    await expect(hasApiKey()).resolves.toBe(false)

    await saveApiKey(apiKey)

    const [keyFile] = await readdir(userData)
    expect(await readFile(join(userData, keyFile))).toEqual(encryptedKey)
    expect(electron.safeStorage.encryptString).toHaveBeenCalledWith(apiKey)
    await expect(getApiKey()).resolves.toBe(apiKey)
    expect(electron.safeStorage.decryptString).toHaveBeenCalledWith(encryptedKey)
    await expect(hasApiKey()).resolves.toBe(true)

    await clearApiKey()
    await clearApiKey()
    await expect(getApiKey()).resolves.toBeNull()
  })

  it('refuses to write an API key when encryption is unavailable', async () => {
    electron.safeStorage.isEncryptionAvailable.mockReturnValue(false)

    await expect(saveApiKey(apiKey)).rejects.toThrow(/encryption.*unavailable/i)
    expect(electron.safeStorage.encryptString).not.toHaveBeenCalled()
    await expect(readdir(userData)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('returns defaults for missing settings and strips extra fields before storing', async () => {
    await expect(loadSettings()).resolves.toMatchObject({
      defaultScope: 'files-only', exclusions: [...DEFAULT_EXCLUSIONS], ai: { allowRename: false }
    })

    const extraFields = { ...settings, apiKey, ai: { ...settings.ai, apiKey } }
    await saveSettings(extraFields)

    await expect(loadSettings()).resolves.toEqual(settings)
    const [settingsFile] = await readdir(userData)
    const path = join(userData, settingsFile)
    expect(await readFile(path, 'utf8')).not.toContain(apiKey)
    await writeFile(path, JSON.stringify({ ...settings, defaultScope: 'invalid' }))
    await expect(loadSettings()).rejects.toThrow()
  })

  it('returns newest manifests first and updates only the requested status', async () => {
    await expect(listManifests()).resolves.toEqual([])
    const earlier: OperationManifest = {
      id: 'early', createdAt: '2026-12-18T13:00:00+02:00', rootPath, status: 'applied',
      moves: [{ from: 'draft.txt', to: 'Documents/draft.txt' }], createdDirs: ['Documents'], deletedEmptyDirs: []
    }
    const later = { ...earlier, id: 'later', createdAt: '2026-12-18T12:00:00Z' }

    await Promise.all([saveManifest(later), saveManifest(earlier)])
    await expect(listManifests()).resolves.toEqual([later, earlier])
    await updateManifestStatus(earlier.id, 'reverted')
    await expect(listManifests()).resolves.toEqual([later, { ...earlier, status: 'reverted' }])
    await expect(updateManifestStatus('missing', 'reverted')).rejects.toThrow()
  })
})

describe('Electron IPC bridge', () => {
  async function exposeApi(): Promise<IpcApi> {
    registerIpcHandlers()
    vi.resetModules()
    await import('../src/preload/index')
    const [name, api] = electron.contextBridge.exposeInMainWorld.mock.calls[0]
    expect(name).toBe('api')
    return api
  }

  it('exposes and registers every channel and rejects invalid argument tuples', async () => {
    const api = await exposeApi()
    expect(Object.keys(api).sort()).toEqual(Object.keys(IPC_CHANNELS).sort())
    expect([...electron.handlers.keys()].sort()).toEqual(Object.values(IPC_CHANNELS).sort())
    for (const channel of Object.values(IPC_CHANNELS)) {
      await expect(electron.ipcRenderer.invoke(channel, null)).rejects.toThrow(/invalid.*arguments/i)
    }

    electron.dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] })
    await expect(api.selectFolder()).resolves.toBeNull()
    expect(electron.dialog.showOpenDialog).toHaveBeenCalledWith({ properties: ['openDirectory'] })
    await api.saveSettings(settings)
    await expect(api.getSettings()).resolves.toEqual(settings)
    await expect(api.setApiKey(apiKey)).resolves.toBeUndefined()
    await expect(api.hasApiKey()).resolves.toBe(true)
    await api.clearApiKey()
    await expect(api.hasApiKey()).resolves.toBe(false)
  })

  it('validates against the selected scan and persists moves and retryable undo', async () => {
    const api = await exposeApi()
    await writeFile(join(rootPath, 'draft.txt'), 'original')
    await mkdir(join(rootPath, 'Unused'))
    await mkdir(join(rootPath, 'Protected/Empty'), { recursive: true })
    const scanOptions = { rootPath, scope: 'files-only' as const, exclusions: ['Protected'] }
    await expect(api.scanDirectory(scanOptions)).rejects.toThrow(/select/i)
    await expect(api.selectFolder()).resolves.toBe(rootPath)
    await expect(api.scanDirectory({ ...scanOptions, rootPath: tempPath })).rejects.toThrow(/select/i)
    const entries = await api.scanDirectory(scanOptions)
    await expect(api.generateRulesPlan(rootPath, [], 'extension')).rejects.toThrow(/latest scan/i)
    const plan = await api.generateRulesPlan(rootPath, entries, 'extension')

    const incomplete = { ...plan, operations: [] }
    await expect(api.validatePlan(incomplete)).resolves.toMatchObject({ valid: false })
    await expect(api.executePlan(incomplete, true)).rejects.toThrow(/missing operation/i)
    await expect(readdir(join(rootPath, 'Unused'))).resolves.toEqual([])
    const outside = { ...plan, operations: [{ ...plan.operations[0], targetRelativePath: '../draft.txt' }] }
    await expect(api.validatePlan(outside)).resolves.toMatchObject({ valid: false })
    await expect(api.validatePlan(plan)).resolves.toMatchObject({ valid: true })

    const manifest = await api.executePlan(plan, true)

    expect(manifest.deletedEmptyDirs).toEqual(['Unused'])
    await expect(readdir(join(rootPath, 'Unused'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readdir(join(rootPath, 'Protected/Empty'))).resolves.toEqual([])
    await expect(readFile(join(rootPath, 'Documents/draft.txt'), 'utf8')).resolves.toBe('original')
    await expect(api.executePlan(plan)).rejects.toThrow(/scan the selected folder/i)
    await expect(api.getUndoHistory()).resolves.toEqual([manifest])
    await writeFile(join(rootPath, 'draft.txt'), 'replacement')

    await expect(api.undoPlan(manifest.id)).resolves.toMatchObject({ status: 'applied' })
    await expect(api.getUndoHistory()).resolves.toEqual([manifest])
    await rm(join(rootPath, 'draft.txt'))
    const reverted = { ...manifest, status: 'reverted' }
    await expect(Promise.all([api.undoPlan(manifest.id), api.undoPlan(manifest.id)])).resolves.toEqual([reverted, reverted])
    await expect(readFile(join(rootPath, 'draft.txt'), 'utf8')).resolves.toBe('original')
    await expect(readdir(join(rootPath, 'Unused'))).resolves.toEqual([])
    await expect(api.getUndoHistory()).resolves.toEqual([reverted])
  })

  it('fetches structured models from the supplied URL and preserves the default', async () => {
    const api = await exposeApi()
    const model = { id: 'test-model', name: 'Test Model' }
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => Response.json({ data: [model] }))
    vi.stubGlobal('fetch', fetch)

    await expect(api.fetchOpenRouterModels('https://models.example/v1/')).resolves.toEqual([model])
    await expect(api.fetchOpenRouterModels()).resolves.toEqual([model])
    await expect(electron.ipcRenderer.invoke(IPC_CHANNELS.fetchOpenRouterModels, 'file:///models'))
      .rejects.toThrow(/invalid.*arguments/i)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://models.example/v1/models?supported_parameters=structured_outputs',
      'https://openrouter.ai/api/v1/models?supported_parameters=structured_outputs'
    ])
  })

  it('uses the key from safeStorage in the AI request and keeps it out of IPC results', async () => {
    const api = await exposeApi()
    await writeFile(join(rootPath, 'draft.txt'), 'original')
    await api.selectFolder()
    const entries = await api.scanDirectory({ rootPath, scope: 'files-only', exclusions: [] })
    await api.setApiKey(apiKey)
    const model = { id: 'test-model', name: 'Test Model' }
    const aiResponse = (id: string, targetFolder: string) => Response.json({
      choices: [{ message: { content: JSON.stringify({ items: [{ id, targetFolder }] }) } }]
    })
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ data: [model] }))
      .mockResolvedValueOnce(aiResponse(entries[0].id, 'Documents'))
      .mockResolvedValueOnce(aiResponse(entries[0].id, apiKey))
      .mockResolvedValueOnce(aiResponse(apiKey, 'Documents'))
    vi.stubGlobal('fetch', fetch)

    await expect(api.fetchOpenRouterModels()).resolves.toEqual([model])
    const plan = await api.generateAiPlan(rootPath, entries, settings.ai)
    expect(plan.operations[0].targetRelativePath).toBe('Documents/draft.txt')
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get('Authorization')).toBe(`Bearer ${apiKey}`)
    for (const extra of [apiKey, { apiKey }]) {
      await expect(electron.ipcRenderer.invoke(IPC_CHANNELS.generateAiPlan, rootPath, entries, settings.ai, extra))
        .rejects.toThrow(/invalid.*arguments/i)
    }
    await expect(api.generateAiPlan(rootPath, entries, settings.ai)).rejects.toThrow(/^AI plan generation failed$/)
    await expect(api.generateAiPlan(rootPath, entries, settings.ai)).rejects.toThrow(/^AI plan generation failed$/)
  })
})
