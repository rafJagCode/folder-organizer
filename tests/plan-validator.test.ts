import { describe, expect, it } from 'vitest'
import { sanitizeRelativePath, validateOrganizationPlan } from '@core/plan-validator'
import type { FileEntry, PlannedOperation, ValidationResult } from '@shared/ipc'

const rootPath = 'C:/Files'
const entries: FileEntry[] = [
  { id: 'notes', name: 'notes.txt', ext: '.txt', type: 'file', size: 32, modifiedAt: '2024-03', relativePath: 'notes.txt' },
  { id: 'photo', name: 'photo.jpg', ext: '.jpg', type: 'file', size: 512, modifiedAt: '2025-11', relativePath: 'photo.jpg' }
]
const move: PlannedOperation = {
  id: 'notes', sourceRelativePath: 'notes.txt', targetRelativePath: 'Documents/notes.txt', action: 'move'
}
const keep: PlannedOperation = {
  id: 'photo', sourceRelativePath: 'photo.jpg', targetRelativePath: 'photo.jpg', action: 'keep'
}

function validate(operations: PlannedOperation[], allowRename = false) {
  return validateOrganizationPlan(rootPath, entries, { rootPath, operations }, allowRename)
}

function expectRejected(result: ValidationResult) {
  expect(result.valid).toBe(false)
  expect(result.errors.length).toBeGreaterThan(0)
  expect(result.sanitizedPlan).toBeNull()
}

describe('sanitizeRelativePath', () => {
  it('normalizes redundant separators and current-directory segments', () => {
    expect(sanitizeRelativePath('Documents//./2024-03\\notes.txt')).toBe('Documents/2024-03/notes.txt')
  })

  it.each(['.', '.. /outside', 'C:outside', 'Docs/NUL.txt', 'Docs/notes.txt\u0000'])(
    'rejects unsafe path %j', path => {
      expect(() => sanitizeRelativePath(path)).toThrow()
    }
  )
})

describe('validateOrganizationPlan', () => {
  it('rejects a plan that omits an input item ID', () => {
    expectRejected(validate([move]))
  })

  it('rejects a plan that repeats an input item ID', () => {
    const duplicate = { ...move, targetRelativePath: 'Text/notes.txt' }

    expectRejected(validate([move, keep, duplicate]))
  })

  it('rejects an unknown item ID even when all input IDs are present', () => {
    const unknown: PlannedOperation = {
      id: 'unknown', sourceRelativePath: 'invented.txt', targetRelativePath: 'Text/invented.txt', action: 'move'
    }

    expectRejected(validate([move, keep, unknown]))
  })

  it('rejects a substituted item ID even when operation count and paths match', () => {
    expectRejected(validate([{ ...move, id: 'unknown' }, keep]))
  })

  it('rejects a replacement source path for a known item ID', () => {
    expectRejected(validate([{ ...move, sourceRelativePath: keep.sourceRelativePath }, keep], true))
  })

  it('rejects a keep operation with a different target path', () => {
    expectRejected(validate([move, { ...keep, targetRelativePath: 'Images/photo.jpg' }]))
  })

  it('rejects a plan for a different root', () => {
    expectRejected(validateOrganizationPlan(rootPath, entries, {
      rootPath: 'C:/Files2', operations: [move, keep]
    }, false))
  })

  it.each([
    '../outside',
    '..\\evil',
    'Documents/../notes.txt',
    '/outside/notes.txt',
    'C:\\Windows\\test',
    '\\\\server\\share\\notes.txt',
    '\\Windows\\notes.txt'
  ])('rejects an unsafe destination %j', targetRelativePath => {
    expectRejected(validate([{ ...move, targetRelativePath }, keep], true))
  })

  it.each(['<', '>', ':', '"', '|', '?', '*'])('rejects the Windows filename character %j', character => {
    expectRejected(validate([{ ...move, targetRelativePath: `Documents/notes${character}.txt` }, keep], true))
  })

  it('rejects an invalid Windows character in an intermediate folder name', () => {
    expectRejected(validate([{ ...move, targetRelativePath: 'Docs?/Drafts/notes.txt' }, keep]))
  })

  it('rejects or flags a filename change when allowRename is false', () => {
    const result = validate([{ ...move, targetRelativePath: 'Documents/draft.txt' }, keep])

    if (result.valid) {
      expect(result.warnings.length).toBeGreaterThan(0)
      expect(result.sanitizedPlan?.operations).toContainEqual(expect.objectContaining({
        id: move.id,
        targetRelativePath: expect.stringMatching(/(^|[/\\])notes\.txt$/)
      }))
    } else {
      expectRejected(result)
    }
  })

  it('allows a valid filename change when allowRename is true', () => {
    const result = validate([{ ...move, targetRelativePath: 'Documents/draft.txt' }, keep], true)

    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.sanitizedPlan?.operations).toContainEqual(expect.objectContaining({
      id: move.id,
      sourceRelativePath: 'notes.txt',
      targetRelativePath: expect.stringMatching(/^Documents[/\\]draft\.txt$/),
      action: 'move'
    }))
  })

  it('accepts a move and a keep operation and sanitizes mixed path separators', () => {
    const result = validate([{ ...move, targetRelativePath: 'Documents\\2024-03/notes.txt' }, keep])

    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.sanitizedPlan?.rootPath).toBe(rootPath)
    expect(result.sanitizedPlan?.operations).toHaveLength(2)
    expect(result.sanitizedPlan?.operations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        ...move,
        targetRelativePath: expect.stringMatching(/^Documents([/\\])2024-03\1notes\.txt$/)
      }),
      expect.objectContaining(keep)
    ]))
  })
})
