import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {digest, predict, validateBlind} from "../benchmark/run.mjs";
import {jsonLines, metrics, percent, score, validateReference} from "../benchmark/score.mjs";

const root = new URL("../", import.meta.url);
const read = p => readFileSync(new URL(p,root),"utf8");
const data = f => JSON.parse(read("benchmark/data/" + f));
const manifest = data("passages.json"), reference = data("reference.json"), docs = data("sources.json");
const baseline = jsonLines(read("benchmark/data/baseline.jsonl"));
const hashPattern = /^[a-f0-9]{64}$/;
const flag = (primary, category = "inference") => ({primary, category, title:"再検討"});
const empty = () => manifest.map(p => ({id:p.id,findings:[]}));

test("gold is complete, downloadable, family-disjoint and anchored in specific primary sources", () => {
  validateReference(manifest, reference);
  const splits = new Map();
  function check(p) {
    assert.ok(docs[p.doc]); assert.match(p.sha256,hashPattern);
    for (const xy of [p.from,p.to]) {
      assert.equal(xy.length,2); assert.ok(xy.every(Number.isSafeInteger));
      assert.ok(xy[0]>0 && xy[1]>=0);
    }
    assert.ok(before(p.from,p.to)<0);
  }
  function before([page1, a], [page2, b]) {return page1-page2 || a-b;}
  for (const [doc, s] of Object.entries(docs)) {
    assert.equal(s.pdf, "https://www.courts.go.jp/assets/hanrei/hanrei-pdf-" + doc + ".pdf");
    assert.match(s.sha256,hashPattern); assert.ok(s.number && s.court && s.date);
  }
  for (const r of reference.items) {
    const {passages} = manifest.find(i=>i.id===r.id);
    for (const p of passages) {
      assert.deepEqual(Object.keys(p).sort(),["doc","from","id","role","sha256","to"].sort());
      assert.ok(["court","party","facts"].includes(p.role)); check(p);
      assert.equal(splits.get(p.sha256) || r.split, r.split); splits.set(p.sha256,r.split);
    }
    for (const ref of r.reference) {
      check(ref);
      if (r.sourceType==="control") continue;
      for (const p of passages) {
        if (r.sourceType==="pair") assert.notEqual(p.doc,ref.doc);
        if (p.doc===ref.doc) assert.ok(before(p.to,ref.from)<=0 || before(ref.to,p.from)<=0, r.id+" input includes the reference assessment");
      }
    }
  }
});

test("triage counts any primary hit once; category agreement is separate; context stays unscored", () => {
  const answers=empty(), first=reference.items[0], input=manifest[0].passages;
  const outside=input.find(p=>!first.focus.includes(p.id)).id;
  answers[0].findings=[flag(outside),flag(first.focus[0]),flag(first.focus[0])];
  let r=score(manifest,reference,answers);
  assert.equal(r.rows[0].outcome,"TP"); assert.equal(r.rows[0].typedOutcome,"FN");
  assert.equal(r.rows[0].onTarget,2);assert.equal(r.rows[0].outsideTarget,1);
  assert.equal(r.summary.all.triage.TP,1);
  answers[0].findings=[flag(outside,first.category)];
  r=score(manifest,reference,answers);assert.equal(r.rows[0].outcome,"FN");
});

test("missing or malformed submissions never turn into all-clear predictions", () => {
  const mutations = [a=>a.pop(), a=>a[1].id=a[0].id, a=>a[0].id="missing",
    a=>delete a[0].findings, a=>a[0].findings=[flag("P999")],
    a=>a[0].findings=[flag("P1","invented")], a=>a[0].findings=[{primary:"P1",category:"scope",title:""}]];
  for (const mutate of mutations) {const a=empty();mutate(a);assert.throws(()=>score(manifest,reference,a));}
  assert.throws(()=>jsonLines('{"id":"ok"}\nBAD'),/2/);
});

test("metrics distinguish zero denominators from a measured zero", () => {
  const m=metrics([{outcome:"FN"},{outcome:"TN"}]);
  assert.equal(m.precision,null);assert.equal(m.recall,0);assert.equal(m.f1,0);
  assert.equal(metrics([{outcome:"TN"}]).recall,null);
  assert.equal(metrics([]).f1,null);assert.equal(percent(null),"—");
});

test("the same family cannot enter both splits", () => {
  const copy=structuredClone(reference);copy.items[1].split=copy.items[0].split==="dev"?"eval":"dev";
  assert.throws(()=>validateReference(manifest,copy),/同一事件/);
});

test("the runner verifies actual text, passage order and role before auditing", () => {
  const p=[{id:"P1",role:"party",text:"買主は検品結果を偽造したと主張した。"},
    {id:"P2",role:"court",text:"契約は解除された。"}];
  const rows=[{id:"X",passages:p}], m=[{id:"X",passages:p.map(q=>({id:q.id,role:q.role,sha256:digest(q.text)}))}];
  validateBlind(m,rows);
  assert.ok(predict(rows[0]).findings.some(f=>f.category==="response" && f.primary==="P1"));
  for (const alter of [a=>a.reverse(),a=>a[0].role="court",a=>a[0].text+="。"]) {
    const copy=structuredClone(rows); alter(copy[0].passages); assert.throws(()=>validateBlind(m,copy));
  }
});

test("published error counts and every machine-readable or web export replay offline", () => {
  const result=score(manifest,reference,baseline);
  const counts = m => [m.TP,m.FP,m.FN,m.TN];
  assert.deepEqual(counts(result.summary.appellate.triage),[1,0,6,7]);
  assert.deepEqual(counts(result.summary.control.triage),[0,3,0,0]);
  assert.equal(result.rows.reduce((sum,r)=>sum+r.outsideTarget,0),3);
  const run=spawnSync(process.execPath, ["benchmark/cli.mjs","verify"],{cwd:fileURLToPath(root),encoding:"utf8"});
  assert.equal(run.status,0,run.stderr);
});

