/** Issue-level evaluation. Only the prediction adapter sees document text. */
export const categories = {
  scope: "判断基準と適用範囲", inference: "事実からの推論",
  response: "主張への応答", grounding: "根拠の明示", conflict: "記述の矛盾"
};
export const sourceTypes = {pair: "審級別の判決原文", recap: "上級審が記した原審理由", control: "本文内の対照"};
export const verdicts = {TP: "検出", FP: "誤検出", FN: "見落とし", TN: "正しく指摘なし"};

export function jsonLines(text) {
  return text.trim().split(/\r?\n/).filter(line => line.trim()).map((line, i) => {
    try { return JSON.parse(line); }
    catch { throw Error("JSONL の " + (i + 1) + " 行目を読めません。"); }
  });
}

export function indexById(records, label) {
  const indexed = new Map();
  for (const row of records) {
    if (!row || typeof row.id !== "string" || indexed.has(row.id)) throw Error(label + " ID が不正または重複しています。");
    indexed.set(row.id, row);
  }
  return indexed;
}

export function validateReference(manifest, reference) {
  const ids = indexById(manifest, "入力"), labels = indexById(reference.items, "ラベル");
  if (ids.size !== labels.size) throw Error("入力とラベルの件数が一致しません。");
  const splitByFamily = new Map();
  for (const [id, item] of labels) {
    const input = ids.get(id);
    if (!input || !Array.isArray(input.passages) || !input.passages.length) throw Error("入力がありません " + id);
    const passages = indexById(input.passages, "段落");
    if (typeof item.positive !== "boolean" || !Object.hasOwn(categories, item.category) ||
        !Object.hasOwn(sourceTypes, item.sourceType) || !["dev", "eval"].includes(item.split) ||
        !Object.hasOwn(reference.families, item.family) || !item.reference?.length || !item.rationale ||
        !Array.isArray(item.focus) || !item.focus.length || item.focus.some(p => !passages.has(p))) {
      throw Error("参照ラベルが不正です " + id);
    }
    if (splitByFamily.has(item.family) && splitByFamily.get(item.family) !== item.split) {
      throw Error("同一事件が複数の分割にあります " + item.family);
    }
    splitByFamily.set(item.family, item.split);
  }
}

function outcome(positive, flagged) {
  if (positive) return flagged ? "TP" : "FN";
  return flagged ? "FP" : "TN";
}

export function metrics(rows, key = "outcome") {
  const counts = {TP: 0, FP: 0, FN: 0, TN: 0};
  for (const row of rows) {
    if (!Object.hasOwn(counts, row[key])) throw Error("不明な採点結果");
    counts[row[key]]++;
  }
  const {TP, FP, FN, TN} = counts;
  const ratio = (a, b) => b === 0 ? null : a / b;
  return {n: rows.length, ...counts, precision: ratio(TP, TP + FP), recall: ratio(TP, TP + FN),
    f1: ratio(2 * TP, 2 * TP + FP + FN), falsePositiveRate: ratio(FP, FP + TN)};
}

export function score(manifest, reference, predictions) {
  validateReference(manifest, reference);
  const answers = indexById(predictions, "予測");
  if (answers.size !== manifest.length) throw Error("全項目に予測が必要です。指摘ゼロは findings: [] としてください。");
  const inputs = indexById(manifest, "入力");
  const rows = reference.items.map(item => {
    const record = answers.get(item.id);
    const validIds = new Set(inputs.get(item.id).passages.map(p => p.id));
    if (!record || !Array.isArray(record.findings)) throw Error("予測が不正です " + item.id);
    for (const f of record.findings) {
      if (!f || !validIds.has(f.primary) || !Object.hasOwn(categories, f.category) ||
          typeof f.title !== "string" || !f.title.trim()) throw Error("予測の位置・分類・説明が不正です " + item.id);
    }
    const target = record.findings.filter(f => item.focus.includes(f.primary));
    return {...item, findings: record.findings,
      outcome: outcome(item.positive, target.length > 0),
      typedOutcome: outcome(item.positive, target.some(f => f.category === item.category)),
      onTarget: target.length, outsideTarget: record.findings.length - target.length};
  });
  const subsets = {
    all: rows, appellate: rows.filter(r => r.sourceType !== "control"),
    control: rows.filter(r => r.sourceType === "control"),
    pair: rows.filter(r => r.sourceType === "pair"), recap: rows.filter(r => r.sourceType === "recap"),
    dev: rows.filter(r => r.split === "dev"), eval: rows.filter(r => r.split === "eval"),
    appellateDev: rows.filter(r => r.sourceType !== "control" && r.split === "dev"),
    appellateEval: rows.filter(r => r.sourceType !== "control" && r.split === "eval")
  };
  const summary = Object.fromEntries(Object.entries(subsets).map(([k, v]) =>
    [k, {triage: metrics(v), typed: metrics(v, "typedOutcome")}]));
  return {version: reference.version, summary, rows};
}

export function percent(number) {
  return number === null ? "—" : (number * 100).toFixed(1) + "%";
}

