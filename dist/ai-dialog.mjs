import {modelSchema,modelPromptFor,splitRanges,promptFor,readAiResponse,mergeAi} from "./casefile.mjs";
import {$,esc,modal,btn,notify,copyText,saveFile} from "./ui.mjs";

const capabilities={expectedInputs:[{type:"text",languages:["ja"]}],expectedOutputs:[{type:"text",languages:["ja"]}]};
export function makeAI(ctx){
  let run=null,doc=null,ranges=[],range=0,iteration=0,availability="unavailable";
  function stop(){iteration++;if(run)run.abort();run=null;}
  function isHere(c,token){return doc===c && ctx.c===c && token===iteration && !!$("#ai-status") && $("#modal").open;}
  async function start(){
    stop();doc=ctx.c;ranges=splitRanges(doc.analysis.sentences);range=0;
    const chosen=ctx.item(ctx.selected)?.primary;
    if(chosen){const n=ranges.findIndex(batch=>batch.some(s=>s.id===chosen));if(n>=0)range=n;}
    const opts=ranges.map((g,i)=>'<option value="'+i+'"'+(i===range?' selected':'')+'>'+g[0].id+' 〜 '+g[g.length-1].id+'（'+g.length+'文）</option>').join("");
    modal("判決文をAIで精読",'<p>対象範囲の論証を読み、別の説明と確認事項を挙げます。候補には本文と逐語一致した引用が必要です。</p><label class="field" for="ai-range">精読する範囲</label><select id="ai-range" class="wide-select">'+opts+'</select><h3>端末内のAIを使う</h3><p class="smallnote" id="ai-status" role="status">このブラウザの対応状況を確認しています。</p><button class="btn light" id="ai-local" data-act="ai-local" disabled>端末内AIで精読</button><hr class="ruleline"><h3>ChatGPTなどで精読する</h3><p class="smallnote">依頼文に選択範囲の原文が含まれます。利用するAIに自分で貼り付け、返ってきたJSONを下に入力してください。</p><div class="actions">'+btn("ai-copy","依頼文をコピー","mini","","copy")+btn("ai-download","依頼文を保存","mini","","download")+'</div><label class="field" for="ai-json">AIの回答（JSON）</label><textarea id="ai-json" class="mono" rows="4" placeholder="回答のJSONを貼り付け"></textarea><div class="dlg-actions">'+btn("ai-import","原文と照合して取り込む","btn primary")+'</div>');
    const token=iteration,c=doc;
    try{
      const api=globalThis.LanguageModel;
      const status=api?.availability?await api.availability(capabilities):"unavailable";
      if(!isHere(c,token))return;availability=status;
      const ready=["available","downloadable","downloading"].includes(status);
      $("#ai-status").textContent=ready?(status==="available"?"日本語の端末内モデルが使用できます。":"初回にブラウザがモデルをダウンロードします。判決本文は端末内で処理します。"):"この環境では日本語の端末内モデルを利用できません。下の依頼文を使えます。";
      $("#ai-local").disabled=!ready;$("#ai-local").textContent=status==="downloadable"?"モデルを準備して精読":"端末内AIで精読";
    }catch{if(isHere(c,token))$("#ai-status").textContent="端末内モデルの利用可否を確認できません。下の依頼文を使えます。";}
  }
  function commit(data,origin){
    const newRows=mergeAi(ctx.c,data,ranges[range],origin);
    if(!newRows.length){notify(data.findings.length?"同じ候補は取り込み済みです":"AIの回答に監査候補はありませんでした");return;}
    ctx.changed(newRows[0].id,"ai");$("#modal").close();notify(newRows.length+"件の引用を照合し、候補を追加しました");
  }
  $("#modal").addEventListener("close",stop);
  document.addEventListener("change",e=>{if(e.target.id==="ai-range"){range=Number(e.target.value);$("#ai-json").value="";}});
  return async function action(a){
    if(a==="ai-dialog"){await start();return true;}
    if(!["ai-copy","ai-download","ai-import","ai-local"].includes(a))return false;
    const prompt=promptFor(ranges[range],doc.digest);
    if(a==="ai-copy"){
      if(await copyText(prompt))notify("選択範囲の精読依頼をコピーしました");
      else{saveFile("handoku-ai-prompt.txt",prompt,"text/plain;charset=utf-8");notify("依頼文をテキストファイルで保存しました");}
      return true;
    }
    if(a==="ai-download"){saveFile("handoku-ai-prompt.txt",prompt,"text/plain;charset=utf-8");return true;}
    if(a==="ai-import"){commit(readAiResponse($("#ai-json").value),"import");return true;}
    if(run || availability==="unavailable")return true;
    const c=doc,token=iteration,abort=new AbortController();run=abort;
    const status=$("#ai-status");$("#ai-local").disabled=true;$("#ai-range").disabled=true;
    status.textContent="端末内モデルを準備しています…";let session;
    try{
      session=await globalThis.LanguageModel.create({...capabilities,signal:abort.signal,monitor(m){
        m.addEventListener("downloadprogress",e=>{if(isHere(c,token))status.textContent="モデルの準備　"+Math.round(e.loaded*100)+"%";});
      }});
      if(!isHere(c,token))return true;
      status.textContent="選択範囲を精読しています…";
      const response=await session.prompt(modelPromptFor(ranges[range]),{responseConstraint:modelSchema,signal:abort.signal});
      if(isHere(c,token))commit({schema:"handoku.ai.v1",document:c.digest,findings:readAiResponse(response).findings},"local");
    }catch(e){if(isHere(c,token)&&e.name!=="AbortError")throw Error("端末内AIの出力を取り込めませんでした。範囲または回答を確認してください。 "+e.message);}
    finally{
      session?.destroy();if(run===abort)run=null;
      if(isHere(c,token)){$("#ai-range").disabled=false;$("#ai-local").disabled=false;status.textContent="端末内での処理が終了しました。";}
    }
    return true;
  };
}

