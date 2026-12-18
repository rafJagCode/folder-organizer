import { describe, expect, it } from 'vitest'
import { OperationManifestSchema } from '@shared/schemas'
import { createSampleManifest, revertSampleManifest, reviewSamplePlan } from '@renderer/mock/planPreview'
import { SAMPLE_FOLDERS, SAMPLE_HISTORY, SAMPLE_SETTINGS, generateSampleAiPlan, scanSampleFolder } from '@renderer/mock/sampleData'

const rootPath = SAMPLE_FOLDERS[0]
const entries = scanSampleFolder({ rootPath, scope: 'recursive', exclusions: SAMPLE_SETTINGS.exclusions })
const original = generateSampleAiPlan(rootPath, entries, false)
const createdAt = '2026-12-18T10:00:00Z'

describe('sample plan review', () => {
  it('updates the counts and preserves parity when a destination and action are edited', () => {
    const plan = {
      ...original,
      operations: original.operations.map((operation) => {
        if (operation.id === 'project-brief.pdf') {
          return { ...operation, targetRelativePath: 'Receipts\\Reports/Final brief.pdf' }
        }
        if (operation.id === 'roadmap.docx') return { ...operation, action: 'keep' as const }
        return operation
      })
    }
    const review = reviewSamplePlan(rootPath, entries, plan)

    expect(review).toMatchObject({ moveCount: 6, keepCount: 3, destinationCount: 5 })
    expect(review.validation).toMatchObject({ valid: true, errors: [], warnings: [] })
    expect(review.validation.sanitizedPlan?.operations.map(({ id }) => id)).toEqual(entries.map(({ id }) => id))
    expect(review.validation.sanitizedPlan?.operations).toContainEqual(expect.objectContaining({
      id: 'roadmap.docx', action: 'keep', targetRelativePath: 'roadmap.docx'
    }))

    const manifest = createSampleManifest(review, entries, 'sample-test', createdAt)
    expect(OperationManifestSchema.parse(manifest)).toMatchObject({
      id: 'sample-test', rootPath, createdAt, status: 'applied',
      createdDirs: expect.arrayContaining(['Receipts/Reports']),
      moves: expect.arrayContaining([{ from: 'project-brief.pdf', to: 'Receipts/Reports/Final brief.pdf' }])
    })
    expect(manifest?.createdDirs).not.toContain('Receipts')
    expect(manifest?.moves).toHaveLength(6)
  })

  it('rejects duplicate, missing, and unknown IDs even at the expected operation count', () => {
    const [first, second, ...rest] = original.operations
    const plan = { ...original, operations: [first, first, { ...second, id: 'unknown' }, ...rest.slice(1)] }
    const review = reviewSamplePlan(rootPath, entries, plan)

    expect(review.validation).toMatchObject({ valid: false, sanitizedPlan: null })
    expect(review.validation.errors).toEqual(expect.arrayContaining([
      expect.stringMatching(/more than once/i), expect.stringMatching(/missing/i), expect.stringMatching(/unknown/i)
    ]))
    expect(createSampleManifest(review, entries, 'sample-test', createdAt)).toBeNull()
  })

  it.each(['', '../outside.pdf', 'C:\\outside.pdf', '\\\\server\\share.pdf', 'Reports/bad?.pdf', 'Reports/NUL.txt', 'Reports/file.pdf/'])(
    'flags the row and blocks unsafe destination %j', (targetRelativePath) => {
      const [first, ...rest] = original.operations
      const review = reviewSamplePlan(rootPath, entries, {
        ...original, operations: [{ ...first, targetRelativePath }, ...rest]
      })

      expect(review.invalidTargetIds.has(first.id)).toBe(true)
      expect(review.validation).toMatchObject({ valid: false, sanitizedPlan: null })
    }
  )

  it('finds case-insensitive conflicts between edited destinations', () => {
    const [first, second, ...rest] = original.operations
    const review = reviewSamplePlan(rootPath, entries, {
      ...original, operations: [first, { ...second, targetRelativePath: first.targetRelativePath.toUpperCase() }, ...rest]
    })

    expect(review.validation.valid).toBe(false)
    expect(review.invalidTargetIds).toEqual(new Set([first.id, second.id]))
  })

  it('warns when a move leaves a file in place and omits that move from the manifest', () => {
    const [first, ...rest] = original.operations
    const review = reviewSamplePlan(rootPath, entries, {
      ...original, operations: [{ ...first, targetRelativePath: first.sourceRelativePath }, ...rest]
    })

    expect(review.validation.valid).toBe(true)
    expect(review.validation.warnings).toHaveLength(1)
    expect(review.moveCount).toBe(6)
    expect(createSampleManifest(review, entries, 'sample-test', createdAt)?.moves).not.toContainEqual(
      expect.objectContaining({ from: first.sourceRelativePath })
    )
  })

  it('keeps the complete plan when all items are kept and skips making a history entry', () => {
    const review = reviewSamplePlan(rootPath, entries, {
      ...original, operations: original.operations.map((operation) => ({ ...operation, action: 'keep' }))
    })

    expect(review).toMatchObject({ moveCount: 0, keepCount: entries.length, destinationCount: 0 })
    expect(review.validation.valid).toBe(true)
    expect(createSampleManifest(review, entries, 'sample-test', createdAt)).toBeNull()
  })
})

describe('sample undo history', () => {
  it('reverts only the selected run and preserves its recorded moves', () => {
    const [applied, reverted] = SAMPLE_HISTORY
    const history = revertSampleManifest(SAMPLE_HISTORY, applied.id)

    expect(history).toEqual([{ ...applied, status: 'reverted' }, reverted])
    expect(SAMPLE_HISTORY[0].status).toBe('applied')
    expect(revertSampleManifest(history, applied.id)).toBe(history)
    expect(revertSampleManifest(history, 'unknown')).toBe(history)
  })
})
