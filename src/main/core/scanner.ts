import type { FileEntry, ScanOptions } from '@shared/ipc'

export async function scanDirectory(options: ScanOptions): Promise<FileEntry[]> {
  throw new Error('Not implemented')
}
