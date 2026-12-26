'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{createWriteStream,createReadStream}=require('node:fs');
const {Readable,Transform}=require('node:stream'),{pipeline}=require('node:stream/promises');
const {diskSpace,canStage}=require('../storage/policy.cjs');
const REPO='deswebgroup/monkey-drive', MAX=500*1024*1024;
function version(v){const alpha=/^0\.1\.0-alpha\.([1-9]\d{0,5})$/.exec(v);if(alpha)return [0,1,0,Number(alpha[1])];const stable=/^(1|[2-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/.exec(v);return stable?[Number(stable[1]),Number(stable[2]),Number(stable[3]),0]:null;}
function compare(a,b){const x=version(a),y=version(b);for(let i=0;i<4;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;}
function selectRelease(list,current){if(!version(current)||!Array.isArray(list))return null;
 return list.flatMap(r=>{const m=/^Monkey Drive (\S+) \| Build \d+\.\d+$/.exec(r.name||'');if(!m||r.draft||!version(m[1])||compare(m[1],current)<=0||!/^alpha-build-\d+-\d+$/.test(r.tag_name))return [];if(m[1].includes('-alpha.')&&!r.prerelease)return [];
 const x=r.assets?.find(a=>a.name==='MonkeyDrive-Setup.exe'&&a.state==='uploaded');const url='https://github.com/'+REPO+'/releases/download/'+r.tag_name+'/MonkeyDrive-Setup.exe';
 if(!x||x.browser_download_url!==url||!/^sha256:[a-f0-9]{64}$/.test(x.digest||'')||!Number.isSafeInteger(x.size)||x.size<=0||x.size>MAX)return [];
 return [{version:m[1],url,sha:x.digest.slice(7),size:x.size}];}).sort((a,b)=>compare(b.version,a.version))[0]||null;
}
async function hashFile(file){const h=createHash('sha256');for await(const c of createReadStream(file))h.update(c);return h.digest('hex');}
async function check(current){const r=await fetch('https://api.github.com/repos/'+REPO+'/releases?per_page=30',{headers:{Accept:'application/vnd.github+json','User-Agent':'MonkeyDrive-Updater'},redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===404)throw Error('Repositorio privado o no disponible');if(!r.ok)throw Error('GitHub no disponible');return selectRelease(await r.json(),current);}
async function download(release,dir,progress){await fs.mkdir(dir,{recursive:true});if(!canStage((await diskSpace(dir)).free,release.size))throw Error('Espacio insuficiente');
 const target=path.join(dir,'MonkeyDrive-'+release.version+'-Setup.exe'),tmp=target+'.partial';await fs.rm(tmp,{force:true});
 try{let url=release.url,r;const signal=AbortSignal.timeout(20*60*1000);for(let i=0;i<5;i++){const u=new URL(url);if(u.protocol!=='https:'||!['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('Destino no autorizado');r=await fetch(url,{redirect:'manual',signal});if(![301,302,303,307,308].includes(r.status))break;const next=r.headers.get('location');await r.body?.cancel();if(!next)throw Error('Redirección inválida');url=new URL(next,url).href;}
 if(!r?.ok||!r.body)throw Error('Descarga no disponible');let bytes=0;const h=createHash('sha256');const guard=new Transform({transform(c,e,cb){bytes+=c.length;if(bytes>release.size)return cb(Error('Tamaño excedido'));h.update(c);progress(bytes,release.size);cb(null,c);}});
 await pipeline(Readable.fromWeb(r.body),guard,createWriteStream(tmp,{flags:'wx'}));if(bytes!==release.size||h.digest('hex')!==release.sha)throw Error('Integridad incorrecta');await fs.rm(target,{force:true});await fs.rename(tmp,target);return target;
 }finally{await fs.rm(tmp,{force:true});}}
module.exports={selectRelease,check,download,hashFile};
