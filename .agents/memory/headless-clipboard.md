---
name: Headless clipboard checks
description: Permission name needed to test navigator.clipboard in puppeteer
---
- Rule: in puppeteer's `overridePermissions`, grant `clipboard-read` and `clipboard-sanitized-write` for `http://localhost` (no port 80). With `clipboard-write`, `writeText` is denied.
  **Why:** the denial looks exactly like an app bug; ordinary browsers copy without any grant.
