# Module Boundaries

| Module | Owns | Must not own |
|---|---|---|
| Identity | users, sessions, verification | team business rules |
| Players | public profile and player preferences | match score |
| Teams | teams, memberships, join requests | match roster history |
| Fields | field profile, owner verification inputs, formats/pricing, schedules, closures | booking confirmation |
| Availability | Asia/Aden slot generation, UTC slot persistence, price snapshots, availability queries | payment reconciliation |
| Bookings | reservation lifecycle, idempotency, history, and conflict prevention | team membership and payment processing |
| Challenges | challenge lifecycle and side claims | final match statistics |
| Matches | match lifecycle and roster snapshots | wallet provider credentials |
| Referee | assignment and referee permissions | user role administration |
| Match Events | event log and live score | points policy |
| Statistics | derived player/team statistics | raw event editing |
| Points | ledger and ranking calculations | payment state |
| Awards | monthly award calculation/snapshot | lifetime point reset |
| Notifications | persisted notification and delivery | business authorization |
| Payments | intents, submissions, verification | general booking policy |
| Admin/Audit | privileged operations and audit | bypassing domain invariants |
