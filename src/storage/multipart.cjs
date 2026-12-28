'use strict';
const {createHash}=require('node:crypto');
const {setTimeout:wait}=require('node:timers/promises');
const {validParts,total,recoveryError}=require('./recovery.cjs');
const {BLOCK}=require('./parallel-read.cjs');
const {floodSeconds,floodKind}=require('./read-cooldown.cjs');
function* segmentRanges(parts,start,end){
 let base=0;
 for(let index=0;index<parts.length;index++){
  const part=parts[index],last=base+part.size-1;
  if(last>=start&&base<=end)yield {part,index,base,lo:Math.max(0,start-base),hi:Math.min(part.size-1,end-base)};
  base+=part.size;if(base>end)break;
 }
}
function errorCode(e){
 const raw=String(e?.errorMessage||e?.code||e?.message||'');
 if(/FLOOD(?:_PREMIUM)?_WAIT/i.test(raw)||e?.segment?.reason==='FLOOD_WAIT'||floodSeconds(e)!==null)return 'FLOOD_WAIT';
 if(/Tiempo de espera remoto agotado|timeout/i.test(raw))return 'TIMEOUT';
 if(/Bloque incompleto/i.test(raw))return 'SHORT_BLOCK';
 const match=raw.match(/\b(?:FILE_REFERENCE(?:_EXPIRED|_INVALID|_\d+_EXPIRED)?|FILE_MIGRATE_\d+|OFFSET_INVALID|LIMIT_INVALID|LOCATION_INVALID|MESSAGE_MISSING|DOCUMENT_MISSING|DOCUMENT_SIZE_MISMATCH|DOCUMENT_LOCATION_MISSING|REMOTE_SIZE_MISMATCH|REMOTE_HASH_MISMATCH)\b/);
 return match?match[0]:'READ_FAILED';
}
function segmentError(cause,index,offset,method){
 const e=recoveryError('SEGMENT_READ_FAILED');e.segment={index,offset,method,reason:floodSeconds(cause)!==null?floodKind(cause):errorCode(cause),seconds:floodSeconds(cause)};if(cause?.cooldownGate)e.cooldownGate=cause.cooldownGate;if(cause?.localCooldown)e.localCooldown=true;return e;
}
// Bounded streaming alternative to raw GetFile. GramJS manages its sender,
// DC and request iterator. No temporary media file or whole-file buffer.
async function* libraryRange({client,Api,bigInt,document,part,start,end,signal}){
 const doc=await document(part,true);
 const file=new Api.InputDocumentFileLocation({id:doc.id,accessHash:doc.accessHash,fileReference:doc.fileReference,thumbSize:''});
 const wanted=end-start+1;
 let received=0;
 const iter=client.iterDownload({file,dcId:doc.dcId,offset:bigInt(start),fileSize:bigInt(part.size),requestSize:BLOCK,chunkSize:BLOCK,limit:Math.ceil(wanted/BLOCK)});
 for await(const chunk of iter){
  signal?.throwIfAborted();const b=Buffer.from(chunk);if(!b.length||b.length>BLOCK)throw recoveryError('REMOTE_SIZE_MISMATCH');
  const take=Math.min(wanted-received,b.length);if(take){received+=take;yield b.subarray(0,take);}if(received===wanted)break;
 }
 if(received!==wanted)throw recoveryError('REMOTE_SIZE_MISMATCH');
}
// Check every document independently, hash the concatenated bytes in order.
// If raw reading fails, resume only the failing segment with GramJS.
// Never publish if the total or full SHA-256 differs.
async function verifyMultipart(entry,{primary,alternate,signal,onProgress=()=>{},onWait=()=>{},onResume=()=>{},cooldown,backoff=ms=>wait(ms,undefined,{signal})}){
 if(!validParts(entry.parts,entry.size)||total(entry.parts)!==entry.size)throw recoveryError('REMOTE_SIZE_MISMATCH');
 const hash=createHash('sha256');let totalBytes=0;
 for(const [index,part] of entry.parts.entries()){
  let offset=0,failures=0,method='MTProto',floods=0;
  while(offset<part.size){
   signal?.throwIfAborted();
   try{
    if(cooldown){await cooldown.wait(signal,until=>onWait(until,totalBytes));onResume();}const reader=method==='MTProto'?primary:alternate;
    for await(const chunk of reader(part,offset,part.size-1,signal)){
     signal?.throwIfAborted();
     if(!Buffer.isBuffer(chunk)||!chunk.length||chunk.length>part.size-offset)throw recoveryError('REMOTE_SIZE_MISMATCH');
     hash.update(chunk);offset+=chunk.length;totalBytes+=chunk.length;failures=0;floods=0;onProgress(totalBytes,{index:index+1,count:entry.parts.length,offset,size:part.size,method});
    }
    if(offset!==part.size)throw recoveryError('REMOTE_SIZE_MISMATCH');
   }catch(e){
    signal?.throwIfAborted();
    if(errorCode(e)==='FLOOD_WAIT'){const seconds=floodSeconds(e);if(!cooldown||seconds===null)throw segmentError(e,index,offset,method);cooldown.observe(e,'verificación');await cooldown.wait(signal,until=>onWait(until,totalBytes));onResume();if(!e.localCooldown&&++floods>=12)throw segmentError(e,index,offset,method);continue;}
    if(alternate&&method==='MTProto'&&offset<part.size){method='GramJS';failures=0;continue;}
    if(offset>=part.size||++failures>=3)throw segmentError(e,index,offset,method);
    await backoff(1000*failures);
   }
  }
 }
 if(totalBytes!==entry.size)throw recoveryError('REMOTE_SIZE_MISMATCH');
 if(hash.digest('hex')!==entry.sha256)throw recoveryError('REMOTE_HASH_MISMATCH');
}
module.exports={segmentRanges,errorCode,segmentError,libraryRange,verifyMultipart};
