import {createHash} from "node:crypto";
import {audit, parseDocument} from "../dist/audit.mjs";
import {indexById} from "./score.mjs";

export const digest = data => createHash("sha256").update(data).digest("hex");
const category = {formal: "inference", conflict: "conflict", evidence: "grounding", reply: "response"};

/** Verify that the independent blind input was restored from the released anchors. */
export function validateBlind(manifest, records) {
  const cases = indexById(records, "本文");
  if (cases.size !== manifest.length) throw Error("本文の件数が異なります。");
  for (const input of manifest) {
    const row = cases.get(input.id);
    if (!row || !Array.isArray(row.passages) || row.passages.length !== input.passages.length) {
      throw Error("本文の構成が異なります " + input.id);
    }
    for (const [i, p] of input.passages.entries()) {
      const item = row.passages[i];
      if (!item || item.id !== p.id || item.role !== p.role || typeof item.text !== "string" ||
          digest(item.text) !== p.sha256) throw Error("本文・発言主体が一致しません " + input.id + "/" + p.id);
    }
  }
}

export function predict(input) {
  const text = input.passages.map(p => p.text).join("\f");
  const sentences = parseDocument(text);
  const overrides = {}, source = new Map();
  for (const s of sentences) {
    const p = input.passages[s.page - 1];
    overrides[s.id] = p.role;
    source.set(s.id, p.id);
  }
  if (new Set(source.values()).size !== input.passages.length) throw Error("本文を解析できない段落があります " + input.id);
  const result = audit(text, overrides);
  const findings = result.findings.map(f => {
    if (!Object.hasOwn(category, f.type)) throw Error("未対応の指摘分類 " + f.type);
    return {primary: source.get(f.primary), category: category[f.type], title: f.title};
  });
  return {id: input.id, findings};
}

