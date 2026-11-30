# Architecture Decision Records

## ADR-001 — React Native + Expo + TypeScript
Status: Proposed baseline.
Reason: Shared mobile implementation for Android and iOS with TypeScript.

## ADR-002 — NestJS modular monolith
Status: Proposed baseline.
Reason: Structured modules, TypeScript consistency, lower operational complexity than microservices.

## ADR-003 — PostgreSQL as source of truth
Status: Proposed baseline.
Reason: Relational integrity, transactions, constraints, and reporting.

## ADR-004 — Clean Architecture within modules
Status: Adopt.
Reason: Keep business rules independent from frameworks and persistence.

## ADR-005 — Match roster snapshots
Status: Adopt.
Reason: Historical match participation must not change when team membership changes later.

## ADR-006 — Event-first live match
Status: Adopt.
Reason: Persist authoritative events before broadcasting; derive score/statistics from events.

## ADR-007 — Ledger-based points
Status: Adopt.
Reason: Traceability, idempotency, corrections, and fraud resistance.

## ADR-008 — Cash at field for MVP
Status: Proposed baseline.
Reason: Avoid payment-provider dependency at launch.
Online wallet integration remains disabled until contractual, technical, and regulatory checks pass.

## ADR-009 — Provider-neutral payment adapter
Status: Adopt if online payment proceeds.
Reason: Avoid coupling business logic to Jaib or a third-party aggregator.

## ADR-010 — Asia/Aden business timezone
Status: Adopt.
Reason: Local field schedules and monthly awards must follow local calendar boundaries.

## ADR-011 — npm workspaces
Status: Adopt.
Reason: The repository had no existing package manager or lockfile, and the product owner selected npm for the P1 foundation.

## ADR-012 — Admin framework
Status: Deferred.
Reason: The web framework remains unselected; the workspace contains only a framework-agnostic TypeScript placeholder until this decision is made.
