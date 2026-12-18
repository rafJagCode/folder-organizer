# Folder Organizer

Desktop application for organizing local files and folders using deterministic rules or AI (OpenRouter / LM Studio) with dry-run preview and persistent undo.

## Tech Stack

- **Shell & Build:** Electron (`electron-vite`, `electron-builder` for Windows `.exe`)
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Validation & Testing:** Zod, Vitest
- **AI:** OpenAI-compatible API (OpenRouter + LM Studio) with Structured Outputs

## Architecture

- `src/shared/` — TypeScript types, Zod schemas, IPC channel contracts
- `src/main/core/` — Pure business logic (scanner, rules, AI client, validator, executor/undo)
- `src/main/platform/` — Electron wrappers (`dialog`, `safeStorage`, config store, IPC handlers)
- `src/preload/` — Secure `contextBridge` API
- `src/renderer/` — React UI
- `tests/` — Vitest unit & integration tests for `src/main/core/`

## Scripts

- `npm run dev` — Start Electron in dev mode
- `npm test` — Run Vitest suite
- `npm run typecheck` — Run TypeScript checks
- `npm run build` — Build app
- `npm run dist:win` — Build Windows `.exe` installer
