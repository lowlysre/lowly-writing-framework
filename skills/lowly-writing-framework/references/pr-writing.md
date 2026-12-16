# PR titles, issue-closing rules, testing, author annotations, AI watermark

Loaded from `SKILL.md` when drafting or editing a PR title or body. Body-structure rules shared with issue bodies (fill-template, Context section, length ceiling, diagrams) live in `references/body-writing.md`, read both before drafting a substantial PR body.

## Titles

Defer to the local repo's convention first: check CONTRIBUTING, PR templates, and recent merged titles (imperative-mood-with-module-prefix, bracket-tag schemes, etc.). Absent a convention, default to conventional commits (`fix:`, `feat:`, `chore:`, `docs:`, `test:`, lowercase after the colon). 4-10 words, no trailing period, no emoji, no version numbers except dependency bumps.

## Issue references

**Issue link goes inline when a sentence carries it, standalone when none does.** `Guards the rotation step, fixes owner/repo#4512` beats a trailer line whenever the fix has a natural home in a sentence, but a standalone `Closes owner/repo#123` line (first or last) is fine at any body size, don't contort a sentence just to embed it.

**Every issue reference closes, no exceptions.** Use `fixes`/`closes`/`resolves owner/repo#123` for the issue the PR addresses, same-repo or cross-repo, even when manual follow-up steps remain, listing those steps in the body doesn't downgrade the link to `Part of owner/repo#123` or `Relates to owner/repo#123`. `Part of owner/repo#123`/`Relates to owner/repo#123` is never correct, full stop. Write the reference plain, never in backticks, GitHub only autolinks `owner/repo#123` as one contiguous run: backticking the whole thing, or only the `owner/repo` part with `#123` bare next to it, leaves inert text, not a single autolinkable run. Text with the right keyword still isn't proof the link took, verify it against the API per `references/self-check.md`'s mechanical checks.

**When this PR only covers a slice of an issue, narrow the issue instead of the link.** Don't reach for `Part of owner/repo#123` because the PR won't fully resolve the parent, that trades an explicit link for a vague one. File (or reuse) a sub-issue scoped to exactly what this PR delivers, link the sub-issue under the parent tracking issue, and close the sub-issue from this PR with a normal keyword. The parent stays open and shows the relationship through the sub-issue, the PR still gets its explicit close. If no issue at all exists yet for a PR, the same rule applies: make one scoped to what the PR does (asking the user first if scope or ownership is unclear), don't ship a PR with no closing reference.

## Testing section

Absent a template, the heading is `## Testing`, not a bolded `**Testing:**` label or any other variant.

Be honest, this is non-negotiable. Honesty here means no false or invented claims, not a list of everything that wasn't run.

- Check the repo's CI config first. A check CI runs on this PR gets no line at all: not "ran `uv run pytest`", not "ran the linter locally", not "Not run locally: the Airflow tests", not "CI covers them". CI re-runs it and shows the result, so a line about it is redundant proof or manufactured doubt.
- Reserve the section for what CI can't see: manual exploratory steps actually taken, or a real, nameable gap in coverage.
- A gap needs a concrete test, script, or documented manual QA step that exists and wasn't run, a fixture the suite lacks, or a manual step the runbook calls for that got skipped this time. "Couldn't fully end-to-end test this" with no named e2e suite behind it is an invented bar, skip it.
- Say when tests were added and move on. Never write generic "all tests pass" prose or fabricate verification steps.
- Don't describe a rule as unit tested when its tests need a container, network, or filesystem. Say what they need.
- An unchecked box is for a named gap CI can't see, not for anything that wasn't run locally. Don't tick inapplicable items.

A claim can be true when written and stale by the time the PR is pushed; the self-check in `references/self-check.md` covers re-verifying claims against the current diff.

A gap that carries real risk, an untested rollback path, a manual step that has to run in the right order, earns a `> [!WARNING]` or `> [!CAUTION]` admonition instead of a footnote sentence. A gap that's just inconvenient (no fixture for an edge case) stays a plain sentence.

Manual steps someone must run around the merge get their own short section (`## Pre-merge` / `## Post-merge (manual)`, heading not a bolded label) with an unchecked box per step for the operator to tick, not prose buried in Testing.

## Author annotations

A small aside about a specific line or file, one that doesn't change a reviewer's verdict, goes in a review comment the author leaves on that line instead of in the body. The body stays on the primary change, and a reviewer who lands on the line still finds the explanation. It also keeps a tiny edit from reading as accidental or sloppy to a human or AI reviewer.

- Annotations are the default, not an opt-in. Drafting a body includes reading the diff for line-anchored asides and for incidental or tangential changes, the hitchhikers in `references/body-writing.md` (bundled cleanups, dead-code removal, a changed default, a dropped workflow step). Each one is written as an annotation and kept out of the body. Substantial work the PR is really built around stays in the body even when the linked issue doesn't name it. They can't be posted until the PR exists and its head is pushed. Writing them is the default; posting is a public action on the user's behalf, so show each annotation with its `gh api` command and post only once the user confirms (a request to open the PR with annotations, or to post them, counts). On an existing PR, check authorship first
- Determine authorship before posting annotations on an existing PR: `gh pr view <n> --json author -q .author.login` against `gh api user -q .login`. Same login means these rules apply. A different login means you're reviewing, so use `references/review-comments.md` instead
- The test is whether the aside explains a place or the PR. A line-anchored aside is an annotation, a PR-wide point stays in the body
- Typical fits: a mechanical edit repeated across files, an incidental tweak (a pinned version, a renamed variable, a reordered block), a value that's temporary until something lands, an incidental change bundled in beside the PR's main work. A `Bonus` bullet that names a specific line moves here regardless of body size, so each aside has one home: an annotation when a line anchors it, the `Bonus` sub-header when none does
- A detail trimmed from the body to meet the length ceiling in `references/body-writing.md` moves to an annotation when it's line-anchored, rather than disappearing
- Never move anything from the `Never trim these` list in `SKILL.md`. Breaking changes, migration steps, risk, and known gaps stay in the body, a reviewer who skips the Files changed tab would miss them
- A lasting explanation of why the code looks the way it does belongs in a code comment, per `references/docs-and-comments.md`. An annotation carries what only matters while this PR is under review
- One annotation per distinct point. A repeated change gets one comment on the first occurrence saying how many other places match, not a comment per file
- Anchor it on the lines the note explains: a multi-line range (`start_line` through `line`) when it's about a block, so the UI highlights what it references. Never the line above it. Only lines in the diff can carry a comment, and both ends of a range must sit in the same hunk
  - A deleted block has no right-side lines. Anchor on the deleted lines themselves with `side=LEFT` (and `start_side=LEFT`), using their line numbers in the base file. Fall back to an adjacent context line only when the API rejects it, and then say "the block below" or "the block above" in the note
- Start it with `note:` and keep it to a sentence or two. The reviewer labels from `references/review-comments.md` aren't needed otherwise
- Append the `<!--:robot:-->` watermark per the rule below, on its own last line
- Post them as annotated line comments, one per annotation. An author doesn't leave a review, so never a pending review, and never `add_pr_review_comment`: that tool stages in the app's diff viewer and never reaches github.com. Post through `gh api`, see `Author annotations` in `references/gh-cli.md`

## AI watermark

Append `<!--:robot:-->` as its own line at the very end of every PR body, after any `<details>` block or trailer, GitHub renders an HTML comment as nothing, so it marks the body as AI-authored without costing the reader any attention. Applies to PR bodies and PR/review comments only, not README/doc prose, code comments, or issue bodies/comments. Same rule for review comments lives in `references/review-comments.md`; replies to review threads follow `references/review-replies.md`.

## Pull request artifacts

Use `references/artifacts.md` when the PR needs supporting evidence in the **Artifacts** tab. Keep the artifact separate from the PR body. Link or name the artifact only when it helps a reviewer evaluate the change.
