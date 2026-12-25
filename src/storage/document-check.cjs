'use strict';
function documentOf(msg){return msg?.media?.document||msg?.document;}
function checkedDocument(msg,p){
 if(!msg||msg.className==='MessageEmpty')throw Error('MESSAGE_MISSING');
 const d=documentOf(msg);if(!d)throw Error('DOCUMENT_MISSING');
 if(Number(d.size)!==Number(p.size))throw Error('DOCUMENT_SIZE_MISMATCH');
 if(!d.id||!d.accessHash||!d.fileReference||!d.dcId)throw Error('DOCUMENT_LOCATION_MISSING');
 return d;
}
async function missingNodes(nodes,getMessages){
 const ids=[...new Set(nodes.flatMap(n=>(n.parts||[]).map(p=>p.id)))];
 const missing=new Set();
 for(let i=0;i<ids.length;i+=100){
  const batch=ids.slice(i,i+100),rows=await getMessages(batch);
  if(!Array.isArray(rows)||rows.length!==batch.length)throw Error('SYNC_INCOMPLETE');
  for(let j=0;j<batch.length;j++){const m=rows[j];if(m?.className==='MessageEmpty'&&m.id===batch[j])missing.add(batch[j]);else if(m===undefined||m===null)throw Error('SYNC_UNCERTAIN');else if(m.id!==batch[j])throw Error('SYNC_ID_MISMATCH');}
 }
 return nodes.filter(n=>n.dir||!(n.parts||[]).some(p=>missing.has(p.id)));
}
module.exports={documentOf,checkedDocument,missingNodes};
