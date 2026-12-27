# Work items

[Documentation index](../README.md)

Each user request is one file, `docs/work/<id>.md`, whether or not it is approved. It records scope and milestones; live
progress (start, blocks, stage commits and finish) stays in the Coordination Kit store.

The [summaries](../summaries/README.md) replace the oldest closed work files; read them first. A `done` work
file that closed later than the work a summary cites wins over it, and a `proposed` or `approved` one is planned work. Whoever changes a rule
updates its summary.

| Front matter | Content                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| `id`         | `cwh-` and a zero-padded sequence (`cwh-0001`), allocated in chronological order.                             |
| `title`      | A short imperative title.                                                                                     |
| `status`     | `proposed` until the user approves, then `approved` or `declined`; later `done`, `cancelled` or `superseded`. |
| `approved`   | A short approval reference, such as `user, 2026-11-18`; omitted while `proposed`.                             |
| `related`    | A list of related work IDs.                                                                                   |
| `supersedes` | The ID of the item this one replaces; omitted otherwise.                                                      |
| `owner`      | The owning role, such as `chibis-way-home/gameplay`.                                                          |
| `ai-review`  | `required` or `off`, overriding the project AI review default; omitted otherwise.                             |

The sections are Scope, Decisions, References, Verification and Outcome, as `ck work new` writes them. Scope
describes the required behaviour. Decisions and Outcome state what was decided or delivered, and why, in a line or two
each. References links the design page and related or superseded records. Verification, written before building, names
each check or scenario, its expected result and the evidence to record; Outcome records what passed on the exact
revision. Finished items keep their original sections (Scope, Criteria, Decisions and Outcome).

- Only `main` edits approved scope. A request commits the work-file stub on `main`, and that
  commit allocates the ID; approval or decline updates its status there.
- Workers edit only their own work file and the design prose that ships with their feature.
  Integration sets `status: done` in the landing commit itself, which is how landing and
  deployment are traced.
- A changed or reverted decision is a new work item with `supersedes`. A finished item's outcome
  is never rewritten.
- Work files are public: no session IDs, hostnames, local home-directory paths or quoted
  conversation, only short approval references.
- A backfilled item whose user approval date was inferred from handoff history reads
  `user, <date> (inferred from handoff history)`. One with no traceable approval reads
  `unrecorded (<role>-shipped, <date>)`, dated by its first implementing commit.
- Changes confined to `docs/` skip the hosted Test job ([cwh-0026 (Checks and delivery)](../summaries/checks-and-delivery.md)).
- The game never serves or deploys `docs/`: the build reads `pages/` and `public/`, and
  deployment uploads only the Build Output.
