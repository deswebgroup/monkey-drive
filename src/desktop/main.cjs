'use strict';
const {app,BrowserWindow,ipcMain,dialog,Tray,Menu,nativeImage}=require('electron');
const {thumbnailKey,Thumbnails}=require('./thumbnail.cjs');const thumbnails=new Thumbnails();
const path=require('node:path'),fs=require('node:fs/promises');
const {TelegramClient}=require('telegram'),{StringSession}=require('telegram/sessions');
const QRCode=require('qrcode');
const {authenticate,validateCredentials}=require('../auth/engine.cjs');
const {createVault}=require('../auth/vault.cjs');
const {Catalog}=require('../storage/catalog.cjs');
const {Tree}=require('../storage/tree.cjs');
const {diskSpace}=require('../storage/policy.cjs');
const {indexSnapshot,libraryStats,measureDirectory,directMoves}=require('../storage/library-tools.cjs');
const {planMoves,overlap}=require('../storage/explorer.cjs');const {matches:verifiedReceipt}=require('../storage/verified-receipt.cjs');
const {planImport,stageMedia}=require('../storage/media-import.cjs');
const updater=require('./updater.cjs');
let updateState={state:'idle'},readyUpdate=null,updating=false;
const {Queue}=require('../storage/queue.cjs');
const {DiagnosticLog,codeOf}=require('../storage/diagnostic-log.cjs');let diagnosticLog;
const {TelegramStorage}=require('../storage/telegram.cjs');
const {MultiDrive,validTitle}=require('./multi-drive.cjs');let multi=null;
const {startDav}=require('../storage/dav.cjs');
const {mount,letter}=require('../mount/windows.cjs');
const {merge}=require('../mount/queue-view.cjs');
const {configured}=require('../auth/app-config.cjs');
const {restoreAndMount,mountOnLogin,mountAllOnLogin}=require('./startup.cjs');
let mountState={state:'pendiente',message:''};
function setMountState(state,message=''){mountState={state,message};notify();}
let autoMounting=false,autoMountReport=null;
async function autoMount(){
 if(stopping||quitting||!storage)return false;
 if(!config.rclone){setMountState('error','No se encontró Rclone. Revisa la instalación.');return false;}
 return locked(async()=>{
  const session=storage,manager=multi,units=[{id:'primary',drive:config.drive},...(manager?.units||[])];
  autoMounting=true;autoMountReport={drive:null,total:units.length,failed:[]};notify();
  try{
   const result=await mountAllOnLogin({
    units,canContinue:()=>!stopping&&!quitting&&storage===session&&multi===manager,
    isMounted:u=>u.id==='primary'?!!child:!!manager?.live.get(u.id)?.child,
    mount:async u=>{if(u.id==='primary'){if(!await mountOnLogin({connected:!!storage,mounted:!!child,available:!!config.rclone,stopping:stopping||quitting,mount:mountPrimary,onStage:setMountState}))throw Error('PRIMARY_MOUNT_FAILED');}else await manager.start(u.id,config.rclone);},
    onProgress:(u,r)=>{autoMountReport={drive:u.drive,total:units.length,failed:[...r.failed]};notify();},
    onFailure:(u,e)=>{if(u.id!=='primary')diagnosticLog?.record(e,{stage:'montaje',operation:'autoMount'+u.drive});}
   });
   autoMountReport={drive:null,total:units.length,failed:[...result.failed,...result.skipped]};return !autoMountReport.failed.length;
  }finally{autoMounting=false;notify();}
 });
}
const {VfsRecovery}=require('../mount/vfs-recovery.cjs');let vfsRecovery=new VfsRecovery();
let rcloneJobs=[],rcloneQueueState='desmontada',queuePolling=false,queueTimer,appCredentials=null;
async function refreshQueue(){if(queuePolling||!child)return;const mounted=child;queuePolling=true;try{const items=await mounted.queue();if(child===mounted){rcloneJobs=items;rcloneQueueState='disponible';if(storage&&dav&&!stopping&&!quitting&&!busy){const {diskSpace}=require('../storage/policy.cjs');const free=(await diskSpace(storage.spool)).free;const selected=vfsRecovery.select(items,{jobs:storage.queue.jobs,writes:dav.writeResults,writing:dav.writing,maxWrites:storage.performance?.writes,paused:storage.queue.paused,waitUntil:storage.readCooldown.until,free,parentExists:p=>!!storage.tree.parent(p)?.dir});for(const item of selected){if(child!==mounted||stopping||quitting||storage.queue.paused||storage.readCooldown.until>Date.now())break;try{await mounted.retryVfs(item.vfsId);}catch(e){diagnosticLog?.record(e,{stage:'Rclone',method:'vfs/queue'});}}}}}catch(e){if(child===mounted){if(rcloneQueueState!=='no disponible')diagnosticLog?.record(e,{stage:'Rclone',method:'vfs/queue'});rcloneQueueState='no disponible';}}finally{queuePolling=false;}}
let win,tray,client,storage,dav,child,quitting=false,busy=false,config,root,prompt=null,stopping=false,syncTimer;
const {profileFor,CACHE_CHOICES}=require('../storage/performance.cjs');
const defaults={drive:'T',startup:false,rclone:'',channel:'',readOnly:false,performance:'balanced',cacheSize:'20'};
function send(event,data){if(win&&!win.isDestroyed())win.webContents.send(event,data);}
function status(){return {connected:!!storage,mounted:!!child,drive:config.drive,readOnly:config.readOnly===true,performance:profileFor(config.performance),cacheSize:config.cacheSize,extraUnits:multi?.snapshot()||[],autoMounting,autoMountReport,extraAvailable:!!multi,importState:storage?.importState||null,channel:!!config.channel,startup:config.startup,rclone:!!config.rclone,files:storage?.tree.nodes.filter(n=>!n.dir).length||0,bytes:storage?.tree.nodes.filter(n=>!n.dir).reduce((a,n)=>a+n.size,0)||0,metrics:storage?.snapshot()||{},jobs:merge(storage?.queue?.snapshot()||[],rcloneJobs,{nodes:storage?.tree.nodes||[],writes:dav?.writeResults||new Map(),fresh:rcloneQueueState==='disponible'}),rcloneQueueState,pipeline:{receiving:dav?.receiving||0,prepared:dav?.prepared||0,sending:storage?.queue?.uploadStage.active||0,verifying:storage?.queue?.verifyStage.active||0,processing:storage?.queue?.active.size||0,paused:storage?.queue?.paused??true,syncing:storage?.syncState?.state==='sincronizando'},quickLogin:!!appCredentials,history:storage?.queue?.history||[],nodes:storage?.tree.nodes.map(n=>({path:n.path,dir:n.dir,size:n.size||0,thumbnail:thumbnailKey(n),integrity:n.dir?'':verifiedReceipt(n,n)?'verified':n.source==='telegram-direct'?'direct':'unverified'}))||[],paused:storage?.queue?.paused??true,stopping,mountState,update:updateState,version:app.getVersion()};}
function notify(){send('state',status());}
async function save(){await fs.mkdir(root,{recursive:true});await fs.writeFile(path.join(root,'config.json'),JSON.stringify(config),{mode:0o600});}
function ask(label){return new Promise((resolve,reject)=>{if(prompt)return reject(Error('Solicitud pendiente'));const timer=setTimeout(()=>{prompt=null;reject(Error('Tiempo agotado'));},120000);prompt={resolve:v=>{clearTimeout(timer);prompt=null;resolve(v);}};send('prompt',label);});}
class UserMessage extends Error{}
function register(name,fn){ipcMain.handle(name,async(event,...args)=>{if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame)return {ok:false,error:'Origen no autorizado'};try{return {ok:true,data:await fn(...args)};}catch(e){const d=diagnosticLog?.record(e,{stage:'IPC',operation:name});return {ok:false,error:e instanceof UserMessage?e.message:'Operación no completada ('+(d?.code||codeOf(e))+'). Consulta Diagnóstico.'};}});}
async function locked(fn){if(busy)throw Error('Operación en curso');busy=true;try{return await fn();}finally{busy=false;notify();}}
async function login(mode,input={}){return locked(async()=>{
 if(storage||client)throw Error('Sesión activa');
 const api=createVault(path.join(root,'api.dpapi')),store=createVault(path.join(root,'session.dpapi'));
 const saved=await api.load();
 const credentials=saved?validateCredentials(...JSON.parse(saved)):(input.id||input.hash?validateCredentials(input.id,input.hash):appCredentials);if(!credentials)throw Error('Configura credenciales de aplicación');
 client=new TelegramClient(new StringSession(await store.load()),credentials.apiId,credentials.apiHash,{connectionRetries:3,floodSleepThreshold:0});
 client.setLogLevel('none');
 try{
 await authenticate({client,credentials,store,mode,showQR:async link=>send('qr',await QRCode.toDataURL(link)),password:()=>ask('Contraseña de Telegram (2FA)'),phoneNumber:()=>ask('Número internacional'),phoneCode:()=>ask('Código de Telegram')});
 await api.save(JSON.stringify([credentials.apiId,credentials.apiHash]));
 const me=await client.getMe();const profile=path.join(root,'account-'+me.id.toString());
 await fs.mkdir(profile,{recursive:true});let channel;
 try{channel=await fs.readFile(path.join(profile,'channel.txt'),'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!channel){const options=(await client.getDialogs({limit:undefined})).filter(d=>d.entity?.className==='Channel'&&d.entity?.broadcast&&d.entity?.title==='Monkey Drive');if(options.length>1)throw Error('Varios canales Monkey Drive; selección requerida');if(options.length===1){const r=await dialog.showMessageBox(win,{type:'question',buttons:['Cancelar','Vincular canal existente'],defaultId:0,cancelId:0,message:'Se encontró un canal Monkey Drive existente. ¿Vincularlo a este equipo?'});if(r.response!==1)throw Error('Canal no autorizado');channel=options[0].entity.id.toString();}else{if(mode==='resume')throw Error('Canal pendiente de autorización');channel=await TelegramStorage.create(client);}await fs.writeFile(path.join(profile,'channel.txt'),channel,{flag:'wx'});}
 const dialogs=await client.getDialogs({limit:undefined});const peer=dialogs.find(d=>d.entity?.id?.toString()===channel&&d.entity?.className==='Channel')?.inputEntity;
 if(!peer)throw Error('Canal privado no disponible');
 const catalog=await new Catalog(path.join(profile,'catalog.json')).load();storage=new TelegramStorage(client,peer,catalog);storage.diagnostics=diagnosticLog;storage.readOnly=config.readOnly===true;storage.accountId=me.id.toString();storage.channelId=channel;storage.tree=await new Tree(path.join(profile,'tree.json')).load(catalog.entries);storage.spool=path.join(profile,'pending');storage.queue=await new Queue(storage).load();storage.configurePerformance(config.performance,config.cacheSize);storage.queue.paused=true;await storage.syncChannel();clearInterval(syncTimer);syncTimer=setInterval(()=>void syncSweep(),60000);config.channel=channel;await save();try{multi=await new MultiDrive({root,account:storage.accountId,primary:storage,primaryDrive:()=>config.drive,client,diagnostics:diagnosticLog,notify,mount,startDav,makeStorage:async(peer,folder,id)=>{const catalog=await new Catalog(path.join(folder,'catalog.json')).load();const s=new TelegramStorage(client,peer,catalog);s.diagnostics=diagnosticLog;s.accountId=storage.accountId;s.channelId=id;s.tree=await new Tree(path.join(folder,'tree.json')).load(catalog.entries);s.spool=path.join(folder,'pending');s.queue=await new Queue(s).load();return s;}}).load();storage.sharedActivity=()=>multi?.activity()||{playbacks:storage.playbacks,downloads:storage.downloads,lastRead:storage.lastRead};}catch(e){diagnosticLog?.record(e,{stage:'MultiDrive'});multi=null;}return status();
 }catch(e){diagnosticLog?.record(e,{stage:'autenticación'});multi=null;storage=null;await client.disconnect().catch(()=>{});client=null;throw e;}finally{send('qr','');}
 });}
async function doMount(){return locked(mountPrimary);}
async function mountPrimary(){if(stopping||quitting||!storage||!config.rclone||child)throw Error('Configuración incompleta');setMountState('sincronizando');try{if(!await storage.syncChannel())throw Error('Sincronización requerida');setMountState('montando');dav=await startDav(storage);child=await mount({drive:config.drive,rclone:config.rclone,dav,cache:path.join(root,storage.readOnly?'cache-readonly':'cache-alpha17'),diagnostics:diagnosticLog,readOnly:storage.readOnly,performance:storage.performance,cacheSize:config.cacheSize});vfsRecovery=new VfsRecovery();rcloneJobs=[];rcloneQueueState='consultando';clearInterval(queueTimer);queueTimer=setInterval(()=>{void refreshQueue();if(child&&!stopping&&!quitting&&!busy&&!storage?.importing)storage?.queue?.tick();},1000);void refreshQueue();child.once('exit',()=>{clearInterval(queueTimer);rcloneJobs=[];rcloneQueueState='desmontada';child=null;if(dav)dav.server.close();dav=null;setMountState('desmontada');});storage.queue.paused=storage.readOnly;setMountState('montada');return status();}catch(e){diagnosticLog?.record(e,{stage:'montaje'});if(dav)dav.stop();dav=null;const messages={'Sincronización requerida':'No se pudo sincronizar Telegram. Comprueba la conexión y pulsa Montar.','Letra ocupada':'La letra seleccionada está ocupada. Elige otra en Unidad virtual.','Rclone no pudo montar':'Rclone no pudo montar la unidad. Comprueba WinFsp y la letra seleccionada.','Tiempo de montaje agotado':'El montaje tardó demasiado. Revisa WinFsp y vuelve a intentarlo.'};setMountState('error',messages[e.message]||'No se pudo montar la unidad. Revisa la conexión, WinFsp y la letra seleccionada.');throw e;}}

const delay=ms=>new Promise(r=>setTimeout(r,ms));
let sweeping=false;
async function syncSweep(){if(sweeping||quitting||stopping||busy||!storage)return;sweeping=true;const initial=storage;try{const units=[...(child?[storage]:[]),...[...(multi?.live.values()||[])].filter(c=>c.child).map(c=>c.storage)];for(const s of units){if(quitting||stopping||busy||storage!==initial)break;if(s!==storage&&![...(multi?.live.values()||[])].some(c=>c.child&&c.storage===s))continue;if(!s.importing)await s.syncChannel({incremental:true});notify();}}catch(e){diagnosticLog?.record(e,{stage:'sincronización automática'});}finally{sweeping=false;}}
function requestSync(s){if(!s||stopping||quitting||s.importing)throw new UserMessage('Unidad no disponible para sincronizar.');void s.syncChannel({incremental:true}).then(()=>notify()).catch(e=>diagnosticLog?.record(e,{stage:'sincronización'}));return status();}
async function stopEngine({exit=false,strict=false}={}){
 if(stopping)return false;if(storage?.syncState?.state==='sincronizando'||multi?.syncing)throw new UserMessage('La sincronización está terminando. Intenta desmontar nuevamente.');await refreshQueue();if(child&&(rcloneQueueState!=='disponible'||rcloneJobs.length)){if(strict)throw new UserMessage('Termina las escrituras pendientes de Windows antes de cerrar sesión.');const confirm=await dialog.showMessageBox(win,{type:'warning',buttons:['Volver','Conservar pendientes y desmontar'],defaultId:0,cancelId:0,message:'Hay archivos pendientes en Rclone o no se pudo consultar la cola.',detail:'Conserva los originales. Las escrituras locales pueden no estar confirmadas en Telegram.'});if(confirm.response!==1)return false;}if(storage?.syncState?.state==='sincronizando'||multi?.syncing)throw new UserMessage('La sincronización está terminando. Intenta nuevamente.');stopping=true;notify();
 try{
  storage?.queue?.pause();
  const d=dav,c=child;if(d)d.stop();
  if(c&&c.exitCode===null){const ended=new Promise(resolve=>c.once('exit',resolve));c.kill();await Promise.race([ended,delay(5000)]);}
  if(child&&child.exitCode===null)throw Error('Rclone aún activo');
  const until=Date.now()+8000;while((storage?.queue?.running||storage?.busy||d?.writing)&&Date.now()<until)await delay(100);
  if(storage?.queue?.running||storage?.busy||d?.writing){
   if(!exit){throw Error('Transferencia pausada; sigue cerrando operaciones de red. Puedes salir de forma segura o reintentar.');}
   const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Volver','Cerrar de emergencia'],defaultId:0,cancelId:0,message:'Hay operaciones que no respondieron.',detail:'Se conservarán los temporales y los manifiestos. Una transferencia no confirmada puede requerir revisión manual. No se borrarán documentos de Telegram. Cierra Plex antes de continuar.'});
   if(answer.response!==1)return false;
   if(storage?.queue?.committing){dialog.showErrorBox('Monkey Drive','El índice está confirmando una escritura. Intenta salir nuevamente.');return false;}
   quitting=true;app.exit(0);return true;
  }
  if(exit){await multi?.stopAll();quitting=true;app.quit();}
  return true;
 }finally{stopping=false;if(!quitting)notify();}
}
async function logoutTelegram(){return locked(async()=>{
 if(!client||!storage||stopping)throw new UserMessage('No hay una sesión de Telegram disponible.');
 const active=()=>storage?.importing||storage?.busy||storage?.downloads||storage?.activity().playbacks||storage?.queue?.running||dav?.writing||storage?.syncState?.state==='sincronizando'||multi?.busy||multi?.activeWrites||multi?.downloads||multi?.syncing;
 if(active())throw new UserMessage('Cierra Plex y espera a que terminen las transferencias y sincronizaciones.');
 const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancelar','Cerrar sesión de Telegram'],defaultId:0,cancelId:0,message:'¿Cerrar sesión de Telegram en este equipo?',detail:'Se desmontarán todas las unidades. Se conservarán los archivos, perfiles y pendientes guardados. Deberás vincular Telegram nuevamente.'});
 if(answer.response!==1)return {cancelled:true};
 if(active())throw new UserMessage('Hay operaciones activas. Intenta nuevamente cuando terminen.');
 try{await storage.queue.assertPreserved();await multi?.assertSafeToStopAll();}catch{throw new UserMessage('No se pudo comprobar la conservación de los pendientes. Revisa las transferencias.');}
 if(active())throw new UserMessage('Hay operaciones activas. Intenta nuevamente cuando terminen.');
 if(!await stopEngine({strict:true}))return {cancelled:true};
 await multi?.stopAll();
 if(child||multi?.mounted||active())throw new UserMessage('No se pudieron detener todas las unidades. Intenta nuevamente.');
 const current=client;
 // Invalida exclusivamente la autorización MTProto actual antes de quitar su bóveda.
 const {Api}=require('telegram');
 await current.invoke(new Api.auth.LogOut());
 clearInterval(syncTimer);clearInterval(queueTimer);
 client=null;storage=null;multi=null;autoMountReport=null;dav=null;rcloneJobs=[];rcloneQueueState='desmontada';
 config.channel='';setMountState('sin sesión','Vincula Telegram para continuar.');
 try{await fs.rm(path.join(root,'session.dpapi'),{force:true});await save();}finally{await current.disconnect().catch(()=>{});notify();}
 return status();
 });}
async function requestExit(){if(stopping||busy)return;if(multi?.busy){dialog.showErrorBox('Monkey Drive','Espera a que termine el montaje de la unidad adicional.');return;}if(multi?.activeWrites){dialog.showErrorBox('Monkey Drive','Termina las cargas de las unidades adicionales antes de salir.');return;}try{await multi?.assertSafeToStopAll();}catch{dialog.showErrorBox('Monkey Drive','Hay escrituras o lecturas pendientes en las unidades adicionales. Revisa sus transferencias.');return;}if(multi?.downloads){dialog.showErrorBox('Monkey Drive','Cierra la reproducción en las unidades adicionales antes de salir.');return;}if(storage?.importing){dialog.showErrorBox('Monkey Drive','La preparación local está activa. Conserva los originales y espera a que termine antes de cerrar.');return;}const active=!!(storage?.busy||storage?.downloads||storage?.queue?.running||dav?.writing);if(active){const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Volver','Pausar y salir'],defaultId:0,cancelId:0,message:'Cerrar Monkey Drive',detail:'Se interrumpirán lecturas y cargas activas. Se conservarán los archivos pendientes. Cierra Plex antes de salir.'});if(r.response!==1)return;}try{await stopEngine({exit:true});}catch{dialog.showErrorBox('Monkey Drive','No se pudo detener Rclone. Revisa sus procesos en el Administrador de tareas.');}}

function createWindow(){win=new BrowserWindow({width:1440,height:900,minWidth:650,minHeight:620,backgroundColor:'#5a606b',icon:path.join(__dirname,'monkey.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});win.loadFile(path.join(__dirname,'index.html'));win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());win.on('close',e=>{if(!quitting){e.preventDefault();win.hide();}});}
if(!app.requestSingleInstanceLock()){app.quit();}else{
app.on('second-instance',()=>win?.show());
app.whenReady().then(async()=>{
 if(process.platform!=='win32'){app.quit();return;}
 app.setAppUserModelId('club.monkey.drive');
 if(app.isPackaged){const shell=require('electron').shell;for(const dir of [app.getPath('desktop'),path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs')]){const shortcut=path.join(dir,'Monkey Drive.lnk');try{await fs.access(shortcut);shell.writeShortcutLink(shortcut,'update',{icon:path.join(process.resourcesPath,'vendor','monkey.ico'),iconIndex:0});}catch{}}}
 root=path.join(app.getPath('userData'),'local');diagnosticLog=await new DiagnosticLog(path.join(root,'diagnostic-events.json')).load();config={...defaults};try{config={...defaults,...JSON.parse(await fs.readFile(path.join(root,'config.json'),'utf8'))};letter(config.drive);config.performance=profileFor(config.performance).id;if(!CACHE_CHOICES.includes(config.cacheSize))config.cacheSize='20';}catch(e){if(e.code!=='ENOENT'){dialog.showErrorBox('Monkey Drive','Configuración inválida. No se inició el motor.');app.quit();return;}}
 config.rclone=path.join(app.isPackaged?process.resourcesPath:app.getAppPath(),'vendor','rclone.exe');try{await fs.access(config.rclone);}catch{config.rclone='';}
 appCredentials=await configured(root).catch(()=>null);register('state',()=>status());register('thumbnail',async(id,p,key)=>{if(stopping||quitting||!storage||typeof id!=='string'||typeof key!=='string'||!require('../storage/tree.cjs').valid(p))return {state:'missing'};let c;try{c=selectedContext(id);}catch{return {state:'missing'};}if(!c.child||!c.storage)return {state:'missing'};return thumbnails.get(c.storage,p,key,()=>{try{return !stopping&&!quitting&&selectedContext(id).storage===c.storage&&selectedContext(id).child===c.child;}catch{return false;}});});register('libraryStats',async()=>{if(!storage)throw new UserMessage('Conecta Telegram primero.');const [cache,readCache,spool,disk]=await Promise.all([measureDirectory(path.join(root,'cache-alpha17')),measureDirectory(path.join(root,'cache-readonly')),measureDirectory(storage.spool),diskSpace(root)]);return {...libraryStats(storage.tree.nodes),cache,readCache,spool,disk};});register('exportIndex',(id='primary')=>locked(async()=>{const c=selectedContext(id),s=c.storage;if(!s)throw new UserMessage('Conecta Telegram primero.');const snapshot=indexSnapshot(s.tree.nodes,{account:s.accountId,channel:s.channelId});const r=await dialog.showSaveDialog(win,{defaultPath:path.join(app.getPath('documents'),'MonkeyDrive-'+c.drive+'-index-'+Date.now()+'.json'),filters:[{name:'Índice Monkey Drive',extensions:['json']}]});if(r.canceled||!r.filePath)return status();const drives=new Set([config.drive,...(multi?.units||[]).map(u=>u.drive)]);if(drives.has(path.win32.parse(r.filePath).root.slice(0,1).toUpperCase()))throw new UserMessage('Guarda el respaldo fuera de las unidades virtuales.');const handle=await fs.open(r.filePath,'wx');try{await handle.writeFile(JSON.stringify(snapshot,null,2));await handle.sync();}finally{await handle.close();}return status();}));register('organizeDirect',(sources,destination,id='primary')=>locked(async()=>{const c=writableContext(id),s=c.storage;directMoves(s.tree.nodes,sources,destination);return explorerMove(c,sources,destination);}));register('openTelegramPortal',async()=>{await require('electron').shell.openExternal('https://my.telegram.org/');return true;});register('diagnosticEvents',()=>diagnosticLog.snapshot());register('copyDiagnostics',()=>{const report={version:app.getVersion(),...diagnosticLog.snapshot()};require('electron').clipboard.writeText(JSON.stringify(report,null,2));return {count:report.entries.length};});register('syncChannel',()=>locked(async()=>requestSync(storage)));register('exitApp',()=>requestExit());register('logoutTelegram',logoutTelegram);register('resumeQueue',async()=>{if(!storage||!child||stopping||storage.readOnly)throw new UserMessage('Monta la unidad en modo lectura y escritura primero.');void storage.queue.resume().catch(e=>diagnosticLog?.record(e,{stage:'cola'}));return status();});register('cancelTransfer',async id=>{if(!storage||typeof id!=='string')throw Error('Sin transferencia');await storage.queue.cancel(id);return status();});register('allowTransfer',async id=>{if(!storage||typeof id!=='string'||child)throw Error('Desmonta antes de liberar la ruta');await storage.queue.allow(id);return status();});register('diagnostics',async()=>{const disk=await diskSpace(root);let probe='Sin archivo registrado';const entry=storage?.tree.nodes.find(n=>!n.dir&&n.size>0);if(entry){try{let n=0;for await(const b of storage.read(entry,0,Math.min(4095,entry.size-1)))n+=b.length;probe='Telegram: '+n+' bytes leídos';if(dav){const r=await fetch(dav.url+'/'+entry.path.split('/').map(encodeURIComponent).join('/'),{headers:{Authorization:'Basic '+Buffer.from('monkey:'+dav.secret).toString('base64'),Range:'bytes=0-'+Math.min(4095,entry.size-1)},signal:AbortSignal.timeout(20000)});const bytes=await r.arrayBuffer();probe+=' · WebDAV '+r.status+' / '+bytes.byteLength+' bytes';}}catch(e){probe='Prueba de lectura fallida: '+(storage.lastError||e.name);}}return {free:disk.free,total:disk.total,connected:!!storage,mounted:!!child,version:app.getVersion(),pending:storage?.queue?.jobs.length||0,probe,lastError:storage?.lastError||''};});register('updates',async()=>{if(updating)throw Error('Actualización en curso');updating=true;readyUpdate=null;updateState={state:'checking'};notify();try{const release=await updater.check(app.getVersion());if(!release){updateState={state:'current'};return status();}updateState={state:'downloading',version:release.version,percent:0};const file=await updater.download(release,path.join(root,'updates'),(bytes,total)=>{updateState.percent=Math.floor(bytes*100/total);});readyUpdate={...release,file};updateState={state:'ready',version:release.version,percent:100};return status();}catch(e){diagnosticLog?.record(e,{stage:'actualización'});updateState={state:'error',message:e.message==='Repositorio privado o no disponible'?e.message:'No se pudo descargar o verificar la actualización'};return status();}finally{updating=false;notify();}});
 register('installUpdate',()=>locked(async()=>{if(!readyUpdate||updating)throw new UserMessage('Primero descarga y verifica la actualización.');if(child||multi?.mounted||multi?.busy||storage?.busy||storage?.downloads||storage?.queue?.running||dav?.writing||stopping)throw new UserMessage('Cierra Plex, desmonta la unidad y espera que se detengan las cargas activas.');try{await storage?.queue?.assertPreserved();}catch{throw new UserMessage('No se pudo comprobar la conservación de los pendientes. Conserva los originales y revisa Diagnóstico antes de instalar.');}const selected=readyUpdate;const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancelar','Abrir instalador'],defaultId:0,cancelId:0,message:'Instalar Monkey Drive '+selected.version,detail:'El instalador no tiene firma digital. Confirma que proviene de nuestro repositorio. Se cerrará Monkey Drive. Los pendientes guardados se conservarán para recuperarlos después de actualizar.'});if(answer.response!==1)return status();if(await updater.hashFile(selected.file)!==selected.sha)throw new UserMessage('El instalador no supera la verificación de integridad. Descárgalo nuevamente.');const result=await require('electron').shell.openPath(selected.file);if(result)throw new UserMessage('Windows no pudo abrir el instalador. Revisa los permisos o descarga desde Releases.');app.quit();return status();}));register('login',(mode,input)=>{if(!['qr','phone','resume'].includes(mode))throw Error('Modo inválido');return login(mode,input).then(async()=>{await autoMount();return status();});});
 register('answer',v=>{if(typeof v!=='string'||v.length>256||!prompt)throw Error('Respuesta inválida');prompt.resolve(v);});
 register('settings',async v=>locked(async()=>{if(child)throw Error('Desmonta primero');if((v.performance!==undefined||v.cacheSize!==undefined)&&(multi?.mounted||storage?.queue?.running||storage?.syncState?.state==='sincronizando'))throw new UserMessage('Desmonta todas las unidades y termina operaciones antes de cambiar rendimiento.');const chosen=letter(v.drive);if(multi?.hasLetter(chosen))throw new UserMessage('La letra pertenece a una unidad adicional.');config.drive=chosen;config.startup=v.startup===true;if(typeof v.readOnly==='boolean'){config.readOnly=v.readOnly;if(storage)storage.readOnly=v.readOnly;}if(v.performance!==undefined||v.cacheSize!==undefined){config.performance=profileFor(v.performance??config.performance).id;config.cacheSize=CACHE_CHOICES.includes(v.cacheSize)?v.cacheSize:config.cacheSize;storage?.configurePerformance(config.performance,config.cacheSize);}app.setLoginItemSettings({openAtLogin:config.startup});await save();return status();}));

 register('importMedia',(destination,folder,id='primary')=>locked(async()=>{
 const c=writableContext(id),s=c.storage,{valid,protectedRoot}=require('../storage/tree.cjs');
 if(s.busy||s.downloads||s.queue.running||c.dav.writing||s.syncState.state==='sincronizando'||s.queue.jobs.some(j=>!['cancelado','completado'].includes(j.state)))throw new UserMessage('Espera a que terminen las operaciones de esta unidad.');
 if(typeof destination!=='string'||destination&&!valid(destination)||protectedRoot(destination)||!s.tree.get(destination)?.dir||typeof folder!=='boolean')throw new UserMessage('Selecciona una carpeta de destino.');
 const queued=await c.child.queue();if(queued.length)throw new UserMessage('Hay escrituras pendientes de Windows.');
 s.importing=true;s.importState={state:'seleccionando',staged:0,total:0};notify();
 try{
  const selection=await dialog.showOpenDialog(win,{properties:folder?['openDirectory']:['openFile','multiSelections'],title:folder?'Seleccionar carpeta':'Seleccionar archivos'});
  if(selection.canceled){s.importState=null;return status();}
  const drives=new Set([config.drive,...(multi?.units||[]).map(u=>u.drive)]);
  const items=await planImport(selection.filePaths,destination,{folder,forbidden:p=>drives.has(path.win32.parse(p).root.slice(0,1).toUpperCase())});
  s.importState={state:'preparando',staged:0,total:items.length};notify();
  const r=await stageMedia(s,items,{onProgress:(staged,total)=>{s.importState={state:'preparando',staged,total};notify();}});
  s.importState={state:r.error?'parcial':'preparado',staged:r.staged,total:r.total};
  if(r.error){diagnosticLog?.record(r.error,{stage:'preparación local'});throw new UserMessage('Preparados '+r.staged+' de '+r.total+'. Se conservaron los originales; revisa Diagnóstico. Los preparados seguirán la cola.');}
  return status();
 }finally{s.importing=false;notify();}
}));function extraIdle(){if(!multi||!storage||stopping||storage.busy||storage.downloads||storage.queue.running||dav?.writing||storage.syncState.state==='sincronizando'||multi.downloads||multi.activeWrites||multi.syncing)throw new UserMessage('Espera a que terminen las operaciones antes de administrar las unidades adicionales.');}
 register('extraCandidates',()=>locked(async()=>{extraIdle();return multi.candidates();}));
 register('extraAdd',(id,drive,readOnly=false)=>locked(async()=>{extraIdle();await multi.add(id,letter(drive),readOnly);return status();}));
 register('extraCreate',(name,drive,readOnly=false)=>locked(async()=>{extraIdle();drive=letter(drive);if(typeof readOnly!=='boolean'||!validTitle(name)||multi.hasLetter(drive)||drive===config.drive||multi.units.length>=4)throw new UserMessage('Nombre o letra inválidos, o máximo de unidades alcanzado.');const r=await dialog.showMessageBox(win,{type:'question',buttons:['Cancelar','Crear canal privado'],defaultId:0,cancelId:0,message:'¿Crear el canal privado '+name+' en tu Telegram?'});if(r.response!==1)return status();const {Api}=require('telegram');const created=await storage.guardedRead(()=>client.invoke(new Api.channels.CreateChannel({title:name,about:'Unidad privada de Monkey Drive',broadcast:true})));const c=created.chats.find(x=>x instanceof Api.Channel);if(!c)throw Error('MULTI_CHANNEL');await multi.persist([...multi.units,{id:c.id.toString(),name,drive,readOnly}]);return status();}));
 register('extraMode',(id,readOnly)=>locked(async()=>{extraIdle();await multi.setMode(id,readOnly);return status();}));
 register('extraResume',id=>locked(async()=>{const c=multi?.live.get(id);if(!c?.child||c.storage.readOnly)throw Error('Unidad no disponible');void c.storage.queue.resume().catch(e=>diagnosticLog?.record(e,{stage:'cola adicional'}));return status();}));
 register('extraCancel',(id,job)=>locked(async()=>{const c=multi?.live.get(id);if(!c?.child||c.storage.readOnly||typeof job!=='string')throw Error('Unidad no disponible');await c.storage.queue.cancel(job);return status();}));
 register('extraMount',id=>locked(async()=>{extraIdle();await multi.start(id,config.rclone);return status();}));
 register('extraSync',id=>locked(async()=>requestSync(selectedContext(id).storage)));
 register('extraUnmount',id=>locked(async()=>{if(!multi)throw Error('MULTI_CONFIG');try{await multi.stop(id);}catch(e){if(['MULTI_ACTIVE','MULTI_PENDING','MULTI_READING','RCLONE_QUEUE'].includes(e.message))throw new UserMessage('La unidad tiene lecturas o escrituras pendientes. Cierra reproductores y termina o recupera las transferencias.');throw e;}return status();}));
 register('extraRemove',id=>locked(async()=>{extraIdle();await multi.remove(id);return status();}));
 register('extraOpen',async id=>{if(!multi)throw Error('MULTI_CHANNEL');const result=await require('electron').shell.openPath(multi.entryPath(id));if(result)throw Error('No se pudo abrir');return status();});
 register('extraOpenEntry',async(id,p)=>{if(!multi)throw Error('MULTI_CHANNEL');const result=await require('electron').shell.openPath(multi.entryPath(id,p));if(result)throw Error('No se pudo abrir');return status();});
 register('mount',doMount);register('unmount',()=>locked(async()=>{await stopEngine();return status();}));
 function selectedContext(id='primary'){if(id==='primary')return {storage,dav,child,drive:config.drive};const c=multi?.live.get(id),u=multi?.units.find(x=>x.id===id);if(!c||!u)throw new UserMessage('Monta la unidad seleccionada primero.');return {...c,drive:u.drive};}
 function writableContext(id){const c=selectedContext(id);if(!c.storage||!c.child||!c.dav||stopping||c.storage.readOnly||c.storage.importing)throw new UserMessage('Monta la unidad seleccionada en lectura y escritura.');return c;}
 function virtualPath(c,p){return c.drive+':\\'+p.split('/').join('\\');}
 async function explorerMove(c,sources,destination,name){
 const s=c.storage;let moves;try{moves=planMoves(s.tree.nodes,sources,destination,name);}catch{throw new UserMessage('Selecciona archivos o carpetas válidos, sin destinos repetidos ni sobrescrituras.');}
 if(!moves.length)return status();
 const affected=moves.flatMap(m=>[m.from,m.to]);let queued;try{queued=await c.child.queue();}catch{throw new UserMessage('No se pudo comprobar la cola de Windows. Intenta nuevamente.');}
 if([...queued,...s.queue.jobs].some(j=>affected.some(p=>overlap(j.path,p))))throw new UserMessage('Hay archivos pendientes en el origen o destino. Espera a que terminen.');
 if(s.queue.committing)throw new UserMessage('Se está confirmando un índice. Intenta nuevamente.');
 let moved=0;try{
 if(name===undefined&&destination&&moves.length>1&&moves.every(m=>!m.dir)){await c.dav.moveFiles(moves,destination);moved=moves.length;}
 else for(const m of moves){const url=p=>c.dav.url+'/'+p.split('/').map(encodeURIComponent).join('/');const r=await fetch(url(m.from),{method:'MOVE',headers:{Authorization:'Basic '+Buffer.from('monkey:'+c.dav.secret).toString('base64'),Destination:url(m.to),Overwrite:'F'}});await r.text();if(!r.ok)throw Error('MOVE_FAILED');moved++;}
 }catch(e){diagnosticLog?.record(e,{stage:'organizar biblioteca'});throw new UserMessage('Movidos '+moved+' de '+moves.length+'. Revisa las rutas y sincroniza antes de repetir. No se retransmitieron archivos.');}
 return status();
 }
 register('explorerMove',(sources,destination,id='primary',name)=>locked(async()=>explorerMove(writableContext(id),sources,destination,name)));
 register('createFolder',(parent,name,id='primary')=>locked(async()=>{const c=writableContext(id),{valid}=require('../storage/tree.cjs');if(typeof parent!=='string'||parent&&!valid(parent)||!c.storage.tree.get(parent)?.dir||!require('../storage/catalog.cjs').safeName(name)||name==='.'||name==='..')throw Error('Ruta inválida');const target=path.win32.join(virtualPath(c,parent),name);await fs.mkdir(target);return status();}));
 register('removeFolder',(p,id='primary')=>locked(async()=>{const c=writableContext(id),{valid,protectedRoot}=require('../storage/tree.cjs');if(!valid(p)||protectedRoot(p)||!c.storage.tree.get(p)?.dir||c.storage.tree.children(p).length)throw new UserMessage('Solo se pueden eliminar carpetas vacías. Telegram App está protegida.');if(c.storage.queue.jobs.some(j=>j.path.toLowerCase().startsWith(p.toLowerCase()+'/')))throw new UserMessage('La carpeta contiene transferencias pendientes.');const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Cancelar','Eliminar carpeta vacía'],cancelId:0,defaultId:0,message:'¿Eliminar '+c.drive+':\\'+p+'?',detail:'No se eliminarán documentos de Telegram.'});if(answer.response!==1)return status();await fs.rmdir(virtualPath(c,p));return status();}));
 register('openEntry',async p=>{if(!child||typeof p!=='string'||!storage.tree.get(p)||!require('../storage/tree.cjs').valid(p))throw Error('Ruta no disponible');const result=await require('electron').shell.openPath(config.drive+':\\'+p.split('/').join('\\'));if(result)throw Error('No se pudo abrir');return status();});
 register('openDrive',async()=>{if(!child)throw Error('Unidad no montada');const result=await require('electron').shell.openPath(config.drive+':\\');if(result)throw Error('No se pudo abrir');return status();});
 Menu.setApplicationMenu(null);createWindow();const icon=nativeImage.createFromPath(path.join(__dirname,'monkey.png'));tray=new Tray(icon.resize({width:16,height:16}));tray.setToolTip('Monkey Drive');tray.setContextMenu(Menu.buildFromTemplate([{label:'Abrir Monkey Drive',click:()=>win.show()},{label:'Salir',click:()=>void requestExit()}]));tray.on('double-click',()=>win.show());
 if(config.recoveryVersion!==app.getVersion()){config.recoveryVersion=app.getVersion();await save();}app.setLoginItemSettings({openAtLogin:config.startup});await restoreAndMount({restore:()=>login('resume'),interactive:()=>login('qr'),canUseQr:!!appCredentials,autoMount,onStage:setMountState});notify();
 }).catch(()=>{dialog.showErrorBox('Monkey Drive','No se pudo iniciar la aplicación.');app.quit();});
 app.on('before-quit',event=>{if(!quitting&&config&&(autoMounting||child||multi?.mounted||multi?.busy||storage?.queue?.running||storage?.busy||dav?.writing)){event.preventDefault();void requestExit();return;}quitting=true;clearInterval(syncTimer);clearInterval(queueTimer);if(child)child.kill();if(dav)dav.stop();multi?.forceStop();if(client)client.disconnect().catch(()=>{});});
}
