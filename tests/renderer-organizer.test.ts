import { describe, expect, it, vi } from 'vitest'
import type {
  AppSettings, FileEntry, IpcApi, OperationManifest, OrganizationPlan, ValidationResult
} from '@shared/ipc'
import { createOrganizer } from '@renderer/lib/organizer'

const rootPath = 'C:/Work'
const settings: AppSettings = {
  defaultScope: 'recursive', exclusions: ['*.tmp'],
  deleteEmptyFolders: false,
  ai: {
    preset: 'openrouter', baseUrl: 'https://models.example/v1', model: 'test-model',
    allowRename: false, reasoningEffort: 'default'
  }
}
const entries: FileEntry[] = [
  { id: 'one', name: 'one.txt', ext: '.txt', type: 'file', size: 12, modifiedAt: '2026-12', relativePath: 'one.txt' },
  { id: 'two', name: 'two.txt', ext: '.txt', type: 'file', size: 24, modifiedAt: '2026-12', relativePath: 'two.txt' }
]
const plan: OrganizationPlan = {
  rootPath,
  operations: entries.map(({ id, relativePath }) => ({
    id, sourceRelativePath: relativePath, targetRelativePath: `Documents/${relativePath}`, action: 'move'
  }))
}
const manifest: OperationManifest = {
  id: 'test-run', createdAt: '2026-12-18T10:00:00Z', rootPath, status: 'applied', createdDirs: ['Documents'],
  deletedEmptyDirs: [],
  moves: plan.operations.map(({ sourceRelativePath: from, targetRelativePath: to }) => ({ from, to }))
}

function valid(sanitizedPlan: OrganizationPlan): ValidationResult {
  return { valid: true, errors: [], warnings: [], sanitizedPlan }
}

function pendingValidation() {
  let resolve!: (result: ValidationResult) => void
  const promise = new Promise<ValidationResult>((complete) => { resolve = complete })
  return { promise, resolve }
}

function mockApi() {
  return {
    getSettings: vi.fn<IpcApi['getSettings']>().mockResolvedValue(settings),
    hasApiKey: vi.fn<IpcApi['hasApiKey']>().mockResolvedValue(true),
    getUndoHistory: vi.fn<IpcApi['getUndoHistory']>().mockResolvedValue([manifest]),
    selectFolder: vi.fn<IpcApi['selectFolder']>().mockResolvedValue(rootPath),
    scanDirectory: vi.fn<IpcApi['scanDirectory']>().mockResolvedValue(entries),
    generateRulesPlan: vi.fn<IpcApi['generateRulesPlan']>().mockResolvedValue(plan),
    generateAiPlan: vi.fn<IpcApi['generateAiPlan']>().mockResolvedValue(plan),
    validatePlan: vi.fn<IpcApi['validatePlan']>().mockImplementation(async (draft) => valid(draft)),
    executePlan: vi.fn<IpcApi['executePlan']>().mockResolvedValue(manifest),
    undoPlan: vi.fn<IpcApi['undoPlan']>().mockResolvedValue({ ...manifest, status: 'reverted' }),
    fetchOpenRouterModels: vi.fn<IpcApi['fetchOpenRouterModels']>().mockResolvedValue([{ id: 'test-model', name: 'Test' }]),
    setApiKey: vi.fn<IpcApi['setApiKey']>().mockResolvedValue(undefined),
    clearApiKey: vi.fn<IpcApi['clearApiKey']>().mockResolvedValue(undefined),
    saveSettings: vi.fn<IpcApi['saveSettings']>().mockResolvedValue(undefined)
  } satisfies IpcApi
}

async function scannedFolder() {
  const api = mockApi()
  const organizer = createOrganizer(() => api)
  await organizer.initialize()
  await organizer.selectFolder()
  await organizer.scanFolder()
  return { api, organizer }
}

describe('renderer IPC workflow', () => {
  it('hydrates settings, key status, and history without scanning a placeholder folder', async () => {
    const api = mockApi()
    const organizer = createOrganizer(() => api)
    await Promise.all([organizer.initialize(), organizer.initialize()])

    expect(api.getSettings).toHaveBeenCalledTimes(1)
    expect(api.hasApiKey).toHaveBeenCalledTimes(1)
    expect(api.getUndoHistory).toHaveBeenCalledTimes(1)
    expect(api.scanDirectory).not.toHaveBeenCalled()
    expect(organizer.getSnapshot()).toMatchObject({
      settings, hasSavedKey: true, history: [manifest], options: { rootPath: '', scope: 'recursive', exclusions: ['*.tmp'] }
    })
  })

  it('keeps independent startup results when the key status and saved settings fail to load', async () => {
    const api = mockApi()
    api.getSettings.mockRejectedValueOnce(new Error('Invalid settings'))
    api.hasApiKey.mockRejectedValueOnce(new Error('Could not decrypt the saved API key'))
    const organizer = createOrganizer(() => api)
    await organizer.initialize()

    expect(organizer.getSnapshot()).toMatchObject({
      busy: null, hasSavedKey: null, history: [manifest],
      error: { title: 'Could not load saved settings', detail: 'Invalid settings' },
      keyError: { title: 'Could not check the saved API key', detail: 'Could not decrypt the saved API key' }
    })
  })

  it('uses the scanned inputs for rules and passes the current unsaved rename setting to AI', async () => {
    const { api, organizer } = await scannedFolder()
    expect(api.scanDirectory).toHaveBeenCalledWith({ rootPath, scope: 'recursive', exclusions: ['*.tmp'] })
    organizer.setStrategy('size')
    await organizer.generatePlan('rules')
    expect(api.generateRulesPlan).toHaveBeenCalledWith(rootPath, entries, 'size')
    organizer.setAllowRename(true)
    await organizer.generatePlan('ai')
    expect(api.generateAiPlan).toHaveBeenCalledWith(rootPath, entries, { ...settings.ai, allowRename: true })
    expect(api.saveSettings).not.toHaveBeenCalled()

    organizer.setScanOptions({ rootPath, scope: 'files-only', exclusions: [] })
    await organizer.generatePlan('rules')
    expect(api.generateRulesPlan).toHaveBeenCalledTimes(1)
    expect(organizer.getSnapshot().plan).toBeNull()
  })

  it('blocks Apply while edits are awaiting validation and ignores an older response', async () => {
    const { api, organizer } = await scannedFolder()
    await organizer.generatePlan('rules')
    expect(api.validatePlan).toHaveBeenCalledWith(plan)

    const older = pendingValidation()
    const latest = pendingValidation()
    api.validatePlan.mockReturnValueOnce(older.promise).mockReturnValueOnce(latest.promise)
    const oldEdit = organizer.editOperation({ ...plan.operations[0], targetRelativePath: 'Other/one.txt' })
    const newEdit = organizer.editOperation({ ...plan.operations[0], targetRelativePath: '../one.txt' })
    await organizer.applyPlan()
    expect(api.executePlan).not.toHaveBeenCalled()

    const invalid = { valid: false, errors: ['Path escapes root'], warnings: [], sanitizedPlan: null }
    latest.resolve(invalid)
    await newEdit
    older.resolve(valid(plan))
    await oldEdit
    expect(organizer.getSnapshot().plan?.review).toEqual({ status: 'checked', result: invalid })
    await organizer.applyPlan()
    expect(api.executePlan).not.toHaveBeenCalled()
  })

  it('clears an AI preview after reasoning effort changes and uses the new effort for generation', async () => {
    const { api, organizer } = await scannedFolder()
    await organizer.generatePlan('ai')
    expect(organizer.getSnapshot().plan?.mode).toBe('ai')

    const next: AppSettings = { ...settings, ai: { ...settings.ai, reasoningEffort: 'xhigh' } }
    await expect(organizer.saveSettings(next)).resolves.toBe(true)
    expect(organizer.getSnapshot().plan).toBeNull()

    await organizer.generatePlan('ai')
    expect(api.generateAiPlan).toHaveBeenLastCalledWith(rootPath, entries, next.ai)
  })

  it('blocks Apply when validation rejects and revalidates Reset Changes', async () => {
    const { api, organizer } = await scannedFolder()
    await organizer.generatePlan('rules')
    api.validatePlan.mockRejectedValueOnce(new Error('Connection interrupted'))
    await organizer.editOperation({ ...plan.operations[0], targetRelativePath: 'Other/one.txt' })

    expect(organizer.getSnapshot().plan?.review).toEqual({
      status: 'failed', error: { title: 'Could not validate the plan', detail: 'Connection interrupted' }
    })
    await organizer.applyPlan()
    expect(api.executePlan).not.toHaveBeenCalled()
    await organizer.resetEdits()
    expect(api.validatePlan).toHaveBeenLastCalledWith(plan)
    expect(organizer.getSnapshot().plan?.review).toEqual({ status: 'checked', result: valid(plan) })
  })

  it('normalizes Keep edits and applies only the latest sanitized plan before reloading history', async () => {
    const { api, organizer } = await scannedFolder()
    await organizer.generatePlan('rules')
    const keep = { ...plan.operations[0], action: 'keep' as const }
    const sanitized = {
      ...plan, operations: [{ ...keep, targetRelativePath: keep.sourceRelativePath }, {
        ...plan.operations[1], targetRelativePath: 'Reports/two.txt'
      }]
    }
    api.validatePlan.mockResolvedValueOnce(valid(sanitized))
    await organizer.editOperation(keep)
    expect(api.validatePlan).toHaveBeenLastCalledWith({
      ...plan, operations: [{ ...keep, targetRelativePath: keep.sourceRelativePath }, plan.operations[1]]
    })

    api.executePlan.mockResolvedValueOnce({ ...manifest, moves: [{ from: 'two.txt', to: 'Reports/two.txt' }] })
    await organizer.applyPlan()
    expect(api.executePlan).toHaveBeenCalledWith(sanitized, false)
    expect(api.getUndoHistory).toHaveBeenCalledTimes(2)
    expect(organizer.getSnapshot()).toMatchObject({ scan: null, plan: null, applied: { expectedMoves: 1 } })
  })

  it('can apply cleanup with a valid plan that has no moves', async () => {
    const { api, organizer } = await scannedFolder()
    const keepPlan: OrganizationPlan = {
      ...plan,
      operations: plan.operations.map(operation => ({
        ...operation, action: 'keep', targetRelativePath: operation.sourceRelativePath
      }))
    }
    api.generateRulesPlan.mockResolvedValueOnce(keepPlan)
    await organizer.generatePlan('rules')
    await organizer.applyPlan()
    expect(api.executePlan).not.toHaveBeenCalled()

    api.executePlan.mockResolvedValueOnce({ ...manifest, moves: [], createdDirs: [], deletedEmptyDirs: ['Empty'] })
    await organizer.applyPlan(true)

    expect(api.executePlan).toHaveBeenCalledWith(keepPlan, true)
    expect(organizer.getSnapshot().applied).toMatchObject({ expectedMoves: 0, manifest: { deletedEmptyDirs: ['Empty'] } })
  })

  it('clears stale scans and reloads history even if execution rejects after starting', async () => {
    const { api, organizer } = await scannedFolder()
    await organizer.generatePlan('rules')
    api.executePlan.mockRejectedValueOnce(new Error('File is unavailable'))

    await organizer.applyPlan()
    expect(api.getUndoHistory).toHaveBeenCalledTimes(2)
    expect(organizer.getSnapshot()).toMatchObject({
      scan: null, plan: null, applied: null, error: { title: 'Could not apply changes', detail: 'File is unavailable' }
    })
  })

  it('reloads history on Undo and distinguishes a blocked rollback from a reverted run', async () => {
    const { api, organizer } = await scannedFolder()
    api.undoPlan.mockResolvedValueOnce(manifest)
    await organizer.undoPlan(manifest.id)
    expect(api.undoPlan).toHaveBeenCalledWith(manifest.id)
    expect(api.getUndoHistory).toHaveBeenCalledTimes(2)
    expect(organizer.getSnapshot()).toMatchObject({ scan: null, undone: null, undoError: { title: 'Undo is incomplete' } })

    const reverted = { ...manifest, status: 'reverted' as const }
    api.getUndoHistory.mockResolvedValueOnce([reverted])
    await organizer.undoPlan(manifest.id)
    expect(api.getUndoHistory).toHaveBeenCalledTimes(3)
    expect(organizer.getSnapshot()).toMatchObject({ history: [reverted], undone: reverted })
  })

  it('fetches models for the draft URL, saves settings, and refreshes the key status after each write', async () => {
    const api = mockApi()
    const organizer = createOrganizer(() => api)
    await organizer.initialize()
    const baseUrl = 'https://draft.example/v1'
    await organizer.fetchModels(baseUrl)
    expect(api.fetchOpenRouterModels).toHaveBeenCalledWith(baseUrl)
    const next = { ...settings, ai: { ...settings.ai, baseUrl } }
    await expect(organizer.saveSettings(next)).resolves.toBe(true)
    expect(api.saveSettings).toHaveBeenCalledWith(next)
    expect(organizer.getSnapshot().settings).toEqual(next)
    await expect(organizer.setApiKey('test-secret')).resolves.toBe(true)
    expect(api.setApiKey).toHaveBeenCalledWith('test-secret')
    expect(organizer.getSnapshot().hasSavedKey).toBe(true)
    api.hasApiKey.mockResolvedValueOnce(false)
    await expect(organizer.clearApiKey()).resolves.toBe(true)
    expect(api.clearApiKey).toHaveBeenCalledTimes(1)
    expect(api.hasApiKey).toHaveBeenCalledTimes(3)
    expect(organizer.getSnapshot().hasSavedKey).toBe(false)
  })
})
