# Banned phrases

Loaded from `SKILL.md` when running a final self-check, or whenever a phrase below appears mid-draft. This file targets the AI-specific vintage that has crept into PR prose since 2023; general business clichés are a phrasing-taste call and belong to whatever voice-pack skill is layered on top.

The test: would a senior engineer write this phrase in a Slack message to a colleague? If not, cut it or say the specific thing. A hit is a phrase of one of these shapes, not only the examples listed. A word inside an identifier or quoted error string isn't a hit.

## Shapes

- **Unmeasured quality or impact claim.** Replace it with the measured fact: "robust" becomes "retries on 429, 503, and connection reset"; "significantly faster" becomes "cut cold-start from 8 s to 1.2 s". Examples: seamless, robust, powerful, intuitive, efficient, scalable, flexible, comprehensive, significant, notable, key (as in "key change"), impact (as a verb), mission-critical, innovative, cutting-edge, state-of-the-art, holistic, synergy, actionable
- **Inflated verb.** Use the plain verb or name the action, one word per meaning per ASD-STE100: "uses", "routes", "checks", "requires". For "ensure", say what breaks if the condition fails. Examples: leverage, utilize, facilitate, ensure, streamline, enhance, empower, delve into, in order to, as per
- **Opener or closer that adds no information.** Delete it and start at the subject. Examples: Additionally, Furthermore, Moreover, Notably, Importantly, Ultimately, Overall, In summary, In a nutshell, First and foremost, Needless to say, It is worth noting that, Note that (use `> [!NOTE]` only for a real callout)
- **Hedge or soft launch.** State what the change does, and name any gap under Testing. Examples: aims to, intended to, hopefully, going forward, moving forward
- **Chat or email register.** Delete it, the review thread is the channel. Examples: feel free to, don't hesitate to, let me know if you have any questions, happy to, excited to, take a look at (say "see" or link), make sure to (say "run X before merging")
- **Idiom or stock phrase standing in for the mechanism.** Say the mechanism. Examples: under the hood, at its core, ecosystem (say codebase, repo, or the actual set), belt-and-suspenders (name the two safeguards and the failure each catches that the other doesn't, or drop one)
