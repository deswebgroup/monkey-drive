'use strict';
function parseRange(value,size){
 if(!Number.isSafeInteger(size)||size<0)throw Error('Tamaño inválido');
 if(!value)return {start:0,end:size-1,partial:false};
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2])||!size)throw Error('Rango inválido');
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)throw Error('Rango inválido');
 return {start,end,partial:true};
}
module.exports={parseRange};
