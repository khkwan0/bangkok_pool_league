---
description: Require a player-facing release note after every completed coding task
---

At the end of every completed coding task that changes what players can see in the app or on the public website in `bangkok_pool_league`, `bangkok_darts_league`, or `bkkleague_backend` (features, bug fixes, or behavior changes), call the `bkkleague` MCP tool `create_release_note` once before your final reply.

Follow the `release-notes` skill for formatting (`title`, `body`, `kind`, `audiences`). Skip admin-only changes, questions, plans, reviews, and internal refactors with no player-visible effect, and state why if skipped.
