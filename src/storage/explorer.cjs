'use strict';
const {valid,protectedRoot,canonicalPath}=require('./tree.cjs');
const {safeName}=require('./catalog.cjs');
const key=p=>p.toLowerCase();
const overlap=(a,b)=>key(a)===key(b)||key(a).startsWith(key(b)+'/')||key(b).startsWith(key(a)+'/');
function planMoves(nodes,sources,dest,name){
 if(!Array.isArray(sources)||!sources.length||sources.length>200||typeof dest!=='string'||dest&&!valid(dest)||name!==undefined&&(sources.length!==1||!safeName(name)||name==='.'||name==='..'))throw Error('EXPLORER_INVALID');
 const map=new Map(nodes.map(n=>[key(n.path),n]));
 if(dest&&!map.get(key(dest))?.dir)throw Error('EXPLORER_DESTINATION');
 const chosen=[],targets=new Set();
 for(const raw of sources){if(!valid(raw)||protectedRoot(raw))throw Error('EXPLORER_INVALID');const n=map.get(key(canonicalPath(raw)));if(!n||chosen.some(x=>overlap(x.from,n.path)))throw Error('EXPLORER_INVALID');
 const to=(dest?dest+'/':'')+(name??n.path.split('/').at(-1));
 if(!valid(to)||protectedRoot(to)||key(to).startsWith(key(n.path)+'/')||map.has(key(to))&&key(to)!==key(n.path)||targets.has(key(to)))throw Error('EXPLORER_CONFLICT');
 targets.add(key(to));if(n.path!==to)chosen.push({from:n.path,to,dir:n.dir});
 }return chosen;
}
module.exports={planMoves,overlap};
