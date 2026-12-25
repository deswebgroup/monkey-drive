'use strict';
const http=require('node:http');const {randomBytes,timingSafeEqual}=require('node:crypto');const {once}=require('node:events');
const {parseRange}=require('./ranges.cjs');
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
async function startDav(storage){
 const secret=randomBytes(32).toString('hex'),expected=Buffer.from('Basic '+Buffer.from('monkey:'+secret).toString('base64'));let active=0;
 const server=http.createServer(async(req,res)=>{
 try{const auth=Buffer.from(req.headers.authorization||'');if(auth.length!==expected.length||!timingSafeEqual(auth,expected)){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Monkey Drive"'}).end();return;}
 const pieces=req.url.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
 const group=pieces[0],name=pieces[1],groups=['Movies','Series'];const entry=pieces.length===2?storage.catalog.entries.find(e=>e.category===group&&e.name===name):null;
 const folder=pieces.length===0||pieces.length===1&&groups.includes(group);
 if(!entry&&!folder){res.writeHead(404).end();return;}
 if(req.method==='OPTIONS'){res.writeHead(200,{DAV:'1',Allow:'OPTIONS, PROPFIND, GET, HEAD'}).end();return;}
 if(req.method==='PROPFIND'){
 const depth=req.headers.depth||'infinity';if(!['0','1'].includes(depth)){res.writeHead(403).end();return;}
 const rows=[];const add=(p,dir,size)=>rows.push('<D:response><D:href>'+xml(p)+'</D:href><D:propstat><D:prop><D:resourcetype>'+(dir?'<D:collection/>':'')+'</D:resourcetype><D:getcontentlength>'+size+'</D:getcontentlength><D:getlastmodified>Fri, 25 Dec 2026 00:00:00 GMT</D:getlastmodified></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>');
 const root='/'+pieces.map(encodeURIComponent).join('/')+(folder&&pieces.length?'/':'');add(root,folder,entry?.size||0);
 if(folder&&depth==='1'){if(!group)groups.forEach(g=>add('/'+g+'/',true,0));else storage.catalog.entries.filter(e=>e.category===group).forEach(e=>add('/'+group+'/'+encodeURIComponent(e.name),false,e.size));}
 res.writeHead(207,{'Content-Type':'application/xml; charset=utf-8'}).end('<?xml version="1.0"?><D:multistatus xmlns:D="DAV:">'+rows.join('')+'</D:multistatus>');return;}
 if(!['GET','HEAD'].includes(req.method)||!entry){res.writeHead(405).end();return;}
 let range;try{range=parseRange(req.headers.range,entry.size);}catch{res.writeHead(416,{'Content-Range':'bytes */'+entry.size}).end();return;}
 if(active>=4&&req.method==='GET'){res.writeHead(503,{'Retry-After':'2'}).end();return;}
 const headers={'Accept-Ranges':'bytes','Content-Length':range.end-range.start+1,'Content-Type':'application/octet-stream'};
 if(range.partial)headers['Content-Range']='bytes '+range.start+'-'+range.end+'/'+entry.size;
 if(req.method==='HEAD'){res.writeHead(range.partial?206:200,headers).end();return;}
 active++;try{for await(const data of storage.read(entry,range.start,range.end)){if(res.destroyed)return;if(!res.headersSent)res.writeHead(range.partial?206:200,headers);if(!res.write(data))await Promise.race([once(res,'drain'),once(res,'close')]);}res.end();}finally{active--;}
 }catch{if(res.headersSent)res.destroy();else res.writeHead(502).end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {server,url:'http://127.0.0.1:'+server.address().port,secret};
}
module.exports={startDav};
