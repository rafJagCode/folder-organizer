import { ArrowRight, CheckCircle2, CircleAlert, FileCheck2, FileText, Folder, FolderInput, LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react'
import type { FileEntry, PlannedOperation, ValidationResult } from '@shared/ipc'
import { formatFileSize } from '@renderer/lib/format-file-size'
import { movingOperations, type BusyAction, type PlanDraft } from '@renderer/lib/organizer'
import { ErrorAlert } from './error-alert'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card, CardContent, CardFooter, CardHeader } from './ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'
import { ScrollArea } from './ui/scroll-area'
import { Switch } from './ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table'

interface PlanPreviewPanelProps {
  plan: PlanDraft
  entries: FileEntry[]
  busy: BusyAction | null
  onEditOperation: (operation: PlannedOperation) => void
  onReset: () => void
  onApply: () => void
}

function PlanValidation({ validation, itemCount }: { validation: ValidationResult; itemCount: number }) {
  const { valid, errors, warnings } = validation
  const hasWarnings = warnings.length > 0
  const Icon = valid ? (hasWarnings ? TriangleAlert : CheckCircle2) : CircleAlert
  const color = hasWarnings
    ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'

  return (
    <Alert variant={valid ? 'default' : 'destructive'} role={valid ? 'status' : 'alert'}
      className={valid ? color : 'border-destructive/30 bg-destructive/5'}>
      <Icon aria-hidden="true" />
      <AlertTitle>{valid ? (hasWarnings ? 'Plan valid with warnings' : 'Plan valid · 1:1 parity') : 'Review plan errors'}</AlertTitle>
      <AlertDescription>
        {valid && <p>Every scanned item appears exactly once in the plan ({itemCount} total).</p>}
        {errors.length > 0 && (
          <ul id="plan-validation-errors" className="list-disc space-y-0.5 pl-4 [overflow-wrap:anywhere]">
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        )}
        {hasWarnings && (
          <ul aria-label="Warnings" className="list-disc space-y-0.5 pl-4 [overflow-wrap:anywhere]">
            {warnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  )
}

interface PlanSummaryProps {
  movesFolders: boolean
  moveCount: number
  keepCount: number
  destinationCount: number
}

function PlanSummary({ movesFolders, moveCount, keepCount, destinationCount }: PlanSummaryProps) {
  const stats = [
    { label: movesFolders ? 'Items to move' : 'Files to move', count: moveCount, icon: FolderInput },
    { label: 'Kept unchanged', count: keepCount, icon: FileCheck2 },
    { label: 'Destination folders', count: destinationCount, icon: Folder }
  ]

  return (
    <dl className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Plan summary">
      {stats.map(({ label, count, icon: Icon }) => (
        <div key={label} className="grid items-start gap-1.5 rounded-lg border bg-muted/35 px-3 py-2.5 sm:flex sm:items-center sm:gap-3 sm:px-4">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground sm:size-9">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-xs leading-tight text-muted-foreground">{label}</dt>
            <dd className="text-lg leading-tight font-semibold tabular-nums sm:text-xl">{count}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}

interface PlanRowProps {
  operation: PlannedOperation
  entry: FileEntry | undefined
  disabled: boolean
  showReason: boolean
  onEdit: (operation: PlannedOperation) => void
}

function PlanRow({ operation, entry, disabled, showReason, onEdit }: PlanRowProps) {
  const { sourceRelativePath, targetRelativePath, action, reason } = operation
  const isMove = action === 'move'
  const SourceIcon = entry?.type === 'folder' ? Folder : FileText

  return (
    <TableRow>
      <TableCell className="py-3 pl-4 whitespace-normal">
        <div className="flex items-start gap-2.5">
          <SourceIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <span className="block font-mono text-xs font-medium [overflow-wrap:anywhere]">{sourceRelativePath}</span>
            {entry && (
              <Badge variant="outline" className="max-w-full rounded font-mono text-[0.6875rem] text-muted-foreground">
                {entry.type === 'folder' ? 'Folder' : `${entry.ext || 'File'} · ${formatFileSize(entry.size)}`}
              </Badge>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Input type="text" spellCheck={false} autoComplete="off" disabled={!isMove || disabled}
          aria-label={`Destination for ${sourceRelativePath}`}
          className="h-8 bg-card font-mono text-xs md:text-xs" value={isMove ? targetRelativePath : sourceRelativePath}
          onChange={(event) => onEdit({ ...operation, targetRelativePath: event.target.value })} />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Switch size="sm" checked={isMove} disabled={disabled} aria-label={`Move ${sourceRelativePath}`}
            onCheckedChange={(checked) => onEdit({ ...operation, action: checked ? 'move' : 'keep' })} />
          <span aria-hidden="true" className={isMove ? 'text-xs font-medium text-accent-foreground' : 'text-xs text-muted-foreground'}>
            {isMove ? 'Move' : 'Keep'}
          </span>
        </div>
      </TableCell>
      {showReason && (
        <TableCell className="pr-4 whitespace-normal">
          {reason && <Badge variant="secondary" className="max-w-full rounded-md text-xs whitespace-normal">{reason}</Badge>}
        </TableCell>
      )}
    </TableRow>
  )
}

export function PlanPreviewPanel({
  plan: { draft, original, review }, entries, busy, onEditOperation, onReset, onApply
}: PlanPreviewPanelProps) {
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]))
  const showReason = draft.operations.some(({ reason }) => Boolean(reason))
  const validation = review.status === 'checked' ? review.result : null
  const validatedPlan = validation?.valid ? validation.sanitizedPlan : null
  const moves = movingOperations(validatedPlan ?? draft)
  const movesFolders = moves.some(({ id }) => entriesById.get(id)?.type === 'folder')
  const destinations = new Set(moves.map(({ targetRelativePath }) => {
    const path = targetRelativePath.replaceAll('\\', '/')
    return path.slice(0, Math.max(0, path.lastIndexOf('/'))).toLowerCase()
  }))
  const hasEdits = draft !== original && draft.operations.some((operation, index) => {
    const prior = original.operations[index]
    return prior.action !== operation.action || prior.targetRelativePath !== operation.targetRelativePath
  })
  const unit = movesFolders ? 'item' : 'file'
  const moveLabel = `${moves.length} ${unit}${moves.length === 1 ? '' : 's'}`
  const canApply = !busy && Boolean(validatedPlan) && moves.length > 0

  return (
    <section id="plan-preview" aria-labelledby="plan-preview-title" className="min-w-0 scroll-mt-4">
      <Card className="gap-4 py-0 shadow-xs">
        <CardHeader className="gap-1 px-5 pt-5 sm:px-6">
          <h2 id="plan-preview-title" className="text-lg font-semibold tracking-tight">Dry-Run Plan Preview</h2>
          <p className="text-sm text-muted-foreground">Edit destination paths or switch a row to Keep to leave it in place.</p>
        </CardHeader>
        <CardContent className="grid gap-4 px-5 sm:px-6">
          {review.status === 'pending' && (
            <Alert role="status" aria-busy="true">
              <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
              <AlertTitle>Validating the plan…</AlertTitle>
            </Alert>
          )}
          {review.status === 'failed' && <ErrorAlert error={review.error} />}
          {validation && <PlanValidation validation={validation} itemCount={entries.length} />}
          <PlanSummary movesFolders={movesFolders} moveCount={moves.length}
            keepCount={draft.operations.length - moves.length} destinationCount={destinations.size} />
          <ScrollArea horizontal className="rounded-lg border [&_[data-slot=scroll-area-viewport]]:max-h-[24rem]">
            <Table aria-labelledby="plan-preview-title" scrollable className="min-w-[39rem] table-fixed">
              <TableHeader className="sticky top-0 z-10 bg-secondary text-xs text-muted-foreground shadow-[0_1px_0_var(--border)]">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[29%] pl-4">Before</TableHead>
                  <TableHead>
                    <span className="flex items-center gap-2"><ArrowRight className="size-3.5" aria-hidden="true" />After</span>
                  </TableHead>
                  <TableHead className="w-24">Action</TableHead>
                  {showReason && <TableHead className="w-36 pr-4">Suggestion</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.operations.map((operation, index) => (
                  <PlanRow key={`${operation.id}-${index}`} operation={operation} entry={entriesById.get(operation.id)}
                    disabled={Boolean(busy)} showReason={showReason} onEdit={onEditOperation} />
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
        <CardFooter className="flex-wrap justify-between gap-3 rounded-b-xl border-t bg-muted/25 px-5 py-3.5 sm:px-6 [&.border-t]:pt-3.5">
          <span className="text-xs text-muted-foreground">
            {validatedPlan && (moves.length > 0 ? `${moveLabel} ready to move` : 'No moves selected')}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={Boolean(busy) || !hasEdits} onClick={onReset} className="bg-card">
              <RotateCcw aria-hidden="true" /> Reset Changes
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" disabled={!canApply} aria-busy={busy === 'apply'}>
                  {busy === 'apply' ? 'Applying Changes…' : 'Apply Changes'} <ArrowRight aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card">
                <DialogHeader>
                  <DialogTitle>Apply Changes?</DialogTitle>
                  <DialogDescription>Move {moveLabel} in the selected folder. You can revert the run from Undo History.</DialogDescription>
                </DialogHeader>
                <p className="rounded-md border bg-muted/40 p-3 font-mono text-xs [overflow-wrap:anywhere]">{draft.rootPath}</p>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
                  <DialogClose asChild><Button type="button" disabled={!canApply} onClick={onApply}>Confirm Apply</Button></DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardFooter>
      </Card>
    </section>
  )
}
