import type { IpcApi } from './ipc'

export const DEFAULT_EXCLUSIONS = [
  'desktop.ini',
  'thumbs.db',
  '.DS_Store',
  '.git',
  'node_modules',
  '$RECYCLE.BIN',
  'System Volume Information'
] as const

export const IPC_CHANNELS = {
  selectFolder: 'folder-organizer:select-folder',
  scanDirectory: 'folder-organizer:scan-directory',
  generateRulesPlan: 'folder-organizer:generate-rules-plan',
  generateAiPlan: 'folder-organizer:generate-ai-plan',
  fetchOpenRouterModels: 'folder-organizer:fetch-openrouter-models',
  validatePlan: 'folder-organizer:validate-plan',
  executePlan: 'folder-organizer:execute-plan',
  undoPlan: 'folder-organizer:undo-plan',
  getUndoHistory: 'folder-organizer:get-undo-history',
  getSettings: 'folder-organizer:get-settings',
  saveSettings: 'folder-organizer:save-settings',
  setApiKey: 'folder-organizer:set-api-key',
  hasApiKey: 'folder-organizer:has-api-key',
  clearApiKey: 'folder-organizer:clear-api-key'
} as const satisfies Record<keyof IpcApi, string>

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
