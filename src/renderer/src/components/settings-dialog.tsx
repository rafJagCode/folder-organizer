import { useState, type FormEvent } from 'react'
import { Settings } from 'lucide-react'
import type { AppSettings, OpenRouterModel } from '@shared/ipc'
import { ScanScopeSelect } from './scan-scope-select'
import { Button } from './ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Switch } from './ui/switch'

interface SettingsDialogProps {
  settings: AppSettings
  models: OpenRouterModel[]
  onSave: (settings: AppSettings) => void
}

export function SettingsDialog({ settings, models, onSave }: SettingsDialogProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(settings)

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(draft)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (next) setDraft(settings)
      setOpen(next)
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="bg-card">
          <Settings aria-hidden="true" className="text-muted-foreground" /> Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-card">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Preferences for this preview session.</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={saveSettings}>
          <div className="space-y-2">
            <Label htmlFor="default-scope">Default scan scope</Label>
            <ScanScopeSelect id="default-scope" value={draft.defaultScope} describedBy="default-scope-description"
              onChange={(defaultScope) => setDraft({ ...draft, defaultScope })} />
            <p id="default-scope-description" className="text-xs text-muted-foreground">Used when you select a different folder.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="preview-model">OpenRouter model</Label>
            <Select value={draft.ai.model} onValueChange={(model) => {
              if (models.some(({ id }) => id === model)) setDraft({ ...draft, ai: { ...draft.ai, model } })
            }}>
              <SelectTrigger id="preview-model" className="w-full">
                <SelectValue placeholder="Choose a model" />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {models.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="preview-rename">Allow AI to rename files</Label>
            <Switch id="preview-rename" checked={draft.ai.allowRename}
              onCheckedChange={(allowRename) => setDraft({ ...draft, ai: { ...draft.ai, allowRename } })} />
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit">Save settings</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
