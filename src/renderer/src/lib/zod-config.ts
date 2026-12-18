import { z } from 'zod'

// Set this before importing schemas so Zod skips its CSP-blocked eval probe.
z.config({ jitless: true })
