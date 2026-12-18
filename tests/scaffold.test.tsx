import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '@renderer/App'

describe('renderer scaffold', () => {
  it('renders the blank application shell in Node', () => {
    expect(renderToStaticMarkup(<App />)).toBe('<main></main>')
  })
})
