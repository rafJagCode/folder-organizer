import { DEFAULT_EXCLUSIONS } from '@shared/constants'
import type {
  AppSettings,
  FileEntry,
  OpenRouterModel,
  OperationManifest,
  OrganizationPlan,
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

const targetFolders: Record<string, string> = {
  '.pdf': 'Documents',
  '.xlsx': 'Spreadsheets',
  '.jpg': 'Images',
  '.zip': 'Archives',
  '.docx': 'Documents'
}

export const SAMPLE_PLAN: OrganizationPlan = {
  rootPath: downloads,
  operations: scanSampleFolder({
    rootPath: downloads,
    scope: SAMPLE_SETTINGS.defaultScope,
    exclusions: SAMPLE_SETTINGS.exclusions
  }).map(({ id, ext, name, relativePath }) => {
    const targetFolder = targetFolders[ext]
    return {
      id,
      sourceRelativePath: relativePath,
      targetRelativePath: targetFolder ? `${targetFolder}/${name}` : relativePath,
      action: targetFolder ? 'move' : 'keep'
    }
  })
}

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
