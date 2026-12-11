import {verify} from "./logic.mjs";

export const VERSION="1.0.0";
export const MAX_CHARS=300000;
export const ROLES={court:"裁判所の判断",party:"当事者の主張",facts:"事案・前提事実",order:"主文",separate:"個別意見",prior:"原審の判断",mixed:"主張と応答",unknown:"主体未確定"};
export const STATES={open:"未確認",adopted:"指摘を採用",dismissed:"見送り"};
export const kinds={formal:"形式検証",evidence:"根拠の照合",reply:"主張への応答",conflict:"記述の整合",ai:"AI精読",manual:"手動検証"};
const compact=s=>s.normalize("NFKC").replace(/\s+/gu,"").replace(/，/gu,"、");
const numberPrefix=/^(?:第[0-9一二三四五六七八九十百]+(?:章|節|項)?[.．、\s]*|[（(]?[0-9一二三四五六七八九十]+[）).、．\s]+)\s*/u;
function heading(line,current) {
  const clean=line.normalize("NFKC").trim();
  const plain=clean.replace(numberPrefix,"").replace(/[\s()（）【】]/gu,"");
  if(!plain || plain.length>115) return null;
  if(/^(?:裁判官.{1,65}の)?(?:反対意見|補足意見|個別意見|意見)(?:は[、,]?次のとおりである[。.]?)?$/u.test(plain)) return "separate";
  if(/[。！？]/u.test(plain))return null;
  if(plain==="主文") return "order";
  if(/^(事実及び理由|事実および理由|理由|判決理由)$/u.test(plain)) return "unknown";
  if(/^(?:当事者(?:双方)?|原告ら?|被告ら?|被告人|控訴人|被控訴人|上告人|被上告人|検察官|弁護人|申立人)(?:の主張|の言い分|の反論)(?:の要旨|等)?$/u.test(plain)||/当事者の主張/u.test(plain)) return "party";
  if(/^(?:原判決|原審|第一審)(?:の判断|の理由|の認定)/u.test(plain))return "prior";
  if(/^(?:当裁判所|裁判所|当審|当法廷)(?:の判断|の認定|の見解)|^(?:判断|争点に対する判断|争点についての判断|当裁判所が認定した事実|罪となるべき事実|量刑の理由|法令の適用)$/u.test(plain)) return "court";
  if(/^(?:事案の概要|事案の要旨|事案の骨子|前提(?:となる)?事実|争いのない事実|基礎となる事実|請求(?:の趣旨)?|控訴の趣旨)/u.test(plain)) return "facts";
  if(plain==="結論" && current!=="separate")return "court";
  if(numberPrefix.test(clean) && plain.length<64 && !/[、,:]/u.test(plain) && /有無|成否|当否|適否|について|関係|認定|争点|要件|経緯|時期|趣旨|理由|(?:義務|金額|損害額|相当性|適法性|結論)$/u.test(plain)) {
    if(/上告理由|控訴理由/u.test(plain))return current==="separate"?"separate":"unknown";
    return current;
  }
  return null;
}
function voice(text,scope){
  const s=compact(text);
  if(scope==="separate" || scope==="order") return scope;
  if(/(?:主張|抗弁|反論|供述|陳述|指摘)する(?:が|ものの)|(?:主張|供述)(?:は|を).{0,35}(?:採用|排斥|信用|認め)/u.test(s)) return "mixed";
  if(scope==="party" || scope==="prior") return scope;
  if(/(?:原告|被告(?:人)?|上告人|控訴人|検察官|弁護人|当事者|弁護側|申立人|相手方).{0,250}(?:と主張|と反論|と述べ|と供述|と陳述|を主張|旨をいう)|^論旨は/u.test(s))return "party";
  if(/^(?:原審|原判決|第一審)(?:は|が).{0,250}(?:判断|判示|認定)/u.test(s))return "prior";
  if(/^(?:当裁判所|当審|当法廷)(?:は|においては)/u.test(s))return "court";
  return scope;
}
export function parseDocument(raw,overrides={}) {
  if(typeof raw!=="string" || !raw.trim())throw Error("判決文を入力してください。");
  if(raw.length>MAX_CHARS)throw Error("本文が30万文字を超えています。争点ごとに分けてください。");
  let scope="unknown",label="本文",section=0,page=1,start=-1,end=-1;
  const out=[];
  function emit(a,b){
    while(a<b && /\s/u.test(raw[a]))a++;
    while(b>a && /\s/u.test(raw[b-1]))b--;
    if(a===b)return;
    const text=raw.slice(a,b),id="S"+String(out.length+1).padStart(3,"0");
    const autoRole=voice(text,scope);
    out.push({id,start:a,end:b,text,role:Object.hasOwn(ROLES,overrides[id])?overrides[id]:autoRole,autoRole,section,label,page});
  }
  function flush(){
    if(start<0)return;
    let a=start,depth=0;
    for(let p=start;p<end;p++){
      const c=raw[p];
      if("「『（(【".includes(c))depth++;
      if("」』）)】".includes(c))depth=Math.max(0,depth-1);
      if(!depth && "。！？!?".includes(c)){emit(a,p+1);a=p+1;}
    }
    emit(a,end);start=-1;end=-1;
  }
  for(const line of raw.matchAll(/[^\n\r\f]+|[\n\r\f]/gu)){
    const t=line[0],offset=line.index;
    if(t==="\f"){flush();page++;continue;}
    if(t==="\n" || t==="\r")continue;
    const trimmed=t.trim();
    if(!trimmed)continue;
    if(/^[-−―－]\s*[0-9０-９]+\s*[-−―－]$/u.test(trimmed)){flush();continue;}
    const inline=t.match(/^\s*((?:主\s*文|事実及び理由|判決理由|理\s*由|当裁判所の判断|裁判所の判断|原告の主張|被告の主張|事案の概要))[\t　 ]+(\S.*)$/u);
    if(inline && heading(inline[1],scope)!==null){
      flush();scope=heading(inline[1],scope);label=inline[1].trim();section++;
      start=offset+t.length-inline[2].length;end=offset+t.length;
      if(/[。！？!?]$/u.test(inline[2]))flush();
      continue;
    }
    const h=heading(trimmed,scope);
    if(h!==null){flush();scope=h;label=trimmed;section++;continue;}
    if(start<0)start=offset;
    end=offset+t.length;
    // Keep soft line breaks inside the same quoted sentence. Complete lines can be committed immediately.
    if(/[。！？!?]$/u.test(trimmed) && !/[「『（(【]/u.test(raw.slice(start,end)))flush();
  }
  flush();
  if(!out.length)throw Error("見出し以外の本文がありません。理由部分を含む本文を入力してください。");
  if(out.length>5000)throw Error("文数が5,000を超えています。争点ごとに分けてください。");
  return out;
}
const inference=/^(?:したがって|従って|よって|以上(?:の事情|の事実|の検討)?(?:から|より|によれば)|そうすると|それゆえ|ゆえに)[、,]?/u;
const exhibit=/(?:甲|乙|丙|弁|検)第?[0-9一二三四五六七八九十]+号?証|(?:書面|供述|証言|明細|報告書|帳簿|記録|鑑定書|契約書|領収書|請求書|見積書)(?:によれば|から|により|に照ら)/u;
const modal=/(?:仮に|一般に|通常|原則|例外|場合がある|ことがある|に限り|に限ら|必ずしも|かもしれ|可能性|推認|推測|うかが|とはいえ|とは言え|とは認め|とは限ら|おそれ|ただし|もっとも|おおむね|とされ|とされる|との主張|証拠.{0,9}ない|に足りない|「|」)/u;
function strip(s){
  return compact(s).replace(/[。！？!?]+$/u,"").replace(inference,"")
    .replace(/^(?:また|そこで|本件では|本件においては|本件において|なお)[、,]/u,"")
    .replace(/^(?:.{1,55}?(?:取決め|取り決め|特約|契約書|規程|記録|帳簿|明細|報告書|鑑定書|書面|供述|陳述書)|[甲乙丙]第?[0-9一二三四五六七八九十]+号証)(?:によれば|によると|により)[、,]/u,"");
}
function literal(s) {
  let label=strip(s);
  if(!label || label.length>90 || /[、,]/u.test(label) || modal.test(label))return null;
  let neg=false;
  if(/という事実はない$/u.test(label)){label=label.replace(/という事実はない$/u,"");neg=true;}
  else if(/ではない$/u.test(label)){label=label.replace(/ではない$/u,"である");neg=true;}
  else if(/が存在しない$/u.test(label)){label=label.replace(/が存在しない$/u,"が存在する");neg=true;}
  label=label.replace(/^([A-Z][0-9]*)(?:である)?$/u,"$1");
  return label.length>=2||/^[A-Z]$/u.test(label)?{label,neg}:null;
}
function rule(text) {
  const s=strip(text).replace(/^もし[、,]?/u,"");
  if(modal.test(s))return null;
  const m=s.match(/^(.{1,90}?)(?:ならば|なら|場合には|場合は|場合[、,]|ときには|ときは)[、,]?(.{1,90})$/u);
  if(!m)return null;
  const a=literal(m[1]),b=literal(m[2]);
  return a&&b?{a,b}:null;
}
function formalAt(window,goal){
  if(!inference.test(compact(goal.text)))return null;
  const c=literal(goal.text);
  if(!c)return null;
  const parsed=window.map(s=>({s,r:rule(s.text),l:literal(s.text)}));
  const rules=parsed.filter(x=>x.r);
  if(!rules.length)return null;
  // Retain only the connected component of the goal in the explicit conditional statements.
  const connected=new Set([c.label]);
  for(let i=0;i<rules.length;i++){
    for(const {r} of rules){
      if(connected.has(r.a.label)||connected.has(r.b.label)){connected.add(r.a.label);connected.add(r.b.label);}
    }
  }
  if(connected.size<2 || connected.size>12)return null;
  const selected=parsed.filter(x=>x.r?connected.has(x.r.a.label):x.l&&connected.has(x.l.label));
  if(!selected.some(x=>x.r) || !selected.some(x=>!x.r))return null;
  const symbols=[],byLabel=new Map();
  function code(l){
    if(!byLabel.has(l.label)){
      const symbol=String.fromCharCode(65+symbols.length);byLabel.set(l.label,symbol);
      symbols.push({symbol,label:l.label});
    }
    return (l.neg?"¬":"")+byLabel.get(l.label);
  }
  const premises=selected.map(x=>({ref:x.s.id,formula:x.r?code(x.r.a)+" → "+code(x.r.b):code(x.l)}));
  const conclusion={ref:goal.id,formula:code(c)};
  return {premises,conclusion,symbols};
}
function grams(text){
  let t=compact(text).replace(/原告ら?|被告人?ら?|控訴人|上告人|当裁判所|と主張する|と反論する|主張する|によれば|において|という|である|について|本件|したがって|ことから|[、。・「」()]/gu," ");
  const result=new Set();
  for(const word of t.split(/\s+/u)){
    for(let i=0;i+3<=word.length;i++)result.add(word.slice(i,i+3));
  }
  return result;
}
const finding=(type,primary,refs,title,why,question,extra={})=>({id:type+"-"+primary,type,primary,refs:[...new Set([...refs,primary])],title,why,question,...extra});
function formalFinding(model){
  const r=verify(model.premises.map(p=>p.formula),model.conclusion.formula);
  const title=r.status==="counterexample"?"前提から結論を導けるか":r.status==="entailed"?"明示された条件と結論が整合":"前提を同時に満たせるか";
  const why=r.status==="counterexample"?"本文から拾った条件と事実をすべて満たしても、結論が偽になる組み合わせがあります。":r.status==="entailed"?"この式では、すべての前提が真になる各場合で結論も真です。":"すべての前提が同時に真になる組み合わせがありません。";
  return finding("formal",model.conclusion.ref,model.premises.map(p=>p.ref),title,why,"条件は必要条件・十分条件のどちらですか。別の段落に追加の前提があるか、また、裁判所が蓋然的な推論をしているかを確認してください。",{model,result:r,isPass:r.status==="entailed"});
}
export function audit(raw,overrides={}) {
  const sentences=parseDocument(raw,overrides),findings=[],checks=[];
  const chunks=new Map(),court=[];
  for(const s of sentences){
    if(s.role==="court" || s.role==="mixed")court.push(s);
    if(s.role!=="court")continue;
    if(!chunks.has(s.section))chunks.set(s.section,[]);
    chunks.get(s.section).push(s);
  }
  for(const group of chunks.values()){
    const previous=new Map(),amounts=new Map();
    for(let i=0;i<group.length;i++){
      const s=group[i],near=group.slice(Math.max(0,i-7),i);
      const model=formalAt(near,s);
      if(model){const f=formalFinding(model);checks.push(f);if(!f.isPass)findings.push(f);}
      const t=compact(s.text),l=literal(s.text);
      if(l && !rule(s.text) && !inference.test(t)){
        const opposite=previous.get((l.neg?"pos":"neg")+l.label);
        if(opposite)findings.push(finding("conflict",s.id,[opposite.id],"同じ命題に肯定と否定がある","同じ見出しの裁判所の記述に、肯定形と否定形の対応があります。","どちらも同じ時点・対象・判断主体についての認定か確認してください。"));
        previous.set((l.neg?"neg":"pos")+l.label,s);
      }
      const money=strip(s.text).match(/^([^、]{2,30}?(?:費用|代金|損害額|元本|金額))は([0-9]+)(万|億)?円(?:である|と認める)$/u);
      if(money){
        const key=money[1],n=BigInt(money[2])*(money[3]==="万"?10000n:money[3]==="億"?100000000n:1n),prev=amounts.get(key);
        if(prev && n!==prev.n)findings.push(finding("conflict",s.id,[prev.s.id],"同じ名目に異なる金額がある","同じ見出しで、同じ名目について異なる額が記されています。","総額と内訳、基準日、控除前後などの違いを確認してください。"));
        amounts.set(key,{n,s});
      }
      const lack=near.slice(-3).filter(x=>/(?:証拠|資料|立証).{0,14}(?:ない|足りない|欠く)/u.test(compact(x.text)));
      if(lack.length && inference.test(t) && !/(?:証拠|認めるに足り|立証|認められない|採用できない|棄却)/u.test(t) && !model){
        findings.push(finding("evidence",s.id,lack.map(x=>x.id),"立証の不足から何を認定したか","近くに証拠の不足を述べる文と、事実を積極的に述べる結論があります。","立証責任に基づく判断か、反対事実の認定かを読み分け、その認定の別の根拠を探してください。"));
      }else if(/(?:[0-9〇零一二三四五六七八九十百万億]+円).{0,32}(?:相当|認定する|と認める)/u.test(t) && ![...near.slice(-3),s].some(x=>exhibit.test(compact(x.text)))){
        findings.push(finding("evidence",s.id,near.slice(-1).map(x=>x.id),"認定額の算定根拠をたどる","同一見出しの直前3文と対象文に、算定資料を示す定型表現が見つかりません。","別の段落、別紙、計算式または証拠番号に金額の内訳があるか確認してください。"));
      }
    }
  }
  const index=new Map();
  for(const s of court){
    for(const gram of grams(s.text)){
      if(!index.has(gram))index.set(gram,[]);
      index.get(gram).push(s.id);
    }
  }
  if(court.length){
    for(const s of sentences.filter(s=>s.role==="party")){
      const query=grams(s.text);if(query.size<5)continue;
      const votes=new Map();
      for(const gram of query){const matches=index.get(gram)||[];if(matches.length>80)continue;for(const id of matches) votes.set(id,(votes.get(id)||0)+1);}
      let best=null,overlap=0;
      for(const [id,count] of votes)if(count>overlap){overlap=count;best=id;}
      if(overlap/query.size<0.34){
        findings.push(finding("reply",s.id,best?[best]:[],"当事者の主張への応答を探す","この主張と裁判所の記述を3文字単位で照合しました。表現の重なりが少ないため、応答の位置を特定できませんでした。","別の言い回しや一括判断、判断不要とした理由があるか確認してください。",{closest:best}));
      }
    }
  }
  const order={formal:0,conflict:1,evidence:2,reply:3};
  findings.sort((a,b)=>order[a.type]-order[b.type]||a.primary.localeCompare(b.primary,undefined,{numeric:true}));
  // Different comparison rules may share a sentence; reviews must retain distinct identities.
  const ids=new Set();
  for(const f of findings){let k=0,base=f.id;while(ids.has(f.id))f.id=base+"-"+(++k);ids.add(f.id);}
  return {sentences,findings,checks};
}
export const DEMOS={
  reverse:{title:"商品代金請求事件",text:"主文\n原告の請求を一部認容する。\n\n事案の概要\n原告が被告に商品の代金を請求し、納品の有無が争われた。\n\n被告の主張\n被告は、受領記録が試験運用中に自動生成されたと主張する。\n\n当裁判所の判断\n１　納品の有無\n当事者間の取決めによれば、商品が納品済みである場合には、受領記録が存在する。\n甲第１号証によれば、受領記録が存在する。\nしたがって、商品が納品済みである。\n\n２　費用の認定\n修補費用として十二万円を認めるのが相当である。"},
  forward:{title:"返金請求事件",text:"主文\n被告は原告に代金を返還せよ。\n\n事案の概要\n原告は商品の返品に伴い返金を求めた。\n\n当裁判所の判断\n１　返金の条件\n本件契約書によれば、返品が完了した場合には、返金義務がある。\n甲第１号証によれば、返品が完了した。\nしたがって、返金義務がある。"}
};
export function formalCheck(model){return verify(model.premises.map(p=>p.formula),model.conclusion.formula);}

