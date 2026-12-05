// Regenerates the token badges and Token budget table in README.md.
// Counts use o200k_base because Claude's tokenizer isn't public, so they're estimates.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { countTokens } from "gpt-tokenizer/encoding/o200k_base";

const PRIMARY_SKILL = "lowly-writing-framework";
const read = (filePath) => readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");

const skillNames = readdirSync("skills", { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join("skills", d.name, "SKILL.md")))
  .map((d) => d.name)
  .sort((a, b) => (a === PRIMARY_SKILL ? -1 : b === PRIMARY_SKILL ? 1 : a.localeCompare(b)));

const measureSkill = (name) => {
  const skillDir = join("skills", name);
  const skill = read(join(skillDir, "SKILL.md"));
  const match = skill.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${join(skillDir, "SKILL.md")} has no YAML frontmatter`);
  const [, frontmatter, body] = match;

  const refsDir = join(skillDir, "references");
  const refs = existsSync(refsDir)
    ? readdirSync(refsDir)
        .filter((f) => f.endsWith(".md"))
        .reduce((sum, f) => sum + countTokens(read(join(refsDir, f))), 0)
    : 0;

  return {
    name,
    alwaysLoaded: countTokens(frontmatter),
    onActivation: countTokens(body),
    onDemand: refs,
  };
};

const measured = skillNames.map(measureSkill);
const primary = measured.find((s) => s.name === PRIMARY_SKILL) ?? measured[0];

const short = (n) => (n < 1000 ? `~${Math.round(n / 10) * 10}` : `~${Math.round(n / 1000)}k`);
const long = (n) =>
  n === 0
    ? "0"
    : `~${(n < 1000 ? Math.round(n / 10) * 10 : Math.round(n / 100) * 100).toLocaleString("en-US")}`;

const badgeTiers = [
  { label: "always loaded", tokens: primary.alwaysLoaded },
  { label: "on activation", tokens: primary.onActivation },
  { label: "on demand", tokens: primary.onDemand, prefix: "up to " },
];

const badges = badgeTiers
  .map(({ label, tokens, prefix = "" }) => {
    const message = `${prefix}${short(tokens)} tokens`;
    const url = `https://img.shields.io/badge/${encodeURIComponent(label)}-${encodeURIComponent(message)}-informational`;
    return `[![${label}: ${message}](${url})](#token-budget)`;
  })
  .join(" ");

const table = [
  "| Skill | Always loaded (`SKILL.md` frontmatter) | On activation (`SKILL.md` body) | On demand (`references/`) |",
  "|---|---|---|---|",
  ...measured.map(
    ({ name, alwaysLoaded, onActivation, onDemand }) =>
      `| \`${name}\` | ${long(alwaysLoaded)} | ${long(onActivation)} | ${long(onDemand)} |`,
  ),
].join("\n");

const replaceBlock = (text, name, content) => {
  const re = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(text)) throw new Error(`README.md is missing the ${name} markers`);
  return text.replace(re, `$1\n${content}\n$2`);
};

let readme = read("README.md");
readme = replaceBlock(readme, "token-badges", badges);
readme = replaceBlock(readme, "token-table", table);
writeFileSync("README.md", readme);

for (const { name, alwaysLoaded, onActivation, onDemand } of measured) {
  console.log(`${name}: always loaded=${alwaysLoaded}, on activation=${onActivation}, on demand=${onDemand}`);
}
