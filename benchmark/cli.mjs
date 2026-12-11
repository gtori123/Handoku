import {readFileSync, writeFileSync, existsSync, mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join, resolve} from "node:path";
import {digest, predict, validateBlind} from "./run.mjs";
import {jsonLines, percent, score} from "./score.mjs";
import {makeCsv, makePage, makePublicReport} from "./report.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const bench = join(root, "benchmark"), data = join(bench, "data");
const read = path => readFileSync(path, "utf8");
const readData = file => JSON.parse(read(join(data, file)));
const lines = rows => rows.map(r => JSON.stringify(r)).join("\n") + "\n";
const saved = join(data, "baseline.jsonl");
const baselineMeta = join(data, "baseline-meta.json");

function summarize({summary}) {
  for (const [key, label] of [["appellate", "上級審照合"], ["control", "本文内対照"], ["all", "全項目"], ["appellateEval", "評価分割の上級審照合"]]) {
    const m = summary[key].triage;
    console.log(label + "  n=" + m.n + "  TP=" + m.TP + "  FP=" + m.FP + "  FN=" + m.FN +
      "  TN=" + m.TN + "  precision=" + percent(m.precision) + "  recall=" + percent(m.recall) + "  F1=" + percent(m.f1));
  }
}

function main([command = "run", path, ...extra]) {
  if (!["run","replay","score","report","verify"].includes(command) || extra.length ||
      (path && !["run","score"].includes(command)) || (command === "score" && !path)) {
    throw Error("Usage: node benchmark/cli.mjs run [predictions.jsonl] | replay | score predictions.jsonl | report | verify");
  }
  const manifest = readData("passages.json");
  let predictions;
  if (["replay","score","verify"].includes(command)) {
    predictions = jsonLines(read(command === "score" ? resolve(path) : saved));
  } else {
    const blindFile = join(bench, ".cache", "inputs.jsonl");
    if (!existsSync(blindFile)) throw Error("Restore the court passages first: python benchmark/prepare.py");
    const blind = jsonLines(read(blindFile));
    validateBlind(manifest, blind);
    predictions = blind.map(predict);
    if (command === "run" && path) writeFileSync(resolve(path), lines(predictions), {flag: "wx"});
  }
  const reference = readData("reference.json");
  const result = score(manifest, reference, predictions);
  summarize(result);
  if (command !== "report" && command !== "verify") return;

  const engineFiles = ["dist/audit.mjs","dist/logic.mjs","benchmark/run.mjs","benchmark/score.mjs"];
  const sourceFiles = ["benchmark/data/passages.json","benchmark/data/reference.json","benchmark/data/sources.json"];
  const hashes = files => Object.fromEntries(files.map(p => [p, digest(readFileSync(join(root, p)))]));
  const meta = {engine: "Handoku deterministic rules", engineVersion: "1.0.0", dataVersion: reference.version,
    engineFiles: hashes(engineFiles), dataFiles: hashes(sourceFiles), predictionSha256: digest(lines(predictions))};
  const publicReport = makePublicReport(result, manifest, reference.families, readData("sources.json"), meta);
  const outputs = new Map([
    [saved, lines(predictions)], [baselineMeta, JSON.stringify(meta, null, 2) + "\n"],
    [join(root,"dist","benchmark-results.json"), JSON.stringify(publicReport, null, 2) + "\n"],
    [join(root,"dist","downloads","handoku-benchmark.csv"), makeCsv(publicReport)],
    [join(root,"dist","benchmark.html"), makePage(publicReport)]
  ]);
  if (command === "report") mkdirSync(join(root, "dist", "downloads"), {recursive:true});
  for (const [file, contents] of outputs) {
    if (command === "verify") {
      if (read(file) !== contents) throw Error("Snapshot differs: " + file);
    } else writeFileSync(file, contents);
  }
  console.log(command === "verify" ? "All published outputs match the frozen predictions, inputs and engine fingerprints." : "Wrote the baseline and report files.");
}
try { main(process.argv.slice(2)); }
catch (e) { console.error(e.message); process.exitCode = 1; }

