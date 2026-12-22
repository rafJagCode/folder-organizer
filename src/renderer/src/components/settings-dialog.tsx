import { useRef, useState, type FormEvent } from 'react'
import { Download, KeyRound } from 'lucide-react'
import type { AiSettings } from '@shared/ipc'
import { AiSettingsSchema, ApiKeySchema, AppSettingsSchema, ReasoningEffortSchema } from '@shared/schemas'
import type { Organizer, OrganizerState } from '@renderer/lib/organizer'
import { AI_PROVIDERS } from './ai-providers'
import { ErrorAlert } from './error-alert'
import { ScanScopeSelect } from './scan-scope-select'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'

const reasoningEffortLabels = {
  default: 'Default',
  none: 'None',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max'
} satisfies Record<AiSettings['reasoningEffort'], string>

interface SettingsFormProps {
  state: OrganizerState
  organizer: Organizer
  onSaved: () => void
}

interface SettingsDialogProps extends Omit<SettingsFormProps, 'onSaved'> {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}

export function SettingsDialog({ open, onOpenChange, onCloseAutoFocus, state, organizer }: SettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!state.busy) onOpenChange(next)
    }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>AI &amp; App Settings</DialogTitle>
          <DialogDescription>Configure the AI provider and default scan scope.</DialogDescription>
        </DialogHeader>
        {open && <SettingsForm state={state} organizer={organizer} onSaved={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ state, organizer, onSaved }: SettingsFormProps) {
  const { settings, busy, hasSavedKey } = state
  const [draft, setDraft] = useState(settings)
  const [hasKeyInput, setHasKeyInput] = useState(false)
  const [invalidKey, setInvalidKey] = useState(false)
  const [invalidBaseUrl, setInvalidBaseUrl] = useState(false)
  const keyInput = useRef<HTMLInputElement>(null)
  const baseUrlInput = useRef<HTMLInputElement>(null)
  const isOpenRouter = draft.ai.preset === 'openrouter'
  const baseUrl = draft.ai.baseUrl.trim()
  const models = state.models?.baseUrl === baseUrl ? state.models.items : undefined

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

  function clearKeyInput() {
    if (keyInput.current) keyInput.current.value = ''
    setHasKeyInput(false)
    setInvalidKey(false)
  }

  async function saveKey() {
    if (busy || !hasKeyInput) return
    const key = ApiKeySchema.safeParse(keyInput.current?.value)
    if (!key.success) {
      setInvalidKey(true)
      keyInput.current?.focus()
      return
    }
    if (await organizer.setApiKey(key.data)) clearKeyInput()
  }

  async function clearKey() {
    if (await organizer.clearApiKey()) clearKeyInput()
  }

  function showInvalidBaseUrl() {
    setInvalidBaseUrl(true)
    baseUrlInput.current?.focus()
  }

  function fetchModels() {
    const parsed = AiSettingsSchema.shape.baseUrl.safeParse(baseUrl)
    if (!parsed.success) {
      showInvalidBaseUrl()
      return
    }
    void organizer.fetchModels(parsed.data)
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const parsed = AppSettingsSchema.safeParse({
      ...draft,
      ai: { ...draft.ai, baseUrl, model: draft.ai.model.trim() }
    })

    if (!parsed.success) {
      showInvalidBaseUrl()
      return
    }

    if (await organizer.saveSettings(parsed.data)) onSaved()
  }

  return (
    <form className="space-y-5" noValidate onSubmit={saveSettings}>
      {state.settingsError && <ErrorAlert error={state.settingsError} />}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="space-y-2">
          <Label htmlFor="ai-provider">Provider preset</Label>
          <Select value={draft.ai.preset} disabled={Boolean(busy)} onValueChange={selectProvider}>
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
          <Input ref={baseUrlInput} id="ai-base-url" type="url" spellCheck={false} value={draft.ai.baseUrl} disabled={Boolean(busy)}
            aria-invalid={invalidBaseUrl} aria-describedby={invalidBaseUrl ? 'base-url-error' : undefined}
            onChange={(event) => {
              updateAi({ baseUrl: event.currentTarget.value })
              setInvalidBaseUrl(false)
            }} />
          {invalidBaseUrl && <div id="base-url-error"><ErrorAlert error={{ title: 'Enter a valid HTTP or HTTPS URL' }} /></div>}
        </div>
      </div>
      <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="ai-key">API Key</Label>
          <Badge role="status" aria-busy={busy === 'saveKey' || busy === 'clearKey'} variant={hasSavedKey ? 'secondary' : 'outline'}>
            <KeyRound aria-hidden="true" />
            {hasSavedKey === null ? 'Key status unavailable' : hasSavedKey ? 'Key saved securely' : 'No key set'}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input ref={keyInput} id="ai-key" type="password" autoComplete="off" placeholder="Enter API key"
            className="min-w-36 flex-1 bg-card" disabled={Boolean(busy)}
            aria-invalid={invalidKey} aria-describedby={invalidKey ? 'api-key-error' : undefined}
            onChange={(event) => {
              setHasKeyInput(Boolean(event.currentTarget.value.trim()))
              setInvalidKey(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void saveKey()
              }
            }} />
          <Button type="button" variant="outline" disabled={Boolean(busy) || !hasKeyInput} onClick={saveKey}>
            {busy === 'saveKey' ? 'Saving Key…' : 'Save Key'}
          </Button>
          <Button type="button" variant="ghost" disabled={Boolean(busy) || hasSavedKey === false} onClick={clearKey}>
            {busy === 'clearKey' ? 'Clearing Key…' : 'Clear Key'}
          </Button>
        </div>
        {invalidKey && <div id="api-key-error"><ErrorAlert error={{ title: 'Enter an API key without control characters' }} /></div>}
        {state.keyError && <ErrorAlert error={state.keyError} />}
      </div>
      {isOpenRouter ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="ai-model">OpenRouter model</Label>
            <Button type="button" variant="outline" size="sm" disabled={Boolean(busy)}
              aria-busy={busy === 'fetchModels'} onClick={fetchModels}>
              <Download aria-hidden="true" /> {busy === 'fetchModels' ? 'Fetching Models…' : 'Fetch Structured Models'}
            </Button>
          </div>
          <Select value={draft.ai.model} disabled={Boolean(busy) || !models?.length} onValueChange={(model) => {
            if (models?.some(({ id }) => id === model)) updateAi({ model })
          }}>
            <SelectTrigger id="ai-model" className="w-full">
              <SelectValue placeholder={models?.length ? 'Select a model' : 'Fetch structured models to select one'}>
                {models?.find(({ id }) => id === draft.ai.model)?.name ?? (draft.ai.model || undefined)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              {models?.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
            </SelectContent>
          </Select>
          {models?.length === 0 && <p role="status" className="text-sm text-muted-foreground">No structured models found.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="ai-model">Model ID</Label>
          <Input id="ai-model" spellCheck={false} value={draft.ai.model} placeholder="Enter a model ID" disabled={Boolean(busy)}
            onChange={(event) => updateAi({ model: event.currentTarget.value })} />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="reasoning-effort">Reasoning Effort</Label>
        <Select value={draft.ai.reasoningEffort} disabled={Boolean(busy)} onValueChange={(value) => {
          const effort = ReasoningEffortSchema.safeParse(value)
          if (effort.success) updateAi({ reasoningEffort: effort.data })
        }}>
          <SelectTrigger id="reasoning-effort" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent position="popper" align="start">
            {ReasoningEffortSchema.options.map((effort) => (
              <SelectItem key={effort} value={effort}>{reasoningEffortLabels[effort]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2 border-t pt-4">
        <Label htmlFor="default-scope">Default scan scope</Label>
        <ScanScopeSelect id="default-scope" value={draft.defaultScope} describedBy="default-scope-description" disabled={Boolean(busy)}
          onChange={(defaultScope) => setDraft((current) => ({ ...current, defaultScope }))} />
        <p id="default-scope-description" className="text-xs text-muted-foreground">Used when you select a different folder.</p>
      </div>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline" disabled={Boolean(busy)}>Cancel</Button></DialogClose>
        <Button type="submit" disabled={Boolean(busy)} aria-busy={busy === 'saveSettings'}>
          {busy === 'saveSettings' ? 'Saving Settings…' : 'Save Settings'}
        </Button>
      </DialogFooter>
    </form>
  )
}
