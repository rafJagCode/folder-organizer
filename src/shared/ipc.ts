import type { z } from 'zod'
import type {
  AiPlanItemSchema,
  AiPlanResponseSchema,
  AiSettingsSchema,
  AppSettingsSchema,
  FileEntrySchema,
  OpenRouterModelSchema,
  OperationManifestSchema,
  OrganizationPlanSchema,
  PlannedOperationSchema,
  RuleStrategySchema,
  ScanOptionsSchema,
  ScanScopeSchema,
  ValidationResultSchema
} from './schemas'

export type ScanScope = z.infer<typeof ScanScopeSchema>
export type ScanOptions = z.infer<typeof ScanOptionsSchema>
export type FileEntry = z.infer<typeof FileEntrySchema>
export type RuleStrategy = z.infer<typeof RuleStrategySchema>
export type AiSettings = z.infer<typeof AiSettingsSchema>
export type AppSettings = z.infer<typeof AppSettingsSchema>
export type OpenRouterModel = z.infer<typeof OpenRouterModelSchema>
export type AiPlanItem = z.infer<typeof AiPlanItemSchema>
export type AiPlanResponse = z.infer<typeof AiPlanResponseSchema>
export type PlannedOperation = z.infer<typeof PlannedOperationSchema>
export type OrganizationPlan = z.infer<typeof OrganizationPlanSchema>
export type ValidationResult = z.infer<typeof ValidationResultSchema>
export type OperationManifest = z.infer<typeof OperationManifestSchema>

export interface IpcApi {
  selectFolder(): Promise<string | null>
  scanDirectory(options: ScanOptions): Promise<FileEntry[]>
  generateRulesPlan(rootPath: string, entries: FileEntry[], strategy: RuleStrategy): Promise<OrganizationPlan>
  generateAiPlan(rootPath: string, entries: FileEntry[], settings: AiSettings): Promise<OrganizationPlan>
  fetchOpenRouterModels(baseUrl?: string): Promise<OpenRouterModel[]>
  validatePlan(plan: OrganizationPlan): Promise<ValidationResult>
  executePlan(plan: OrganizationPlan, deleteEmptyFolders?: boolean): Promise<OperationManifest>
  undoPlan(manifestId: string): Promise<OperationManifest>
  getUndoHistory(): Promise<OperationManifest[]>
  getSettings(): Promise<AppSettings>
  saveSettings(settings: AppSettings): Promise<void>
  setApiKey(apiKey: string): Promise<void>
  hasApiKey(): Promise<boolean>
  clearApiKey(): Promise<void>
}
