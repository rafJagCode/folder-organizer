import type { AppSettings, OperationManifest } from '@shared/ipc'

export async function loadSettings(): Promise<AppSettings> {
  throw new Error('Not implemented')
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  throw new Error('Not implemented')
}

export async function saveManifest(manifest: OperationManifest): Promise<void> {
  throw new Error('Not implemented')
}

export async function listManifests(): Promise<OperationManifest[]> {
  throw new Error('Not implemented')
}

export async function updateManifestStatus(
  manifestId: string,
  status: OperationManifest['status']
): Promise<void> {
  throw new Error('Not implemented')
}
