// Pure formatting for verified snapshots. Pass a fresh Set per conversation or document.
// access=true means the entire audience is verified. Render text literally.
export function mention({kind,id,name},cards,seen,context) {
  if(!['person','dot','chat','project'].includes(kind))return {text:name};
  const label=String(name??'').replace(/^[\s:]+/u,'').trim();
  const result={text:kind==='dot' && label?':'+label:label};
  if(!label || typeof id!=='string' || !id.trim() ||
     context!=='private-owner' || seen.has(kind+':'+id))return result;
  const rows=cards.filter(c=>c.kind===kind && c.id===id);
  const card=rows[0];
  if(rows.length===1 && card.verified===true && card.access===true &&
     /^https:\/\/chatgpt\.com\/space\/page_[\w-]+$/.test(card.url)){
    seen.add(kind+':'+id);
    result.url=card.url;
  }
  return result;
}

export function source({repo,number,url,title,access,verified,pr=false},mixed=false){
  if(typeof title!=='string' || verified!==true || access!==true || !Number.isSafeInteger(number) || number<1 ||
     !/^[\w.-]+\/[\w.-]+$/.test(repo) || repo.split('/').some(x=>/^\.+$/.test(x)) ||
     url!=='https://github.com/'+repo+(pr?'/pull/':'/issues/')+number)return null;
  const short=Array.from(title.replace(/\s+/gu,' ').trim());
  if(!short.length)return null;
  const caption=short.length>60 ? short.slice(0,59).join('')+'…' : short.join('');
  return {text:(mixed?repo+' ':'')+(pr?'PR ':'')+'#'+number+' · '+caption,url};
}

// Plan only. Caller checks freshness, authority and receipts before any action.
export function statusLine(old,item) {
  const {state,fact,next,time,proof,current}=item;
  const colors=new Map([['active','🟢'],['confirmed','🟢'],['waiting','🟡'],['owner','🔴']]);
  const status=colors.get(state) ?? (['paused','idle','unconfirmed'].includes(state)?state:null);
  if(!status || current!==true || ![fact,next,time,proof].every(v=>typeof v==='string' && v.trim()))return null;
  const same=k=>old?.[k]===item[k];
  if(['state','fact','next'].every(same))return null;
  return {fields:[status,fact,next,time,proof],
    reviewNotice:state==='owner' && !(same('state') && same('next'))};
}
