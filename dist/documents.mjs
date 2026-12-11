import {MAX_CHARS} from "./audit.mjs";

export function decodeText(bytes){
  if(bytes[0]===0xff && bytes[1]===0xfe)return new TextDecoder("utf-16le").decode(bytes);
  if(bytes[0]===0xfe && bytes[1]===0xff)return new TextDecoder("utf-16be").decode(bytes);
  try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{return new TextDecoder("shift_jis",{fatal:true}).decode(bytes);}
}
export async function extractPdf(file,progress=()=>{}){
  const pdfjs=await import("./vendor/pdfjs/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdfjs/pdf.worker.min.mjs",import.meta.url).href;
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:new URL("./vendor/pdfjs/cmaps/",import.meta.url).href,cMapPacked:true,useSystemFonts:true,isEvalSupported:false,useWasm:false,useWorkerFetch:true});
  try{
    const pdf=await task.promise;
    const pages=[],empty=[];let count=0;
    for(let i=1;i<=pdf.numPages;i++){
      progress(i,pdf.numPages);
      const page=await pdf.getPage(i),content=await page.getTextContent();
      let t="",last="";
      for(const item of content.items){
        if(typeof item.str!=="string")continue;
        if(/[a-z0-9]$/iu.test(last)&&/^[a-z]/iu.test(item.str))t+=" ";
        t+=item.str;if(item.hasEOL)t+="\n";
        last=item.hasEOL?"":item.str;
      }
      t=t.replace(/[ \t]+\n/gu,"\n").trim();
      pages.push(t);if(!t.replace(/[-−―\s0-9]+/gu,""))empty.push(i);
      count+=t.length+1;page.cleanup();
      if(count>MAX_CHARS)throw Error("PDFの本文が30万文字を超えています。対象ページを分けてください。");
    }
    if(empty.length===pages.length)throw Error("文字を抽出できません。画像のみのPDFは、OCRしたテキストを貼り付けてください。");
    const warnings=empty.length?["文字を抽出できなかったページ　"+empty.slice(0,50).join("、")+(empty.length>50?" ほか":"")]:[];
    return {text:pages.join("\f"),warnings};
  }catch(e){
    if(e.name==="PasswordException")throw Error("パスワード保護されたPDFです。閲覧可能な本文を貼り付けてください。");
    if(e.name==="InvalidPDFException")throw Error("PDF形式を読み取れませんでした。ファイルを確認してください。");
    throw e;
  }finally{await task.destroy();}
}

