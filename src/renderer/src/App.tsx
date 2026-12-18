import { useEffect, useRef, useState } from 'react'
import type { AppSettings, FileEntry, OpenRouterModel, RuleStrategy, ScanOptions } from '@shared/ipc'
import { AppHeader } from '@renderer/components/app-header'
import { OrganizationStrategyPanel, type PlanState } from '@renderer/components/organization-strategy-panel'
import { ScannedItems } from '@renderer/components/scanned-items'
import { SettingsDialog } from '@renderer/components/settings-dialog'
import { SourceScanPanel } from '@renderer/components/source-scan-panel'
import { Badge } from '@renderer/components/ui/badge'
import {
  SAMPLE_FOLDERS, SAMPLE_HISTORY, SAMPLE_MODELS, SAMPLE_SETTINGS,
  generateSampleAiPlan, generateSampleRulesPlan, scanSampleFolder
} from '@renderer/mock/sampleData'

const initialOptions: ScanOptions = {
  rootPath: SAMPLE_FOLDERS[0],
  scope: SAMPLE_SETTINGS.defaultScope,
  exclusions: SAMPLE_SETTINGS.exclusions
}

interface ScanResult {
  options: ScanOptions
  entries: FileEntry[]
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(SAMPLE_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [hasSavedKey, setHasSavedKey] = useState(false)
  const [models, setModels] = useState<OpenRouterModel[]>([])
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const [options, setOptions] = useState(initialOptions)
  const [result, setResult] = useState<ScanResult | null>(() => ({
    options: initialOptions,
    entries: scanSampleFolder(initialOptions)
  }))
  const [strategy, setStrategy] = useState<RuleStrategy>('extension')
  const [planState, setPlanState] = useState<PlanState>({ status: 'idle' })
  const aiTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(aiTimer.current), [])

  function resetPlan() {
    window.clearTimeout(aiTimer.current)
    aiTimer.current = undefined
    setPlanState({ status: 'idle' })
  }

  function updateScanOptions(next: ScanOptions) {
    setOptions(next)
    resetPlan()
  }

  function selectFolder(rootPath: string) {
    if (rootPath === options.rootPath) return

    updateScanOptions({ ...options, rootPath, scope: settings.defaultScope })
    setResult(null)
  }

  function scanFolder() {
    resetPlan()
    setResult({ options, entries: scanSampleFolder(options) })
  }

  function openSettings(trigger: HTMLButtonElement) {
    settingsTrigger.current = trigger
    setSettingsOpen(true)
  }

  function saveSettings(next: AppSettings) {
    if (planState.status !== 'idle' && planState.mode === 'ai' && (
      settings.ai.preset !== next.ai.preset || settings.ai.baseUrl !== next.ai.baseUrl || settings.ai.model !== next.ai.model
    )) resetPlan()

    setSettings(next)
    setSettingsOpen(false)
  }

  function updateStrategy(next: RuleStrategy) {
    setStrategy(next)
    if (planState.status === 'ready' && planState.mode === 'rules') resetPlan()
  }

  function updateAllowRename(allowRename: boolean) {
    setSettings((current) => ({ ...current, ai: { ...current.ai, allowRename } }))
    if (planState.status !== 'idle' && planState.mode === 'ai') resetPlan()
  }

  const hasPendingChanges = result !== null && (
    result.options.scope !== options.scope ||
    result.options.exclusions.length !== options.exclusions.length ||
    result.options.exclusions.some((exclusion) => !options.exclusions.includes(exclusion))
  )
  const scanMessage = !result ? 'Scan the selected folder to generate a plan.'
    : hasPendingChanges ? 'Scan again to generate a plan with the updated options.'
    : result.entries.length === 0 ? 'There are no scanned items to organize.'
    : null

  const modelName = settings.ai.preset === 'openrouter'
    ? SAMPLE_MODELS.find(({ id }) => id === settings.ai.model)?.name ?? settings.ai.model
    : settings.ai.model

  function generateRules() {
    if (!result || scanMessage || aiTimer.current !== undefined) return

    const plan = generateSampleRulesPlan(result.options.rootPath, result.entries, strategy)
    setPlanState({ status: 'ready', mode: 'rules', plan })
  }

  function generateAi() {
    if (!result || scanMessage || !settings.ai.model || aiTimer.current !== undefined) return

    setPlanState({ status: 'generating', mode: 'ai' })
    aiTimer.current = window.setTimeout(() => {
      const plan = generateSampleAiPlan(result.options.rootPath, result.entries, settings.ai.allowRename)
      aiTimer.current = undefined
      setPlanState({ status: 'ready', mode: 'ai', plan })
    }, 750)
  }

  return (
    <>
      <AppHeader history={SAMPLE_HISTORY} onOpenSettings={openSettings} />
      <main className="mx-auto grid max-w-6xl gap-5 px-4 pt-7 pb-10 sm:px-8 sm:pt-8">
        <section aria-labelledby="source-scan-title" className="grid gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="source-scan-title" className="text-3xl font-semibold tracking-tight">Source &amp; Scan</h2>
              <p className="text-sm text-muted-foreground">Choose a folder and review what the scan includes.</p>
            </div>
            <Badge variant="outline" className="gap-1.5 border-primary/20 bg-accent px-2.5 py-1 text-accent-foreground sm:mt-1">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              Sample data
            </Badge>
          </div>
          <SourceScanPanel
            options={options}
            onSelectFolder={selectFolder}
            onScopeChange={(scope) => updateScanOptions({ ...options, scope })}
            onExclusionsChange={(exclusions) => updateScanOptions({ ...options, exclusions })}
            onScan={scanFolder}
          />
          <ScannedItems entries={result?.entries ?? null} hasPendingChanges={hasPendingChanges} />
        </section>
        <OrganizationStrategyPanel ai={settings.ai} modelName={modelName} strategy={strategy} planState={planState}
          scanMessage={scanMessage} onStrategyChange={updateStrategy} onAllowRenameChange={updateAllowRename}
          onOpenSettings={openSettings} onGenerateRules={generateRules} onGenerateAi={generateAi} />
      </main>
      <SettingsDialog open={settingsOpen} settings={settings} models={models} hasSavedKey={hasSavedKey}
        onOpenChange={setSettingsOpen} onCloseAutoFocus={(event) => {
          event.preventDefault()
          settingsTrigger.current?.focus()
        }}
        onFetchModels={() => setModels(SAMPLE_MODELS)} onKeyStatusChange={setHasSavedKey} onSave={saveSettings} />
    </>
  )
}
