// Finite classical propositional logic. Formulae are parsed, never executed as code.
const aliases = { "->":"→", "=>":"→", "⇒":"→", "!":"¬", "~":"¬", "&":"∧", "&&":"∧", "|":"∨", "||":"∨" };
const ident = /^[A-Z][0-9]*$/;
export function parseFormula(input) {
  if (typeof input !== "string" || !input.trim()) throw Error("式を入力してください。");
  const s = input.normalize("NFKC").toUpperCase().replace(/\s/gu,"");
  if (s.length > 160) throw Error("1つの式は160文字までです。");
  const raw = s.match(/->|=>|&&|\|\||[A-Z][0-9]*|[¬~!∧&∨|→⇒()]/gu) || [];
  if (raw.join("") !== s) throw Error("命題記号 A〜Z と数字、括弧、¬、∧、∨、→ を使ってください。");
  const tokens = raw.map(t => aliases[t] || t);
  let cursor=0;
  function primary() {
    const t=tokens[cursor++];
    if (t==="¬") return {op:"¬",a:primary()};
    if (t==="(") {
      const node=implication();
      if (tokens[cursor++]!==")") throw Error("括弧が対応していません。");
      return node;
    }
    if (typeof t==="string" && ident.test(t)) return {op:"atom",v:t};
    throw Error("命題記号または左括弧が必要です。");
  }
  function conjunction() {
    let node=primary();
    while (tokens[cursor]==="∧") {cursor++;node={op:"∧",a:node,b:primary()};}
    return node;
  }
  function disjunction() {
    let node=conjunction();
    while (tokens[cursor]==="∨") {cursor++;node={op:"∨",a:node,b:conjunction()};}
    return node;
  }
  function implication() {
    const node=disjunction();
    if(tokens[cursor]==="→"){cursor++;return {op:"→",a:node,b:implication()};}
    return node;
  }
  const tree=implication();
  if (cursor!==tokens.length) throw Error("演算子の位置または括弧を確認してください。");
  return tree;
}
function collect(tree, atoms) {
  if(tree.op==="atom"){atoms.add(tree.v);return;}
  collect(tree.a,atoms);
  if(tree.b) collect(tree.b,atoms);
}
export function valueOf(tree, assignment) {
  switch(tree.op){
    case "atom":return assignment[tree.v];
    case "¬":return !valueOf(tree.a,assignment);
    case "∧":return valueOf(tree.a,assignment) && valueOf(tree.b,assignment);
    case "∨":return valueOf(tree.a,assignment) || valueOf(tree.b,assignment);
    case "→":return !valueOf(tree.a,assignment) || valueOf(tree.b,assignment);
    default:throw Error("未定義の演算子です。");
  }
}
export function verify(premises, goal) {
  if (!Array.isArray(premises) || premises.length>16) throw Error("前提は16個までです。");
  const ps=premises.map(parseFormula), g=parseFormula(goal), names=new Set();
  for (const x of [...ps,g]) collect(x,names);
  const atoms=Array.from(names).sort();
  if (atoms.length>12) throw Error("一度に検証できる命題は12種類までです。");
  const total=2**atoms.length;
  let supported=0, counterCount=0, witness=null, supportWitness=null;
  for(let mask=0;mask<total;mask++){
    const assignment=Object.fromEntries(atoms.map((v,i)=>[v,Boolean(mask & (1<<i))]));
    if(!ps.every(p=>valueOf(p,assignment))) continue;
    supported++;
    if(!supportWitness)supportWitness=assignment;
    if(!valueOf(g,assignment)){
      counterCount++;
      if(!witness) witness=assignment;
    }
  }
  return {status:supported===0?"inconsistent":counterCount?"counterexample":"entailed",atoms,total,supported,counterCount,witness,supportWitness};
}
export const resultNames={counterexample:"反例あり",entailed:"この式では成立",inconsistent:"前提が両立しない"};
