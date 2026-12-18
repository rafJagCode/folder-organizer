import type { AiSettings, FileEntry, OpenRouterModel, OrganizationPlan } from '@shared/ipc'
import type { JSONSchema } from 'zod/v4/core'

export function buildAiSystemPrompt(allowRename: boolean): string {
  throw new Error('Not implemented')
}

export function buildAiJsonSchema(allowRename: boolean): JSONSchema.ObjectSchema {
  throw new Error('Not implemented')
}

export async function fetchOpenRouterModels(baseUrl?: string): Promise<OpenRouterModel[]> {
  throw new Error('Not implemented')
}

export async function generateAiPlan(params: {
  rootPath: string
  entries: FileEntry[]
  settings: AiSettings
  apiKey?: string
  fetchFn?: typeof fetch
}): Promise<OrganizationPlan> {
  throw new Error('Not implemented')
}
