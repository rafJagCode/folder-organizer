import { app } from 'electron'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type { AppSettings, OperationManifest } from '@shared/ipc'
import { AppSettingsSchema, ManifestIdSchema, OperationManifestSchema } from '@shared/schemas'
import { isMissingFile, readIfPresent, writeAtomically } from './user-data-files'

const defaultSettings: AppSettings = {
  defaultScope: 'files-only',
  exclusions: [...DEFAULT_EXCLUSIONS],
  ai: {
    preset: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4.1-mini',
    allowRename: false
  }
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

function manifestDirectory(): string {
  return join(app.getPath('userData'), 'manifests')
}

function manifestPath(manifestId: string): string {
  const filename = createHash('sha256').update(manifestId).digest('hex')
  return join(manifestDirectory(), `${filename}.json`)
}

function parseManifest(json: string): OperationManifest {
  return OperationManifestSchema.parse(JSON.parse(json))
}

export async function loadSettings(): Promise<AppSettings> {
  const contents = await readIfPresent(settingsPath())
  return AppSettingsSchema.parse(contents === null ? defaultSettings : JSON.parse(contents.toString('utf8')))
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const parsed = AppSettingsSchema.parse(settings)
  await writeAtomically(settingsPath(), JSON.stringify(parsed, null, 2))
}

export async function saveManifest(manifest: OperationManifest): Promise<void> {
  const parsed = OperationManifestSchema.parse(manifest)
  await writeAtomically(manifestPath(parsed.id), JSON.stringify(parsed, null, 2))
}

export async function loadManifest(manifestId: string): Promise<OperationManifest | null> {
  const id = ManifestIdSchema.parse(manifestId)
  const contents = await readIfPresent(manifestPath(id))
  if (contents === null) return null
  const manifest = parseManifest(contents.toString('utf8'))
  if (manifest.id !== id) throw new Error('The saved manifest ID does not match the requested ID')
  return manifest
}

export async function listManifests(): Promise<OperationManifest[]> {
  const directory = manifestDirectory()
  const files = await readdir(directory, { withFileTypes: true }).catch((error: unknown) => {
    if (isMissingFile(error)) return []
    throw error
  })
  const manifests = await Promise.all(files
    .filter(file => file.isFile() && file.name.endsWith('.json'))
    .map(async file => parseManifest(await readFile(join(directory, file.name), 'utf8'))))
  return manifests.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export async function updateManifestStatus(
  manifestId: string,
  status: OperationManifest['status']
): Promise<void> {
  const manifest = await loadManifest(manifestId)
  if (!manifest) throw new Error('Operation manifest not found')
  await saveManifest({ ...manifest, status })
}
