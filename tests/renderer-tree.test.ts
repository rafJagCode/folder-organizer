import { describe, expect, it } from 'vitest'
import type { FileEntry, PlannedOperation } from '@shared/ipc'
import { buildPlanTree, buildScanTree } from '@renderer/lib/tree'

function entry(relativePath: string, type: FileEntry['type'] = 'file'): FileEntry {
  return {
    id: relativePath, name: relativePath.split(/[\\/]/).filter(Boolean).at(-1) ?? relativePath,
    relativePath, type, ext: type === 'file' ? '.txt' : '', size: 12, modifiedAt: '2026-12'
  }
}

function operation(id: string, targetRelativePath: string, action: PlannedOperation['action'] = 'move'): PlannedOperation {
  return { id, sourceRelativePath: `Original/${id}.txt`, targetRelativePath, action, reason: 'Suggested destination' }
}

describe('scan tree', () => {
  it('joins explicit folders to their children and sorts folders first at every level', () => {
    const report = entry('Work/z.txt')
    const notes = entry('Work/a.txt')
    const nested = entry('Work/Nested/report.txt')
    const work = entry('Work', 'folder')
    const empty = entry('Empty', 'folder')
    const rootFile = entry('a.txt')

    expect(buildScanTree([report, nested, notes, rootFile, work, empty])).toMatchObject([
      { kind: 'folder', name: 'Empty', item: empty, children: [] },
      { kind: 'folder', name: 'Work', item: work, children: [
        { kind: 'folder', name: 'Nested', children: [{ kind: 'item', name: 'report.txt', item: nested }] },
        { kind: 'item', name: 'a.txt', item: notes },
        { kind: 'item', name: 'z.txt', item: report }
      ] },
      { kind: 'item', name: 'a.txt', item: rootFile }
    ])
  })

  it('normalizes mixed separators and joins explicitly scanned folders to nested files', () => {
    const report = entry('Work\\Reports/annual.txt')
    const notes = entry('Work/Reports\\notes.txt')
    const reports = entry('./Work\\Reports/', 'folder')
    const work = entry('Work', 'folder')

    expect(buildScanTree([report, notes, reports, work])).toMatchObject([
      { kind: 'folder', item: work, children: [
        { kind: 'folder', item: reports, children: [{ item: report }, { item: notes }] }
      ] }
    ])
  })

  it('preserves literal backslashes in names emitted by the scanner', () => {
    const directory = { ...entry('Work\\Drafts', 'folder'), name: 'Work\\Drafts' }
    const file = { ...entry('Work\\Drafts/notes\\draft.txt'), name: 'notes\\draft.txt' }
    expect(buildScanTree([file, directory])).toMatchObject([
      { kind: 'folder', name: directory.name, item: directory, children: [{ kind: 'item', name: file.name, item: file }] }
    ])
  })
})

describe('plan tree', () => {
  it('groups destination directories with dedicated root and unchanged sections', () => {
    const report = operation('report', 'Work\\Reports/report.txt')
    const notes = operation('notes', 'Work/./a.txt')
    const keep = operation('keep', 'Original/keep.txt', 'keep')
    const root = operation('root', 'root.txt')
    const sameNameAsSection = operation('move', 'Selected folder (root)/move.txt')

    expect(buildPlanTree({ rootPath: 'C:/Work', operations: [root, keep, report, notes, sameNameAsSection] })).toMatchObject([
      { kind: 'folder', name: 'Selected folder (root)', children: [{ kind: 'item', item: sameNameAsSection }] },
      { kind: 'folder', name: 'Work', children: [
        { kind: 'folder', name: 'Reports', children: [{ kind: 'item', name: 'report.txt', item: report }] },
        { kind: 'item', name: 'a.txt', item: notes }
      ] },
      { kind: 'folder', name: 'Selected folder (root)', children: [{ kind: 'item', item: root }] },
      { kind: 'folder', name: 'Unchanged / Keep', children: [
        { kind: 'folder', name: 'Original', children: [{ kind: 'item', item: keep }] }
      ] }
    ])
  })

  it('retains every editable operation with a shared target or a blank draft path', () => {
    const first = operation('first', 'Work/z.txt')
    const second = operation('second', 'Work/z.txt')
    const blank = operation('blank', '')
    const [work, root] = buildPlanTree({ rootPath: 'C:/Work', operations: [first, blank, second] })

    expect(work).toMatchObject({ kind: 'folder', children: [{ item: first }, { item: second }] })
    expect(root).toMatchObject({ kind: 'folder', children: [{ item: blank }] })
    expect(work?.kind === 'folder' && new Set(work.children.map(({ id }) => id)).size).toBe(2)
  })

  it('keeps the active row in place while rendering its current values', () => {
    const before = operation('report', 'Work/report.txt')
    const after = { ...before, targetRelativePath: 'Archives/report.txt' }
    const plan = { rootPath: 'C:/Work', operations: [after] }

    expect(buildPlanTree(plan, before)).toMatchObject([{ name: 'Work', children: [{ item: after }] }])
    expect(buildPlanTree(plan)).toMatchObject([{ name: 'Archives', children: [{ item: after }] }])
  })

  it('retains a folder operation and its children under a single destination branch', () => {
    const archive = operation('archive', 'Archive')
    const duplicate = operation('duplicate', 'Archive')
    const report = operation('report', 'Archive\\Reports/report.txt')
    const notes = operation('notes', 'Archive/notes.txt')
    const keep = { ...operation('keep', 'Archive/notes.txt', 'keep'), sourceRelativePath: 'Archive/notes.txt' }
    const plan = { rootPath: 'C:/Work', operations: [report, archive, notes, duplicate, keep] }
    const entries = new Map([archive, duplicate].map(({ id, sourceRelativePath }) => [id, entry(sourceRelativePath, 'folder')]))
    const [branch, kept] = buildPlanTree(plan, null, entries)

    expect(branch).toMatchObject({ kind: 'folder', name: 'Archive', rows: [{ item: archive }, { item: duplicate }], children: [
      { kind: 'folder', name: 'Reports', children: [{ item: report }] },
      { kind: 'item', item: notes }
    ] })
    expect(kept).toMatchObject({ kind: 'folder', children: [{ name: 'Archive', children: [{ item: keep }] }] })
    if (kept?.kind === 'folder') expect(kept.children[0]?.id).not.toBe(branch?.id)
  })
})
