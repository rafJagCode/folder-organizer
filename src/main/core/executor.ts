import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdir, open, readdir, realpath, rename, rmdir, unlink } from 'node:fs/promises'
import { join, posix, relative, resolve } from 'node:path'
import type { OperationManifest, OrganizationPlan } from '@shared/ipc'
import { OperationManifestSchema, OrganizationPlanSchema } from '@shared/schemas'
import { createExclusionMatcher } from './exclusions'
import { sanitizeRelativePath } from './plan-validator'

function pathKey(path: string): string {
  const portablePath = path.replaceAll('\\', '/')
  return process.platform === 'win32' ? portablePath.toLowerCase() : portablePath
}

function availablePath(occupied: Set<string>, target: string): string {
  const extension = posix.extname(target.replaceAll('\\', '/'))
  const stem = target.slice(0, target.length - extension.length)
  let candidate = target
  for (let suffix = 1; occupied.has(pathKey(candidate)); suffix++) {
    candidate = `${stem}_${suffix}${extension}`
  }
  return candidate
}

export function resolveNameCollision(existingPaths: Set<string>, targetRelPath: string): string {
  return availablePath(new Set(Array.from(existingPaths, pathKey)), targetRelPath)
}

function hasCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' && codes.includes(error.code)
}

async function statIfPresent(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if (!hasCode(error, 'ENOENT')) throw error
  }
}

function pathDepth(path: string): number {
  return path.split('/').length
}

function parentPath(path: string): string {
  const parent = posix.dirname(path)
  return parent === '.' ? '' : parent
}

function findAncestor(path: string, paths: Set<string>): string | undefined {
  for (let parent = parentPath(path); parent; parent = parentPath(parent)) {
    if (paths.has(pathKey(parent))) return parent
  }
}

async function missingDirectories(root: string, directory: string): Promise<string[]> {
  const missing: string[] = []
  if (!(await lstat(root)).isDirectory()) throw new Error('The root must be a directory')
  if (!directory) return missing

  let prefix = ''
  for (const component of directory.split('/')) {
    prefix = prefix ? `${prefix}/${component}` : component
    const info = missing.length ? undefined : await statIfPresent(join(root, prefix))
    if (!info) missing.push(prefix)
    else if (!info.isDirectory()) {
      throw Object.assign(new Error(`Expected a directory without a symbolic link at ${prefix}`), { code: 'ENOTDIR' })
    }
  }
  return missing
}

async function removeIncompleteDestination(destination: string, moveError: unknown): Promise<void> {
  try {
    await unlink(destination)
  } catch (cleanupError) {
    if (!hasCode(cleanupError, 'ENOENT')) {
      throw new AggregateError([moveError, cleanupError], `Could not clear the incomplete destination at ${destination}`)
    }
  }
}

async function moveItem(root: string, from: string, to: string): Promise<void> {
  const source = join(root, from)
  const destination = join(root, to)
  await missingDirectories(root, parentPath(from))
  const sourceInfo = await lstat(source)
  if (!sourceInfo.isFile() && !sourceInfo.isDirectory()) throw new Error(`Cannot move ${from}`)
  if ((await missingDirectories(root, parentPath(to))).length) {
    throw Object.assign(new Error(`Destination directory is unavailable for ${to}`), { code: 'EBUSY' })
  }

  let reserved = false
  try {
    if (sourceInfo.isFile()) {
      // Reserve the destination so a rename cannot replace a file created after planning.
      const handle = await open(destination, 'wx')
      reserved = true
      await handle.close()
    } else if (await statIfPresent(destination)) {
      throw Object.assign(new Error(`Destination already exists at ${to}`), { code: 'EEXIST' })
    }
    await rename(source, destination)
    return
  } catch (error) {
    if (reserved) await removeIncompleteDestination(destination, error)
    if (!sourceInfo.isFile() || !hasCode(error, 'EXDEV')) throw error
  }

  await copyFile(source, destination, constants.COPYFILE_EXCL)
  try {
    await unlink(source)
  } catch (error) {
    // Keep the original in place if a cross-device move cannot be completed.
    await removeIncompleteDestination(destination, error)
    throw error
  }
}

function canTrackDirectory(name: string): boolean {
  try {
    return sanitizeRelativePath(name) === name
  } catch {
    return false
  }
}

const unavailableDirectoryCodes = ['ENOENT', 'ENOTDIR', 'EBUSY', 'EACCES', 'EPERM']

async function findEmptyDirectories(root: string, exclusions: string[]): Promise<string[]> {
  const isExcluded = createExclusionMatcher(exclusions)
  const directories: string[] = []

  async function visit(directory: string): Promise<boolean> {
    try {
      if ((await missingDirectories(root, directory)).length) return false
      let emptyAfterCleanup = true
      for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
        const child = directory ? `${directory}/${entry.name}` : entry.name
        if (!entry.isDirectory() || isExcluded(entry.name) || !canTrackDirectory(entry.name) || !(await visit(child))) {
          emptyAfterCleanup = false
        }
      }
      if (emptyAfterCleanup && directory) directories.push(directory)
      return emptyAfterCleanup
    } catch (error) {
      if (!hasCode(error, ...unavailableDirectoryCodes)) throw error
      return false
    }
  }

  await visit('')
  return directories
}

export async function executeOrganizationPlan({
  rootPath, plan, saveManifestFn, deleteEmptyFolders = false, exclusions = []
}: {
  rootPath: string
  plan: OrganizationPlan
  saveManifestFn: (manifest: OperationManifest) => Promise<void>
  deleteEmptyFolders?: boolean
  exclusions?: string[]
}): Promise<OperationManifest> {
  const parsedPlan = OrganizationPlanSchema.parse(plan)
  if (!rootPath.trim() || !parsedPlan.rootPath.trim() || relative(resolve(rootPath), resolve(parsedPlan.rootPath))) {
    throw new Error('The plan root does not match the selected directory')
  }
  const root = await realpath(rootPath)
  const sources = new Set<string>()
  const movedDirectories = new Set<string>()
  const createdDirs = new Map<string, string>()
  const readDirectories = new Set<string>()
  const occupied = new Set<string>()
  const moves: OperationManifest['moves'] = []

  for (const operation of parsedPlan.operations) {
    if (operation.action === 'keep') continue
    const from = sanitizeRelativePath(operation.sourceRelativePath)
    const to = sanitizeRelativePath(operation.targetRelativePath)
    if (from === to) continue

    const sourceKey = pathKey(from)
    if (sources.has(sourceKey)) throw new Error(`Duplicate source path: ${from}`)
    sources.add(sourceKey)
    await missingDirectories(root, parentPath(from))
    const source = await lstat(join(root, from))
    if (source.isDirectory()) movedDirectories.add(sourceKey)
    else if (!source.isFile()) throw new Error(`Cannot move ${from}`)

    const parent = parentPath(to)
    const missing = await missingDirectories(root, parent)
    for (const directory of missing) {
      const key = pathKey(directory)
      createdDirs.set(key, directory)
      occupied.add(key)
    }
    const parentKey = pathKey(parent)
    if (!missing.length && !readDirectories.has(parentKey)) {
      for (const name of await readdir(join(root, parent))) {
        occupied.add(pathKey(parent ? `${parent}/${name}` : name))
      }
      readDirectories.add(parentKey)
    }
    moves.push({ from, to })
  }

  for (const move of moves) {
    const movingParent = findAncestor(move.to, movedDirectories)
    if (movingParent) throw new Error(`Destination folder is being moved: ${movingParent}`)
    move.to = availablePath(occupied, move.to)
    occupied.add(pathKey(move.to))
  }

  const manifest: OperationManifest = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    rootPath,
    // Move children first so undo can restore their parents before restoring children.
    moves: moves.sort((a, b) => pathDepth(b.from) - pathDepth(a.from)),
    createdDirs: [...createdDirs.values()].sort((a, b) => pathDepth(a) - pathDepth(b)),
    deletedEmptyDirs: [],
    status: 'applied'
  }
  await saveManifestFn(manifest)

  const applied: OperationManifest = { ...manifest, moves: [], createdDirs: [] }
  for (const directory of manifest.createdDirs) {
    try {
      if ((await missingDirectories(root, parentPath(directory))).length) continue
      await mkdir(join(root, directory))
      applied.createdDirs.push(directory)
    } catch (error) {
      if (!hasCode(error, 'EBUSY', 'EEXIST', 'ENOTDIR')) throw error
    }
  }
  for (const move of manifest.moves) {
    try {
      await moveItem(root, move.from, move.to)
      applied.moves.push(move)
    } catch (error) {
      if (!hasCode(error, 'EBUSY', 'EEXIST', 'ENOTDIR')) throw error
    }
  }
  if (applied.moves.length !== manifest.moves.length || applied.createdDirs.length !== manifest.createdDirs.length) {
    await saveManifestFn(applied)
  }
  if (deleteEmptyFolders) {
    const candidates = await findEmptyDirectories(root, exclusions)
    if (candidates.length) {
      // Journal the candidates before removing any directories so an interrupted run can be undone.
      await saveManifestFn({ ...applied, deletedEmptyDirs: candidates })
      for (const directory of candidates) {
        try {
          if ((await missingDirectories(root, directory)).length) continue
          await rmdir(join(root, directory))
          applied.deletedEmptyDirs.push(directory)
        } catch (error) {
          if (!hasCode(error, ...unavailableDirectoryCodes, 'ENOTEMPTY', 'EEXIST')) throw error
        }
      }
      if (applied.deletedEmptyDirs.length !== candidates.length) await saveManifestFn(applied)
    }
  }
  return applied
}

export async function rollbackOperationManifest(manifest: OperationManifest): Promise<OperationManifest> {
  const parsed = OperationManifestSchema.parse(manifest)
  if (parsed.status === 'reverted') return parsed
  if (!parsed.rootPath.trim()) throw new Error('A manifest root directory is required')
  const root = await realpath(parsed.rootPath)
  const moves = parsed.moves.map(({ from, to }) => ({
    from: sanitizeRelativePath(from),
    to: sanitizeRelativePath(to)
  }))
  const createdDirectories = parsed.createdDirs.map(sanitizeRelativePath).sort((a, b) => pathDepth(b) - pathDepth(a))
  const createdPaths = new Set(createdDirectories.map(pathKey))
  const moveSources = new Map(moves.map(({ from, to }) => [pathKey(to), from]))
  const moveDestinations = new Set(moveSources.keys())
  const deletedDirectories = parsed.deletedEmptyDirs.map(sanitizeRelativePath)
    .filter(directory => !createdPaths.has(pathKey(directory)))
    .map(directory => {
      // Deleted folders inside a moved tree belong at the tree's original location.
      const destination = moveSources.has(pathKey(directory)) ? directory : findAncestor(directory, moveDestinations)
      const source = destination && moveSources.get(pathKey(destination))
      return source && destination ? source + directory.slice(destination.length) : directory
    })
    .sort((a, b) => pathDepth(a) - pathDepth(b))
  const blockedRestores = new Set<string>()
  let pending = false

  for (const { from, to } of moves.reverse()) {
    if (findAncestor(from, blockedRestores)) continue
    try {
      await missingDirectories(root, parentPath(to))
      if (!(await statIfPresent(join(root, to)))) continue
      for (const directory of await missingDirectories(root, parentPath(from))) {
        await mkdir(join(root, directory))
      }
      await moveItem(root, to, from)
    } catch (error) {
      if (!hasCode(error, 'EBUSY', 'EEXIST', 'ENOTDIR')) throw error
      blockedRestores.add(pathKey(from))
      pending = true
    }
  }
  for (const directory of deletedDirectories) {
    if (blockedRestores.has(pathKey(directory)) || findAncestor(directory, blockedRestores)) continue
    try {
      for (const missing of await missingDirectories(root, directory)) {
        await mkdir(join(root, missing))
      }
    } catch (error) {
      if (!hasCode(error, 'EEXIST', ...unavailableDirectoryCodes)) throw error
      pending = true
    }
  }
  for (const directory of createdDirectories) {
    try {
      if ((await missingDirectories(root, directory)).length) continue
      await rmdir(join(root, directory))
    } catch (error) {
      if (hasCode(error, 'EBUSY')) pending = true
      else if (!hasCode(error, 'ENOENT', 'ENOTDIR', 'ENOTEMPTY', 'EEXIST')) throw error
    }
  }
  return { ...parsed, status: pending ? 'applied' : 'reverted' }
}
