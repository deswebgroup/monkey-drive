'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash,randomBytes}=require('node:crypto');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {BLOCK}=require('../src/storage/adaptive-upload.cjs');
const {RPCMessageToError}=require('telegram/errors');
const rpc=(errorMessage,errorCode=400)=>RPCMessageToError({errorCode,errorMessage},{className:'messages.SendMedia'});
const digest=(data,alg='sha256')=>createHash(alg).update(data).digest('hex');
async function fixture(t,size){
 const folder=await fs.mkdtemp(path.join(os.tmpdir(),'md-stream-'));
 t.after(()=>fs.rm(folder,{recursive:true,force:true}));
 const filename=path.join(folder,'video.mkv'),data=randomBytes(size);
 await fs.writeFile(filename,data);
 const blocks=new Map(),calls=[],docs=[];
 const client={session:{dcId:2},getSender:async()=>({send:async req=>{
  const id=req.fileId.toString();
  if(!blocks.has(id))blocks.set(id,[]);
  blocks.get(id)[req.filePart]=req.bytes;calls.push(req.filePart);
  return true;
 }}),sendFile:async(_,{file})=>{
  const bytes=Buffer.concat(blocks.get(file.id.toString()));
  if(bytes.length<=10*1024**2)assert.equal(file.md5Checksum,digest(bytes,'md5'));
  docs.push(bytes);
  return {id:100+docs.length,document:{size:bytes.length}};
 }};
 const s=new TelegramStorage(client,'peer',{});
 s.detectLimit=async()=>s.limit;s.uploadPacer.wait=async()=>{};
 const run=checkpoint=>s.uploadFile(filename,'Movies','video.mkv',checkpoint);
 return {client,s,run,data,calls,docs,filename};
}
test('segmentos desalineados y reinicio conservan SHA, MD5 y posición exacta',async t=>{
 const {s,run,data,docs}=await fixture(t,BLOCK*10+17);
 s.limit=BLOCK*3+11;
 const prefix=BLOCK+13,parts=[{id:10,size:prefix}];
 const result=await run({parts});
 assert.equal(result.sha256,digest(data));
 assert.deepEqual(Buffer.concat(docs),data.subarray(prefix));
 assert.equal(result.parts[0].id,10);
 assert.equal(result.parts.length,4);
});
test('repara únicamente el índice solicitado dentro del segundo segmento',async t=>{
 const {s,run,client,data,docs,calls}=await fixture(t,BLOCK*5+5);
 s.limit=BLOCK*3;
 const send=client.sendFile;let attempts=0,rejected=0;
 client.sendFile=async(...args)=>{if(++attempts===2)throw rpc('FILE_PART_1_MISSING');return send(...args);};
 const result=await run({rejected:async()=>rejected++});
 assert.equal(rejected,1);assert.deepEqual(calls,[0,1,2,0,1,2,1]);
 assert.equal(result.sha256,digest(data));assert.deepEqual(Buffer.concat(docs),data);
});
test('FLOOD_WAIT al confirmar conserva el archivo y no repite bloques',async t=>{
 const {s,run,client,calls}=await fixture(t,BLOCK*2+1);
 let now=0,rejected=0,attempts=0;
 const c=s.readCooldown=new ReadCooldown(()=>now),wait=c.wait.bind(c);
 c.wait=(signal,cb)=>wait(signal,cb,async ms=>{now+=ms;});
 const send=client.sendFile;
 client.sendFile=async(...args)=>{if(++attempts===1)throw rpc('FLOOD_WAIT_15',420);assert.ok(now>=15000);return send(...args);};
 await run({rejected:async()=>rejected++});
 assert.equal(rejected,1);assert.equal(attempts,2);assert.deepEqual(calls,[0,1,2]);
});
test('un fallo ambiguo no autoriza repetir el documento',async t=>{
 const {run,client}=await fixture(t,123);
 let attempts=0;
 client.sendFile=async()=>{attempts++;throw Error('ECONNRESET');};
 await assert.rejects(run({rejected:()=>assert.fail('respuesta incierta')}),/ECONNRESET/);
 assert.equal(attempts,1);
});
test('no entra en bucle si Telegram vuelve a pedir el mismo bloque',async t=>{
 const {run,client,calls}=await fixture(t,123);
 client.sendFile=async()=>{throw rpc('FILE_PART_0_MISSING');};
 await assert.rejects(run(),/FILE_PART_0_MISSING/);
 assert.deepEqual(calls,[0,0]);
});
test('si cambia el origen durante el envío no confirma el documento',async t=>{
 const {run,client,filename,docs}=await fixture(t,123);
 client.getSender=async()=>({send:async()=>{await fs.appendFile(filename,'x');return true;}});
 await assert.rejects(run(),/Archivo cambió/);assert.equal(docs.length,0);
});
