import {test} from "node:test";
import assert from "node:assert/strict";
import {verify,parseFormula,valueOf} from "../dist/logic.mjs";

const cases=[
  ["modus ponens",["A -> B","A"],"B","entailed"],
  ["affirming the consequent",["A -> B","B"],"A","counterexample"],
  ["denying the antecedent",["A -> B","!A"],"!B","counterexample"],
  ["modus tollens",["A -> B","!B"],"!A","entailed"],
  ["hypothetical syllogism",["A -> B","B -> C"],"A -> C","entailed"],
  ["disjunctive syllogism",["A || B","!A"],"B","entailed"],
  ["inconsistent premises",["A","!A"],"B","inconsistent"],
  ["empty premises and a tautology",[],"A ∨ ¬A","entailed"],
  ["empty premises and an atom",[],"A","counterexample"],
  ["right-associative implication",["A -> B -> C","A","B"],"C","entailed"],
  ["parenthesized implication",["(A -> B) -> C","C"],"B","counterexample"],
  ["conjunction binds before disjunction",["A | B & C","!A"],"C","entailed"],
  ["full-width input",["Ａ＆Ｂ"],"Ｂ","entailed"]
];
for(const [name,ps,g,want] of cases)test(name,()=>{
  const r=verify(ps,g);assert.equal(r.status,want);
  if(r.witness){assert(ps.every(p=>valueOf(parseFormula(p),r.witness)));assert.equal(valueOf(parseFormula(g),r.witness),false);}
});
test("reports counts and a concrete countermodel",()=>{
  assert.deepEqual(verify(["A→B","B"],"A"),{status:"counterexample",atoms:["A","B"],total:4,supported:2,counterCount:1,witness:{A:false,B:true},supportWitness:{A:false,B:true}});
});
test("malformed and over-limit formulas are rejected",()=>{
  for(const f of ["A B","A->","¬","(A","A)","A@B","!!()","A∧∧B","(", " "])assert.throws(()=>parseFormula(f),f);
  assert.throws(()=>verify([],"A|B|C|D|E|F|G|H|I|J|K|L|M"));
  assert.throws(()=>verify(Array(17).fill("A"),"B"));
});
test("matching a separately constructed evaluator for generated formula pairs",()=>{
  const atoms=["A","B","C"],forms=atoms.map((s,i)=>({s,f:v=>v[i]}));
  const ops=[["→",(a,b)=>!a||b],["∧",(a,b)=>a&&b],["∨",(a,b)=>a||b]];
  for(const x of forms.slice())for(const y of forms.slice(0,3))for(const [op,apply] of ops)forms.push({s:"("+x.s+op+"¬"+y.s+")",f:v=>apply(x.f(v),!y.f(v))});
  const all=Array.from({length:8},(_,i)=>atoms.map((_,j)=>!!(i&(1<<j))));
  for(const p of forms)for(const g of forms){
    const ok=all.filter(p.f),fails=ok.filter(v=>!g.f(v));
    assert.equal(verify([p.s],g.s).status,!ok.length?"inconsistent":fails.length?"counterexample":"entailed",p.s+" ⊢ "+g.s);
  }
});

