import { useId, useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Folder } from 'lucide-react'
import type { TreeFolder, TreeItem, TreeNode } from '@renderer/lib/tree'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

interface FolderTreeProps<T> {
  nodes: TreeNode<T>[]
  label: string
  renderItem: (node: TreeItem<T>) => ReactNode
  renderFolderDetails?: (node: TreeFolder<T>) => ReactNode
}

interface TreeListProps<T> extends Omit<FolderTreeProps<T>, 'label'> {
  collapsed: ReadonlySet<string>
  onToggle: (id: string) => void
}

function expandableIds<T>(nodes: TreeNode<T>[]): string[] {
  return nodes.flatMap((node) => node.kind === 'folder' && node.children.length > 0
    ? [node.id, ...expandableIds(node.children)]
    : [])
}

function FolderBranch<T>({ node, collapsed, onToggle, renderItem, renderFolderDetails }:
  Omit<TreeListProps<T>, 'nodes'> & { node: TreeFolder<T> }) {
  const childrenId = useId()
  const count = node.children.length
  const expanded = !collapsed.has(node.id)
  const Chevron = expanded ? ChevronDown : ChevronRight
  const label = (
    <>
      {count > 0
        ? <Chevron className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        : <span className="w-4 shrink-0" aria-hidden="true" />}
      <Folder className="size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
      <span className="min-w-0 truncate" title={node.name}>{node.name}</span>
      <Badge variant="secondary" className="tabular-nums">{count} {count === 1 ? 'item' : 'items'}</Badge>
    </>
  )

  return (
    <li className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md bg-muted/40 py-0.5 pr-2">
        {count > 0 ? (
          <Button type="button" variant="ghost" size="sm" className="min-w-0 shrink justify-start px-2"
            aria-expanded={expanded} aria-controls={childrenId} onClick={() => onToggle(node.id)}>
            {label}
          </Button>
        ) : (
          <span className="flex h-8 min-w-0 items-center gap-1.5 px-2 text-sm font-medium">{label}</span>
        )}
        {renderFolderDetails?.(node)}
      </div>
      {node.rows?.map(row => <div key={row.id}>{renderItem(row)}</div>)}
      {count > 0 && (
        <ul id={childrenId} role="list" hidden={!expanded}
          className="ml-4 space-y-1 border-l border-border/80 pt-1 pl-2 sm:ml-5 sm:pl-3">
          {expanded && <TreeRows nodes={node.children} collapsed={collapsed} onToggle={onToggle}
            renderItem={renderItem} renderFolderDetails={renderFolderDetails} />}
        </ul>
      )}
    </li>
  )
}

function TreeRows<T>({ nodes, ...props }: TreeListProps<T>) {
  return nodes.map((node) => node.kind === 'folder'
    ? <FolderBranch key={node.id} node={node} {...props} />
    : <li key={node.id} className="min-w-0">{props.renderItem(node)}</li>)
}

export function FolderTree<T>({ nodes, label, renderItem, renderFolderDetails }: FolderTreeProps<T>) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const folderIds = useMemo(() => expandableIds(nodes), [nodes])
  const treeId = useId()

  function toggleFolder(id: string) {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  return (
    <div className="min-w-0">
      <div role="group" aria-label={`${label} controls`} className="sticky top-0 z-10 flex flex-wrap gap-2 border-b bg-card px-3 py-2">
        <Button type="button" variant="outline" size="sm" disabled={!folderIds.some(id => collapsed.has(id))} aria-controls={treeId}
          onClick={() => setCollapsed(new Set())}>Expand All</Button>
        <Button type="button" variant="outline" size="sm" disabled={!folderIds.some(id => !collapsed.has(id))} aria-controls={treeId}
          onClick={() => setCollapsed(new Set(folderIds))}>Collapse All</Button>
      </div>
      <ul id={treeId} role="list" aria-label={label} className="space-y-1 p-2 sm:p-3">
        <TreeRows nodes={nodes} collapsed={collapsed} onToggle={toggleFolder}
          renderItem={renderItem} renderFolderDetails={renderFolderDetails} />
      </ul>
    </div>
  )
}
