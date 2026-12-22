import { DEFAULT_APP_SETTINGS } from '@shared/constants'
import type {
  AppSettings, FileEntry, IpcApi, OpenRouterModel, OperationManifest, OrganizationPlan,
  PlannedOperation, RuleStrategy, ScanOptions, ValidationResult
} from '@shared/ipc'

export type PlanMode = 'rules' | 'ai'
export type BusyAction = 'loading' | 'select' | 'scan' | PlanMode | 'apply' | 'undo'
  | 'saveSettings' | 'fetchModels' | 'saveKey' | 'clearKey'

export interface ActionError {
  title: string
  detail?: string
}

export interface PlanDraft {
  mode: PlanMode
  original: OrganizationPlan
  draft: OrganizationPlan
  review: { status: 'pending' } | { status: 'checked'; result: ValidationResult }
    | { status: 'failed'; error: ActionError }
}

export interface OrganizerState {
  settings: AppSettings
  hasSavedKey: boolean | null
  history: OperationManifest[] | null
  options: ScanOptions
  scan: { options: ScanOptions; entries: FileEntry[] } | null
  strategy: RuleStrategy
  plan: PlanDraft | null
  models: { baseUrl: string; items: OpenRouterModel[] } | null
  applied: { manifest: OperationManifest; expectedMoves: number } | null
  undone: OperationManifest | null
  busy: BusyAction | null
  error?: ActionError
  settingsError?: ActionError
  keyError?: ActionError
  historyError?: ActionError
  undoError?: ActionError
}

export interface Organizer {
  getSnapshot(): OrganizerState
  subscribe(listener: () => void): () => void
  initialize(): Promise<void>
  selectFolder(): Promise<void>
  scanFolder(): Promise<void>
  setScanOptions(options: ScanOptions): void
  setStrategy(strategy: RuleStrategy): void
  setAllowRename(allowRename: boolean): void
  generatePlan(mode: PlanMode): Promise<void>
  editOperation(operation: PlannedOperation): Promise<void>
  resetEdits(): Promise<void>
  applyPlan(deleteEmptyFolders?: boolean): Promise<void>
  undoPlan(id: string): Promise<void>
  fetchModels(baseUrl: string): Promise<void>
  setApiKey(key: string): Promise<boolean>
  clearApiKey(): Promise<boolean>
  saveSettings(settings: AppSettings): Promise<boolean>
}

function actionError(title: string, error: unknown): ActionError {
  const detail = error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : undefined
  return { title, detail }
}

function scanOptions(rootPath: string, { defaultScope, exclusions }: AppSettings): ScanOptions {
  return { rootPath, scope: defaultScope, exclusions }
}

export function scanOptionsChanged(scan: ScanOptions, current: ScanOptions): boolean {
  return scan.rootPath !== current.rootPath || scan.scope !== current.scope ||
    scan.exclusions.length !== current.exclusions.length ||
    scan.exclusions.some((exclusion, index) => exclusion !== current.exclusions[index])
}

export function movingOperations(plan: OrganizationPlan): PlannedOperation[] {
  return plan.operations.filter(({ action, sourceRelativePath, targetRelativePath }) =>
    action === 'move' && sourceRelativePath !== targetRelativePath)
}

type ErrorField = 'error' | 'settingsError' | 'keyError' | 'undoError'

export function createOrganizer(api: () => IpcApi): Organizer {
  let state: OrganizerState = {
    settings: DEFAULT_APP_SETTINGS, options: scanOptions('', DEFAULT_APP_SETTINGS), hasSavedKey: null,
    history: null, scan: null, strategy: 'extension', plan: null, models: null, applied: null,
    undone: null, busy: 'loading'
  }
  const listeners = new Set<() => void>()
  let initialization: Promise<void> | undefined

  function update(patch: Partial<OrganizerState>) {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
  }

  async function run(action: BusyAction, field: ErrorField, title: string, work: () => Promise<void>): Promise<boolean> {
    if (state.busy) return false
    update({ [field]: undefined, busy: action })
    try {
      await work()
      return true
    } catch (error) {
      update({ [field]: actionError(title, error) })
      return false
    } finally {
      update({ busy: null })
    }
  }

  async function loadSettings() {
    try {
      const settings = await api().getSettings()
      update({ settings, options: scanOptions('', settings) })
    } catch (error) {
      update({ error: actionError('Could not load saved settings', error) })
    }
  }

  async function refreshKeyStatus() {
    try {
      update({ hasSavedKey: await api().hasApiKey(), keyError: undefined })
    } catch (error) {
      update({ hasSavedKey: null, keyError: actionError('Could not check the saved API key', error) })
    }
  }

  async function refreshHistory() {
    try {
      update({ history: await api().getUndoHistory(), historyError: undefined })
    } catch (error) {
      update({ historyError: actionError('Could not load undo history', error) })
    }
  }

  function recordManifest(manifest: OperationManifest) {
    const history = state.history ?? []
    update({ history: history.some(({ id }) => id === manifest.id)
      ? history.map((entry) => entry.id === manifest.id ? manifest : entry)
      : [manifest, ...history] })
  }

  async function reviewPlan(plan: Pick<PlanDraft, 'mode' | 'original' | 'draft'>) {
    const pending: PlanDraft = { ...plan, review: { status: 'pending' } }
    update({ plan: pending })
    const draft = {
      ...plan.draft,
      operations: plan.draft.operations.map((operation) => operation.action === 'keep'
        ? { ...operation, targetRelativePath: operation.sourceRelativePath }
        : operation)
    }
    let review: PlanDraft['review']
    try {
      review = { status: 'checked', result: await api().validatePlan(draft) }
    } catch (error) {
      review = { status: 'failed', error: actionError('Could not validate the plan', error) }
    }
    if (state.plan === pending) update({ plan: { ...pending, review } })
  }

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    initialize() {
      initialization ??= Promise.all([loadSettings(), refreshKeyStatus(), refreshHistory()]).then(() => {
        update({ busy: null })
      })
      return initialization
    },
    async selectFolder() {
      await run('select', 'error', 'Could not select a folder', async () => {
        const rootPath = await api().selectFolder()
        if (rootPath && rootPath !== state.options.rootPath) {
          const options = { ...state.options, rootPath, scope: state.settings.defaultScope }
          update({ options, scan: null, plan: null, applied: null })
        }
      })
    },
    async scanFolder() {
      if (!state.options.rootPath) return
      await run('scan', 'error', 'Could not scan the folder', async () => {
        const options = state.options
        update({ scan: null, plan: null, applied: null })
        const entries = await api().scanDirectory(options)
        update({ scan: { options, entries } })
      })
    },
    setScanOptions(options) {
      if (state.busy || !scanOptionsChanged(state.options, options)) return
      update({ options, plan: null, applied: null })
    },
    setStrategy(strategy) {
      if (state.busy || strategy === state.strategy) return
      update({ strategy, plan: state.plan?.mode === 'rules' ? null : state.plan })
    },
    setAllowRename(allowRename) {
      if (state.busy || allowRename === state.settings.ai.allowRename) return
      const settings = { ...state.settings, ai: { ...state.settings.ai, allowRename } }
      update({ settings, plan: state.plan?.mode === 'ai' ? null : state.plan })
    },
    async generatePlan(mode) {
      const { scan, options, settings, strategy } = state
      if (!scan?.entries.length || scanOptionsChanged(scan.options, options) || (mode === 'ai' && !settings.ai.model)) return

      await run(mode, 'error', mode === 'ai' ? 'Could not generate an AI plan' : 'Could not generate a rules plan', async () => {
        update({ plan: null, applied: null })
        const { rootPath } = scan.options
        const plan = mode === 'rules'
          ? await api().generateRulesPlan(rootPath, scan.entries, strategy)
          : await api().generateAiPlan(rootPath, scan.entries, settings.ai)
        await reviewPlan({ mode, original: plan, draft: plan })
      })
    },
    async editOperation(updated) {
      const { plan, busy } = state
      if (busy || !plan) return
      const operations = plan.draft.operations.map((operation) => operation.id === updated.id ? updated : operation)
      await reviewPlan({ ...plan, draft: { ...plan.draft, operations } })
    },
    async resetEdits() {
      const { plan, busy } = state
      if (busy || !plan) return
      await reviewPlan({ ...plan, draft: plan.original })
    },
    async applyPlan(deleteEmptyFolders = state.settings.deleteEmptyFolders) {
      const review = state.plan?.review
      if (review?.status !== 'checked' || !review.result.valid || !review.result.sanitizedPlan) return
      const plan = review.result.sanitizedPlan
      const expectedMoves = movingOperations(plan).length
      if (!expectedMoves && !deleteEmptyFolders) return

      await run('apply', 'error', 'Could not apply changes', async () => {
        try {
          const manifest = await api().executePlan(plan, deleteEmptyFolders)
          recordManifest(manifest)
          update({ applied: { manifest, expectedMoves } })
        } finally {
          update({ scan: null, plan: null })
          await refreshHistory()
        }
      })
    },
    async undoPlan(id) {
      if (!state.history?.some((manifest) => manifest.id === id && manifest.status === 'applied')) return
      await run('undo', 'undoError', 'Could not undo the run', async () => {
        update({ scan: null, plan: null, applied: null, undone: null })
        try {
          const manifest = await api().undoPlan(id)
          recordManifest(manifest)
          if (manifest.status === 'reverted') update({ undone: manifest })
          else update({ undoError: {
            title: 'Undo is incomplete',
            detail: 'Some items could not be restored. Resolve locked files or destination conflicts, then retry Undo.'
          } })
        } finally {
          await refreshHistory()
        }
      })
    },
    async fetchModels(baseUrl) {
      await run('fetchModels', 'settingsError', 'Could not fetch structured models', async () => {
        update({ models: { baseUrl, items: await api().fetchOpenRouterModels(baseUrl) } })
      })
    },
    setApiKey(key) {
      return run('saveKey', 'keyError', 'Could not save the API key', async () => {
        await api().setApiKey(key)
        await refreshKeyStatus()
      })
    },
    clearApiKey() {
      return run('clearKey', 'keyError', 'Could not clear the API key', async () => {
        await api().clearApiKey()
        await refreshKeyStatus()
      })
    },
    saveSettings(settings) {
      return run('saveSettings', 'settingsError', 'Could not save settings', async () => {
        await api().saveSettings(settings)
        const previous = state.settings.ai
        const next = settings.ai
        const changedAi = previous.preset !== next.preset || previous.baseUrl !== next.baseUrl ||
          previous.model !== next.model || previous.allowRename !== next.allowRename ||
          previous.reasoningEffort !== next.reasoningEffort
        update({
          settings,
          options: state.options.rootPath ? state.options : scanOptions('', settings),
          plan: changedAi && state.plan?.mode === 'ai' ? null : state.plan
        })
      })
    }
  }
}
