'use strict';
const {createHash}=require('node:crypto');
const MAX_IMAGE_BYTES=3*1024*1024;
function imageMime(p){if(typeof p!=='string')return null;return /\.jpe?g$/i.test(p)?'image/jpeg':/\.png$/i.test(p)?'image/png':/\.webp$/i.test(p)?'image/webp':null;}
function thumbnailKey(n){if(!n||n.dir||!imageMime(n.path)||!Number.isSafeInteger(n.size)||n.size<12||n.size>MAX_IMAGE_BYTES||!Array.isArray(n.parts)||!n.parts.length)return null;return createHash('sha256').update(JSON.stringify([n.size,n.sha256||'',n.parts.map(p=>[p.id,p.size])])).digest('hex');}
function matchesImage(b,mime){if(!Buffer.isBuffer(b)||b.length<12||b.length>MAX_IMAGE_BYTES)return false;if(mime==='image/jpeg')return b[0]===255&&b[1]===216&&b[2]===255;if(mime==='image/png')return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));return mime==='image/webp'&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';}
// Bound decoded dimensions before exposing raster data to the isolated renderer.
function dimensions(b,mime){
 if(!matchesImage(b,mime))return null;
 if(mime==='image/png'){if(b.length<24||b.toString('ascii',12,16)!=='IHDR')return null;return [b.readUInt32BE(16),b.readUInt32BE(20)];}
 if(mime==='image/webp'){
  if(b.length<25)return null;const kind=b.toString('ascii',12,16);
  if(kind==='VP8X'&&b.length>=30)return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
  if(kind==='VP8L'&&b[20]===0x2f){const bits=b.readUInt32LE(21);return [1+(bits&0x3fff),1+((bits>>>14)&0x3fff)];}
  if(kind==='VP8 '&&b.length>=30&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a)return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];
  return null;
 }
 for(let p=2;p+3<b.length;){
  if(b[p++]!==255)return null;while(p<b.length&&b[p]===255)p++;const marker=b[p++];if(marker===0xda||marker===0xd9)return null;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;if(p+2>b.length)return null;const len=b.readUInt16BE(p);if(len<2||p+len>b.length)return null;
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(len<7)return null;return [b.readUInt16BE(p+5),b.readUInt16BE(p+3)];}p+=len;
 }return null;
}
function safeRaster(b,mime){const d=dimensions(b,mime);return !!d&&d.every(n=>Number.isSafeInteger(n)&&n>0&&n<=4096)&&d[0]*d[1]<=12000000;}
function idle(s){return !s.importing&&!s.busy&&!s.queue?.running&&!s.activity().playbacks&&s.readCooldown.until<=Date.now();}
class Thumbnails{
 constructor(){this.active=false;}
 async get(s,path,key,stillCurrent=()=>true){const n=s.tree.get(path),mime=imageMime(path);if(!key||thumbnailKey(n)!==key)return {state:'missing'};if(this.active||!idle(s))return {state:'deferred'};this.active=true;try{const signal=AbortSignal.timeout(15000),chunks=[];let total=0;for await(const b of s.read(n,0,n.size-1,signal,{preview:true,report:false})){signal.throwIfAborted();if(!stillCurrent()||!idle(s))return {state:'deferred'};total+=b.length;if(total>n.size)return {state:'missing'};chunks.push(b);}if(!stillCurrent()||thumbnailKey(s.tree.get(path))!==key)return {state:'missing'};const bytes=Buffer.concat(chunks);if(bytes.length!==n.size||!safeRaster(bytes,mime))return {state:'missing'};return {state:'ready',key,url:'data:'+mime+';base64,'+bytes.toString('base64')};}catch{return {state:'deferred'};}finally{this.active=false;}}
}
module.exports={imageMime,thumbnailKey,matchesImage,dimensions,safeRaster,Thumbnails,MAX_IMAGE_BYTES};
