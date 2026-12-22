import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'
import { PlanPreviewPanel } from '@renderer/components/plan-preview-panel'
import type { OrganizationPlan } from '@shared/ipc'

describe('folder organizer renderer', () => {
  it('renders the app title and the plan generation and undo history actions', () => {
    const markup = renderToStaticMarkup(<App />)

    expect(markup).toMatch(/<h1\b[^>]*>Folder Organizer<\/h1>/)
    expect(markup).toContain('Generate Plan')
    expect(markup).toContain('Undo History')
    expect(markup).toMatch(/<button\b[^>]*data-slot="button"[^>]*\bbg-primary\b[^>]*>/)
  })

  it('renders the configured cleanup switch alongside Apply Changes in the plan footer', () => {
    const plan: OrganizationPlan = { rootPath: 'C:/Work', operations: [] }
    const markup = renderToStaticMarkup(
      <PlanPreviewPanel
        plan={{ mode: 'rules', draft: plan, original: plan, review: {
          status: 'checked', result: { valid: true, errors: [], warnings: [], sanitizedPlan: plan }
        } }}
        entries={[]} busy={null} defaultDeleteEmptyFolders onEditOperation={() => {}} onReset={() => {}} onApply={() => {}}
      />
    )

    const footer = markup.slice(markup.indexOf('data-slot="card-footer"'))
    expect(footer).toMatch(/Reset Changes[\s\S]*role="switch"[^>]*aria-checked="true"[\s\S]*Delete empty folders after applying[\s\S]*Apply Changes/)
  })
})
