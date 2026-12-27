'use strict';
const {setTimeout:wait}=require('node:timers/promises');
const states=new WeakMap();
function publishOrdered(client,messages,send,{gap=250,sleep=wait}={}){
 let state=states.get(client);if(!state){state={tail:Promise.resolve(),last:0};states.set(client,state);}
 const task=state.tail.then(async()=>{const ids=[];for(const message of messages){const delay=state.last+gap-Date.now();if(delay>0)await sleep(delay);try{const sent=await send(message);if(!sent?.id)throw Error('Índice remoto no confirmado');ids.push(sent.id);}finally{state.last=Date.now();}}return ids;});
 state.tail=task.catch(()=>{});return task;
}
module.exports={publishOrdered};
