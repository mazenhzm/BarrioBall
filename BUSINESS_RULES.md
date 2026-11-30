# Business Rules — Barrio Ball

Decision-sensitive values in this baseline are not owner approvals. Follow the status and implementation gates in `docs/PRODUCT_DECISIONS.md`; do not implement a value marked PROPOSED or BLOCKED as an approved policy.

## Teams
- A player can have up to five active team memberships (owner approval: 2026-11-30).
- One active captain per team; optional one vice-captain unless product owner changes it.
- The team creator is the initial captain. If a captain's team membership or account becomes unavailable, promote an active vice-captain; reject the action when no active vice-captain exists. Explicit transfers require an active member and are atomic (owner approval: 2026-11-30).
- Vice-captains may approve/reject join requests, remove/suspend members, book or create/accept challenges for the team, and edit the team profile/manage its roster. They may not appoint/remove another vice-captain; all unlisted actions are denied (owner approval: 2026-11-30).
- Captain departure promotes an active vice-captain; reject departure if no active vice-captain exists, until a replacement is arranged.
- Team with match history is archived, not hard-deleted.
- Team roster limits are configured by format and must be approved before production.

## Match formats
Supported: 5, 6, 7, 8, 9, 11-a-side.
The announced player count includes the goalkeeper (owner approval: 2026-11-30). Per-side limits approved on 2026-11-30 are: 5-a-side, 5 on-field + up to 3 substitutes (roster 8); 6-a-side, 6 + up to 4 (roster 10); 7-a-side, 7 + up to 3 (roster 10); 8-a-side, 8 + up to 2 (roster 10); 9-a-side, 9 + up to 3 (roster 12); and 11-a-side, 11 + up to 4 (roster 15).
Match duration means total scheduled elapsed time. Each approved format uses one continuous period with no scheduled inter-period break (owner approval: 2026-11-30). Total duration is 90 minutes for all six MVP formats: 5-, 6-, 7-, 8-, 9-, and 11-a-side (owner approval: 2026-11-30).

The match roster remains editable until match start, then locks. Emergency changes after the lock require an authorized override and an audit entry (owner approval: 2026-11-30).

## Fields and availability
- Field registration requires a contact-verified account. Registration grants `FIELD_OWNER` and creates a `PENDING` field; only `PLATFORM_ADMIN` can activate, suspend, or archive it. An archived field cannot be reactivated.
- Only active fields and active format/price rows are public. An active field must have at least one priced supported format and one weekly schedule window.
- A field owner can manage only their own field profile, formats/prices, weekly schedule, and closures. Suspended or archived fields cannot be modified by their owner.
- Weekly windows use Asia/Aden local dates and 24-hour wall-clock times; weekday 0 is Sunday. Multiple non-overlapping windows may be set for a weekday.
- Every generated slot matches the approved 90-minute duration for all six formats and must fit fully within a schedule window. Slot start times advance by the format duration from each window's opening time.
- Closure and generated-slot timestamps are stored as UTC instants. Closure requests require explicit timezone offsets; a closure overlapping a reserved slot is rejected.
- Availability generation snapshots the field's current positive YER price in minor units. Existing generated slots retain their snapshot when listed pricing changes. No online-payment workflow is part of P6.

## Match roster
- Every match has two sides.
- Match roster is a snapshot of participants and their represented side.
- No player may be active on both sides.
- Team membership does not imply match participation.
- Roster remains editable until match start, then locks; emergency changes afterward require an authorized override with reason and audit trail (owner approval: 2026-11-30).
- A team side requires the full on-field lineup for its format and has no minimum substitute count. An individual side also requires its approved minimum substitute count (owner approval: 2026-11-30).
- Registering a participant on a team side does not require an active team-membership row; the match roster is a participant snapshot (owner approval: 2026-11-30).
- Only an active platform administrator may override the roster lock; require a reason and audit the actor plus before/after data (owner approval: 2026-11-30).
- A removed participant rejoining the same match reactivates the existing roster row; retain state changes in the roster audit history (owner approval: 2026-11-30).
- Post-lock changes require authorized override with reason and audit trail.

## Open Challenge
- A field owner publishes an available time with format and fill deadline; publishing immediately places a temporary reservation on the slot (owner approval: 2026-11-30).
- Each side has a claim mode: TEAM or INDIVIDUALS.
- A side can be claimed once; claim mode becomes immutable after first accepted participant unless admin resets before match creation.
- If side A is claimed by a team, individuals can only join side B.
- If side A is claimed by individuals, a team can only claim side B.
- Each side must reach required participant count before challenge can become ready.
- For an individual side, the minimum registered roster is: 5-a-side 5 on-field + 1 substitute; 6-a-side 6 + 1; 7-a-side 7 + 2; 8-a-side 8 + 2; 9-a-side 9 + 3; 11-a-side 11 + 4. The on-field count includes the goalkeeper (owner approval: 2026-11-30).
- Individual-side maximum capacity equals the approved match roster limit for each format: 8, 10, 10, 10, 12, and 15 respectively (owner approval: 2026-11-30).
- Reaching the minimum participant count completes an individual side automatically; no organizer/admin approval is required (owner approval: 2026-11-30).
- Individual sides use a shared identity across matches within a calendar year, and their results and points are aggregated as a team. A platform administrator manages the identity. It ceases to be active at the end of the calendar year in the Asia/Aden business timezone; create a new identity record each year and retain prior-year identities as historical records without reuse (owner approval: 2026-11-30).
- Prevent duplicate player registration and same player on both sides.
- An unfilled challenge expires automatically at its fill deadline and its reserved slot is released immediately (owner approval: 2026-11-30).
- Booking is confirmed atomically when the configured confirmation conditions are met.

## Booking
- Server is authoritative for availability, pricing, and status.
- A booking awaiting electronic payment is HELD for up to three hours. Successful payment changes it to CONFIRMED; if payment is not completed within three hours, it becomes EXPIRED and the slot is available again (owner decision: 2026-11-30).
- P7 booking requests accept only a slot and optional team plus an `Idempotency-Key`; the server creates HELD status and snapshots the slot price. Clients cannot supply a booking status, price, currency, or payment method.
- Only the active team captain can create a booking for a team (P7 scope); this narrows the earlier general vice-captain booking permission for field reservations.
- A `FINANCE_REVIEWER` or `PLATFORM_ADMIN` confirms a held booking only after independently verifying electronic payment. P7 does not implement payment intents, checkout, provider calls, or refunds.
- Booking creation is idempotent per requester/key. A database status-history trigger records creation and status transitions; system expiry events have no user actor.
- Every available booking slot is 90 minutes. When a match is linked to a booking, the FieldSlot is authoritative for field, format, start, and end; the match uses the same field and format and starts at the slot start.
- No overlapping active booking. REQUESTED, HELD, and CONFIRMED reservations block overlapping availability. NO_SHOW blocks only until the slot ends; retain its historical status afterward.
- Booking transitions: REQUESTED → HELD, CONFIRMED, CANCELLED, or EXPIRED; HELD → CONFIRMED, CANCELLED, or EXPIRED; CONFIRMED → CANCELLED, COMPLETED, or NO_SHOW. CANCELLED, COMPLETED, NO_SHOW, and EXPIRED are terminal.
- Holds expire automatically using the database clock.
- Booking cancellation is allowed up to 24 hours before the reserved slot starts, with a full refund for a permitted customer cancellation. There is no grace period after slot start. The field owner/manager records a no-show based on direct confirmation that the customer did not attend; prepaid no-show bookings are not refunded, and the slot remains reserved until its scheduled end (owner approval: 2026-11-30).
- NO_SHOW cancels a linked SCHEDULED or READY match. If the match is LIVE, its status remains LIVE; a COMPLETED match remains terminal.
- A linked booking must be CONFIRMED before its match can become LIVE. CANCELLED and EXPIRED booking changes do not otherwise propagate to match status.
- Only the active team captain can book for a team field slot.
- Field owner cannot edit a slot already reserved without cancellation workflow.

Match transitions are SCHEDULED → READY or CANCELLED; READY → LIVE or CANCELLED; LIVE → COMPLETED. COMPLETED and CANCELLED are terminal. A match cannot be cancelled after it starts.

## Referee and events
- A player may self-register as a referee and hold both roles; registration immediately activates the referee role without review or qualification checks. A registered referee selects/accepts an available match themself, and acceptance assigns that referee to the match (owner approval: 2026-11-30).
- Referee compensation is YER 500 per match, paid by the platform through daily transfers to an electronic wallet/payment account; only the referee who actually officiates is paid, and a cancelled/replaced or absent referee is not paid (owner approval: 2026-11-30); no provider is selected. A referee may cancel an accepted assignment up to 24 hours before match start. After that cutoff, a platform administrator may cancel the assignment in an emergency and make the match available for a replacement; the action is audited (owner approval: 2026-11-30). Match/referee dispute reporting is out of MVP scope (owner decision: 2026-11-30).
- Only assigned referee (or authorized admin override) can record live events.
- Event references a match roster participant.
- Two yellow cards for same player in same match cause one dismissal/red-card consequence.
- Substitution records outgoing and incoming players and updates active-on-field state.
- A player who has been substituted out may re-enter in any approved format (owner approval: 2026-11-30).
- Substitution events are unlimited per side/match in every approved format; the rostered substitute limit still applies (owner approval: 2026-11-30).
- Match event time is elapsed time from match start and continues during breaks (owner approval: 2026-11-30).
- Event corrections require reason and audit record.
- Match cannot be finalized until the referee submits the final result.

## Points
- Team win +10; draw +5; loss 0 (owner approval: 2026-11-30).
- Player win +4; draw +2; loss 0 (owner approval: 2026-11-30).
- Player of the Match +2 additional points (owner approval: 2026-11-30).
- A Player of the Match on the losing side does not receive the +2 bonus (owner approval: 2026-11-30).
- Points are applied once per finalized match.
- A correction reverses prior ledger entries and applies corrected entries.
- Do not award points for cancelled/unapproved matches.

## Monthly awards
- Use Asia/Aden calendar month.
- Only finalized, approved matches count.
- Team of Month, Player of Month, Top Scorer.
- Team of the Month uses monthly points, goal difference, wins, then goals for, higher values first (owner approval: 2026-11-30).
- Player of the Month goes to the player with the highest player-point total from approved matches in the Asia/Aden calendar month (owner approval: 2026-11-30).
- Top Scorer goes to the player with the highest number of goals credited in approved matches in the Asia/Aden calendar month (owner approval: 2026-11-30).
- All players tied for Player of the Month or Top Scorer receive the award (owner approval: 2026-11-30).
- A tie for Team of the Month is resolved by decisive matches whose format is selected by the platform administrator from approved MVP formats. The matches count as regular matches for points and all statistics in the period in which they are played. For two tied teams, a single decisive match is used. For exactly three: two teams play first; the winner advances to the final, the loser plays the third team, and that match's winner advances to the final. For four or more, even numbers use successive knockout rounds, while odd numbers greater than three use a round-robin group in which every team plays every other team with no byes. Group results are ranked using group points, goal difference, wins, and goals for, in that order and highest first. All teams tied at the top after the group receive the award (owner approval: 2026-11-30). If a decisive match is drawn after regular time, a penalty shootout determines the official winner, changes it to win/loss, and applies approved win/loss points; shootout goals count in ordinary team/player goal statistics, goal difference, goals for, and Top Scorer totals.
- Persist a calculation snapshot and rules version.
- Tie-breakers must be approved and published before awards are activated.

## Payments
- Electronic payment is required; cash at the field is not accepted (owner decision: 2026-11-30, superseding the earlier cash-at-field approval). A pending payment holds the slot for three hours; successful payment confirms the booking and unpaid bookings expire. At rollout, currently HELD bookings whose old expiry is still in the future are extended to three hours from creation; already expired holds are not revived. Jaib remains the selected provider. The platform receives booking payments, deducts a fixed commission of YER 100 per booking, and automatically transfers the remainder to the field's account when the referee records the match as started; transfers to the field are free, and the platform bears any payment-processing fees. Actual payment-processing fees, provider contract/API availability, and legal/commercial readiness must be confirmed before payment implementation.
- OTP is not proof of payment.
- Screenshot/reference is evidence for review, not automatic proof.
- Payment is verified only from an independent trusted source or authorized finance reviewer.
- One external transaction reference can be linked to only one successful payment.
- Payment state transitions are audited and idempotent.
