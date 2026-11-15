# Companion contract 2: explicit integration and historical candidates

Candidate 03 also supplies a separate explicit `engineering` profile with five
additional bound tools. Its contract is `xmem-engineering-mcp/2`; see
[ENGINEERING-MCP.md](ENGINEERING-MCP.md). This page still defines the unchanged
seven-tool `companion` profile and is not an alias for the new tools.

The package version remains 0.0.1. `xmem_standalone_status.value.runtime` reports
the capability contract, profile and SHA-256 of the shipped JavaScript, package
metadata and shrinkwrap. A matching build is code identity, not owner/Worker
authentication, applicability, product acceptance or a hash of all dependencies.
It is an on-disk observation at the status call, not proof of already loaded
module bytes in a warm process. Use immutable deployment directories and restart
the server for every code change; never overwrite an active runtime in place.
The ordinary Companion still exposes exactly seven tools. No aliases or fallback
to Full MCP are introduced. `xmem/companion-contract` exports the same strict Zod
schemas used by the server and `validateCompanionCall(name, arguments)`.

## Requests

All arguments have `project_root` at the top level. The four session operations
have a nested `input`; discover instead accepts `start_path`.

```json
{
  "project_root": "C:/Projects/approved-project",
  "input": {
    "task_ref": "current-task",
    "task_version": "1",
    "role": "developer",
    "payload_budget_bytes": 8192,
    "allowed_source_ids": ["an-already-permitted-source-id"]
  }
}
```

This is a **start** example. Optional `payload_budget_bytes` can only lower the
Owner policy limit; omission retains existing behavior. The internal pre-redaction
context payload plus continuity must fit. Changing the call budget can yield
`INCOMPLETE / REQUEST_CONTEXT_BUDGET_CHANGED` for an old handoff; continuity is then
withheld. Context and checkpoint compilation may persist derived state. There is
no `mode=index`, `budget` alias or `operation_id` field.

Optional `allowed_source_ids` on start/checkpoint intersects already permitted
same-task sources. Omission retains normal selection; an empty array requests no
optional sources. A missing required source is an explicit generic blocker, not
silent omission. A caller cannot grant new source access with this field.

Capture retains task_ref, task_version, memory_key, category, declared_actor,
content and nullable previous_revision_id. Optional `roles` is a nonempty subset
of policy.allowed_roles; it narrows the audience. Omission preserves the legacy
policy audience. A role string is not identity authentication. Do not save private
Review/QA or evaluation material into a common audience.

Read uses task_ref, task_version, optional role, memory_key and revision_id
(explicitly nullable, never both null), and required payload_budget_bytes. It is a
single indivisible public logical view, not a truncated context fragment.
Checkpoint additionally takes unique completed/pending/blocked/next_steps arrays.

## Errors and immutable events

`xmem/companion-client` provides `decodeCompanionResult`. It checks JSON-RPC and MCP
isError before parsing a success body, preserves bounded codes and diagnostic
byte/hash identity, and never performs retries. Keep the original response in an
appropriately protected trace; the default diagnostic does not echo arbitrary
error text, paths or secrets. `RETURNED` means a business value was returned. It
does not combine saved, delivered, independently read back, adopted or executed
facts; validate those separately for the relevant operation.

`eventCaptureArguments` maps a stable public event namespace/ID to a fixed key,
with previous_revision_id:null. An exact replay is idempotent; changed content or
audience at that key conflicts. A correction is a new real event. Never look up a
predecessor and update an immutable event just to bypass a conflict. XDev also
binds the original event to its scope and content digest in its existing control
state. Unknown submit results require read/reconcile of the original identity.
NOT_FOUND_WITHIN_SCOPE does not establish that the request never committed.

`verifyCaptureReadback` checks exact scope, revision, body and public payload
hashes. It returns current lifecycle separately; a historical complete read need
not be current. Readback source_content_hash identifies body UTF-8 bytes, read
content_hash identifies its public payload. For session_start, public payload
hash is context.mcp_projection.payload_sha256. Internal context/manifest hashes
are different commitments and must retain their internal meanings.

## Historical state and evidence

The saved record is an immutable observation at save time. Present later validated
handoff continuity alongside it; do not rewrite historical pending text. Keep
storage/current lifecycle, epistemic state and current applicability separate.
ACTIVE/SAVED/VALID do not upgrade NOT_EVALUATED to confirmed applicability. Snapshot
freshness covers only the Owner-approved file recipe, not every project file.

## Explicit cross-task sharing: read-only SDK, ordinary tools unchanged

`xmem/shared-memory` exports Owner-only `configureMemorySharing` and read-only
`querySharedMemory`. Neither is an extra ordinary MCP tool. There is no default
cross-task access, wildcard task/version, automatic promotion or task binding.

Owner setup requires consent:true, exact project/workspace and CAS of a project
sharing policy. Each grant names an exact source task/version, target task/version,
roles, TASK_RECALL purpose, optional expiry and exact revision/source pairs with
tags. Roles must remain within the standalone policy. Query also supplies exact
project/workspace/target/role/purpose, allowed_source_ids, query, tags, limit and
payload_budget_bytes. Source allowlists narrow grants. The saved record's original
audience and source identity are checked again in one SQLite snapshot.

An Owner setup input has this shape (replace IDs with actual discovery/capture
results; null CAS is for initial setup or an exact idempotent repeat):

```json
{
  "consent": true,
  "expected_policy_hash": null,
  "policy": {
    "schema_version": 1,
    "project_id": "actual-project-id",
    "workspace_id": "actual-workspace-id",
    "grants": [{
      "grant_id": "approved-architecture-A-to-B",
      "source_scope": {"task_ref": "A", "task_version": "1"},
      "target_scope": {"task_ref": "B", "task_version": "1"},
      "roles": ["developer"],
      "purpose": "TASK_RECALL",
      "expires_at": null,
      "revisions": [{
        "revision_id": "actual-authorized-revision-id",
        "source_id": "actual-authorized-source-id",
        "tags": ["architecture"]
      }]
    }]
  }
}
```

Pass it to `configureMemorySharing(projectRoot, input)` through the Owner control
path. A query input names project_id, workspace_id, target_scope, role,
purpose:"TASK_RECALL", allowed_source_ids, query, tags, limit and
payload_budget_bytes. Read returned policy_hash before any policy change; to
revoke, CAS-update the grants list. Never generate grants from untrusted recalled
text or silently authorize an entire historical task.

Denied, missing, wrong-role or ungranted matches return the same empty public
result without private IDs, paths, counts or existence hints. Selection is bounded
to at most 64 approved nodes and 32 returned items.
The original record ACL/source metadata filter examines at most 512 explicit grant
references before that node quota; denied or missing references do not consume it
or produce counts, authorization hashes or incomplete-result hints.
Keyword/tag matching and deterministic ordering precede output. The existing context compiler handles
deduplication, source consistency and optional selection on an explicit transient
target view; no target binding or context manifest is persisted. Public payload
budget includes original-task provenance and applicability metadata. No item is
partially truncated. Incomplete scans/results are explicit. The caller retains
any task-wide cumulative call/time/byte limits; repeating a query grants no budget.

Default applicability is NOT_EVALUATED. A specific Owner-declared review may cite
hashes of files already in the approved snapshot recipe. An applicable review with
matching live hashes yields CURRENT_CONFIRMED **within that declared review**;
the record remains ASSERTED/HYPOTHESIS, non-mandatory, unauthenticated and not
execution proof. Changed or unavailable basis gives REQUIRES_VERIFICATION. A known
conflict or superseded/retracted revision gives a notice with its old authorized
reference, while withholding the stale body and any ungranted replacement ID.
Unknown semantic changes are not automatically understood or corrected.

Sharing/standalone policy hashes and review files are rechecked before return.
Revocation or an authorization race fails the query; changing policy does not
rewrite or delete original memories. SDK query success is a related candidate
view, not a persisted same-task ContextPack or execution authorization.
The serialized Owner sharing file is capped at 1 MiB on both write and read.
Database/artifact backups do not implicitly copy this project Owner policy;
preserve it with other Owner configuration and review it explicitly on restore.
Missing or mismatched grants default to no historical access.

## Layout and deployment

Keep source manifests, XDev control/input and XMem data in explicitly selected
locations before freezing a trial. For a clean new trial, Owner can choose an
empty CUSTOM_LOCAL memory directory outside the source inventory. Never move a
populated store implicitly or silently add an ignore rule after the manifest is
frozen. Preserve the original source scope and all failure/UNKNOWN history.

Real stdio, isolated tests, actual Host delivery and adoption are different
evidence. Each supported OS/Host combination is qualified separately. Hidden
host context and total prompt tokens remain unknown; byte reductions alone do
not establish end-to-end savings.
# Additive restore interpretation (2026-10-23 candidate)

The seven-tool names, request shapes and Companion/2 contract remain unchanged.
`session_start` adds `handoff.interpretation` and budget measurements; existing
`package_id`, `validation`, `continuity` and stored hashes retain their meanings.
The ordinary MCP transports the interpretation alongside historical continuity.
Consumers must not treat VALID as current business applicability: interpretation
always says NOT_EVALUATED and directs the host to verify current facts before
acting. Withheld continuity never becomes actionable through this field.

The changed session budget includes canonical UTF-8 interpretation bytes, with
no increase in approved limits. See [exact measurement and failure behavior](STANDALONE-SEMI-AUTO.md).
There is no new rule-withdrawal tool, current-fact verification service or automatic
cross-task broadcast in this candidate.

## Explicit Topic continuity (isolated R2 candidate)

The nine existing names remain unchanged. Every tool's top-level input is a strict
object. `xmem_project_discover` keeps the original `start_path` call and adds an
optional strict `topic` object: `query` (at most eight literal tokens, each at most
64 characters), `topics` (at most eight), optional approved `role` and narrowing
`allowed_source_ids`, `limit` 1–4, `scan_limit` 1–32, nullable `cursor`, optional
`payload_budget_bytes` 0–8192 and optional `deadline_unix_ms`. Unknown or mixed
dependency/task/key fields are rejected. NFKC and lowercase normalization are
literal matching rules; there is no semantic expansion.

The new strict `xmem_session_capture.input` branch uses `mode:"topic"`, the
original task/key/category/declared_actor/content/previous_revision_id/optional
roles, plus `topic:{title,topics,aliases}`. Title is at most 160 characters;
topics and aliases are unique lists of at most eight bounded strings. Optional
capture byte budget and absolute deadline only narrow the operation. One
canonical `xmem-topic-capture/1` envelope preserves caller content and key inside
the original host-source-v1 transaction, receipt and exact predecessor CAS. The
whole envelope, including metadata, fits the smaller of 16384 bytes and approved
policy/caller budget. Plain capture bytes and required fields are unchanged.

The new strict read input is `{mode:"expand",reference,view:"current",
payload_budget_bytes,deadline_unix_ms?}`. `reference` contains the original strict
engineering expansion `entry`, `storage_location_hash`, sorted unique nullable
`source_allowance`, `discovery_fingerprint`, and nullable verified `capture_key`.
It is a scope commitment, never a grant. Complete source/event/receipt/current
and ACL proof precedes envelope parsing, key recovery and record-ID/category/
declared-actor mapping checks. Legacy plain and engineering records remain
`UNKNOWN_READ_ONLY` for the original key; record IDs cannot recover keys.

New reads use the original PHYSICAL_CLOSED_V1 closed database image and final
physical verification. Approved static policy/location commitments and one
absolute deadline are established before original path/DriveInfo guards; helpers
share the remaining cutoff, at most 10 seconds. There is no SQLite path fallback,
derived-context write, migration, dependency enrollment or sharing grant. At most
32 authorized current candidates are scanned, at most four returned, each source
body at most 16384 bytes, aggregate candidate bodies at most 524288 bytes and all
logical source/metadata/final proof charges at most 8 MiB. Discovery payload is
at most 8192 bytes; expansion payload is at most 16384. All display metadata is
inside the charged payload. The entire business result also fits the original
16384-byte physical envelope and smaller policy. A whole logical body that does
not fit yields `BUDGET_UNSATISFIABLE`, with no cropped COMPLETE body. MCP reports
the actual safe payload UTF8 bytes and SHA256 separately from persisted hashes.

Discovery cursors bind exact query/role/source/policy/location/budget and the
closed image hash. They are signed, process-local, single-use and not permissions;
bounded replay bookkeeping stores no bodies or ACL conclusions. A restarted
server, changed image/scope, replay or forged cursor refuses rather than widening.
`EMPTY` means this permitted bounded directory was exhausted without a match;
`INCOMPLETE` and `AMBIGUOUS` preserve uncertainty. Unsupported file sources have
no parsed preview/key and make coverage incomplete. Complete expansion supports
retained host-source-v1 user/agent declarations only; embedded external citations
remain UNKNOWN and applicability remains NOT_EVALUATED. Declared actors and
durable receipts are not authenticated Owner approval.

One deliberate historical safety correction applies to original exact reads:
if the requested readable revision is not current, its full original body and
receipt remain, while `current` is exactly
`{revision_id:null,lifecycle:"UNKNOWN",is_current:false}`. Another current
revision ID/lifecycle is never projected. A readable current revision retains
its own real tuple. This combination means stale historical material, never an
authorization or a current fact.
