---
name: release-notes
description: >-
  Persists player-facing release notes for the Bangkok pool and darts leagues
  after a coding task. Use at the end of every completed task that changes
  code in bangkok_pool_league, bangkok_darts_league, or bkkleague_backend,
  including features, bug fixes, and behavior changes. Calls the bkkleague
  MCP tool create_release_note before the final reply.
---

# Release notes

When a task changed product code, persist one release note before the final reply.

## When to write one

Write a note when a player can see the change in the app or on the public website: a feature, a bug fix, or a behavior change.

Skip admin-only changes. Players do not see admin pages, admin menus, admin tools, or internal APIs, so those are not release notes. Also skip a question, a review, a plan, or a change with no player-visible effect (comments, formatting, tests only, or a refactor with the same behavior). If you skip it, say why in one sentence in the final reply.

If a change mixes something players can see with something only admins can see, write the note about the player-visible part only.

## How

Call the bkkleague MCP tool `create_release_note` once. Do not insert SQL yourself.

- `title`: one short sentence for players
- `body`: markdown bullets of what changed, written for players
- `kind`: `feature`, `fix`, or `change`
- `audiences`: name the sport and the client. `pool` is pool only, `darts` is darts only, and both `pool` and `darts` means both leagues. `mobile` is the app only, `web` is the website only, and omitting both (or including both) means the app and the website. `all` means both sports and both clients. Pages label each note Pool, Darts, or Pool and darts, and App, Website, or App and website. The website and the apps list every note for that sport. Client tags do not hide a note.

The tool needs an authenticated admin session on the bkkleague MCP server. If the call is denied, say so in the final reply. Do not write the row another way.

One note per finished task. Do not create a second note for the same change in the same turn.

## Correcting a note

`admin_manage_release_notes` is the full CRUD tool. Actions: `list`, `get`, `create`, `update`, `delete`. `id` is required for get, update, and delete. `update` may change `title`, `body`, `kind`, `audiences`, and `hidden`. `list` includes hidden notes. `delete` removes the row.
