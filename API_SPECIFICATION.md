# API Specification — Initial Contract Map

Planned base path: `/api/v1`. The current NestJS application has no global version prefix, so implemented identity and player endpoints below are mounted at their listed root paths. Exact schemas are authored during implementation and published through OpenAPI.

## Auth

- `POST /identity/register` — phone, display name, and password; assigns `PLAYER`.
- `POST /identity/verification/request` — requests contact verification (development/test adapter only).
- `POST /identity/verification/confirm` — verifies the phone using the one-time code.
- `POST /identity/login` — phone/password; returns a 15-minute bearer access token and a refresh token.
- `POST /identity/refresh` — rotates the refresh token; reuse revokes its session.
- `POST /identity/logout` — revokes the refresh-token session.
- `GET /identity/me` — requires a valid bearer access token.
- `GET /identity/users/:userId` — requires authentication; resource owner or platform administrator.
- `GET /identity/admin/users/:userId` — requires authenticated, verified `PLATFORM_ADMIN`.

The access-token secret is supplied through `AUTH_ACCESS_TOKEN_SECRET` (minimum 32 bytes). Registration/request responses may include a verification code only in development/test. No real SMS provider is configured; production startup is blocked until a production verification adapter is configured.

## Players

- `GET /players/me` — requires a bearer access token; returns the caller's public profile fields.
- `PATCH /players/me` — requires a bearer access token; updates only the caller's display name, avatar URL, city, preferred position, or public bio.
- `GET /players/:id` — public profile; returns only id, display name, avatar URL, city, preferred position, and public bio.
- `GET /players/rankings`

Phone, contact-verification state, roles, password hashes, sessions, and refresh credentials are excluded from player profile responses. Profile statistics, achievements, levels, and `/players/:id/statistics` are not implemented because no authoritative aggregate source is available.

## Teams

- `GET /teams` — public active-team list; returns at most 100 summaries.
- `GET /teams/:teamId` — public team page with active member IDs, display names, and roles only.
- `POST /teams` — authenticated; creates a team from name and optional city; creator becomes captain.
- `PATCH /teams/:teamId` — captain or vice-captain; updates name and/or city.
- `POST /teams/:teamId/join-requests` — authenticated player requests to join an active team.
- `GET /teams/:teamId/join-requests` — captain or vice-captain; lists pending requests.
- `POST /teams/:teamId/join-requests/:requestId/approve` — captain or vice-captain; active teams only.
- `POST /teams/:teamId/join-requests/:requestId/reject` — captain or vice-captain; pending requests may still be rejected after archive.
- `POST /teams/:teamId/leave` — authenticated player leaves their own membership, including from an archived team.
- `POST /teams/:teamId/members/:userId/status` — captain or vice-captain; JSON body `{ "status": "SUSPENDED" | "REMOVED" }`.
- `POST /teams/:teamId/members/:userId/restore` — captain or vice-captain; restores a suspended member of an active team.
- `POST /teams/:teamId/vice-captain` — captain appoints an active member; JSON body `{ "userId": "..." }`.
- `DELETE /teams/:teamId/vice-captain` — captain removes the active vice-captain role.
- `POST /teams/:teamId/transfer-captain` — captain transfers captaincy to another active member; JSON body `{ "userId": "..." }`.
- `POST /teams/:teamId/archive` — captain archives the team without deleting team, membership, or match references.

Team-management requests require bearer authentication except the public list and team page. Vice-captains may manage join requests, update the team profile, and remove/suspend eligible members; they cannot appoint/remove a vice-captain, transfer captaincy, or archive. Database constraints enforce one active captain/vice-captain per team and at most five active team memberships per player. Archiving preserves current active memberships and their cap usage; new join requests and approvals are blocked.

The P5 mobile flow is available at `/teams` and supports public browsing, login, team creation, join requests, basic team/member management, and archive/leave actions. Team logo, home-field, format preference, roster, points, and record are not returned or editable by these P5 endpoints.

## Fields and slots

- `POST /fields` — authenticated and contact-verified; creates a `PENDING` field profile and grants the caller `FIELD_OWNER`.
- `GET /fields` — public list of active fields.
- `GET /fields/mine` — `FIELD_OWNER`; lists the caller's fields, including fields awaiting verification.
- `GET /fields/:fieldId` — public active field profile with active format prices.
- `PATCH /fields/:fieldId` — `FIELD_OWNER`; updates only the owner's profile fields.
- `PUT /fields/:fieldId/formats` — `FIELD_OWNER`; replaces active supported formats and YER prices; body entries contain `format`, positive integer `priceAmountMinor`, and optional `currency: "YER"`.
- `PUT /fields/:fieldId/schedule` — `FIELD_OWNER`; replaces weekly windows; body is an array of `{ "weekday": 0, "opensAt": "08:00", "closesAt": "12:00" }` values, where weekday 0 is Sunday and multiple non-overlapping windows may be supplied per day.
- `POST /fields/:fieldId/closures` — `FIELD_OWNER`; creates a closure using timezone-explicit ISO 8601 `startsAt` and `endsAt` timestamps; closures cannot overlap a reserved slot.
- `GET /fields/:fieldId/availability?date=YYYY-MM-DD&format=FIVE_A_SIDE` — public availability for an active field, with supported format enum values `FIVE_A_SIDE`, `SIX_A_SIDE`, `SEVEN_A_SIDE`, `EIGHT_A_SIDE`, `NINE_A_SIDE`, and `ELEVEN_A_SIDE`.
- `GET /admin/fields?status=PENDING` — `PLATFORM_ADMIN`; lists fields for status review (defaults to `PENDING`) and includes the owner user ID.
- `PATCH /admin/fields/:fieldId/status` — `PLATFORM_ADMIN`; sets `ACTIVE`, `SUSPENDED`, or `ARCHIVED`. Activation requires at least one priced format and one weekly schedule; archived fields cannot be reactivated.

Field-owner write routes require the `FIELD_OWNER` role and database-verified ownership. Only active fields appear in public profiles/availability. Weekly schedule dates and clock times use `Asia/Aden`; generated slot and closure instants are persisted in UTC. Slots use the approved 90-minute duration for every supported format, are created on demand by availability queries, and retain their original price snapshot after a format price changes. Availability responses encode `priceAmountMinor` as a decimal string. No online payment API is implemented in P6 or P7. Cash-at-field is not accepted. The electronic-payment provider, checkout, payment intents, and refund processing remain outside P7.

## Bookings

- `POST /bookings` — authenticated; requires an `Idempotency-Key` header (8-128 visible ASCII characters) and a JSON body containing only `slotId` and optional `teamId`. The server validates an active future slot, creates a `HELD` booking with a three-hour expiry, and snapshots price/currency from the slot. A team booking requires its active captain. Client-supplied status, price, currency, and payment method are rejected.
- `GET /bookings` — authenticated; lists bookings created by the caller, their teams where they are current captain, and fields they own. `FINANCE_REVIEWER` and `PLATFORM_ADMIN` can review all bookings.
- `GET /bookings/:bookingId` — requester, current team captain, field owner, finance reviewer, or platform admin.
- `GET /bookings/:bookingId/history` — same access rules; returns database-recorded status changes.
- `POST /bookings/:bookingId/confirm` — `FINANCE_REVIEWER` or `PLATFORM_ADMIN`; no body. Confirms an unexpired hold after payment has been independently verified. This is a verification action, not an online payment integration.
- `POST /bookings/:bookingId/cancel` — booking requester or active team captain; marks an active hold/booking cancelled when requested at least 24 hours before the slot.

Holds expire using the database clock and are also swept by the expiration worker. Creation is idempotent per requester/key; reusing a key with different slot/team input returns a conflict. Booking lifecycle changes are recorded in `booking_events`.

## Challenges

- `POST /challenges/team`
- `POST /challenges/open`
- `GET /challenges`
- `GET /challenges/:id`
- `POST /challenges/:id/accept-team`
- `POST /challenges/:id/reject`
- `POST /challenges/:id/sides/:sideId/join-individually`
- `POST /challenges/:id/cancel`

## Matches

- `GET /matches/:id`
- `PUT /matches/:id/roster`
- `POST /matches/:id/roster/lock`
- `POST /matches/:id/assign-referee` (admin)
- `POST /matches/:id/start`
- `POST /matches/:id/events`
- `GET /matches/:id/events`
- `POST /matches/:id/finalize`

## Rankings and awards

- `GET /rankings/teams`
- `GET /rankings/players`
- `GET /rankings/teams/performance`
- `GET /awards/monthly?period=YYYY-MM`

## Payments and notifications

- `POST /payment-intents`
- `POST /payment-intents/:id/submissions`
- `GET /payments/:id`
- `POST /admin/payments/:id/verify`
- `POST /admin/payments/:id/reject`
- `GET /notifications`
- `POST /notifications/:id/read`

## API rules

- All protected routes enforce server-side authorization.
- Validate ownership and state transitions.
- Use idempotency keys for booking and payment actions.
- Never accept points, score totals, or authoritative price from client.
- Return stable error codes, not raw database errors.
