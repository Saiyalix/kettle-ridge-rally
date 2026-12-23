---
name: ship-a-build
description: Finish a piece of work on A Little Further (the cosy motorbike roguelike in a-little-further/) and ship it - run the test kit, get the qa verdict, commit and push the branch, republish the play page and tell the owner what to try.
---

# Ship a build of A Little Further

1. On the session's branch, never `main`; `git status` shows only files in `a-little-further/`.
2. `cd a-little-further`, `npm install` if needed, `node tests/run.js`. Fix any FAIL first.
3. `qa` writes `READY` or `NOT READY` (general-purpose agent with `.claude/agents/qa.md` as its brief).
4. Update `docs/roadmap.md` and `docs/decisions.md`.
5. Commit with a plain message, push the branch.
6. Republish the play page with `publish_files`: `index.html`, `style.css`, everything in `src/` and `lib/`, same paths.
   Not `node_modules/`, `tests/`, `docs/`, `.claude/`. Run `list_files` first; pass its version as `base_version`; remove deleted files.
7. Tell the owner in plain words: what changed, what to try, anything not sure.
