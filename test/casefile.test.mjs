import {test} from "node:test";
import assert from "node:assert/strict";
import {DEMOS} from "../dist/audit.mjs";
import {newCase,restoreCase,encodeCase,allItems,report,validateAi,mergeAi,checkModel,leanFile,splitRanges,promptFor,readAiResponse} from "../dist/casefile.mjs";
import {decodeText} from "../dist/documents.mjs";
const c=await newCase("架空",DEMOS.reverse.text);
const ai={schema:"handoku.ai.v1",document:c.digest,findings:[{title:"記録の由来",reason:"条件の向きを調べる。",alternative:"別の段落に記録の作成方法が書かれている可能性がある。",question:"どの手続で記録が作成されたか。",anchors:[{id:"S006",quote:"商品が納品済みである。"},{id:"S003",quote:"自動生成された"}]}]};
test("exact quotations and document identity are both required",()=>{
  assert.equal(validateAi(ai,c.digest,c.analysis.sentences).length,1);
  for(const patch of [{id:"S003",quote:"商品が納品済みである。"},{id:"S900",quote:"自動生成された"},{id:"S003",quote:"架空の引用"},{id:"S003",quote:"被"}]){
    const d=structuredClone(ai);d.findings[0].anchors=[patch];assert.throws(()=>validateAi(d,c.digest,c.analysis.sentences));
  }
  assert.throws(()=>validateAi(ai,"other",c.analysis.sentences));assert.throws(()=>validateAi(ai,c.digest,c.analysis.sentences.slice(-1)));
});
test("AI import is atomic and idempotent",async()=>{
  const doc=await restoreCase(encodeCase(c));const bad=structuredClone(ai);bad.findings.push({title:"missing refs"});
  assert.throws(()=>mergeAi(doc,bad,doc.analysis.sentences,"import"));assert.equal(doc.ai.length,0);
  assert.equal(mergeAi(doc,ai,doc.analysis.sentences,"import").length,1);assert.equal(mergeAi(doc,ai,doc.analysis.sentences,"import").length,0);
});
test("reviews, AI citations and human models survive a save/reopen cycle",async()=>{
  const doc=await restoreCase(encodeCase(c));mergeAi(doc,ai,doc.analysis.sentences,"import");
  doc.manual.push({id:"manual-1",model:doc.analysis.checks[0].model});doc.reviews["manual-1"]={state:"adopted",note:"条件の向き。"};
  const restored=await restoreCase(JSON.parse(JSON.stringify(encodeCase(doc))));assert.deepEqual(encodeCase(restored),encodeCase(doc));
  assert.equal(allItems(restored).length,5);assert.match(report(restored),/A=偽、B=真/);assert.match(report(restored),/自動生成された/);assert.match(report(restored),/条件の向き。/);
});
test("changed text, missing anchors and unsupported schema are rejected",async()=>{
  const src=encodeCase(c);
  await assert.rejects(restoreCase({...src,text:src.text+"。"}));await assert.rejects(restoreCase({...src,schema:"other"}));
  await assert.rejects(restoreCase({...src,reviews:{ghost:{state:"open",note:""}}}));
  await assert.rejects(restoreCase({...src,overrides:{S001:"invented"}}));
  await assert.rejects(restoreCase({...src,manual:[{id:"manual-1",model:{}}]}));
});
test("all used variables need anchored formulae and definitions",()=>{
  const m=structuredClone(c.analysis.checks[0].model);assert.deepEqual(checkModel(m,c.analysis.sentences),m);
  assert.throws(()=>checkModel({...m,symbols:[]},c.analysis.sentences));
  assert.throws(()=>checkModel({...m,conclusion:m.premises[0]},c.analysis.sentences));
  assert.throws(()=>checkModel({...m,premises:[{ref:"S150",formula:"A"}]},c.analysis.sentences));
});
test("local prompt ranges cover every sentence and use the same document fingerprint",()=>{
  const ranges=splitRanges(c.analysis.sentences,70);assert.deepEqual(ranges.flat().map(s=>s.id),c.analysis.sentences.map(s=>s.id));
  const p=promptFor(ranges[0],c.digest);assert(p.includes(c.digest));assert(p.includes(ranges[0][0].text));
  assert.deepEqual(readAiResponse(String.fromCharCode(96).repeat(3)+"json\n"+JSON.stringify(ai)+"\n"+String.fromCharCode(96).repeat(3)),ai);
});
test("Lean export contains witness or exhaustive case proof for each status",async()=>{
  const m=c.analysis.checks[0].model;assert.match(leanFile(m),/premises false true = true ∧ conclusion false true = false := by decide/u);
  const p=await newCase("順",DEMOS.forward.text);assert.match(leanFile(p.analysis.checks[0].model),/cases vA <;> cases vB <;> decide/u);
  const impossible={...m,premises:[{ref:"S004",formula:"A"},{ref:"S005",formula:"¬A"}]};
  assert.match(leanFile(impossible),/premises vA = false := by/u);assert(!leanFile(m).includes("sorry"));
});
test("Japanese text decoder supports BOMs and Shift JIS",()=>{
  assert.equal(decodeText(new TextEncoder().encode("判決文")),"判決文");assert.equal(decodeText(Uint8Array.from([0xff,0xfe,0x42,0x30])),"あ");assert.equal(decodeText(Uint8Array.from([0x82,0xa0])),"あ");
});

