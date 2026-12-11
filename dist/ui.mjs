export const $=s=>document.querySelector(s);
export const esc=v=>String(v??"").replace(/[&<>"']/gu,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const paths={
  shield:'<path d="m12 3 8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3Z"/><path d="m8.5 12 2.3 2.3 4.8-5"/>',
  folder:'<path d="M3 8V6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v2"/><path d="M3 10h18l-2.3 8H4.5L3 10Z"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  document:'<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v5h4M9 12h6m-6 4h6"/>',
  list:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="m8 9 1 1 2-2m2 1h3m-8 5 1 1 2-2m2 1h3"/>',
  book:'<path d="M3 5c4-.8 6-.5 9 1.5 3-2 5-2.3 9-1.5v13c-4-.8-6-.5-9 1.5-3-2-5-2.3-9-1.5V5Zm9 1.5v13"/>',
  formal:'<rect x="3" y="4" width="5" height="5" rx="1"/><rect x="3" y="15" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><path d="M8 6.5h2c2 0 2 5.5 4 5.5h2M8 17.5h2c2 0 2-5.5 4-5.5"/>',
  evidence:'<path d="M5 3h10l3 3v5M5 3v16h5M8 8h6m-6 4h3"/><circle cx="16" cy="16" r="4"/><path d="m19 19 3 3"/>',
  reply:'<path d="M4 4h13v10H9l-4 3v-3H4z"/><path d="M10 17h6l4 3v-3h1V8h-1"/>',
  conflict:'<path d="M12 3v17M5 6h14M5 6l-3 7h6L5 6Zm14 0-3 7h6l-3-7ZM8 20h8"/>',
  ai:'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm6 12 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1L18 15Z"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
  cross:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 4v16M4 12h16"/>',
  note:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 15 1-3 5-5 2 2-5 5-3 1Z"/>',
  target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V4H4v13h4"/>'
};
export function icon(name){return '<svg aria-hidden="true" class="ico" viewBox="0 0 24 24">'+(paths[name==="manual"?"formal":name]||"")+'</svg>';}
export function btn(act,label,cls="mini",id="",glyph=""){
  return '<button type="button" class="'+esc(cls)+'" data-act="'+esc(act)+'"'+(id?' data-id="'+esc(id)+'"':'')+'>'+(glyph?icon(glyph):"")+esc(label)+'</button>';
}
export function options(values,selected){
  return Object.entries(values).map(([k,v])=>'<option value="'+esc(k)+'"'+(k===selected?' selected':'')+'>'+esc(v)+'</option>').join("");
}
export function err(message){const e=$("#dlg-error");if(e){e.textContent=message;e.classList.add("show");e.scrollIntoView({block:"nearest"});}}
export function notify(message){const el=$("#toast");el.textContent=message;clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.textContent="",3500);}
export function modal(title,body){
  const dlg=$("#modal");
  $("#dialog-body").innerHTML='<div class="dlg-head"><h2 id="dialog-title">'+esc(title)+'</h2><button class="iconbtn" aria-label="閉じる" data-act="close">'+icon("cross")+'</button></div><div class="dlg-content">'+body+'<div id="dlg-error" class="dlg-error" role="alert"></div></div>';
  if(!dlg.open)dlg.showModal();
  dlg.scrollTop=0;
  $("#dialog-title").tabIndex=-1;$("#dialog-title").focus({preventScroll:true});
}
export function saveFile(name,content,type){
  const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement("a");
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true;}catch{return false;}
}

