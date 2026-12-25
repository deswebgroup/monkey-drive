'use strict';
// Explicit MTProto location, not a bare Document (unsupported by getFileInfo).
function downloadOptions(Api,doc,peer,id,pos,size,block,bigInt){
 return {file:new Api.InputDocumentFileLocation({id:doc.id,accessHash:doc.accessHash,fileReference:doc.fileReference,thumbSize:''}),dcId:doc.dcId,msgData:[peer,id],offset:bigInt(pos),requestSize:block,chunkSize:block,limit:1,fileSize:bigInt(size)};
}
module.exports={downloadOptions};
