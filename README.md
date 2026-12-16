<img src="assets/hero.svg" alt="lowly-writing-framework: structure for PRs, issues, reviews, and docs" width="100%">

# lowly-writing-framework

<!-- token-badges:start -->
[![always loaded: ~150 tokens](https://img.shields.io/badge/always%20loaded-~150%20tokens-informational)](#token-budget) [![on activation: ~4k tokens](https://img.shields.io/badge/on%20activation-~4k%20tokens-informational)](#token-budget) [![on demand: up to ~38k tokens](https://img.shields.io/badge/on%20demand-up%20to%20~38k%20tokens-informational)](#token-budget)
<!-- token-badges:end -->

An [Agent Skills](https://agentskills.io/) repository for developer writing and impersonal tool output. It ships two independent skills under `skills/`:

- `lowly-writing-framework`: structural rules for PR and issue bodies, PR and issue artifacts, discussions, review comments, docs, code comments, and requirements. It decides what an artifact contains and where each piece sits
- `yeet-yeerk`: strips the human persona from AI responses (first-person pronouns, feelings, apologies, conversational filler) so output reads like tool output. See [docs/yeet-yeerk.md](docs/yeet-yeerk.md) for the rationale, examples, and evals

## Contents

- [What you get](#what-you-get)
- [Install and update](#install-and-update)
- [Configuration](#configuration)
- [Layout](#layout)
- [Token budget](#token-budget)
- [Versioning](#versioning)
- [Further docs](#further-docs)

## What you get

For `lowly-writing-framework`, a template gives a PR its headings. It can't make what sits under them worth reading, so the skill leaves your templates alone and works on the part they can't:

- Every artifact opens with why it exists, then the least a reader needs to act. Breaking changes, risks, and migration steps are never trimmed, whatever the length target
- A `## Testing` section names what CI doesn't cover and flags the real gaps. Closing keywords are verified against the API instead of assumed to have linked
- Conventional Comments labels say what blocks and what doesn't, and few-line fixes ship as one-click suggested edits
- Issue references that autolink, permalinks that expand into code previews, and Mermaid diagrams that avoid the constructs GitHub fails to render
- A closing pass of greps catches the slips proofreading misses, and a `gh` guide covers posting without mangling the text
- Your template, title style, labels, and commit format win, and tone belongs to a separately installed voice-pack skill. The rules constrain structure and honesty, so different repos get different-looking artifacts with the same bones

Same change, no PR template in the repo:

```markdown
Updated config.py, client.py, and test_client.py. Changed the timeout. All tests pass.
```

```markdown
Raises the default HTTP timeout from 5s to 30s, fixing acme/sdk#77.

## Why
Slow regions hit the 5s limit and surfaced as `ReadTimeout`. The default lives in `sdk/config.py` because `sdk/generated/client.py` is regenerated on every release.

## Testing
CI runs the existing unit suite on every push; no manual steps.

<!--:robot:-->
```

The skill governs the writing, never the change: the diff, the commit history, and the scope stay yours. AI-authored PR bodies and review comments carry a `<!--:robot:-->` watermark. Pairing with a voice pack is covered in [docs/how-to.md](docs/how-to.md#pair-with-a-voice-pack-skill), and why the two are separate skills in [docs/explanation.md](docs/explanation.md).

A voice pack co-activates only when its `description` frontmatter lists the same artifacts and tool calls as this skill's, so a change to that `description` is a breaking release; see [Versioning](#versioning).

## Install and update

Install every skill in this repository with the [Skills CLI](https://github.com/vercel-labs/skills), or pick one skill with `--skill` or `gh skill install`:

```sh
# Install all skills
npx skills add lowlysre/lowly-writing-framework -g

# Install one skill
npx skills add lowlysre/lowly-writing-framework --skill lowly-writing-framework -g
npx skills add lowlysre/lowly-writing-framework --skill yeet-yeerk -g

gh skill install lowlysre/lowly-writing-framework lowly-writing-framework --scope user
gh skill install lowlysre/lowly-writing-framework yeet-yeerk --scope user
```

`-g` and `--scope user` install into your user directory so the skill loads in every project. Drop them to install into the current project only.

To update:

```sh
npx skills update lowly-writing-framework
npx skills update yeet-yeerk
gh skill update lowly-writing-framework
gh skill update yeet-yeerk
```

Either CLI deletes and recreates the skill directory on update, so don't keep local edits inside it. Fork the repo instead.

### Plugin with an activation reminder

[lowly-writing-framework-plugin](https://github.com/lowlysre/lowly-writing-framework-plugin) bundles this skill and adds a hook that reminds the agent to load it before a GitHub write. It targets Claude Code, Copilot CLI, and Codex CLI. To install on Claude Code or Copilot CLI:

```
/plugin marketplace add lowlysre/lowly-writing-framework-plugin
/plugin install lowly-writing-framework@lowly-writing-framework
```

> [!IMPORTANT]
> Install the plugin or the skill, not both. Both register the skill, and the agent then sees it twice.

Codex CLI and Windows setup are covered in the [plugin README](https://github.com/lowlysre/lowly-writing-framework-plugin#install).

## Configuration

The skill's body length ceiling is 3,000 characters. Set the `LOWLY_WRITING_BODY_LENGTH_CEILING` environment variable to a number of characters to change it for the `gh` length gate in `skills/lowly-writing-framework/references/gh-cli.md`:

```powershell
$env:LOWLY_WRITING_BODY_LENGTH_CEILING = 4000
```

```bash
export LOWLY_WRITING_BODY_LENGTH_CEILING=4000
```

## Layout

Each skill lives in its own subdirectory under `skills/`, the path both `npx skills` and `gh skill` discover:

- `skills/lowly-writing-framework/`: `SKILL.md` is the always-loaded entry point (scope, formatting mechanics, the never-trim list, and a routing table) backed by on-demand files under `references/`
- `skills/yeet-yeerk/`: a single-file `SKILL.md` for impersonal tool output

[AGENTS.md](AGENTS.md) describes each file. Evaluation scenarios live under `evals/`, one [Vally](https://microsoft.github.io/vally/) `eval.yaml` per scenario directory, and the tutorial, how-to guides, explanation, and `yeet-yeerk` overview live under `docs/`.

## Token budget

The badges at the top track `lowly-writing-framework` across the three loading tiers in the [Agent Skills spec](https://agentskills.io/specification#progressive-disclosure), which recommends "< 5000 tokens" for a `SKILL.md` body. The table covers every skill under `skills/`:

<!-- token-table:start -->
| Skill | Always loaded (`SKILL.md` frontmatter) | On activation (`SKILL.md` body) | On demand (`references/`) |
|---|---|---|---|
| `lowly-writing-framework` | ~150 | ~4,400 | ~38,100 |
| `yeet-yeerk` | ~70 | ~360 | 0 |
<!-- token-table:end -->

The on-demand figure is a ceiling. `skills/lowly-writing-framework/SKILL.md` routes each artifact to one or two reference files, so a typical activation reads a small slice of it.

Counts use the `o200k_base` encoding from [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer). Claude's tokenizer isn't public, so treat them as estimates. The badges are static shields.io images; `npm run tokens` rewrites them and this table between their comment markers for every skill under `skills/`, per the Workflow section in `AGENTS.md`.

## Versioning

Tagged with git tags in semver form (`v1.0.0`). A change to `lowly-writing-framework`'s `SKILL.md` `description` frontmatter is a major/breaking release: it's the line a voice-pack skill copies verbatim to co-activate, so a diff there means every voice pack needs to update its own copy to keep matching. A structural rule change inside `SKILL.md`'s body or any `references/*.md` file is minor or patch, it doesn't require a voice pack to change anything.

## Further docs

The docs under `docs/` follow [Diátaxis](https://diataxis.fr/), one file per kind of question, plus per-skill reference pages:

- Learning: [docs/tutorial.md](docs/tutorial.md) walks through drafting a first PR body
- Doing: [docs/how-to.md](docs/how-to.md) pairs a voice pack and runs the self-check by hand
- Understanding: [docs/explanation.md](docs/explanation.md) explains the framework/voice split and the frameworks the rules enforce
- `yeet-yeerk`: [docs/yeet-yeerk.md](docs/yeet-yeerk.md) covers the rationale, examples, install commands, and evals for `skills/yeet-yeerk/`
