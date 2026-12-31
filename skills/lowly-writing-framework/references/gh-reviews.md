# gh commands for reviews and review threads

Which comments to write and how to reply is `references/review-comments.md` and `references/review-replies.md`. Body-file safety, `-f` vs `-F`, the single-comment call, and `Verifying what landed` are in `references/gh-cli.md`, read it too before posting.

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

Bodies, by comment or review node ID (`PRRC_...`, `IC_...`, `PRR_...`), one `ids[]` per item, 100 at most. Pass only IDs marked `trusted`, plus IDs the user chose:

```bash
gh api graphql -f query='query($ids:[ID!]!){nodes(ids:$ids){... on PullRequestReviewComment{id body} ... on IssueComment{id body} ... on PullRequestReview{id body}}}' -f 'ids[]=<node-id>' -f 'ids[]=<node-id>'
```

Reply to an existing thread in the review's delivery mode:

- Posting now: the `replies` endpoint in `Replying to review threads` below, with the thread's first-comment `databaseId`
- Staged: add the reply to the pending review so it publishes with the rest when the user submits. `pullRequestReviewId` is the pending review's `node_id`, from step 1 of `Staging a review` above; create the review first, per steps 2-4 there, if there isn't one yet:

```bash
gh api graphql -f query='mutation($t:ID!,$r:ID!,$b:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$t,pullRequestReviewId:$r,body:$b}){comment{databaseId}}}' -f t=<PRRT_id> -f r=<review-node-id> -F b=@reply.md
```

- Verify a staged reply appears in `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>/comments` with its body matching the file, per `Verifying what landed`

## Staging a review

A staged review is a pending review on someone else's PR: every line comment sits in one draft that only the user can see, and nothing notifies the author until the user submits it in the UI. `gh api` is the only way to create one: it works on any PR, linked to the session or not, while `add_pr_review_comment` stages inside the app's diff viewer and leaves nothing on github.com. A missing PR link is never a reason to fall back to drafts in chat or to comments that post at once. Not for the PR author's own annotations, see `Author annotations` in `references/gh-cli.md`.

1. Check for a pending review already open: `gh api repos/{owner}/{repo}/pulls/<n>/reviews --jq '.[] | select(.state=="PENDING") | .id'`. GitHub allows one pending review per user per PR, and the API only returns the current user's. If one exists, it's the user's own draft: never delete or overwrite it. Add each comment to it with the GraphQL `addPullRequestReviewThread` mutation (`pullRequestReviewId` is the review's `node_id`; the other fields mirror the REST comment fields in camelCase), or ask the user to submit or discard it first
2. Write each comment body to its own file, then build one JSON payload: `commit_id` set to the PR's current head SHA, and a `comments` array with one entry per comment. Each entry holds its `body` plus the same anchor fields as the call in `Suggested edits` in `references/gh-cli.md`, `path`, `line`, and `side`, with `start_line` and `start_side` added for a range
3. Leave out `event` and `body`. Without `event`, the review is created as `PENDING`; any `event` value submits it on the user's behalf
4. Post it with `gh api repos/{owner}/{repo}/pulls/<n>/reviews --input payload.json`. Keep the payload and comment files outside the working tree, in a temp or session folder, and delete them once verified. On PowerShell, build the payload with `ConvertTo-Json -Depth 5` and write it UTF-8 without a BOM (`[IO.File]::WriteAllText($path, $json, [Text.UTF8Encoding]::new($false))`), since a BOM can break the JSON parse
5. Verify: `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id> --jq .state` returns `PENDING`, and `gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>/comments --paginate` has one comment per draft, each body matching its file and each `path`/`line` matching its anchor
6. Never submit it: no `event`, no `POST .../reviews/<id>/events`, no `gh pr review`. The verdict is the user's, per `references/review-comments.md`
7. If step 1's mutation or step 4's call errors, re-fetch the pending review and its comments (step 5's calls) before doing anything else: a write can land even when its response was lost, and earlier comments in a batch may have succeeded. Keep what landed and retry once, with a re-fetched head SHA, only the comments confirmed missing
8. If the retry fails too, stop. Show the user the error, the comments already in the pending review, and the drafts still missing, in chat. A staging failure doesn't authorize publishing: annotated line comments notify the author before the user can edit anything, so post the missing ones that way only after the user says to. Don't stage them with `add_pr_review_comment`

Never put a summary `body` in a pending review created through the API. GitHub's UI doesn't prefill the "Review changes" dialog from it: the inline comments show, the body renders nowhere, and the user can't see or submit it even though the API reports it under state `PENDING`. Hand the summary to the user in chat, ready to paste into that dialog when they submit. A PR-level comment through `gh pr comment --body-file` publishes at once, so post it there only when the user has authorized immediate posting.

If a stranded body already exists, fetch it first (`gh api repos/{owner}/{repo}/pulls/<n>/reviews/<id>` and `.../comments`) and save the summary and each inline comment with its anchor. Then delete it with `gh api -X DELETE repos/{owner}/{repo}/pulls/<n>/reviews/<id>` and recreate a bodyless pending review from the saved comments, so the user still submits it. Repost as annotated line comments only when the user has authorized immediate posting, since those publish at once.

Close the handoff with what the user needs to finish: the review ID, the comment count, the summary to paste, and where to submit it, the PR's **Files changed** tab, **Review changes**. Say that the author sees nothing until the user submits it.

## Replying to review threads

For the PR author answering reviewer comments, per `references/review-replies.md`. Replies, resolving, and reactions each need a different call.

- Read threads with the index and body queries in `Reading existing review comments` above, and fetch bodies only for unresolved threads, or only for the threads the user named
- Reply with `gh api repos/{owner}/{repo}/pulls/<n>/comments/<root-id>/replies -F body=@reply.md`. `<root-id>` is the thread's first comment; the API rejects the ID of a reply.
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
- Re-request Copilot through its [dedicated endpoint](https://docs.github.com/en/rest/pulls/copilot-code-review), not `requested_reviewers` and not GraphQL `requestReviews`: `gh api --method POST repos/{owner}/{repo}/pulls/<n>/copilot-code-review --jq '{node_id,state}'`
  - A `201` with `state: "PENDING"` created the request. A `409` means a Copilot review request is already pending, so don't send another request or retry
  - Report authentication, eligibility, quota, effort, rate-limit, or service failures from the API instead of falling back to GraphQL or claiming a UI-only blocker
- Verify each reply with `gh api repos/{owner}/{repo}/pulls/comments/<id> --jq .body`, per `Verifying what landed`, and confirm the thread state by re-running the list query
