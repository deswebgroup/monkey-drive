'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {authenticate,validateCredentials,qrLink}=require('../src/auth/engine.cjs');
const credentials=validateCredentials('123','a'.repeat(32));
function fixture(authorized=false){
  let saved='',called=0,qr='';
  const client={connect:async()=>{},checkAuthorization:async()=>authorized,getMe:async()=>authorized?{id:1}:null,session:{save:()=> 'test-session'},signInUserWithQrCode:async(c,p)=>{called++;await p.qrCode({token:Buffer.from([255,0]),expires:1});authorized=true;},signInUser:async(c,p)=>{called++;await p.phoneCode();authorized=true;}};
  return {client,credentials,store:{save:async s=>{saved=s;}},showQR:async v=>{qr=v;},password:async()=>'',phoneNumber:async()=>'',phoneCode:async()=> '123',state:()=>({saved,called,qr})};
}
test('valida credenciales y QR',()=>{assert.throws(()=>validateCredentials(0,'x'));assert.equal(qrLink(Buffer.from([255,0])),'tg://login?token=_wA');});
test('QR guarda solo tras validar usuario',async()=>{const f=fixture();await authenticate({...f,mode:'qr'});assert.equal(f.state().saved,'test-session');assert.equal(f.state().called,1);});
test('sesión previa evita login',async()=>{const f=fixture(true);await authenticate({...f,mode:'resume'});assert.equal(f.state().called,0);});
test('resume sin autorización no inicia login',async()=>{const f=fixture();await assert.rejects(authenticate({...f,mode:'resume'}));assert.equal(f.state().saved,'');});
test('teléfono autorizado',async()=>{const f=fixture();await authenticate({...f,mode:'phone'});assert.equal(f.state().saved,'test-session');});
test('error de autenticación no guarda',async()=>{const f=fixture();f.client.signInUserWithQrCode=async(c,p)=>p.onError(new Error('invalid'));await assert.rejects(authenticate({...f,mode:'qr'}));assert.equal(f.state().saved,'');});
test('cuenta bot rechazada',async()=>{const f=fixture(true);f.client.getMe=async()=>({id:1,bot:true});await assert.rejects(authenticate({...f,mode:'resume'}));assert.equal(f.state().saved,'');});
