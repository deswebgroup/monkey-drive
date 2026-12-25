'use strict';
const MiB=1024*1024;
// Conservative fallback: 4000 or 8000 MTProto parts of 512 KiB.
function segmentLimit(premium,config){
 const fallback=premium===true?8000:4000;
 const key=premium===true?'upload_max_fileparts_premium':'upload_max_fileparts_default';
 const n=config?.[key];
 return Math.min(fallback,Number.isSafeInteger(n)&&n>0?n:fallback)*512*1024;
}
function nextSize(remaining,limit){if(!Number.isSafeInteger(remaining)||remaining<0||!Number.isSafeInteger(limit)||limit<=0)throw Error('Tamaño inválido');return Math.min(remaining,limit);}
async function copyRange(source,target,offset,size,hash,signal){
 const buf=Buffer.alloc(Math.min(MiB,size));let done=0;
 while(done<size){signal?.throwIfAborted();const want=Math.min(buf.length,size-done);const {bytesRead}=await source.read(buf,0,want,offset+done);if(!bytesRead)throw Error('Archivo incompleto');const chunk=buf.subarray(0,bytesRead);hash.update(chunk);if(target){let written=0;while(written<bytesRead){const r=await target.write(chunk,written,bytesRead-written);if(!r.bytesWritten)throw Error('Escritura incompleta');written+=r.bytesWritten;}}done+=bytesRead;}
}
module.exports={segmentLimit,nextSize,copyRange};
