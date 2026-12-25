'use strict';
async function remoteBlock({client,Api,bigInt,document,offset,size,block}){
 let dc;
 for(let attempt=0;attempt<3;attempt++){
  const doc=await document(attempt>0);
  try{
   const sender=await client.getSender(dc||doc.dcId);
   const location=new Api.InputDocumentFileLocation({id:doc.id,accessHash:doc.accessHash,fileReference:doc.fileReference,thumbSize:''});
   const result=await client.invokeWithSender(new Api.upload.GetFile({location,offset:bigInt(offset),limit:block,precise:false,cdnSupported:false}),sender);
   const b=Buffer.from(result.bytes||[]);if(b.length!==Math.min(block,size-offset))throw Error('Bloque incompleto');return b;
  }catch(e){const m=e.errorMessage||e.message||'';if(e.newDc){dc=e.newDc;continue;}if(/^FILE_REFERENCE/.test(m)&&attempt<2)continue;throw e;}
 }
 throw Error('Referencia remota no recuperable');
}
module.exports={remoteBlock};
