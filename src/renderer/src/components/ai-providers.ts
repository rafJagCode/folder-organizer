import type { AiSettings } from '@shared/ipc'

export const AI_PROVIDERS = {
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  lmstudio: { label: 'LM Studio', baseUrl: 'http://localhost:1234/v1' },
  custom: { label: 'Custom', baseUrl: 'http://localhost:8000/v1' }
} satisfies Record<AiSettings['preset'], { label: string; baseUrl: string }>
