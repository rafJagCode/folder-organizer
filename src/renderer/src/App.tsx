import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { AppHeader } from '@renderer/components/app-header'
import { ErrorAlert } from '@renderer/components/error-alert'
import { OrganizationStrategyPanel } from '@renderer/components/organization-strategy-panel'
import { PlanPreviewPanel } from '@renderer/components/plan-preview-panel'
import { ScannedItems } from '@renderer/components/scanned-items'
import { SettingsDialog } from '@renderer/components/settings-dialog'
import { SourceScanPanel } from '@renderer/components/source-scan-panel'
import { Alert, AlertDescription, AlertTitle } from '@renderer/components/ui/alert'
import { createOrganizer, scanOptionsChanged } from '@renderer/lib/organizer'

export default function App() {
  const [organizer] = useState(() => createOrganizer(() => window.api))
  const state = useSyncExternalStore(organizer.subscribe, organizer.getSnapshot, organizer.getSnapshot)
  const { applied, busy, models, options, plan, scan, settings } = state
  const deletedCount = applied?.manifest.deletedEmptyDirs.length ?? 0
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const appliedFeedback = useRef<HTMLDivElement>(null)

  useEffect(() => { void organizer.initialize() }, [organizer])
  useEffect(() => {
    if (applied) appliedFeedback.current?.focus()
  }, [applied])

  function openSettings(trigger: HTMLButtonElement) {
    settingsTrigger.current = trigger
    setSettingsOpen(true)
  }

  const hasPendingChanges = scan !== null && scanOptionsChanged(scan.options, options)
  const scanMessage = busy === 'loading' ? 'Loading saved settings and undo history…'
    : !options.rootPath ? 'Select a folder to get started.'
    : busy === 'scan' ? 'Scanning the selected folder…'
    : busy === 'apply' ? 'Applying changes…'
    : busy === 'undo' ? 'Undoing changes…'
    : !scan ? 'Scan the selected folder to generate a plan.'
    : hasPendingChanges ? 'Scan again to generate a plan with the updated options.'
    : !scan.entries.length ? 'There are no scanned items to organize.'
    : null
  const modelName = settings.ai.preset === 'openrouter' && models?.baseUrl === settings.ai.baseUrl
    ? models.items.find(({ id }) => id === settings.ai.model)?.name ?? settings.ai.model
    : settings.ai.model

  return (
    <>
      <AppHeader state={state} onUndo={organizer.undoPlan} onOpenSettings={openSettings} />
      <main className="mx-auto grid max-w-6xl gap-5 px-4 pt-7 pb-10 sm:px-8 sm:pt-8">
        <section aria-labelledby="source-scan-title" className="grid gap-5">
          <div className="space-y-1">
            <h2 id="source-scan-title" className="text-3xl font-semibold tracking-tight">Source &amp; Scan</h2>
            <p className="text-sm text-muted-foreground">Choose a folder and review what the scan includes.</p>
          </div>
          {state.error && <ErrorAlert error={state.error} />}
          {state.historyError && <ErrorAlert error={state.historyError} />}
          <SourceScanPanel
            options={options} busy={busy} onSelectFolder={organizer.selectFolder} onScan={organizer.scanFolder}
            onScopeChange={(scope) => organizer.setScanOptions({ ...options, scope })}
            onExclusionsChange={(exclusions) => organizer.setScanOptions({ ...options, exclusions })}
          />
          <ScannedItems entries={scan?.entries ?? null} hasPendingChanges={hasPendingChanges} isScanning={busy === 'scan'} />
        </section>
        <OrganizationStrategyPanel ai={settings.ai} modelName={modelName} strategy={state.strategy}
          mode={plan?.mode} busy={busy} scanMessage={scanMessage}
          onStrategyChange={organizer.setStrategy} onAllowRenameChange={organizer.setAllowRename}
          onOpenSettings={openSettings} onGenerateRules={() => organizer.generatePlan('rules')}
          onGenerateAi={() => organizer.generatePlan('ai')} />
        {plan && scan && (
          <PlanPreviewPanel plan={plan} entries={scan.entries} busy={busy} onEditOperation={organizer.editOperation}
            defaultDeleteEmptyFolders={settings.deleteEmptyFolders} onReset={organizer.resetEdits} onApply={organizer.applyPlan} />
        )}
        {applied && (
          <Alert role="status" tabIndex={-1} ref={appliedFeedback} className="border-primary/20 bg-accent text-accent-foreground">
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>{applied.manifest.moves.length === applied.expectedMoves ? 'Changes applied' : 'Some moves were skipped'}</AlertTitle>
            <AlertDescription>
              {applied.expectedMoves > 0 && `${applied.manifest.moves.length} of ${applied.expectedMoves} moves completed. `}
              {deletedCount} empty {deletedCount === 1 ? 'folder' : 'folders'} deleted. See Undo History for the recorded changes.
            </AlertDescription>
          </Alert>
        )}
      </main>
      <SettingsDialog open={settingsOpen} state={state} organizer={organizer}
        onOpenChange={setSettingsOpen} onCloseAutoFocus={(event) => {
          event.preventDefault()
          settingsTrigger.current?.focus()
        }} />
    </>
  )
}
