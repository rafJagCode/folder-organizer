import { z } from 'zod'
import type { IpcApi } from './ipc'

export const ScanScopeSchema = z.enum(['files-only', 'files-and-folders', 'recursive'])

export const ScanOptionsSchema = z.object({
  rootPath: z.string(),
  scope: ScanScopeSchema,
  exclusions: z.array(z.string())
})

export const FileEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  ext: z.string(),
  type: z.enum(['file', 'folder']),
  size: z.number(),
  modifiedAt: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  relativePath: z.string()
})

export const RuleStrategySchema = z.enum(['extension', 'date', 'size'])

export const ReasoningEffortSchema = z.enum(['default', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])

export const AiSettingsSchema = z.object({
  preset: z.enum(['openrouter', 'lmstudio', 'custom']),
  baseUrl: z.url({ protocol: /^https?$/ }),
  model: z.string(),
  allowRename: z.boolean(),
  reasoningEffort: ReasoningEffortSchema.default('default')
})

export const AppSettingsSchema = z.object({
  defaultScope: ScanScopeSchema,
  exclusions: z.array(z.string()),
  deleteEmptyFolders: z.boolean().default(false),
  ai: AiSettingsSchema
})

export const OpenRouterModelSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().optional(),
  contextLength: z.number().optional(),
  provider: z.string().optional(),
  supportsReasoning: z.boolean().optional(),
  supportedEfforts: z.array(z.string()).optional()
})

export const OpenRouterModelsResponseSchema = z.object({
  data: z.array(OpenRouterModelSchema.pick({ id: true, name: true }).extend({
    description: z.string().nullish(),
    context_length: z.number().nullish(),
    supported_parameters: z.array(z.string()).nullish(),
    reasoning: z.object({ supported_efforts: z.array(z.string()).nullish() }).nullish()
  }))
})

export const ChatCompletionsResponseSchema = z.object({
  choices: z.tuple([z.object({
    message: z.object({ content: z.string() })
  })]).rest(z.unknown())
})

export const AiPlanItemSchema = z.object({
  id: z.string(),
  targetFolder: z.string(),
  newName: z.string().optional()
})

export const AiPlanResponseSchema = z.object({
  items: z.array(AiPlanItemSchema)
})

const aiMoveItemSchema = AiPlanItemSchema.omit({ newName: true }).strict()

export const AiMoveResponseSchema = z.strictObject({
  items: z.array(aiMoveItemSchema)
})

export const AiRenameResponseSchema = z.strictObject({
  items: z.array(aiMoveItemSchema.extend({ newName: z.string().nullish() }))
})

export const PlannedOperationSchema = z.object({
  id: z.string(),
  sourceRelativePath: z.string(),
  targetRelativePath: z.string(),
  action: z.enum(['move', 'keep']),
  reason: z.string().optional()
})

export const OrganizationPlanSchema = z.object({
  rootPath: z.string(),
  operations: z.array(PlannedOperationSchema)
})

export const ValidationResultSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  sanitizedPlan: OrganizationPlanSchema.nullable()
})

export const ManifestIdSchema = z.string().min(1)
export const ApiKeySchema = z.string().trim().min(1).regex(/^[^\x00-\x1f\x7f]+$/)

export const OperationManifestSchema = z.object({
  id: ManifestIdSchema,
  createdAt: z.iso.datetime({ offset: true }),
  rootPath: z.string(),
  moves: z.array(z.object({ from: z.string(), to: z.string() })),
  createdDirs: z.array(z.string()),
  deletedEmptyDirs: z.array(z.string()).default([]),
  status: z.enum(['applied', 'reverted'])
})

const noArguments = z.tuple([])
const planRootPath = z.string().min(1)
const fileEntries = z.array(FileEntrySchema)

export const IpcArgumentSchemas = {
  selectFolder: noArguments,
  scanDirectory: z.tuple([ScanOptionsSchema]),
  generateRulesPlan: z.tuple([planRootPath, fileEntries, RuleStrategySchema]),
  generateAiPlan: z.tuple([planRootPath, fileEntries, AiSettingsSchema]),
  fetchOpenRouterModels: z.tuple([AiSettingsSchema.shape.baseUrl.optional()]),
  validatePlan: z.tuple([OrganizationPlanSchema]),
  executePlan: z.tuple([OrganizationPlanSchema, z.boolean().default(false)]),
  undoPlan: z.tuple([ManifestIdSchema]),
  getUndoHistory: noArguments,
  getSettings: noArguments,
  saveSettings: z.tuple([AppSettingsSchema]),
  setApiKey: z.tuple([ApiKeySchema]),
  hasApiKey: noArguments,
  clearApiKey: noArguments
} satisfies { [Method in keyof IpcApi]: z.ZodType<Parameters<IpcApi[Method]>> }
