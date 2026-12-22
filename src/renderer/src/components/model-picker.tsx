import { useState } from 'react'
import { Check, ChevronsUpDown, Info } from 'lucide-react'
import type { OpenRouterModel } from '@shared/ipc'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { ScrollArea } from './ui/scroll-area'

interface ModelPickerProps {
  id: string
  models?: OpenRouterModel[]
  value: string
  disabled: boolean
  onChange: (modelId: string) => void
}

export function ModelPicker({ id, models, value, disabled, onChange }: ModelPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = models?.find((model) => model.id === value)
  const search = query.trim().toLowerCase()
  const groups = new Map<string, OpenRouterModel[]>()

  for (const model of models ?? []) {
    const provider = model.provider ?? 'Other'
    if (![model.name, model.id, provider].some((text) => text.toLowerCase().includes(search))) continue
    const group = groups.get(provider)
    if (group) group.push(model)
    else groups.set(provider, [model])
  }

  const providerGroups = [...groups].sort(([first], [second]) => first.localeCompare(second))

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) setQuery('')
  }

  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <Button type="button" id={id} variant="outline" className="min-w-0 flex-1 justify-between font-normal"
            disabled={disabled || !models?.length}>
            <span className="truncate">
              {selected?.name || value || (models?.length ? 'Select a model' : 'Fetch structured models to select one')}
            </span>
            <ChevronsUpDown className="text-muted-foreground" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={12} aria-label="Choose an OpenRouter model"
          className="flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) flex-col p-2">
          <Input type="search" aria-label="Search models by name, ID, or provider" placeholder="Search models…"
            autoComplete="off" spellCheck={false} value={query} className="shrink-0"
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault()
            }} />
          {providerGroups.length ? (
            <ScrollArea className="mt-2 h-60 min-h-0 [&_[data-slot=scroll-area-viewport]>div]:block!">
              {providerGroups.map(([provider, providerModels]) => (
                <section key={provider} aria-label={provider} className="py-1 pr-3">
                  <h3 className="px-2 py-1 text-xs font-medium text-muted-foreground">{provider}</h3>
                  {providerModels.map((model) => (
                    <Button key={model.id} type="button" variant="ghost" aria-current={model.id === value || undefined}
                      className="h-auto w-full justify-between px-2 py-1.5 text-left hover:bg-accent"
                      onClick={() => {
                        onChange(model.id)
                        changeOpen(false)
                      }}>
                      <span className="min-w-0">
                        <span className="block truncate">{model.name || model.id}</span>
                        <span className="block truncate text-xs font-normal text-muted-foreground">{model.id}</span>
                      </span>
                      {model.id === value && <Check aria-hidden="true" />}
                    </Button>
                  ))}
                </section>
              ))}
            </ScrollArea>
          ) : (
            <p role="status" className="p-3 text-sm text-muted-foreground">No models match your search.</p>
          )}
        </PopoverContent>
      </Popover>
      {selected && <ModelDetails model={selected} disabled={disabled} />}
    </div>
  )
}

function ModelDetails({ model, disabled }: { model: OpenRouterModel; disabled: boolean }) {
  const name = model.name || model.id
  const reasoning = model.supportsReasoning === undefined ? 'Unknown' : model.supportsReasoning ? 'Supported' : 'Unavailable'
  const efforts = model.supportedEfforts?.join(', ')

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label={`Details for ${name}`} disabled={disabled}>
          <Info aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} aria-label={`Details for ${name}`}
        className="max-h-(--radix-popover-content-available-height) w-80 max-w-(--radix-popover-content-available-width) space-y-3 overflow-y-auto text-sm"
        tabIndex={0}>
        <h3 className="font-semibold wrap-anywhere">{name}</h3>
        <p className="whitespace-pre-line text-muted-foreground wrap-anywhere">{model.description || 'No description available.'}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Context length</dt>
          <dd>{model.contextLength === undefined ? 'Unknown' : `${model.contextLength.toLocaleString()} tokens`}</dd>
          <dt className="text-muted-foreground">Reasoning</dt>
          <dd>{reasoning}</dd>
          {efforts && (
            <>
              <dt className="text-muted-foreground">Supported efforts</dt>
              <dd className="wrap-anywhere">{efforts}</dd>
            </>
          )}
        </dl>
      </PopoverContent>
    </Popover>
  )
}
