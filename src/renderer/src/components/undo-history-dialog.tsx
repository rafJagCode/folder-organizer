import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, History, Undo2 } from 'lucide-react'
import type { OrganizerState } from '@renderer/lib/organizer'
import { ErrorAlert } from './error-alert'
import { Alert, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'

const historyDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })

function moveLabel(count: number) {
  return `${count} ${count === 1 ? 'move' : 'moves'}`
}

function emptyFolderLabel(count: number) {
  return `${count} empty ${count === 1 ? 'folder' : 'folders'}`
}

interface UndoHistoryDialogProps {
  state: OrganizerState
  onUndo: (id: string) => Promise<void>
}

export function UndoHistoryDialog({ state, onUndo }: UndoHistoryDialogProps) {
  const { busy, history, historyError, undoError, undone } = state
  const restoredFolderCount = undone?.deletedEmptyDirs.filter(directory => !undone.createdDirs.includes(directory)).length ?? 0
  const isUndoing = busy === 'undo'
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const undoTrigger = useRef<HTMLButtonElement>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (submitted && undone && !isUndoing) feedbackRef.current?.focus()
  }, [submitted, undone, isUndoing])

  function cancelUndo() {
    setPendingId(null)
    undoTrigger.current?.focus()
  }

  async function confirmUndo(id: string) {
    setSubmitted(true)
    await onUndo(id)
    setPendingId(null)
  }

  return (
    <Dialog onOpenChange={(open) => {
      if (open) return
      setPendingId(null)
      setSubmitted(false)
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="bg-card">
          <History aria-hidden="true" className="text-muted-foreground" /> Undo History
          {history && <Badge variant="secondary" className="min-w-5 px-1.5 tabular-nums" aria-hidden="true">{history.length}</Badge>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Undo History</DialogTitle>
          <DialogDescription>Review and revert past organization runs.</DialogDescription>
        </DialogHeader>
        {historyError && <ErrorAlert error={historyError} />}
        {submitted && undoError && <ErrorAlert error={undoError} />}
        {isUndoing && <p role="status" className="text-sm text-muted-foreground">Undoing changes…</p>}
        {submitted && undone && !isUndoing && (
          <Alert role="status" tabIndex={-1} ref={feedbackRef} className="border-primary/20 bg-accent text-accent-foreground">
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>
              Run reverted. {undone.moves.length > 0 && `${moveLabel(undone.moves.length)} undone. `}
              {restoredFolderCount > 0 && `${emptyFolderLabel(restoredFolderCount)} restored.`}
            </AlertTitle>
          </Alert>
        )}
        {busy === 'loading' && !history && <p role="status" className="text-sm text-muted-foreground">Loading undo history…</p>}
        {history?.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No organization history yet.</p>
        ) : history && (
          <ul className="space-y-2.5">
            {history.map((manifest) => {
              const { id, createdAt, rootPath, status, moves, deletedEmptyDirs } = manifest
              const isPending = pendingId === id

              return (
                <li key={id} className="min-w-0 space-y-3 rounded-lg border p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <time dateTime={createdAt} className="text-sm font-medium">
                      {historyDate.format(new Date(createdAt))}
                    </time>
                    <Badge variant={status === 'applied' ? 'default' : 'secondary'} className="capitalize">{status}</Badge>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{rootPath}</p>
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1 pt-1.5 text-sm text-muted-foreground">
                      {moves.length > 0 && (
                        <details>
                          <summary className="w-fit cursor-pointer rounded-sm">{moveLabel(moves.length)}</summary>
                          <ul className="mt-2 space-y-1 border-t pt-2 font-mono text-xs [overflow-wrap:anywhere]">
                            {moves.map(({ from, to }) => <li key={from}>{from} → {to}</li>)}
                          </ul>
                        </details>
                      )}
                      {(deletedEmptyDirs.length > 0 || !moves.length) && (
                        <p>{emptyFolderLabel(deletedEmptyDirs.length)} deleted during Apply</p>
                      )}
                    </div>
                    {status === 'applied' && (
                      <Button type="button" size="sm" variant="outline" aria-expanded={isPending} disabled={Boolean(busy)}
                        onClick={(event) => {
                          undoTrigger.current = event.currentTarget
                          setSubmitted(false)
                          setPendingId(isPending ? null : id)
                        }}>
                        <Undo2 aria-hidden="true" /> Undo
                      </Button>
                    )}
                  </div>
                  {isPending && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/50 p-3">
                      <p className="text-sm">Revert this run?</p>
                      <div className="ml-auto flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" autoFocus disabled={isUndoing} onClick={cancelUndo}>Cancel</Button>
                        <Button type="button" size="sm" disabled={Boolean(busy)} onClick={() => confirmUndo(id)}>
                          {isUndoing ? 'Undoing…' : 'Confirm Undo'}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
