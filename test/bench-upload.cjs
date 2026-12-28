'use strict';
// Standalone benchmark. The sender acknowledges in memory, without a Telegram session.
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const fs=require('node:fs/promises'),crypto=require('node:crypto'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const MiB=1024**2;
async function run(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'md-bench-'));
 const file=path.join(dir,'video.mkv'),open=fs.open;
 try{
  const data=crypto.randomBytes(128*MiB);
  const expected=crypto.createHash('sha256').update(data).digest('hex');
  await fs.writeFile(file,data);
  let reads,writes;
  fs.open=async(...args)=>{
   const f=await open(...args);
   for(const k of ['read','write']){
    const orig=f[k].bind(f);
    f[k]=async(...a)=>{
     const result=await orig(...a);
     reads+=result.bytesRead||0;writes+=result.bytesWritten||0;
     return result;
    };
   }
   return f;
  };
  for(const segments of [1,4])for(let i=0;i<3;i++){
   reads=writes=0;
   let first,blocks=0,docs=0;
   const s=new TelegramStorage({
    session:{dcId:2},
    getSender:async()=>({send:async()=>{first??=performance.now()-start;blocks++;return true;}}),
    sendFile:async()=>({id:++docs,document:{size:data.length/segments}})
   },'peer',{});
   s.limit=data.length/segments;s.detectLimit=async()=>s.limit;s.uploadPacer.wait=async()=>{};
   const start=performance.now();
   const result=await s.uploadFile(file,'Movies','video.mkv');
   assert.equal(result.sha256,expected);assert.equal(docs,segments);assert.equal(blocks,256);
   console.log({segments,readMiB:reads/MiB,writeMiB:writes/MiB,firstMs:+first.toFixed(1),totalMs:Math.round(performance.now()-start)});
  }
 }finally{fs.open=open;await fs.rm(dir,{recursive:true,force:true});}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
