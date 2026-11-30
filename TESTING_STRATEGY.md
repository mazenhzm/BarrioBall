# Testing Strategy

## Test pyramid
1. Domain unit tests: business rules and value objects.
2. Application tests: use cases with repository fakes/mocks.
3. Infrastructure integration tests: PostgreSQL, Redis, object storage adapters.
4. API integration tests: auth, authorization, validation, state transitions.
5. Mobile component/navigation tests.
6. E2E tests for complete user journeys.
7. Load/concurrency tests for booking and live event paths.

## Mandatory critical scenarios
- Two captains attempt to reserve the same slot simultaneously: exactly one succeeds.
- Slot hold expires and becomes bookable.
- Unauthorized user cannot book on behalf of a team.
- User cannot join more than five active teams.
- User cannot appear on both match sides.
- Team side claim blocks individual registration on that same side.
- Challenge does not start before roster completion.
- Roster cannot be modified after lock without override.
- Only assigned referee can create match events.
- Two yellow cards trigger one dismissal.
- Duplicate event request does not duplicate score.
- Reconnect receives missing live events in correct order.
- Finalizing match twice does not duplicate points.
- Correcting match result reverses and reapplies ledger entries.
- Monthly award excludes matches outside the selected month/timezone.
- Duplicate payment reference is rejected.
- Screenshot alone cannot auto-verify payment.

## Quality gates
Every PR/phase must pass formatting, lint, typecheck, unit tests, relevant integration tests, and build. Record command and result in PROJECT_STATUS.md.
