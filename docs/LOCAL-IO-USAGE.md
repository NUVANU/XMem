# Local I/O contract

The initialized project identity is path-bound. Do not move a project by copying its config. Existing path, local-drive, symlink, source freshness and storage-consent checks remain required. On non-Windows systems local filesystem locality is not independently certified.

session_start snapshots only approved files and emits context according to policy. A payload may omit captures because of byte or traversal limits; inspect coverage. Stored assertions are not trusted executions. session_read explicitly reads one permitted capture by task/memory key and optional historical revision, under the policy's allowed role and byte ceiling. It does not create/migrate a DB or write snapshots/context. SQLite may maintain read coordination sidecars; read-only here means no database/schema/record mutation.

context.payload plus checkpoint continuity share the policy byte limit. Other metadata and JSON framing are not total-response/token bounded. An oversized indivisible session_read payload is withheld entirely. Files, snapshots, receipts, source hashes and current lifecycle serve different purposes; never treat one as replacing the others.
