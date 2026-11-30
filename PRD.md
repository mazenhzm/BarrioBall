# Product Requirements Document — Barrio Ball

## 1. Problem

Local players struggle to find teams and opponents, organize friendly matches, and coordinate field bookings. Field owners have unfilled time slots and limited ways to expose availability to teams and individual players.

## 2. Goals

- Make local teams and players discoverable.
- Enable captains to organize team membership and match participation.
- Make field availability and booking transparent.
- Support team challenges and open mixed challenges.
- Provide trusted referee-led match records and live scores.
- Build credible player/team histories and rankings.
- Provide a manageable platform for field owners and administrators.

## 3. User personas

### Player

Creates a profile, joins teams, receives challenges, joins individual-player open challenges, views history and rankings.

### Captain

Creates/manages a team, approves members, selects match roster and substitutes, challenges teams, books fields.

### Field owner

Creates field profile, sets operating hours, prices, slot duration, closures, and publishes open challenges for unoccupied slots.

### Referee

Views assigned matches and approved rosters, records events, substitutions, score, cards, and player of the match.

### Admin

Manages users, teams, fields, referees, content, ranking corrections, and system settings.

### Finance reviewer

Reviews payment evidence and reconciles provider transactions. Must not receive unrelated administrative permissions.

## 4. Functional requirements

### Identity

- Register/login using the owner-selected phone-number and password flow.
- All ages may register and play (owner approval: 2026-11-30); any applicable guardian-consent, safeguarding, and age-related data requirements remain subject to legal review before launch.
- Verify phone contact before protected operations that require verified contact. Production verification-provider selection and legal readiness remain pending.
- Support short-lived access tokens, rotating refresh tokens, and logout/revocation.
- User can hold multiple roles with explicit permissions.
- Account suspension must block protected actions.

### Player profile

- Public profile: display name, avatar URL, city, preferred position, and public bio.
- Private data: phone, verification status, and account/security data; these are not part of profile responses.
- Statistics, achievements, and level remain planned profile information and must not be exposed until sourced from authoritative aggregates.
- Lifetime matches, goals, assists, wins, points, and monthly statistics.
- Player can request to join teams and leave a team subject to match/booking constraints.

### Teams

- Create team with name, logo, city, home field (optional), format preference.
- Team page shows members, captain, vice-captain, roster count, points, level, record.
- Captain approves/rejects join requests, removes or suspends members, appoints vice-captain.
- Vice-captains may approve/reject join requests, remove/suspend members, book or create/accept challenges for the team, and edit the team profile/manage its roster (owner approval: 2026-11-30). They may not appoint or remove another vice-captain; any unlisted actions are denied.
- Team has configurable roster limit by match format.
- A team with match history cannot be hard-deleted; use archive/deactivation and preserve history.
- Player may join at most five active teams (owner approval: 2026-11-30).
- Archiving a team keeps its existing memberships active and counted toward the five-team limit (owner confirmation during P5).

### Fields

- Owner creates field profile with name, address, map coordinates, photos, formats supported, facilities, contact, pricing.
- Owner configures weekly operating schedule, slot duration, price, booking buffers, closures, and special dates.
- Owner can publish an open challenge on an available time slot.
- Field ownership and manager access are verified by admin before public activation.

### Availability and booking

- Display slots by date and field.
- Prevent overlapping active reservations.
- Booking must use server-authoritative price and availability.
- Captain-only team booking.
- Booking lifecycle: requested/held/confirmed/cancelled/completed/no-show/expired as appropriate. The field owner/manager records a no-show based on direct confirmation that the customer did not attend; prepaid no-show bookings are not refunded, and the slot remains reserved until its scheduled end (owner approval: 2026-11-30).
- A pending electronic payment holds a slot for three hours; if payment is not completed by then, the booking expires and the slot is released.
- Cancellation is allowed up to 24 hours before the reserved slot starts; a permitted customer cancellation receives a full refund. There is no grace period after slot start. A prepaid no-show booking is not refunded, and its slot remains reserved until the scheduled end (owner approval: 2026-11-30).
- Electronic payment is required; cash at the field is not accepted (owner decision: 2026-11-30, superseding the earlier cash-at-field approval).
- All times are shown in Asia/Aden and stored in UTC.

### Challenges

- Team-v-team challenge: captain creates challenge and selects opponent, field/time, format, and optional message; opponent captain accepts/rejects.
- Open challenge: field owner publishes a vacant slot with two sides; publication immediately places a temporary reservation on the slot, linked to the fill deadline (owner approval: 2026-11-30).
- Each side accepts either a registered team or individual players, subject to side lock rules.
- Individual sides require at least: 5-a-side 5 on-field + 1 substitute; 6-a-side 6 + 1; 7-a-side 7 + 2; 8-a-side 8 + 2; 9-a-side 9 + 3; 11-a-side 11 + 4. Maximum participants equal the approved match roster limit for each format (8, 10, 10, 10, 12, 15 respectively). Reaching the minimum completes the side automatically without organizer/admin approval (owner approval: 2026-11-30).
- Once a side is claimed as a team, individuals cannot join that side; the opposite side remains available.
- A side cannot mix team and individual registration unless product owner explicitly enables it.
- An unfilled challenge expires automatically at the fill deadline, and its reserved slot is released immediately (owner approval: 2026-11-30).
- On completion, create a match and snapshot both rosters.

### Match and roster

- Match has two sides, format, scheduled time, field, assigned referee, status, and roster snapshots.
- Captain selects starters and substitutes for team sides.
- Individual side participants register themselves; reaching the approved minimum completes the side automatically without organizer/admin approval (owner approval: 2026-11-30).
- Individual sides have a shared identity that persists across matches; results and points are aggregated for that identity as a team. A platform administrator manages the identity, which ceases to be active at the end of the calendar year in the Asia/Aden business timezone. A new identity record is created each calendar year, and prior-year identities are retained as historical records and are not reused (owner approval: 2026-11-30).
- One player cannot appear on both sides.
- Keep the roster editable until match start, then lock it; emergency changes after lock require an authorized, audited override (owner approval: 2026-11-30).
- Emergency changes after lock require authorized override and audit entry.
- Matches use one continuous period with no scheduled inter-period break (owner approval: 2026-11-30). The total duration for all six MVP formats (5-, 6-, 7-, 8-, 9-, and 11-a-side) is 90 minutes.
- Match status: scheduled, ready, live, completed, cancelled.

### Referee and live match

- A player may self-register as a referee and may hold both roles; self-registration immediately activates the referee role without review or qualification checks (owner approval: 2026-11-30).
- A registered referee selects/accepts an available match themself; acceptance assigns the referee to that match (owner approval: 2026-11-30).
- Referee compensation is YER 500 per match, paid by the platform through daily transfers to an electronic wallet/payment account; only the referee who actually officiates is paid. A cancelled/replaced or absent referee is not paid (owner approval: 2026-11-30); no provider is selected. A referee may cancel an accepted assignment up to 24 hours before match start. After that cutoff, a platform administrator may cancel the assignment in an emergency and make the match available for a replacement; the action is audited. Match/referee dispute reporting is out of MVP scope (owner decision: 2026-11-30).
- Referee sees only assigned match data and approved roster.
- Match/referee dispute reporting is out of MVP scope (owner decision: 2026-11-30); this does not remove the audited correction workflow for authorized changes.
- Referee records goals, assists, yellow cards, red cards, substitutions, and other approved events.
- Two yellow cards trigger dismissal according to the match rules; system must prevent duplicate automatic red cards.
- Live events are persisted before broadcast.
- Viewers receive live score and event updates.
- Corrections require reason, permission, and audit trail.
- Referee selects Player of the Match after match completion.

### Statistics and points

- Statistics derive from approved match events and final match outcome.
- Points ledger is append-only or correction-based; never silently overwrite history.
- Team points and player points are independent.
- Team win +10, draw +5, loss 0 (owner approval: 2026-11-30).
- Player win +4, draw +2, loss 0, plus +2 additional points for Player of the Match. A Player of the Match on the losing side does not receive the bonus (owner approval: 2026-11-30).
- Recalculate only through controlled admin command with audit log.
- Rankings must be deterministic and paginated. Team performance order is monthly points, goal difference, wins, then goals for (higher first; owner approval: 2026-11-30). Teams tied across all criteria share a rank, and following ranks skip by the number of tied teams (owner approval: 2026-11-30).

### Awards

- Monthly Team of the Month, Player of the Month, Top Scorer of the Month.
- Only approved matches in the calendar month count.
- Team of the Month uses team monthly standings order: points, goal difference, wins, then goals for, higher values first (owner approval: 2026-11-30).
- Player of the Month goes to the player with the highest total player points from approved matches in the Asia/Aden calendar month (owner approval: 2026-11-30).
- Top Scorer goes to the player with the highest number of goals credited in approved matches in the Asia/Aden calendar month (owner approval: 2026-11-30).
- All players tied for Player of the Month or Top Scorer receive the award (owner approval: 2026-11-30).
- A tie for Team of the Month is resolved by decisive matches whose format is selected by the platform administrator from approved MVP formats. The matches count as regular matches for points and all statistics in the period in which they are played. For two tied teams, a single decisive match is used. For exactly three: two teams play first; the winner advances to the final, the loser plays the third team, and that match's winner advances to the final. For four or more, even numbers use successive knockout rounds, while odd numbers greater than three use a round-robin group in which every team plays every other team with no byes. Group results are ranked using group points, goal difference, wins, and goals for, in that order and highest first. All teams tied at the top after the group receive the award (owner approval: 2026-11-30). If a decisive match is drawn after regular time, a penalty shootout determines the official winner, changes it to win/loss, and applies approved win/loss points; shootout goals count in ordinary team/player goal statistics, goal difference, goals for, and Top Scorer totals.
- Store award snapshot and calculation version.
- Cash prizes require finance approval and payout evidence; MVP may announce awards without automated payouts.

### Notifications

- Push notifications for challenge received/accepted/rejected, booking confirmation/cancellation/change, roster deadlines, referee assignment, match start, and award announcement.
- Persist notification records; push delivery is best effort.
- Users can configure non-critical notification preferences.

### Payments

- MVP requires electronic payment; cash at the field is not accepted (owner decision: 2026-11-30, superseding the earlier cash-at-field approval). A pending payment holds the slot for three hours; successful payment confirms the booking, while an unpaid booking expires and releases the slot.
- Jaib is the selected provider (owner approval: 2026-11-30). The platform receives the booking amount, deducts a fixed commission of YER 100 per booking, and automatically transfers the remainder to the field's account when the referee records the match as started; transfers to the field are free, and the platform bears any payment-processing fees (owner approval: 2026-11-30). Integration must retain a provider-neutral boundary, with transaction reference, independent verification, reconciliation, and refunds/manual review. Actual payment-processing fees, contract/API availability, and legal/commercial readiness remain unresolved before implementation.
- Never expose secrets in client.
- No user-to-user wallet or stored-value balance in MVP.

### Admin dashboard

- Manage accounts, teams, fields, bookings, challenges, matches, referees, awards, and payment reviews.
- Role-based access and audit logs.
- Sensitive actions require confirmation and reason.

## 5. Non-functional requirements

- Security: OWASP-aligned API controls, rate limiting, secure storage, least privilege.
- Reliability: booking conflict prevention and durable match event storage.
- Performance: paginated lists; avoid N+1 queries; target p95 API response <500ms for common read endpoints under agreed load.
- Accessibility: readable contrast, touch targets, screen-reader labels.
- Localization: Arabic RTL first; design supports English LTR.
- Observability: structured logs, correlation IDs, error monitoring, metrics.
- Privacy: collect minimum personal data; define retention and deletion policy.
- Compatibility: supported current iOS/Android versions to be set at release.
- Offline behavior: read cached non-sensitive data; never claim a booking/payment/match event succeeded while offline.

## 6. MVP release gates

1. Identity and profiles.
2. Teams and membership.
3. Fields, availability, and safe booking.
4. Team challenges and open challenges.
5. Match roster and referee operations.
6. Live score and match completion.
7. Statistics, points, rankings.
8. Notifications and admin operations.
9. Payments only after legal/provider readiness.

## 7. Analytics events

Track onboarding completion, team created, join request, slot viewed, booking confirmed/cancelled, challenge accepted, open challenge filled, match started/completed, payment submitted/verified, and award viewed. Do not log sensitive personal data.
