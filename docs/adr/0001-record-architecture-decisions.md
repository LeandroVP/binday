# ADR-0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

binday is built in a client/engineer setting. Decisions must be reviewable by the product owner now and understandable by anyone who maintains the open-source project later.

## Decision

Every significant technical decision is recorded as a short Architecture Decision Record (ADR) in `docs/adr/`, numbered sequentially, using this structure: context, decision, alternatives considered, consequences. ADRs are added through pull requests like code. An ADR is never rewritten after it is accepted; a later ADR supersedes it and both are linked.

Statuses: *Proposed* (in an open PR), *Accepted*, *Deferred* (agreed as a future option), *Superseded by ADR-NNNN*.

## Consequences

- The "why" of the architecture survives beyond this conversation and its participants.
- Small overhead per decision; trivial choices (formatting rules, folder names) do not get an ADR.
