'use strict';
const {valid}=require('../storage/tree.cjs');
function normalize(queue){if(!Array.isArray(queue))throw Error('Cola Rclone inválida');return queue.filter(q=>valid(q.name)&&Number.isSafeInteger(q.size)&&q.size>=0).map(q=>({id:'vfs:'+q.id,path:q.name,size:q.size,state:q.uploading?'enviando a Monkey Drive':'en espera',source:'rclone',cancelable:false,progress:null,confirmed:0}));}
function merge(jobs,waiting){const paths=new Map(waiting.map(j=>[j.path.toLowerCase(),j]));for(const j of jobs)paths.set(j.path.toLowerCase(),j);return [...paths.values()];}
module.exports={normalize,merge};
