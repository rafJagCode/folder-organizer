# Project Specification: Folder Organizer

## Goal

Provide a safe, installable Windows desktop app to scan a selected directory, propose an organization structure via rules or AI, allow manual review/editing, apply changes safely, and undo them reliably.

## Scope & Core Features (MVP)

1. **Folder Selection & Scanning**
   - Scope modes: `files-only` (default), `files-and-folders`, `recursive` (files, folders, subfolders).
   - Extracted metadata per item: temp `id`, `name`, `ext`, `type` (`file` | `folder`), `size`, `modifiedAt`.
   - Configurable exclusions with default system ignores (`desktop.ini`, `thumbs.db`, `.DS_Store`, `.git`, `node_modules`).
2. **Organization Modes**
   - **Rules Engine (Offline):** Group by extension, date (`YYYY-MM`), or size buckets.
   - **AI Engine (OpenRouter / LM Studio):**
     - Single OpenAI-compatible client (`baseUrl`, `apiKey`, `model`).
     - Fetch OpenRouter models filtered by `structured_outputs` support.
     - Toggleable option: allow AI to rename files (adjusts prompt & schema) vs. move-only.
3. **Validation & Preview**
   - Validate AI JSON against Zod schema.
   - Verify strict 1:1 ID parity (no missing, duplicated, or unknown IDs).
   - Block path traversal (`..`, absolute paths, invalid Windows filename chars).
   - Interactive dry-run preview allowing manual target path/name edits or item exclusion before applying.
4. **Execution & Undo**
   - Auto-resolve filename collisions via numeric suffixes (`_1`, `_2`).
   - Persist operation manifest (`from` -> `to`) to disk **before** moving files.
   - Support full rollback (Undo) across app restarts and clean up empty created folders.
5. **Security & Installer**
   - Encrypt API keys using Electron `safeStorage`.
   - Strict Electron isolation (`contextIsolation: true`, `nodeIntegration: false`).
   - Package as Windows `.exe` installer via `electron-builder`.
