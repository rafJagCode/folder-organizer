import { randomUUID } from 'node:crypto'
import { lstat, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { FileEntry, ScanOptions } from '@shared/ipc'
import { ScanOptionsSchema } from '@shared/schemas'
import { createExclusionMatcher } from './exclusions'

export async function scanDirectory(options: ScanOptions): Promise<FileEntry[]> {
  const { rootPath, scope, exclusions } = ScanOptionsSchema.parse(options)
  const isExcluded = createExclusionMatcher(exclusions)
  const entries: FileEntry[] = []

  async function visit(directory: string, prefix: string): Promise<void> {
    for (const name of await readdir(directory)) {
      if (isExcluded(name)) continue

      const path = join(directory, name)
      const stats = await lstat(path)
      const isFolder = stats.isDirectory()
      if (!stats.isFile() && (!isFolder || scope === 'files-only')) continue

      const relativePath = prefix + name
      entries.push({
        id: randomUUID(),
        name,
        ext: isFolder ? '' : extname(name).toLowerCase(),
        type: isFolder ? 'folder' : 'file',
        size: isFolder ? 0 : stats.size,
        modifiedAt: stats.mtime.toISOString().slice(0, 7),
        relativePath
      })

      if (isFolder && scope === 'recursive') await visit(path, `${relativePath}/`)
    }
  }

  await visit(rootPath, '')
  return entries
}
