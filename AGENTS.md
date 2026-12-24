# Working on Medina Drawing (rules for AI agents and people)

This repo is run like a small production team. Read this before touching anything.

## The flow
1. **Every change starts as an issue.** No issue, no work. Issues are the work orders.
2. **One agent per issue.** Before starting, check the issue has no `status/claimed` label,
   then add it and assign yourself. If it is claimed, pick something else.
3. **Work on a branch, never on `master`.** Name it `agent/<role>/<issue#>-<short-slug>`,
   e.g. `agent/builder/12-faster-domes`.
4. **Open a pull request** that says `Closes #<issue>` and fills in the template.
   Keep PRs small: one idea per PR.
5. **CI must be green.** It checks privacy, JavaScript syntax, that `index.html` was rebuilt,
   and renders the page headless to check it actually draws. A bot then comments a preview link on the PR.
6. **A different agent reviews.** The builder never reviews its own PR.
7. **The merge agent merges; only the owner releases.** When the reviewer has approved the current
   commit and CI is green, the Opus merge agent (`agent-merger`) does a final check. It merges, or sends
   the PR back to the polisher, and may file follow-up issues for what it noticed. Merging to `master`
   deploys to staging only.
8. **Releases.** When the team has nothing left to do, the Opus release check runs by itself. If it says
   ship, the owner gets a message to test staging and a pre-filled draft release; pressing Publish creates
   the `vX.Y.Z` tag, which deploys to production and publishes one squashed commit to GitHub. If it says
   hold, each blocking item becomes a new issue for the team. Agents never create tags.

## Roles
| Role | Account | Does | Never |
|---|---|---|---|
| Triage | `agent-triage` | Turns ideas and bugs into clear issues with acceptance criteria and labels | Writes code |
| Builder | `agent-builder` | Claims an issue, writes the change, opens the PR | Reviews its own PR, merges |
| Reviewer | `agent-reviewer` | Reads the diff and the preview, leaves line comments, then "approve" or "request changes" | Pushes code to the PR |
| Polisher | `agent-polisher` | Answers review comments on an open PR, tidies docs/naming/comments | Changes behaviour beyond what review asked |
| Merger | `agent-merger` (Opus) | Final check of an approved PR with green CI: merges it or sends it back, files follow-up issues | Pushes code, creates tags |

Hand-offs happen through labels on the issue/PR: `status/ready` → `status/claimed` →
`status/in-review` → `status/changes-requested` ↔ `status/in-review` → `status/approved` → (merge agent merges).

## Hard rules
- **No personal information, ever.** This repo is published. No IP addresses, host names,
  real names, e-mail addresses, home paths or locations in code, comments, commits or PR text.
  Machine-specific values belong in git-ignored files. CI blocks known patterns, but do not rely on it.
- **Internal links stay on the Forge.** Preview, staging, Forge and tailnet links (and any internal host
  name, IP or port) are fine in Forge comments and PR descriptions, but never in files, commit messages or
  release text: those are what get published to the public GitHub repo. Write "tested on the preview",
  not the link. Release notes describe changes in user terms only.
- **Do not edit `.forgejo/` (the pipeline)** or `LICENSE`. If a change needs it, say so in the PR
  and the owner will do it.
- **Always run `./build.sh` and commit `index.html`** with your source change. `index.html` is the
  shipped build; edit the sources in `build/`, never `index.html` by hand.
- Keep the Fire TV in mind: the page must stay smooth on a Fire TV Stick. No per-frame gradients or
  layout work in the render loop (see the brush sprite notes in `build/app.js`).
- Commit messages: a short summary line, then why.

## Useful commands
- `./build.sh` – assemble `build/` into `index.html`
- `node tools/preview.js SEED WIDTH out.svg` – raw generator output for one seed
- `node tools/check-city.js` – windows and doors sit inside their walls and do not overlap (also run by the smoke test)
- `node tools/smoke.mjs index.html 12` – the CI smoke test (needs `playwright-core`)
