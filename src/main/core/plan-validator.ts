import type { FileEntry, OrganizationPlan, ValidationResult } from '@shared/ipc'

export function sanitizeRelativePath(relPath: string): string {
  throw new Error('Not implemented')
}

export function validateOrganizationPlan(
  rootPath: string,
  entries: FileEntry[],
  plan: OrganizationPlan,
  allowRename: boolean
): ValidationResult {
  throw new Error('Not implemented')
}
