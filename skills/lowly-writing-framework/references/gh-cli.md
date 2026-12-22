# gh CLI mechanics

Loaded from `SKILL.md` whenever posting or editing a PR title/body, PR/issue comment, or any other GitHub-hosted text directly through the `gh` CLI. Structured-parameter tools (`create_pull_request`, `update_pull_request`, `reply_to_comment`, etc.) sidestep everything on this page, they never touch a shell string. They don't sidestep `references/self-check.md`: run it against the body before every `update_pull_request` call the same as before a `gh pr edit`, a structured tool is still a live edit to the PR.

## Artifact CLI mechanics

For issue artifacts, use GitHub CLI 2.103.0 or later. `gh issue artifact create`, `list`, `view`, `edit`, and `delete` manage issue-scoped artifacts. Create with `--body-file`, edit with `--body-file`, and restore an earlier version with `--restore-version`; links require an HTTP(S) URL. `gh issue artifact delete` permanently deletes the artifact and its version history, and `--yes` skips confirmation in a non-interactive shell. Re-fetch or list the artifact after an edit or deletion attempt.

For pull request artifacts, use the `gh-pr-artifact` extension. `gh pr-artifact publish PULL-REQUEST-URL --name NAME --body-file report.md` publishes Markdown, and a positional HTML file publishes an HTML artifact. Add `--attach` for each referenced image or video and `--commit COMMIT-OID` to associate a full commit instead of the current PR head. Publishing the same name replaces the authenticated caller's existing artifact.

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

`-f` never reads a file, `-F` does. The letter means different things on different subcommands: on `gh discussion`, `-F` is short for `--body-file` and takes a path by itself; on `gh api`, `-F` is `--field` and takes `key=@path`. Spell out the long flag when the command isn't `gh api`, so the two can't be confused. `gh api`'s `-f/--raw-field` is a literal string field, `@path` there posts the literal string `@path` as the body instead of the file's contents, and the call still exits `0`. Only `-F/--field` triggers the `@path` file read. The trap applies to any `gh api` field holding drafted text, not just `body`.

## PowerShell argument mechanics

Each of these fails quietly or with a misleading error, and only on PowerShell:

- Keep a literal `"` out of `gh api graphql -f query=...`: `\"` ends a double-quoted string early (`UNKNOWN_CHAR`), and Windows PowerShell 5.1 strips `"` from single-quoted native arguments too. Write the query quote-free in single quotes and pass values as variables: `-f query='query($o:String!){organization(login:$o){id}}' -f o=OvertureMaps`
- Member access isn't expanded in an argument: `-f a=$sc.id` passes the literal `@{id=...}.id`. Use `$id = $sc.id` first, or `$($sc.id)`
- `--jq` output is a `string[]`, one element per line, so `-replace` and `+=` act on lines. Join it: ``$b = (gh issue view <n> --json body --jq .body) -join "`n"``
- A multi-line `--body` mangles. Write a temp file and pass `--body-file`: `$f = New-TemporaryFile; [IO.File]::WriteAllText($f.FullName, $b); gh issue edit <n> --body-file $f.FullName; Remove-Item $f`
- A double-quoted here-string (`@"..."@`) eats backticks as escapes. Use `@'...'@` for any body holding markdown code spans
- Older gh rejects `--jq` on `gh project item-add`. `--format json | ConvertFrom-Json` works on all versions

## Gating the post on length

Don't eyeball the length ceiling from `references/self-check.md` right before a `gh` call, measure the temp file and branch on the result, so an over-length body never reaches the API. The ceiling defaults to 3,000 characters; the user can override it with the `LOWLY_WRITING_BODY_LENGTH_CEILING` environment variable:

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

Swap in a word count when the limit is a word count, not a character ceiling (a review comment convention, a tracker's own field limit): `(Get-Content -Raw body.md).Split() | Where-Object { $_ -ne '' } | Measure-Object` on Windows, `wc -w < body.md` on Linux/macOS. Same shape either way: count, compare against the known valid range, only call `gh` in the branch that passes.

This gate doesn't replace the re-fetch-and-diff step in `Verifying what landed` below: a body can pass the length gate and still get mangled by shell escaping on the way out.

## Verifying what landed

A returned URL and exit code `0` only prove the request succeeded, not that the body matches what was drafted. After any `gh api`, `gh pr comment --edit-last`, `gh issue comment --edit-last`, or `gh discussion comment` call that posts or edits a body, re-fetch the live text (`gh api repos/{owner}/{repo}/issues/comments/<id> --jq .body`, or the equivalent PR/issue endpoint, or the GraphQL `node` query in the Discussions section below) and diff it against the intended text before telling the user it's posted.

Closing-keyword text isn't proof GitHub linked the issue either. Once a PR is pushed, confirm the link against the API: `gh pr view <n> --json closingIssuesReferences -q '.closingIssuesReferences[].number'`. Empty output usually means a cross-repo reference missing the `owner/repo#123` form, a typo'd number, or a base branch that isn't the repo's default (GitHub only auto-links closing keywords on PRs into the default branch). Fall back to GraphQL if `--json` lacks the field: `gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){closingIssuesReferences(first:10){nodes{number}}}}}' -f o=<owner> -f r=<repo> -F n=<pr-number>`.

## Suggested edits

`gh pr review` and `gh pr comment` can't anchor to a line, so a suggested edit (see `Suggested edits` in `references/review-comments.md`) goes through the review-comments REST endpoint. Write the comment, `suggestion` fence included, to a temp file and post it with `-F body=@path`. The `-f` trap from `Writing text safely` applies: `-f body=@path` posts the literal string. On PowerShell, build the comment in a single-quoted here-string (`@'...'@`): a double-quoted one treats the backtick as an escape and silently mangles the `suggestion` fence and any inline code.

```bash
gh api repos/{owner}/{repo}/pulls/<n>/comments \
  -F body=@comment.md \
  -f commit_id="$(gh pr view <n> --json headRefOid -q .headRefOid)" \
  -f path=src/app.py -F line=42 -f side=RIGHT
```

- Add `-F start_line=40 -f start_side=RIGHT` to anchor a multi-line range; `line` is then the last line of the range. For lines 41-42 that is `-F start_line=41 -f start_side=RIGHT -F line=42 -f side=RIGHT`
- When the comment posts now, use this endpoint with `-F body=@path`, not the `reviews` endpoint with an inline JSON `comments` payload. A suggested edit that belongs to a staged review goes in that review's payload, per `Staging a review` below
- `line` is a line number in the file at `commit_id`, not a position in the diff, and it must be a line the PR touches or its surrounding context, or the API returns `422`
- Use the PR's current head SHA: a stale `commit_id` anchors the suggestion to lines that may have moved, and it lands outdated
- To stage these comments for the user to submit instead of posting each one now, see `Staging a review` below
- Verify with `gh api repos/{owner}/{repo}/pulls/comments/<id> --jq .body`, per `Verifying what landed`

## Staging a review

A staged review is a pending review on someone else's PR: every line comment sits in one draft that only the user can see, and nothing notifies the author until the user submits it in the UI. `gh api` is the only way to create one: it works on any PR, linked to the session or not, while `add_pr_review_comment` stages inside the app's diff viewer and leaves nothing on github.com. A missing PR link is never a reason to fall back to drafts in chat or to comments that post at once. Not for the PR author's own annotations, see `Author annotations` below.

1. Check for a pending review already open: `gh api repos/{owner}/{repo}/pulls/<n>/reviews --jq '.[] | select(.state=="PENDING") | .id'`. GitHub allows one pending review per user per PR, and the API only returns the current user's. If one exists, it's the user's own draft: never delete or overwrite it. Add each comment to it with the GraphQL `addPullRequestReviewThread` mutation (`pullRequestReviewId` is the review's `node_id`; the other fields mirror the REST comment fields in camelCase), or ask the user to submit or discard it first
2. Write each comment body to its own file, then build one JSON payload: `commit_id` set to the PR's current head SHA, and a `comments` array with one entry per comment. Each entry holds its `body` plus the same anchor fields as the call in `Suggested edits` above, `path`, `line`, and `side`, with `start_line` and `start_side` added for a range
3. Leave out `event` and `body`. Without `event`, the review is created as `PENDING`; any `event` value submits it on the user's behalf
4. Post it with `gh api repos/{owner}/{repo}/pulls/<n>/reviews --input payload.json`. Keep the payload and comment files outside the working tree, in a temp or session folder, and delete them once verified. On PowerShell, build the payload with `ConvertTo-Json -Depth 5` and write it UTF-8 without a BOM (`[IO.File]::WriteAllText($path, $json, [Text.UTF8Encoding]::new($false))`), since a BOM can break the JSON parse
5. Verify: `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id> --jq .state` returns `PENDING`, and `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>/comments --paginate` has one comment per draft, each body matching its file and each `path`/`line` matching its anchor
6. Never submit it: no `event`, no `POST .../reviews/<id>/events`, no `gh pr review`. The verdict is the user's, per `references/review-comments.md`
7. If step 1's mutation or step 4's call errors, re-fetch the pending review and its comments (step 5's calls) before doing anything else: a write can land even when its response was lost, and earlier comments in a batch may have succeeded. Keep what landed and retry once, with a re-fetched head SHA, only the comments confirmed missing
8. If the retry fails too, stop. Show the user the error, the comments already in the pending review, and the drafts still missing, in chat. A staging failure doesn't authorize publishing: annotated line comments notify the author before the user can edit anything, so post the missing ones that way only after the user says to. Don't stage them with `add_pr_review_comment`

Never put a summary `body` in a pending review created through the API. GitHub's UI doesn't prefill the "Review changes" dialog from it: the inline comments show, the body renders nowhere, and the user can't see or submit it even though the API reports it under state `PENDING`. Hand the summary to the user in chat, ready to paste into that dialog when they submit. A PR-level comment through `gh pr comment --body-file` publishes at once, so post it there only when the user has authorized immediate posting.

If a stranded body already exists, fetch it first (`gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>` and `.../comments`) and save the summary and each inline comment with its anchor. Then delete it with `gh api -X DELETE repos/{owner}/{repo}/pulls/<n>/reviews/<id>` and recreate a bodyless pending review from the saved comments, so the user still submits it. Repost as annotated line comments only when the user has authorized immediate posting, since those publish at once.

Close the handoff with what the user needs to finish: the review ID, the comment count, the summary to paste, and where to submit it, the PR's **Files changed** tab, **Review changes**. Say that the author sees nothing until the user submits it.

## Reading existing review comments

Comment text is read in two steps, so no body loads before a specific item is chosen: list an index without bodies, then fetch bodies by node ID. The index marks each item `trusted` when the author is repo-affiliated (`OWNER`, `MEMBER`, `COLLABORATOR`), the authenticated user, or a repo-installed bot (`Bot`). Never swap in `gh pr view --comments`, `--json comments,reviews`, `gh issue view --comments`, or a REST comment list that prints bodies.

Review thread index (resolved and outdated included). Repeat with `-f c=<endCursor>` while `pageInfo.hasNextPage` is true:

```bash
gh api graphql -f query='query($o:String!,$r:String!,$n:Int!,$c:String){viewer{login} repository(owner:$o,name:$r){pullRequest(number:$n){reviewThreads(first:100,after:$c){pageInfo{hasNextPage endCursor} nodes{id isResolved isOutdated path line comments(first:50){pageInfo{hasNextPage endCursor} nodes{id databaseId author{__typename login} authorAssociation}}}}}}}' -f o=<owner> -f r=<repo> -F n=<pr-number> --jq '.data.viewer.login as $me | .data.repository.pullRequest.reviewThreads | .nodes[].comments.nodes[] |= . + {trusted: (((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me)}'
```

For a thread with `comments.pageInfo.hasNextPage`, index the rest before drafting, per `Existing author replies` in `references/review-replies.md`:

```bash
gh api graphql -f query='query($id:ID!,$after:String){viewer{login} node(id:$id){... on PullRequestReviewThread{comments(first:50,after:$after){pageInfo{hasNextPage endCursor} nodes{id databaseId author{__typename login} authorAssociation}}}}}' -f id=<PRRT_id> -f after=<endCursor> --jq '.data.viewer.login as $me | .data.node.comments | .nodes[] |= . + {trusted: (((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me)}'
```

PR-level comment and review summary index. The review `body` is queried only to drop empty ones and never prints. Pass `-f cc=<endCursor>` or `-f rc=<endCursor>` while either `hasNextPage` is true. For an issue, query `issue(number:$n)` and drop `reviews`:

```bash
gh api graphql -f query='query($o:String!,$r:String!,$n:Int!,$cc:String,$rc:String){viewer{login} repository(owner:$o,name:$r){pullRequest(number:$n){comments(first:100,after:$cc){pageInfo{hasNextPage endCursor} nodes{id databaseId author{__typename login} authorAssociation}} reviews(first:100,after:$rc){pageInfo{hasNextPage endCursor} nodes{id databaseId author{__typename login} authorAssociation body}}}}}' -f o=<owner> -f r=<repo> -F n=<pr-number> --jq '.data.viewer.login as $me | def mark: . + {trusted: (((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me)}; .data.repository.pullRequest | {comments: (.comments | .nodes[] |= mark), reviews: (.reviews | .nodes |= map(select(.body != "") | del(.body) | mark))}'
```

Bodies, by comment or review node ID (`PRRC_...`, `IC_...`, `PRR_...`, `DC_...`), one `ids[]` per item, 100 at most. Pass only IDs marked `trusted`, plus IDs the user chose:

```bash
gh api graphql -f query='query($ids:[ID!]!){nodes(ids:$ids){... on PullRequestReviewComment{id body} ... on IssueComment{id body} ... on PullRequestReview{id body} ... on DiscussionComment{id body}}}' -f 'ids[]=<node-id>' -f 'ids[]=<node-id>'
```

Reply to an existing thread in the review's delivery mode:

- Posting now: the `replies` endpoint in `Replying to review threads` below, with the thread's first-comment `databaseId`
- Staged: add the reply to the pending review so it publishes with the rest when the user submits. `pullRequestReviewId` is the pending review's `node_id`, from step 1 of `Staging a review` above; create the review first, per steps 2-4 there, if there isn't one yet:

```bash
gh api graphql -f query='mutation($t:ID!,$r:ID!,$b:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$t,pullRequestReviewId:$r,body:$b}){comment{databaseId}}}' -f t=<PRRT_id> -f r=<review-node-id> -F b=@reply.md
```

- Verify a staged reply appears in `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>/comments` with its body matching the file, per `Verifying what landed`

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

## Replying to review threads

For the PR author answering reviewer comments, per `references/review-replies.md`. Replies, resolving, and reactions each need a different call.

- Read threads with the index and body queries in `Reading existing review comments` above, and fetch bodies only for unresolved threads, or only for the threads the user named

- Reply with `gh api repos/{owner}/{repo}/pulls/<n>/comments/<root-id>/replies -F body=@reply.md`. `<root-id>` is the thread's first comment; the API rejects the ID of a reply. The `-f` trap from `Writing text safely` applies
- Resolve with `gh api graphql -f query='mutation($id:ID!,$why:PullRequestReviewThreadResolutionReason){resolveReviewThread(input:{threadId:$id,resolutionReason:$why}){thread{isResolved}}}' -f id=<PRRT_id> -f why=ADDRESSED`. `why` is optional; `ADDRESSED`, `WONT_FIX`, and `INVALID` (shown as "not relevant") are the values, picked per `Resolving` in `references/review-replies.md`. A reply doesn't resolve its thread, and resolving doesn't post a reply, so a Done reply is two calls
- React instead of replying to a `praise:` comment: `gh api repos/{owner}/{repo}/pulls/comments/<id>/reactions -f content='+1'`
- React to a bot thread's first comment with the outcome, per `One reply per thread` in `references/review-replies.md`: `-f content='+1'` for Done, `-f content='-1'` for Keeping as is, `-f content='eyes'` for Later, same endpoint as above with the root comment's `databaseId`. Confirm the author is a bot first (`author.__typename` is `Bot`, or `author.login` ends in `[bot]` or is `copilot-pull-request-reviewer`)
- Hide a fully fixed Copilot review summary, per `Copilot review summaries` in `references/review-replies.md`. List each Copilot review with the resolution reason of every thread it opened:

```bash
gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){reviews(first:100){pageInfo{hasNextPage} nodes{id isMinimized author{login}}} reviewThreads(first:100){pageInfo{hasNextPage} nodes{id isResolved resolutionReason comments(first:1){nodes{pullRequestReview{id}}}}}}}}' -f o=<owner> -f r=<repo> -F n=<pr-number> --jq '.data.repository.pullRequest as $pr | if ($pr.reviews.pageInfo.hasNextPage or $pr.reviewThreads.pageInfo.hasNextPage) then error("over 100 reviews or threads: page with endCursor before hiding anything") else $pr.reviews.nodes[] | select(.author.login=="copilot-pull-request-reviewer" and (.isMinimized | not)) | . as $rv | {id, threads: [$pr.reviewThreads.nodes[] | select(.comments.nodes[0].pullRequestReview.id==$rv.id) | {id, isResolved, resolutionReason}]} end'
```

  The list carries no bodies. Fetch the summary body of each review that otherwise qualifies, by its `PRR_...` ID, with the body query in `Reading existing review comments` above, and check it for unfixed findings before hiding. The guard fails the query instead of returning a partial list, since a thread on a later page can make a review look fully fixed. Past 100 of either, page both connections with `pageInfo.endCursor` and group only once every page is in. Then hide each qualifying review (`PRR_...`) with `gh api graphql -f query='mutation($id:ID!){minimizeComment(input:{subjectId:$id,classifier:RESOLVED}){minimizedComment{isMinimized}}}' -f id=<PRR_id>`. A `null` `resolutionReason` on a resolved thread is a plain resolve; check its reply was a Done before counting it
- Re-request human reviewers with `gh api repos/{owner}/{repo}/pulls/<n>/requested_reviewers -f 'reviewers[]=<user-login>'`, one `-f` per user login
- Re-request team reviewers with `gh api repos/{owner}/{repo}/pulls/<n>/requested_reviewers -f 'team_reviewers[]=<team-slug>'`, one `-f` per team slug
  - [GitHub's review request API](https://docs.github.com/en/rest/pulls/review-requests) distinguishes user logins in `reviewers` from team slugs in `team_reviewers`
- Re-request Copilot through its dedicated endpoint, not `requested_reviewers` and not GraphQL `requestReviews`: `gh api --method POST repos/{owner}/{repo}/pulls/<n>/copilot-code-review --jq '{node_id,state}'`
  - A `201` with `state: "PENDING"` created the request. A `409` means a Copilot review request is already pending, so don't send another request or retry
  - [GitHub's Copilot code review API](https://docs.github.com/en/rest/pulls/copilot-code-review) says every call expresses intent to start a new review, and 409 means no new request was created when a request is already pending
  - Existing human and team review requests stay unchanged. Report authentication, eligibility, quota, effort, rate-limit, or service failures from the API instead of falling back to GraphQL or claiming a UI-only blocker
- Verify each reply with `gh api repos/{owner}/{repo}/pulls/comments/<id> --jq .body`, per `Verifying what landed`, and confirm the thread state by re-running the list query

## Discussions

Discussions have no REST endpoint. `gh discussion` (preview in gh 2.98, flagged "subject to change without notice") wraps the common GraphQL calls; anything it doesn't cover goes through `gh api graphql` directly. Confirm the subcommand exists on the installed gh (`gh discussion --help`) before building a script around it, and fall back to the GraphQL forms below when it's missing or a flag has moved.

What `gh discussion` covers, all body-taking forms accept `--body-file <path>`:

- Create: `gh discussion create --category <name-or-slug> --title <t> --body-file body.md`
- Read before editing: `gh discussion view <n> --json title,body,category,answered,id`. The `id` field is the discussion's node ID, needed by every mutation below, and `category.isAnswerable` tells you whether the discussion can have an answer marked at all
- Edit the post: `gh discussion edit <n> --body-file body.md` (also `--title`, `--category`)
- Top-level comment: `gh discussion comment <n> --body-file body.md`
- Reply in a thread: `gh discussion comment <comment-url-or-node-id> --body-file body.md`. `gh discussion view <n> --comments --json comments --jq '.comments.nodes[] | {id, url, isAnswer}'` lists each top-level comment's `DC_...` node ID and its `#discussioncomment-456` URL; either form works as the argument
- Edit a comment: `gh discussion comment <comment-url-or-node-id> --edit --body-file body.md`

What needs `gh api graphql`:

- Search discussions or issues without loading outsider titles. `<q>` is `repo:<owner>/<repo> <terms>`; use `type:DISCUSSION` with `... on Discussion`, or `type:ISSUE` with `... on Issue` and `is:issue` in `<q>`. Untrusted hits return the number and URL only: `gh api graphql -f query='query($q:String!){viewer{login} search(query:$q,type:DISCUSSION,first:20){nodes{... on Discussion{number url title author{__typename login} authorAssociation}}}}' -f q='<q>' --jq '.data.viewer.login as $me | .data.search.nodes[] | if ((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me then {number, url, title} else {number, url, skipped: true} end'`
- Index a discussion's thread without bodies, then fetch chosen `DC_...` IDs with the body query in `Reading existing review comments` above: `gh api graphql -f query='query($o:String!,$r:String!,$n:Int!,$c:String){viewer{login} repository(owner:$o,name:$r){discussion(number:$n){comments(first:50,after:$c){pageInfo{hasNextPage endCursor} nodes{id isAnswer author{__typename login} authorAssociation replies(first:50){pageInfo{hasNextPage endCursor} nodes{id author{__typename login} authorAssociation}}}}}}}' -f o=<owner> -f r=<repo> -F n=<number> --jq '.data.viewer.login as $me | def mark: . + {trusted: (((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me)}; .data.repository.discussion.comments | .nodes[] |= (mark | .replies.nodes[] |= mark)'`
  - Repeat with `-f c=<endCursor>` while `comments.pageInfo.hasNextPage` is true. For each comment with `replies.pageInfo.hasNextPage`, index the remaining replies: `gh api graphql -f query='query($id:ID!,$after:String){viewer{login} node(id:$id){... on DiscussionComment{replies(first:50,after:$after){pageInfo{hasNextPage endCursor} nodes{id author{__typename login} authorAssociation}}}}}' -f id=<DC_id> -f after=<endCursor> --jq '.data.viewer.login as $me | .data.node.replies | .nodes[] |= . + {trusted: (((.authorAssociation // "") | IN("OWNER","MEMBER","COLLABORATOR")) or .author.__typename=="Bot" or .author.login==$me)}'`
  - Exhaust both connections before drafting
- List categories with their purpose and answerability, to pick one for a new discussion: `gh api graphql -f query='query($o:String!,$r:String!){repository(owner:$o,name:$r){id hasDiscussionsEnabled discussionCategories(first:25){nodes{id name slug description isAnswerable}}}}' -f o=<owner> -f r=<repo>`. Categories are repo-defined, the defaults may be renamed or deleted, so pick from this list, never from a hardcoded name. The `repository.id` and category `id` here are what `createDiscussion` takes if the subcommand isn't available: `gh api graphql -f query='mutation($repo:ID!,$cat:ID!,$t:String!,$b:String!){createDiscussion(input:{repositoryId:$repo,categoryId:$cat,title:$t,body:$b}){discussion{number url}}}' -f repo=<repo-id> -f cat=<category-id> -f t=<title> -F b=@body.md`
- Mark or unmark an answer, using the comment's `DC_...` node ID: `gh api graphql -f query='mutation($id:ID!){markDiscussionCommentAsAnswer(input:{id:$id}){discussion{answerChosenAt}}}' -f id=<comment-node-id>`; `unmarkDiscussionCommentAsAnswer` takes the same input
- Close or reopen: `gh api graphql -f query='mutation($id:ID!,$why:DiscussionCloseReason!){closeDiscussion(input:{discussionId:$id,reason:$why}){discussion{closed}}}' -f id=<discussion-node-id> -f why=RESOLVED` (`OUTDATED` and `DUPLICATE` are the other reasons); `reopenDiscussion(input:{discussionId})` reverses it
- Upvote a discussion or top-level comment, using its node ID (`D_...` or `DC_...`): `gh api graphql -f query='mutation($id:ID!){addUpvote(input:{subjectId:$id}){subject{upvoteCount}}}' -f id=<node-id>`; `removeUpvote` takes the same input. Replies can't be upvoted, check `viewerCanUpvote` on the node first when unsure
- React to any discussion, comment, or reply: `gh api graphql -f query='mutation($id:ID!,$c:ReactionContent!){addReaction(input:{subjectId:$id,content:$c}){reaction{content}}}' -f id=<node-id> -f c=THUMBS_UP`; `removeReaction` reverses it
- `createDiscussion` has no poll field, so polls can't be created through the API. Voting on an existing poll is `addDiscussionPollVote`
- Re-fetch a comment body to verify what landed, since `gh discussion view` has no single-comment `--json body`: `gh api graphql -f query='query($id:ID!){node(id:$id){... on DiscussionComment{body}}}' -f id=<comment-node-id> --jq .data.node.body`. For the opening post, `gh discussion view <n> --json body --jq .body` is enough

The same `-f`/`-F` trap from `Writing text safely` applies to every mutation above: the body variable must go through `-F b=@body.md`, a `-f b=@body.md` posts the literal string `@body.md` and exits `0`.
