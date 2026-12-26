'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const allowed=['state','libraryStats','exportIndex','organizeDirect','importMedia','openTelegramPortal','login','answer','settings','mount','unmount','openDrive','openEntry','createFolder','diagnostics','diagnosticEvents','copyDiagnostics','updates','installUpdate','cancelTransfer','allowTransfer','exitApp','resumeQueue','syncChannel'];
contextBridge.exposeInMainWorld('monkey',{call:(name,...args)=>{if(!allowed.includes(name))throw Error('Operación inválida');return ipcRenderer.invoke(name,...args);},on:(name,callback)=>{if(!['state','qr','prompt'].includes(name))throw Error('Evento inválido');ipcRenderer.on(name,(_,value)=>callback(value));}});
