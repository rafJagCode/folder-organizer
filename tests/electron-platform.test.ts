import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type { AppSettings, OperationManifest } from '@shared/ipc'
import { clearApiKey, getApiKey, hasApiKey, saveApiKey } from '../src/main/platform/secrets'
import { listManifests, loadSettings, saveManifest, saveSettings, updateManifestStatus } from '../src/main/platform/storage'

const electron = vi.hoisted(() => ({
  app: { getPath: vi.fn<(name: string) => string>() },
  safeStorage: {
    isEncryptionAvailable: vi.fn<() => boolean>(),
    getSelectedStorageBackend: vi.fn<() => string>(),
    encryptString: vi.fn<(key: string) => Buffer>(),
    decryptString: vi.fn<(key: Buffer) => string>()
  },
}))

vi.mock('electron', () => electron)

const apiKey = 'test-secret-api-key'
const encryptedKey = Buffer.from([25, 30, 55, 80])
const settings: AppSettings = {
  defaultScope: 'recursive',
  exclusions: ['*.tmp'],
  ai: { preset: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'test-model', allowRename: true }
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
  electron.app.getPath.mockReturnValue(userData)
  electron.safeStorage.isEncryptionAvailable.mockReturnValue(true)
  electron.safeStorage.getSelectedStorageBackend.mockReturnValue('gnome_libsecret')
  electron.safeStorage.encryptString.mockReturnValue(encryptedKey)
  electron.safeStorage.decryptString.mockReturnValue(apiKey)
})

afterEach(async () => {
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
      moves: [{ from: 'draft.txt', to: 'Documents/draft.txt' }], createdDirs: ['Documents']
    }
    const later = { ...earlier, id: 'later', createdAt: '2026-12-18T12:00:00Z' }

    await Promise.all([saveManifest(later), saveManifest(earlier)])
    await expect(listManifests()).resolves.toEqual([later, earlier])
    await updateManifestStatus(earlier.id, 'reverted')
    await expect(listManifests()).resolves.toEqual([later, { ...earlier, status: 'reverted' }])
    await expect(updateManifestStatus('missing', 'reverted')).rejects.toThrow()
  })
})
