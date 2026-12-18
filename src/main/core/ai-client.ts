import type { AiSettings, FileEntry, OpenRouterModel, OrganizationPlan } from '@shared/ipc'
import { OpenRouterModelsResponseSchema } from '@shared/schemas'
import type { JSONSchema } from 'zod/v4/core'

const openRouterBaseUrl = 'https://openrouter.ai/api/v1'

function endpointUrl(baseUrl: string, endpoint: string): URL {
  const url = new URL(baseUrl)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${endpoint}`
  return url
}

async function readJson(response: Response, endpoint: string): Promise<unknown> {
  if (!response.ok) throw new Error(`${endpoint} request failed (HTTP ${response.status})`)
  try {
    return await response.json()
  } catch {
    throw new Error(`${endpoint} returned malformed JSON`)
  }
}

export function buildAiSystemPrompt(allowRename: boolean): string {
  throw new Error('Not implemented')
}

export function buildAiJsonSchema(allowRename: boolean): JSONSchema.ObjectSchema {
  throw new Error('Not implemented')
}

export async function fetchOpenRouterModels(baseUrl = openRouterBaseUrl): Promise<OpenRouterModel[]> {
  const url = endpointUrl(baseUrl, 'models')
  url.searchParams.set('supported_parameters', 'structured_outputs')
  const response = await fetch(url.href, { method: 'GET' })
  const models = OpenRouterModelsResponseSchema.safeParse(await readJson(response, 'OpenRouter models'))
  if (!models.success) throw new Error('Invalid OpenRouter models response')
  return models.data.data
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
