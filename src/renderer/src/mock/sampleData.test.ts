import { describe, expect, it } from 'vitest'
import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import {
  AppSettingsSchema,
  FileEntrySchema,
  OpenRouterModelSchema,
  OperationManifestSchema,
  OrganizationPlanSchema
} from '@shared/schemas'
import {
  SAMPLE_FILES,
  SAMPLE_FOLDERS,
  SAMPLE_HISTORY,
  SAMPLE_MODELS,
  SAMPLE_PLAN,
  SAMPLE_SETTINGS,
  scanSampleFolder
} from './sampleData'

const options = {
  rootPath: SAMPLE_PLAN.rootPath,
  scope: SAMPLE_SETTINGS.defaultScope,
  exclusions: SAMPLE_SETTINGS.exclusions
}

describe('renderer sample data', () => {
  it('populates fixtures that conform to the shared schemas', () => {
    expect(SAMPLE_FOLDERS).toContain(SAMPLE_PLAN.rootPath)
    expect(FileEntrySchema.array().nonempty().safeParse(SAMPLE_FILES).success).toBe(true)
    expect(OperationManifestSchema.array().nonempty().safeParse(SAMPLE_HISTORY).success).toBe(true)
    expect(OpenRouterModelSchema.array().nonempty().safeParse(SAMPLE_MODELS).success).toBe(true)
    expect(OrganizationPlanSchema.safeParse(SAMPLE_PLAN).success).toBe(true)
    expect(AppSettingsSchema.safeParse(SAMPLE_SETTINGS).success).toBe(true)
    expect(SAMPLE_SETTINGS.exclusions).toEqual(DEFAULT_EXCLUSIONS)
    expect(SAMPLE_SETTINGS.defaultScope).toBe('files-only')
  })

  it('includes exactly one plan operation for each item in the default scan', () => {
    const scanIds = scanSampleFolder(options).map(({ id }) => id).sort()
    expect(scanIds.length).toBeGreaterThan(0)
    expect(SAMPLE_PLAN.operations.map(({ id }) => id).sort()).toEqual(scanIds)
  })

  it('changes results by scope and skips excluded names and their descendants', () => {
    const files = scanSampleFolder(options)
    const topLevel = scanSampleFolder({ ...options, scope: 'files-and-folders' })
    const recursive = scanSampleFolder({ ...options, scope: 'recursive' })

    expect(files.every(({ type }) => type === 'file')).toBe(true)
    expect(topLevel.some(({ type }) => type === 'folder')).toBe(true)
    expect(topLevel.every(({ relativePath }) => !relativePath.includes('/'))).toBe(true)
    expect(recursive.some(({ relativePath }) => relativePath.startsWith('Receipts/'))).toBe(true)
    expect(recursive.some(({ name }) => name === 'desktop.ini')).toBe(false)
    const filtered = scanSampleFolder({ ...options, scope: 'recursive', exclusions: ['RECEIPTS', '*.pdf'] })
    expect(filtered.some(({ relativePath }) => relativePath.startsWith('Receipts'))).toBe(false)
    expect(filtered.some(({ ext }) => ext === '.pdf')).toBe(false)
    expect(filtered.some(({ name }) => name === 'desktop.ini')).toBe(true)
  })
})
