// address-precheck: checks a CSV of Brazilian addresses before they go to a geocoding API.
// No dependencies. Offline.

export const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

// Approximate first-5-digit CEP ranges per state (from memory of the public Correios ranges, not checked against the official table).
const CEP_RANGES = [
  ["SP", 1000, 19999], ["RJ", 20000, 28999], ["ES", 29000, 29999], ["MG", 30000, 39999],
  ["BA", 40000, 48999], ["SE", 49000, 49999], ["PE", 50000, 56999], ["AL", 57000, 57999],
  ["PB", 58000, 58999], ["RN", 59000, 59999], ["CE", 60000, 63999], ["PI", 64000, 64999],
  ["MA", 65000, 65999], ["PA", 66000, 68899], ["AP", 68900, 68999], ["AM", 69000, 69299],
  ["RR", 69300, 69399], ["AM", 69400, 69899], ["AC", 69900, 69999], ["DF", 70000, 72799],
  ["GO", 72800, 72999], ["DF", 73000, 73699], ["GO", 73700, 76799], ["RO", 76800, 76999],
  ["TO", 77000, 77999], ["MT", 78000, 78899], ["MS", 79000, 79999], ["PR", 80000, 87999],
  ["SC", 88000, 89999], ["RS", 90000, 99999],
];

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false, line = 1, start = 1;
  const endRow = () => {
    row.push(cell); cell = "";
    if (row.some((x) => x.trim() !== "")) rows.push({ cells: row, line: start });
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\r" && text[i + 1] === "\n") continue; // CRLF: handle at the \n
    if (c === "\n" || c === "\r") line++;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      endRow(); start = line;
    } else cell += c;
  }
  endRow();
  if (rows.length === 0) return [];
  const header = rows[0].cells.map((h) => h.trim().toLowerCase());
  return rows.slice(1).map((r) => {
    const o = { _line: r.line };
    header.forEach((h, j) => (o[h] = (r.cells[j] ?? "").trim()));
    return o;
  });
}

export function normalizeCep(cep) {
  const digits = String(cep ?? "").replace(/[\s.-]/g, "");
  return /^\d{8}$/.test(digits) ? digits : null;
}

export function ufForCep(cep8) {
  const n = Number(cep8.slice(0, 5));
  const hit = CEP_RANGES.find(([, lo, hi]) => n >= lo && n <= hi);
  return hit ? hit[0] : null;
}

const ABBREV = [[/\br\b\.?/g, "rua"], [/\bav\b\.?/g, "avenida"], [/\bpc\b\.?/g, "praca"], [/\btrav\b\.?/g, "travessa"], [/\bal\b\.?/g, "alameda"], [/\best\b\.?/g, "estrada"]];

export function normalizeAddress(s) {
  let t = String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  t = t.replace(/[,;]/g, " ");
  for (const [re, full] of ABBREV) t = t.replace(re, full);
  return t.replace(/[^a-z0-9/ ]/g, " ").replace(/\s+/g, " ").trim();
}

export function precheck(rows) {
  const findings = [];
  const seen = new Map();
  let valid = 0;
  for (const r of rows) {
    const add = (rule, message, level = "error") => findings.push({ line: r._line, id: r.id ?? "", rule, level, message });
    let ok = true;
    for (const f of ["address", "city", "uf"]) {
      if (!r[f]) { add("missing_field", `empty "${f}"`); ok = false; }
    }
    const uf = (r.uf ?? "").toUpperCase();
    if (r.uf && !UFS.includes(uf)) { add("invalid_uf", `"${r.uf}" is not a Brazilian state code`); ok = false; }
    if (r.cep) {
      const cep = normalizeCep(r.cep);
      if (!cep) { add("invalid_cep", `"${r.cep}" is not an 8-digit CEP`); ok = false; }
      else {
        const expected = ufForCep(cep);
        if (expected && UFS.includes(uf) && expected !== uf) {
          add("cep_uf_mismatch", `CEP ${cep} belongs to ${expected}, row says ${uf}`);
          ok = false;
        }
      }
    }
    if (r.address && !/\d/.test(r.address)) add("no_number", "no street number: geocoder will return the street, not the building", "warning");
    if (ok) {
      const key = [normalizeAddress(r.address), normalizeAddress(r.city), uf].join("|");
      if (seen.has(key)) add("duplicate", `same place as line ${seen.get(key)}: one API call is enough`, "warning");
      else { seen.set(key, r._line); valid++; }
    }
  }
  const errorLines = new Set(findings.filter((f) => f.level === "error").map((f) => f.line));
  return {
    findings,
    stats: { rows: rows.length, rowsWithErrors: errorLines.size, uniqueGeocodable: valid, callsSaved: rows.length - valid },
  };
}

export function formatReport(file, { findings, stats }) {
  const out = [
    `# ${file}`,
    `${stats.rows} rows, ${stats.rowsWithErrors} with errors, ${findings.length} finding(s)`,
    `Geocoding calls needed: ${stats.uniqueGeocodable} of ${stats.rows} (${stats.callsSaved} avoided)`,
  ];
  for (const f of findings) out.push(`- line ${f.line} [${f.level}:${f.rule}] ${f.message}`);
  return out.join("\n") + "\n";
}
