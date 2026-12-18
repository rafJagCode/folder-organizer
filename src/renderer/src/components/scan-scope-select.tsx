import type { ScanScope } from '@shared/ipc'
import { ScanScopeSchema } from '@shared/schemas'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'

const scopeLabels = {
  'files-only': 'Files only',
  'files-and-folders': 'Files and folders',
  recursive: 'Recursive'
} satisfies Record<ScanScope, string>

export const scopeDescriptions = {
  'files-only': 'Scan files in the selected folder.',
  'files-and-folders': 'Include top-level files and folders.',
  recursive: 'Include files and folders at every level.'
} satisfies Record<ScanScope, string>

interface ScanScopeSelectProps {
  id: string
  describedBy?: string
  disabled?: boolean
  value: ScanScope
  onChange: (scope: ScanScope) => void
}

export function ScanScopeSelect({ id, describedBy, disabled, value, onChange }: ScanScopeSelectProps) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => {
      const scope = ScanScopeSchema.safeParse(next)
      if (scope.success) onChange(scope.data)
    }}>
      <SelectTrigger id={id} aria-describedby={describedBy} className="w-full bg-card">
        <SelectValue>{scopeLabels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {ScanScopeSchema.options.map((scope) => (
          <SelectItem key={scope} value={scope}>{scopeLabels[scope]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
