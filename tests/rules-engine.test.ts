import { posix } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateRulesPlan } from '@core/rules-engine'
import type { FileEntry, OrganizationPlan } from '@shared/ipc'

const rootPath = 'C:/Files'

function file(
  id: string,
  relativePath: string,
  overrides: Partial<Pick<FileEntry, 'modifiedAt' | 'size'>> = {}
): FileEntry {
  return {
    id,
    name: posix.basename(relativePath),
    ext: posix.extname(relativePath),
    type: 'file',
    size: 512,
    modifiedAt: '2024-03',
    relativePath,
    ...overrides
  }
}

function operationFor(plan: OrganizationPlan, entry: FileEntry) {
  const operation = plan.operations.find(operation => operation.id === entry.id)
  if (!operation) throw new Error(`Missing operation for ${entry.id}`)
  return operation
}

function targetFolder(plan: OrganizationPlan, entry: FileEntry) {
  const operation = operationFor(plan, entry)
  expect(operation).toMatchObject({ sourceRelativePath: entry.relativePath, action: 'move' })

  const targetPath = operation.targetRelativePath.replaceAll('\\', '/')
  expect(posix.basename(targetPath)).toBe(entry.name)
  const folder = posix.dirname(targetPath)
  expect(folder).not.toBe('.')
  return folder
}

describe('generateRulesPlan', () => {
  it('puts files with the same extension together and separates images, documents, and archives', () => {
    const photo = file('photo', 'photo.jpg')
    const otherPhoto = file('other-photo', 'inbox/other.jpg')
    const document = file('document', 'notes.txt')
    const archive = file('archive', 'backup.zip')

    const plan = generateRulesPlan(rootPath, [photo, otherPhoto, document, archive], 'extension')

    const photoFolder = targetFolder(plan, photo)
    expect(targetFolder(plan, otherPhoto)).toBe(photoFolder)
    expect(new Set([photoFolder, targetFolder(plan, document), targetFolder(plan, archive)]).size).toBe(3)
  })

  it('includes extensionless files without changing their filenames', () => {
    const readme = file('readme', 'README')
    const document = file('document', 'notes.txt')

    const plan = generateRulesPlan(rootPath, [readme, document], 'extension')

    const operation = operationFor(plan, readme)
    const documentFolder = targetFolder(plan, document)
    if (operation.action === 'keep') {
      expect(operation).toMatchObject({ sourceRelativePath: 'README', targetRelativePath: 'README' })
    } else {
      expect(targetFolder(plan, readme)).not.toBe(documentFolder)
    }
  })

  it('keeps already organized entries, including a date folder that would move into itself', () => {
    const notes = file('notes', '2024-03/notes.txt')
    const folder: FileEntry = {
      id: 'month', name: '2024-03', ext: '', type: 'folder', size: 0,
      modifiedAt: '2024-03', relativePath: '2024-03'
    }

    const plan = generateRulesPlan(rootPath, [notes, folder], 'date')

    for (const entry of [notes, folder]) {
      expect(operationFor(plan, entry)).toMatchObject({
        action: 'keep', sourceRelativePath: entry.relativePath, targetRelativePath: entry.relativePath
      })
    }
  })

  it('groups files and folders by their YYYY-MM modification date', () => {
    const notes = file('notes', 'notes.txt', { modifiedAt: '2024-03' })
    const photo = file('photo', 'photo.jpg', { modifiedAt: '2025-11' })
    const folder: FileEntry = {
      id: 'projects', name: 'Projects', ext: '', type: 'folder', size: 0,
      modifiedAt: '2024-03', relativePath: 'Projects'
    }

    const plan = generateRulesPlan(rootPath, [notes, photo, folder], 'date')

    expect(targetFolder(plan, notes)).toBe('2024-03')
    expect(targetFolder(plan, folder)).toBe('2024-03')
    expect(targetFolder(plan, photo)).toBe('2025-11')
  })

  it('groups files into three ordered size buckets and keeps equal sizes together', () => {
    const kibibyte = 1024
    const mebibyte = 1024 * kibibyte
    const sharedSize = 4 * mebibyte
    const sizes = [
      0, 512, 16 * kibibyte, 256 * kibibyte, mebibyte, sharedSize,
      16 * mebibyte, 64 * mebibyte, 256 * mebibyte, 1024 * mebibyte
    ]
    const entries = sizes.map(size => file(`size-${size}`, `sample-${size}.bin`, { size }))
    const sameSize = file('same-size', 'another.bin', { size: sharedSize })

    const plan = generateRulesPlan(rootPath, [sameSize, ...entries.slice().reverse()], 'size')

    const folders = entries.map(entry => targetFolder(plan, entry))
    const bucketChanges = folders.filter((folder, index) => folder !== folders[index - 1])
    expect(bucketChanges).toHaveLength(3)
    expect(new Set(bucketChanges).size).toBe(3)
    expect(targetFolder(plan, sameSize)).toBe(folders[sizes.indexOf(sharedSize)])
  })

  it.each(['extension', 'date', 'size'] as const)('includes each input ID exactly once for %s rules', strategy => {
    const entries: FileEntry[] = [
      file('top-level', 'notes.txt'),
      file('nested', 'inbox/notes.txt'),
      file('extensionless', 'README'),
      { id: 'inbox', name: 'inbox', ext: '', type: 'folder', size: 0, modifiedAt: '2024-03', relativePath: 'inbox' }
    ]
    const expectedIds = entries.map(entry => entry.id).sort()

    const plan = generateRulesPlan(rootPath, entries, strategy)

    expect(plan.rootPath).toBe(rootPath)
    expect(plan.operations.map(operation => operation.id).sort()).toEqual(expectedIds)
  })
})
