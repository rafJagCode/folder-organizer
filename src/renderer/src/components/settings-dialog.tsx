import { useRef, useState, type FormEvent } from 'react'
import { Download, KeyRound } from 'lucide-react'
import type { AiSettings, AppSettings, OpenRouterModel } from '@shared/ipc'
import { AiSettingsSchema, AppSettingsSchema } from '@shared/schemas'
import { AI_PROVIDERS } from './ai-providers'
import { ScanScopeSelect } from './scan-scope-select'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Switch } from './ui/switch'

interface SettingsFormProps {
  settings: AppSettings
  models: OpenRouterModel[]
  hasSavedKey: boolean
  onFetchModels: () => void
  onKeyStatusChange: (hasSavedKey: boolean) => void
  onSave: (settings: AppSettings) => void
}

interface SettingsDialogProps extends SettingsFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function SettingsDialog({ open, onOpenChange, onCloseAutoFocus, ...formProps }: SettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>AI &amp; App Settings</DialogTitle>
          <DialogDescription>Configure the AI provider and default scan scope for this preview session.</DialogDescription>
        </DialogHeader>
        {open && <SettingsForm {...formProps} />}
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ settings, models, hasSavedKey, onFetchModels, onKeyStatusChange, onSave }: SettingsFormProps) {
  const [draft, setDraft] = useState(settings)
  const [hasKeyInput, setHasKeyInput] = useState(false)
  const [invalidBaseUrl, setInvalidBaseUrl] = useState(false)
  const keyInput = useRef<HTMLInputElement>(null)
  const baseUrlInput = useRef<HTMLInputElement>(null)
  const isOpenRouter = draft.ai.preset === 'openrouter'

  function updateAi(patch: Partial<AiSettings>) {
    setDraft((current) => ({ ...current, ai: { ...current.ai, ...patch } }))
  }

  function selectProvider(value: string) {
    const preset = AiSettingsSchema.shape.preset.safeParse(value)
    if (!preset.success || preset.data === draft.ai.preset) return

    setInvalidBaseUrl(false)
    const model = preset.data === settings.ai.preset ? settings.ai.model : ''
    updateAi({ preset: preset.data, baseUrl: AI_PROVIDERS[preset.data].baseUrl, model })
  }

  function updateKeyStatus(saved: boolean) {
    if (saved && !hasKeyInput) return

    if (keyInput.current) keyInput.current.value = ''
    setHasKeyInput(false)
    onKeyStatusChange(saved)
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = AppSettingsSchema.safeParse({
      ...draft,
      ai: { ...draft.ai, baseUrl: draft.ai.baseUrl.trim(), model: draft.ai.model.trim() }
    })

    if (!parsed.success) {
      setInvalidBaseUrl(true)
      baseUrlInput.current?.focus()
      return
    }

    onSave(parsed.data)
  }

  return (
    <form className="space-y-5" noValidate onSubmit={saveSettings}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="space-y-2">
          <Label htmlFor="ai-provider">Provider preset</Label>
          <Select value={draft.ai.preset} onValueChange={selectProvider}>
            <SelectTrigger id="ai-provider" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="start">
              {AiSettingsSchema.shape.preset.options.map((preset) => (
                <SelectItem key={preset} value={preset}>{AI_PROVIDERS[preset].label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ai-base-url">Base URL</Label>
          <Input ref={baseUrlInput} id="ai-base-url" type="url" spellCheck={false} value={draft.ai.baseUrl}
            aria-invalid={invalidBaseUrl} aria-describedby={invalidBaseUrl ? 'base-url-error' : undefined}
            onChange={(event) => {
              updateAi({ baseUrl: event.currentTarget.value })
              setInvalidBaseUrl(false)
            }} />
          {invalidBaseUrl && <p id="base-url-error" role="alert" className="text-xs text-destructive">Enter a valid HTTP or HTTPS URL.</p>}
        </div>
      </div>
      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="ai-key">API Key</Label>
          <Badge role="status" variant={hasSavedKey ? 'secondary' : 'outline'}>
            <KeyRound aria-hidden="true" /> {hasSavedKey ? 'Key saved securely' : 'No key set'}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input ref={keyInput} id="ai-key" type="password" autoComplete="off" placeholder="Enter API key"
            aria-describedby="preview-key-description" className="min-w-36 flex-1 bg-card"
            onChange={(event) => setHasKeyInput(Boolean(event.currentTarget.value.trim()))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                updateKeyStatus(true)
              }
            }} />
          <Button type="button" variant="outline" disabled={!hasKeyInput} onClick={() => updateKeyStatus(true)}>Save Key</Button>
          <Button type="button" variant="ghost" disabled={!hasSavedKey} onClick={() => updateKeyStatus(false)}>Clear Key</Button>
        </div>
        <p id="preview-key-description" className="text-xs text-muted-foreground">Preview only. Save Key simulates secure storage and discards the entered key.</p>
      </div>
      {isOpenRouter ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="ai-model">OpenRouter model</Label>
            <Button type="button" variant="outline" size="sm" onClick={onFetchModels}>
              <Download aria-hidden="true" /> Fetch Structured Models
            </Button>
          </div>
          <Select value={draft.ai.model} disabled={models.length === 0} onValueChange={(model) => {
            if (models.some(({ id }) => id === model)) updateAi({ model })
          }}>
            <SelectTrigger id="ai-model" className="w-full">
              <SelectValue placeholder={models.length ? 'Select a model' : 'Fetch structured models to select one'}>
                {models.find(({ id }) => id === draft.ai.model)?.name ?? (draft.ai.model || undefined)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {models.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="ai-model">Model ID</Label>
          <Input id="ai-model" spellCheck={false} value={draft.ai.model} placeholder="Enter a model ID"
            onChange={(event) => updateAi({ model: event.currentTarget.value })} />
        </div>
      )}
      <div className="space-y-2 border-t pt-4">
        <Label htmlFor="default-scope">Default scan scope</Label>
        <ScanScopeSelect id="default-scope" value={draft.defaultScope} describedBy="default-scope-description"
          onChange={(defaultScope) => setDraft((current) => ({ ...current, defaultScope }))} />
        <p id="default-scope-description" className="text-xs text-muted-foreground">Used when you select a different folder.</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="preview-rename">Allow AI to rename files</Label>
        <Switch id="preview-rename" checked={draft.ai.allowRename}
          onCheckedChange={(allowRename) => updateAi({ allowRename })} />
      </div>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
        <Button type="submit">Save Settings</Button>
      </DialogFooter>
    </form>
  )
}
