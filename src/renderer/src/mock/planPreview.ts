import type { FileEntry, OperationManifest, OrganizationPlan, PlannedOperation, ValidationResult } from '@shared/ipc'
import { OrganizationPlanSchema } from '@shared/schemas'

export interface PlanReview {
  validation: ValidationResult
  invalidTargetIds: ReadonlySet<string>
  moveCount: number
  keepCount: number
  destinationCount: number
  movesFolders: boolean
}

function portablePath(path: string) {
  return path.replaceAll('\\', '/')
}

function pathKey(path: string) {
  return portablePath(path).toLowerCase()
}

function parentPath(path: string) {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}

function ancestors(path: string) {
  const directories: string[] = []
  for (let parent = parentPath(path); parent; parent = parentPath(parent)) directories.unshift(parent)
  return directories
}

const invalidWindowsCharacter = /[<>:"|?*\p{Cc}]/u
const reservedWindowsName = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i

function isRelativeDestination(path: string) {
  return path.split('/').every((part) =>
    part !== '' && !/[. ]$/.test(part) && !invalidWindowsCharacter.test(part) && !reservedWindowsName.test(part)
  )
}

export function reviewSamplePlan(rootPath: string, entries: FileEntry[], plan: OrganizationPlan): PlanReview {
  const errors: string[] = []
  const warnings: string[] = []
  const invalidTargetIds = new Set<string>()
  const scanById = new Map(entries.map((entry) => [entry.id, entry]))
  const scanByPath = new Map(entries.map((entry) => [pathKey(entry.relativePath), entry]))
  const seen = new Set<string>()
  const targets = new Map<string, PlannedOperation>()
  const movingFolders = new Set<string>()
  const destinations = new Set<string>()
  const operations: PlannedOperation[] = []

  function rejectTarget(operation: PlannedOperation, message: string) {
    invalidTargetIds.add(operation.id)
    errors.push(`${operation.sourceRelativePath} — ${message}`)
  }

  const parsed = OrganizationPlanSchema.safeParse(plan)
  if (!parsed.success) errors.push('The plan has an invalid format.')
  if (parsed.success && parsed.data.rootPath !== rootPath) errors.push('The plan belongs to a different source folder.')

  for (const operation of parsed.success ? parsed.data.operations : []) {
    const { id, sourceRelativePath } = operation
    const entry = scanById.get(id)
    if (!entry) {
      errors.push(`Unknown scan item ${id}.`)
      continue
    }
    if (seen.has(id)) {
      errors.push(`${entry.relativePath} appears more than once in the plan.`)
      continue
    }
    seen.add(id)
    if (sourceRelativePath !== entry.relativePath) {
      errors.push(`The source path for ${id} differs from the scan.`)
      continue
    }

    if (operation.action === 'keep') {
      operations.push({ ...operation, targetRelativePath: sourceRelativePath })
      continue
    }

    const targetRelativePath = portablePath(operation.targetRelativePath)
    if (!isRelativeDestination(targetRelativePath)) {
      rejectTarget(operation, 'Enter a relative path with valid Windows folder and file names.')
      operations.push(operation)
      continue
    }

    const source = pathKey(sourceRelativePath)
    const target = pathKey(targetRelativePath)
    if (targetRelativePath === portablePath(sourceRelativePath)) {
      warnings.push(`${sourceRelativePath} stays unchanged because its destination matches the source.`)
      operations.push({ ...operation, action: 'keep', targetRelativePath: sourceRelativePath })
      continue
    }

    if (entry.type === 'folder') {
      if (target.startsWith(`${source}/`) || entries.some(({ relativePath }) => pathKey(relativePath).startsWith(`${source}/`))) {
        rejectTarget(operation, 'Choose a destination outside the folder and keep folders that contain scanned items.')
        operations.push(operation)
        continue
      }
      movingFolders.add(source)
    }
    if (target !== source && scanByPath.has(target)) rejectTarget(operation, 'The destination is already occupied by a scanned item.')

    const other = targets.get(target)
    if (other) {
      rejectTarget(operation, `The destination is also used by ${other.sourceRelativePath}.`)
      invalidTargetIds.add(other.id)
    }
    targets.set(target, operation)
    destinations.add(parentPath(target))
    operations.push({ ...operation, targetRelativePath })
  }

  const moves = operations.filter(({ action }) => action === 'move')
  for (const operation of moves) {
    if (invalidTargetIds.has(operation.id)) continue
    const blockedParent = ancestors(pathKey(operation.targetRelativePath)).find((parent) =>
      scanByPath.get(parent)?.type === 'file' || movingFolders.has(parent) || targets.has(parent)
    )
    if (blockedParent) rejectTarget(operation, `The destination folder ${blockedParent} is used by a file or another move.`)
  }

  for (const entry of entries) {
    if (!seen.has(entry.id)) errors.push(`${entry.relativePath} is missing from the plan.`)
  }

  const valid = errors.length === 0
  return {
    validation: { valid, errors, warnings, sanitizedPlan: valid ? { rootPath, operations } : null },
    invalidTargetIds,
    moveCount: moves.length,
    keepCount: operations.length - moves.length,
    destinationCount: destinations.size,
    movesFolders: moves.some(({ id }) => scanById.get(id)?.type === 'folder')
  }
}

export function createSampleManifest(
  review: PlanReview, entries: FileEntry[], id: string, createdAt: string
): OperationManifest | null {
  const plan = review.validation.sanitizedPlan
  if (!review.validation.valid || !plan || review.moveCount === 0) return null

  const existingDirs = new Set(entries.flatMap(({ type, relativePath }) => {
    const path = pathKey(relativePath)
    const parents = ancestors(path)
    return type === 'folder' ? [...parents, path] : parents
  }))
  const createdDirs: string[] = []
  const moves = plan.operations.filter(({ action }) => action === 'move').map(({ sourceRelativePath, targetRelativePath }) => {
    for (const directory of ancestors(targetRelativePath)) {
      const key = pathKey(directory)
      if (existingDirs.has(key)) continue
      createdDirs.push(directory)
      existingDirs.add(key)
    }
    return { from: sourceRelativePath, to: targetRelativePath }
  })

  return { id, createdAt, rootPath: plan.rootPath, moves, createdDirs, status: 'applied' }
}

export function revertSampleManifest(history: OperationManifest[], id: string): OperationManifest[] {
  if (!history.some((manifest) => manifest.id === id && manifest.status === 'applied')) return history
  return history.map((manifest) => manifest.id === id ? { ...manifest, status: 'reverted' } : manifest)
}
