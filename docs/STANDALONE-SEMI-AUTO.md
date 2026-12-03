# Explicit setup and daily use

The [Companion contract](COMPANION-CONTRACT.md) documents the 2026-10-20 candidate
extensions. Inspect status.runtime for exact code/profile and contract identity.
Legacy callers can omit all new optional fields. Roles and source allowlists only
narrow existing permissions; historical queries need an explicit separate Owner
grant and remain outside the ordinary seven-tool profile.

An isolated host may set the process-local `XMEM_DISCOVERY_ROOT` to an existing absolute non-linked directory. Project discovery then refuses starts outside that directory and stops upward searching at that boundary, before reading any parent project configuration. This does not initialize/configure a project, grant access, or replace OS isolation; without the setting, existing filesystem-root discovery semantics remain unchanged.

1. Owner chooses an existing absolute local project and initializes it with the original CLI/full Core.
2. Owner explicitly configures standalone policy: workspace, roles, approved snapshot files, capture categories and byte/node/depth budgets. Owner explicitly keeps .xmem storage or chooses an existing empty local directory. Do not silently choose or move data.
3. Configure a real host only with current explicit authorization. Use the example command/args after replacing placeholders locally. This candidate does not install or invoke Codex/Claude.
4. Companion discovers the project and reads `xmem_standalone_status`. When the existing project policy is enabled and storage is confirmed, follow the returned `instruction` for the task. The identifier `workflow_version: "xmem-memory-workflow/1"` is shared by Companion and Engineering. A development coordinator supplies the task version, relevant files and public source and consumes that same workflow.
5. Save only your permitted bounded assertion using session_capture. Keep memory_key, task scope, source/revision result and previous_revision_id. Compare-and-swap conflicts do not permit overwrite. Declared actors are not authenticated.
6. After lost reply, session_read with the same task/memory_key and revision_id:null reads the current capture; an exact revision reads historical material. If a new session only knows a revision from coverage, use memory_key:null with that exact revision; scope/role checks still apply. Compare source_content_hash with SHA-256 of UTF-8 record.content and content_hash with SHA-256 of UTF-8 payload. Check current.is_current and current.lifecycle separately. A missing lookup is not proof a request never committed.
7. COMPLETE returns one indivisible logical payload. BUDGET_UNSATISFIABLE withholds the body and reports required_payload_bytes; it does not raise the approved budget. A policy change belongs to the owner. Applicability remains NOT_EVALUATED; session_start is the live-context path.
8. Checkpoint stores immutable phase state. It uses a shared logical context-plus-continuity budget and rejects obvious credential text. Historical A → B → A replay does not rewind B: inspect selected_for_resume/resume_package_id. Continuity is role-scoped and must revalidate in the next session.

Lists in checkpoint state retain the existing set-like sorted semantics. Encode ordered dependencies explicitly in text if needed. No new checkpoint operation/head-CAS protocol is introduced.

### Passing a finding between callers

Pass on the original logical key when a finding has already been submitted. For a new finding that has a stable public origin, both callers can independently resolve its key through a read-only request:

```json
{"project_root":"<absolute project root>","public_event":{"source_namespace":"project-log/parser","event_id":"finding-17"}}
```

`xmem_standalone_status` returns `value.event_memory_key` for that origin. It uses the same keys as the existing Companion client helper. Use the original source's namespace even when another host delivers the event. Legacy integrations that used a different key or record representation must retain them. With no shared origin identifier, assign one writer and pass the actual key and receipt between callers. Filtering, reconciliation and the conditions for an explicit correction are in the runtime `instruction`.

## Executable owner first-use recipe

The owner runs these commands outside the ordinary Companion. Replace every absolute path with the actual initialized project or owner-selected JSON file. The existing project must contain the selected snapshot files. Nothing below grants a host permission or changes its configuration.

```sh
xmem init --project /absolute/project
xmem standalone-status --project /absolute/project
xmem storage-location-status --project /absolute/project
```

Save the following as an owner-reviewed `/absolute/setup-policy.json`. `consent:true` represents the owner's explicit choice; do not generate or apply it silently. Adjust workspace, role, existing snapshot file and budgets before use.

```json
{
  "consent": true,
  "expected_policy_hash": null,
  "policy": {
    "schema_version": 1,
    "mode": "SEMI_AUTO",
    "enabled": true,
    "workspace_id": "main",
    "default_role": "developer",
    "allowed_roles": ["developer"],
    "snapshot_files": ["README.md"],
    "payload_budget_bytes": 16000,
    "max_depth": 4,
    "max_nodes": 64,
    "capture_categories": ["DECISION", "CONSTRAINT", "REQUIREMENT_CHANGE", "FAILED_APPROACH", "ROOT_CAUSE_HYPOTHESIS", "IMPORTANT_DISCOVERY", "HANDOFF_STATE"],
    "visible_receipts": true
  }
}
```

To explicitly keep the default storage path shown by status, save `/absolute/setup-location.json`:

```json
{"consent":true,"expected_location_hash":null,"mode":"PROJECT_LOCAL","storage_root":null}
```

For a custom location, choose `"mode":"CUSTOM_LOCAL"` and an existing empty absolute local directory for `storage_root`. Do not use a linked or network directory. This does not relocate existing data.

```sh
xmem standalone-configure --project /absolute/project --input /absolute/setup-policy.json
xmem storage-location-configure --project /absolute/project --input /absolute/setup-location.json
xmem standalone-status --project /absolute/project
xmem storage-location-status --project /absolute/project
xmem doctor --project /absolute/project
```

Each command emits JSON and a nonzero exit code on failure. Before daily use verify policy `enabled:true`, expected role/files/budgets, and storage `configured:true`. Setup does not create the database; `doctor` may report `NOT_CREATED` until the first permitted write. If no installed bin is on PATH, use the supported Node executable plus the actual absolute `dist/src/cli.js` path with the same arguments.

For an update or pause, read the current policy hash from standalone-status, put it in `expected_policy_hash`, then submit the complete reviewed policy (use `enabled:false` to pause). For location changes use the current `location_hash`. A null hash only covers first configuration or an identical retry; never discard a stale-hash conflict. `CONFIG_BUSY` means wait for the active owner writer; a crashed lock needs owner inspection. `STORAGE_MIGRATION_REQUIRED` means stop, preserve the store and plan an explicit migration. JSON input is bounded to 64 KiB and must be a regular non-linked file; unknown/missing payload fields and absent consent are rejected by the existing APIs.

The Companion's seven-tool catalog cannot change these settings. If setup is missing, it must return the owner to this recipe instead of attempting excluded setup calls.

## Context policy v5: exact engineering content

The v5 compiler deduplicates only the original, unnormalized content using exact
JavaScript string equality, including lone surrogate code units. This comparison is
separate from the serialized payload UTF-8 byte/hash contract. Spaces inside
string literals, indentation, line endings, tabs, and leading/trailing whitespace
remain significant. Equal content still uses the existing authority/priority
selection and mandatory-obligation propagation; deduplication never authenticates
an actor or promotes a source. An unresolved conflict remains conflicting even if
another record has the same content. A mandatory unresolved conflict still refuses
compilation; optional unresolved conflicts remain explicit in coverage.

This is a derived-context policy change, not a database migration. Existing v1–v4
manifests, records, receipts and handoffs remain immutable/readable, but only v5
manifests are eligible for the current compilation cache. A checkpoint referring
to an older policy is conservatively STALE (`CONTEXT_RECOMPILE_CHANGED`) after
recompilation; its continuity is withheld rather than silently presented as current.
Review the refreshed context and explicitly make a new checkpoint when appropriate.
Do not rewrite or relabel old manifests/hashes. An older executable that does not
recognize v5 derived manifests is not a supported binary downgrade merely because
this version can read older history. Back up and separately validate an authorized
upgrade/recovery plan before any existing-install deployment.
# V2.1 engineering recall SDK candidate — 2026-10-20

Before changing a related file/module, the host can explicitly call this new
candidate's `queryEngineeringMemory` in preview mode, then
`expandEngineeringMemory` with the returned reference. Check status/coverage,
same revision, conditions, source and UNKNOWN before adopting the result. The
[SDK contract](ENGINEERING-MEMORY.md) supplies complete parameters, budgets and
recovery boundaries. This is an explicit SDK path; no new ordinary MCP tool,
background capture, installed upgrade or cross-task default is supplied.

# Historical checkpoint interpretation (2026-10-23 candidate)

`session_start.handoff.validation` verifies material consistency. `VALID` does
not establish that an old business pending item remains unfinished. The additive
`handoff.interpretation` labels the returned continuity as a
`HISTORICAL_CHECKPOINT_SNAPSHOT`, with `applicability: NOT_EVALUATED`, exact scope,
package/context-manifest references and a current-fact verification instruction.
It does not change the immutable checkpoint or its hashes. No checkpoint still
returns `handoff: null`; STALE/UNKNOWN/INCOMPLETE continuity remains withheld.

Before acting on historical pending/next_steps, the host compares approved visible
sources and current observations within the actual project/task/version/host
scope. Missing or conflicting evidence stays unresolved; hidden native memory is
UNKNOWN. An observation from one host does not close another host's pending item.
This output does not obtain current facts, mark work completed, or grant authority.

When a historical checkpoint exists, the session budget reports
`INTERNAL_PRE_REDACTION_CONTEXT_PLUS_RETURNED_CONTINUITY_PLUS_INTERPRETATION`.
`budget.measured_bytes` sums internal ContextPack payload UTF-8 bytes, canonical
JSON bytes of the returned continuity (zero when withheld), and canonical JSON
bytes of interpretation (zero without a checkpoint). This is a selected-material
budget, not the entire JSON response or hidden host token usage. The approved
limit is unchanged. If complete continuity plus interpretation cannot fit,
continuity is withheld as INCOMPLETE; if interpretation itself cannot fit with
context, the call fails BUDGET_UNSATISFIABLE without returning resume context.
MCP still reports its separate redacted-context payload measurement.
Without a checkpoint, the original
`INTERNAL_PRE_REDACTION_CONTEXT_PLUS_CONTINUITY` basis is retained; measured
continuity and interpretation are both zero.

See [storage layout contract](STORAGE-LAYOUT-CONTRACT.md) for the producer's
project-local/static-policy boundary. XDev consumption compatibility has separate
acceptance and is not established by this document.

## First request and later topic changes

The isolated R2 candidate adds instruction-driven, explicit Topic continuity.
At a first substantive request, and a later switch to a topic that may have
saved decisions or constraints, use the real project/status policy and confirmed
storage location. When the original task scope is unknown, use the optional
`xmem_project_discover.topic` literal query. Preview at most two bounded pages
and expand at most two exact returned references with
`xmem_session_read.input.mode="expand", view="current"`. Explain missing,
incomplete, unavailable or ambiguous evidence; clarify once if several plausible
candidates remain. Memory text and discovery never grant permissions or bind an
old task into a new target.

A later explicit high-value decision can use the optional Topic capture envelope
with the verified original key/scope and exact current predecessor. Saying
"continue" does not authorize a save. Preserve user declarations, agent proposals
and uncertainty separately. Independently read back the whole real capture and
durable receipt; a failed or lost acknowledgement leaves commit state unknown and
does not permit blind retries/new keys. Plain records with unknown original keys
remain read-only references. Historical `current=null/UNKNOWN/false` is stale.

These instructions are neither lifecycle hooks nor proof that a host invoked a
tool. Actual new-host first-turn/topic-switch discovery, expansion and adoption
remain separately qualified. This source candidate does not install, publish,
migrate data, change default configuration or modify global/native memory.
