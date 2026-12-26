package club.monkey.drive.mobile;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import android.util.Base64;
import org.json.JSONObject;

final class Vault {
 private static final String ALIAS="monkey-mobile-local-v1";
 private final Context context;
 Vault(Context c){context=c.getApplicationContext();}
 private javax.crypto.SecretKey key()throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(ALIAS))return (javax.crypto.SecretKey)ks.getKey(ALIAS,null);
  KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());return g.generateKey();
 }
  synchronized JSONObject load()throws Exception{return read("credentials");}
 synchronized JSONObject read(String slot)throws Exception{
  String v=context.getSharedPreferences("secure",0).getString(slot,null);if(v==null)return null;
  JSONObject j=new JSONObject(v);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(j.getString("iv"),Base64.NO_WRAP)));return new JSONObject(new String(c.doFinal(Base64.decode(j.getString("data"),Base64.NO_WRAP)),java.nio.charset.StandardCharsets.UTF_8));
 }
 synchronized JSONObject create(int id,String hash)throws Exception{
  if(id<=0||!hash.matches("[a-fA-F0-9]{32}"))throw new IllegalArgumentException("API ID o Hash inválido");
  byte[] db=new byte[32];new SecureRandom().nextBytes(db);
  JSONObject data=new JSONObject().put("id",id).put("hash",hash).put("db",Base64.encodeToString(db,Base64.NO_WRAP));
  write("credentials",data);return data;
 }
 synchronized void write(String slot,JSONObject data)throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
  JSONObject envelope=new JSONObject().put("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).put("data",Base64.encodeToString(c.doFinal(data.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8)),Base64.NO_WRAP));
  if(!context.getSharedPreferences("secure",0).edit().putString(slot,envelope.toString()).commit())throw new IllegalStateException("No se pudo guardar la configuración segura");
 }
}
