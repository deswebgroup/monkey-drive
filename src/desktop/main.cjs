'use strict';
const {app,BrowserWindow,ipcMain,dialog,Tray,Menu,nativeImage}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises');
const {TelegramClient}=require('telegram'),{StringSession}=require('telegram/sessions');
const QRCode=require('qrcode');
const {authenticate,validateCredentials}=require('../auth/engine.cjs');
const {createVault}=require('../auth/vault.cjs');
const {Catalog}=require('../storage/catalog.cjs');
const {Tree}=require('../storage/tree.cjs');
const {diskSpace}=require('../storage/policy.cjs');
const updater=require('./updater.cjs');
let updateState={state:'idle'},readyUpdate=null,updating=false;
const {Queue}=require('../storage/queue.cjs');
const {DiagnosticLog,codeOf}=require('../storage/diagnostic-log.cjs');let diagnosticLog;
const {TelegramStorage}=require('../storage/telegram.cjs');
const {startDav}=require('../storage/dav.cjs');
const {mount,letter}=require('../mount/windows.cjs');
const {merge}=require('../mount/queue-view.cjs');
const {configured}=require('../auth/app-config.cjs');
const {restoreAndMount,mountOnLogin}=require('./startup.cjs');
let mountState={state:'pendiente',message:''};
function setMountState(state,message=''){mountState={state,message};notify();}
async function autoMount(){return mountOnLogin({connected:!!storage,mounted:!!child,available:!!config.rclone,stopping:stopping||quitting,mount:doMount,onStage:setMountState});}
let rcloneJobs=[],rcloneQueueState='desmontada',queuePolling=false,queueTimer,appCredentials=null;
async function refreshQueue(){if(queuePolling||!child)return;const mounted=child;queuePolling=true;try{const items=await mounted.queue();if(child===mounted){rcloneJobs=items;rcloneQueueState='disponible';}}catch(e){if(child===mounted){if(rcloneQueueState!=='no disponible')diagnosticLog?.record(e,{stage:'Rclone',method:'vfs/queue'});rcloneQueueState='no disponible';}}finally{queuePolling=false;}}
let win,tray,client,storage,dav,child,quitting=false,busy=false,config,root,prompt=null,stopping=false,syncTimer;
const defaults={drive:'T',startup:false,rclone:'',channel:''};
function send(event,data){if(win&&!win.isDestroyed())win.webContents.send(event,data);}
function status(){return {connected:!!storage,mounted:!!child,drive:config.drive,channel:!!config.channel,startup:config.startup,rclone:!!config.rclone,files:storage?.tree.nodes.filter(n=>!n.dir).length||0,bytes:storage?.tree.nodes.filter(n=>!n.dir).reduce((a,n)=>a+n.size,0)||0,metrics:storage?.snapshot()||{},jobs:merge(storage?.queue?.snapshot()||[],rcloneJobs,{nodes:storage?.tree.nodes||[],writes:dav?.writeResults||new Map(),fresh:rcloneQueueState==='disponible'}),rcloneQueueState,pipeline:{receiving:dav?.receiving||0,prepared:dav?.prepared||0,sending:storage?.queue?.uploadStage.active||0,verifying:storage?.queue?.verifyStage.active||0,processing:storage?.queue?.active.size||0,paused:storage?.queue?.paused??true,syncing:storage?.syncState?.state==='sincronizando'},quickLogin:!!appCredentials,history:storage?.queue?.history||[],nodes:storage?.tree.nodes.map(n=>({path:n.path,dir:n.dir,size:n.size||0}))||[],paused:storage?.queue?.paused??true,stopping,mountState,update:updateState,version:app.getVersion()};}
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
 const catalog=await new Catalog(path.join(profile,'catalog.json')).load();storage=new TelegramStorage(client,peer,catalog);storage.diagnostics=diagnosticLog;storage.tree=await new Tree(path.join(profile,'tree.json')).load(catalog.entries);storage.spool=path.join(profile,'pending');storage.queue=await new Queue(storage).load();storage.queue.paused=true;await storage.syncChannel();clearInterval(syncTimer);syncTimer=setInterval(()=>{if(!quitting&&!stopping&&!busy&&!dav?.writing)void storage?.syncChannel().then(()=>notify());},60000);config.channel=channel;await save();return status();
 }catch(e){diagnosticLog?.record(e,{stage:'autenticación'});storage=null;await client.disconnect().catch(()=>{});client=null;throw e;}finally{send('qr','');}
 });}
async function doMount(){return locked(async()=>{if(stopping||!storage||!config.rclone||child)throw Error('Configuración incompleta');setMountState('sincronizando');try{if(!await storage.syncChannel())throw Error('Sincronización requerida');setMountState('montando');dav=await startDav(storage);child=await mount({drive:config.drive,rclone:config.rclone,dav,cache:path.join(root,'cache-alpha17'),diagnostics:diagnosticLog});rcloneJobs=[];rcloneQueueState='consultando';clearInterval(queueTimer);queueTimer=setInterval(()=>{void refreshQueue();if(child&&!stopping&&!quitting&&!busy&&storage?.syncState?.state!=='sincronizando')storage?.queue?.tick();},1000);void refreshQueue();child.once('exit',()=>{clearInterval(queueTimer);rcloneJobs=[];rcloneQueueState='desmontada';child=null;if(dav)dav.server.close();dav=null;setMountState('desmontada');});storage.queue.paused=false;setMountState('montada');return status();}catch(e){diagnosticLog?.record(e,{stage:'montaje'});if(dav)dav.stop();dav=null;const messages={'Sincronización requerida':'No se pudo sincronizar Telegram. Comprueba la conexión y pulsa Montar.','Letra ocupada':'La letra seleccionada está ocupada. Elige otra en Unidad virtual.','Rclone no pudo montar':'Rclone no pudo montar la unidad. Comprueba WinFsp y la letra seleccionada.','Tiempo de montaje agotado':'El montaje tardó demasiado. Revisa WinFsp y vuelve a intentarlo.'};setMountState('error',messages[e.message]||'No se pudo montar la unidad. Revisa la conexión, WinFsp y la letra seleccionada.');throw e;}});}

const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function stopEngine({exit=false}={}){
 if(stopping)return false;await refreshQueue();if(child&&(rcloneQueueState!=='disponible'||rcloneJobs.length)){const confirm=await dialog.showMessageBox(win,{type:'warning',buttons:['Volver','Conservar pendientes y desmontar'],defaultId:0,cancelId:0,message:'Hay archivos pendientes en Rclone o no se pudo consultar la cola.',detail:'Conserva los originales. Las escrituras locales pueden no estar confirmadas en Telegram.'});if(confirm.response!==1)return false;}stopping=true;notify();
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
  if(exit){quitting=true;app.quit();}
  return true;
 }finally{stopping=false;if(!quitting)notify();}
}
async function requestExit(){if(stopping)return;const active=!!(storage?.busy||storage?.downloads||storage?.queue?.running||dav?.writing);if(active){const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Volver','Pausar y salir'],defaultId:0,cancelId:0,message:'Cerrar Monkey Drive',detail:'Se interrumpirán lecturas y cargas activas. Se conservarán los archivos pendientes. Cierra Plex antes de salir.'});if(r.response!==1)return;}try{await stopEngine({exit:true});}catch{dialog.showErrorBox('Monkey Drive','No se pudo detener Rclone. Revisa sus procesos en el Administrador de tareas.');}}

function createWindow(){win=new BrowserWindow({width:1440,height:900,minWidth:650,minHeight:620,backgroundColor:'#5a606b',icon:path.join(__dirname,'monkey.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});win.loadFile(path.join(__dirname,'index.html'));win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());win.on('close',e=>{if(!quitting){e.preventDefault();win.hide();}});}
if(!app.requestSingleInstanceLock()){app.quit();}else{
app.on('second-instance',()=>win?.show());
app.whenReady().then(async()=>{
 if(process.platform!=='win32'){app.quit();return;}
 app.setAppUserModelId('club.monkey.drive');
 if(app.isPackaged){const shell=require('electron').shell;for(const dir of [app.getPath('desktop'),path.join(app.getPath('appData'),'Microsoft','Windows','Start Menu','Programs')]){const shortcut=path.join(dir,'Monkey Drive.lnk');try{await fs.access(shortcut);shell.writeShortcutLink(shortcut,'update',{icon:path.join(process.resourcesPath,'vendor','monkey.ico'),iconIndex:0});}catch{}}}
 root=path.join(app.getPath('userData'),'local');diagnosticLog=await new DiagnosticLog(path.join(root,'diagnostic-events.json')).load();config={...defaults};try{config={...defaults,...JSON.parse(await fs.readFile(path.join(root,'config.json'),'utf8'))};letter(config.drive);}catch(e){if(e.code!=='ENOENT'){dialog.showErrorBox('Monkey Drive','Configuración inválida. No se inició el motor.');app.quit();return;}}
 config.rclone=path.join(app.isPackaged?process.resourcesPath:app.getAppPath(),'vendor','rclone.exe');try{await fs.access(config.rclone);}catch{config.rclone='';}
 appCredentials=await configured(root).catch(()=>null);register('state',()=>status());register('openTelegramPortal',async()=>{await require('electron').shell.openExternal('https://my.telegram.org/');return true;});register('diagnosticEvents',()=>diagnosticLog.snapshot());register('copyDiagnostics',()=>{const report={version:app.getVersion(),...diagnosticLog.snapshot()};require('electron').clipboard.writeText(JSON.stringify(report,null,2));return {count:report.entries.length};});register('syncChannel',()=>locked(async()=>{if(!storage||dav?.writing)throw Error('Transferencia activa');if(!await storage.syncChannel())throw Error('Sincronización no completada');return status();}));register('exitApp',()=>requestExit());register('resumeQueue',async()=>{if(!storage||!child||stopping)throw Error('Monta la unidad primero');void storage.queue.resume().catch(e=>diagnosticLog?.record(e,{stage:'cola'}));return status();});register('cancelTransfer',async id=>{if(!storage||typeof id!=='string')throw Error('Sin transferencia');await storage.queue.cancel(id);return status();});register('allowTransfer',async id=>{if(!storage||typeof id!=='string'||child)throw Error('Desmonta antes de liberar la ruta');await storage.queue.allow(id);return status();});register('diagnostics',async()=>{const disk=await diskSpace(root);let probe='Sin archivo registrado';const entry=storage?.tree.nodes.find(n=>!n.dir&&n.size>0);if(entry){try{let n=0;for await(const b of storage.read(entry,0,Math.min(4095,entry.size-1)))n+=b.length;probe='Telegram: '+n+' bytes leídos';if(dav){const r=await fetch(dav.url+'/'+entry.path.split('/').map(encodeURIComponent).join('/'),{headers:{Authorization:'Basic '+Buffer.from('monkey:'+dav.secret).toString('base64'),Range:'bytes=0-'+Math.min(4095,entry.size-1)},signal:AbortSignal.timeout(20000)});const bytes=await r.arrayBuffer();probe+=' · WebDAV '+r.status+' / '+bytes.byteLength+' bytes';}}catch(e){probe='Prueba de lectura fallida: '+(storage.lastError||e.name);}}return {free:disk.free,total:disk.total,connected:!!storage,mounted:!!child,version:app.getVersion(),pending:storage?.queue?.jobs.length||0,probe,lastError:storage?.lastError||''};});register('updates',async()=>{if(updating)throw Error('Actualización en curso');updating=true;readyUpdate=null;updateState={state:'checking'};notify();try{const release=await updater.check(app.getVersion());if(!release){updateState={state:'current'};return status();}updateState={state:'downloading',version:release.version,percent:0};const file=await updater.download(release,path.join(root,'updates'),(bytes,total)=>{updateState.percent=Math.floor(bytes*100/total);});readyUpdate={...release,file};updateState={state:'ready',version:release.version,percent:100};return status();}catch(e){diagnosticLog?.record(e,{stage:'actualización'});updateState={state:'error',message:e.message==='Repositorio privado o no disponible'?e.message:'No se pudo descargar o verificar la actualización'};return status();}finally{updating=false;notify();}});
 register('installUpdate',()=>locked(async()=>{if(!readyUpdate||updating)throw new UserMessage('Primero descarga y verifica la actualización.');if(child||storage?.busy||storage?.downloads||storage?.queue?.running||dav?.writing||stopping)throw new UserMessage('Cierra Plex, desmonta la unidad y espera que se detengan las cargas activas.');try{await storage?.queue?.assertPreserved();}catch{throw new UserMessage('No se pudo comprobar la conservación de los pendientes. Conserva los originales y revisa Diagnóstico antes de instalar.');}const selected=readyUpdate;const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancelar','Abrir instalador'],defaultId:0,cancelId:0,message:'Instalar Monkey Drive '+selected.version,detail:'El instalador no tiene firma digital. Confirma que proviene de nuestro repositorio. Se cerrará Monkey Drive. Los pendientes guardados se conservarán para recuperarlos después de actualizar.'});if(answer.response!==1)return status();if(await updater.hashFile(selected.file)!==selected.sha)throw new UserMessage('El instalador no supera la verificación de integridad. Descárgalo nuevamente.');const result=await require('electron').shell.openPath(selected.file);if(result)throw new UserMessage('Windows no pudo abrir el instalador. Revisa los permisos o descarga desde Releases.');app.quit();return status();}));register('login',(mode,input)=>{if(!['qr','phone','resume'].includes(mode))throw Error('Modo inválido');return login(mode,input).then(async()=>{await autoMount();return status();});});
 register('answer',v=>{if(typeof v!=='string'||v.length>256||!prompt)throw Error('Respuesta inválida');prompt.resolve(v);});
 register('settings',async v=>locked(async()=>{if(child)throw Error('Desmonta primero');config.drive=letter(v.drive);config.startup=v.startup===true;app.setLoginItemSettings({openAtLogin:config.startup});await save();return status();}));

 register('mount',doMount);register('unmount',()=>locked(async()=>{await stopEngine();return status();}));
 register('createFolder',async(parent,name)=>{if(!child||stopping||typeof parent!=='string'||!storage.tree.get(parent)?.dir||!require('../storage/tree.cjs').valid(parent)||!require('../storage/catalog.cjs').safeName(name)||name==='.'||name==='..')throw Error('Ruta inválida');const target=path.win32.join(config.drive+':\\',parent.split('/').join('\\'),name);await fs.mkdir(target);return status();});
 register('openEntry',async p=>{if(!child||typeof p!=='string'||!storage.tree.get(p)||!require('../storage/tree.cjs').valid(p))throw Error('Ruta no disponible');const result=await require('electron').shell.openPath(config.drive+':\\'+p.split('/').join('\\'));if(result)throw Error('No se pudo abrir');return status();});
 register('openDrive',async()=>{if(!child)throw Error('Unidad no montada');const result=await require('electron').shell.openPath(config.drive+':\\');if(result)throw Error('No se pudo abrir');return status();});
 Menu.setApplicationMenu(null);createWindow();const icon=nativeImage.createFromPath(path.join(__dirname,'monkey.png'));tray=new Tray(icon.resize({width:16,height:16}));tray.setToolTip('Monkey Drive');tray.setContextMenu(Menu.buildFromTemplate([{label:'Abrir Monkey Drive',click:()=>win.show()},{label:'Salir',click:()=>void requestExit()}]));tray.on('double-click',()=>win.show());
 if(config.recoveryVersion!==app.getVersion()){config.recoveryVersion=app.getVersion();await save();}app.setLoginItemSettings({openAtLogin:config.startup});await restoreAndMount({restore:()=>login('resume'),interactive:()=>login('qr'),canUseQr:!!appCredentials,autoMount,onStage:setMountState});notify();
 }).catch(()=>{dialog.showErrorBox('Monkey Drive','No se pudo iniciar la aplicación.');app.quit();});
 app.on('before-quit',event=>{if(!quitting&&config&&(child||storage?.queue?.running||storage?.busy||dav?.writing)){event.preventDefault();void requestExit();return;}quitting=true;clearInterval(syncTimer);clearInterval(queueTimer);if(child)child.kill();if(dav)dav.stop();if(client)client.disconnect().catch(()=>{});});
}
