#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseCsv, precheck, formatReport } from "./precheck.mjs";

const args = process.argv.slice(2);
const json = args.includes("--json");
const files = args.filter((a) => !a.startsWith("--"));
if (files.length === 0) {
  console.error("usage: address-precheck [--json] addresses.csv [more.csv]");
  process.exit(2);
}
let errors = 0;
const all = [];
for (const file of files) {
  const result = precheck(parseCsv(readFileSync(file, "utf8")));
  errors += result.findings.filter((f) => f.level === "error").length;
  if (json) all.push({ file, ...result });
  else process.stdout.write(formatReport(file, result));
}
if (json) console.log(JSON.stringify(all, null, 2));
process.exit(errors > 0 ? 1 : 0);
