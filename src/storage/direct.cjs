'use strict';
const {documentOf}=require('./document-check.cjs');
const {safeName}=require('./catalog.cjs');
const ROOT='Telegram Direct';
const mediaExtensions=/\.(?:mkv|mp4|m4v|mov|avi|webm|mpeg|mpg|ts|m2ts|wmv|flv|3gp|ogv)$/i;
const posterExtensions=/\.(?:jpe?g|png|webp)$/i;
const posterMimes={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
function directCandidate(msg){
 const doc=documentOf(msg),size=Number(doc?.size),name=doc?.attributes?.find(a=>typeof a.fileName==='string')?.fileName;
 if(!doc||!Number.isSafeInteger(msg.id)||msg.id<=0||!Number.isSafeInteger(size)||size<=0)return null;
 if(/^\s*Monkey Drive(?:\s|$)/i.test(msg.message||'')||/^segment-\d+\.bin$/i.test(name||''))return null;
 const mime=String(doc.mimeType||'').toLowerCase();
 const poster=Object.hasOwn(posterMimes,mime)||(mime==='application/octet-stream'&&posterExtensions.test(name||''));
 if(!poster&&!mime.startsWith('video/')&&!mediaExtensions.test(name||''))return null;
 const ext=poster?(posterMimes[mime]||name.match(posterExtensions)[0]):({'video/webm':'.webm','video/x-matroska':'.mkv','video/quicktime':'.mov','video/x-msvideo':'.avi','video/mpeg':'.mpeg','video/mp4':'.mp4'})[mime]|| (mediaExtensions.test(name||'')?name.match(mediaExtensions)[0]:'.bin');
 const filename=safeName(name)&&name!=='.'&&name!=='..'&&(poster?posterExtensions.test(name):mediaExtensions.test(name))?name:'Telegram-'+msg.id+ext;
 return {path:ROOT+'/'+filename,dir:false,size,parts:[{id:msg.id,size}],source:'telegram-direct',recovered:true};
}
function importDirect(nodes,messages,jobs=[]){
 const next=nodes.slice(),paths=new Set(next.map(n=>n.path.toLowerCase())),ids=new Set([...next,...jobs].flatMap(n=>(n.parts||[]).map(p=>p.id))),blocked=new Set(jobs.map(j=>j.path.toLowerCase()));
 const root=next.find(n=>n.path.toLowerCase()===ROOT.toLowerCase());
 if(root&&!root.dir)throw Error('Raíz Telegram Direct ocupada');
 if(!root){next.push({path:ROOT,dir:true});paths.add(ROOT.toLowerCase());}
 let added=0;
 for(const msg of messages.slice().sort((a,b)=>a.id-b.id)){
  const n=directCandidate(msg);if(!n||ids.has(msg.id))continue;
  if(paths.has(n.path.toLowerCase())||blocked.has(n.path.toLowerCase())){
   const name=n.path.split('/').at(-1),dot=name.lastIndexOf('.'),stem=dot>0?name.slice(0,dot):name,ext=dot>0?name.slice(dot):'';
   let i=0;do{const suffix=' ('+msg.id+(i?'-'+i:'')+')';n.path=ROOT+'/'+stem.slice(0,Math.max(1,180-suffix.length-ext.length))+suffix+ext;i++;}while(paths.has(n.path.toLowerCase())||blocked.has(n.path.toLowerCase()));
  }
  paths.add(n.path.toLowerCase());ids.add(msg.id);next.push(n);added++;
 }
 return {nodes:next,added};
}
module.exports={ROOT,directCandidate,importDirect};
