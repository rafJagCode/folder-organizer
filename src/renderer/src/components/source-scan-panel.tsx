import { Folder, FolderOpen, LoaderCircle, ScanLine } from 'lucide-react'
import type { ScanOptions, ScanScope } from '@shared/ipc'
import type { BusyAction } from '@renderer/lib/organizer'
import { ExclusionsEditor } from './exclusions-editor'
import { ScanScopeSelect, scopeDescriptions } from './scan-scope-select'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Input } from './ui/input'
import { Label } from './ui/label'

interface SourceScanPanelProps {
  options: ScanOptions
  busy: BusyAction | null
  onSelectFolder: () => void
  onScopeChange: (scope: ScanScope) => void
  onExclusionsChange: (exclusions: string[]) => void
  onScan: () => void
}

export function SourceScanPanel({
  options, busy, onSelectFolder, onScopeChange, onExclusionsChange, onScan
}: SourceScanPanelProps) {
  return (
    <Card className="gap-0 py-0 shadow-xs">
      <CardContent className="space-y-3 px-5 py-5 sm:px-6">
        <Label htmlFor="source-path">Source folder</Label>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative min-w-0">
            <Folder className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="source-path" value={options.rootPath} title={options.rootPath} readOnly placeholder="No folder selected"
              className="h-10 bg-muted/55 pl-9 font-mono" />
          </div>
          <Button type="button" variant="outline" size="lg" className="bg-card" disabled={Boolean(busy)}
            aria-busy={busy === 'select'} onClick={onSelectFolder}>
            <FolderOpen aria-hidden="true" /> {busy === 'select' ? 'Selecting Folder…' : 'Select Folder'}
          </Button>
          <Button type="button" size="lg" disabled={Boolean(busy) || !options.rootPath}
            aria-busy={busy === 'scan'} onClick={onScan} className="shadow-xs">
            {busy === 'scan' ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <ScanLine aria-hidden="true" />}
            {busy === 'scan' ? 'Scanning Folder…' : 'Scan Folder'}
          </Button>
        </div>
      </CardContent>
      <CardContent className="grid gap-5 rounded-b-xl border-t bg-muted/30 px-5 py-5 sm:grid-cols-[minmax(9rem,0.82fr)_minmax(0,2fr)] sm:gap-6 sm:px-6">
        <div className="space-y-3">
          <Label htmlFor="scan-scope">Scan scope</Label>
          <ScanScopeSelect id="scan-scope" describedBy="scan-scope-description" value={options.scope}
            disabled={Boolean(busy)} onChange={onScopeChange} />
          <p id="scan-scope-description" className="text-xs leading-relaxed text-muted-foreground">
            {scopeDescriptions[options.scope]}
          </p>
        </div>
        <ExclusionsEditor exclusions={options.exclusions} disabled={Boolean(busy)} onChange={onExclusionsChange} />
      </CardContent>
    </Card>
  )
}
