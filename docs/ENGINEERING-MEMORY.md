# V2.1 engineering memory SDK candidate

SOURCE02 review remediation (2026-10-21): query/expand payloads now use
`xmem-engineering/2`. Each item, reference and expanded view has
`record_content_hash = SHA256(UTF8(original stored record.content))`, separate from
the unchanged full-source `source_content_hash`. Never trim, normalize or
reserialize the stored content before hashing. A file excerpt normally differs
from its complete source file. References require both hashes; missing old fields
fail validation and mismatched body hashes return PREVIEW_CHANGED. Requery with
the newly qualified build/pins; storage needs no migration. Preview promises a
body hash without returning the body. Existing budgets are unchanged.

Same logical memory_key plus the exact current previous_revision_id explicitly
replaces a record; default queries return its replacement and historical expansion
retains old bytes. Different keys do not imply semantic replacement. Withdrawal
can be an explicit replacement statement, not a new RETRACTED API. zod4.5.4 is
now direct matching the existing lock, with no version upgrade. Dated notes below
retain their original change scope.

Post-Dot XMEM-01 (2026-10-21): `captureEngineeringMemory` now requires the caller's
previously verified `expected_scope` object with exactly `project_id`,
`workspace_id`, `policy_hash` and `storage_location_hash` (both hashes are lowercase
SHA-256). This is an SDK capture input contract change; old SDK callers must be
updated together with the exact new build/pins. Missing or unknown keys are refused.
Use exported `EngineeringCaptureInput` / `EngineeringCaptureExpectedScope` types.
Do not reread policy inside capture and substitute that newer scope for the
caller's approved expectation. Task/version and audience roles remain explicit.

Capture shares the cooperating Owner policy/location locks, always in
policy -> location -> SQLite order. It checks scope while holding the policy lock
and checks the expected location before opening any database, holding the same
location lock through operation/close. A cooperating configuration transition
either wins first and capture refuses, or is excluded until the original-scope
commit completes. Locks do not authenticate the caller or defend arbitrary
manual filesystem edits. CONFIG_BUSY is not a commit receipt. Preserve existing
CAS/replay and conservative UNKNOWN reconciliation for opaque/post-commit errors.
No storage schema, dependency, read payload or MCP tool schema changes here.

Candidate 03 wraps this unchanged SDK implementation in an explicit bound MCP
profile; normal Agent calls and structured outputs are documented in
[ENGINEERING-MCP.md](ENGINEERING-MCP.md). The SDK function names below remain SDK
names, not MCP aliases. The prior SDK-only candidate and its evidence are retained.

Continuation 02 (2026-10-20): original ACL/current-revision/selector filtering is
followed by candidate ordering that prefers distinct exact bodies and alternates
explicit information classes before the unchanged 512-body ceiling. Mandatory
bindings remain first. This only schedules candidates: it does not merge records,
skip source/conflict checks or raise an Agent assertion to mandatory. The original
compiler still resolves sources, authority, conflicts and exact duplicates.
Different conditions remain distinct exact bodies. A mid-query transition across
the matching-candidate ceiling is now revalidated alongside the view hash.

When selectors are combined they retain the existing OR semantics. To narrow to
a particular condition using keywords, clear the broader file/module/topic
selectors or use an already-authorized source subset. INCOMPLETE still means
some permitted material was not returned; there is no full semantic guarantee.
The reported source-byte telemetry counts resolver-returned source bodies;
underlying database/index/WAL I/O and hidden Host tokens are not measured by it.

2026-10-20. `xmem-engineering/1`, isolated development candidate. The ordinary
Companion still exposes seven tools with `xmem-companion/2`. The new entry is
`xmem/engineering-memory`; these functions are not MCP tool names or new fields
of `xmem_session_start`. No installation, migration or automatic hook is supplied.

Use this explicit path before changing an associated file/module, or when an
earlier attempt or condition may matter. The host decides whether the material
applies and whether further work is authorized. A reminder never grants a retry.

## Capture, preview, expand

Call `captureEngineeringMemory(projectRoot, input)` with exact keys, including
the required `expected_scope` described above:

```ts
{
  task_ref: 'parser-fix', task_version: 'v21-01',
  memory_key: 'parser-boundary', previous_revision_id: null,
  expected_scope: previouslyVerifiedScope, // the four caller-approved fields above
  roles: ['developer'], // optional subset of existing policy roles
  record: {
    format: 'xmem-engineering/1', information_type: 'FAILURE',
    title: 'Delimiter fix did not resolve the boundary failure',
    associations: {
      files: ['src/parser.ts'], modules: ['parser'], topics: ['input-validation']
    },
    conditions: ['Observed with schema 9 on Windows'],
    constraints: ['Preserve the previous STOP and consumed quota'],
    unknowns: ['Actual root cause remains UNKNOWN'],
    details: 'A bounded synthetic attempt failed at the same boundary.',
    experience: {
      problem: 'Valid input was rejected',
      attempts: [{ action: 'Changed delimiter handling', result: 'FAILED' }],
      analysis: { status: 'UNKNOWN', reason: 'UNKNOWN' },
      avoid_when: ['The old one-shot slot is exhausted'],
      retry_when: ['A new bounded attempt is explicitly authorized'],
      next_steps: ['Inspect the current boundary']
    },
    sources: [{ source_id: 'case-report', locator: 'fixture://case', sha256: 'UNKNOWN' }]
  }
}
```

All record fields above are required. `information_type` also permits
`CONSTRAINT`, `DECISION`, `INTERFACE`, `UNKNOWN`, `NOTE`; for those types
`experience` must be `null`. At least one file/module/topic association is
required. Arrays may explicitly be empty where no condition/constraint/unknown
was recorded; this does not prove completeness. `SUPPORTED_BY_REFERENCES` needs
a concrete reference hash and remains a claim, not fact verification.

Capture uses the established host-source transaction and durable receipt.
All these records are Agent assertions, non-mandatory, with no authenticated
actor or execution proof. `CONSTRAINT` is a selection class, not authority.
Updates keep the same task/key and use the actual previous revision. Exact
replay is idempotent; a lost reply or UNKNOWN requires read-only reconciliation
of the same identity, never a new key. Maximum complete content is 16 KiB.

```ts
import {
  captureEngineeringMemory, queryEngineeringMemory, expandEngineeringMemory
} from 'xmem/engineering-memory';

const preview = queryEngineeringMemory(projectRoot, {
  task_ref: 'parser-fix', task_version: 'v21-01', role: 'developer',
  files: ['src/parser.ts'], payload_budget_bytes: 8000
});
// First check ok. Then status and coverage; EMPTY is a normal result.
// Parse each nonempty payload line as JSON. An available_by_reference line
// contains no preview/body; it offers only an omitted authorized reference.
const rows = preview.ok ? preview.value as { payload: string } : null;
const first = rows?.payload.split('\n').filter(Boolean).map(line => JSON.parse(line))
  .find((row: any) => !row.available_by_reference);
if (first) {
  const expanded = expandEngineeringMemory(projectRoot, {
    reference: first.reference, view: 'current', payload_budget_bytes: 16000
  });
  // Require ok and COMPLETE; verify bytes/hash before adopting the full body.
}
```

Query also accepts `modules`, `topics`, `query`, `allowed_source_ids`,
`mode: 'preview' | 'context'`, and `limit`. The default mode is preview, default
limit 16, maximum 32. Files use exact project-relative associations, normalized
separators and Windows case handling. Explicit modules/topics match exactly;
keywords are literal, case-insensitive AND terms over authorized record content.
Selector groups are OR alternatives. No selector matches optional unassociated
legacy records; those can still match explicit keywords. Mandatory task content
is included independently of selectors. No project-wide/cross-task fallback,
synonym inference or guessed rename is performed. A caller-supplied missing path
is reported as `MISSING_OR_RENAMED`, which does not assert that a rename occurred.

## Conditions, selection and boundaries

Preview is a deterministic projection of the current source revision, not a
generated summary. It carries title, match reasons, conditions, constraints,
unknowns, analysis status, avoid/retry conditions, source references and an exact
expansion reference. Attempts/results/details remain in the full body. Legacy
unstructured matches and mandatory records are shown as complete content so
unstated conditions cannot be lost through a shortened legacy preview.

The selector applies original scope/role/source access, current revision/lifecycle
checks and explicit association/keyword matching before materializing at most
512 permitted matching candidate bodies (8 MiB). Irrelevant/denied rows do not
spend this candidate quota. The connection-local SQL selector parses stored
content without external reads, persistent metadata or executable memory callbacks.
This scan ceiling is independent of the existing Owner node limit. It checks
sources/conflicts and exact-body duplicates through the existing compiler, then
selects mandatory material followed by deterministic round-robin across constraint,
decision, interface/conditions, failure, unknown and note classes. Up to
`min(64, policy.max_nodes, limit)` items are emitted. Same-looking records with
different conditions remain separate. No semantic merge or learned ranking occurs.

Each query has an internal 16 MiB source-read ceiling and 16 MiB temporary
compiler envelope; these are processing bounds, not an increase to the approved
public budget. Source failure or changed source is withheld for verification,
not declared false. `CANDIDATE_SCAN_LIMIT` means some permitted candidates were
not materialized; narrow the explicit file/module/topic/source selectors to
reduce that matching candidate set. Execution still inspects matching-scope
database metadata; this is not a fixed database CPU/time guarantee.
Full graph traversal and persistent derived views are not provided in this slice.

The caller budget only narrows the Owner payload limit. Every emitted JSONL item
and optional omission reference consumes UTF-8 payload bytes, including metadata
and line breaks. The fixed response envelope, coverage reason codes, caller-known
requested paths and telemetry are outside that payload budget; this is not a
total MCP/Host token budget. A complete required item that does not fit yields
`BUDGET_UNSATISFIABLE`. Optional omissions yield `INCOMPLETE`, authorized reasons
and, when space permits, an expansion reference. `coverage` never promises full
semantic coverage. An empty budget never silently grows the configured policy.

## Freshness and authorization

Expansion references bind project/workspace/task/version/role, exact revision,
source hash, original record-content hash, binding hash and policy hash. They are not bearer grants:
every read rechecks the current original ACL, source and policy. A changed preview
returns `PREVIEW_CHANGED` without stitching new content onto an old title or
disclosing a narrower-audience replacement ID. A changed policy requires a fresh
query. Explicit `view: 'historical'` can expand an authorized retained host capture;
it is marked historical/retracted as appropriate. Historical local-file expansion
is not supplied. External reference locators are returned as unverified strings;
they are never automatically opened. No persistent summary or query cache bypasses
revocation; direct source dependencies are revalidated at each operation.

`SAVED`, epistemic state and `NOT_EVALUATED` applicability are separate. Ordinary
role strings are not authenticated identities. An unrelated file edit does not
invalidate all experience. Explicit same-key CAS replacement removes the old
revision from current query/context; history remains readable under its original
access scope. Corrections made as unrelated keys are not guessed to supersede.

Both query and expansion use SQLite read-only connections and create no business
records, bindings, snapshots or manifests. In WAL mode SQLite can create empty
WAL/SHM sidecars; byte immutability of every filesystem entry is not promised.
All validation here uses synthetic stores, never the installed live database.

## Viewing and recovery

Use preview then COMPLETE expansion to inspect body/source/status. Existing
`xmem_session_read` remains the indivisible host-capture readback/reconciliation
surface, with its original budget and error semantics. Treat transport errors,
MCP `isError`, business `ok:false`, normal EMPTY, PREVIEW_CHANGED, verification
required and unknown commit state separately. SDK functions return business
results directly; they do not fabricate a successful MCP transport response.

Reuse the existing storage `exportData`/`importData` and `backup`/`restore` APIs
only in an explicitly selected isolated destination, with matching project
identity, policy/location metadata and schema. Preserve the original backup and
all upgraded history. A binary database alone is not the project's configuration
or arbitrary-version downgrade support. The original SDK increment changed no
schema or dependency lock; this SOURCE02 increment adds direct zod metadata to
the existing locks without upgrading it and performs no live migration. Independent review, actual new
Codex adoption/effect comparison, beta participants and formal acceptance remain
separate pending exits.
# Visible memory coexistence and correction boundary (2026-10-23 candidate)

Native host memory and XMem may coexist. Compare only visible, authorized sources
with their project/task/version, source/hash, observation time and supported scope.
Do not assign mechanical priority to one memory system. Hidden host memory stays
UNKNOWN; no visible conflict does not prove all memories agree. Current Owner
instructions and actual permissions are not replaceable by recalled text.

An explicit user rule needs the approved original statement or actual confirmation.
Ordinary agent inference is not a user rule, authenticated approval or mandatory
authority. Existing structured conditions, sources and unknowns remain intact.
Corrections reuse the same logical memory_key and exact previous_revision_id with
approved public evidence and full readback. Different keys/tasks do not silently
supersede one another. A checkpoint package_id is not a memory revision_id; a new
authorized checkpoint is separate from correction of an individual record.

Related-task recall remains the existing read-only SDK sharing path with exact
source/target task/version, roles, sources, revisions, basis and expiry grants.
Being in the same project grants no automatic cross-task access. Revoking a
sharing grant stops that authorized query; it does not retract a source rule or
erase material already delivered to an unseen running host. Source-rule withdrawal
is not implemented by this slice. Do not describe a NOTE saying “withdrawn” as an
enforced lifecycle transition or full downstream invalidation.

For recovered historical pending, see [restore interpretation](STANDALONE-SEMI-AUTO.md).
Obtaining current facts, choosing applicable items and demonstrating consumer
adoption require the host/XDev paired workflow and separate evidence.


# Engineering query dependency-option rejection boundary (R6 candidate)

After the original schema, environment, requested-path and query-request checks,
engineering query rejects invalid dependency-option shapes and unissued or revoked
handles in memory before opening SQLite. This precheck grants no access and does
not replace any backend context, source, graph, policy, ACL, epoch or final check.
Valid default reads retain their existing live-WAL behavior. Invalid options now
take priority over a simultaneous database error; schema and environment errors
retain their earlier priority. This boundary does not cover expansion or all
dependency-budget validation, and does not promise zero file access for logical reads.
