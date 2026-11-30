# P12 — Notifications

Implement notification domain and persistence, event-driven notifications for challenges, booking changes, roster deadlines, referee assignment, match start, and awards. Add push provider adapter with local/mock implementation first. Support user preferences for noncritical notifications. Acceptance: notification is persisted even if push delivery fails; retries are idempotent; no sensitive payload in push.

## Output
Provide a concise implementation report and update `PROJECT_STATUS.md`, `CHANGELOG.md`, and relevant docs with verified facts only.
