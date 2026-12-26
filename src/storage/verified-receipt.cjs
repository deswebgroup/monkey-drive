'use strict';
const {validParts,total}=require('./recovery.cjs');
function complete(e){return !!e&&Number.isSafeInteger(e.size)&&e.size>0&&/^[a-f0-9]{64}$/.test(e.sha256||'')&&validParts(e.parts,e.size)&&e.parts.length>0&&total(e.parts)===e.size;}
function idsValid(ids,n){return Array.isArray(ids)&&ids.length===n&&ids.every(x=>typeof x==='string'&&/^-?\d{1,20}$/.test(x));}
function sameIds(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);}
function receipt(e,ids,at=Date.now()){if(!complete(e)||!idsValid(ids,e.parts.length))throw Error('RECOVERY_CHECKPOINT');return {size:e.size,sha256:e.sha256,parts:e.parts.map(p=>({id:p.id,size:p.size})),documentIds:ids.slice(),verifiedAt:at};}
function matches(saved,e){return complete(saved)&&complete(e)&&Number.isSafeInteger(saved.verifiedAt)&&saved.verifiedAt>0&&idsValid(saved.documentIds,saved.parts.length)&&saved.size===e.size&&saved.sha256===e.sha256&&saved.parts.length===e.parts.length&&saved.parts.every((p,i)=>p.id===e.parts[i].id&&p.size===e.parts[i].size);}
module.exports={receipt,matches,sameIds};
