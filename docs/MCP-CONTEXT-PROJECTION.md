# MCP ContextPack public projection (private candidate contract)

## Historical patch scope and current combination

The original projection patch was confined to the MCP response representation. At
that time Core context-policy-v4, SQLite schema, source/role checks, strict
pre-redaction budget and stored hashes were unchanged. It did not update the then
active Windows runtime or docs-only engineering candidate.

The current combined code candidate separately uses context-policy-v5 for exact
JavaScript-string deduplication and unresolved-conflict preservation. The projection
implementation and fields below are unchanged. See [RELEASE-SUPPORT.md](RELEASE-SUPPORT.md)
and [STANDALONE-SEMI-AUTO.md](STANDALONE-SEMI-AUTO.md) for current policy, cache and
checkpoint compatibility boundaries. These document edits do not deploy a runtime.

## Exact scope

Projection is selected only at these existing tool return slots:

- `xmem_context_compile`, `xmem_context_read_manifest`, `xmem_context_compile_local`:
  successful `value`, when non-null
- `xmem_handoff_recover_local`, `xmem_session_start`: successful `value.context`,
  when non-null

The general redactor is unchanged. It never recursively interprets a `ContextPack`
kind inside user text as a trusted context. Ordinary errors/null returns, capture,
checkpoint package hashes, ordinary handoff validation and `xmem_session_read` do
not become ContextPack projections. The private projector rejects an internal
slot already carrying `mcp_projection`; it does not reinterpret public bytes as
an original internal budget amount.

## Public fields

- `payload`: existing redacted newline-delimited JSON text. Source locators,
  versions and original SourceRef content hashes remain hidden
- `payload_bytes`: exact UTF-8 byte length of that final public string. Do not count
  the JSON-string escape wrapper or the whole RPC response
- `content_hash`: unchanged internal ContextPack identity. Its original hash covers
  the internal pack body, not only payload; it is not a hash of public payload.
  Runtime diagnostics are not part of the original committed body
- `manifest_hash`, when present: unchanged internal persisted-manifest commitment,
  not a hash reconstructible from this redacted public object
- `request_hash`, `binding_hash`, `source_snapshot_hash`, `view_snapshot_hash`,
  `request`, `revisions` and `coverage`: retain their original internal meanings

The added `mcp_projection` object contains:

- `schema_version: 1`
- `representation: MCP_REDACTED_CONTEXT_PAYLOAD`
- `internal_payload_bytes`: original pre-redaction payload byte count
- `payload_sha256`: SHA-256 of final public payload UTF-8 bytes only
- `content_hash_scope: INTERNAL_CONTEXT_PACK_BODY`
- `manifest_hash_scope: INTERNAL_CONTEXT_MANIFEST`, only when the original
  manifest hash exists
- `budget_basis: INTERNAL_PRE_REDACTION_PAYLOAD_UTF8`

The independent public payload hash excludes this metadata and therefore excludes
itself. It is a representation checksum, not source authentication, execution
verification or proof of complete transport/history. The public projection cannot
be imported as an original persisted ContextManifest.

## Strict budgets and telemetry

Budget decisions are made before this projection, using the full internal payload.
A candidate omitted or rejected there remains omitted or rejected even if its
redacted text would fit. No extra records are selected and no budgets are raised.

Session start/checkpoint telemetry preserves its existing numeric values and adds
`context_payload_measurement: INTERNAL_PRE_MCP_REDACTION_UTF8`. Thus
`context_bytes_emitted` and its `estimated_context_tokens` estimate remain internal
compiler-payload measurements, not total wire bytes or hidden Host token usage.
Checkpoint does not return a public context payload, so no public payload hash or
length is invented for it.

## Compatibility and version binding

The existing `content_hash` still works as the argument to `xmem_context_read_manifest`
and as the `context_manifest_hash` used in handoff/recovery. Stored historical
commitments are not rewritten. The exact readback tool keeps its existing
public-payload hash and separate `source_content_hash` unchanged.

`payload_bytes` has a corrected public meaning. Consumers that previously used its
pre-redaction value must use `mcp_projection.internal_payload_bytes`. Additional
fields do not guarantee compatibility with strict external response schemas;
consumers must explicitly accept this candidate contract. The original projection
patch changed no storage or context policy version; the separate v5 compiler change
is identified above and is not attributed to that historical projection patch.

The original projection patch changed the built `mcp.js` hash. The current two-document
combination does not change runtime hashes. Deploying a runtime requires a separately
authorized version/configuration binding; do not replace the active runtime or
change the recorder's frozen hash allowlist implicitly. This is not the approved
single-document `docs/RELEASE-SUPPORT.md` engineering change.
