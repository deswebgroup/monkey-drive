'use strict';
const path=require('node:path');
const readline=require('node:readline/promises');
const {Writable}=require('node:stream');
const {TelegramClient}=require('telegram');
const {StringSession}=require('telegram/sessions');
const QRCode=require('qrcode');
const {authenticate,validateCredentials}=require('./engine.cjs');
const {createVault}=require('./vault.cjs');
async function main(){
  if(process.platform!=='win32'||!process.env.LOCALAPPDATA)throw new Error('Ejecutar en Windows con perfil local');
  const mode=process.argv[2]||'qr';
  if(!['qr','phone','resume'].includes(mode))throw new Error('Modo inválido');
  if(!process.stdin.isTTY||!process.stdout.isTTY)throw new Error('Usar terminal local interactiva');
  const root=path.join(process.env.LOCALAPPDATA,'MonkeyDrive');
  const credentialsVault=createVault(path.join(root,'api.dpapi'));
  const store=createVault(path.join(root,'session.dpapi'));
  let hidden=false;
  const output=new Writable({write(chunk,encoding,callback){if(!hidden)process.stdout.write(chunk,encoding);callback();}});
  const rl=readline.createInterface({input:process.stdin,output,terminal:true});
  async function ask(label,secret=false){
    if(!secret)return (await rl.question(label)).trim();
    process.stdout.write(label);hidden=true;
    try{return await rl.question('');}finally{hidden=false;process.stdout.write('\n');}
  }
  let client;
  try{
    let saved=await credentialsVault.load();
    if(!saved && mode==='resume')throw new Error('Configuración pendiente');
    const credentials=saved?validateCredentials(...JSON.parse(saved)):validateCredentials(await ask('API ID: '),await ask('API hash: ',true));
    const session=await store.load();
    client=new TelegramClient(new StringSession(session),credentials.apiId,credentials.apiHash,{connectionRetries:3,floodSleepThreshold:0});
    client.setLogLevel('none');
    await authenticate({client,credentials,store,mode,
      showQR:async (link)=>{process.stdout.write('\x1b[2J\x1b[H');process.stdout.write('Telegram > Ajustes > Dispositivos > Vincular dispositivo\n');process.stdout.write(await QRCode.toString(link,{type:'terminal',small:true}));},
      password:()=>ask('Contraseña 2FA: ',true),
      phoneNumber:()=>ask('Teléfono internacional: ',true),
      phoneCode:()=>ask('Código de Telegram: ',true)});
    await credentialsVault.save(JSON.stringify([credentials.apiId,credentials.apiHash]));
    process.stdout.write('\x1b[2J\x1b[H]'.replace('H]','H')+'Sesión autorizada y protegida localmente.\n');
  }finally{rl.close();if(client)await client.disconnect();}
}
main().catch(()=>{process.stderr.write('No se completó la autenticación. Comprueba conexión, credenciales y límites de Telegram. No se muestran secretos.\n');process.exitCode=1;});
