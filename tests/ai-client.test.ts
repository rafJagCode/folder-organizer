import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { buildAiJsonSchema, buildAiSystemPrompt, fetchOpenRouterModels, generateAiPlan } from '@core/ai-client'
import type { AiSettings, FileEntry } from '@shared/ipc'
import { OrganizationPlanSchema } from '@shared/schemas'

const rootPath = 'C:/Files'
const entries: FileEntry[] = [
  {
    id: 'current', name: 'notes.txt', ext: '.txt', type: 'file',
    size: 32, modifiedAt: '2025-03', relativePath: 'Inbox/notes.txt'
  },
  {
    id: 'archive', name: 'notes.txt', ext: '.txt', type: 'file',
    size: 64, modifiedAt: '2024-03', relativePath: 'Archive/notes.txt'
  },
  {
    id: 'readme', name: 'README.md', ext: '.md', type: 'file',
    size: 12, modifiedAt: '2025-01', relativePath: 'README.md'
  }
]
const settings: AiSettings = {
  preset: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'test/structured-model',
  allowRename: true, reasoningEffort: 'default'
}
const forbidRename = /\b(?:do not|must not|never|cannot|don't)\s+rename\b|\brenaming\s+(?:is\s+)?(?:disabled|not allowed|forbidden|prohibited)\b/i
const preserveNames = /\b(?:keep|preserve|retain)\s+(?:the\s+)?(?:original|existing)\s+(?:file\s*)?names?\b/i

function chatResponse(content: string): Response {
  return Response.json({ choices: [{ message: { role: 'assistant', content } }] })
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected global fetch')))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('buildAiSystemPrompt', () => {
  it('instructs the model to preserve filenames when renaming is disabled', () => {
    expect(buildAiSystemPrompt(false)).toMatch(new RegExp(`${forbidRename.source}|${preserveNames.source}`, 'i'))
  })

  it('offers newName for renames when renaming is enabled', () => {
    const prompt = buildAiSystemPrompt(true)

    expect(prompt).toMatch(/\bnewName\b/)
    expect(prompt).not.toMatch(forbidRename)
  })
})

describe('buildAiJsonSchema', () => {
  const item = { id: 'current', targetFolder: 'Documents' }
  const renamedItem = { ...item, newName: 'meeting-notes.txt' }

  it('accepts a move and forbids newName when renaming is disabled', () => {
    const schema = z.fromJSONSchema(buildAiJsonSchema(false))

    expect(schema.safeParse({ items: [item] }).success).toBe(true)
    expect(schema.safeParse({ items: [renamedItem] }).success).toBe(false)
  })

  it('accepts a filename in newName when renaming is enabled', () => {
    const schema = z.fromJSONSchema(buildAiJsonSchema(true))

    expect(schema.parse({ items: [renamedItem] })).toEqual({ items: [renamedItem] })
    expect(schema.safeParse({ items: [{ ...renamedItem, newName: 42 }] }).success).toBe(false)
  })
})

describe('fetchOpenRouterModels', () => {
  it('requests structured models and normalizes their catalog metadata', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      data: [
        {
          id: 'openai/first', name: 'First Model', description: 'Provider metadata', context_length: 4096,
          supported_parameters: ['structured_outputs', 'reasoning']
        },
        {
          id: 'google/second', name: 'Second Model', supported_parameters: ['structured_outputs'],
          reasoning: { supported_efforts: ['high', 'low'] }
        },
        { id: 'anthropic/third', name: 'Third Model', supported_parameters: ['structured_outputs'] },
        { id: 'local-model', name: 'Local Model', description: null, context_length: null }
      ]
    }))
    vi.stubGlobal('fetch', fetchFn)

    await expect(fetchOpenRouterModels()).resolves.toEqual([
      {
        id: 'openai/first', name: 'First Model', description: 'Provider metadata', contextLength: 4096,
        provider: 'openai', supportsReasoning: true
      },
      {
        id: 'google/second', name: 'Second Model', provider: 'google',
        supportsReasoning: true, supportedEfforts: ['high', 'low']
      },
      { id: 'anthropic/third', name: 'Third Model', provider: 'anthropic', supportsReasoning: false },
      { id: 'local-model', name: 'Local Model' }
    ])

    expect(fetchFn).toHaveBeenCalledTimes(1)
    const request = new Request(...fetchFn.mock.calls[0])
    const url = new URL(request.url)
    expect(request.method).toBe('GET')
    expect(`${url.origin}${url.pathname}`).toBe('https://openrouter.ai/api/v1/models')
    expect(url.searchParams.get('supported_parameters')).toBe('structured_outputs')
  })

  it('recognizes legacy reasoning capability and catalogs that accept all effort levels', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      data: [
        { id: 'test/legacy', name: 'Legacy', supported_parameters: ['include_reasoning'] },
        { id: 'test/all-efforts', name: 'All Efforts', reasoning: { supported_efforts: null } }
      ]
    })))

    await expect(fetchOpenRouterModels()).resolves.toEqual([
      { id: 'test/legacy', name: 'Legacy', provider: 'test', supportsReasoning: true },
      {
        id: 'test/all-efforts', name: 'All Efforts', provider: 'test', supportsReasoning: true,
        supportedEfforts: ['max', 'xhigh', 'high', 'medium', 'low', 'minimal', 'none']
      }
    ])
  })

  it('reports the HTTP status when the models endpoint fails', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }))
    vi.stubGlobal('fetch', fetchFn)

    await expect(fetchOpenRouterModels()).rejects.toThrow(/\b503\b/)
  })

  it('rejects catalog entries without a selectable model ID', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      data: [{ id: '', name: 'Invalid model' }]
    })))

    await expect(fetchOpenRouterModels()).rejects.toThrow('Invalid OpenRouter models response')
  })
})

describe('generateAiPlan', () => {
  it('sends an authenticated strict JSON-schema request and maps reordered items by ID', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(chatResponse(JSON.stringify({
      items: [
        { id: 'readme', targetFolder: '', newName: null },
        { id: 'archive', targetFolder: 'Documents/Old', newName: 'archived-notes.txt' },
        { id: 'current', targetFolder: 'Documents' }
      ]
    })))

    const plan = OrganizationPlanSchema.parse(await generateAiPlan({
      rootPath, entries, settings, apiKey: 'test-api-key', fetchFn
    }))

    expect(fetchFn).toHaveBeenCalledTimes(1)
    const request = new Request(...fetchFn.mock.calls[0])
    expect(request.url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(request.method).toBe('POST')
    expect(request.headers.get('content-type')).toMatch(/^application\/json\b/i)
    expect(request.headers.get('authorization')).toBe('Bearer test-api-key')
    const body: unknown = await request.json()
    expect(body).not.toHaveProperty('reasoning')
    expect(body).toMatchObject({
      model: settings.model,
      messages: expect.arrayContaining([
        expect.objectContaining({ role: 'system', content: buildAiSystemPrompt(true) }),
        expect.objectContaining({ role: 'user', content: expect.any(String) })
      ]),
      response_format: {
        type: 'json_schema',
        json_schema: { name: expect.stringMatching(/\S/), strict: true, schema: buildAiJsonSchema(true) }
      }
    })

    expect(plan.rootPath).toBe(rootPath)
    expect(plan.operations).toHaveLength(entries.length)
    expect(plan.operations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'current', sourceRelativePath: 'Inbox/notes.txt',
        targetRelativePath: expect.stringMatching(/^Documents[/\\]notes\.txt$/), action: 'move'
      }),
      expect.objectContaining({
        id: 'archive', sourceRelativePath: 'Archive/notes.txt',
        targetRelativePath: expect.stringMatching(/^Documents[/\\]Old[/\\]archived-notes\.txt$/), action: 'move'
      }),
      expect.objectContaining({
        id: 'readme', sourceRelativePath: 'README.md', targetRelativePath: 'README.md', action: 'keep'
      })
    ]))
  })

  it.each(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const)(
    'sends the explicitly selected %s reasoning effort',
    async (reasoningEffort) => {
      const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(chatResponse(JSON.stringify({
        items: [{ id: 'current', targetFolder: 'Documents' }]
      })))

      await generateAiPlan({ rootPath, entries: [entries[0]], settings: { ...settings, reasoningEffort }, fetchFn })

      const request = new Request(...fetchFn.mock.calls[0])
      expect(await request.json()).toHaveProperty('reasoning', { effort: reasoningEffort })
    }
  )

  it('works with LM Studio without sending an Authorization header', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(chatResponse(JSON.stringify({
      items: [{ id: 'current', targetFolder: 'Documents' }]
    })))
    const localSettings: AiSettings = {
      preset: 'lmstudio', baseUrl: 'http://localhost:1234/v1', model: 'local-model',
      allowRename: false, reasoningEffort: 'default'
    }

    const plan = await generateAiPlan({ rootPath, entries: [entries[0]], settings: localSettings, fetchFn })

    expect(fetchFn).toHaveBeenCalledTimes(1)
    const request = new Request(...fetchFn.mock.calls[0])
    expect(request.url).toBe('http://localhost:1234/v1/chat/completions')
    expect(request.headers.has('authorization')).toBe(false)
    expect(await request.json()).toMatchObject({
      model: localSettings.model,
      response_format: { type: 'json_schema', json_schema: { strict: true, schema: buildAiJsonSchema(false) } }
    })
    expect(plan.operations).toMatchObject([{
      id: 'current', sourceRelativePath: 'Inbox/notes.txt',
      targetRelativePath: expect.stringMatching(/^Documents[/\\]notes\.txt$/), action: 'move'
    }])
  })

  it('reports the HTTP status when chat completions fails', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('Rate limited', { status: 429 }))

    await expect(generateAiPlan({ rootPath, entries, settings, fetchFn })).rejects.toThrow(/\b429\b/)
  })

  it.each([
    { ids: [], error: /missing operation.*current/i },
    { ids: ['current', 'current'], error: /duplicate operation ID/i },
    { ids: ['unknown'], error: /unknown operation ID/i }
  ])('requires exactly one result per input ID ($ids)', async ({ ids, error }) => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(chatResponse(JSON.stringify({
      items: ids.map(id => ({ id, targetFolder: 'Documents' }))
    })))

    await expect(generateAiPlan({ rootPath, entries: [entries[0]], settings, fetchFn })).rejects.toThrow(error)
  })

  it.each([
    { description: 'malformed HTTP JSON', response: () => new Response('{"choices":'), error: /json|parse/i },
    { description: 'malformed assistant JSON', response: () => chatResponse('{"items":'), error: /json|parse/i },
    {
      description: 'an assistant item with a non-string newName',
      response: () => chatResponse(JSON.stringify({
        items: [{ id: 'current', targetFolder: 'Documents', newName: 42 }]
      })),
      error: /invalid.*plan|schema|validat|newName|expected string/i
    }
  ])('reports a clear error for $description', async ({ response, error }) => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValueOnce(response())

    await expect(generateAiPlan({ rootPath, entries: [entries[0]], settings, fetchFn })).rejects.toThrow(error)
  })
})
