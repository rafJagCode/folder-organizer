import { Check, Folder, FolderOpen, ScanLine } from 'lucide-react'
import type { ScanOptions, ScanScope } from '@shared/ipc'
import { SAMPLE_FOLDERS } from '@renderer/mock/sampleData'
import { ExclusionsEditor } from './exclusions-editor'
import { ScanScopeSelect, scopeDescriptions } from './scan-scope-select'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'

interface SourceScanPanelProps {
  options: ScanOptions
  onSelectFolder: (path: string) => void
  onScopeChange: (scope: ScanScope) => void
  onExclusionsChange: (exclusions: string[]) => void
  onScan: () => void
}

export function SourceScanPanel({
  options, onSelectFolder, onScopeChange, onExclusionsChange, onScan
}: SourceScanPanelProps) {
  return (
    <Card className="gap-0 py-0 shadow-xs">
      <CardContent className="space-y-3 px-5 py-5 sm:px-6">
        <Label htmlFor="source-path">Source folder</Label>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative min-w-0">
            <Folder className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="source-path" value={options.rootPath} title={options.rootPath} readOnly
              className="h-10 bg-muted/55 pl-9 font-mono" />
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="lg" className="bg-card">
                <FolderOpen aria-hidden="true" /> Select Folder
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Select Folder</DialogTitle>
                <DialogDescription>Choose a sample folder to scan.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-2">
                {SAMPLE_FOLDERS.map((path) => (
                  <DialogClose key={path} asChild>
                    <Button type="button" variant="outline"
                      className="h-auto justify-start py-2.5 text-left whitespace-normal"
                      onClick={() => onSelectFolder(path)}>
                      <Folder aria-hidden="true" className="text-primary" />
                      <span className="min-w-0 flex-1 font-mono text-xs break-all">{path}</span>
                      {options.rootPath === path && <><Check aria-hidden="true" /><span className="sr-only">Selected</span></>}
                    </Button>
                  </DialogClose>
                ))}
              </div>
            </DialogContent>
          </Dialog>
          <Button type="button" size="lg" onClick={onScan} className="shadow-xs">
            <ScanLine aria-hidden="true" /> Scan Folder
          </Button>
        </div>
      </CardContent>
      <CardContent className="grid gap-5 rounded-b-xl border-t bg-muted/30 px-5 py-5 sm:grid-cols-[minmax(9rem,0.82fr)_minmax(0,2fr)] sm:gap-6 sm:px-6">
        <div className="space-y-3">
          <Label htmlFor="scan-scope">Scan scope</Label>
          <ScanScopeSelect id="scan-scope" describedBy="scan-scope-description" value={options.scope} onChange={onScopeChange} />
          <p id="scan-scope-description" className="text-xs leading-relaxed text-muted-foreground">
            {scopeDescriptions[options.scope]}
          </p>
        </div>
        <ExclusionsEditor exclusions={options.exclusions} onChange={onExclusionsChange} />
      </CardContent>
    </Card>
  )
}
