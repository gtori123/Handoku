import {categories, percent, sourceTypes, verdicts} from "./score.mjs";

function locator(p, sources) {
  const s = sources[p.doc], first = p.from[0], last = p.to[0];
  return {doc: p.doc, pages: first === last ? String(first) : first + "–" + last,
    url: s.pdf + "#page=" + first, court: s.court, number: s.number, date: s.date,
    dateNote: s.dateNote || "", from: p.from, to: p.to, sha256: p.sha256};
}

export function makePublicReport(result, manifest, families, sources, meta) {
  const inputs = new Map(manifest.map(i => [i.id, i.passages]));
  const rows = result.rows.map(r => {
    const {reference, ...rest} = r;
    return {...rest, familyName: families[r.family], input: inputs.get(r.id).map(p =>
      ({id: p.id, role: p.role, ...locator(p, sources)})), references: reference.map(p => locator(p, sources))};
  });
  return {version: result.version, families: Object.keys(families).length, documents: Object.keys(sources).length,
    categories, sourceTypes, meta, summary: result.summary, rows};
}

export function makeCsv(report) {
  const cells = [["ID","事件群","分割","資料の種類","論点","参照分類","参照ラベル","対象段落","判定","分類一致判定","対象への指摘数","対象外指摘数","全指摘","採点理由","入力PDF","照合PDF"]];
  const links = src => [...new Set(src.map(p => p.url))].join(" | ");
  for (const r of report.rows) {
    cells.push([r.id,r.familyName,r.split,sourceTypes[r.sourceType],r.title,categories[r.category],
      r.positive ? "要確認" : "該当なし",r.focus.join(" / "),r.outcome,r.typedOutcome,r.onTarget,r.outsideTarget,
      r.findings.map(f => f.primary + " " + f.title).join(" | "),r.rationale,links(r.input),links(r.references)]);
  }
  const quote = s => '"' + String(s).replaceAll('"','""') + '"';
  return "\uFEFF" + cells.map(row => row.map(quote).join(",")).join("\r\n") + "\r\n";
}

const escapeHtml = s => String(s).replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const e = escapeHtml;

function sourceList(list, focus) {
  const seen = new Set();
  return list.map(p => {
    const prefix = p.id ? p.id + (focus.includes(p.id) ? "（採点対象）" : "") + " · " : "";
    const key = prefix + p.url + "|" + p.pages;
    if (seen.has(key)) return "";
    seen.add(key);
    const label = prefix + p.court + " " + p.number + " · PDF " + p.pages + "頁";
    return '<li><a href="' + e(p.url) + '">' + e(label) + '</a>' +
      (p.dateNote ? '<small>' + e(p.dateNote) + '</small>' : '') + '</li>';
  }).join("");
}

function itemHtml(r) {
  const alerts = r.findings.length ? r.findings.map(f =>
    '<li><b>' + e(f.primary) + '</b> ' + e(f.title) + (r.focus.includes(f.primary) ? '' : '（採点対象外）') + '</li>').join("")
    : "<li>指摘なし</li>";
  const source = r.sourceType === "recap" ? "監査入力（上級審が記した原審理由を含む）" : "監査入力";
  return '<details class="case-row" data-case data-outcome="' + e(r.outcome) + '" data-group="' + e(r.sourceType) + '" data-split="' + e(r.split) + '" id="' + e(r.id) + '">' +
    '<summary><span class="case-id">' + e(r.id) + '</span><span class="case-title"><span>' + e(r.title) +
    '</span><small>' + e(r.familyName) + ' · ' + e(categories[r.category]) + '</small></span><span class="signal ' + e(r.outcome) + '">' +
    e(verdicts[r.outcome]) + '</span></summary><div class="case-body"><p class="case-ref"><b>参照ラベル</b> ' +
    (r.positive ? '要確認' : '該当なし') + '　<b>対象</b> ' + e(r.focus.join("・")) + '　<b>資料</b> ' + e(sourceTypes[r.sourceType]) +
    '　<b>分割</b> ' + e(r.split) + '</p><p>' + e(r.rationale) + '</p><div class="case-details"><div><h3>判読の出力</h3><ul>' + alerts +
    '</ul></div><div><h3>' + source + '</h3><ul>' + sourceList(r.input, r.focus) +
    '</ul><h3>' + (r.sourceType === "control" ? '本文で確かめる箇所' : '照合した上級審の理由') +
    '</h3><ul>' + sourceList(r.references, []) + '</ul></div></div></div></details>';
}

const metricNames = {appellate:"上級審照合", control:"本文内対照", all:"全項目", pair:"審級別の判決原文", recap:"上級審が記した原審理由",
  appellateDev:"開発分割・上級審照合",appellateEval:"評価分割・上級審照合"};
function table(summary, names) {
  return '<div class="table-scroll" role="region" aria-label="採点表" tabindex="0"><table><thead><tr><th scope="col">採点対象</th>' +
    ["件数","検出 TP","誤検出 FP","見落とし FN","正しく指摘なし TN","適合率","再現率","F1"].map(k => '<th scope="col">' + k + '</th>').join("") + '</tr></thead><tbody>' +
    names.map(k => { const m = summary[k].triage; return '<tr><th scope="row">' + e(metricNames[k]) + '</th>' +
      [m.n,m.TP,m.FP,m.FN,m.TN,percent(m.precision),percent(m.recall),percent(m.f1)].map(n => '<td>' + e(n) + '</td>').join('') + '</tr>'; }).join('') +
    '</tbody></table></div>';
}

export function makePage(report) {
  const {rows, summary} = report, core = summary.appellate.triage, control = summary.control.triage;
  const facts = [[report.families,"事件群"],[report.documents,"判決PDF"],[rows.length,"採点論点"],[core.TP + " / " + (core.TP + core.FN),"上級審が問題視した論点の検出"]];
  const factHtml = facts.map(([n,label]) => '<div><strong>' + e(n) + '</strong><span>' + e(label) + '</span></div>').join('');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#174f4c"><meta name="description" content="裁判所の公開判決を使った判読の評価セット。論点ごとの誤検出、見落とし、採点根拠を確認できます。">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; base-uri 'none'">
<link rel="icon" href="./brand.svg" type="image/svg+xml"><link rel="stylesheet" href="./style.css"><link rel="stylesheet" href="./benchmark.css"><title>公開判例による評価 | 判読</title></head>
<body class="bench"><a class="skip" href="#cases">論点別の結果へ</a><header class="topbar"><div class="top-inner">
<a class="brand" href="./"><img src="./brand.svg" alt="" width="36" height="36"><span>判読</span><small>Handoku</small></a>
<nav class="nav" aria-label="ページ"><a class="navlink" href="./">ワークスペース</a><a class="navlink current" aria-current="page" href="./benchmark.html">評価セット</a></nav></div></header>
<main class="main bench-main"><div class="bench-title"><p class="version">判読 / 評価セット v`+e(report.version)+`</p><h1>公開判例による評価</h1>
<p>判決のどの論点を拾い、どこで余計な警告を出したか。各項目から裁判所の原文と採点理由を確認できます。</p>
<div class="actions"><a class="btn primary" href="#cases">論点別の結果を見る</a><a class="btn light" href="./downloads/handoku-benchmark.csv" download>結果をCSVで保存</a></div></div>
<div class="bench-facts" aria-label="評価セットの概要">`+factHtml+`</div>
<section class="bench-section"><h2>ルール版の実測値</h2><p>上級審が問題を指摘した `+(core.TP+core.FN)+` 論点中、対象箇所に警告が出たのは `+core.TP+` 件です。考慮事情や応答が明記された対照 `+control.n+` 件では、`+control.FP+` 件に警告が出ました。</p>
`+table(summary,["appellate","control","all"])+`<p class="legend">適合率は指摘した論点中の正検出率、再現率は要確認の論点中の検出率です。分母が0の指標は「—」です。</p>
<details class="method"><summary>資料の種類と事件分割ごとの数値</summary>`+table(summary,["pair","recap","appellateDev","appellateEval"])+`</details>
</section><section class="bench-section" id="cases"><h2>論点別の結果</h2>
<form class="bench-filters" id="filters" hidden><label>判定<select name="outcome"><option value="">すべての判定</option><option value="FN">見落とし</option><option value="FP">誤検出</option><option value="TP">検出</option><option value="TN">正しく指摘なし</option></select></label>
<label>資料<select name="group"><option value="">すべての資料</option><option value="pair">審級別の判決原文</option><option value="recap">上級審が記した原審理由</option><option value="control">本文内の対照</option></select></label>
<label>事件分割<select name="split"><option value="">すべての事件</option><option value="dev">開発分割</option><option value="eval">評価分割</option></select></label><span id="count" role="status"></span></form>
<div id="case-list">`+rows.map(itemHtml).join("\n")+`</div><p id="no-results" hidden>条件に一致する論点はありません。</p></section>
<section class="bench-section"><h2>採点方法</h2><div class="reading"><p>上級審の多数意見が特定の理由に疑問を示した箇所を陽性、その具体的な理由を支持した箇所を陰性としました。本文内の対照では、特定の考慮事情や応答を本文から確認できるかを採点します。</p>
<p>発言主体を付けた抜粋をルール版に入力し、各警告の主たる指摘先が採点対象の段落にあるかを照合しました。上級審の講評と正解ラベルは採点時に参照します。分類の一致も別集計し、JSONに収録しました。対象外の警告は論点別に表示します。</p>
<p>少数の事件を目的に合わせて選んだ試行版です。参照ラベルは単独で作成し、法律専門家による独立二重採点は未実施です。結果が表すのは指定した抜粋・論点での検出性能です。</p></div>
<div class="actions"><a id="bench-source" hidden class="btn light" href="./downloads/handoku-source.zip" download>評価コードとデータ定義（ZIP）</a><a class="textbtn" href="./benchmark-results.json" download>全結果をJSONで保存</a></div></section>
<footer><span><b>判読</b><span class="footer-dot">/</span>公開判例評価 v`+e(report.version)+`</span><a href="./">判決文の監査に戻る</a></footer></main>
<script type="module" src="./benchmark-view.mjs"></script></body></html>
`;
}

