'use strict';
const {spawn,execFile}=require('node:child_process');const {promisify}=require('node:util');const fs=require('node:fs/promises');
const run=promisify(execFile);
const net=require('node:net'),{randomBytes}=require('node:crypto');
const {normalize}=require('./queue-view.cjs');
const {MAX_WRITES}=require('../storage/transfer-policy.cjs');const {cacheGiB}=require('../storage/performance.cjs');const {diskSpace}=require('../storage/policy.cjs');
async function freePort(){const s=net.createServer();await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve);});const port=s.address().port;await new Promise(r=>s.close(r));return port;}
function letter(value){if(!/^[D-Z]$/.test(value))throw Error('Letra inválida');return value;}
async function mount({drive,rclone,dav,cache,diagnostics,readOnly=false,volumeName='Monkey Drive',performance,cacheSize='20'}){
 if(process.platform!=='win32')throw Error('Windows requerido');letter(drive);
 const root=drive+':\\';try{await fs.stat(root);throw Error('Letra ocupada');}catch(e){if(!['ENOENT','ENODEV'].includes(e.code))throw e;}
 const pass=(await run(rclone,['obscure',dav.secret],{windowsHide:true})).stdout.trim();
 await fs.mkdir(cache,{recursive:true});const target=cacheGiB(cacheSize,cacheSize==='auto'?(await diskSpace(cache)).free:0);const port=await freePort(),rcPassword=randomBytes(32).toString('hex');
 const child=spawn(rclone,['mount',':webdav:',drive+':','--webdav-url',dav.url,'--webdav-user','monkey','--webdav-pass',pass,'--dir-cache-time','5s','--attr-timeout','1s','--vfs-cache-mode','full','--cache-dir',cache,'--vfs-cache-max-size',target+'G','--vfs-cache-min-free-space','10G','--vfs-read-ahead','32M','--buffer-size','8M','--vfs-cache-max-age','12h','--vfs-cache-poll-interval','1m','--vfs-write-back','5s','--transfers',String(performance?.writes||MAX_WRITES),'--rc','--rc-addr','127.0.0.1:'+port,'--rc-user','monkey','--rc-pass',rcPassword,'--contimeout','10s','--timeout','2h','--low-level-retries','1','--retries','1','--volname',volumeName,...(readOnly?['--read-only']:[])],{windowsHide:true,stdio:'ignore'});
 const rc=async(endpoint,args={})=>{const r=await fetch('http://127.0.0.1:'+port+'/'+endpoint,{method:'POST',headers:{Authorization:'Basic '+Buffer.from('monkey:'+rcPassword).toString('base64'),'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('RCLONE_QUEUE');return r.json();};child.queue=async()=>normalize((await rc('vfs/queue')).queue);child.retryVfs=async id=>{if(!Number.isSafeInteger(id)||id<0)throw Error('RCLONE_QUEUE');await rc('vfs/queue-set-expiry',{id,expiry:0});};
 let failed=false;child.once('error',e=>{failed=true;diagnostics?.record(e,{stage:'Rclone'});});child.once('exit',code=>{failed=true;if(code!==0&&code!==null)diagnostics?.record(Error('RCLONE_EXIT'),{stage:'Rclone',exitCode:code});});
 try{for(let i=0;i<40;i++){if(failed)throw Error('Rclone no pudo montar');try{await fs.stat(root);return child;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Tiempo de montaje agotado');}catch(e){child.kill();throw e;}
}
module.exports={mount,letter};
