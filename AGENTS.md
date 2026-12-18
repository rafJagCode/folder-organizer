# Agent Instructions (Codex)

## Workflow Rules

1. Follow the strict project phase: structure/types/stubs -> Vitest tests (Red) -> implementation (Green) -> UI.
2. Never mix Electron APIs (`electron`, `BrowserWindow`, `dialog`, `safeStorage`) into `src/main/core/`. Keep core logic pure and testable in Node/Vitest.
3. Use `strict: true` TypeScript. Never use `any`; validate all external inputs (IPC, AI responses, config files) with Zod schemas from `src/shared/`.
4. Keep changes modular, minimal, and focused on the current prompt.

## Security & Safety Constraints

- **IPC:** Expose only typed methods via `src/preload/` using `contextBridge`. Keep `nodeIntegration: false` and `contextIsolation: true`.
- **Filesystem Safety:** All destination paths must be resolved relative to the selected root directory and verified to stay strictly inside it.
- **1:1 Integrity:** Plan validation must guarantee every scanned item ID appears exactly once in the output plan (either moved or explicitly marked unchanged).
- **Atomic Undo:** Never execute file moves without first writing the rollback manifest to disk. Handle `EBUSY`/`EEXIST` gracefully without aborting undo state tracking.
- **Secrets:** Never log or store raw API keys in plaintext files or renderer state; store/retrieve solely via `safeStorage` in `src/main/platform/`.

## Code & Testing Standards

- Language: Code, comments, tests, and docs in English.
- UI: React + Tailwind CSS + shadcn/ui components only.
- Tests: Write deterministic Vitest tests using temp directories (`os.tmpdir()`) or mocked FS/fetch. Run `npm test` and `npm run typecheck` after every implementation step.
