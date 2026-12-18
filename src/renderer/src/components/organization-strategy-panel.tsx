import { CheckCircle2, ListFilter, LoaderCircle, Settings, Sparkles } from 'lucide-react'
import type { AiSettings, RuleStrategy } from '@shared/ipc'
import { RuleStrategySchema } from '@shared/schemas'
import type { BusyAction, PlanMode } from '@renderer/lib/organizer'
import { AI_PROVIDERS } from './ai-providers'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Switch } from './ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'

const ruleLabels = {
  extension: 'Group by extension',
  date: 'Group by modified month',
  size: 'Group by file size'
} satisfies Record<RuleStrategy, string>

interface OrganizationStrategyPanelProps {
  ai: AiSettings
  modelName: string
  strategy: RuleStrategy
  busy: BusyAction | null
  mode?: PlanMode
  scanMessage: string | null
  onStrategyChange: (strategy: RuleStrategy) => void
  onAllowRenameChange: (allowRename: boolean) => void
  onOpenSettings: (trigger: HTMLButtonElement) => void
  onGenerateRules: () => void
  onGenerateAi: () => void
}

export function OrganizationStrategyPanel({
  ai, modelName, strategy, busy, mode, scanMessage, onStrategyChange,
  onAllowRenameChange, onOpenSettings, onGenerateRules, onGenerateAi
}: OrganizationStrategyPanelProps) {
  const isGenerating = busy === 'rules' || busy === 'ai'

  return (
    <section aria-labelledby="organization-strategy-title">
      <Card className="gap-4 py-5 shadow-xs">
        <CardHeader className="px-5 sm:px-6">
          <h2 id="organization-strategy-title" className="text-lg font-semibold tracking-tight">Organization Strategy</h2>
        </CardHeader>
        <CardContent className="px-5 sm:px-6">
          <Tabs defaultValue="rules">
            <TabsList aria-label="Organization mode" className="w-full sm:w-fit">
              <TabsTrigger value="rules"><ListFilter className="size-4" aria-hidden="true" />Rules (Offline)</TabsTrigger>
              <TabsTrigger value="ai"><Sparkles className="size-4" aria-hidden="true" />AI (Structured)</TabsTrigger>
            </TabsList>
            <TabsContent value="rules" className="grid gap-3 sm:grid-cols-[minmax(0,20rem)_auto] sm:items-end sm:justify-between">
              <div className="space-y-2">
                <Label htmlFor="rule-strategy">Rule strategy</Label>
                <Select value={strategy} disabled={Boolean(busy)} onValueChange={(value) => {
                  const parsed = RuleStrategySchema.safeParse(value)
                  if (parsed.success) onStrategyChange(parsed.data)
                }}>
                  <SelectTrigger id="rule-strategy" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper" align="start">
                    {RuleStrategySchema.options.map((rule) => <SelectItem key={rule} value={rule}>{ruleLabels[rule]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button type="button" disabled={Boolean(scanMessage || busy)} aria-busy={busy === 'rules'} onClick={onGenerateRules}>
                {busy === 'rules' ? 'Generating Rules Plan…' : 'Generate Plan'}
              </Button>
            </TabsContent>
            <TabsContent value="ai" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-4 py-3">
                <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Provider</dt>
                  <dd className="font-medium">{AI_PROVIDERS[ai.preset].label}</dd>
                  <dt className="text-muted-foreground">Model</dt>
                  <dd className="font-medium break-all" title={ai.model || undefined}>{modelName || 'Choose a model in AI Settings'}</dd>
                </dl>
                <Button type="button" variant="outline" aria-haspopup="dialog" className="bg-card" disabled={Boolean(busy)}
                  onClick={(event) => onOpenSettings(event.currentTarget)}>
                  <Settings aria-hidden="true" /> AI Settings
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Switch id="allow-ai-rename" checked={ai.allowRename} disabled={Boolean(busy)} onCheckedChange={onAllowRenameChange} />
                  <Label htmlFor="allow-ai-rename">Allow AI to rename files</Label>
                </div>
                <Button type="button" className="w-full sm:w-auto" disabled={Boolean(scanMessage || busy) || !ai.model}
                  aria-busy={busy === 'ai'} onClick={onGenerateAi}>
                  {busy === 'ai' ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> : <Sparkles aria-hidden="true" />}
                  {busy === 'ai' ? 'Generating AI Plan…' : 'Generate AI Plan'}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
          <div role="status" className="text-sm">
            {scanMessage && <p className="mt-4 border-t pt-3 text-muted-foreground">{scanMessage}</p>}
            {isGenerating && <p className="mt-4 border-t pt-3 text-muted-foreground">Generating {busy === 'ai' ? 'an AI' : 'a rules'} plan…</p>}
            {mode && !isGenerating && !scanMessage && (
              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-3">
                <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{mode === 'ai' ? 'AI' : 'Rules'} plan generated.</span>
                <a className="font-medium text-primary underline underline-offset-4" href="#plan-preview">Review plan</a>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
