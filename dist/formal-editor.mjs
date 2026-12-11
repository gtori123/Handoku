import {checkModel,leanFile} from "./casefile.mjs";
import {formalCheck,ROLES} from "./audit.mjs";
import {resultNames} from "./logic.mjs";
import {$,esc,btn,modal,saveFile,notify} from "./ui.mjs";

export function makeFormal(ctx){
  let model=null,entryId="",pending=false;
  function verdict(r,m){
    const message=r.status==="counterexample"?"すべての前提が真で、結論が偽になる場合があります。":r.status==="inconsistent"?"前提を同時に真にできません。時点・対象・命題の定義を照合してください。":"前提がすべて真になる場合には、必ず結論が真になります。";
    const terms=new Map(m.symbols.map(x=>[x.symbol,x.label]));
    const witness=r.witness?'<h3>反例の一つ</h3><div class="witness">'+Object.entries(r.witness).map(([s,v])=>'<code>'+esc(s)+' = '+(v?"真":"偽")+'</code>').join("")+'</div><p>'+Object.entries(r.witness).map(([s,v])=>'「'+esc(terms.get(s))+'」を'+(v?"真":"偽")+'とする').join("、")+'場合です。</p>':'';
    return '<section class="verdict '+(r.status==="entailed"?'good':'')+'"><strong>'+resultNames[r.status]+'</strong><p>'+message+'</p><p>全 '+r.total+' 通り ｜ 前提を満たす '+r.supported+' 通り ｜ 反例 '+r.counterCount+' 通り</p>'+witness+'</section>';
  }
  function show(){
    const r=formalCheck(model);
    function sourceRow(x,label){const src=ctx.sentence(x.ref);return '<div class="review-source"><b>'+label+'　<code>'+esc(x.formula)+'</code></b><div class="smallnote">'+esc(src.id)+' · '+ROLES[src.role]+'</div><div class="quote-text">'+esc(src.text)+'</div></div>';}
    const editLabel=entryId||pending?"形式化を編集":"別の形式化を試す";
    modal("形式検証の内訳",'<p>原文と命題の対応を確かめてから、検算結果を読んでください。</p>'+verdict(r,model)+'<h3>命題の意味</h3>'+model.symbols.map(x=>'<div><code class="codechip">'+esc(x.symbol)+'</code>　'+esc(x.label)+'</div>').join("")+'<h3>使った原文と式</h3>'+model.premises.map((p,i)=>sourceRow(p,"前提 "+(i+1))).join("")+sourceRow(model.conclusion,"結論")+'<p class="smallnote">反例は式上の可能性です。事実の真偽、証拠の重さ、法的な当否は、人が原文と照合します。</p><div class="actions">'+btn("formula-edit",editLabel,"mini")+btn("lean","Lean 4 形式で保存","mini","","download")+'</div>'+(pending?'<div class="dlg-actions">'+btn("formula-save","この検証を記録","btn primary")+'</div>':''));
  }
  function refRow(r,idx,goal){
    return '<div class="editor-row '+(goal?'goal':'')+'"><input type="text" list="f-sources" aria-label="'+(goal?'結論':'前提 '+(idx+1))+'の文番号" data-row-ref value="'+esc(r.ref)+'" placeholder="文番号 S001"><input type="text" aria-label="'+(goal?'結論':'前提 '+(idx+1))+'の式" maxlength="160" data-row-formula value="'+esc(r.formula)+'" placeholder="A → B">'+(goal?'':btn("formula-drop","削除","mini",String(idx)))+'</div>';
  }
  function legendRow(s,i){
    return '<div class="legend-row"><input type="text" maxlength="12" aria-label="命題記号 '+(i+1)+'" value="'+esc(s.symbol)+'" data-symbol placeholder="A"><input type="text" maxlength="240" aria-label="命題の意味 '+(i+1)+'" value="'+esc(s.label)+'" data-label placeholder="命題の日本語の意味">'+btn("symbol-drop","削除","mini",String(i))+'</div>';
  }
  function editor(){
    const sources=ctx.c.analysis.sentences.map(s=>'<option value="'+s.id+'" label="'+esc(ROLES[s.role]+"　"+s.text.slice(0,48))+'"></option>').join("");
    modal("原文を形式化する",'<p>前提と結論の文番号を選び、各文の意味を命題と論理式で表してください。</p><datalist id="f-sources">'+sources+'</datalist><h3>命題と意味</h3><div id="legend">'+model.symbols.map(legendRow).join("")+'</div>'+btn("symbol-add","命題を追加","textbtn","","plus")+'<h3>前提</h3><div id="f-premises">'+model.premises.map((p,i)=>refRow(p,i,false)).join("")+'</div>'+btn("formula-add","前提を追加","textbtn","","plus")+'<h3>結論</h3><div id="f-goal">'+refRow(model.conclusion,0,true)+'</div><div id="f-quotes"></div><p class="smallnote">演算子は ¬（否定）・∧（かつ）・∨（または）・→（ならば）。キーボードでは !、&amp;、|、-&gt; も使えます。最大12命題、16前提。</p><div class="dlg-actions">'+btn("formula-run","全組み合わせを検算","btn primary","","formal")+'</div>');
    refreshQuotes();
  }
  function refreshQuotes(){
    const refs=[...document.querySelectorAll("[data-row-ref]")].map(x=>x.value.trim().toUpperCase());
    const target=$("#f-quotes");if(!target)return;
    target.innerHTML='<details><summary>指定した原文を照合</summary>'+[...new Set(refs)].map(id=>ctx.sentence(id)).filter(Boolean).map(s=>'<div class="review-source"><span class="sid">'+s.id+'</span>　'+esc(s.text)+'</div>').join("")+'</details>';
  }
  document.addEventListener("change",e=>{if(e.target.hasAttribute("data-row-ref"))refreshQuotes();});
  function read(){
    function ref(el){return {ref:el.querySelector("[data-row-ref]").value.trim().toUpperCase(),formula:el.querySelector("[data-row-formula]").value.trim()};}
    model={premises:[...document.querySelectorAll("#f-premises .editor-row")].map(ref),conclusion:ref($("#f-goal .editor-row")),symbols:[...document.querySelectorAll("#legend .legend-row")].map(el=>({symbol:el.querySelector("[data-symbol]").value.trim().toUpperCase(),label:el.querySelector("[data-label]").value.trim()}))};
  }
  return function act(a,id){
    if(a==="verify"){
      const f=ctx.item(id);model=structuredClone(f.model);entryId=f.type==="manual"?f.id:"";pending=false;show();return true;
    }
    if(a==="new-formal"){
      const sentence=ctx.sentence(id)||ctx.c.analysis.sentences.find(s=>s.role==="court")||ctx.c.analysis.sentences[0];
      model={symbols:[{symbol:"A",label:""},{symbol:"B",label:""}],premises:[{ref:"",formula:""}],conclusion:{ref:sentence.id,formula:""}};entryId="";pending=true;editor();return true;
    }
    if(a==="lean"){saveFile("handoku-"+model.conclusion.ref+".lean",leanFile(model),"text/plain;charset=utf-8");notify("検算用のLean 4ファイルを書き出しました");return true;}
    if(!a.startsWith("formula-")&&!a.startsWith("symbol-"))return false;
    if(a==="formula-edit"){pending=true;editor();return true;}
    if(a==="formula-save"){
      const m=checkModel(model,ctx.c.analysis.sentences);
      if(!entryId && ctx.c.manual.length>=1000)throw Error("手動検証は1文書1,000件までです。");
      if(!entryId)entryId="manual-"+(Math.max(0,...ctx.c.manual.map(x=>Number(x.id.slice(7))))+1);
      const old=ctx.c.manual.find(x=>x.id===entryId);
      if(old){if(JSON.stringify(old.model)!==JSON.stringify(m) && ctx.c.reviews[entryId])ctx.c.reviews[entryId].state="open";old.model=m;}
      else ctx.c.manual.push({id:entryId,model:m});
      ctx.changed(entryId,"formal");$("#modal").close();notify("形式検証を監査記録に追加しました");return true;
    }
    read();
    if(a==="formula-run"){model=checkModel(model,ctx.c.analysis.sentences);pending=true;show();return true;}
    if(a==="formula-drop")model.premises.splice(Number(id),1);
    if(a==="symbol-drop")model.symbols.splice(Number(id),1);
    if(a==="formula-add"){if(model.premises.length>=16)throw Error("前提は16個までです。");model.premises.push({ref:"",formula:""});}
    if(a==="symbol-add"){if(model.symbols.length>=12)throw Error("命題は12種類までです。");let i=0;while(model.symbols.some(x=>x.symbol===String.fromCharCode(65+i)))i++;model.symbols.push({symbol:String.fromCharCode(65+i),label:""});}
    pending=true;editor();return true;
  };
}

