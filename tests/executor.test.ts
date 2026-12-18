import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { executeOrganizationPlan, resolveNameCollision, rollbackOperationManifest } from '@core/executor'
import type { OperationManifest, OrganizationPlan } from '@shared/ipc'
import { OperationManifestSchema } from '@shared/schemas'

const portablePath = (path: string) => path.replaceAll('\\', '/')

describe('resolveNameCollision', () => {
  it.each([
    { existing: [], expected: 'Reports/annual.v2.pdf' },
    { existing: ['Reports/annual.v2.pdf'], expected: 'Reports/annual.v2_1.pdf' },
    { existing: ['Reports/annual.v2.pdf', 'Reports/annual.v2_1.pdf'], expected: 'Reports/annual.v2_2.pdf' }
  ])('chooses $expected given the occupied paths $existing', ({ existing, expected }) => {
    const target = resolveNameCollision(new Set(existing), 'Reports/annual.v2.pdf')

    expect(portablePath(target)).toBe(expected)
  })
})

describe('executor filesystem operations', () => {
  let tempPath: string
  let rootPath: string
  let manifestPath: string

  beforeEach(async () => {
    tempPath = await mkdtemp(join(tmpdir(), 'folder-organizer-executor-'))
    rootPath = join(tempPath, 'organized')
    manifestPath = join(tempPath, 'manifest.json')
    await mkdir(rootPath)
  })

  afterEach(async () => {
    if (tempPath) await rm(tempPath, { recursive: true, force: true })
  })

  async function saveManifest(manifest: OperationManifest) {
    await writeFile(manifestPath, JSON.stringify(manifest), 'utf8')
  }

  describe('executeOrganizationPlan', () => {
    it('persists the rollback manifest before moving or renaming files into new subdirectories', async () => {
      const source = 'Inbox/draft.txt'
      const target = 'Documents/Reports/final.txt'
      const keep = 'README.md'
      await mkdir(join(rootPath, 'Inbox'))
      await writeFile(join(rootPath, source), 'draft content')
      await writeFile(join(rootPath, keep), 'keep content')
      const plan: OrganizationPlan = {
        rootPath,
        operations: [
          { id: 'draft', sourceRelativePath: source, targetRelativePath: target, action: 'move' },
          { id: 'readme', sourceRelativePath: keep, targetRelativePath: keep, action: 'keep' }
        ]
      }
      const saveManifestFn = vi.fn(saveManifest).mockImplementationOnce(async manifest => {
        await saveManifest(manifest)
        const persisted = OperationManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')))
        expect(persisted).toMatchObject({ rootPath, status: 'applied' })
        expect(persisted.moves.map(({ from, to }) => [portablePath(from), portablePath(to)])).toEqual([[source, target]])
        expect(persisted.createdDirs.map(portablePath).sort()).toEqual(['Documents', 'Documents/Reports'])
        await expect(readFile(join(rootPath, source), 'utf8')).resolves.toBe('draft content')
        await expect(stat(join(rootPath, target))).rejects.toMatchObject({ code: 'ENOENT' })
      })

      const manifest = await executeOrganizationPlan({ rootPath, plan, saveManifestFn })

      expect(saveManifestFn).toHaveBeenCalled()
      const persisted = OperationManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')))
      expect(persisted).toEqual(manifest)
      await expect(readFile(join(rootPath, target), 'utf8')).resolves.toBe('draft content')
      await expect(stat(join(rootPath, source))).rejects.toMatchObject({ code: 'ENOENT' })
      await expect(readFile(join(rootPath, keep), 'utf8')).resolves.toBe('keep content')
    })

    it('leaves the source in place if persisting the manifest fails', async () => {
      const source = 'draft.txt'
      const target = 'Documents/draft.txt'
      await writeFile(join(rootPath, source), 'draft content')
      const plan: OrganizationPlan = {
        rootPath,
        operations: [{ id: 'draft', sourceRelativePath: source, targetRelativePath: target, action: 'move' }]
      }
      const saveManifestFn = vi.fn<(manifest: OperationManifest) => Promise<void>>()
        .mockRejectedValue(new Error('Manifest write failed'))

      await expect(executeOrganizationPlan({ rootPath, plan, saveManifestFn })).rejects.toThrow()

      expect(saveManifestFn).toHaveBeenCalled()
      await expect(readFile(join(rootPath, source), 'utf8')).resolves.toBe('draft content')
      await expect(stat(join(rootPath, target))).rejects.toMatchObject({ code: 'ENOENT' })
    })

    it('resolves both existing-file and same-plan collisions and records the actual destinations', async () => {
      const target = 'Reports/annual.pdf'
      const sources = ['first.pdf', 'second.pdf']
      await mkdir(join(rootPath, 'Reports'))
      await writeFile(join(rootPath, target), 'existing content')
      await Promise.all(sources.map(source => writeFile(join(rootPath, source), source)))
      const plan: OrganizationPlan = {
        rootPath,
        operations: sources.map(source => ({
          id: source, sourceRelativePath: source, targetRelativePath: target, action: 'move'
        }))
      }

      await executeOrganizationPlan({ rootPath, plan, saveManifestFn: saveManifest })

      const persisted = OperationManifestSchema.parse(JSON.parse(await readFile(manifestPath, 'utf8')))
      expect(persisted.moves.map(({ from }) => portablePath(from)).sort()).toEqual(sources)
      expect(persisted.moves.map(({ to }) => portablePath(to)).sort()).toEqual([
        'Reports/annual_1.pdf', 'Reports/annual_2.pdf'
      ])
      for (const { from, to } of persisted.moves) {
        await expect(readFile(join(rootPath, to), 'utf8')).resolves.toBe(from)
        await expect(stat(join(rootPath, from))).rejects.toMatchObject({ code: 'ENOENT' })
      }
      await expect(readFile(join(rootPath, target), 'utf8')).resolves.toBe('existing content')
    })
  })

  describe('rollbackOperationManifest', () => {
    it('restores original paths and names, removes empty created directories, and marks the manifest reverted', async () => {
      await mkdir(join(rootPath, 'Inbox'))
      await mkdir(join(rootPath, 'Documents/Reports'), { recursive: true })
      await mkdir(join(rootPath, 'Existing'))
      await mkdir(join(rootPath, 'Shared'))
      await writeFile(join(rootPath, 'Documents/Reports/final_1.txt'), 'draft content')
      await writeFile(join(rootPath, 'Existing/notes.txt'), 'notes content')
      await writeFile(join(rootPath, 'Shared/added-later.txt'), 'unrelated content')
      const manifest: OperationManifest = {
        id: 'test-operation',
        createdAt: '2025-03-04T12:00:00.000Z',
        rootPath,
        moves: [
          { from: 'Inbox/draft.txt', to: 'Documents/Reports/final_1.txt' },
          { from: 'notes.txt', to: 'Existing/notes.txt' }
        ],
        createdDirs: ['Documents', 'Documents/Reports', 'Shared'],
        status: 'applied'
      }

      const reverted = await rollbackOperationManifest(manifest)

      expect(reverted).toEqual({ ...manifest, status: 'reverted' })
      await expect(readFile(join(rootPath, 'Inbox/draft.txt'), 'utf8')).resolves.toBe('draft content')
      await expect(readFile(join(rootPath, 'notes.txt'), 'utf8')).resolves.toBe('notes content')
      await expect(stat(join(rootPath, 'Documents'))).rejects.toMatchObject({ code: 'ENOENT' })
      await expect(readdir(join(rootPath, 'Existing'))).resolves.toEqual([])
      await expect(readFile(join(rootPath, 'Shared/added-later.txt'), 'utf8')).resolves.toBe('unrelated content')
    })
  })
})
