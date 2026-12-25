'use strict';
function validateCredentials(apiId, apiHash) {
  const id = Number(apiId);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647 || !/^[a-f0-9]{32}$/i.test(apiHash || '')) throw new Error('Credenciales API inválidas');
  return {apiId:id, apiHash};
}
function qrLink(token) {
  if (!Buffer.isBuffer(token) || !token.length) throw new Error('Token QR inválido');
  return 'tg://login?token=' + token.toString('base64url');
}
async function authenticate({client, credentials, store, mode, showQR, password, phoneNumber, phoneCode}) {
  if (!['qr','phone','resume'].includes(mode)) throw new Error('Modo inválido');
  await client.connect();
  if (!(await client.checkAuthorization())) {
    if (mode === 'resume') throw new Error('Se requiere autenticación interactiva');
    let failed = false;
    const onError = async () => { failed = true; return true; };
    if (mode === 'qr') {
      await client.signInUserWithQrCode(credentials,{qrCode: async ({token,expires})=>showQR(qrLink(token),expires), password, onError});
    } else {
      await client.signInUser(credentials,{phoneNumber,phoneCode,password,onError});
    }
    if (failed) throw new Error('Autenticación no completada');
  }
  // Confirmar identidad con una llamada autenticada antes de persistir.
  const me = await client.getMe();
  if (!me || me.bot || !me.id) throw new Error('Cuenta de usuario no autorizada');
  const session = client.session.save();
  if (typeof session !== 'string' || !session) throw new Error('Sesión inválida');
  await store.save(session);
  return {authorized:true};
}
module.exports = {validateCredentials,qrLink,authenticate};
