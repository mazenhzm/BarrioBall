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

- `POST /fields`
- `GET /fields`
- `GET /fields/:id`
- `PATCH /fields/:id`
- `PUT /fields/:id/schedule`
- `POST /fields/:id/closures`
- `GET /fields/:id/availability?date=YYYY-MM-DD&format=6`
- `POST /bookings`
- `GET /bookings/:id`
- `POST /bookings/:id/cancel`
- `POST /bookings/:id/confirm`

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
