import type { safeStorage } from 'electron'

export async function saveApiKey(apiKey: Parameters<typeof safeStorage.encryptString>[0]): Promise<void> {
  throw new Error('Not implemented')
}

export async function getApiKey(): Promise<ReturnType<typeof safeStorage.decryptString> | null> {
  throw new Error('Not implemented')
}

export async function hasApiKey(): Promise<boolean> {
  throw new Error('Not implemented')
}

export async function clearApiKey(): Promise<void> {
  throw new Error('Not implemented')
}
