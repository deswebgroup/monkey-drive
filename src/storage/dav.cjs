'use strict';
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {randomBytes,timingSafeEqual,randomUUID}=require('node:crypto');
const {pipeline}=require('node:stream/promises'),{createWriteStream}=require('node:fs');
const {diskSpace,canStage}=require('./policy.cjs');
const {MAX_JOBS}=require('./transfer-policy.cjs');
const {Transform}=require('node:stream');
const {parseRange}=require('./ranges.cjs'),{valid}=require('./tree.cjs');
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
function route(url){const p=new URL(url,'http://127.0.0.1').pathname.split('/').filter(Boolean).map(decodeURIComponent);if(p.some(s=>s.includes('/')||s.includes('\\'))||p.length&&!valid(p.join('/')))throw Error('Ruta inválida');return p.join('/');}
const href=(p,dir)=>'/'+p.split('/').map(encodeURIComponent).join('/')+(dir&&p?'/':'');
async function startDav(storage){
 const secret=randomBytes(32).toString('hex'),expected=Buffer.from('Basic '+Buffer.from('monkey:'+secret).toString('base64'));let active=0,writing=0,metadata=false,stopping=false,reserved=0;const paths=new Set();const sockets=new Set();const writeResults=new Map();
 const tree=storage.tree;
 const server=http.createServer({requestTimeout:0},async(req,res)=>{
 try{
 const auth=Buffer.from(req.headers.authorization||'');if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Monkey Drive"'}).end();return;}
 let p;try{p=route(req.url);}catch{res.writeHead(400).end();return;}
 const entry=tree.get(p),method=req.method;
 const started=Date.now();res.once('finish',()=>{if(method==='PUT'){const k=p.toLowerCase();writeResults.delete(k);writeResults.set(k,{status:res.statusCode,at:Date.now()});if(writeResults.size>500)writeResults.delete(writeResults.keys().next().value);}if(storage.operations){storage.operations.push({method,status:res.statusCode,ms:Date.now()-started});if(storage.operations.length>100)storage.operations.shift();}});
 if(stopping){res.writeHead(503,{'Connection':'close'}).end();return;}
 if(method==='OPTIONS'){res.writeHead(200,{DAV:'1',Allow:'OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL, MOVE, DELETE'}).end();return;}
 if(['PUT','MKCOL','MOVE','DELETE'].includes(method)){
 if(storage.queue.paused){res.writeHead(503,{'Retry-After':'30'}).end();return;}
 const put=method==='PUT';const k=p.toLowerCase();if(metadata||paths.has(k)||(!put&&(writing||storage.queue.running))||(put&&(writing>=MAX_JOBS||storage.queue.active?.size>=MAX_JOBS))){res.writeHead(503,{'Retry-After':'2'}).end();return;}writing++;paths.add(k);if(!put)metadata=true;
 try{
 if(!p){res.writeHead(403).end();return;}
 if(storage.queue.jobs.some(j=>j.path.toLowerCase()===p.toLowerCase()||j.path.toLowerCase().startsWith(p.toLowerCase()+'/'))){res.writeHead(409).end();return;}
 if(method==='MKCOL'){if(entry){res.writeHead(405).end();return;}await tree.mkdir(p,storage.publishPath?record=>storage.publishPath(record):undefined);res.writeHead(201).end();return;}
 if(method==='DELETE'){if(!entry){res.writeHead(404).end();return;}await tree.remove(p);res.writeHead(204).end();return;}
 if(method==='MOVE'){if(!entry){res.writeHead(404).end();return;}const dest=new URL(req.headers.destination||'', 'http://'+req.headers.host);if(dest.host!==req.headers.host){res.writeHead(403).end();return;}const target=route(dest.pathname);if(tree.get(target)&&target.toLowerCase()!==p.toLowerCase()){res.writeHead(412).end();return;}if(storage.queue.jobs.some(j=>j.path.toLowerCase()===target.toLowerCase()||j.path.toLowerCase().startsWith(target.toLowerCase()+'/'))){res.writeHead(409).end();return;}await tree.move(p,target,storage.publishPath?record=>storage.publishPath(record):undefined);res.writeHead(201).end();return;}
 if(storage.queue.blocked(p)){res.writeHead(403).end();return;}
 if(entry?.dir||!tree.parent(p)?.dir){res.writeHead(409).end();return;}
 await fs.mkdir(storage.spool,{recursive:true});const id=randomUUID(),temp=path.join(storage.spool,id+'.pending');
 let reservation=0;try{const size=Number(req.headers['content-length']);const free=(await diskSpace(storage.spool)).free;if(!canStage(free-reserved,size)){storage.diagnostics?.record(Error('HTTP_507'),{stage:'WebDAV',method:'PUT',path:p,total:size,httpStatus:507});res.writeHead(507).end();return;}reserved+=size;reservation=size;let received=0;const guard=new Transform({transform(chunk,enc,cb){received+=chunk.length;if(received>size)return cb(Error('Tamaño excedido'));cb(null,chunk);}});await pipeline(req,guard,createWriteStream(temp,{flags:'wx'}));if(received!==size)throw Error('Copia incompleta');const f=await fs.open(temp,'r+');try{await f.sync();}finally{await f.close();}
 const j=await storage.queue.add(id,p,(await fs.stat(temp)).size);if(stopping||storage.queue.paused){j.state='pausado';await storage.queue.save(j);res.writeHead(503).end();return;}const done=await storage.queue.run(j);res.writeHead(done?(entry?204:201):403).end();}
 catch(e){if(!storage.queue.jobs.some(j=>j.id===id)){storage.diagnostics?.record(e,{stage:'WebDAV',method:'PUT',path:p,httpStatus:502});await fs.rm(temp,{force:true}).catch(()=>{});}if(!res.destroyed)res.writeHead(502).end();}finally{reserved-=reservation;}return;
 }finally{writing--;paths.delete(k);if(!put)metadata=false;}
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
 active++;const controller=new AbortController();const stop=()=>controller.abort();res.once('close',stop);res.setTimeout(20000,()=>{controller.abort();res.destroy();});try{for await(const data of storage.read(entry,range.start,range.end,controller.signal)){if(res.destroyed)return;if(!res.headersSent)res.writeHead(range.partial?206:200,headers);if(!res.write(data))await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve();};res.once('drain',done);res.once('close',done);});}res.end();}finally{res.off('close',stop);active--;}
 }catch(e){storage.diagnostics?.record(e,{stage:'WebDAV',method:req.method,httpStatus:502});if(res.headersSent)res.destroy();else res.writeHead(502).end();}
 });
 server.on('connection',s=>{sockets.add(s);s.once('close',()=>sockets.delete(s));});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {server,url:'http://127.0.0.1:'+server.address().port,secret,stop(){stopping=true;for(const s of sockets)s.destroy();server.close();},get writing(){return writing;},writeResults};
}
module.exports={startDav,route};
