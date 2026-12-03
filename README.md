# XMem

**Carry the project forward, not just the conversation.**

Local engineering memory with explicit project identity, versioned records, source references, and bounded retrieval.

**English** · [简体中文](README.zh-CN.md)

[Get started](https://github.com/NUVANU/X-Suite/blob/main/INSTALL.md) · [Engineering MCP](docs/ENGINEERING-MCP.md) · [Setup and daily use](docs/STANDALONE-SEMI-AUTO.md) · [X Suite](https://github.com/NUVANU/X-Suite)

Long development work rarely fits into one chat. A new session needs more than a summary: which rule is current, why an interface changed, what already failed, and which conclusions remain uncertain.

**XMem stores that context as inspectable engineering records.** Find relevant history, expand the records you plan to use, and inspect their sources, revision, and applicability before applying them to the current task.

## What should the next session remember?

| Knowledge | Why preserve it? |
| --- | --- |
| Constraints and product decisions | Recover both the rule and its reason |
| Interfaces and module conventions | Keep later changes consistent with the project |
| Failed approaches and investigations | Avoid repeating work while distinguishing observation from hypothesis |
| Open questions and unknown outcomes | Preserve uncertainty instead of inventing closure |
| Checkpoints and handoff state | Give the next session a concrete place to inspect and resume |

For example, “borrowers can cancel their own booking before it starts” should be recoverable with its task/version and source. If the policy changes, the old record should remain inspectable without silently becoming the current rule.

## What's new in 0.1.3

**One memory workflow, whether you use XMem alone or with XDev.** The host reads the versioned `xmem-memory-workflow/1` instructions returned by `xmem_standalone_status` and uses the actual project, task, role and module to select relevant engineering knowledge.

- **Keep useful findings.** The instructions distinguish reusable decisions, constraints and failures from routine progress, repetition and private review material. The host/model makes the selection; this is not an autonomous database classifier.
- **Reuse an event's identity across callers.** A stable public event can resolve the existing memory key. Caller changes and replays keep that key and original receipt. Equal text from a different event remains distinct; corrections use the actual predecessor revision.
- **Check continuity.** Save, fully read back, and checkpoint. A later session rechecks scope and material identity before adopting the history.

See [workflow, compatibility and validation](docs/PUBLIC-UPDATE-20261203.md). Existing budget and permission boundaries remain; this update does not add background hooks.

## What's new in 0.1.2

This source update includes the locally validated **R6 RestoreBudget** fix:

- Reserve the exact worst-case UTF-8 space for recovery interpretation **before** compiling the context body.
- Keep the existing **16 KiB ceiling** and any narrower project/request policy; do not raise a limit to make restoration pass.
- Preserve mandatory constraints under the existing rules. If they cannot fit, return an explicit failure. Optional records can remain complete references instead of having their bodies truncated.
- Revalidate the combined context, continuity, and interpretation size. A reserved-space compilation hash difference is accepted only when the actual submitted content remains equivalent; real source, role, revision, snapshot, or budget changes still invalidate it.
- Keep historical applicability as **NOT_EVALUATED** until assessed for the present task.

See the [update and evidence note](docs/PUBLIC-UPDATE-20261115.md). This fixes a bounded restoration failure; it is not a measured recall-accuracy or token-saving result.

## Core capabilities

### Retrieve relevant evidence

Bind project/workspace identity, task reference, task version, and role. Select engineering memory by files, modules, topics, or keywords. Preview references, then expand the evidence bodies you actually plan to adopt.

References carry revision and content/source/binding hashes. Incomplete coverage, missing sources, stale references, and unknown outcomes remain visible.

### Keep history traceable

Capture uses an explicit memory key and expected previous revision. Compare-and-swap checks reject conflicting updates. Preserve observations, hypotheses, supporting references, and applicability; inspect retracted or superseded knowledge rather than silently overwriting it.

### Resume with explicit checkpoints

Save permitted public findings, read them back, and create a checkpoint. A later session rechecks project, policy, storage, task, and material identity. Installation, binding, successful capture, checkpointing, and later adoption are distinct events.

## Quick start

**Public source: 0.1.3 · MPL-2.0.** The documented local path uses Windows x64, Node.js **24.20.0**, and npm **11.19.0**.

```powershell
# In a clean XMem checkout
npm.cmd ci --ignore-scripts
npm.cmd run check
npm.cmd run build

# Use a new absolute runtime directory
node tools/stage-runtime.mjs C:\XSuite\xmem-runtime-0.1.3
Set-Location C:\XSuite\xmem-runtime-0.1.3
npm.cmd ci --omit=dev --ignore-scripts
```

The frozen dependency tree includes a Windows x64 SQLite native package. Other platforms require separate native dependency and runtime validation. Do not replace the locked packages simply to silence an installation error.

The engineering MCP process entry is:

```text
node <absolute-runtime-path>/dist/src/engineering-companion.js
```

Register it in the host through supported MCP settings. This starts the service; it does not initialize a project or enable capture. Follow the [setup recipe](docs/STANDALONE-SEMI-AUTO.md#executable-owner-first-use-recipe) for explicit policy, role, snapshot files, budgets, and storage consent. The [suite guide](https://github.com/NUVANU/X-Suite/blob/main/INSTALL.md) explains the combined path.

After setup, ask your agent:

```text
Discover and verify this project's XMem configuration.
Bind the actual task/version and retrieve applicable engineering history.
Expand the records you adopt; check their sources and current applicability.
Preserve failures and unknowns. Save approved findings, read them back,
and checkpoint the handoff.
```

## Technical design

| Mechanism | Purpose |
| --- | --- |
| SQLite-backed local storage | Durable records, revisions, and transactions |
| Structured engineering records | Constraints, decisions, interfaces, failures, unknowns, and notes |
| Explicit project/task/role bindings | Scope retrieval and capture to the actual context |
| Preview → expand | Retrieve selected evidence bodies rather than all history |
| Revision, source, and content hashes | Detect drift and stale references |
| Expected previous revision | Prevent silent conflicting updates |
| Typed SDK and structured MCP adapter | Reuse the same core memory implementation |
| Shared restoration budget | Account for context, continuity, and interpretation together |

Start with [engineering memory](src/engineering-memory.ts), [MCP schemas](src/engineering-mcp-contract.ts), [standalone lifecycle](src/standalone.ts), and [storage policy](src/storage-location.ts).

Program-build fingerprints and memory-record revision hashes serve different purposes. Neither a version number nor a hash proves a conclusion is true. Public packaging changes the program fingerprint; the local upstream build ID must not be reused as proof of identical public bytes.

## XMem, the host, and XDev

XMem persists and retrieves evidence. The host decides when to call it, what to pass to the model, and how to execute work. XDev can check the resulting workflow and delivery evidence.

This is separate from Codex native memory. XMem does not promise automatic injection after every compaction, complete conversation capture, or correct adoption by every model. Historical instructions do not grant fresh execution permission. Declared roles are not cryptographically authenticated identities or an OS sandbox.

For XDev 0.1.7, use the **host's native XMem connection**. The older XDev bridge still requires an explicitly qualified runtime build and storage mode; this new public package is not automatically accepted by its old allowlist.

## Validation, privacy, and upgrades

Public 0.1.3 checks passed: **38/38 tests**, typecheck, and a separate locked production-dependency install with scripts disabled. The host scenarios described above belong to their accepted local build; public metadata produces a distinct build fingerprint. Source tests do not establish every host or project.

The upstream fix passed independent Review, a complete **89/89 regression package**, and a separate **19/19 supplementary Core verification package**. The 19 checks overlap existing coverage and must not be advertised as 108 distinct cases. New MCP processes exercised both 16,384-byte and 16,000-byte boundaries. These are scoped local results, not overall V1 or cross-platform acceptance.

Project configuration lives under `.xmem`; data can be project-local or use an explicitly chosen local directory. Moving persisted data requires a separate migration. Upgrades should use a new runtime directory, retain a consistent backup, reconnect the service, and inspect the new runtime status. Do not assume an already open chat hot-reloaded.

Storage is local, but retrieved content can be sent to the host's model provider. Save only authorized material. Never commit `.xmem`, credentials, private conversations, or live memory databases.

## Contribute

The repository includes synthetic regression tests, including [restoration budget cases](tests/session-restore-budget.test.ts). Start with `npm.cmd run check` and `npm.cmd run build`; use scoped tests for the behavior you change. Five reviewed synthetic files are shipped; historical internal integration fixtures remain outside the public tree.

For [issues](https://github.com/NUVANU/XMem/issues), include version/commit, host/runtime, a minimal redacted example, and whether the failure occurred during installation, binding, saving, readback, or restoration.

## License

[Mozilla Public License 2.0](LICENSE). Third-party dependencies retain their own licenses.
