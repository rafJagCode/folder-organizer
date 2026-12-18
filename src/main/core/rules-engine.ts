import type { FileEntry, OrganizationPlan, RuleStrategy } from '@shared/ipc'

export function generateRulesPlan(
  rootPath: string,
  entries: FileEntry[],
  strategy: RuleStrategy
): OrganizationPlan {
  throw new Error('Not implemented')
}
