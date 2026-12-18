import { app, safeStorage } from 'electron'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { ApiKeySchema } from '@shared/schemas'
import { readIfPresent, writeAtomically } from './user-data-files'

function apiKeyPath(): string {
  return join(app.getPath('userData'), 'api-key.enc')
}

function requireEncryption(): void {
  if (!safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
    throw new Error('Secure API key encryption is unavailable')
  }
}

let pendingWrite = Promise.resolve()

function updateKey(write: () => Promise<void>): Promise<void> {
  const result = pendingWrite.then(write)
  pendingWrite = result.catch(() => {})
  return result
}

export async function saveApiKey(apiKey: string): Promise<void> {
  const key = ApiKeySchema.safeParse(apiKey)
  if (!key.success) throw new Error('Invalid API key')
  requireEncryption()
  let encrypted: Buffer
  try {
    encrypted = safeStorage.encryptString(key.data)
  } catch {
    throw new Error('Could not encrypt the API key')
  }
  const path = apiKeyPath()
  await updateKey(() => writeAtomically(path, encrypted))
}

export async function getApiKey(): Promise<string | null> {
  await pendingWrite
  const encrypted = await readIfPresent(apiKeyPath())
  if (encrypted === null) return null
  requireEncryption()
  try {
    return ApiKeySchema.parse(safeStorage.decryptString(encrypted))
  } catch {
    throw new Error('Could not decrypt the saved API key')
  }
}

export async function hasApiKey(): Promise<boolean> {
  return (await getApiKey()) !== null
}

export async function clearApiKey(): Promise<void> {
  const path = apiKeyPath()
  await updateKey(() => rm(path, { force: true }))
}
