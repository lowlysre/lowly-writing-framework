# Issue and pull request artifacts

Loaded from `SKILL.md` when creating or managing issue or pull request artifacts. Issue artifacts and pull request artifacts use separate APIs and different artifact models.

## API boundary

Artifact operations use GitHub's REST API. Do not send artifact writes to the [GitHub GraphQL endpoint](https://api.github.com/graphql): the public [REST API for issue artifacts](https://docs.github.com/en/rest/issues/artifacts) and [REST API for pull request artifacts](https://docs.github.com/en/rest/pulls/artifacts) expose no artifact-specific GraphQL mutation. GitHub GraphQL queries can resolve issue and pull request metadata, but they do not create, update, list, or delete artifacts.

GitHub [MCP Server artifact feature flags](https://github.com/github/github-mcp-server/blob/v2.3.0/docs/feature-flags.md) expose artifact operations through REST-backed tools:

- Issue artifacts require the `issue_artifacts` feature.
  - `issue_artifact_read` uses `method: list | get`.
  - `issue_artifact_write` uses `method: create | update | delete`.
- Pull request artifacts require the `pull_request_artifacts` feature.
  - `pull_request_artifact_read` uses `method: list`.
  - `pull_request_artifact_write` uses `method: upsert | delete`.

The Copilot app's issue artifact tools map to the same operations: `list_issue_artifacts`, `get_issue_artifact`, `create_issue_artifact`, `update_issue_artifact`, and `delete_issue_artifact`.

Use `Authorization: Bearer <TOKEN>`, `Accept: application/vnd.github+json`, and `X-GitHub-Api-Version: 2026-03-10` for direct REST calls. Pull request artifact operations require authentication. Issue artifact list and get calls can work without authentication for public repositories.

## Issue artifacts

An issue artifact is durable named content attached to an issue. Issue artifact numbers are scoped to that issue.

Supported types:

- `generic`: Markdown document for research, investigation notes, or general context.
- `plan`: Markdown implementation plan.
- `link`: Named HTTP(S) link to reference material.
- `embedded_html`: Self-contained HTML prototype or visualization.

Use the issue body for the stable problem or ask. Put implementation detail, research, or a proposed solution in an artifact when it should stay attached to the issue and evolve separately.

### REST operations

- List: `GET /repos/{owner}/{repo}/issues/{issue_number}/artifacts`
- Create: `POST /repos/{owner}/{repo}/issues/{issue_number}/artifacts`
- Get: `GET /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}`
- Update: `PATCH /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}`
- Delete: `DELETE /repos/{owner}/{repo}/issues/{issue_number}/artifacts/{artifact_number}`

REST creation requires `name` and `body`; `type` is optional and defaults to `generic`. REST update requires `name`, `body`, or both; omitted fields stay unchanged. The artifact type cannot change after creation.

REST creation defaults `type` to `generic` when omitted. The issue MCP `issue_artifact_write(method:create)` contract requires `type` explicitly, along with `name` and `body`.

Get returns the current artifact and paginated version history, newest first. Editing creates a new version. To restore an earlier version, use `gh issue artifact edit <issue> <artifact-number> --restore-version <version>`; the restored content becomes a new version.

Deletion is permanent and deletes the version history. Confirm the exact issue and artifact number before deletion. GitHub CLI requires confirmation unless `--yes` is supplied.

### Issue artifact CLI

GitHub CLI 2.103.0 or later provides [`gh issue artifact`](https://cli.github.com/manual/gh_issue_artifact) commands for `create`, `list`, `view`, `edit`, and `delete`. Use `--body-file` for Markdown or HTML content instead of putting a body in a shell string. Create an HTML artifact from a `.html` or `.htm` file, or set `--type embedded_html`. Attach referenced images or videos with `--attach`.

## Pull request artifacts

A pull request artifact is Markdown or HTML evidence attached to a pull request's **Artifacts** tab. Markdown artifacts can include images or videos. HTML artifacts can contain rendered, interactive content.

Use artifacts for demos, architecture diagrams, code tours, test or performance reports, visual comparisons, and code review summaries. Artifacts are evidence, not a replacement for the PR description. They can be associated with a full commit, so reviewers can identify which version of the change the evidence describes.

### REST operations

- List: `GET /repos/{owner}/{repo}/pulls/{pull_number}/artifacts`
- Get: `GET /repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}`
- Create or replace: `PUT /repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}`
- Update: `PATCH /repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}`
- Delete: `DELETE /repos/{owner}/{repo}/pulls/{pull_number}/artifacts/{identifier}`

The API requires authentication for every pull request artifact operation. `{identifier}` accepts an artifact number or name. A numeric identifier is a number, so names can only contain letters, numbers, combining marks, spaces, periods, hyphens, and underscores. Names start with a letter or number, end with a letter, number, or combining mark, and are at most 231 characters.

Identifier support is operation-specific:

- `GET` accepts only the positive, PR-scoped artifact number.
- `PUT` accepts only an exact name that is not all ASCII digits.
- `PATCH` and `DELETE` accept either the positive, PR-scoped artifact number or the authenticated caller's exact artifact name.
- Artifact IDs and display names are not mutation identifiers. The MCP tools use a lossless `name_key` for writes.

Supported types:

- `generic`: Markdown document.
- `embedded_html`: HTML source rendered in a restricted sandbox.

The type is immutable. Publish every HTML update with `type: embedded_html`; omitting the type updates an HTML artifact as generic and conflicts.
GitHub MCP Server v2.3.0 cannot set `type` on pull request upserts. Route HTML artifact creation and replacement to the REST API or `gh-pr-artifact` CLI, not to PR MCP upsert.

Publish requires a nonempty `body` and optionally accepts `type` and a full `commit_oid`. Publishing by name creates or replaces the authenticated caller's artifact with that name. Each update adds a version and requires a nonempty `body`, a full `commit_oid`, or both. Omitting `commit_oid` keeps the previous version's association. Associations cannot be cleared.

List defaults to artifacts for the PR's current head commit, with fallback to the newest version without a commit association. Use `commit_oid=current` for a moving head, `commit_oid=all` for retained versions regardless of association, or a full commit OID for stable selection. Get returns one page of retained versions newest first.

Before deletion, confirm the exact repository and PR number. REST deletion accepts a positive, PR-scoped artifact number or the caller's exact artifact name. GitHub MCP deletion addresses the artifact by exact name or `name_key` and requires explicit protocol confirmation. PR artifact deletion is also available through the CLI, but never delete silently.

### Pull request artifact MCP tools

For `pull_request_artifact_read`:

- `method: list` lists artifacts, bodies, and commit metadata for the selected commit.

For `pull_request_artifact_write`:

- `method: upsert` requires `body` and optionally accepts `commit_oid`. It creates or replaces a generic Markdown artifact at the exact name. GitHub MCP Server v2.3.0 addresses it by exactly one of `name` or lossless `name_key`; it does not accept an artifact number or sanitized display name. It cannot set `type`, so it cannot create or replace `embedded_html` artifacts. Route those operations to REST `PUT`/`PATCH` or the `gh-pr-artifact` CLI.
- `method: delete` requires exactly one of `name` or `name_key` and explicit form elicitation that confirms the exact repository, PR number, and artifact name under MCP protocol `2026-07-28` or later.

The v2.3.0 PR MCP contract has no separate get or update method. Use REST `GET` and `PATCH` for those operations. `name_key` comes from list or upsert results; pass it verbatim instead of guessing a sanitized display name. Artifact IDs and positive numbers are not MCP mutation identifiers. No endpoint-specific preview header is added.

### Pull request artifact CLI

Install the `gh-pr-artifact` extension with `gh extension install github/gh-pr-artifact`. Publish Markdown with `gh pr-artifact publish PULL-REQUEST-URL --name NAME --body-file report.md`; the report may reference screenshots or videos supplied with `--attach`. Publish HTML by passing the HTML file as a positional argument. Add `--commit COMMIT-OID` only when the evidence describes a commit other than the PR's current head.

## Writing artifact content

- Markdown artifacts use concise, durable content. Lead with the evidence and state what was checked, with concrete results or limitations.
- HTML artifacts use complete, self-contained HTML. GitHub opens an HTML artifact in Source view first and renders it in a restricted sandbox. Inspect untrusted source before preview. Do not include external dependencies or assume a preview can reach external services.
- Do not claim a report covers a commit unless the artifact's `commit_oid` or review confirms the association.
- Do not repeat the PR body or issue body in the artifact. Use the artifact for evidence, the plan, or the prototype that needs its own durable view.
- Run the finished-artifact self-check on Markdown before publishing. Apply present-tense prose to docs and code comments that an artifact links or discusses.
