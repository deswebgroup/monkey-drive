'use strict';
// Caller holds the desktop administration lock. Additional pollers use manager.busy.
async function prepareUpdateUnits({manager,assertPrimary,stopPrimary,primaryMounted,assertFinal}){
 if(manager?.busy)throw Error('UPDATE_ACTIVE');if(manager)manager.busy=true;
 try{await assertPrimary();await manager?.assertSafeToStopAll();await assertPrimary();if(primaryMounted()&&!await stopPrimary())throw Error('UPDATE_UNMOUNT');if(primaryMounted())throw Error('UPDATE_UNMOUNT');await manager?.stopAll();if(manager?.mounted||primaryMounted())throw Error('UPDATE_UNMOUNT');await assertFinal();}finally{if(manager)manager.busy=false;}
}
module.exports={prepareUpdateUnits};
