/// <reference path="./index.d.ts" />

import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/constants'
import type { IpcApi } from '@shared/ipc'

const api: IpcApi = {
  selectFolder: () => ipcRenderer.invoke(IPC_CHANNELS.selectFolder),
  scanDirectory: (options) => ipcRenderer.invoke(IPC_CHANNELS.scanDirectory, options),
  generateRulesPlan: (rootPath, entries, strategy) =>
    ipcRenderer.invoke(IPC_CHANNELS.generateRulesPlan, rootPath, entries, strategy),
  generateAiPlan: (rootPath, entries, settings) =>
    ipcRenderer.invoke(IPC_CHANNELS.generateAiPlan, rootPath, entries, settings),
  fetchOpenRouterModels: (...args) => ipcRenderer.invoke(IPC_CHANNELS.fetchOpenRouterModels, ...args),
  validatePlan: (plan) => ipcRenderer.invoke(IPC_CHANNELS.validatePlan, plan),
  executePlan: (...args) => ipcRenderer.invoke(IPC_CHANNELS.executePlan, ...args),
  undoPlan: (manifestId) => ipcRenderer.invoke(IPC_CHANNELS.undoPlan, manifestId),
  getUndoHistory: () => ipcRenderer.invoke(IPC_CHANNELS.getUndoHistory),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.getSettings),
  saveSettings: (settings) => ipcRenderer.invoke(IPC_CHANNELS.saveSettings, settings),
  setApiKey: (apiKey) => ipcRenderer.invoke(IPC_CHANNELS.setApiKey, apiKey),
  hasApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.hasApiKey),
  clearApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.clearApiKey)
}

contextBridge.exposeInMainWorld('api', api)
