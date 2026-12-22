import { useId, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { ArrowRight, CheckCircle2, CircleAlert, File, FileCheck2, Folder, FolderInput, LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react'
import type { FileEntry, PlannedOperation, ValidationResult } from '@shared/ipc'
import { formatFileSize } from '@renderer/lib/format-file-size'
import { movingOperations, type BusyAction, type PlanDraft } from '@renderer/lib/organizer'
import { buildPlanTree } from '@renderer/lib/tree'
import { ErrorAlert } from './error-alert'
import { FolderTree } from './folder-tree'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card, CardContent, CardFooter, CardHeader } from './ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { ScrollArea } from './ui/scroll-area'
import { Switch } from './ui/switch'

interface PlanPreviewPanelProps {
  plan: PlanDraft
  entries: FileEntry[]
  busy: BusyAction | null
  defaultDeleteEmptyFolders: boolean
  onEditOperation: (operation: PlannedOperation) => void
  onReset: () => void
  onApply: (deleteEmptyFolders: boolean) => void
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
  switchRef?: Ref<HTMLButtonElement>
  onFocusDestination: (operation: PlannedOperation) => void
  onBlurRow: () => void
  onEditDestination: (operation: PlannedOperation) => void
  onEditAction: (operation: PlannedOperation) => void
}

function PlanRow({
  operation, entry, disabled, switchRef, onFocusDestination, onBlurRow, onEditDestination, onEditAction
}: PlanRowProps) {
  const { sourceRelativePath, targetRelativePath, action, reason } = operation
  const isMove = action === 'move'
  const SourceIcon = entry?.type === 'folder' ? Folder : File

  return (
    <div className="@container min-w-[14rem] rounded-md px-2 py-2 hover:bg-muted/30"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onBlurRow()
      }}>
      <div className="grid items-start gap-2 @min-[32rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]">
        <div className="flex min-w-0 items-start gap-2">
          <SourceIcon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-xs font-medium [overflow-wrap:anywhere]">
              <span className="mr-1.5 font-sans font-normal text-muted-foreground">From</span>{sourceRelativePath}
            </p>
            {entry && (
              <Badge variant="outline" className="max-w-full rounded font-mono text-[0.6875rem] text-muted-foreground">
                {entry.type === 'folder' ? 'Folder' : `${entry.ext || 'File'} · ${formatFileSize(entry.size)}`}
              </Badge>
            )}
          </div>
        </div>
        <Input type="text" spellCheck={false} autoComplete="off" disabled={!isMove || disabled}
          aria-label={`Destination for ${sourceRelativePath}`}
          title={isMove ? targetRelativePath : sourceRelativePath}
          className="h-8 bg-card font-mono text-xs md:text-xs" value={isMove ? targetRelativePath : sourceRelativePath}
          onFocus={() => onFocusDestination(operation)}
          onChange={(event) => onEditDestination({ ...operation, targetRelativePath: event.target.value })} />
        <div className="flex h-8 items-center gap-2">
          <Switch ref={switchRef} size="sm" checked={isMove} disabled={disabled} aria-label={`Move ${sourceRelativePath}`}
            onCheckedChange={(checked) => onEditAction({ ...operation, action: checked ? 'move' : 'keep' })} />
          <Badge variant={isMove ? 'secondary' : 'outline'} className="w-12">
            {isMove ? 'Move' : 'Keep'}
          </Badge>
        </div>
        {reason && (
          <Badge variant="secondary" className="ml-6 max-w-[calc(100%-1.5rem)] rounded-md whitespace-normal [overflow-wrap:anywhere] @min-[32rem]:col-span-3">
            {reason}
          </Badge>
        )}
      </div>
    </div>
  )
}

export function PlanPreviewPanel({
  plan: { draft, original, review }, entries, busy, defaultDeleteEmptyFolders, onEditOperation, onReset, onApply
}: PlanPreviewPanelProps) {
  const [deleteEmptyFolders, setDeleteEmptyFolders] = useState(defaultDeleteEmptyFolders)
  const [editingOperation, setEditingOperation] = useState<PlannedOperation | null>(null)
  const [changedAction, setChangedAction] = useState<PlannedOperation | null>(null)
  const cleanupId = useId()
  const movedSwitch = useRef<HTMLButtonElement>(null)
  const treeContainer = useRef<HTMLDivElement>(null)
  const entriesById = useMemo(() => new Map(entries.map((entry) => [entry.id, entry])), [entries])
  const tree = useMemo(() => buildPlanTree(draft, editingOperation, entriesById), [draft, editingOperation, entriesById])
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
  const canApply = !busy && Boolean(validatedPlan) && (moves.length > 0 || deleteEmptyFolders)

  useLayoutEffect(() => {
    if (!changedAction || !draft.operations.includes(changedAction)) return
    // The switch remounts in its new group. A collapsed group has no switch to focus.
    const focusTarget = movedSwitch.current ?? treeContainer.current
    focusTarget?.focus()
    setChangedAction(null)
  }, [changedAction, draft])

  function editAction(operation: PlannedOperation) {
    setEditingOperation(null)
    setChangedAction(operation)
    onEditOperation(operation)
  }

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
          <ScrollArea ref={treeContainer} tabIndex={-1} role="region" aria-label="Proposed destination folders" horizontal
            className="rounded-lg border [&_[data-slot=scroll-area-viewport]]:max-h-[24rem]">
            <FolderTree nodes={tree} label="Proposed destination folders"
              renderItem={({ item }) => (
                <PlanRow operation={item} entry={entriesById.get(item.id)} disabled={Boolean(busy)}
                  switchRef={item === changedAction ? movedSwitch : undefined}
                  onFocusDestination={(operation) => setEditingOperation((active) => active?.id === operation.id ? active : operation)}
                  onBlurRow={() => setEditingOperation(null)} onEditDestination={onEditOperation} onEditAction={editAction} />
              )} />
          </ScrollArea>
        </CardContent>
        <CardFooter className="flex-wrap justify-between gap-3 rounded-b-xl border-t bg-muted/25 px-5 py-3.5 sm:px-6 [&.border-t]:pt-3.5">
          {validatedPlan && (
            <span className="text-xs text-muted-foreground">
              {moves.length > 0 ? `${moveLabel} ready to move` : 'No moves selected'}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
            <Button type="button" variant="outline" disabled={Boolean(busy) || !hasEdits} onClick={onReset} className="bg-card">
              <RotateCcw aria-hidden="true" /> Reset Changes
            </Button>
            <div className="flex items-center gap-2">
              <Switch id={cleanupId} checked={deleteEmptyFolders} disabled={Boolean(busy)} onCheckedChange={setDeleteEmptyFolders} />
              <Label htmlFor={cleanupId} className="leading-tight">Delete empty folders after applying</Label>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button type="button" disabled={!canApply} aria-busy={busy === 'apply'}>
                  {busy === 'apply' ? 'Applying Changes…' : 'Apply Changes'} <ArrowRight aria-hidden="true" />
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card">
                <DialogHeader>
                  <DialogTitle>Apply Changes?</DialogTitle>
                  <DialogDescription>
                    {moves.length > 0 && `Move ${moveLabel} in the selected folder. `}
                    {deleteEmptyFolders
                      ? 'Empty folders will be deleted after applying, respecting scan exclusions. '
                      : 'Empty folder cleanup is off. '}
                    You can revert the run from Undo History.
                  </DialogDescription>
                </DialogHeader>
                <p className="rounded-md border bg-muted/40 p-3 font-mono text-xs [overflow-wrap:anywhere]">{draft.rootPath}</p>
                <DialogFooter>
                  <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
                  <DialogClose asChild>
                    <Button type="button" disabled={!canApply} onClick={() => onApply(deleteEmptyFolders)}>Confirm Apply</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardFooter>
      </Card>
    </section>
  )
}
