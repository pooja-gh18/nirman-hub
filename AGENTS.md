<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## NIRMAN - Youth for Purposeful Life Architecture

Always follow this structure and these rules across all 4 stages:

- `src/app/` — Next.js App Router routes and layouts (`@/` maps to `src/`). Pages are thin and never query the database directly.
- `src/components/` — Reusable mobile-first UI components (navigation, cards, calendar, journey path, icons, modals).
- `src/lib/` — Supabase clients (Stage 2+) and all data-fetching/mutation functions, plus pure helpers (Stage 1 dummy data lives in `src/lib/dummy-data.ts`).
- `src/types/` — Shared TypeScript types (`src/types/nirman.ts`).
- `supabase/migrations/` — SQL migration files for tables, Row Level Security (RLS), and seed scripts (Stage 2+).

### Rules
1. **No direct DB queries in pages:** Always call functions in `src/lib/`.
2. **Secrets in env vars only:** Never commit `.env*` files or hardcode API keys/secrets in Git. Never ask users to paste secret keys in chat.
3. **Row Level Security everywhere:** Every Supabase table must have RLS enabled with explicit least-privilege policies.
4. **Keep it simple & mobile-first:** Design for phone screens first (`max-w-[430px]` centered app shell on desktop) using the NIRMAN earth & leaf palette:
   - Mud brown: `#6B4A32`
   - Leaf green: `#3F6B35`
   - Light leaf: `#A8C686`
   - Cream: `#F7F2E8`
   - Pending orange: `#E8892B`
5. **Time zone:** Daily reminders and India-date calculations use IST (`Asia/Kolkata`).
6. **Letter security:** The Letter to Self lock until `workshop2_date` is enforced by Supabase RLS using database time, not only the UI.
