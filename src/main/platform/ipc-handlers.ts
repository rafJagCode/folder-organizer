import { dialog, ipcMain } from 'electron'
import { isAbsolute, relative } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { z } from 'zod'
import { generateAiPlan, fetchOpenRouterModels } from '@core/ai-client'
import { executeOrganizationPlan, rollbackOperationManifest } from '@core/executor'
import { validateOrganizationPlan } from '@core/plan-validator'
import { generateRulesPlan } from '@core/rules-engine'
import { scanDirectory } from '@core/scanner'
import { IPC_CHANNELS } from '@shared/constants'
import type { FileEntry, IpcApi, OrganizationPlan, ValidationResult } from '@shared/ipc'
import { IpcArgumentSchemas } from '@shared/schemas'
import { clearApiKey, getApiKey, hasApiKey, saveApiKey } from './secrets'
import { listManifests, loadManifest, loadSettings, saveManifest, saveSettings, updateManifestStatus } from './storage'

type IpcHandlers = {
  [Method in keyof IpcApi]: (...args: Parameters<IpcApi[Method]>) => ReturnType<IpcApi[Method]>
}

const argumentSchemas: { [Method in keyof IpcApi]: z.ZodType<Parameters<IpcApi[Method]>> } = IpcArgumentSchemas

function entriesById(entries: FileEntry[]): Map<string, FileEntry> {
  return new Map(entries.map(entry => [entry.id, entry]))
}

export function registerIpcHandlers(): void {
  let selection: { rootPath: string; scan?: { entries: FileEntry[]; exclusions: string[] } } | undefined
  let pendingFileOperation = Promise.resolve()

  function withFileOperation<T>(operation: () => Promise<T>): Promise<T> {
    const result = pendingFileOperation.then(operation)
    pendingFileOperation = result.then(() => {}, () => {})
    return result
  }

  function selectedFolder(rootPath: string) {
    if (selection && isAbsolute(rootPath) && !relative(selection.rootPath, rootPath)) return selection
  }

  function planEntries(rootPath: string, entries: FileEntry[]): FileEntry[] {
    const scanned = selectedFolder(rootPath)?.scan?.entries
    if (!scanned) throw new Error('Scan the selected folder before generating a plan')
    if (entries.length !== scanned.length || !isDeepStrictEqual(entriesById(entries), entriesById(scanned))) {
      throw new Error('The plan entries do not match the latest scan')
    }
    return scanned
  }

  function validate(plan: OrganizationPlan): ValidationResult {
    const folder = selectedFolder(plan.rootPath)
    if (!folder?.scan) {
      return { valid: false, errors: ['Scan the selected folder before validating a plan'], warnings: [], sanitizedPlan: null }
    }
    // The AI rename setting applies to generation. Manual plan edits can rename items.
    return validateOrganizationPlan(folder.rootPath, folder.scan.entries, plan, true)
  }

  const handlers: IpcHandlers = {
    async selectFolder() {
      const { canceled, filePaths } = await dialog.showOpenDialog({ properties: ['openDirectory'] })
      const rootPath = filePaths[0]
      if (canceled || !rootPath) return null
      if (!selectedFolder(rootPath)) selection = { rootPath }
      return rootPath
    },
    scanDirectory: options => withFileOperation(async () => {
      const folder = selectedFolder(options.rootPath)
      if (!folder) throw new Error('Select the folder before scanning it')
      folder.scan = undefined
      const entries = await scanDirectory({ ...options, rootPath: folder.rootPath })
      folder.scan = { entries, exclusions: options.exclusions }
      return entries
    }),
    async generateRulesPlan(rootPath, entries, strategy) {
      return generateRulesPlan(rootPath, planEntries(rootPath, entries), strategy)
    },
    async generateAiPlan(rootPath, entries, settings) {
      const scanned = planEntries(rootPath, entries)
      const apiKey = await getApiKey()
      try {
        const plan = await generateAiPlan({ rootPath, entries: scanned, settings, apiKey: apiKey ?? undefined })
        if (apiKey && plan.operations.some(operation => operation.targetRelativePath.includes(apiKey))) {
          throw new Error('AI plan generation failed')
        }
        return plan
      } catch (error) {
        if (error instanceof Error && (!apiKey || !error.message.includes(apiKey))) throw error
        throw new Error('AI plan generation failed')
      }
    },
    fetchOpenRouterModels,
    async validatePlan(plan) {
      return validate(plan)
    },
    executePlan: (plan, deleteEmptyFolders) => withFileOperation(async () => {
      const { errors, sanitizedPlan } = validate(plan)
      if (!sanitizedPlan) throw new Error(errors.join('\n'))
      const exclusions = selection?.scan?.exclusions
      if (selection) selection.scan = undefined
      return executeOrganizationPlan({
        rootPath: sanitizedPlan.rootPath, plan: sanitizedPlan, saveManifestFn: saveManifest, deleteEmptyFolders, exclusions
      })
    }),
    undoPlan: manifestId => withFileOperation(async () => {
      const manifest = await loadManifest(manifestId)
      if (!manifest) throw new Error('Operation manifest not found')
      if (manifest.status === 'reverted') return manifest
      if (selection) selection.scan = undefined
      const reverted = await rollbackOperationManifest(manifest)
      if (reverted.status !== manifest.status) await updateManifestStatus(manifestId, reverted.status)
      return reverted
    }),
    getUndoHistory: () => withFileOperation(listManifests),
    getSettings: loadSettings,
    saveSettings,
    setApiKey: saveApiKey,
    hasApiKey,
    clearApiKey
  }

  function register<Method extends keyof IpcApi>(method: Method): void {
    const schema: z.ZodType<Parameters<IpcApi[Method]>> = argumentSchemas[method]
    ipcMain.handle(IPC_CHANNELS[method], (_event, ...args: unknown[]) => {
      const parsed = schema.safeParse(args)
      if (!parsed.success) throw new Error(`Invalid IPC arguments for ${method}`)
      return handlers[method](...parsed.data)
    })
  }

  for (const method of Object.keys(IPC_CHANNELS) as (keyof IpcApi)[]) register(method)
}
