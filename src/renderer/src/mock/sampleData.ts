import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type {
  AppSettings,
  FileEntry,
  OpenRouterModel,
  OperationManifest,
  OrganizationPlan,
  RuleStrategy,
  ScanOptions
} from '@shared/ipc'

const downloads = String.raw`C:\Users\Alex\Downloads`
const projects = String.raw`C:\Users\Alex\Documents\Projects`

export const SAMPLE_FOLDERS = [downloads, projects] as const

function item(
  relativePath: string,
  size: number,
  modifiedAt: string,
  type: FileEntry['type'] = 'file'
): FileEntry {
  const name = relativePath.slice(relativePath.lastIndexOf('/') + 1)
  const extensionIndex = name.lastIndexOf('.')

  return {
    id: relativePath,
    name,
    ext: type === 'file' && extensionIndex > 0 ? name.slice(extensionIndex).toLowerCase() : '',
    type,
    size,
    modifiedAt,
    relativePath
  }
}

export const SAMPLE_FILES: FileEntry[] = [
  item('project-brief.pdf', 248_832, '2026-12'),
  item('budget-2026.xlsx', 51_200, '2026-12'),
  item('reference-photo.jpg', 1_887_437, '2026-11'),
  item('assets-backup.zip', 24_746_394, '2026-11'),
  item('meeting-notes.txt', 3_686, '2026-10'),
  item('roadmap.docx', 88_064, '2026-10'),
  item('Receipts', 0, '2026-12', 'folder'),
  item('Receipts/office-supplies.pdf', 132_096, '2026-12'),
  item('Receipts/taxi.jpg', 983_040, '2026-11'),
  item('desktop.ini', 282, '2026-10')
]

const projectFiles = [
  item('README.md', 2_408, '2026-12'),
  item('wireframes', 0, '2026-12', 'folder'),
  item('wireframes/home.png', 426_815, '2026-12'),
  item('timeline.csv', 9_442, '2026-11')
]
const filesByFolder = new Map([
  [downloads, SAMPLE_FILES],
  [projects, projectFiles]
])

export const SAMPLE_MODELS: OpenRouterModel[] = [
  { id: 'openai/gpt-4.1-mini', name: 'GPT-4.1 Mini' },
  { id: 'google/gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
  { id: 'anthropic/claude-sonnet-4', name: 'Claude Sonnet 4' }
]

export const SAMPLE_SETTINGS: AppSettings = {
  defaultScope: 'files-only',
  exclusions: [...DEFAULT_EXCLUSIONS],
  ai: {
    preset: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4.1-mini',
    allowRename: false
  }
}

export function scanSampleFolder({ rootPath, scope, exclusions }: ScanOptions): FileEntry[] {
  const entries = filesByFolder.get(rootPath) ?? []
  const patterns = exclusions.map((exclusion) => new RegExp(
    `^${exclusion.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.')}$`,
    'i'
  ))

  return entries.filter(({ relativePath, type }) => {
    const segments = relativePath.split('/')

    if (scope !== 'recursive' && segments.length > 1) return false
    if (scope === 'files-only' && type === 'folder') return false

    return !segments.some((segment) => patterns.some((pattern) => pattern.test(segment)))
  })
}

const targetFolders: Record<string, string | undefined> = {
  '.pdf': 'Documents',
  '.xlsx': 'Spreadsheets',
  '.csv': 'Spreadsheets',
  '.jpg': 'Images',
  '.png': 'Images',
  '.zip': 'Archives',
  '.docx': 'Documents'
}

function buildSamplePlan(
  rootPath: string, entries: FileEntry[], reason: string, getFileTarget: (entry: FileEntry) => string
): OrganizationPlan {
  return {
    rootPath,
    operations: entries.map((entry) => {
      const { id, relativePath, type } = entry
      const targetRelativePath = type === 'file' ? getFileTarget(entry) : relativePath
      const isMove = targetRelativePath !== relativePath

      return {
        id,
        sourceRelativePath: relativePath,
        targetRelativePath,
        action: isMove ? 'move' : 'keep',
        ...(isMove && { reason })
      }
    })
  }
}

function sampleSizeFolder(size: number) {
  if (size < 1024 ** 2) return 'Small'
  if (size < 10 * 1024 ** 2) return 'Medium'
  return 'Large'
}

const ruleFolders = {
  extension: ({ ext }) => ext ? ext.slice(1).toUpperCase() : 'No extension',
  date: ({ modifiedAt }) => modifiedAt,
  size: ({ size }) => sampleSizeFolder(size)
} satisfies Record<RuleStrategy, (entry: FileEntry) => string>

const ruleReasons = {
  extension: 'By extension',
  date: 'By modified month',
  size: 'By file size'
} satisfies Record<RuleStrategy, string>

export function generateSampleRulesPlan(
  rootPath: string, entries: FileEntry[], strategy: RuleStrategy
): OrganizationPlan {
  return buildSamplePlan(rootPath, entries, ruleReasons[strategy], (entry) => `${ruleFolders[strategy](entry)}/${entry.name}`)
}

export function generateSampleAiPlan(
  rootPath: string, entries: FileEntry[], allowRename: boolean
): OrganizationPlan {
  return buildSamplePlan(rootPath, entries, 'AI category', ({ ext, name, relativePath }) => {
    const folder = targetFolders[ext]
    if (!folder) return relativePath

    const filename = allowRename
      ? name.slice(0, -ext.length).replace(/(^|[-_])([a-z])/g, (_, separator: string, letter: string) =>
        `${separator ? ' ' : ''}${letter.toUpperCase()}`
      ) + name.slice(-ext.length)
      : name
    return `${folder}/${filename}`
  })
}

export const SAMPLE_PLAN = generateSampleAiPlan(downloads, scanSampleFolder({
  rootPath: downloads,
  scope: SAMPLE_SETTINGS.defaultScope,
  exclusions: SAMPLE_SETTINGS.exclusions
}), false)

export const SAMPLE_HISTORY: OperationManifest[] = [
  {
    id: 'sample-2026-12-10',
    createdAt: '2026-12-10T10:30:00Z',
    rootPath: downloads,
    status: 'applied',
    moves: [
      { from: 'invoice-november.pdf', to: 'Documents/invoice-november.pdf' },
      { from: 'office-photo.jpg', to: 'Images/office-photo.jpg' }
    ],
    createdDirs: ['Documents', 'Images']
  },
  {
    id: 'sample-2026-11-25',
    createdAt: '2026-11-25T14:00:00Z',
    rootPath: projects,
    status: 'reverted',
    moves: [{ from: 'timeline.csv', to: 'Spreadsheets/timeline.csv' }],
    createdDirs: ['Spreadsheets']
  }
]
