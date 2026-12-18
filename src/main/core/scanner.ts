import { randomUUID } from 'node:crypto'
import { lstat, readdir } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type { FileEntry, ScanOptions } from '@shared/ipc'
import { ScanOptionsSchema } from '@shared/schemas'

function matchesWildcard(name: string, pattern: string): boolean {
  let nameIndex = 0
  let patternIndex = 0
  let lastStar = -1
  let starEnd = 0

  while (nameIndex < name.length) {
    const token = pattern[patternIndex]
    if (token === '*') {
      lastStar = patternIndex++
      starEnd = nameIndex
    } else if (token === '?' || token === name[nameIndex]) {
      patternIndex++
      nameIndex++
    } else if (lastStar !== -1) {
      // Extend the last star's match by one character and retry the suffix.
      patternIndex = lastStar + 1
      nameIndex = ++starEnd
    } else {
      return false
    }
  }

  while (pattern[patternIndex] === '*') patternIndex++
  return patternIndex === pattern.length
}

export async function scanDirectory(options: ScanOptions): Promise<FileEntry[]> {
  const { rootPath, scope, exclusions } = ScanOptionsSchema.parse(options)
  const exactNames = new Set<string>()
  const wildcards: string[] = []
  for (const exclusion of [...DEFAULT_EXCLUSIONS, ...exclusions]) {
    const pattern = exclusion.toLowerCase()
    if (/[*?]/.test(pattern)) wildcards.push(pattern)
    else exactNames.add(pattern)
  }

  const entries: FileEntry[] = []

  async function visit(directory: string, prefix: string): Promise<void> {
    for (const name of await readdir(directory)) {
      const lowerName = name.toLowerCase()
      if (exactNames.has(lowerName) || wildcards.some(pattern => matchesWildcard(lowerName, pattern))) continue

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
