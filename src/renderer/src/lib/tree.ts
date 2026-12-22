import type { FileEntry, OrganizationPlan, PlannedOperation } from '@shared/ipc'

export interface TreeFolder<T> {
  kind: 'folder'
  id: string
  name: string
  children: TreeNode<T>[]
  item?: T
  rows?: TreeItem<T>[]
}

export interface TreeItem<T> {
  kind: 'item'
  id: string
  name: string
  item: T
}

export type TreeNode<T> = TreeFolder<T> | TreeItem<T>

const names = new Intl.Collator('en')

function folder<T>(id: string, name: string): TreeFolder<T> {
  return { kind: 'folder', id, name, children: [] }
}

function pathParts(path: string, normalizeSeparators = true): string[] {
  return (normalizeSeparators ? path.replaceAll('\\', '/') : path).split('/').filter(part => part && part !== '.')
}

function folderAt<T>(root: TreeFolder<T>, folders: Map<string, TreeFolder<T>>, parts: string[]): TreeFolder<T> {
  let parent = root
  let path = root.id

  for (const name of parts) {
    path += `/${name}`
    let child = folders.get(path)
    if (!child) {
      child = folder(`folder:${path}`, name)
      folders.set(path, child)
      parent.children.push(child)
    }
    parent = child
  }

  return parent
}

function sortChildren<T>({ children }: TreeFolder<T>): void {
  children.sort((left, right) => left.kind === right.kind
    ? names.compare(left.name, right.name)
    : left.kind === 'folder' ? -1 : 1)

  for (const child of children) {
    if (child.kind === 'folder') sortChildren(child)
  }
}

export function buildScanTree(entries: readonly FileEntry[]): TreeNode<FileEntry>[] {
  const root = folder<FileEntry>('root', '')
  const folders = new Map<string, TreeFolder<FileEntry>>()
  // The scanner emits slash-separated paths. A backslash in a basename identifies a literal POSIX name.
  const normalizeSeparators = !entries.some(({ name }) => name.includes('\\'))

  for (const entry of entries) {
    const parts = pathParts(entry.relativePath, normalizeSeparators)
    if (entry.type === 'folder') {
      folderAt(root, folders, parts).item = entry
    } else {
      const parent = folderAt(root, folders, parts.slice(0, -1))
      parent.children.push({ kind: 'item', id: `item:${entry.id}`, name: entry.name, item: entry })
    }
  }

  sortChildren(root)
  return root.children
}

export function buildPlanTree(
  plan: OrganizationPlan,
  editingOperation?: PlannedOperation | null,
  entriesById?: ReadonlyMap<string, FileEntry>
): TreeNode<PlannedOperation>[] {
  const root = folder<PlannedOperation>('root', '')
  const rootMoves = folder<PlannedOperation>('group:root', 'Selected folder (root)')
  const kept = folder<PlannedOperation>('group:keep', 'Unchanged / Keep')
  const folders = new Map<string, TreeFolder<PlannedOperation>>()

  plan.operations.forEach((operation, index) => {
    // Keep the active editor mounted while its draft values change.
    const placement = editingOperation?.id === operation.id ? editingOperation : operation
    const isKept = placement.action === 'keep'
    const path = isKept ? placement.sourceRelativePath : placement.targetRelativePath
    const parts = pathParts(path)
    const row: TreeItem<PlannedOperation> = {
      kind: 'item', id: `item:${index}:${operation.id}`, name: parts.at(-1) ?? path, item: operation
    }
    const section = isKept ? kept : root
    if (parts.length && entriesById?.get(operation.id)?.type === 'folder') {
      const branch = folderAt(section, folders, parts)
      const rows = (branch.rows ??= [])
      rows.push(row)
    } else {
      const parent = !isKept && parts.length <= 1 ? rootMoves : folderAt(section, folders, parts.slice(0, -1))
      parent.children.push(row)
    }
  })

  sortChildren(root)
  for (const section of [rootMoves, kept]) {
    if (!section.children.length) continue
    sortChildren(section)
    root.children.push(section)
  }

  return root.children
}
