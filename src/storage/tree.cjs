'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {safeName}=require('./catalog.cjs');
const key=p=>p.toLowerCase();
const APP_ROOT='Telegram App';
const canonicalPath=p=>typeof p==='string'?p.replace(/^Telegram Direct(?=\/|$)/i,APP_ROOT):p;
const managedPath=p=>valid(p);
const protectedRoot=p=>typeof p==='string'&&/^(Telegram Direct|Telegram App)$/i.test(p);
function normalizeApp(nodes){
 const out=[],seen=new Map();
 for(const original of nodes){const n={...original,path:canonicalPath(original.path)},k=key(n.path),prior=seen.get(k);
  if(prior){if(prior.dir&&n.dir)continue;if(!prior.dir&&!n.dir&&prior.size===n.size&&JSON.stringify(prior.parts)===JSON.stringify(n.parts))continue;throw Error('Conflicto entre Telegram App y Telegram Direct; índice conservado');}
  seen.set(k,n);out.push(n);
 }
 return out;
}
function valid(p){return typeof p==='string'&&p.length<=2048&&p.split('/').every(s=>safeName(s)&&s!=='.'&&s!=='..');}
class Tree{
 constructor(file){this.file=file;this.nodes=[];this.tail=Promise.resolve();}
 async load(legacy=[],{legacyRoots=false}={}){let original;try{original=JSON.parse(await fs.readFile(this.file,'utf8'));if(!Array.isArray(original))throw Error('Índice inválido');}catch(e){if(e.code!=='ENOENT')throw e;original=[...(legacyRoots||legacy.length?[{path:'Movies',dir:true},{path:'Series',dir:true}]:[]),...legacy.map(x=>({...x,path:x.category+'/'+x.name,dir:false}))];}
 const next=normalizeApp(original);if(!next.some(n=>key(n.path)===key(APP_ROOT)))next.push({path:APP_ROOT,dir:true});if(!next.find(n=>key(n.path)===key(APP_ROOT)).dir)throw Error('Raíz Telegram App ocupada');
 if(original.some(n=>n.path!==canonicalPath(n.path))){try{await fs.copyFile(this.file,this.file+'.pre-113',require('node:fs').constants.COPYFILE_EXCL);}catch(e){if(e.code!=='EEXIST')throw e;}}
 await this.persist(next);this.nodes=next;return this;}
 async persist(nodes){await fs.mkdir(path.dirname(this.file),{recursive:true});const tmp=this.file+'.'+randomUUID()+'.tmp';try{const f=await fs.open(tmp,'wx');try{await f.writeFile(JSON.stringify(nodes));await f.sync();}finally{await f.close();}await fs.rename(tmp,this.file);}finally{await fs.rm(tmp,{force:true});}}
 get(p){return p===''?{path:'',dir:true}:this.nodes.find(n=>key(n.path)===key(canonicalPath(p)));}
 children(p){return this.nodes.filter(n=>key(n.path.split('/').slice(0,-1).join('/'))===key(canonicalPath(p)));}
 change(fn){const work=this.tail.then(async()=>{const next=await fn(this.nodes);await this.persist(next);this.nodes=next;});this.tail=work.catch(()=>{});return work;}
 parent(p){return this.get(p.split('/').slice(0,-1).join('/'));}
 async mkdir(p,publish){p=canonicalPath(p);return this.change(async nodes=>{if(!valid(p)||this.get(p)||!this.parent(p)?.dir)throw Error('Carpeta inválida');const n={path:p,dir:true};if(publish)await publish({op:'mkdir',to:p,nodes:[n]});return [...nodes,n];});}
 async put(p,entry){p=canonicalPath(p);return this.change(nodes=>{if(!valid(p)||!this.parent(p)?.dir||this.get(p)?.dir)throw Error('Ruta inválida');return [...nodes.filter(n=>key(n.path)!==key(p)),{...entry,path:p,dir:false}];});}
 async commitUpload(p,entry,expected,publish){p=canonicalPath(p);return this.change(async nodes=>{
 const current=this.get(p);if(!valid(p)||!this.parent(p)?.dir||current?.dir||JSON.stringify(current)!==JSON.stringify(expected))throw Object.assign(Error('La ruta cambió durante la carga; temporal conservado.'),{code:'PROTECTED'});
 const n={...entry,path:p,dir:false};if(publish&&n.parts.length)await publish({op:'put',to:p,nodes:[n]});
 return [...nodes.filter(x=>key(x.path)!==key(p)),n];
 });}
 async move(a,b,publish){a=canonicalPath(a);b=canonicalPath(b);return this.change(async nodes=>{const n=this.get(a);if(!a||protectedRoot(a)||protectedRoot(b)||!valid(b)||!n||!this.parent(b)?.dir||key(b).startsWith(key(a)+'/')||(this.get(b)&&key(a)!==key(b)))throw Error('Movimiento inválido');const affected=x=>key(x.path)===key(a)||key(x.path).startsWith(key(a)+'/');const moved=nodes.filter(affected).map(x=>({...x,path:b+x.path.slice(a.length)}));if(publish){if(!managedPath(a)||!managedPath(b))throw Error('Raíces protegidas');await publish({op:'move',from:a,to:b,nodes:moved});}return nodes.map(x=>affected(x)?{...x,path:b+x.path.slice(a.length)}:x);});}
 async moveFiles(moves,destination,publish){return this.change(async nodes=>{
 const {planMoves}=require('./explorer.cjs');const plan=planMoves(nodes,moves.map(m=>m.from),destination);if(!destination||plan.length!==moves.length||plan.some((m,i)=>m.dir||m.to!==moves[i].to))throw Error('EXPLORER_CONFLICT');
 const map=new Map(plan.map(m=>[key(m.from),m.to]));const changed=nodes.filter(n=>map.has(key(n.path))).map(n=>({...n,path:map.get(key(n.path))}));
 if(publish)await publish({op:'put',to:destination,nodes:changed});
 return nodes.map(n=>map.has(key(n.path))?{...n,path:map.get(key(n.path))}:n);
 });}
 async removeEmpty(p,publish){p=canonicalPath(p);return this.change(async nodes=>{const n=this.get(p);if(!valid(p)||protectedRoot(p)||!n?.dir||nodes.some(x=>key(x.path).startsWith(key(p)+'/')))throw Error('DIRECTORY_NOT_EMPTY');if(publish)await publish({op:'rmdir',to:p,nodes:[]});return nodes.filter(x=>key(x.path)!==key(p));});}
 async remove(p){p=canonicalPath(p);return this.change(nodes=>{if(!p||protectedRoot(p)||!this.get(p))throw Error('Ruta inválida');return nodes.filter(x=>key(x.path)!==key(p)&&!key(x.path).startsWith(key(p)+'/'));});}
}
module.exports={Tree,valid,managedPath,protectedRoot,canonicalPath,normalizeApp,APP_ROOT};
