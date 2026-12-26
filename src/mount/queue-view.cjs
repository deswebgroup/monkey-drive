'use strict';
const {valid}=require('../storage/tree.cjs');
function normalize(queue){if(!Array.isArray(queue))throw Error('Cola Rclone inválida');return queue.filter(q=>valid(q.name)&&Number.isSafeInteger(q.size)&&q.size>=0).map(q=>({id:'vfs:'+q.id,path:q.name,size:q.size,state:q.uploading?'enviando a Monkey Drive':'en espera de Windows',source:'rclone',uploading:!!q.uploading,cancelable:false,progress:null,confirmed:0}));}
function merge(jobs,waiting,{nodes=[],writes=new Map(),fresh=true}={}){
 const index=new Map(nodes.filter(n=>!n.dir).map(n=>[n.path.toLowerCase(),n]));
 const paths=new Map(waiting.map(j=>{const k=j.path.toLowerCase(),n=index.get(k),write=writes.get(k),sameSize=!!n&&n.size===j.size;
 return [k,{...j,state:!fresh?'cola Windows sin actualizar':sameSize?'confirmación Windows pendiente':j.state,remoteIndexed:!!n,remoteSizeMatches:sameSize,writeStatus:write?.status,writeAt:write?.at}];}));
 for(const j of jobs){const k=j.path.toLowerCase(),v=paths.get(k);paths.set(k,{...j,rclonePending:!!v,writeStatus:v?.writeStatus,writeAt:v?.writeAt});}
 return [...paths.values()];
}
module.exports={normalize,merge};
