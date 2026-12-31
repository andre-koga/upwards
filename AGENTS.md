# Agent Instructions

These instructions apply to the entire repository.

- Support mobile, tablet, and desktop layouts with responsive breakpoints.
- All user-visible copy goes through i18n, in both `en` and `pt`.
- Use theme tokens, not raw hex colors, and make every surface work in light and
  dark mode.
- Every pointer interaction needs a keyboard equivalent; icon-only controls need
  a label.
- Sync operations must stay idempotent, and sync conflicts stay reviewable in
  the app.
- Follow the scoped rules in `.cursor/rules/` (Supabase migration workflow,
  shared UI interaction states, What's new copy).
