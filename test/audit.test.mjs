import {test} from "node:test";
import assert from "node:assert/strict";
import {audit,parseDocument,DEMOS} from "../dist/audit.mjs";
const body=t=>"当裁判所の判断\n"+t;
test("reverse and forward synthetic judgments yield opposite formal results",()=>{
  const rev=audit(DEMOS.reverse.text),pos=audit(DEMOS.forward.text);
  assert.deepEqual(rev.findings.map(f=>f.type),["formal","evidence","reply"]);
  assert.deepEqual(rev.checks[0].refs,["S004","S005","S006"]);
  assert.equal(rev.checks[0].result.counterCount,1);
  assert.equal(pos.findings.length,0);assert.equal(pos.checks[0].result.status,"entailed");
});
test("every anchor slices back to the original text, including Unicode and soft wraps",()=>{
  const t="主　文\r\n棄却する。\f理　由\n当裁判所の判断\n原告は「記録🗂️がある。\nここを見よ。」と主張する。\n次の記録が\n存在する。";
  const ss=parseDocument(t);assert.equal(ss.length,3);for(const s of ss)assert.equal(t.slice(s.start,s.end),s.text);
  assert.equal(ss[1].role,"party");assert.equal(ss[2].page,2);assert(ss[2].text.includes("\n"));assert(ss[1].text.includes("ここを見よ。"));
});
test("party, lower court, dissent and order remain distinct",()=>{
  const t="主文\n請求を棄却する。\n原告の主張\n甲事実である。\n原審の判断\n甲事実ではない。\n当裁判所の判断\n甲事実である。\n裁判官甲の反対意見は、次のとおりである。\n甲事実ではない。";
  assert.deepEqual(parseDocument(t).map(s=>s.role),["order","party","prior","court","separate"]);assert(!audit(t).findings.some(f=>f.type==="conflict"));
});
test("inline headings and multiple sentences preserve offsets",()=>{
  const t="主 文　本件請求を棄却する。\n裁判所の判断　資料が存在する。資料が存在しない。";
  const a=audit(t);assert.equal(a.sentences.length,3);assert.equal(a.findings[0].type,"conflict");a.sentences.forEach(s=>assert.equal(t.slice(s.start,s.end),s.text));
});
test("court's response quoting a submission is classified as mixed",()=>{
  assert.equal(parseDocument(body("被告は甲事実であると主張するが、採用できない。"))[0].role,"mixed");
});
test("court-only checking excludes an opponent's rule and a different issue",()=>{
  const t="被告の主張\nAならばBである。\n当裁判所の判断\nBである。したがって、Aである。";
  assert.equal(audit(t).checks.length,0);
  assert.equal(audit(body("１　納品の有無\nAならばBである。\n２　費用の認定\nBである。したがって、Aである。")).checks.length,0);
});
test("qualified evidentiary rules do not become strict implications",()=>{
  for(const phrase of ["通常、","仮に、","原則として、"]){
    assert.equal(audit(body(phrase+"返品が完了した場合には、返金義務がある。返品が完了した。したがって、返金義務がある。")).checks.length,0);
  }
});
test("unattributed excerpts can be reviewed explicitly",()=>{
  const data="もしAならばBである。Bである。したがって、Aである。";
  const a=audit(data);assert.equal(a.checks.length,0);assert(a.sentences.every(s=>s.role==="unknown"));
  const roles=Object.fromEntries(a.sentences.map(s=>[s.id,"court"]));assert.equal(audit(data,roles).checks[0].result.status,"counterexample");
});
test("a material conflict and equivalent money units are distinguished",()=>{
  const q=t=>audit(body(t)).findings.filter(f=>f.type==="conflict");
  assert.equal(q("契約が有効である。契約が有効ではない。").length,1);
  assert.equal(q("修補費用は10万円である。修補費用は100000円である。").length,0);
  assert.equal(q("修補費用は10万円である。修補費用は8万円である。").length,1);
});
test("lack of proof is not formalized as proof of negation",()=>{
  const a=audit(body("支払を示す証拠はない。したがって、支払はなかった。"));assert(a.findings.some(f=>f.type==="evidence"));assert.equal(a.checks.length,0);
  assert(!audit(body("支払を示す証拠はない。したがって、支払は認められない。")).findings.some(f=>f.type==="evidence"));
});
test("a connected chain considers multiple conditional premises",()=>{
  const a=audit(body("AならばBである。BならばCである。Aである。したがって、Cである。"));assert.equal(a.checks[0].result.status,"entailed");assert.equal(a.checks[0].model.premises.length,3);
});
test("unsupported input has explicit coverage and size limits",()=>{
  assert.throws(()=>parseDocument("主文\n理由"));assert.throws(()=>parseDocument("文".repeat(300001)));
  assert.throws(()=>parseDocument("文。".repeat(5001)));
  assert.equal(audit("証拠の記述がある。").findings.length,0);
});

