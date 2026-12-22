import { describe, expect, it } from 'vitest'
import { DEFAULT_EXCLUSIONS, IPC_CHANNELS } from '@shared/constants'
import {
  AiPlanResponseSchema,
  AppSettingsSchema,
  FileEntrySchema,
  IpcArgumentSchemas,
  OpenRouterModelSchema,
  OperationManifestSchema,
  OrganizationPlanSchema,
  RuleStrategySchema,
  ScanOptionsSchema,
  ValidationResultSchema
} from '@shared/schemas'

const rootPath = 'C:/Files'
const plan = {
  rootPath,
  operations: [
    { id: '1', sourceRelativePath: 'notes.txt', targetRelativePath: 'Text/notes.txt', action: 'move' },
    { id: '2', sourceRelativePath: 'Photos', targetRelativePath: 'Photos', action: 'keep', reason: 'Reviewed' }
  ]
}

describe('shared contracts', () => {
  it('defines the default exclusions and a unique IPC channel for each operation', () => {
    expect(DEFAULT_EXCLUSIONS).toEqual([
      'desktop.ini', 'thumbs.db', '.DS_Store', '.git', 'node_modules', '$RECYCLE.BIN', 'System Volume Information'
    ])
    const channels = Object.values(IPC_CHANNELS)
    expect(channels).toHaveLength(14)
    expect(new Set(channels).size).toBe(channels.length)
  })

  it('accepts each scan scope and rule strategy', () => {
    for (const scope of ['files-only', 'files-and-folders', 'recursive']) {
      const options = { rootPath, scope, exclusions: ['desktop.ini'] }
      expect(ScanOptionsSchema.parse(options)).toEqual(options)
    }
    expect(ScanOptionsSchema.safeParse({ rootPath, scope: 'all', exclusions: [] }).success).toBe(false)
    expect(ScanOptionsSchema.safeParse({ rootPath, scope: 'recursive', exclusions: [2] }).success).toBe(false)
    expect(RuleStrategySchema.options).toEqual(['extension', 'date', 'size'])
  })

  it('accepts extensionless entries and requires a valid year and month', () => {
    const entry = {
      id: '2', name: 'Photos', ext: '', type: 'folder', size: 0,
      modifiedAt: '2026-12', relativePath: 'Photos'
    }
    expect(FileEntrySchema.parse(entry)).toEqual(entry)
    const file = { ...entry, name: 'notes.txt', ext: '.txt', type: 'file', size: 3, relativePath: 'notes.txt' }
    expect(FileEntrySchema.parse(file)).toEqual(file)
    for (const modifiedAt of ['2026-1', '2026-00', '2026-13', '2026-12-01']) {
      expect(FileEntrySchema.safeParse({ ...entry, modifiedAt }).success).toBe(false)
    }
  })

  it('excludes raw API keys from parsed settings at both levels', () => {
    const settings = { defaultScope: 'files-only', exclusions: [] }
    for (const preset of ['openrouter', 'lmstudio', 'custom']) {
      const ai = { preset, baseUrl: 'http://localhost:1234/v1', model: 'test-model', allowRename: false }
      expect(AppSettingsSchema.parse({ ...settings, apiKey: 'example', ai: { ...ai, apiKey: 'example' } }))
        .toEqual({ ...settings, deleteEmptyFolders: false, ai: { ...ai, reasoningEffort: 'default' } })
    }
  })

  it('accepts OpenRouter models and AI plans with or without renames', () => {
    const model = { id: 'provider/model', name: 'Test Model' }
    expect(OpenRouterModelSchema.parse(model)).toEqual(model)
    const response = {
      items: [{ id: '1', targetFolder: 'Text', newName: 'draft.txt' }, { id: '2', targetFolder: '' }]
    }
    expect(AiPlanResponseSchema.parse(response)).toEqual(response)
    expect(AiPlanResponseSchema.safeParse({ items: [{ id: '1', targetFolder: 'Text', newName: 2 }] }).success)
      .toBe(false)
  })

  it('accepts move and keep operations and represents a missing sanitized plan as null', () => {
    expect(OrganizationPlanSchema.parse(plan)).toEqual(plan)
    expect(OrganizationPlanSchema.safeParse({ ...plan, operations: [{ ...plan.operations[0], action: 'delete' }] })
      .success).toBe(false)
    const success = { valid: true, errors: [], warnings: ['Renamed'], sanitizedPlan: plan }
    const failure = { valid: false, errors: ['Invalid plan'], warnings: [], sanitizedPlan: null }
    expect(ValidationResultSchema.parse(success)).toEqual(success)
    expect(ValidationResultSchema.parse(failure)).toEqual(failure)
  })

  it('accepts applied and reverted rollback manifests', () => {
    const manifest = {
      id: 'operation-1', createdAt: '2026-12-18T12:00:00.000Z', rootPath,
      moves: [{ from: 'notes.txt', to: 'Text/notes.txt' }], createdDirs: ['Text']
    }
    for (const status of ['applied', 'reverted']) {
      expect(OperationManifestSchema.parse({ ...manifest, status })).toEqual({ ...manifest, deletedEmptyDirs: [], status })
    }
    expect(OperationManifestSchema.safeParse({ ...manifest, status: 'pending' }).success).toBe(false)
  })

  it('defaults cleanup to off and validates the Apply option separately from the plan', () => {
    expect(IpcArgumentSchemas.executePlan.parse([plan])).toEqual([plan, false])
    expect(IpcArgumentSchemas.executePlan.parse([plan, true])).toEqual([plan, true])
    expect(IpcArgumentSchemas.executePlan.safeParse([plan, 'true']).success).toBe(false)
  })
})
