import { useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

interface ExclusionsEditorProps {
  exclusions: string[]
  disabled: boolean
  onChange: (exclusions: string[]) => void
}

export function ExclusionsEditor({ exclusions, disabled, onChange }: ExclusionsEditorProps) {
  const [customExclusion, setCustomExclusion] = useState('')
  const [duplicate, setDuplicate] = useState(false)

  function addExclusion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = customExclusion.trim()
    if (disabled || !name) return

    if (exclusions.some((exclusion) => exclusion.toLowerCase() === name.toLowerCase())) {
      setDuplicate(true)
      return
    }

    onChange([...exclusions, name])
    setCustomExclusion('')
    setDuplicate(false)
  }

  return (
    <div className="min-w-0 space-y-3">
      <Label htmlFor="custom-exclusion">Exclusions</Label>
      {exclusions.length > 0 && (
        <ul aria-label="Current exclusions" className="flex flex-wrap gap-1.5">
          {exclusions.map((exclusion) => (
            <li key={exclusion} className="min-w-0 max-w-full">
              <Badge variant="secondary" className="max-w-full gap-1 rounded-md py-0 pr-0.5 pl-2">
                <span className="truncate font-mono text-[11px]" title={exclusion}>{exclusion}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={disabled}
                  className="size-6 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                  aria-label={`Remove ${exclusion}`}
                  onClick={() => {
                    onChange(exclusions.filter((value) => value !== exclusion))
                    setDuplicate(false)
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={addExclusion}>
        <Input
          id="custom-exclusion"
          disabled={disabled}
          value={customExclusion}
          onChange={(event) => {
            setCustomExclusion(event.target.value)
            setDuplicate(false)
          }}
          aria-invalid={duplicate || undefined}
          aria-describedby={duplicate ? 'duplicate-exclusion' : undefined}
          placeholder="Add a name or pattern, e.g. *.tmp"
          className="bg-card"
        />
        <Button type="submit" variant="outline" className="bg-card" disabled={disabled || !customExclusion.trim()}>
          <Plus aria-hidden="true" /> Add
        </Button>
      </form>
      {duplicate && <p id="duplicate-exclusion" role="alert" className="text-xs text-destructive">This exclusion already exists.</p>}
    </div>
  )
}
