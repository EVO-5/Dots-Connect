const line = maxLength => ({type:'string',minLength:1,maxLength});
export const richFields = {
  heading:line(120),paragraph:line(2000),bold:line(160),
  button:{type:'object',properties:{label:line(48),url:{...line(1024),pattern:'^https://'}},
    required:['label','url'],additionalProperties:false}
};

richFields.buttons={type:'array',minItems:1,maxItems:3,items:richFields.button};
richFields.table={type:'array',minItems:2,maxItems:10,items:{type:'array',minItems:1,maxItems:5,items:line(80)}};

// No raw Telegram payload, markup parser, remote fetch, query secrets or deep links.
function link(value,safe) {
  if (!safe(value,1024) || !value.startsWith("https://") || !/^https:\/\/[a-z0-9.-]+(?:[\/#][^\s?#]*(?:#[^\s?#]+)?)?$/i.test(value) ||
      /[\\%?@]/.test(value)) return null;
  try {
    const u=new URL(value);
    const host=u.hostname;
    if (u.protocol!=='https:' || u.port || u.username || u.password ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
        /\.(?:localhost|internal|local|lan|home|onion|invalid|test|example)$/.test(host) ||
        /(^|\.)xn--/.test(host) || u.href.length>1024) return null;
    return u.href;
  } catch { return null; }
}

export function renderRich(a,safeText) {
  const safe=(x,n)=>typeof x==='string' && x.trim().length>0 && x.length<=n && x.isWellFormed() &&
    !/[\p{Cc}\p{Bidi_Control}<>]/u.test(x) && safeText(x);
  if (!safe(a.heading,120) || !safe(a.paragraph,2000)) return null;
  let text=a.paragraph;
  if ('bold' in a) {
    if (!safe(a.bold,160)) return null;
    const parts=text.split(a.bold);
    if (parts.length!==2) return null;
    text=[parts[0],{type:'bold',text:a.bold},parts[1]].filter(Boolean);
  }
  const blocks=[{type:'heading',size:2,text:a.heading},{type:'paragraph',text}];
  if ('table' in a) {
    const rows=a.table;
    if (!Array.isArray(rows) || rows.length<2 || rows.length>10 ||
        rows.some(row=>!Array.isArray(row) || !row.length || row.length>5 ||
          row.length!==rows[0].length || row.some(cell=>!safe(cell,80)))) return null;
    const cells=rows.map((row,i)=>row.map(text=>({text,align:'left',valign:'middle',
      ...(i===0?{is_header:true}:{})})));
    blocks.push({type:'table',cells,is_bordered:true,is_compact:true});
  }
  if ('button' in a || 'buttons' in a) {
    if ('button' in a && 'buttons' in a) return null;
    const input='button' in a?[a.button]:a.buttons;
    if (!Array.isArray(input) || !input.length || input.length>3) return null;
    const buttons=[];
    for(const b of input){
      if (!b || typeof b!=='object' || Array.isArray(b) ||
          Object.keys(b).sort().join(',')!=='label,url' || !safe(b.label,48)) return null;
      const url=link(b.url,safe);
      if (!url) return null;
      buttons.push({text:b.label,url});
    }
    blocks.push({type:'buttons',buttons});
  }
  return {blocks};
}
