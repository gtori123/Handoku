import {test} from "node:test";
import assert from "node:assert/strict";
import {DEMOS} from "../dist/audit.mjs";
import {newCase,encodeCase,restoreCase} from "../dist/casefile.mjs";
import {auditWithOllama} from "../scripts/ollama-audit.mjs";
const input=await newCase("架空",DEMOS.reverse.text);
const valid={title:"条件の向き",reason:"前提と結論が逆向きの可能性がある。",alternative:"別の根拠があるかもしれない。",question:"受領記録はいつ作られたか。",anchors:[{id:"S005",quote:"受領記録が存在する。"}]};
const reply=f=>Response.json({message:{role:"assistant",content:JSON.stringify({findings:[f]})}});
test("Ollama request and response match the local API contract",async()=>{
  const next=await auditWithOllama(input,"fixture",async(url,request)=>{
    assert.equal(url,"http://127.0.0.1:11434/api/chat");assert.equal(request.redirect,"error");
    const body=JSON.parse(request.body);assert.equal(body.stream,false);assert.equal(body.format.type,"object");assert(body.messages[1].content.includes("S005"));return reply(valid);
  });
  assert.equal(input.ai.length,0);assert.equal(next.ai.length,1);assert.equal((await restoreCase(encodeCase(next))).ai[0].origin,"ollama");
});
test("a malformed quote is retried once and cannot leak a partial case",async()=>{
  let attempts=0;
  const bad={...valid,anchors:[{id:"S999",quote:"架空の引用"}]};
  await assert.rejects(auditWithOllama(input,"fixture",async()=>{attempts++;return reply(bad);}),/validation/u);
  assert.equal(attempts,2);assert.equal(input.ai.length,0);
  attempts=0;const next=await auditWithOllama(input,"fixture",async()=>reply(attempts++?valid:bad));assert.equal(next.ai.length,1);
});
test("service errors are reported before any output is produced",async()=>{
  await assert.rejects(auditWithOllama(input,"fixture",async()=>new Response(null,{status:404})),/HTTP 404/u);assert.equal(input.ai.length,0);
});

