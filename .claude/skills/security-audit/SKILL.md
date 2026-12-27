---
name: security-audit
description: Perform a read-only security audit of Kinetic or a specified package, focusing on authentication, authorization, data isolation, and untrusted input. Use when asked for a security audit or a targeted review of a security boundary.
---

# Objective

Identify security weaknesses in the requested scope, establish the evidence for each finding, and recommend fixes and regression checks.

# Workflow

1. Read `AGENTS.md` and the relevant parts of `docs/ARCHITECTURE.md` from the repo root. Start with §13 for auth, §14 for the API surface, and §20 for invariants. Use the implementation to establish actual behavior.
2. Identify entry points and trust boundaries. Inventory relevant route handlers, server actions, server-rendered data reads, and service endpoints. Include direct access to the route engine or tile provider when it falls within scope.
3. Trace authentication and authorization from session resolution to each sensitive read or mutation. Check session-derived write identity, ownership constraints, and visibility rules at the data access layer. Follow shared helpers and alternate callers across packages to find inconsistent enforcement.
4. Trace untrusted input from parsing through validation to its destination. Include uploads, query parameters, and upstream service requests where relevant. Check size, rate, and work limits and inspect responses and logs for sensitive data exposure.
5. Collect evidence from code and, where appropriate, run existing local defensive checks with disposable fixtures. Verify expected rejection or isolation behavior using safe assertions, such as checking that one fixture account cannot read another account's private record. Record the check and its observed result. Use source evidence for paths that cannot be checked safely.
6. Consolidate findings by root cause and order them by priority. Record each relevant entry point under the same finding when it shares the fix.

# Rules

- Keep the audit read-only for repository source and configuration. Use local, disposable data for behavioral checks.
- Keep production systems, live user data, exploit payloads, and automated probing outside the audit.
- Base confidence on evidence. Identify the specific unknown for any unverified finding.
- Limit findings to security impact. Report blocked or unexecuted checks explicitly.
- Redact credentials, tokens, and sensitive data from evidence and reports.

# Finding format

For each finding, include:

- **Priority** — P0 for critical exposure, P1 for high impact, P2 for moderate impact, or P3 for low impact. Consider reachability, prerequisites, and affected data.
- **Confidence** — confirmed when the reachable behavior is established by source or a safe check, likely when a material assumption remains, or speculative when evidence is incomplete. State how confidence was established.
- **Location** — file and line for the root cause, with affected callers where relevant.
- **Root cause and impact** — explain the missing or ineffective control, its prerequisites, and who or what is affected.
- **Verification** — describe the code path or safe local check and its expected and observed behavior. Label unexecuted checks.
- **Suggested fix and regression check** — point to the enforcement layer and describe the authorization, isolation, or validation property that should hold after the fix.

# Completion criteria

Summarize scope inspected, checks executed and their results, confirmed findings, unverified findings, areas excluded or blocked, and recommended next actions. If the audit found no confirmed issues, state that outcome alongside the coverage limits.
