import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { parseCsv, precheck, normalizeCep, normalizeAddress, ufForCep } from "../src/precheck.mjs";

const load = (n) => parseCsv(readFileSync(new URL(`../examples/${n}`, import.meta.url), "utf8"));
const byRule = (res, rule) => res.findings.filter((f) => f.rule === rule);

test("parseCsv handles quoted commas, CRLF and blank lines", () => {
  const rows = parseCsv('id,address\r\n1,"Rua A, 10"\r\n\r\n2,"a ""b"""\r\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].address, "Rua A, 10");
  assert.equal(rows[1].address, 'a "b"');
  assert.equal(rows[1]._line, 4);
});

test("normalizeCep accepts dashed and plain, rejects short", () => {
  assert.equal(normalizeCep("20040-008"), "20040008");
  assert.equal(normalizeCep("20040008"), "20040008");
  assert.equal(normalizeCep("6082-020"), null);
});

test("normalizeAddress folds accents, abbreviations and commas", () => {
  assert.equal(normalizeAddress("Av. Rio Branco, 1"), normalizeAddress("Avenida Rio Branco 1"));
  assert.equal(normalizeAddress("R. da Consolação, 2000"), "rua da consolacao 2000");
});

test("ufForCep maps known ranges and DF/GO split", () => {
  assert.equal(ufForCep("20040008"), "RJ");
  assert.equal(ufForCep("01302001"), "SP");
  assert.equal(ufForCep("70747010"), "DF");
  assert.equal(ufForCep("72850000"), "GO");
  assert.equal(ufForCep("00000000"), null);
});

test("example file: every planted problem is found", () => {
  const res = precheck(load("addresses.csv"));
  assert.deepEqual(byRule(res, "cep_uf_mismatch").map((f) => f.line), [6]);
  assert.deepEqual(byRule(res, "invalid_uf").map((f) => f.line), [8]);
  assert.deepEqual(byRule(res, "missing_field").map((f) => f.line), [9]);
  assert.deepEqual(byRule(res, "invalid_cep").map((f) => f.line), [10]);
  assert.deepEqual(byRule(res, "no_number").map((f) => f.line), [7]);
  assert.deepEqual(byRule(res, "duplicate").map((f) => f.line).sort(), [3, 5]);
});

test("example file: stats add up", () => {
  const { stats } = precheck(load("addresses.csv"));
  assert.equal(stats.rows, 10);
  assert.equal(stats.rowsWithErrors, 4);
  assert.equal(stats.uniqueGeocodable, 4);
  assert.equal(stats.callsSaved, 6);
});

test("rows with errors are never counted as geocodable or duplicate", () => {
  const rows = parseCsv("id,address,city,uf,cep\n1,Rua A 1,X,SP,\n2,Rua A 1,X,ZZ,\n");
  const res = precheck(rows);
  assert.equal(res.stats.uniqueGeocodable, 1);
  assert.equal(byRule(res, "duplicate").length, 0);
});

test("clean file has no findings", () => {
  assert.deepEqual(precheck(load("clean.csv")).findings, []);
});

test("cli exit codes", () => {
  const cli = new URL("../src/cli.mjs", import.meta.url).pathname;
  const ex = (n) => new URL(`../examples/${n}`, import.meta.url).pathname;
  assert.equal(spawnSync("node", [cli, ex("clean.csv")]).status, 0);
  const bad = spawnSync("node", [cli, "--json", ex("addresses.csv")]);
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout)[0].stats.rows, 10);
  assert.equal(spawnSync("node", [cli]).status, 2);
});
