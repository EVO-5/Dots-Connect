// Outgoing files leave headroom below the inbound attachment ceiling.
export const attachmentLimit = 128 * 1024;
export const fileLimit = 125_000;
const maxEncoded = 4 * Math.ceil(fileLimit / 3);
const formats = {
  photo: {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'},
  document: {pdf:'application/pdf',txt:'text/plain',csv:'text/csv',md:'text/markdown',zip:'application/zip',json:'application/json'},
  audio: {mp3:'audio/mpeg',m4a:'audio/mp4'},
  video: {mp4:'video/mp4'},
  voice: {ogg:'audio/ogg'}
};
const string = maxLength => ({type:'string',minLength:1,maxLength});
export const mediaFields = {
  kind:{type:'string',enum:Object.keys(formats)},
  filename:string(120),base64:string(maxEncoded),caption:string(1024),caption_bold:string(160)
};
export function prepareMedia(a,safe) {
  const {kind,filename,base64,caption,caption_bold:bold}=a;
  if (typeof kind!=='string' || !Object.hasOwn(formats,kind) || typeof filename!=='string' ||
      !/^[\p{L}\p{N}_-][\p{L}\p{N} ._()-]{0,118}$/u.test(filename) || !filename.includes('.') ||
      !safe(filename) || typeof base64!=='string' || !base64.length) return null;
  const ext=filename.split('.').at(-1).toLowerCase();
  if (!Object.hasOwn(formats[kind],ext)) return null;
  if (base64.length>maxEncoded) return {error:'file_size_limit'};
  let raw;
  try { raw=atob(base64); }
  catch { return null; }
  if (raw.length>fileLimit) return {error:'file_size_limit'};
  if (btoa(raw)!==base64 || !safe(raw)) return null;
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));

  const fields={};
  if ('caption' in a) {
    if (!safe(caption) || !caption.trim() || caption.length>1024 || !caption.isWellFormed()) return null;
    fields.caption=caption;
  }
  if ('caption_bold' in a) {
    if (!safe(bold) || !bold.trim() || bold.length>160 || !bold.isWellFormed() ||
        !caption || !caption.includes(bold) || caption.indexOf(bold)!==caption.lastIndexOf(bold)) return null;
    fields.caption_entities=[{type:'bold',offset:caption.indexOf(bold),length:bold.length}];
  }
  return {
    method:'send'+kind[0].toUpperCase()+kind.slice(1),
    identity:[kind,filename,base64,fields],
    body(route) {
      const data=new FormData();
      for(const [key,value] of Object.entries({...route,...fields}))
        data.set(key,typeof value==='string'?value:JSON.stringify(value));
      data.set(kind,new Blob([bytes],{type:formats[kind][ext]}),filename);
      return data;
    }
  };
}
