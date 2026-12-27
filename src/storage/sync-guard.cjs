'use strict';
const {overlap}=require('./explorer.cjs');
function compatibleSync(before,after,paths){
 if(!paths.length)return true;
 const a=new Map(before.map(n=>[n.path.toLowerCase(),n])),b=new Map(after.map(n=>[n.path.toLowerCase(),n]));
 for(const k of new Set([...a.keys(),...b.keys()]))if(JSON.stringify(a.get(k))!==JSON.stringify(b.get(k))&&paths.some(p=>overlap(p,k)))return false;
 return true;
}
function protectedPaths(storage){return [...new Set([...(storage.writePaths||[]),...(storage.queue?.jobs||[]).filter(j=>j.state!=='completado').map(j=>j.path)])];}
module.exports={compatibleSync,protectedPaths};
