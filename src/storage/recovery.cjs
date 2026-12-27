'use strict';
const {documentOf}=require('./document-check.cjs');
const {canonicalPath}=require('./tree.cjs');
const {transientCode}=require('./transfer-policy.cjs');
function total(parts){return parts.reduce((n,p)=>n+p.size,0);}
function validParts(parts,size){return Array.isArray(parts)&&parts.every(p=>Number.isSafeInteger(p.id)&&p.id>0&&Number.isSafeInteger(p.size)&&p.size>0)&&new Set(parts.map(p=>p.id)).size===parts.length&&total(parts)<=size;}
function recoveryError(code){const e=Error(code);e.code=code;return e;}
// Only use matching paths, ordinal numbers, exact size and unambiguous IDs.
// Candidates must pass full SHA-256 verification before publication.
function findRecovery(job,messages){
 const known=job.parts||[];
 if(!validParts(known,job.size))throw recoveryError('RECOVERY_CHECKPOINT');
 if(known.length&&total(known)===job.size)return known.slice();
 const groups=new Map(),whole=new Map(),name=job.path.split('/').at(-1),path=canonicalPath(job.path).toLowerCase();
 for(const msg of messages){
  const d=documentOf(msg),size=Number(d?.size),remote=d?.attributes?.find(a=>typeof a.fileName==='string')?.fileName;
  const m=/^Monkey Drive(?: pending)? \/ (.*) \/ ([^/]+) \/ (0|[1-9]\d*)$/.exec(msg.message||'');
  if(!m||(canonicalPath(m[1]?m[1]+'/'+m[2]:m[2]).toLowerCase()!==path)||!Number.isSafeInteger(msg.id)||msg.id<=0||!Number.isSafeInteger(size)||size<=0||size>job.size)continue;
  const ordinal=Number(m[3]);if(!Number.isSafeInteger(ordinal)||ordinal>10000)continue;
  const p={id:msg.id,size};
  if(ordinal===0&&remote===name&&size===job.size){whole.set(p.id,p);continue;}
  if(remote!=='segment-'+ordinal+'.bin')continue;
  if(!groups.has(ordinal))groups.set(ordinal,new Map());groups.get(ordinal).set(p.id,p);
 }
 if(!known.length&&whole.size===1&&!groups.size)return [...whole.values()];
 if(whole.size&&(whole.size>1||groups.size||known.length))throw recoveryError('RECOVERY_AMBIGUOUS');
 if(!groups.size){if(known.length)throw recoveryError('RECOVERY_INCOMPLETE');return null;}
 const selected=[];let sum=0;
 for(let i=0;i<groups.size||i<known.length;i++){
  const candidates=groups.get(i);if(!candidates)throw recoveryError('RECOVERY_AMBIGUOUS');
  const saved=known[i],p=saved?candidates.get(saved.id):candidates.size===1?[...candidates.values()][0]:null;
  if(!p||saved&&saved.size!==p.size)throw recoveryError('RECOVERY_AMBIGUOUS');
  selected.push(p);sum+=p.size;if(sum>job.size)throw recoveryError('RECOVERY_AMBIGUOUS');
 }
 if(sum===job.size&&selected.length===groups.size)return selected;
 if(selected.length===known.length&&selected.every((p,i)=>p.id===known[i].id))return null;
 throw recoveryError('RECOVERY_INCOMPLETE');
}
function describeError(e,stage){
 if(e?.code==='SEGMENT_READ_FAILED'&&e.segment){const s=e.segment;return 'Segmento '+(s.index+1)+' · byte '+s.offset+' · '+s.method+' · '+s.reason+(Number.isSafeInteger(s.seconds)?' · pausa solicitada '+s.seconds+' s':'')+'. Se conservaron el temporal y las referencias.';}
 const code=e?.code||e?.message;
 if(code==='UPLOAD_UNCERTAIN')return 'Confirmación de envío incierta. Se buscará el documento existente antes de volver a subir.';
 const transient=transientCode(e);if(transient)return 'Fallo temporal ('+transient+') durante '+stage+'. Se conservaron los datos.';
 const messages={RECOVERY_AMBIGUOUS:'Hay referencias remotas ambiguas. Se conservaron los documentos y el temporal.',RECOVERY_INCOMPLETE:'Hay segmentos remotos sin confirmación completa. Se conservaron sin duplicar.',RECOVERY_CHECKPOINT:'El manifiesto local necesita revisión.',REMOTE_HASH_MISMATCH:'El SHA-256 remoto no coincide con el temporal. No se publicó el archivo.',REMOTE_SIZE_MISMATCH:'El tamaño remoto no coincide con el temporal.',REMOTE_DOCUMENT_CHANGED:'El documento remoto cambió durante la comprobación. Se conservó el temporal.',ENOENT:'No se encontró el temporal local o un archivo requerido.',ENOSPC:'Espacio local insuficiente.',EACCES:'Permiso de archivo local denegado.',PROTECTED:'La ruta ya contiene otro archivo. No se reemplazó.',TEMP_INCOMPLETE:'El temporal local está incompleto.',LOCAL_CHANGED:'El contenido local cambió durante la transferencia.',MESSAGE_MISSING:'Falta un documento remoto registrado.',DOCUMENT_MISSING:'No se encontró el documento remoto.',DOCUMENT_SIZE_MISMATCH:'El tamaño de un documento remoto cambió.',DOCUMENT_LOCATION_MISSING:'Referencia remota incompleta.'};
 return messages[code]||({verificando:'No se pudo leer o verificar el temporal local.',recuperando:'No se pudieron consultar los documentos existentes en Telegram.',subiendo:'No se pudo completar o confirmar la subida a Telegram.', 'verificando remoto':'La lectura de comprobación remota falló. Se conservaron las referencias para reintentar.',confirmando:'No se pudo confirmar el índice remoto o local.',completado:'El archivo se confirmó, pero no se pudo limpiar el temporal.'}[stage]||'No se completó la operación. Se conservaron los datos pendientes.');
}
module.exports={total,validParts,findRecovery,describeError,recoveryError};
