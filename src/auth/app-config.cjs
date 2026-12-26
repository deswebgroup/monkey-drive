'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {validateCredentials}=require('./engine.cjs');
async function configured(root){
 for(const filename of [path.join(root,'telegram-app.json'),path.join(__dirname,'telegram-app.local.json')]){
  try{return validateCredentials(...JSON.parse(await fs.readFile(filename,'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 if(process.env.TELEGRAM_API_ID||process.env.TELEGRAM_API_HASH)return validateCredentials(process.env.TELEGRAM_API_ID,process.env.TELEGRAM_API_HASH);
 return null;
}
module.exports={configured};
