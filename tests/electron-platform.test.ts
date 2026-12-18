import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type { AppSettings, OperationManifest } from '@shared/ipc'
import { listManifests, loadSettings, saveManifest, saveSettings, updateManifestStatus } from '../src/main/platform/storage'

const electron = vi.hoisted(() => ({
  app: { getPath: vi.fn<(name: string) => string>() },
}))

vi.mock('electron', () => electron)

const apiKey = 'test-secret-api-key'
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
})

afterEach(async () => {
  await rm(tempPath, { recursive: true, force: true })
})

describe('platform persistence', () => {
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
