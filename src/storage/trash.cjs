'use strict';
const {randomUUID}=require('node:crypto');
const {valid,protectedRoot,canonicalPath}=require('./tree.cjs');
const {overlap}=require('./explorer.cjs');
const BIN='Papelera Monkey Drive';
const key=p=>p.toLowerCase();
const inBin=p=>overlap(p,BIN);
function missingParents(tree,to){
 const missing=[];
 let p='';
 for(const dir of to.split('/').slice(0,-1)){
  p=p?p+'/'+dir:dir;
  const n=tree.get(p);
  if(n&&!n.dir)throw Error('TRASH_CONFLICT');
  if(!n)missing.push({dir:true,path:p});
 }
 return missing;
}
function planTrash(tree,paths,restore=false){
 if(!Array.isArray(paths)||!paths.length||paths.length>200||restore&&paths.length!==1)throw Error('TRASH_SELECTION');
 const root=tree.get(BIN);
 if(root&&(!root.dir||root.path!==BIN))throw Error('TRASH_CONFLICT');
 const used=new Set(tree.nodes.map(n=>key(n.path)));
 const sources=new Set();
 return paths.map(p=>{
  if(!valid(p)||canonicalPath(p)!==p||protectedRoot(p)||sources.has(key(p)))throw Error('TRASH_SELECTION');
  sources.add(key(p));
  const node=tree.get(p);
  if(!node||node.path!==p||node.dir||!node.parts?.length||inBin(p)!==restore)throw Error('TRASH_SELECTION');
  let to;
  if(restore){
   to=node.trashOrigin;
   if(!valid(to)||canonicalPath(to)!==to||protectedRoot(to)||inBin(to)||used.has(key(to)))throw Error('TRASH_CONFLICT');
   missingParents(tree,to);
  }else{
   const name=p.split('/').at(-1);
   to=BIN+'/'+name;
   if(used.has(key(to)))to=BIN+'/'+randomUUID().slice(0,8)+'-'+name.slice(-170);
   if(!valid(to)||used.has(key(to)))throw Error('TRASH_CONFLICT');
  }
  used.add(key(to));
  return {node,to};
 });
}
async function applyTrash(s,plan,queued,reading){
 return s.tree.change(async nodes=>{
  if(s.readOnly||s.importing||s.queue.paused||s.queue.committing||s.syncState?.state==='sincronizando')throw Error('TRASH_BUSY');
  const affected=plan.flatMap(m=>[m.node.path,m.to]);
  const blocked=[...queued,...s.queue.jobs].map(j=>j.path).concat([...(s.writePaths||[])],Array.from(reading.keys()));
  if(blocked.some(p=>!p||affected.some(x=>overlap(x,p))))throw Error('TRASH_BUSY');
  const changed=new Map(),restore=inBin(plan[0].node.path);
  const root=s.tree.get(BIN);
  if(root&&(!root.dir||root.path!==BIN))throw Error('TRASH_CONFLICT');
  for(const {node,to} of plan){
   if(s.tree.get(node.path)!==node||s.tree.get(to))throw Error('TRASH_CONFLICT');
   const entry={...node,path:to};
   if(restore)delete entry.trashOrigin;
   else entry.trashOrigin=node.path;
   changed.set(node,entry);
  }
  const additions=restore?missingParents(s.tree,plan[0].to):!root?[{dir:true,path:BIN}]:[];
  await s.publishPath({op:'put',to:restore?(additions[0]?.path||plan[0].to):BIN,nodes:[...additions,...changed.values()]});
  return [...additions,...nodes.map(n=>changed.get(n)||n)];
 });
}
module.exports={BIN,planTrash,applyTrash};
