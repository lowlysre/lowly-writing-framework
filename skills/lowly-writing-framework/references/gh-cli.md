# gh CLI mechanics

For posting or editing any GitHub-hosted text directly through the `gh` CLI. Structured tools (`create_pull_request`, `update_pull_request`, `reply_to_comment`, etc.) never touch a shell string, so they sidestep this page, but not `references/self-check.md`: run it before every `update_pull_request` call too.

Commands for a task live beside it:

- Reading review threads, staging a review, replying, resolving, or re-requesting review → `references/gh-reviews.md`
- Discussions → `references/gh-discussions.md`
- Issue and pull request artifacts → `references/artifacts.md`

## Reading state before you edit

Before editing an existing PR title/body, issue body, or any other live GitHub text, always fetch the current text first (`gh pr view <n> --json title,body`, `gh issue view <n> --json body`, `gh discussion view <n> --json title,body`), never from an earlier draft in the conversation. The user may have hand-tweaked it since, and writing from a stale copy silently reverts their edits. Apply the change to the fetched text, preserving everything else.

## Looking up a person's name

When the user names a person by anything other than their GitHub username (first name, full name, email, or another system's handle), for example "tag Dana" or "reply to Sam", resolve who they mean before writing the name or an @mention into a body or comment. Don't guess a username or a surname.

- Name for a known username: `gh api users/<login> --jq '.name // .login'`. `name` is null when the profile has none, so fall back to the login
- Username for a name or email: `gh api -X GET search/users -f q='<first last> in:fullname' --jq '.items[:5][].login'`, or `-f q='<email> in:email'`, which only matches public emails. Then confirm each candidate with the call above
- Narrow an ambiguous name to the repo's people: `gh api repos/{owner}/{repo}/contributors --paginate --jq '.[].login'`, or the item's own people without loading comment bodies: `gh pr view <n> --json author,reviews,assignees --jq '[.author.login, (.assignees[].login), (.reviews[].author.login)] | map(select(. != null)) | unique'` for a PR, `gh issue view <n> --json author,assignees,comments --jq '[.author.login, (.assignees[].login), (.comments[].author.login)] | map(select(. != null)) | unique'` for an issue (issues have no `reviews` field; check which one the number is first)
- Commit authors carry a real name even when the profile doesn't: `git log --format='%an <%ae>' | sort -u`
- Several matches or none: say so and ask, never pick one. Credit by name in prose and `@username` only when a notification is wanted

## Writing text safely

Never inline markdown as a shell string. Each shell's escaping (backtick, `$`, caret) mangles a body unpredictably the moment it contains backticks, code fences, or `$` references. Write it to a temp file instead and pass `--body-file <path>` (`gh pr comment`, `gh pr edit`, `gh issue comment`, `gh discussion create`/`edit`/`comment`) or `-F body=@path` (`gh api`), then delete the temp file.

On `gh api`, only `-F key=@path` (`--field`) reads the file. `-f key=@path` (`--raw-field`) posts the literal string `@path` and still exits `0`. The trap applies to any field holding drafted text, not just `body`. On `gh discussion`, `-F` means `--body-file` and takes a bare path, so spell out the long flag whenever the command isn't `gh api`.

## PowerShell argument mechanics

Each of these fails quietly or with a misleading error, and only on PowerShell:

- Keep a literal `"` out of `gh api graphql -f query=...`: `\"` ends a double-quoted string early (`UNKNOWN_CHAR`), and Windows PowerShell 5.1 strips `"` from single-quoted native arguments too. Write the query quote-free in single quotes and pass values as variables: `-f query='query($o:String!){organization(login:$o){id}}' -f o=OvertureMaps`
- Member access isn't expanded in an argument: `-f a=$sc.id` passes the literal `@{id=...}.id`. Use `$id = $sc.id` first, or `$($sc.id)`
- `--jq` output is a `string[]`, one element per line, so `-replace` and `+=` act on lines. Join it: ``$b = (gh issue view <n> --json body --jq .body) -join "`n"``
- A multi-line `--body` mangles. Write a temp file and pass `--body-file`: `$f = New-TemporaryFile; [IO.File]::WriteAllText($f.FullName, $b); gh issue edit <n> --body-file $f.FullName; Remove-Item $f`
- A double-quoted here-string (`@"..."@`) eats backticks as escapes. Use `@'...'@` for any body holding markdown code spans
- Older gh rejects `--jq` on `gh project item-add`. `--format json | ConvertFrom-Json` works on all versions

## Gating the post on length

Measure the temp file and branch on the result, so an over-length body never reaches the API. The ceiling defaults to 3,000 characters; the user can override it with the `LOWLY_WRITING_BODY_LENGTH_CEILING` environment variable:

```powershell
$max = if ($env:LOWLY_WRITING_BODY_LENGTH_CEILING) { [int]$env:LOWLY_WRITING_BODY_LENGTH_CEILING } else { 3000 }
$len = (Get-Content -Raw body.md).Length
if ($len -gt $max) { throw "body.md is $len chars, over the $max ceiling; restructure per body-writing.md before posting" }
gh pr edit <n> --body-file body.md
```

```bash
max=${LOWLY_WRITING_BODY_LENGTH_CEILING:-3000}
len=$(wc -c < body.md)
[ "$len" -gt "$max" ] && { echo "body.md is $len chars, over the $max ceiling; restructure per body-writing.md before posting" >&2; exit 1; }
gh pr edit <n> --body-file body.md
```

Swap in a word count when the limit is a word count, not a character ceiling (a review comment convention, a tracker's own field limit): `(Get-Content -Raw body.md).Split() | Where-Object { $_ -ne '' } | Measure-Object` on Windows, `wc -w < body.md` on Linux/macOS.

## Verifying what landed

A returned URL and exit code `0` only prove the request succeeded, not that the body matches what was drafted. After any `gh api`, `gh pr comment --edit-last`, `gh issue comment --edit-last`, or `gh discussion comment` call that posts or edits a body, re-fetch the live text (`gh api repos/{owner}/{repo}/issues/comments/<id> --jq .body`, or the equivalent PR/issue endpoint, or the GraphQL `node` query in `references/gh-discussions.md`) and diff it against the intended text before telling the user it's posted.

Closing-keyword text isn't proof GitHub linked the issue either. Once a PR is pushed, confirm the link against the API: `gh pr view <n> --json closingIssuesReferences -q '.closingIssuesReferences[].number'`. Empty output usually means a cross-repo reference missing the `owner/repo#123` form, a typo'd number, or a base branch that isn't the repo's default (GitHub only auto-links closing keywords on PRs into the default branch). Fall back to GraphQL if `--json` lacks the field: `gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){closingIssuesReferences(first:10){nodes{number}}}}}' -f o=<owner> -f r=<repo> -F n=<pr-number>`.

## Suggested edits

`gh pr review` and `gh pr comment` can't anchor to a line, so a suggested edit (see `Suggested edits` in `references/review-comments.md`) goes through the review-comments REST endpoint. Write the comment, `suggestion` fence included, to a temp file and post it with `-F body=@path`. On PowerShell, build the comment in a single-quoted here-string (`@'...'@`): a double-quoted one treats the backtick as an escape and silently mangles the `suggestion` fence and any inline code.

```bash
gh api repos/{owner}/{repo}/pulls/<n>/comments \
  -F body=@comment.md \
  -f commit_id="$(gh pr view <n> --json headRefOid -q .headRefOid)" \
  -f path=src/app.py -F line=42 -f side=RIGHT
```

- Add `-F start_line=40 -f start_side=RIGHT` to anchor a multi-line range; `line` is then the last line of the range. For lines 41-42 that is `-F start_line=41 -f start_side=RIGHT -F line=42 -f side=RIGHT`
- When the comment posts now, use this endpoint with `-F body=@path`, not the `reviews` endpoint with an inline JSON `comments` payload. A suggested edit that belongs to a staged review goes in that review's payload, per `Staging a review` in `references/gh-reviews.md`
- `line` is a line number in the file at `commit_id`, not a position in the diff, and it must be a line the PR touches or its surrounding context, or the API returns `422`
- Use the PR's current head SHA: a stale `commit_id` anchors the suggestion to lines that may have moved, and it lands outdated
- Verify with `gh api repos/{owner}/{repo}/pulls/comments/<id> --jq .body`, per `Verifying what landed`

## Author annotations

When the current user authored the PR (`gh api user -q .login` equals `gh pr view <n> --json author -q .author.login`), after the user confirms, post each annotation from `references/pr-writing.md` as an annotated line comment with the same `gh api .../pulls/<n>/comments` call as `Suggested edits` above, one call per annotation, `-F body=@path`, current head SHA. Each posts immediately as its own single-comment review; nothing is left pending. Don't use `add_pr_review_comment` here, it stages in the app and never reaches github.com.

- Anchor a note about a block on the whole range: add `-F start_line=<first> -f start_side=RIGHT` and set `line` to the last line, so the UI highlights everything the note covers. A single line above the block is hard to connect to it
- Only lines in the diff can carry a comment, and a range has to stay inside one hunk. A deleted block has no right-side lines: anchor on the deleted lines with `-f side=LEFT -f start_side=LEFT`, using their line numbers in the base file. If the API returns `422`, fall back to the adjacent context line with `side=RIGHT` and word the note "the block below" or "the block above"
- Keep each target as plain variables, and cast the line to `[int]` before the call. In PowerShell, `-F line=$item[1]` inside a native command doesn't index the array, it expands the whole array followed by a literal `[1]`:

```powershell
foreach ($a in $annotations) {
  $path = $a.Path
  [int]$line = $a.Line
  [int]$start = $a.StartLine
  $bodyArg = "body=@$($a.File)"
  gh api repos/<owner>/<repo>/pulls/<n>/comments -F $bodyArg -f commit_id=$sha -f path=$path -F start_line=$start -f start_side=RIGHT -F line=$line -f side=RIGHT
}
```

- Verify each with `gh api repos/{owner}/{repo}/pulls/comments/<id> --jq .body`, per `Verifying what landed`
