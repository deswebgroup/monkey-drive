'use strict';
const {createHash}=require('node:crypto');
const MAX_IMAGE_BYTES=3*1024*1024;
function imageMime(p){if(typeof p!=='string')return null;return /\.jpe?g$/i.test(p)?'image/jpeg':/\.png$/i.test(p)?'image/png':/\.webp$/i.test(p)?'image/webp':null;}
function thumbnailKey(n){if(!n||n.dir||!imageMime(n.path)||!Number.isSafeInteger(n.size)||n.size<12||n.size>MAX_IMAGE_BYTES||!Array.isArray(n.parts)||!n.parts.length)return null;return createHash('sha256').update(JSON.stringify([n.size,n.sha256||'',n.parts.map(p=>[p.id,p.size])])).digest('hex');}
function matchesImage(b,mime){if(!Buffer.isBuffer(b)||b.length<12||b.length>MAX_IMAGE_BYTES)return false;if(mime==='image/jpeg')return b[0]===255&&b[1]===216&&b[2]===255;if(mime==='image/png')return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));return mime==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';}
function idle(s){return !s.importing&&!s.busy&&!s.queue?.running&&!s.activity().playbacks&&s.readCooldown.until<=Date.now();}
class Thumbnails{
 constructor(){this.active=false;}
 async get(s,path,key,stillCurrent=()=>true){const n=s.tree.get(path),mime=imageMime(path);if(!key||thumbnailKey(n)!==key)return {state:'missing'};if(this.active||!idle(s))return {state:'deferred'};this.active=true;try{const signal=AbortSignal.timeout(15000),chunks=[];let total=0;for await(const b of s.read(n,0,n.size-1,signal,{preview:true,report:false})){signal.throwIfAborted();if(!stillCurrent()||!idle(s))return {state:'deferred'};total+=b.length;if(total>n.size)return {state:'missing'};chunks.push(b);}if(!stillCurrent()||thumbnailKey(s.tree.get(path))!==key)return {state:'missing'};const bytes=Buffer.concat(chunks);if(bytes.length!==n.size||!matchesImage(bytes,mime))return {state:'missing'};return {state:'ready',key,url:'data:'+mime+';base64,'+bytes.toString('base64')};}catch{return {state:'deferred'};}finally{this.active=false;}}
}
module.exports={imageMime,thumbnailKey,matchesImage,Thumbnails,MAX_IMAGE_BYTES};
