import { posix, win32 } from 'node:path'
import type { FileEntry, OrganizationPlan, PlannedOperation, ValidationResult } from '@shared/ipc'
import { OrganizationPlanSchema } from '@shared/schemas'

const invalidWindowsCharacter = /[<>:"|?*\x00-\x1f]/
const windowsDeviceName = /^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9¹²³]|LPT[1-9¹²³]) *(?:\.|$)/i

export function sanitizeRelativePath(relPath: string): string {
  const normalized = relPath.replaceAll('\\', '/')
  if (normalized.startsWith('/') || invalidWindowsCharacter.test(normalized)) {
    throw new Error(`Invalid relative path ${JSON.stringify(relPath)}`)
  }

  const parts = normalized.split('/').filter(part => part && part !== '.')
  // Windows can strip trailing spaces or dots when opening a path.
  if (!parts.length || parts.some(part => part === '..' || /[ .]$/.test(part) || windowsDeviceName.test(part))) {
    throw new Error(`Invalid relative path ${JSON.stringify(relPath)}`)
  }

  return parts.join('/')
}

export function validateOrganizationPlan(
  rootPath: string,
  entries: FileEntry[],
  plan: OrganizationPlan,
  allowRename: boolean
): ValidationResult {
  const parsedPlan = OrganizationPlanSchema.safeParse(plan)
  if (!parsedPlan.success) {
    return {
      valid: false,
      errors: parsedPlan.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`),
      warnings: [],
      sanitizedPlan: null
    }
  }

  const paths = process.platform === 'win32' || /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(rootPath) ? win32 : posix
  const absoluteRoot = paths.resolve(rootPath)
  if (!rootPath.trim() || !parsedPlan.data.rootPath.trim() || paths.relative(absoluteRoot, parsedPlan.data.rootPath)) {
    return { valid: false, errors: ['The plan root does not match the scan root'], warnings: [], sanitizedPlan: null }
  }

  function resolveRelativePath(relativePath: string): string {
    const sanitized = sanitizeRelativePath(relativePath)
    const resolved = paths.relative(absoluteRoot, paths.resolve(absoluteRoot, sanitized))
    if (!resolved || resolved === '..' || resolved.startsWith(`..${paths.sep}`) || paths.isAbsolute(resolved)) {
      throw new Error(`Path must stay inside the scan root: ${JSON.stringify(relativePath)}`)
    }
    return sanitized
  }

  const errors: string[] = []
  const entriesById = new Map<string, FileEntry>()
  for (const entry of entries) {
    if (entriesById.has(entry.id)) errors.push(`Duplicate scanned item ID: ${entry.id}`)
    entriesById.set(entry.id, entry)
  }

  const seenIds = new Set<string>()
  const operations: PlannedOperation[] = []
  for (const operation of parsedPlan.data.operations) {
    const { id, action } = operation
    if (seenIds.has(id)) errors.push(`Duplicate operation ID: ${id}`)
    seenIds.add(id)

    const entry = entriesById.get(id)
    if (!entry) {
      errors.push(`Unknown operation ID: ${id}`)
      continue
    }

    try {
      const sourceRelativePath = resolveRelativePath(operation.sourceRelativePath)
      const targetRelativePath = resolveRelativePath(operation.targetRelativePath)
      const scannedPath = resolveRelativePath(entry.relativePath)

      if (sourceRelativePath !== scannedPath) errors.push(`Source path does not match scanned item: ${id}`)
      if (action === 'keep' && targetRelativePath !== scannedPath) {
        errors.push(`Keep operation changes the path of scanned item: ${id}`)
      }
      if (action === 'move' && !allowRename && posix.basename(targetRelativePath) !== posix.basename(scannedPath)) {
        errors.push(`Renaming is disabled for scanned item: ${id}`)
      }

      operations.push({ ...operation, sourceRelativePath, targetRelativePath })
    } catch (error) {
      errors.push(`Invalid path for scanned item ${id}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  for (const id of entriesById.keys()) {
    if (!seenIds.has(id)) errors.push(`Missing operation for scanned item: ${id}`)
  }

  const valid = errors.length === 0
  return { valid, errors, warnings: [], sanitizedPlan: valid ? { rootPath, operations } : null }
}
