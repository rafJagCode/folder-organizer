import { FolderOpen, History, Settings } from 'lucide-react'
import type { OperationManifest } from '@shared/ipc'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'

interface AppHeaderProps {
  history: OperationManifest[]
  onOpenSettings: (trigger: HTMLButtonElement) => void
}

const historyDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export function AppHeader({ history, onOpenSettings }: AppHeaderProps) {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <FolderOpen className="size-5" aria-hidden="true" />
          </span>
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Folder Organizer</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" className="bg-card">
                <History aria-hidden="true" className="text-muted-foreground" />
                Undo History
                <Badge variant="secondary" className="min-w-5 px-1.5 tabular-nums">{history.length}</Badge>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card">
              <DialogHeader>
                <DialogTitle>Undo History</DialogTitle>
                <DialogDescription>Past organization runs for the sample folders.</DialogDescription>
              </DialogHeader>
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No organization history yet.</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((manifest) => (
                    <li key={manifest.id} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <time dateTime={manifest.createdAt} className="text-sm font-medium">
                          {historyDate.format(new Date(manifest.createdAt))}
                        </time>
                        <Badge variant={manifest.status === 'applied' ? 'default' : 'secondary'} className="capitalize">
                          {manifest.status}
                        </Badge>
                      </div>
                      <p className="my-2 font-mono text-xs break-all text-muted-foreground">{manifest.rootPath}</p>
                      <details className="text-sm">
                        <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground">
                          {manifest.moves.length} {manifest.moves.length === 1 ? 'move' : 'moves'}
                        </summary>
                        <ul className="mt-2 space-y-1 border-t pt-2 font-mono text-xs break-all">
                          {manifest.moves.map(({ from, to }) => <li key={from}>{from} → {to}</li>)}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              )}
            </DialogContent>
          </Dialog>
          <Button type="button" variant="outline" aria-haspopup="dialog" className="bg-card"
            onClick={(event) => onOpenSettings(event.currentTarget)}>
            <Settings aria-hidden="true" className="text-muted-foreground" /> Settings
          </Button>
        </div>
      </div>
    </header>
  )
}
