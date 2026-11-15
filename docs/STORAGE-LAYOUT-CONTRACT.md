# XMem storage layout contract 1 — producer declaration

Scope: this candidate's existing schema9 layout. This document introduces no API,
storage migration, new layout, permission or blanket ignore rule. XDev must implement
and independently qualify its consumer checks before claiming joint compatibility.

Let P be the canonical project root and M the owner-confirmed status.storage_root.
PROJECT_LOCAL requires M=P/.xmem. CUSTOM_LOCAL retains the separately selected
existing local directory and its project identity file. Use project discovery,
readProjectConfig and storage-location/status fields: project_id, configured, mode,
storage_root, default_storage_root, database_path, artifacts_path and location_hash.
Do not interpret an unconfirmed default or an empty database as a confirmed binding.

| Domain | Exact path or structural pattern | Required consumer boundary |
|---|---|---|
| Static project identity | P/.xmem/config.json | Hash full bytes; validate schema/project_id/canonical root |
| Static policies | P/.xmem/standalone-v1.json, storage-location-v1.json; sharing-v1.json if present | Freeze presence/absence and full bytes; verify policy/location hashes before and after operations |
| External identity | M/xmem-storage-identity-v1.json in CUSTOM_LOCAL | Freeze and validate project identity separately from mutable data |
| Database | M/xmem.sqlite | Mutable memory data after exact root/identity/layout validation |
| SQLite sidecars | M/xmem.sqlite-wal, xmem.sqlite-shm, xmem.sqlite-journal | Exact names only; appearance/disappearance may be normal |
| Published artifact | M/artifacts/HH/HASH | HASH is 64 lowercase hex, HH its first two characters; regular non-linked file; XMem verifies bytes when consumed |
| Artifact publication temporary | M/artifacts/HH/.HASH.UUID.tmp | Known producer temporary pattern, not trusted content; reject at a version-freeze boundary until inspected/finished; no cleanup or takeover |
| Configuration lock | Exact policy pathname plus .lock | Configuration may be changing; reject/BUSY, never ignore/delete/take over |
| Configuration temporary | P/.xmem/.BASENAME.UUID.tmp for the exact policy basename | Static configuration write domain; reject at freeze/operation boundary, never hide it as mutable memory |

All paths require canonical containment, local non-linked directories and regular
non-linked leaves, including sidecars and artifact shards. An extra file such as
P/.xmem/evil.ts, an extra policy, noncanonical artifact, wrong project, redirection,
link, changed location or unapproved data root must remain visible and be rejected.
Do not ignore `.xmem/**`, every SQLite file, all hidden files, or arbitrary artifact
descendants. Backups, exports and historical bridge files are not authorized by
this profile. Owner policy changes are explicit new static versions.

A consumer may exclude only the validated mutable data *contents* listed above
from its code version manifest; it must still check boundary membership and unsafe
paths. The temporary/lock entries above describe producer behavior, not paths safe
to ignore. Ordinary capture/read/context must preserve static policy/identity bytes.
No promise is made that status inventories the tree: it supplies roots and identity;
the consumer performs its own bounded path validation. Extra paths are not rejected
merely by reading status. There is no XMem whole-project manifest service here.

Source anchors: src/index.ts (project identity); src/storage-location.ts (mode,
identity and exact database/artifact roots); src/config-write.ts (exclusive lock
and atomic config temporary); src/storage.ts (SQLite sidecar guards, SHA256 shard
and publication temporary). The focused layout tests exercise real producer
capture/read, artifact publication, static hashes and configuration contention.
They do not qualify XDev's future manifest exclusions or all hostile path cases.
