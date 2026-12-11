import {DEMOS,ROLES,STATES,kinds,audit} from "./audit.mjs";
import {newCase,allItems} from "./casefile.mjs";
import {resultNames} from "./logic.mjs";
import {$,esc,icon,btn,options,modal,notify} from "./ui.mjs";
import {makeDialogs} from "./dialogs.mjs";

let c=null,items=[],byId=new Map(),tab="issues",filter="all",selected="",mode="linked",page=0,query="",cap=18,dirty=false,expanded=true;
const perPage=28;
const reviews=id=>c.reviews[id]||{state:"open",note:""};
function belongs(f){return tab==="formal"?!!f.model:tab==="ai"?f.type==="ai":!f.isPass;}
function visibleItems(){return items.filter(f=>belongs(f)&&(filter==="all"||reviews(f.id).state===filter));}
function refreshIndex(){items=allItems(c);byId=new Map(c.analysis.sentences.map(s=>[s.id,s]));}
function render({reindex=true}={}){
  if(reindex)refreshIndex();
  const visible=visibleItems();
  if(!visible.some(f=>f.id===selected)){selected=visible[0]?.id||"";expanded=true;}
  const current=items.find(f=>f.id===selected);
  const candidates=items.filter(f=>!f.isPass);
  const formal=items.filter(f=>f.model),ais=items.filter(f=>f.type==="ai");
  const seen=items.filter(f=>reviews(f.id).state!=="open").length;
  $("#summary").innerHTML='<div class="summary"><div class="doc-info"><span class="doc-emblem">'+icon("document")+'</span><div><div class="doc-name">'+esc(c.title)+'</div><div class="subinfo">'+(c.demo?'<span class="sample-label">架空のサンプル</span>':'')+'<span>'+byId.size+' 文'+(c.isPdf?' ・ PDF':'')+'</span></div></div></div>'+
    '<div class="metric attention"><small>未確認の候補</small><b>'+candidates.filter(f=>reviews(f.id).state==="open").length+'<em>件</em></b></div><div class="metric"><small>形式検証</small><b>'+formal.length+'<em>件</em></b></div><div class="metric"><small>レビュー済み</small><b>'+seen+'<em>/ '+items.length+'</em></b></div></div>'+
    c.warnings.map(t=>'<div class="warn">'+esc(t)+'</div>').join("");
  $("#worknav").innerHTML='<nav class="worktabs">'+[["issues","監査候補",candidates.length],["formal","形式検証",formal.length],["ai","AI精読",ais.length]].map(([key,label,n])=>'<button class="worktab '+(tab===key?"active":"")+'" data-act="tab" data-id="'+key+'" aria-pressed="'+(tab===key)+'">'+label+' <span class="count">'+n+'</span></button>').join("")+'</nav>';
  const name=tab==="issues"?"確認する箇所":tab==="formal"?"推論の検証":"AIの監査候補";
  const control=tab==="formal"?btn("new-formal","検証を追加","mini","","plus"):tab==="ai"?btn("ai-dialog","精読を開く","mini","","ai"):'<label class="sr" for="filter">確認状態で絞り込み</label><select id="filter">'+options({all:"すべての状態",...STATES},filter)+'</select>';
  let body=visible.slice(0,cap).map(f=>card(f,f.id===selected&&expanded)).join("");
  if(visible.length>cap)body+=btn("more","さらに表示（残り"+(visible.length-cap)+"件）","mini");
  if(!body){
    let emptyTitle="この状態の候補はありません",explanation="表示する確認状態を切り替えられます。";
    if(filter==="all"){
      if(tab==="issues"){emptyTitle="自動抽出された要確認候補は0件です";explanation="定型ルールの対象外の推論もあります。全文を読み、気になる結論を選んで検証を追加できます。";}
      if(tab==="formal"){emptyTitle="この本文で自動形式化できた推論は0件です";explanation="「検証を追加」で原文の前提と結論を選び、日本語の命題を式に対応づけられます。";}
      if(tab==="ai"){emptyTitle="判決文をAIで精読する";explanation="端末に対応モデルがある場合は、この画面で実行できます。ChatGPTなどで読んだ回答も、原文と引用が一致した候補を取り込めます。";}
    }
    body='<div class="empty"><strong>'+emptyTitle+'</strong><p>'+explanation+'</p></div>';
  }
  const coverage=tab==="issues" && !c.analysis.sentences.some(s=>s.role==="court")?'<p class="warn">裁判所の判断として特定できた文がありません。原文の文を選ぶと発言主体を指定できます。</p>':'';
  $("#findings").innerHTML='<div class="panelhead"><h2>'+icon(tab==="ai"?"ai":tab==="formal"?"formal":"list")+name+'</h2>'+control+'</div>'+coverage+'<div class="findlist">'+body+'</div>';
  renderSource(current);
}
function card(f,active){
  const r=reviews(f.id);
  const tag=f.result?'<span class="mark-tag '+(f.isPass?"ok":"")+'">'+resultNames[f.result.status]+'</span>':'';
  const state=r.state!=="open"?'<span class="mark-tag reviewed">'+STATES[r.state]+'</span>':'';
  const toggle='<button class="card-toggle" data-act="select" data-id="'+esc(f.id)+'" aria-expanded="'+active+'"><span class="glyph '+esc(f.type)+'">'+icon(f.type)+'</span><span class="card-head-text"><span class="card-kicker">'+kinds[f.type]+tag+state+'</span><span class="card-title">'+esc(f.title)+'</span></span><span class="caret">'+icon("chevron")+'</span></button>';
  if(!active)return '<article class="findcard">'+toggle+'</article>';
  const strip=f.model?'<div class="formula-strip"><span>前提</span>'+f.model.premises.map(p=>'<code>'+esc(p.formula)+'</code>').join("")+'<span class="there">∴</span><span>結論</span><code>'+esc(f.model.conclusion.formula)+'</code></div>':'';
  const refs=f.refs.map(id=>'<button class="ref" title="原文の '+esc(id)+' を表示" data-act="jump" data-id="'+esc(id)+'">'+esc(id)+'</button>').join("");
  return '<article class="findcard selected">'+toggle+'<div class="cardbody"><p>'+esc(f.why)+'</p>'+strip+'<div class="references">'+refs+'</div><div class="card-controls">'+(f.model?btn("verify","検証の内訳","mini",f.id,"formal"):"")+btn("review","レビューする",f.model?"textbtn":"mini",f.id,"note")+'</div></div></article>';
}
function renderSource(current=items.find(f=>f.id===selected)){
  const all=c.analysis.sentences,related=new Set(current?.refs||[]),linked=mode==="linked"&&!!current;
  const searched=linked?all.filter(s=>related.has(s.id)):query?all.filter(s=>s.text.includes(query)||s.id.toUpperCase()===query.toUpperCase()):all;
  const pages=Math.max(1,Math.ceil(searched.length/perPage));
  page=Math.min(page,pages-1);let oldSec=-1;
  const excerpt=searched.slice(page*perPage,(page+1)*perPage).map(s=>{
    let head="";
    if(s.section!==oldSec){head='<div class="section-label">'+esc(s.label)+'</div>';oldSec=s.section;}
    const main=current?.primary===s.id,linkedHere=related.has(s.id);
    let kind=ROLES[s.role];
    if(linkedHere && current?.model){const n=current.model.premises.findIndex(p=>p.ref===s.id);kind=(main?"結論":"前提 "+(n+1))+" · "+kind;}
    else if(linkedHere)kind=(main?"対象文":"照合先")+" · "+kind;
    if(c.isPdf)kind+=" · p."+s.page;
    return head+'<button class="sentence '+(main?"primary":linkedHere?"related":"")+'" id="src-'+s.id+'" data-act="sentence" data-id="'+s.id+'"><span class="sid">'+s.id+'</span><span class="sentence-body"><span class="s-role">'+esc(kind)+'</span><span class="quote-text">'+esc(s.text)+'</span></span></button>';
  }).join("");
  const search=linked?"":'<div class="searchrow">'+icon("search")+'<label class="sr" for="source-q">原文を検索</label><input type="text" id="source-q" maxlength="140" value="'+esc(query)+'" placeholder="本文または文番号で検索"></div>';
  const switcher='<div class="toggle" aria-label="原文の表示範囲"><button class="'+(linked?"on":"")+'" data-act="source-mode" data-id="linked" aria-pressed="'+linked+'"'+(!current?' disabled':'')+'>関連箇所</button><button class="'+(!linked?"on":"")+'" data-act="source-mode" data-id="all" aria-pressed="'+(!linked)+'">全文</button></div>';
  const arrows=pages>1?'<div class="page-tools"><button data-act="page" data-id="-1" aria-label="前のページ"'+(page===0?' disabled':'')+'>'+icon("left")+'</button><span>'+(page+1)+' / '+pages+'</span><button data-act="page" data-id="1" aria-label="次のページ"'+(page+1===pages?' disabled':'')+'>'+icon("right")+'</button></div>':'';
  $("#source").innerHTML='<div class="panelhead"><h2>'+icon("book")+'判決原文</h2>'+switcher+'</div><div class="paper"><div class="paper-intro"><span>'+icon(linked?"target":"document")+(linked?"選択中の候補に関連する "+searched.length+" 文":"解析用に区切った本文 "+searched.length+" 文")+'</span></div>'+search+'<div class="source-scroll">'+(excerpt||'<p class="empty">検索に一致する文がありません。</p>')+'</div></div><div class="paper-foot"><span>文を選ぶと引用と発言主体を確認できます。</span>'+arrows+btn("raw","入力原文","textbtn")+'</div>';
}
function loadCase(next){
  if(c?.pdfUrl)URL.revokeObjectURL(c.pdfUrl);
  c=next;if(c.pdfFile)c.pdfUrl=URL.createObjectURL(c.pdfFile);tab="issues";filter="all";selected="";mode="linked";page=0;query="";cap=18;dirty=false;
  render();window.scrollTo({top:0,behavior:"instant"});
}
function setNew(c2){if(dirty && !confirm("編集中の監査記録があります。現在の記録を閉じて別の判決文を開きますか。"))return false;loadCase(c2);return true;}
function setTab(v){tab=v;filter="all";selected="";cap=18;page=0;query="";mode="linked";render();}
function changeRole(id,role){
  const s=byId.get(id);if(!s || !Object.hasOwn(ROLES,role))return false;if(s.role===role)return true;
  const overrides={...c.overrides};if(role===s.autoRole)delete overrides[id];else overrides[id]=role;
  const candidate={...c,overrides,analysis:audit(c.raw,overrides)};
  const updated=new Map(allItems(candidate).map(f=>[f.id,f]));
  const old=new Map(items.map(f=>[f.id,f]));
  const affected=Object.keys(c.reviews).filter(k=>!updated.has(k)||JSON.stringify(updated.get(k))!==JSON.stringify(old.get(k)));
  if(affected.length&&!confirm("発言主体の変更で候補が変わり、関連する "+affected.length+" 件のレビューが取り消されます。続けますか。"))return false;
  c=candidate;for(const k of affected)delete c.reviews[k];dirty=true;render();return true;
}
const dialogs=makeDialogs({get c(){return c;},get selected(){return selected;},get dirty(){return dirty;},item:id=>items.find(f=>f.id===id),sentence:id=>byId.get(id),setNew,changeRole,
  changed(id,toTab){dirty=true;if(toTab){tab=toTab;filter="all";}if(id){selected=id;expanded=true;mode="linked";page=0;}render();},
  saved(){dirty=false;}
});
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-act]");if(!b||b.disabled)return;
  const a=b.dataset.act,id=b.dataset.id;
  try{
    if(a==="workspace"){if(c)$("#workspace").scrollIntoView({block:"start"});return;}
    if(!c)return;
    if(a==="tab"){setTab(id);return;}
    if(a==="more"){cap+=30;render({reindex:false});return;}
    if(a==="select"){expanded=id===selected?!expanded:true;selected=id;mode="linked";page=0;query="";render({reindex:false});return;}
    if(a==="source-mode"){mode=id;page=0;query="";renderSource();return;}
    if(a==="page"){page+=Number(id);renderSource();$("#source .source-scroll").scrollTop=0;return;}
    if(a==="jump"){mode="all";query="";page=Math.floor(c.analysis.sentences.findIndex(s=>s.id===id)/perPage);renderSource();const el=$("#src-"+id);el?.focus({preventScroll:true});el?.scrollIntoView({block:"nearest"});return;}
    await dialogs.action(a,id,b);
  }catch(e){dialogs.error(e);}
});
document.addEventListener("change",e=>{
  if(e.target.id==="filter"){filter=e.target.value;page=0;render({reindex:false});}
});
function searchSource(e){
  if(e.target.id!=="source-q" || e.isComposing || query===e.target.value)return;query=e.target.value;page=0;
  const pos=e.target.selectionStart;renderSource();const q=$("#source-q");q.focus({preventScroll:true});q.setSelectionRange(pos,pos);
}
document.addEventListener("input",searchSource);
document.addEventListener("compositionend",searchSource);
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
for(const el of document.querySelectorAll("[data-icon]"))el.innerHTML=icon(el.dataset.icon);
const release=document.getElementById("source-release");
fetch(release.href,{method:"HEAD"}).then(response=>{if(response.ok && !/text\/html/i.test(response.headers.get("content-type")||""))release.hidden=false;}).catch(()=>{});
try{loadCase(await newCase(DEMOS.reverse.title,DEMOS.reverse.text,{demo:"reverse"}));}
catch(e){$("#findings").textContent="読み込みに失敗しました。HTTPS または localhost で開いてください。 "+e.message;}

