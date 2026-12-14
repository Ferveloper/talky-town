#!/usr/bin/env node
// Prints a Markdown table with each package's v8 coverage (reads coverage/coverage-summary.json).
// In CI: node scripts/coverage-summary.mjs >> "$GITHUB_STEP_SUMMARY"
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packages = ["apps/api", "apps/web", "packages/shared", "packages/ai-core"];
const metrics = ["lines", "statements", "functions", "branches"];
const cell = (metric) => `${metric.pct}% (${metric.covered}/${metric.total})`;

const lines = [
  "## Test coverage",
  "",
  `| Package | ${metrics.map((m) => m[0].toUpperCase() + m.slice(1)).join(" | ")} |`,
  `| --- | ${metrics.map(() => "---").join(" | ")} |`,
];
let missing = 0;
for (const pkg of packages) {
  const file = join(root, pkg, "coverage", "coverage-summary.json");
  if (!existsSync(file)) {
    missing += 1;
    lines.push(`| ${pkg} | ${metrics.map(() => "n/a").join(" | ")} |`);
    continue;
  }
  const { total } = JSON.parse(readFileSync(file, "utf8"));
  lines.push(`| ${pkg} | ${metrics.map((m) => cell(total[m])).join(" | ")} |`);
}
console.log(lines.join("\n"));
if (missing > 0) {
  console.error(`coverage-summary: ${missing} package(s) without coverage-summary.json`);
  process.exitCode = 1;
}
