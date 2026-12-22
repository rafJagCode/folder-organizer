import { useMemo, useState } from 'react'
import { ChevronDown, File, List } from 'lucide-react'
import type { FileEntry } from '@shared/ipc'
import { formatFileSize } from '@renderer/lib/format-file-size'
import { buildScanTree } from '@renderer/lib/tree'
import { FolderTree } from './folder-tree'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'

function EntryDetails({ entry }: { entry: FileEntry }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
      <Badge variant="outline" className="rounded font-mono text-muted-foreground">
        {entry.type === 'folder' ? 'Folder' : entry.ext || 'File'}
      </Badge>
      <span><span className="sr-only">Size </span>{formatFileSize(entry.size)}</span>
      <span>Modified <time dateTime={entry.modifiedAt}>{entry.modifiedAt}</time></span>
    </div>
  )
}

function FileRow({ entry }: { entry: FileEntry }) {
  return (
    <div className="flex min-w-[12rem] flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-md px-2 py-1.5 hover:bg-muted/40">
      <div className="flex min-w-0 items-center gap-1.5">
        <File className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate text-sm font-medium" title={entry.relativePath}>{entry.name}</span>
      </div>
      <EntryDetails entry={entry} />
    </div>
  )
}

interface ScannedItemsProps {
  entries: FileEntry[] | null
  hasPendingChanges: boolean
  isScanning: boolean
}

export function ScannedItems({ entries, hasPendingChanges, isScanning }: ScannedItemsProps) {
  const [expanded, setExpanded] = useState(true)
  const tree = useMemo(() => buildScanTree(entries ?? []), [entries])
  const count = entries?.length ?? 0

  return (
    <section aria-labelledby="scanned-items-title" aria-busy={isScanning} className="min-w-0">
      <Card className="gap-0 overflow-hidden py-0 shadow-xs">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
              <List className="size-4" aria-hidden="true" />
            </span>
            <h3 id="scanned-items-title" className="text-base font-semibold tracking-tight">Scanned items</h3>
            <Badge variant="secondary" role="status" className="font-medium text-muted-foreground">
              {count} {count === 1 ? 'item' : 'items'}
            </Badge>
          </div>
          <Button type="button" variant="ghost" size="sm" className="text-muted-foreground"
            aria-label={expanded ? 'Collapse scanned items' : 'Expand scanned items'}
            aria-expanded={expanded} aria-controls="scan-results" onClick={() => setExpanded(previous => !previous)}>
            <span className="hidden sm:inline">{expanded ? 'Collapse' : 'Expand'}</span>
            <ChevronDown className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden="true" />
          </Button>
        </div>
        {hasPendingChanges && (
          <p role="status" className="border-t bg-accent/50 px-5 py-2 text-xs text-accent-foreground">
            Scan again to apply your changes.
          </p>
        )}
        <div id="scan-results" className="overflow-x-auto border-t" hidden={!expanded}>
          {count > 0 ? (
            <FolderTree nodes={tree} label="Scanned folders and files"
              renderItem={({ item }) => <FileRow entry={item} />}
              renderFolderDetails={({ item }) => item && <EntryDetails entry={item} />} />
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              {isScanning ? 'Scanning…' : entries ? 'No items match the current scan options.' : 'Scan the selected folder to see its contents.'}
            </p>
          )}
        </div>
      </Card>
    </section>
  )
}
