# P10 — Referee operations and live match

Implement referee assignment/availability, assigned-match authorization, event types (goal, assist, yellow, red, substitution), match clock, event sequence, automatic second-yellow dismissal, event correction audit, persisted event-first writes, Socket.IO broadcast/outbox, reconnect/replay. Add live referee and viewer screens. Acceptance: unauthorized referee cannot write; duplicate request does not duplicate event/score; reconnect recovers missing events in sequence.

## Output
Provide a concise implementation report and update `PROJECT_STATUS.md`, `CHANGELOG.md`, and relevant docs with verified facts only.
