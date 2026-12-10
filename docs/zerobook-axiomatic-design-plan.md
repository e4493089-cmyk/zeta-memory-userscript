# ZeroBook — Axiomatic Design / writing plan
Baseline: v1.8.47, blob b1e212a3c97c32656813887d73cfc3f65ca7ca02.

## Requirements and constraints
FR1 collect and verify RP turns; FR2 generate/update summaries (API/manual, presets, checkpoints, review); FR3 manage memory and lifecycle (cards, chronology, people, knowledge, world, lorebook); FR4 select relevant memory within budget (keyword, semantic, retention); FR5 apply and restore server-side memory safely, user notes/status; FR6 persist/restore/export/backup without losing data; FR7 independently configure features; FR8 present UI and diagnostics. Preserve all existing features, file schemas, script entry points, API contracts, and browser compatibility.
DP1 ledger/collection; DP2 summary workflow; DP3 memory rules; DP4 retrieval; DP5 carrier; DP6 storage/backup; DP7 configuration; DP8 UI/diagnostics.

Qualitative impact matrix, not measured partial derivatives. X denotes required or observed influence. Diagonal is the desired ownership model; lower-order pipeline dependencies remain necessary. See MIT https://web.mit.edu/axiom/www/introduction.shtml.

## Writing plan
1. Separate settings read-modify-write from form and carrier callers. Use narrow patches against latest settings; serialize writes and use Web Locks where supported. Preserve legacy migration and backup restore behavior. Do not hold a settings lock while calling network or showing confirmation.
2. Protect GM state commit with revision check plus lock where supported; retain existing IndexedDB transactional checks. Reject stale writes rather than overwrite silently; do not auto-merge divergent ledger/draft changes. Keep snapshot handling and backup features.
3. Separate active memory from archived/superseded records at summary-context, duplicate and repair boundaries; retain archived records in storage and manual browsing. Preserve explicit availability/rules during history restoration. Do not modify locked/manual records.
4. Decouple collection failure from optional post-reply carrier execution, preserving safe original-source verification and diagnostic logs. Separate reporting failures from successful carrier work where feasible. Do not change transport protocols.
5. Correct actual diagnostic version to metadata version. Add isolated regression tests covering state/settings concurrency, memory lifecycle, and failure isolation. Verify syntax, public action/feature inventory and no duplicate function declarations.
6. Future work: split UI refresh and state persistence into domain ports with explicit snapshots, separate full refresh from per-tab rendering, add live browser/iOS and server mock integration tests. Whole-system diagonal matrix cannot be certified without these tests; pipeline dependencies remain triangular, not zero.

## Audit criteria
No deleted UI action, schema field, existing transport feature, or backup route. Failed writes do not masquerade as success. Existing user data is not migrated destructively. Independent-model review unavailable in this interface; record that limitation and perform main-model static/behavioral audit.
