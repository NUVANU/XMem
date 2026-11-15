# Failure and repair boundaries

- Missing database: readback refuses initialization. Owner setup is separate; no saved-state claim is made
- Corrupt event, receipt, binding or source: fail closed. Never repair by inventing a receipt or deleting evidence
- Old schema: readback refuses migration. Use an explicit isolated, backed-up owner migration workflow
- CONFIG_BUSY: a cooperating configuration writer holds an exclusive lock. Retry after it finishes. A crashed writer may leave a lock; only the owner should inspect the stopped process and remove the stale lock. There is no automatic takeover
- Stale non-null policy/location hash: re-read and decide deliberately; strict CAS remains in force. Initial identical setup retries and current-hash identical updates are no-ops
- Configuration files use same-directory temporary writes, fsync and atomic replacement. Windows replacement behavior remains a separate validation item
- Existing memory prevents switching storage location without a migration workflow. Writer DB opening shares the location lock, preventing a cooperating setup race
- Backup/restore is an existing storage API. Test on isolated stores, preserve all later records, and treat conflicting restore as a refusal rather than permission to overwrite

The conservative secret guard is not complete DLP. Users remain responsible for selecting appropriate non-secret engineering observations.

## Explicit isolated backup and recovery rehearsal

Maintenance remains an owner/operator workflow using the existing storage API. It is not a Companion tool. Run only against a disposable isolated copy with known project identity until its environment and permissions are accepted; these examples are not authorization to touch a production store. Keep the corresponding old and new binaries/source locks and all backup artifacts.

1. Stop all host/CLI writers and close every SQLite connection. Read `xmem storage-location-status --project /absolute/project` and record the exact configured storage root. For PROJECT_LOCAL it is the project's `.xmem`; CUSTOM_LOCAL requires preserving both the project configuration and its separately configured storage root and identity marker. The numbered recipe below first describes PROJECT_LOCAL; the same-path CUSTOM_LOCAL variant is specified after it.
2. Before upgrading, make an existing empty non-linked backup directory. From the actual selected Core installation directory, run the existing API with reviewed absolute paths:

```js
import { SqliteMemoryStorage } from './dist/src/storage.js';
const store = new SqliteMemoryStorage({root:'/absolute/project/.xmem',readOnly:true});
try { await store.backup('/absolute/pre-upgrade-backup'); }
finally { store.close(); }
```

Save this as an `.mjs` file at that installation root and execute with the selected Node binary. Do not send secrets or records to another service. Keep the database, backup-manifest.json and every declared artifact together. This current-schema backup call refuses old schemas rather than silently migrating them. Older historical backups must be handled in an isolated version-specific migration rehearsal.

3. Verify the backup using a separate empty isolated store with the existing `restore` API and independent logical readback. Restore is a validated merge, not a destructive rewind. A conflicting import must stop; do not erase a conflict to make it pass. Do not install a copied path-bound project config in a different project root.
4. Upgrade only after a successful rehearsal and owner authorization. Current v3 can read historical v1/v2 manifests, but an older v2 executable rejects a store containing v3 manifests (`INVALID_INPUT: Invalid context manifest` in the synthetic drill). Never present an in-place executable downgrade as compatible.
5. If a rollback rehearsal is needed, stop/close all writers again. Preserve the *entire* post-upgrade `.xmem` directory under a separate retained name; do not delete it. Recreate an empty `.xmem` at the original project path and copy back only the unchanged `config.json`, `standalone-v1.json` and `storage-location-v1.json` from the retained directory. Do not copy its new database into the rollback view. Restore the pre-upgrade backup with the existing current API:

```js
import { SqliteMemoryStorage } from './dist/src/storage.js';
const store = new SqliteMemoryStorage({root:'/absolute/project/.xmem'});
try { store.restore('/absolute/pre-upgrade-backup'); }
finally { store.close(); }
```

6. Open that pre-upgrade view with the matched old executable only for recovery/read verification. This is a temporary historical view: newer records remain in the separately retained new-version store. Freeze new captures, checkpoints and engineering work while rolled back. A session read/start can perform snapshot/context bookkeeping, so retain this rollback branch too.
7. To roll forward, close all connections; retain the entire rollback branch under another distinct name; put the unchanged full post-upgrade store back at its original configured path. Use its matching new executable and independently read both current and historical captures, hashes and receipts. Never merge the two branches automatically. If anyone wrote new user records on the rollback branch, stop and request a separate reconciliation decision.

Evidence shipped with the private source bundle demonstrates this PROJECT_LOCAL procedure on synthetic data: v2 history → v3 new revision → old-executable rejection without revision/receipt loss → retained-state rollback view → roll-forward with both revisions. It is Node24.19/Linux API evidence, not Node24.20, Windows filesystem behavior, production migration, storage relocation, real-host acceptance or a general downgrade guarantee.

### CUSTOM_LOCAL same-path variant

The independent Linux synthetic drill also covers CUSTOM_LOCAL without relocating identity. Leave the project's `.xmem/config.json`, standalone policy and storage-location policy at their original project path throughout. Use the exact custom `storage_root` from location-status for the API `root` in both snippets. Back up this store, stop/close all writers, then retain its entire directory under a separate distinct name. Recreate an empty directory at the *same original custom storage path* and copy only `xmem-storage-identity-v1.json` back from the retained store before restoring the pre-upgrade backup. Do not regenerate the identity marker, choose a new storage path or call storage-location-configure.

Verify the temporary old-version view through the original project root. Preserve that entire custom rollback directory separately before putting the unchanged post-upgrade custom store back at its original configured path. Verify both revisions with the new executable and recheck storage-location-status identity. The same freeze on captures/checkpoints/engineering work and no-branch-merge rule applies. This is same-path synthetic recovery on Linux; it does not certify Windows drive/ACL/junction behavior, moving a custom store or production safety.
