import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, History, Undo2 } from 'lucide-react'
import type { OperationManifest } from '@shared/ipc'
import { Alert, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'

const historyDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' })

function moveLabel(count: number) {
  return `${count} ${count === 1 ? 'move' : 'moves'}`
}

interface UndoHistoryDialogProps {
  history: OperationManifest[]
  onUndo: (id: string) => void
}

export function UndoHistoryDialog({ history, onUndo }: UndoHistoryDialogProps) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<OperationManifest | null>(null)
  const undoTrigger = useRef<HTMLButtonElement>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (feedback) feedbackRef.current?.focus()
  }, [feedback])

  function cancelUndo() {
    setPendingId(null)
    undoTrigger.current?.focus()
  }

  function confirmUndo(manifest: OperationManifest) {
    onUndo(manifest.id)
    setPendingId(null)
    setFeedback(manifest)
  }

  return (
    <Dialog onOpenChange={(open) => {
      if (open) return
      setPendingId(null)
      setFeedback(null)
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="bg-card">
          <History aria-hidden="true" className="text-muted-foreground" /> Undo History
          <Badge variant="secondary" className="min-w-5 px-1.5 tabular-nums" aria-hidden="true">{history.length}</Badge>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Undo History</DialogTitle>
          <DialogDescription>Review and revert past organization runs for the sample folders.</DialogDescription>
        </DialogHeader>
        {feedback && (
          <Alert role="status" tabIndex={-1} ref={feedbackRef} className="border-primary/20 bg-accent text-accent-foreground">
            <CheckCircle2 aria-hidden="true" />
            <AlertTitle>Run reverted. {moveLabel(feedback.moves.length)} undone.</AlertTitle>
          </Alert>
        )}
        {history.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No organization history yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {history.map((manifest) => {
              const { id, createdAt, rootPath, status, moves } = manifest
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
                    <details className="min-w-0 pt-1.5 text-sm">
                      <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground">{moveLabel(moves.length)}</summary>
                      <ul className="mt-2 space-y-1 border-t pt-2 font-mono text-xs [overflow-wrap:anywhere]">
                        {moves.map(({ from, to }) => <li key={from}>{from} → {to}</li>)}
                      </ul>
                    </details>
                    {status === 'applied' && (
                      <Button type="button" size="sm" variant="outline" aria-expanded={isPending}
                        onClick={(event) => {
                          undoTrigger.current = event.currentTarget
                          setFeedback(null)
                          setPendingId(isPending ? null : id)
                        }}>
                        <Undo2 aria-hidden="true" /> Undo
                      </Button>
                    )}
                  </div>
                  {isPending && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/50 p-3">
                      <p className="text-sm">Undo {moveLabel(moves.length)} from this sample run?</p>
                      <div className="ml-auto flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" autoFocus onClick={cancelUndo}>Cancel</Button>
                        <Button type="button" size="sm" onClick={() => confirmUndo(manifest)}>Confirm Undo</Button>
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
