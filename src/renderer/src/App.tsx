import { useState } from 'react'
import type { AppSettings, FileEntry, ScanOptions } from '@shared/ipc'
import { AppHeader } from '@renderer/components/app-header'
import { ScannedItems } from '@renderer/components/scanned-items'
import { SourceScanPanel } from '@renderer/components/source-scan-panel'
import { Badge } from '@renderer/components/ui/badge'
import { SAMPLE_FOLDERS, SAMPLE_HISTORY, SAMPLE_MODELS, SAMPLE_SETTINGS, scanSampleFolder } from '@renderer/mock/sampleData'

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
  const [options, setOptions] = useState(initialOptions)
  const [result, setResult] = useState<ScanResult | null>(() => ({
    options: initialOptions,
    entries: scanSampleFolder(initialOptions)
  }))

  function selectFolder(rootPath: string) {
    if (rootPath === options.rootPath) return

    setOptions({ ...options, rootPath, scope: settings.defaultScope })
    setResult(null)
  }

  const hasPendingChanges = result !== null && (
    result.options.scope !== options.scope ||
    result.options.exclusions.length !== options.exclusions.length ||
    result.options.exclusions.some((exclusion) => !options.exclusions.includes(exclusion))
  )

  return (
    <>
      <AppHeader history={SAMPLE_HISTORY} models={SAMPLE_MODELS} settings={settings} onSaveSettings={setSettings} />
      <main className="mx-auto max-w-6xl px-4 pt-7 pb-10 sm:px-8 sm:pt-8">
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
            onScopeChange={(scope) => setOptions({ ...options, scope })}
            onExclusionsChange={(exclusions) => setOptions({ ...options, exclusions })}
            onScan={() => setResult({ options, entries: scanSampleFolder(options) })}
          />
          <ScannedItems entries={result?.entries ?? null} hasPendingChanges={hasPendingChanges} />
        </section>
      </main>
    </>
  )
}
