'use strict';
const {documentOf}=require('./document-check.cjs');
const {valid,managedPath,canonicalPath,normalizeApp}=require('./tree.cjs');
const {importDirect}=require('./direct.cjs');
const {records,replay}=require('./path-journal.cjs');
const {latestCheckpoint}=require('./checkpoint.cjs');
function deadline(p,ms=15000){let timer;return Promise.race([Promise.resolve(p),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de espera remoto agotado')),ms);})]).finally(()=>clearTimeout(timer));}
function candidate(msg){
 const d=documentOf(msg),size=Number(d?.size),name=d?.attributes?.find(a=>typeof a.fileName==='string')?.fileName;
 if(!Number.isSafeInteger(msg.id)||msg.id<=0||!Number.isSafeInteger(size)||size<=0||!name)return null;
 const m=/^Monkey Drive \/ (.*) \/ ([^/]+) \/ 0$/.exec(msg.message||'');
 if(!m||m[2]!==name||/^segment-\d+\.bin$/i.test(name))return null;
 const path=canonicalPath(m[1]?m[1]+'/'+name:name);if(!valid(path)||!managedPath(path))return null;
 return {path,dir:false,size,parts:[{id:msg.id,size}],recovered:true};
}
function reconcile(nodes,messages,jobs=[]){
 const next=nodes.slice(),known=new Set(nodes.flatMap(n=>(n.parts||[]).map(p=>p.id))),paths=new Set(nodes.map(n=>n.path.toLowerCase())),blocked=new Set(jobs.map(j=>j.path.toLowerCase()));let added=0,skipped=0;
 for(const msg of messages){const n=candidate(msg);if(!n||known.has(msg.id)||paths.has(n.path.toLowerCase())||blocked.has(n.path.toLowerCase())){skipped++;continue;}
 const parents=n.path.split('/').slice(0,-1);let p='',conflict=false;for(const part of parents){p=p?p+'/'+part:part;const existing=next.find(x=>x.path.toLowerCase()===p.toLowerCase());if(existing&&!existing.dir){conflict=true;break;}}
 if(conflict){skipped++;continue;}p='';for(const part of parents){p=p?p+'/'+part:part;if(!paths.has(p.toLowerCase())){next.push({path:p,dir:true});paths.add(p.toLowerCase());}}
 next.push(n);paths.add(n.path.toLowerCase());known.add(msg.id);added++;
 }return {nodes:next,added,skipped};
}
function authoritative(nodes,messages,jobs=[]){
 const checkpoint=latestCheckpoint(messages);const baseline=normalizeApp(checkpoint?checkpoint.nodes:nodes);const cutoff=checkpoint?.cutoff||0;
 const ids=new Set(messages.filter(m=>documentOf(m)).map(m=>m.id));
 const retained=baseline.filter(n=>n.dir||((n.parts||[]).length>0&&n.parts.every(p=>ids.has(p.id))));
 const journal=records(messages.filter(m=>m.id>cutoff));const state=journal.length?replay(retained,messages,journal,candidate,documentOf):{nodes:retained,messages};
 const sorted=state.messages.filter(m=>m.id>cutoff).sort((a,b)=>b.id-a.id);
 const result=reconcile(state.nodes,sorted,jobs.filter(j=>j.state!=='cancelado'));
 const direct=importDirect(result.nodes,state.messages,jobs);return {...result,nodes:direct.nodes,added:result.added+direct.added,directAdded:direct.added,removed:Math.max(0,nodes.filter(n=>!n.dir&&!n.parts?.every(p=>ids.has(p.id))).length)};
}
module.exports={deadline,candidate,reconcile,authoritative};
