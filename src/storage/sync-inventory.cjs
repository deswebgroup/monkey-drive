'use strict';
const {documentOf}=require('./document-check.cjs');
const FULL_INTERVAL=5*60*1000;
// Only retain the metadata consumed by the index and journal; never a session,
// access hash, file reference, message entity or media bytes.
function summarize(msg){
 if(!Number.isSafeInteger(msg?.id)||msg.id<=0)return null;
 const d=documentOf(msg),out={id:msg.id,message:typeof msg.message==='string'?msg.message:''};
 if(d){out.document={size:Number(d.size),mimeType:d.mimeType,attributes:(d.attributes||[]).filter(a=>typeof a.fileName==='string').map(a=>({fileName:a.fileName}))};}
 return out;
}
class SyncInventory{
 constructor(now=Date.now){this.now=now;this.items=null;this.lastFull=0;this.high=0;}
 plan(incremental,{deferFull=false}={}){return incremental&&this.items&&(deferFull||this.now()-this.lastFull<FULL_INTERVAL)?{full:false,minId:this.high}:{full:true};}
 prepare(plan,rows){const map=plan.full?new Map():new Map(this.items);for(const row of rows){const n=summarize(row);if(n)map.set(n.id,n);}let high=0;for(const id of map.keys())high=Math.max(high,id);return {map,high,full:plan.full,scanned:rows.length};}
 commit(result){this.items=result.map;this.high=result.high;if(result.full)this.lastFull=this.now();}
}
module.exports={SyncInventory,summarize,FULL_INTERVAL};
