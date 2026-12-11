import {ROLES,STATES,DEMOS,parseDocument} from "./audit.mjs";
import {newCase,restoreCase,encodeCase,report,aiOrigin} from "./casefile.mjs";
import {extractPdf,decodeText} from "./documents.mjs";
import {makeAI} from "./ai-dialog.mjs";
import {makeFormal} from "./formal-editor.mjs";
import {$,esc,icon,btn,modal,notify,options,saveFile,err} from "./ui.mjs";

export function makeDialogs(ctx){
  const ai=makeAI(ctx),formal=makeFormal(ctx);
  let draft=null,seq=0;
  function error(e){const m=e instanceof SyntaxError?"JSONを読み取れません。括弧や引用符を確認してください。":e?.message||String(e);if($("#modal").open)err(m);else notify(m);}
  function openInput(){
    draft={isPdf:false,warnings:[]};seq++;
    modal("判決文を開く",'<p>判決の主文と理由を含む本文を入力してください。ファイルの読込みと解析はこの端末で行います。</p><div id="drop" class="dropzone"><input id="in-file" class="file-input" type="file" accept=".txt,.md,.pdf,.json,text/plain,application/pdf,application/json"><label class="btnfile" for="in-file">'+icon("folder")+'ファイルを選ぶ</label><div id="file-status" class="smallnote" role="status">PDF・テキスト・保存済みの監査記録（JSON）をドロップできます。</div></div><label class="field" for="case-title">事件名・文書名</label><input type="text" id="case-title" maxlength="140" placeholder="例　商品代金請求事件"><label class="field" for="case-text">判決本文</label><textarea class="paste" id="case-text" maxlength="300001" placeholder="ここに判決文を貼り付けてください。"></textarea><p class="smallnote">PDFの段組みや縦書きは、抽出後の本文を確認してください。画像のみのページにはOCR済みのテキストが必要です。上限は本文30万文字・ファイル25 MBです。</p><label class="smallnote"><input id="as-court" type="checkbox"> 裁判所の判断から抜粋した本文として、発言主体が未確定の文を補う</label><div class="dlg-actions">'+btn("input-run","監査を開始","btn primary","","list")+'</div><hr class="ruleline"><h3>架空のサンプルを開く</h3><div class="actions">'+btn("demo","条件を逆にたどる例","mini","reverse")+btn("demo","条件どおりに導く例","mini","forward")+'</div>');
  }
  async function file(f){
    if(!f||!$("#in-file"))return;
    if(f.size>25*1024*1024)throw Error("25 MB以下のファイルを選んでください。");
    const token=++seq,active=()=>token===seq&&$("#modal").open&&!!$("#in-file");
    const status=$("#file-status"),run=document.querySelector('[data-act="input-run"]'),area=$("#case-text"),msg=$("#dlg-error");
    msg.classList.remove("show");run.disabled=true;area.disabled=true;
    status.textContent="読み込み中…";let success=false;
    try{
      if(/\.json$/iu.test(f.name)||f.type==="application/json"){
        const restored=await restoreCase(JSON.parse(await f.text()));
        if(active() && ctx.setNew(restored)){$("#modal").close();notify("保存した監査記録を復元しました");}
        return;
      }
      const isPdf=/\.pdf$/iu.test(f.name)||f.type==="application/pdf";
      let text,warnings=[];
      if(isPdf){const d=await extractPdf(f,(i,n)=>{if(active())status.textContent="PDFを読み込み中　"+i+" / "+n+" ページ";});text=d.text;warnings=d.warnings;}
      else if(/\.(txt|md)$/iu.test(f.name)||f.type.startsWith("text/"))text=decodeText(new Uint8Array(await f.arrayBuffer()));
      else throw Error("PDF、テキスト、または保存済みJSONを選んでください。");
      if(text.length>300000)throw Error("本文が30万文字を超えています。争点ごとに分けてください。");
      if(!active())return;
      draft={isPdf,warnings,pdfFile:isPdf?f:null};area.value=text;$("#case-title").value=f.name.replace(/\.[^.]+$/u,"").slice(0,140);
      status.textContent=[f.name+" を読み込みました。本文を確認して「監査を開始」を押してください。",...warnings].join(" ");success=true;
    }finally{if(active()){run.disabled=false;area.disabled=false;if(!success)status.textContent="別のファイルを選ぶか、本文を貼り付けてください。";$("#in-file").value="";}}
  }
  document.addEventListener("change",e=>{if(e.target.id==="in-file")file(e.target.files[0]).catch(error);});
  for(const name of ["dragover","dragleave","drop"])document.addEventListener(name,e=>{
    const zone=e.target.closest?.("#drop");if(!zone)return;e.preventDefault();zone.classList.toggle("drag",name==="dragover");
    if(name==="drop")file(e.dataTransfer.files[0]).catch(error);
  });
  document.addEventListener("input",e=>{if(e.target.id==="case-text"&&draft?.isPdf){draft.isPdf=false;draft.pdfFile=null;draft.warnings=["PDF抽出後に本文が編集されたため、ページ番号の対応は解除されています。"];}}); 
  $("#modal").addEventListener("close",()=>{seq++;});
  function review(id){
    const f=ctx.item(id),r=ctx.c.reviews[id]||{state:"open",note:""};
    const anchors=f.anchors?f.anchors.map(a=>'<div class="quote-box">'+esc(a.id)+'　'+esc(a.quote)+'</div>').join(""):f.refs.map(k=>{const s=ctx.sentence(k);return '<div class="quote-box">'+esc(k)+' · '+ROLES[s.role]+'\n'+esc(s.text)+'</div>';}).join("");
    modal("候補をレビュー",'<h3>'+esc(f.title)+'</h3><p>'+esc(f.why)+'</p>'+(f.origin?'<p class="smallnote">'+aiOrigin[f.origin]+'による解釈。引用は原文照合済みです。</p>':'')+anchors+(f.alternative?'<h3>別の読み</h3><p>'+esc(f.alternative)+'</p>':'')+'<h3>確認する問い</h3><p>'+esc(f.question)+'</p><label class="field" for="review-state">確認状態</label><select id="review-state">'+options(STATES,r.state)+'</select><label class="field" for="review-note">レビューメモ</label><textarea maxlength="4000" id="review-note" placeholder="指摘を採用した理由、別の段落で見つけた根拠など">'+esc(r.note)+'</textarea><div class="dlg-actions">'+btn("review-save","レビューを記録","btn primary",id)+'</div>');
  }
  function source(id){
    const s=ctx.sentence(id);
    modal("原文の照合　"+id,'<p class="smallnote">'+esc(s.label)+(ctx.c.isPdf?'　p.'+s.page:'')+'　文番号 '+s.id+'　文字位置 '+s.start+'–'+s.end+'（UTF-16、終端を含まず）</p><div class="quote-box">'+esc(s.text)+'</div>'+(ctx.c.pdfUrl?'<a class="mini" target="_blank" rel="noopener noreferrer" href="'+esc(ctx.c.pdfUrl)+'#page='+s.page+'">PDFの '+s.page+' ページ目を開く</a>':ctx.c.isPdf?'<p class="smallnote">監査記録には抽出テキストとページ番号が保存されています。</p>':'')+'<label class="field" for="voice">この文の発言主体</label><select id="voice" class="wide-select">'+options(ROLES,s.role)+'</select><p class="smallnote">自動分類　'+ROLES[s.autoRole]+'。変更すると、この文書の監査候補を再計算します。</p><div class="actions">'+btn("voice-save","発言主体を反映","mini",id)+'</div><hr class="ruleline"><div class="actions">'+btn("new-formal","この文を結論に検証","btn primary",id,"formal")+'</div>');
  }
  function guide(){
    const total=ctx.c.analysis.sentences.length,court=ctx.c.analysis.sentences.filter(s=>s.role==="court").length;
    modal("検証方法",'<div class="notice">この文書は '+total+' 文です。裁判所の判断に分類した '+court+' 文から、条件と結論を自動で対応づけた推論は '+ctx.c.analysis.checks.length+' 件です。</div><div class="guide"><article><h3>発言主体と引用</h3><p>見出しと話法を手掛かりに主文・当事者の主張・裁判所の判断・個別意見などを区別します。文を選ぶと原文と発言主体を確認・修正できます。PDFの引用先は抽出テキストです。</p></article><article><h3>命題論理による検算</h3><p>同じ見出し内の先行する裁判所の記述を最大7文参照します。明示された条件文と対応する事実・結論から式を作り、最大12命題の真偽を全探索します。前提の両立不能は別判定です。手動で別の箇所も前提に選べます。</p></article><article><h3>根拠と応答の点検</h3><p>立証不足と積極的認定の連続、認定額の近くにある資料の表現、同一命題の肯否、当事者の主張に対する語句の重なりを調べます。言い換えや参照先を見落とす場合があります。</p></article><article><h3>機械の判断範囲</h3><p>証拠の信用性、経験則、法解釈、判決の当否は人が検討します。反例は選択した前提と式についての結果です。候補0件の場合も未形式化の推論が残ります。</p></article><article><h3>監査記録</h3><p>本文とレビューはこのタブで保持します。「書き出す」から監査記録をJSONで保存すると再開できます。Markdownのレポートと、各形式検証のLean 4コードも出力できます。</p></article></div>');
  }
  async function action(a,id){
    if(a==="close"){$("#modal").close();return;}
    if(a==="open"){openInput();return;}
    if(a==="help"){guide();return;}
    if(a==="review"){review(id);return;}
    if(a==="review-save"){
      const record={state:$("#review-state").value,note:$("#review-note").value};
      ctx.c.reviews[id]=record;ctx.changed();$("#modal").close();notify("レビューを記録しました");return;
    }
    if(a==="sentence"){source(id);return;}
    if(a==="voice-save"){if(ctx.changeRole(id,$("#voice").value)){$("#modal").close();notify("発言主体を反映しました");}return;}
    if(a==="raw"){modal("入力原文",'<p class="smallnote">取り込み時の本文をそのまま表示します。PDFの改ページは「〔改ページ〕」で示します。</p><div class="quote-box">'+esc(ctx.c.raw).replace(/\f/gu,"\n〔改ページ〕\n")+'</div>');return;}
    if(a==="input-run"||a==="demo"){
      const d=a==="demo"?DEMOS[id]:{title:$("#case-title").value,text:$("#case-text").value};
      const inputOptions=a==="demo"?{demo:id}:{...draft};
      if(a==="input-run" && $("#as-court")?.checked){
        inputOptions.overrides=Object.fromEntries(parseDocument(d.text).filter(s=>s.autoRole==="unknown").map(s=>[s.id,"court"]));
      }
      const t=++seq,next=await newCase(d.title,d.text,inputOptions);
      if(t===seq&&$("#modal").open&&ctx.setNew(next)){$("#modal").close();notify("監査結果を表示しました");}return;
    }
    if(a==="export"){
      modal("監査結果を書き出す",'<h3>監査記録（JSON）</h3><p>原文・発言主体の修正・形式化・AIの候補・レビューメモを保存します。「判決文を開く」から再開できます。</p>'+btn("save-json","監査記録を保存","btn primary","","download")+'<hr class="ruleline"><h3>監査レポート（Markdown）</h3><p>各候補の引用、検算結果、反例、レビューをまとめたテキストを保存します。</p>'+btn("save-md","レポートを保存","btn light","","download"));return;
    }
    if(a==="save-json"||a==="save-md"){const base=ctx.c.title.replace(/[\\/:*?"<>|]/gu,"_");if(a==="save-json"){saveFile(base+".handoku.json",JSON.stringify(encodeCase(ctx.c),null,2),"application/json");ctx.saved();}else saveFile(base+"-監査.md",report(ctx.c),"text/markdown;charset=utf-8");notify("ファイルを書き出しました");return;}
    if(formal(a,id))return;
    await ai(a);
  }
  return {action,error};
}

