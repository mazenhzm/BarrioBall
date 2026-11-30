# UI/UX Guidelines

## Product direction
A football-first, energetic, trustworthy mobile experience. Avoid clutter and avoid social-feed patterns.

## Localization
- Arabic RTL is primary for initial release.
- English LTR readiness must be built into layout and typography.
- Use translation keys; never hardcode user-facing strings in feature components.
- Format dates/times in `Asia/Aden`.

## Main navigation proposal
1. Home / Discover
2. Fields
3. Challenges
4. My Teams
5. Profile

Role-specific actions appear contextually (field owner, captain, referee).

## Core screens
- Onboarding and login.
- Home: nearby fields, open challenges, upcoming match.
- Field search and details.
- Date/format availability.
- Booking confirmation and status.
- Team list, team page, members, join requests.
- Create team and edit team.
- Team challenge creation/response.
- Open challenge side selection and individual signup.
- Match details and lineup.
- Referee live-control screen.
- Live match viewer.
- Player profile and statistics.
- Team/player rankings.
- Monthly awards.
- Notifications.
- Field owner management.
- Admin dashboard (web).

## Interaction principles
- Show loading, empty, offline, success, and failure states.
- Confirm irreversible or high-impact actions.
- Explain why an action is unavailable.
- Do not show booking success before server confirmation.
- Live score screen must clearly indicate connection/reconnection state.
- Referee controls must minimize accidental taps and support confirmation for red-card/correction actions.
- Accessible touch targets and readable contrast.

## Design system
Create tokens for colors, spacing, typography, radii, elevation, and semantic status colors. Avoid scattering raw style values.
