'use strict';
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {randomBytes,timingSafeEqual,randomUUID,createHash}=require('node:crypto');
const {pipeline}=require('node:stream/promises'),{createWriteStream}=require('node:fs');
const {diskSpace,canStage}=require('./policy.cjs');
const {MAX_WRITES}=require('./transfer-policy.cjs');
const {floodSeconds}=require('./read-cooldown.cjs');
const {DAV_IDLE}=require('./plex-engine.cjs');
const {Transform}=require('node:stream');
const {parseRange}=require('./ranges.cjs'),{valid,protectedRoot,canonicalPath}=require('./tree.cjs');
const {fingerprint}=require('./queue.cjs');
const {overlap}=require('./explorer.cjs');
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
function route(url){const p=new URL(url,'http://127.0.0.1').pathname.split('/').filter(Boolean).map(decodeURIComponent);if(p.some(s=>s.includes('/')||s.includes('\\'))||p.length&&!valid(p.join('/')))throw Error('Ruta inválida');return canonicalPath(p.join('/'));}
const href=(p,dir)=>'/'+p.split('/').map(encodeURIComponent).join('/')+(dir&&p?'/':'');
async function startDav(storage){
 const secret=randomBytes(32).toString('hex'),expected=Buffer.from('Basic '+Buffer.from('monkey:'+secret).toString('base64'));let active=0,writing=0,metadata=false,stopping=false;const budget=storage.writeBudget||{reserved:0};const paths=new Set();const sockets=new Set();const writeResults=new Map();let receiving=0,prepared=0;
 const tree=storage.tree;storage.writePaths=paths;const reading=new Map(),deleting=new Set();
 const server=http.createServer({requestTimeout:0},async(req,res)=>{
 try{
 const auth=Buffer.from(req.headers.authorization||'');if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Monkey Drive"'}).end();return;}
 let p;try{p=route(req.url);}catch{res.writeHead(400).end();return;}
 const entry=tree.get(p),method=req.method;
 const started=Date.now();let writeReason='';function rejectWrite(status,reason,retryAfter){writeReason=reason;storage.diagnostics?.record(Object.assign(Error(reason),{code:reason}),{stage:'WebDAV',method,path:p,httpStatus:status});res.writeHead(status,retryAfter?{'Retry-After':String(retryAfter)}:{}).end();}res.once('finish',()=>{if(method==='PUT'){const k=p.toLowerCase();writeResults.delete(k);writeResults.set(k,{status:res.statusCode,at:Date.now(),reason:writeReason});if(writeResults.size>500)writeResults.delete(writeResults.keys().next().value);}if(storage.operations){storage.operations.push({method,status:res.statusCode,ms:Date.now()-started});if(storage.operations.length>100)storage.operations.shift();}});
 if(stopping){res.writeHead(503,{'Connection':'close'}).end();return;}
 if(method==='OPTIONS'){res.writeHead(200,{DAV:'1',Allow:'OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL, MOVE, DELETE'}).end();return;}
 if(['PUT','MKCOL','MOVE','DELETE'].includes(method)){
 if(storage.readOnly){rejectWrite(403,'READ_ONLY');return;}if(storage.importing){rejectWrite(503,'IMPORT_PREPARING',5);return;}
 if(storage.queue.paused){rejectWrite(503,'QUEUE_PAUSED',30);return;}
 // Repeated directory creation is idempotent, including while descendants upload.
 if(method==='MKCOL'&&p&&entry?.dir){res.writeHead(201).end();return;}
 const put=method==='PUT',k=p.toLowerCase();let moveTarget=null;
 if(method==='MOVE'){try{if(!req.headers.destination)throw Error();const dest=new URL(req.headers.destination,'http://'+req.headers.host);if(dest.host!==req.headers.host){res.writeHead(403).end();return;}moveTarget=route(dest.pathname);}catch{res.writeHead(400).end();return;}}
 const targets=moveTarget===null?[k]:[...new Set([k,moveTarget.toLowerCase()])];
 const blocked=metadata?'METADATA_BUSY':[...paths].some(x=>targets.some(y=>overlap(x,y)))?'PATH_BUSY':method==='DELETE'&&(writing||storage.queue.running&&!(entry&&!entry.dir&&storage.windowsDelete))?'METADATA_BUSY':put&&writing>=(storage.performance?.writes||MAX_WRITES)?'RECEIVE_CAPACITY':null;
 if(blocked){rejectWrite(503,blocked,2);return;}writing++;for(const target of targets)paths.add(target);if(!put&&method!=='MKCOL')metadata=true;
 try{
 if(!p){res.writeHead(403).end();return;}
 if(put&&storage.queue.blocked(p)){rejectWrite(403,'PATH_CANCELLED');return;}
 const pending=storage.queue.jobs.find(j=>j.path.toLowerCase()===k);
 if(put&&pending&&storage.queue.isHeld?.(pending)&&!['cancelado','completado'].includes(pending.state)){rejectWrite(503,'QUEUE_PAUSED',30);return;}
 if(put&&pending&&!['cancelado','completado'].includes(pending.state)){
  // Rclone may retry a PUT whose durable job is already owned by the planner.
  // Prove identity from the incoming bytes, never just path/size.
  if(Number(req.headers['content-length'])!==pending.size){rejectWrite(409,'PENDING_CONTENT_CONFLICT');return;}
  if(pending.state==='error'&&(!pending.retryAt||pending.retryAt>Date.now())){rejectWrite(503,'QUEUE_RETRY',Math.max(2,Math.ceil(((pending.retryAt||Date.now()+30000)-Date.now())/1000)));return;}
  const hash=createHash('sha256');let bytes=0;
  try{
   let expectedHash=pending.sha256;
   if(!expectedHash){try{expectedHash=await fingerprint(storage.queue.file(pending));}catch(e){expectedHash=tree.get(p)?.sha256;if(!expectedHash)throw e;}}
   receiving++;try{for await(const chunk of req){bytes+=chunk.length;if(bytes>pending.size)throw Error('PENDING_CONTENT_CONFLICT');hash.update(chunk);}}finally{receiving--;}
   if(bytes!==pending.size||hash.digest('hex')!==expectedHash){rejectWrite(409,'PENDING_CONTENT_CONFLICT');return;}
   const done=await storage.queue.runWhenReady(pending);
   if(done){res.writeHead(entry?204:201).end();return;}
   rejectWrite(503,'QUEUE_PAUSED',30);return;
  }catch(e){if(!res.destroyed)rejectWrite(e.message==='PENDING_CONTENT_CONFLICT'?409:503,e.message==='PENDING_CONTENT_CONFLICT'?'PENDING_CONTENT_CONFLICT':'QUEUE_RETRY',30);return;}
 }
 if(storage.queue.jobs.some(j=>j.path.toLowerCase()===k||(method!=='MKCOL'&&j.path.toLowerCase().startsWith(k+'/')))){rejectWrite(409,'PATH_PENDING');return;}
 if(method==='MKCOL'){if(entry){res.writeHead(405).end();return;}await tree.mkdir(p,storage.publishPath?record=>storage.publishPath(record):undefined);res.writeHead(201).end();return;}
 if(method==='DELETE'&&entry&&!entry.dir&&storage.windowsDelete){
  try{
   deleting.add(k);
   const result=await storage.windowsDelete(entry.path,reading,()=>!stopping&&!res.destroyed);
   if(result.cancelled){rejectWrite(403,'DELETE_CANCELLED');return;}
   res.writeHead(204).end();
  }catch(e){if(!res.destroyed)rejectWrite(409,'DELETE_NOT_CONFIRMED');}finally{deleting.delete(k);}
  return;
 }
 if(method==='DELETE'){if(protectedRoot(p)||/^Telegram App\//i.test(p)&&!entry?.dir){rejectWrite(403,'DIRECT_MOVE_ONLY');return;}if(!entry){res.writeHead(404).end();return;}if(entry.dir){if(tree.children(p).length){rejectWrite(409,'DIRECTORY_NOT_EMPTY');return;}await tree.removeEmpty(p,storage.publishPath?record=>storage.publishPath(record):undefined);}else await tree.remove(p);res.writeHead(204).end();return;}
 if(method==='MOVE'){if(protectedRoot(p)){rejectWrite(403,'DIRECT_MOVE_ONLY');return;}if(!entry){res.writeHead(404).end();return;}const dest=new URL(req.headers.destination||'', 'http://'+req.headers.host);if(dest.host!==req.headers.host){res.writeHead(403).end();return;}const target=route(dest.pathname);if(tree.get(target)&&target.toLowerCase()!==p.toLowerCase()){res.writeHead(412).end();return;}if(storage.queue.jobs.some(j=>overlap(j.path,target))){rejectWrite(409,'PATH_PENDING');return;}await tree.move(p,target,storage.publishPath?record=>storage.publishPath(record):undefined);res.writeHead(201).end();return;}
 if(entry?.dir||!tree.parent(p)?.dir){rejectWrite(409,'PARENT_UNAVAILABLE');return;}
 await fs.mkdir(storage.spool,{recursive:true});const id=randomUUID(),temp=path.join(storage.spool,id+'.pending');
 let reservation=0,receivingNow=false,preparedNow=false;try{const size=Number(req.headers['content-length']);const free=(await diskSpace(storage.spool)).free;if(!canStage(free-budget.reserved,size)){rejectWrite(507,'STAGING_SPACE');return;}budget.reserved+=size;reservation=size;receiving++;receivingNow=true;let received=0;const guard=new Transform({transform(chunk,enc,cb){received+=chunk.length;if(received>size)return cb(Error('Tamaño excedido'));cb(null,chunk);}});await pipeline(req,guard,createWriteStream(temp,{flags:'wx'}));if(received!==size)throw Error('Copia incompleta');const f=await fs.open(temp,'r+');try{await f.sync();}finally{await f.close();}
 const j=await storage.queue.add(id,p,(await fs.stat(temp)).size);budget.reserved-=reservation;reservation=0;receiving--;receivingNow=false;prepared++;preparedNow=true;if(stopping||storage.queue.paused){j.state='pausado';await storage.queue.save(j);if(!res.destroyed)rejectWrite(503,'QUEUE_PAUSED',30);return;}const done=await storage.queue.runWhenReady(j);if(done)res.writeHead(entry?204:201).end();else{const held=storage.queue.paused||storage.queue.isHeld?.(j);rejectWrite(held?503:403,held?'QUEUE_PAUSED':'PATH_CANCELLED',held?30:undefined);}}
 catch(e){if(!storage.queue.jobs.some(j=>j.id===id)){storage.diagnostics?.record(e,{stage:'WebDAV',method:'PUT',path:p,httpStatus:502});await fs.rm(temp,{force:true}).catch(()=>{});}if(!res.destroyed){writeReason=e.code==='QUEUE_RETRY'||e.message==='QUEUE_RETRY'?'QUEUE_RETRY':'TRANSFER_FAILED';res.writeHead(502).end();}}finally{budget.reserved-=reservation;if(receivingNow)receiving--;if(preparedNow)prepared--;}return;
 }finally{writing--;for(const target of targets)paths.delete(target);if(!put&&method!=='MKCOL')metadata=false;}
 }
 if(!entry){res.writeHead(404).end();return;}
 if(method==='PROPFIND'){
 const depth=req.headers.depth||'0';if(!['0','1'].includes(depth)){res.writeHead(403).end();return;}
 const rows=[entry,...(entry.dir&&depth==='1'?tree.children(p):[])].map(n=>'<D:response><D:href>'+xml(href(n.path,n.dir))+'</D:href><D:propstat><D:prop><D:resourcetype>'+(n.dir?'<D:collection/>':'')+'</D:resourcetype><D:getcontentlength>'+(n.size||0)+'</D:getcontentlength><D:getlastmodified>Fri, 25 Dec 2026 00:00:00 GMT</D:getlastmodified>'+(!n.dir?'<D:getetag>"'+xml(n.sha256||n.parts?.map(p=>p.id).join('-')||n.size)+'"</D:getetag><D:getcontenttype>application/octet-stream</D:getcontenttype>':'')+'</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>');
 res.writeHead(207,{'Content-Type':'application/xml; charset=utf-8'}).end('<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">'+rows.join('')+'</D:multistatus>');return;}
 if(!['GET','HEAD'].includes(method)||entry.dir){res.writeHead(405).end();return;}
 let range;try{range=parseRange(req.headers.range,entry.size);}catch{res.writeHead(416,{'Content-Range':'bytes */'+entry.size}).end();return;}
 if(active>=12&&method==='GET'){res.writeHead(503,{'Retry-After':'2'}).end();return;}
 const headers={'Accept-Ranges':'bytes','Content-Length':range.end-range.start+1,'Content-Type':'application/octet-stream'};
 if(range.partial)headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+entry.size;
 if(method==='HEAD'||!entry.size){res.writeHead(range.partial?206:200,headers).end();return;}
 if(deleting.has(p.toLowerCase())){res.writeHead(503,{'Retry-After':'2'}).end();return;}
 const readKey=p.toLowerCase();reading.set(readKey,(reading.get(readKey)||0)+1);active++;const controller=new AbortController();const stop=()=>controller.abort();res.once('close',stop);res.setTimeout(DAV_IDLE,()=>{storage.diagnostics?.record(Error('TIMEOUT'),{stage:'WebDAV',method:'GET',path:p});controller.abort();res.destroy();});try{for await(const data of storage.read(entry,range.start,range.end,controller.signal,{report:false})){if(res.destroyed)return;if(!res.headersSent)res.writeHead(range.partial?206:200,headers);if(!res.write(data))await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve();};res.once('drain',done);res.once('close',done);});}res.end();}catch(e){if(controller.signal.aborted||res.destroyed)return;const seconds=floodSeconds(e),status=seconds!==null?503:502;storage.diagnostics?.record(e,{stage:'WebDAV',method:'GET',path:p,httpStatus:res.headersSent?res.statusCode:status});if(res.headersSent)res.destroy();else res.writeHead(status,seconds!==null?{'Retry-After':String(seconds)}:{}).end();}finally{res.off('close',stop);active--;if(reading.get(readKey)>1)reading.set(readKey,reading.get(readKey)-1);else reading.delete(readKey);}
 }catch(e){if(res.destroyed||e.name==='AbortError')return;storage.diagnostics?.record(e,{stage:'WebDAV',method:req.method,path:(()=>{try{return route(req.url);}catch{return undefined;}})(),httpStatus:res.headersSent?res.statusCode:502});if(res.headersSent)res.destroy();else res.writeHead(502).end();}
 });
 server.on('connection',s=>{sockets.add(s);s.once('close',()=>sockets.delete(s));});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {async deleteSelected(run,selected=[]){
  if(stopping)throw Error('DELETE_BUSY_SESSION');
  if(metadata||writing)throw Error('DELETE_BUSY_WRITE');
  const keys=Array.isArray(selected)?selected.filter(valid).map(p=>p.toLowerCase()):[];
  for(const k of keys)deleting.add(k);
  metadata=true;writing++;
  try{return await run(reading,()=>!stopping);}
  finally{deleting.clear();metadata=false;writing--;}
 },async trashFiles(plan,queued){
  if(stopping||metadata)throw Error('TRASH_BUSY');
  metadata=true;writing++;
  try{await require('./trash.cjs').applyTrash(storage,plan,queued,reading);}
  finally{metadata=false;writing--;}
 },async moveFiles(moves,destination){if(stopping||storage.readOnly||storage.importing||storage.queue.paused||metadata)throw Error('METADATA_BUSY');const affected=moves.flatMap(m=>[m.from,m.to]);if([...paths].some(p=>affected.some(x=>overlap(p,x)))||storage.queue.jobs.some(j=>affected.some(x=>overlap(j.path,x))))throw Error('PATH_PENDING');metadata=true;writing++;for(const p of affected)paths.add(p.toLowerCase());try{await tree.moveFiles(moves,destination,storage.publishPath?record=>storage.publishPath(record):undefined);}finally{metadata=false;writing--;for(const p of affected)paths.delete(p.toLowerCase());}} ,server,url:'http://127.0.0.1:'+server.address().port,secret,stop(){stopping=true;for(const s of sockets)s.destroy();server.close();},get writing(){return writing;},get receiving(){return receiving;},get prepared(){return prepared;},writeResults};
}
module.exports={startDav,route};
