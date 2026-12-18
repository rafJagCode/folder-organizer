import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('folder organizer renderer', () => {
  it('renders the app title and the plan generation and undo history actions', () => {
    const markup = renderToStaticMarkup(<App />)

    expect(markup).toMatch(/<h1\b[^>]*>Folder Organizer<\/h1>/)
    expect(markup).toContain('Generate Plan')
    expect(markup).toContain('Undo History')
    expect(markup).toMatch(/<button\b[^>]*data-slot="button"[^>]*\bbg-primary\b[^>]*>/)
  })
})
