import type { FileEntry, OrganizationPlan, RuleStrategy } from '@shared/ipc'

const categoryExtensions = {
  Images: ['.avif', '.bmp', '.gif', '.heic', '.jpeg', '.jpg', '.png', '.svg', '.tiff', '.webp'],
  Documents: ['.doc', '.docx', '.epub', '.md', '.odt', '.pdf', '.rtf', '.txt'],
  Spreadsheets: ['.csv', '.ods', '.tsv', '.xls', '.xlsx'],
  Presentations: ['.odp', '.ppt', '.pptx'],
  Archives: ['.7z', '.bz2', '.gz', '.rar', '.tar', '.xz', '.zip'],
  Audio: ['.aac', '.flac', '.m4a', '.mp3', '.ogg', '.wav'],
  Videos: ['.avi', '.mkv', '.mov', '.mp4', '.mpeg', '.webm', '.wmv']
}

const extensionFolders = new Map(
  Object.entries(categoryExtensions).flatMap(([folder, extensions]) =>
    extensions.map(extension => [extension, folder] as const)
  )
)

function extensionFolder({ ext, type }: FileEntry): string | undefined {
  if (type === 'folder') return undefined
  if (!ext) return 'No extension'
  return extensionFolders.get(ext.toLowerCase()) ?? 'Other'
}

const mebibyte = 1024 ** 2

function sizeFolder({ size, type }: FileEntry): string | undefined {
  if (type === 'folder') return undefined
  if (size < mebibyte) return 'Small'
  if (size < 10 * mebibyte) return 'Medium'
  return 'Large'
}

const targetFolders = {
  extension: extensionFolder,
  date: ({ modifiedAt }) => modifiedAt,
  size: sizeFolder
} satisfies Record<RuleStrategy, (entry: FileEntry) => string | undefined>

export function generateRulesPlan(
  rootPath: string,
  entries: FileEntry[],
  strategy: RuleStrategy
): OrganizationPlan {
  const ids = new Set<string>()

  return {
    rootPath,
    operations: entries.map(entry => {
      const { id, name, relativePath, type } = entry
      if (ids.has(id)) throw new Error(`Duplicate scanned item ID: ${id}`)
      ids.add(id)

      const folder = targetFolders[strategy](entry)
      const source = relativePath.replaceAll('\\', '/')
      const target = folder ? `${folder}/${name}` : source
      const movesIntoItself = type === 'folder' && target.startsWith(`${source}/`)
      const action = target === source || movesIntoItself ? 'keep' : 'move'

      return {
        id,
        sourceRelativePath: relativePath,
        targetRelativePath: action === 'keep' ? relativePath : target,
        action
      }
    })
  }
}
