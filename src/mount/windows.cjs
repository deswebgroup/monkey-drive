'use strict';
const {spawn,execFile}=require('node:child_process');const {promisify}=require('node:util');const fs=require('node:fs/promises');
const run=promisify(execFile);
function letter(value){if(!/^[D-Z]$/.test(value))throw Error('Letra inválida');return value;}
async function mount({drive,rclone,dav,cache}){
 if(process.platform!=='win32')throw Error('Windows requerido');letter(drive);
 const root=drive+':\\';try{await fs.stat(root);throw Error('Letra ocupada');}catch(e){if(!['ENOENT','ENODEV'].includes(e.code))throw e;}
 const pass=(await run(rclone,['obscure',dav.secret],{windowsHide:true})).stdout.trim();
 const child=spawn(rclone,['mount',':webdav:',drive+':','--webdav-url',dav.url,'--webdav-user','monkey','--webdav-pass',pass,'--dir-cache-time','5s','--attr-timeout','1s','--vfs-cache-mode','full','--cache-dir',cache,'--vfs-cache-max-size','20G','--vfs-cache-min-free-space','10G','--vfs-read-ahead','32M','--buffer-size','8M','--vfs-cache-max-age','1h','--vfs-cache-poll-interval','1m','--vfs-write-back','5s','--contimeout','10s','--timeout','2h','--low-level-retries','1','--retries','1','--volname','Monkey Drive'],{windowsHide:true,stdio:'ignore'});
 let failed=false;child.once('error',()=>{failed=true;});child.once('exit',()=>{failed=true;});
 try{for(let i=0;i<40;i++){if(failed)throw Error('Rclone no pudo montar');try{await fs.stat(root);return child;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Tiempo de montaje agotado');}catch(e){child.kill();throw e;}
}
module.exports={mount,letter};
