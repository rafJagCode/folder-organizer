# Folder Organizer

Organize local files and folders on Windows using offline rules or AI, with a dry run and persistent undo.

![Electron](https://img.shields.io/badge/Electron-47848F?logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-087EA4?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-087EA4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-467735?logo=vitest&logoColor=white)

## Screenshots

The app UI is shown with a sample folder and an example model list.

![Recursive scan with an expanded folder tree, file metadata, and exclusion controls](docs/screenshots/main-tree-view.png)

<details>
<summary>Dry-run preview and AI settings</summary>

![Dry-run preview with validation results, editable destination paths, and move switches](docs/screenshots/dry-run-preview.png)

![AI settings with the searchable OpenRouter model picker grouped by provider](docs/screenshots/ai-settings.png)

</details>

## Key Features

- **Flexible scanning.** Scan top-level files only (the default), top-level files and folders, or both recursively. Add case-insensitive exclusions by name or by patterns such as `*.tmp`. The built-in exclusions always apply and include `desktop.ini`, `thumbs.db`, `.DS_Store`, `.git`, `node_modules`, `$RECYCLE.BIN`, and `System Volume Information`.
- **Two planning modes.** The offline Rules Engine groups files by extension, last-modified month (`YYYY-MM`), or size. The date rule also handles scanned folders. The AI Engine uses OpenAI-compatible Structured Outputs with OpenRouter, local LM Studio, or a custom endpoint. AI requests send scan metadata such as filenames and relative paths. File contents stay local.
- **AI settings.** Fetch OpenRouter models that support Structured Outputs and search by name, ID, or provider. The picker groups models by provider and shows descriptions, context length, and reasoning support when available. Choose a reasoning effort and optionally allow AI to rename files.
- **Editable dry run.** Expand or collapse the scan and destination trees, edit destination paths inline, and switch each item between **Keep** and **Move**. Every edit triggers validation.
- **Filesystem safeguards.** A valid plan accounts for every scanned ID exactly once and keeps paths inside the selected root. The executor adds `_1`, `_2`, and further suffixes to resolve name collisions. Empty-folder cleanup after moves is optional. Undo uses manifests stored on disk and remains available after restarts.
- **Desktop security.** The Electron renderer runs in a sandbox with context isolation enabled and Node integration disabled. A typed preload bridge limits IPC to app operations, and main-process handlers validate arguments with Zod. Saved API keys use OS-backed encryption through Electron's `safeStorage`.

## How It Works & Architecture

1. **Scan** the selected folder and collect item metadata and per-scan IDs.
2. **Plan** destinations with offline rules or a structured AI response.
3. **Validate** the plan against the latest scan. Reject missing, duplicate, or unknown IDs and invalid paths, including absolute paths and parent traversal.
4. **Edit the dry run** by changing paths or marking items **Keep**. The app revalidates the draft before it can be applied.
5. **Apply with a rollback manifest.** The app revalidates the plan in the main process, resolves collisions, and writes the rollback manifest to disk before moving items.
6. **Roll back** from **Undo History**. Undo uses the saved manifest to restore recorded moves and directory changes. Locked items or destination conflicts can leave Undo pending for a retry.

```text
src/
  shared/          Zod schemas, TypeScript types, and IPC contracts
  main/
    core/          Scanner, rules, AI client, plan validation, and move/undo logic
    platform/      Electron dialogs, IPC handlers, settings, manifests, and secrets
  preload/         Typed contextBridge API exposed to the renderer
  renderer/        React UI, folder trees, and scan and plan state
tests/             Vitest coverage for core, Electron, IPC contracts, and renderer
```

`src/main/core/` runs in Node.js and has no Electron dependencies. Electron integration lives in `src/main/index.ts`, `src/main/platform/`, and `src/preload/`.

## Tech Stack

| Area | Tools |
| --- | --- |
| Desktop and packaging | Electron, electron-vite, electron-builder, NSIS |
| Interface | React, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix UI) |
| Validation and testing | Zod, Vitest |

## Getting Started

Use Node.js 22.12 or later and npm. Build the Windows installer on Windows.

**Install dependencies and launch the app**

```sh
npm ci
npm run dev
```

**Run the test suite and type checker**

```sh
npm test
npm run typecheck
```

**Build the app or package the Windows installer**

```sh
npm run build
npm run dist:win
```

`npm run build` type-checks and bundles the app. `npm run dist:win` runs the build and produces an NSIS `.exe` installer in `dist/`.
