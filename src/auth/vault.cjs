'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
function dpapi(operation, value) {
  if(process.platform!=='win32') throw new Error('DPAPI requiere Windows');
  if(!['Protect','Unprotect'].includes(operation)) throw new Error('Operación inválida');
  const script = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $r=[Security.Cryptography.ProtectedData]::"+operation+"($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r))";
  const exe=path.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const result=spawnSync(exe,['-NoProfile','-NonInteractive','-Command',script],{input:value.toString('base64'),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:65536});
  if(result.error || result.status!==0 || !result.stdout.trim()) throw new Error('No se pudo acceder a la bóveda de Windows');
  return Buffer.from(result.stdout.trim(),'base64');
}
function createVault(filename) {
  return {
    async load(){
      let encrypted;
      try{encrypted=await fs.readFile(filename);}catch(e){if(e.code==='ENOENT')return '';throw e;}
      if(!encrypted.length || encrypted.length>65536)throw new Error('Bóveda inválida');
      return dpapi('Unprotect',encrypted).toString('utf8');
    },
    async save(value){
      const encrypted=dpapi('Protect',Buffer.from(value,'utf8'));
      await fs.mkdir(path.dirname(filename),{recursive:true});
      const temp=filename+'.'+randomUUID()+'.tmp';
      try{await fs.writeFile(temp,encrypted,{flag:'wx',mode:0o600});await fs.rename(temp,filename);}
      finally{await fs.rm(temp,{force:true});}
    }
  };
}
module.exports={createVault};
