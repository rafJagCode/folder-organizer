import { useState } from 'react'
import { Archive, ChevronDown, FileImage, FileSpreadsheet, FileText, Folder, List, type LucideIcon } from 'lucide-react'
import type { FileEntry } from '@shared/ipc'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table'

const spreadsheetIcon = { icon: FileSpreadsheet, color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' }
const imageIcon = { icon: FileImage, color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' }
const amberIconColor = 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
const fileIcons: Record<string, { icon: LucideIcon; color: string } | undefined> = {
  '.pdf': { icon: FileText, color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
  '.xlsx': spreadsheetIcon,
  '.csv': spreadsheetIcon,
  '.jpg': imageIcon,
  '.png': imageIcon,
  '.zip': { icon: Archive, color: amberIconColor }
}
const folderIcon = { icon: Folder, color: amberIconColor }
const defaultFileIcon = { icon: FileText, color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' }
const sizeUnits = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
const sizeFormatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 })

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`

  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizeUnits.length - 1)
  return `${sizeFormatter.format(bytes / 1024 ** unit)} ${sizeUnits[unit]}`
}

function FileRow({ entry }: { entry: FileEntry }) {
  const extension = fileIcons[entry.ext]
  const { icon: Icon, color } = entry.type === 'folder' ? folderIcon : extension ?? defaultFileIcon

  return (
    <TableRow>
      <TableCell className="pl-5 font-medium">
        <div className="flex items-center gap-2.5">
          <span className={`grid size-7 shrink-0 place-items-center rounded-md ${color}`}>
            <Icon className="size-3.5" aria-hidden="true" />
          </span>
          {entry.name}
        </div>
      </TableCell>
      <TableCell>
        {entry.ext ? (
          <Badge variant="outline" className="rounded font-mono text-muted-foreground">{entry.ext}</Badge>
        ) : '—'}
      </TableCell>
      <TableCell className="text-muted-foreground capitalize">{entry.type}</TableCell>
      <TableCell className="text-right text-muted-foreground tabular-nums">{formatSize(entry.size)}</TableCell>
      <TableCell className="text-muted-foreground tabular-nums"><time dateTime={entry.modifiedAt}>{entry.modifiedAt}</time></TableCell>
      <TableCell className="pr-5 font-mono text-xs text-muted-foreground">{entry.relativePath}</TableCell>
    </TableRow>
  )
}

interface ScannedItemsProps {
  entries: FileEntry[] | null
  hasPendingChanges: boolean
}

export function ScannedItems({ entries, hasPendingChanges }: ScannedItemsProps) {
  const [expanded, setExpanded] = useState(true)
  const count = entries?.length ?? 0

  return (
    <section aria-labelledby="scanned-items-title" className="min-w-0">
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
            aria-expanded={expanded} aria-controls="scan-results" onClick={() => setExpanded(!expanded)}>
            <span className="hidden sm:inline">{expanded ? 'Collapse' : 'Expand'}</span>
            <ChevronDown className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden="true" />
          </Button>
        </div>
        {hasPendingChanges && (
          <p role="status" className="border-t bg-accent/50 px-5 py-2 text-xs text-accent-foreground">
            Scan again to apply your changes.
          </p>
        )}
        <div id="scan-results" className="border-t" hidden={!expanded}>
          {count > 0 ? (
            <Table aria-labelledby="scanned-items-title">
              <TableHeader className="bg-muted/70 text-xs text-muted-foreground">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Name</TableHead>
                  <TableHead>Extension</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead>Modified</TableHead>
                  <TableHead className="pr-5">Relative path</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{entries?.map((entry) => <FileRow key={entry.id} entry={entry} />)}</TableBody>
            </Table>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">
              {entries ? 'No items match the current scan options.' : 'Scan the selected folder to see its contents.'}
            </p>
          )}
        </div>
      </Card>
    </section>
  )
}
