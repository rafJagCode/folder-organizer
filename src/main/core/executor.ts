import type { OperationManifest, OrganizationPlan } from '@shared/ipc'

export function resolveNameCollision(existingPaths: Set<string>, targetRelPath: string): string {
  throw new Error('Not implemented')
}

export async function executeOrganizationPlan(params: {
  rootPath: string
  plan: OrganizationPlan
  saveManifestFn: (manifest: OperationManifest) => Promise<void>
}): Promise<OperationManifest> {
  throw new Error('Not implemented')
}

export async function rollbackOperationManifest(manifest: OperationManifest): Promise<OperationManifest> {
  throw new Error('Not implemented')
}
