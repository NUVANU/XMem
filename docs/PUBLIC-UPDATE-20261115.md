# Public source update — 2026-11-15

Public package **0.1.2**, MPL-2.0, includes the R6 RestoreBudget hotfix. This is a source synchronization; it does not create a binary GitHub Release or establish overall V1 acceptance.

## Provenance and packaging

Source and synthetic tests come from the retained 2026-11-14 RestoreBudget candidate that produced the locally installed runtime. The upstream runtime build was `48013edefb7274cade2b019915e1c721f5360d0dbc3d57efb8d3a84326ccbba0`.

Public packaging aligns package/lock versions to 0.1.2 and MPL-2.0, replaces the stale runtime candidate label with `COMMUNITY_SOURCE_RELEASE`, adjusts its matching package-version assertion, and adds bilingual/public documentation and the existing runtime staging helper. One older Companion test is updated to expect explicit failure when 100 bytes cannot fit interpretation, while retaining an INCOMPLETE/withheld-continuity case at 600 bytes. Product budget logic is unchanged. Packaging changes the runtime fingerprint; the upstream build above is provenance, not the fingerprint of this public package. Do not rewrite old evidence to the new version or bypass another tool's build allowlist.

Runtime TypeScript sources otherwise retain the accepted upstream implementation. Internal development/QA histories, personal project data, live databases, private conversations, and installed dependencies are not published. The public tests contain only five reviewed synthetic files (23 scoped cases); historical machine-bound integration harnesses and broader private test fixtures are retained locally outside the public tree. The upstream 89/19 counts remain historical scoped results and are not relabeled as public-tree test totals.

## What was fixed

Recovery formerly compiled the body against the complete budget before adding interpretation, so near-limit restoration could overflow. It now reserves the exact maximum interpretation bytes first, compiles against the remainder, and checks the combined result. Mandatory content remains mandatory, optional bodies can remain whole references, and insufficient mandatory budgets fail explicitly. The 16 KiB ceiling and narrower policy limits remain unchanged.

## Existing upstream validation

- Independent Review passed.
- Complete native regression package: **89/89**.
- Separate supplementary Core verification: **19/19**, overlapping existing coverage rather than 19 additional unique tests.
- Fresh MCP boundary fixtures passed at **16,384** and **16,000** bytes. The large optional-only fixture returned references plus interpretation; it did not inline all historical text.
- Configured new process and actual project checkpoint recovery were checked. Already open chats still required reconnecting.

Original failures, unknowns, consumed attempts, and old runtime were retained locally. The scope is the budget hotfix and those actual exits, not universal host support, full automatic capture, all-history retrieval, model accuracy, or overall V1 release acceptance.

The public five-file package passed 23/23 scoped checks after the documented legacy assertion correction. Package test scripts are limited to these shipped tests; upstream wider-suite totals remain separate.
