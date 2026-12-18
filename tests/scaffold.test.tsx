import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('renderer scaffold', () => {
  it('renders the placeholder title and a styled shadcn button', () => {
    const markup = renderToStaticMarkup(<App />)

    expect(markup).toMatch(/<h1\b[^>]*>Folder Organizer<\/h1>/)
    expect(markup.match(/<button\b/g)).toHaveLength(1)
    expect(markup).toMatch(/<button\b[^>]*data-slot="button"[^>]*\bbg-primary\b[^>]*>/)
  })
})
