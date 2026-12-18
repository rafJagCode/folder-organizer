import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { scanDirectory } from '@core/scanner'
import type { FileEntry } from '@shared/ipc'
import { FileEntrySchema } from '@shared/schemas'

const relativePath = (entry: FileEntry) => entry.relativePath.replaceAll('\\', '/')

describe('scanDirectory', () => {
  let rootPath: string

  beforeEach(async () => {
    rootPath = await mkdtemp(join(tmpdir(), 'folder-organizer-scan-'))
  })

  afterEach(async () => {
    if (rootPath) await rm(rootPath, { recursive: true, force: true })
  })

  async function createNestedFiles() {
    const inbox = join(rootPath, 'inbox')
    const archive = join(inbox, 'archive')
    const topLevelFile = join(rootPath, 'notes.txt')
    const nestedFile = join(inbox, 'notes.txt')
    const extensionlessFile = join(archive, 'README')

    await mkdir(archive, { recursive: true })
    await writeFile(topLevelFile, 'abc')
    await writeFile(nestedFile, 'café', 'utf8')
    await writeFile(extensionlessFile, '')

    const march = new Date('2024-03-15T12:00:00Z')
    const november = new Date('2025-11-15T12:00:00Z')
    await Promise.all([
      utimes(topLevelFile, march, march),
      utimes(inbox, november, november),
      utimes(nestedFile, november, november),
      utimes(archive, march, march),
      utimes(extensionlessFile, march, march)
    ])
  }

  it('scans only top-level files in files-only scope', async () => {
    await createNestedFiles()

    const entries = await scanDirectory({ rootPath, scope: 'files-only', exclusions: [] })

    expect(entries.map(entry => [relativePath(entry), entry.type])).toEqual([['notes.txt', 'file']])
  })

  it('includes top-level folders without descending into them in files-and-folders scope', async () => {
    await createNestedFiles()

    const entries = await scanDirectory({ rootPath, scope: 'files-and-folders', exclusions: [] })

    expect(entries.map(entry => [relativePath(entry), entry.type]).sort()).toEqual([
      ['inbox', 'folder'],
      ['notes.txt', 'file']
    ])
  })

  it('scans every level with accurate metadata and unique temporary IDs in recursive scope', async () => {
    await createNestedFiles()

    const entries = await scanDirectory({ rootPath, scope: 'recursive', exclusions: [] })

    expect(entries.map(relativePath).sort()).toEqual([
      'inbox', 'inbox/archive', 'inbox/archive/README', 'inbox/notes.txt', 'notes.txt'
    ])
    for (const entry of entries) {
      expect(FileEntrySchema.safeParse(entry).success).toBe(true)
      expect(entry.id.trim()).not.toBe('')
      expect(entry.size).toBeGreaterThanOrEqual(0)
    }
    expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length)

    const byPath = new Map(entries.map(entry => [relativePath(entry), entry]))
    expect(byPath.get('notes.txt')).toMatchObject({
      name: 'notes.txt', type: 'file', ext: '.txt', size: 3, modifiedAt: '2024-03'
    })
    expect(byPath.get('inbox')).toMatchObject({
      name: 'inbox', type: 'folder', ext: '', modifiedAt: '2025-11'
    })
    expect(byPath.get('inbox/notes.txt')).toMatchObject({
      name: 'notes.txt', type: 'file', ext: '.txt', size: 5, modifiedAt: '2025-11'
    })
    expect(byPath.get('inbox/archive')).toMatchObject({
      name: 'archive', type: 'folder', ext: '', modifiedAt: '2024-03'
    })
    expect(byPath.get('inbox/archive/README')).toMatchObject({
      name: 'README', type: 'file', ext: '', size: 0, modifiedAt: '2024-03'
    })
  })

  it('filters default system files and prunes excluded directories at every depth', async () => {
    await createNestedFiles()
    const excludedDirectories = [
      join(rootPath, '.git'),
      join(rootPath, '$RECYCLE.BIN'),
      join(rootPath, 'inbox', 'node_modules'),
      join(rootPath, 'inbox', 'archive', 'System Volume Information')
    ]
    await Promise.all(excludedDirectories.map(async directory => {
      await mkdir(directory)
      await writeFile(join(directory, 'hidden.txt'), '')
    }))
    await Promise.all([
      writeFile(join(rootPath, 'desktop.ini'), ''),
      writeFile(join(rootPath, 'inbox', 'thumbs.db'), ''),
      writeFile(join(rootPath, 'inbox', 'archive', '.DS_Store'), '')
    ])

    const entries = await scanDirectory({ rootPath, scope: 'recursive', exclusions: [] })

    expect(entries.map(relativePath).sort()).toEqual([
      'inbox', 'inbox/archive', 'inbox/archive/README', 'inbox/notes.txt', 'notes.txt'
    ])
  })

  it('applies custom names and glob patterns without dropping similar entries', async () => {
    await createNestedFiles()
    const privateFolder = join(rootPath, 'inbox', 'private')
    await mkdir(privateFolder)
    await Promise.all([
      writeFile(join(rootPath, 'draft.tmp'), ''),
      writeFile(join(rootPath, 'draft.tmp.txt'), ''),
      writeFile(join(rootPath, 'skip.txt'), ''),
      writeFile(join(rootPath, 'inbox', 'archive', 'cache.tmp'), ''),
      writeFile(join(rootPath, 'inbox', 'skip.txt'), ''),
      writeFile(join(rootPath, 'inbox', 'private.txt'), ''),
      writeFile(join(privateFolder, 'memo.txt'), ''),
      writeFile(join(rootPath, 'desktop.ini'), '')
    ])

    const entries = await scanDirectory({
      rootPath, scope: 'recursive', exclusions: ['*.tmp', 'skip.txt', 'private']
    })

    expect(entries.map(relativePath).sort()).toEqual([
      'draft.tmp.txt', 'inbox', 'inbox/archive', 'inbox/archive/README',
      'inbox/notes.txt', 'inbox/private.txt', 'notes.txt'
    ])
  })

  it('returns an empty list for an empty root', async () => {
    await expect(scanDirectory({ rootPath, scope: 'recursive', exclusions: [] })).resolves.toEqual([])
  })

  it('matches exact names and single-character wildcards case-insensitively', async () => {
    await Promise.all(['SKIP.TXT', 'draft[1].TMP', 'draft[12].tmp', 'draft_1_.tmp'].map(name =>
      writeFile(join(rootPath, name), '')
    ))

    const entries = await scanDirectory({
      rootPath, scope: 'files-only', exclusions: ['skip.txt', 'DRAFT[?].tmp']
    })

    expect(entries.map(relativePath).sort()).toEqual(['draft[12].tmp', 'draft_1_.tmp'])
  })
})
