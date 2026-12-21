---
name: ship-a-build
description: Finish a piece of work on Fresh Tracks (the procedural motorbike racing game in fresh-tracks/) and ship it - run the full QA test kit, get the qa verdict, commit and push the branch, republish the play page and tell the owner what to try. Use when a Fresh Tracks change is ready.
---

# Ship a Fresh Tracks build

1. **Branch check.** You are on the session's branch, never `main`. `git status` shows only intended changes, all inside
   `fresh-tracks/` (nothing in the Kettle Ridge Rally files).
2. **Test.** `cd fresh-tracks`, `npm install` if `node_modules` is missing, then `node tests/run.js`.
   If anything is FAIL, stop and fix it (or send it back to the owning department).
3. **QA verdict.** Ask the `qa` department to review the change (see `CLAUDE.md` → Departments in this folder if the
   department isn't loaded: run a general-purpose agent with `fresh-tracks/.claude/agents/qa.md` as its brief).
   It writes `READY` or `NOT READY`. On NOT READY: fix, back to step 2.
4. **Records.** `docs/roadmap.md` item moved to Done; `docs/decisions.md` entry for every rule, target or expected value
   that changed (the producer does this).
5. **Commit and push.** One commit per change, a plain message saying what changed and why. Push the branch
   (`git push -u origin <branch>`, retry on network errors).
6. **Republish the play page.** Republish the Fresh Tracks claude.ai page with `publish_files`: `index.html`,
   `style.css` and every file under `src/` (keep their paths: `src/main.js` as `src/main.js`, and so on).
   Don't send `node_modules/`, `tests/`, `docs/` or `.claude/`. Run `list_files` on the page first and pass its version
   as `base_version`. Remove files that were deleted from `src/`.
7. **Tell the owner** in plain words, short:
   - what changed (2–4 lines) and why,
   - the test result (pass / fail / known, and before → after numbers if riding or tracks changed),
   - what to try on the phone: which setting, what to do, what they should notice,
   - the play page link,
   - anything you are not sure is safe.
