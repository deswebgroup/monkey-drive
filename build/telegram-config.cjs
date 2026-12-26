'use strict';
const fs=require('node:fs'),path=require('node:path');
const {validateCredentials}=require('../src/auth/engine.cjs');
const target=path.join(__dirname,'../src/auth/telegram-app.local.json');
const id=process.env.TELEGRAM_API_ID,hash=process.env.TELEGRAM_API_HASH;
if(id||hash){const c=validateCredentials(id,hash);fs.writeFileSync(target,JSON.stringify([c.apiId,c.apiHash]),{mode:0o600});}
else if(fs.existsSync(target)){validateCredentials(...JSON.parse(fs.readFileSync(target,'utf8')));}
else{console.log('Telegram: compilación sin credenciales preconfiguradas; se habilita entrada manual.');}
