import { FolderOpen, Settings } from 'lucide-react'
import type { OrganizerState } from '@renderer/lib/organizer'
import { UndoHistoryDialog } from './undo-history-dialog'
import { Button } from './ui/button'

interface AppHeaderProps {
  state: OrganizerState
  onUndo: (id: string) => Promise<void>
  onOpenSettings: (trigger: HTMLButtonElement) => void
}

export function AppHeader({ state, onUndo, onOpenSettings }: AppHeaderProps) {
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
          <UndoHistoryDialog state={state} onUndo={onUndo} />
          <Button type="button" variant="outline" aria-haspopup="dialog" className="bg-card" disabled={Boolean(state.busy)}
            onClick={(event) => onOpenSettings(event.currentTarget)}>
            <Settings aria-hidden="true" className="text-muted-foreground" /> Settings
          </Button>
        </div>
      </div>
    </header>
  )
}
