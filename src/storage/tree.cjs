'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {safeName}=require('./catalog.cjs');
const key=p=>p.toLowerCase();
const managedPath=p=>/^(Movies|Series|Telegram Direct)\//i.test(p);
const protectedRoot=p=>/^(Movies|Series|Telegram Direct)$/i.test(p);
function valid(p){return typeof p==='string'&&p.length<=2048&&p.split('/').every(s=>safeName(s)&&s!=='.'&&s!=='..');}
class Tree{
 constructor(file){this.file=file;this.nodes=[];this.tail=Promise.resolve();}
 async load(legacy=[]){try{this.nodes=JSON.parse(await fs.readFile(this.file,'utf8'));if(!Array.isArray(this.nodes))throw Error('Índice inválido');}catch(e){if(e.code!=='ENOENT')throw e;this.nodes=[{path:'Movies',dir:true},{path:'Series',dir:true},...legacy.map(x=>({...x,path:x.category+'/'+x.name,dir:false}))];await this.persist(this.nodes);}if(!this.get('Telegram Direct'))await this.change(nodes=>[...nodes,{path:'Telegram Direct',dir:true}]);return this;}
 async persist(nodes){await fs.mkdir(path.dirname(this.file),{recursive:true});const tmp=this.file+'.'+randomUUID()+'.tmp';try{const f=await fs.open(tmp,'wx');try{await f.writeFile(JSON.stringify(nodes));await f.sync();}finally{await f.close();}await fs.rename(tmp,this.file);}finally{await fs.rm(tmp,{force:true});}}
 get(p){return p===''?{path:'',dir:true}:this.nodes.find(n=>key(n.path)===key(p));}
 children(p){return this.nodes.filter(n=>key(n.path.split('/').slice(0,-1).join('/'))===key(p));}
 change(fn){const work=this.tail.then(async()=>{const next=await fn(this.nodes);await this.persist(next);this.nodes=next;});this.tail=work.catch(()=>{});return work;}
 parent(p){return this.get(p.split('/').slice(0,-1).join('/'));}
 async mkdir(p,publish){return this.change(async nodes=>{if(!valid(p)||this.get(p)||!this.parent(p)?.dir)throw Error('Carpeta inválida');const n={path:p,dir:true};if(publish)await publish({op:'mkdir',to:p,nodes:[n]});return [...nodes,n];});}
 async put(p,entry){return this.change(nodes=>{if(!valid(p)||!this.parent(p)?.dir||this.get(p)?.dir)throw Error('Ruta inválida');return [...nodes.filter(n=>key(n.path)!==key(p)),{...entry,path:p,dir:false}];});}
 async move(a,b,publish){return this.change(async nodes=>{const n=this.get(a);if(!a||!valid(b)||!n||!this.parent(b)?.dir||key(b).startsWith(key(a)+'/')||(this.get(b)&&key(a)!==key(b)))throw Error('Movimiento inválido');const affected=x=>key(x.path)===key(a)||key(x.path).startsWith(key(a)+'/');const moved=nodes.filter(affected).map(x=>({...x,path:b+x.path.slice(a.length)}));if(publish){if(!managedPath(a)||!managedPath(b))throw Error('Raíces protegidas');await publish({op:'move',from:a,to:b,nodes:moved});}return nodes.map(x=>affected(x)?{...x,path:b+x.path.slice(a.length)}:x);});}
 async remove(p){return this.change(nodes=>{if(!p||protectedRoot(p)||!this.get(p))throw Error('Ruta inválida');return nodes.filter(x=>key(x.path)!==key(p)&&!key(x.path).startsWith(key(p)+'/'));});}
}
module.exports={Tree,valid,managedPath,protectedRoot};
