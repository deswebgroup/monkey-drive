package club.monkey.drive.mobile;

import android.content.Context;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.os.StatFs;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.LruCache;
import org.drinkless.tdlib.Client;
import org.drinkless.tdlib.TdApi;
import org.json.JSONObject;
import java.util.*;
import java.util.concurrent.*;
import java.io.*;

final class TelegramEngine {
 record Unit(long id,String title,LibraryIndex library){}
 record Channel(long id,String title){}
 record SavedUnit(long id,String title,String status){}
 static final String AUTHORITY="club.monkey.drive.mobile.documents";
 private static TelegramEngine instance;
 static synchronized TelegramEngine get(Context c){if(instance==null)instance=new TelegramEngine(c.getApplicationContext());return instance;}
 private final Context context;private final Vault vault;
 private volatile Client client;
 private volatile TdApi.AuthorizationState auth;
 private volatile String error="";
 private volatile JSONObject credentials;
 private volatile long waitUntil=0;
 private final Map<Long,Unit> units=new ConcurrentHashMap<>();
 private final LruCache<Long,Bitmap> avatars=new LruCache<>(32);
 Bitmap avatar(long id){synchronized(sessionLock){return ready()&&linked.containsKey(id)?avatars.get(id):null;}}
 private final Object rangeLock=new Object(),sessionLock=new Object(),syncLock=new Object();
 private final ExecutorService restoration=Executors.newSingleThreadExecutor();
 private final Map<Long,LinkedUnits.Link> linked=new LinkedHashMap<>();
 private final Map<Long,String> linkStatus=new HashMap<>();
 private long account=0,generation=0;
 private volatile boolean restoring=false;
 boolean restoring(){return restoring;}
 boolean accountReady(){synchronized(sessionLock){return ready()&&account>0;}}
 List<SavedUnit> savedUnits(){synchronized(sessionLock){if(!ready()||account<=0)return List.of();List<SavedUnit> out=new ArrayList<>();for(LinkedUnits.Link l:linked.values())out.add(new SavedUnit(l.id(),l.title(),linkStatus.getOrDefault(l.id(),"Pendiente")));out.sort(Comparator.comparing(SavedUnit::title));return out;}}
 private void restoreLinked(long token){
  try{
   TdApi.User me=(TdApi.User)call(new TdApi.GetMe(),30);
   Map<Long,LinkedUnits.Link> saved=LinkedUnits.decode(vault.read(LinkedUnits.slot(me.id)));
   synchronized(sessionLock){if(!ready()||generation!=token)return;account=me.id;linked.clear();linked.putAll(saved);for(long id:saved.keySet())linkStatus.put(id,"Pendiente de sincronizar");}
   changed();
   for(LinkedUnits.Link l:saved.values()){
    synchronized(sessionLock){if(!ready()||generation!=token)return;}
    try{sync(new Channel(l.id(),l.title()));}catch(Exception e){/* saved link remains, manual retry available */}
   }
  }catch(Exception e){synchronized(sessionLock){if(generation==token)error="No se pudo recuperar la lista de unidades. Comprueba la conexión y vuelve a abrir la aplicación.";}}
  finally{synchronized(sessionLock){if(generation==token)restoring=false;}changed();}
 }
 void retryRestore(){synchronized(sessionLock){if(!ready()||restoring||account>0)return;restoring=true;long token=generation;restoration.execute(()->restoreLinked(token));}changed();}
 void unlink(long id)throws Exception{synchronized(syncLock){synchronized(sessionLock){if(!ready()||account<=0)throw new IOException("Cuenta no disponible");Map<Long,LinkedUnits.Link> next=new LinkedHashMap<>(linked);next.remove(id);vault.write(LinkedUnits.slot(account),LinkedUnits.encode(next.values()));linked.clear();linked.putAll(next);units.remove(id);avatars.remove(id);linkStatus.remove(id);}}changed();}

 private TelegramEngine(Context c){context=c;vault=new Vault(c);}
 volatile Runnable listener=()->{};
 private void changed(){listener.run();context.getContentResolver().notifyChange(DocumentsContract.buildRootsUri(AUTHORITY),null);}
 String state(){TdApi.AuthorizationState a=auth;if(a instanceof TdApi.AuthorizationStateReady)return "ready";if(a instanceof TdApi.AuthorizationStateWaitPhoneNumber)return "phone";if(a instanceof TdApi.AuthorizationStateWaitCode)return "code";if(a instanceof TdApi.AuthorizationStateWaitPassword)return "password";if(a instanceof TdApi.AuthorizationStateClosed)return "closed";return client==null?"setup":"waiting";}
 String error(){return error;}
 boolean ready(){return "ready".equals(state());}
 List<Unit> units(){if(!ready())return List.of();ArrayList<Unit> out=new ArrayList<>(units.values());out.sort(Comparator.comparing(Unit::title));return out;}
 Unit unit(long id){return ready()?units.get(id):null;}
 synchronized void restore()throws Exception{if(client!=null)return;JSONObject saved=vault.load();if(saved!=null)start(saved);}
 synchronized void configure(int id,String hash)throws Exception{if(client!=null)throw new IOException("Ya existe una sesión");start(vault.create(id,hash));}
 private void start(JSONObject data)throws Exception{credentials=data;Client.execute(new TdApi.SetLogVerbosityLevel(0));client=Client.create(this::update,e->{error="Error de sesión TDLib";changed();},e->{error="Error de conexión TDLib";changed();});}
 private void update(TdApi.Object o){
  if(!(o instanceof TdApi.UpdateAuthorizationState))return;
  boolean wasReady=ready();auth=((TdApi.UpdateAuthorizationState)o).authorizationState;error="";
  synchronized(sessionLock){if(!ready()){if(wasReady||account>0||restoring)generation++;account=0;restoring=false;linked.clear();linkStatus.clear();units.clear();avatars.evictAll();}else if(!wasReady){long token=++generation;restoring=true;restoration.execute(()->restoreLinked(token));}}
  if(auth instanceof TdApi.AuthorizationStateWaitTdlibParameters){
   try{
    TdApi.SetTdlibParameters p=new TdApi.SetTdlibParameters();File db=new File(context.getNoBackupFilesDir(),"telegram");File cache=new File(context.getNoBackupFilesDir(),"telegram-files");if(!db.mkdirs()&&!db.isDirectory()||!cache.mkdirs()&&!cache.isDirectory())throw new IOException("Directorio inaccesible");
    p.databaseDirectory=db.getAbsolutePath();p.filesDirectory=cache.getAbsolutePath();p.databaseEncryptionKey=Base64.decode(credentials.getString("db"),Base64.NO_WRAP);p.useFileDatabase=true;p.useChatInfoDatabase=true;p.useMessageDatabase=true;p.useSecretChats=false;p.apiId=credentials.getInt("id");p.apiHash=credentials.getString("hash");p.systemLanguageCode="es";p.deviceModel="Monkey Drive Android";p.systemVersion=android.os.Build.VERSION.RELEASE;p.applicationVersion=BuildConfig.VERSION_NAME;
    Client c=client;if(c==null){new Thread(()->{for(int i=0;i<100&&client==null;i++)try{Thread.sleep(20);}catch(InterruptedException ignored){}if(client!=null)client.send(p,this::authResult);}).start();}else c.send(p,this::authResult);
   }catch(Exception e){error="No se pudo inicializar la sesión protegida";}
  }else if(auth instanceof TdApi.AuthorizationStateClosed){units.clear();client=null;}
  else if(!ready())units.clear();
  changed();
 }
 private void authResult(TdApi.Object o){if(o instanceof TdApi.Error e){error="Telegram rechazó la operación ("+e.code+"). "+(e.code==429?"Respeta la pausa solicitada.":"Comprueba los datos y el estado de sesión.");changed();}}
 void submit(String value){if(client==null)return;error="";switch(state()){case "phone":client.send(new TdApi.SetAuthenticationPhoneNumber(value,null),this::authResult);break;case "code":client.send(new TdApi.CheckAuthenticationCode(value),this::authResult);break;case "password":client.send(new TdApi.CheckAuthenticationPassword(value),this::authResult);break;default:error="Este paso de autorización no está disponible.";changed();}}
 void logout(){if(client!=null)client.send(new TdApi.LogOut(),this::authResult);}
 private TdApi.Object call(TdApi.Function<?> function,long timeout)throws Exception{
  Client c=client;if(c==null||!ready())throw new IOException("Conecta Telegram primero");
  if(System.currentTimeMillis()<waitUntil)throw new IOException("Telegram solicita esperar antes de reintentar");
  CompletableFuture<TdApi.Object> future=new CompletableFuture<>();c.send(function,future::complete);TdApi.Object r;
  try{r=future.get(timeout,TimeUnit.SECONDS);}catch(TimeoutException e){throw new IOException("Tiempo de espera de Telegram agotado");}
  if(r instanceof TdApi.Error e){if(e.code==429||e.code==420){java.util.regex.Matcher m=java.util.regex.Pattern.compile("(?:FLOOD_(?:PREMIUM_)?WAIT_|retry after |wait of )(\\d+)",java.util.regex.Pattern.CASE_INSENSITIVE).matcher(e.message==null?"":e.message);long s=m.find()?Long.parseLong(m.group(1)):30;synchronized(sessionLock){long now=System.currentTimeMillis();long ms=s>Long.MAX_VALUE/1000?Long.MAX_VALUE:Math.max(1,s)*1000;long until=ms>Long.MAX_VALUE-now?Long.MAX_VALUE:now+ms;waitUntil=Math.max(waitUntil,until);}throw new IOException("Telegram solicita esperar "+s+" s");}throw new IOException("Telegram RPC "+e.code);}
  return r;
 }
 List<Channel> channels()throws Exception{
  // Load main list, then show private broadcast channels only. User explicitly chooses.
  for(int i=0;i<30;i++){try{call(new TdApi.LoadChats(new TdApi.ChatListMain(),100),30);}catch(IOException e){if("Telegram RPC 404".equals(e.getMessage()))break;throw e;}}
  TdApi.Chats chats=(TdApi.Chats)call(new TdApi.GetChats(new TdApi.ChatListMain(),3000),30);
  List<Channel> out=new ArrayList<>();for(long id:chats.chatIds){TdApi.Chat chat=(TdApi.Chat)call(new TdApi.GetChat(id),20);if(!(chat.type instanceof TdApi.ChatTypeSupergroup sg)||!sg.isChannel)continue;
   TdApi.Supergroup group=(TdApi.Supergroup)call(new TdApi.GetSupergroup(sg.supergroupId),20);
   if(group.usernames!=null&&group.usernames.activeUsernames.length>0)continue;
   synchronized(sessionLock){if(linked.containsKey(chat.id))continue;}
   out.add(new Channel(chat.id,chat.title));
  }out.sort(Comparator.comparing(Channel::title));return out;
 }
 private static LibraryIndex.Message message(TdApi.Message m){
  // TDLib server message IDs carry 20 low bits. Do not treat local IDs as server references.
  if(m.id<=0||(m.id&((1L<<20)-1))!=0)return null;
  long id=m.id>>>20;String text="",name=null,mime=null;TdApi.File file=null;
  if(m.content instanceof TdApi.MessageText t)text=t.text.text;
  else if(m.content instanceof TdApi.MessageDocument d){text=d.caption.text;name=d.document.fileName;mime=d.document.mimeType;file=d.document.document;}
  else if(m.content instanceof TdApi.MessageVideo v){text=v.caption.text;name=v.video.fileName;mime=v.video.mimeType;file=v.video.video;}
  return new LibraryIndex.Message(id,text,name,mime,file==null?0:file.size,file==null?0:file.id);
 }
 void syncLinked()throws Exception{List<SavedUnit> list=savedUnits();int failures=0;for(SavedUnit u:list){if(!ready())throw new IOException("Sesión cerrada");if(System.currentTimeMillis()<waitUntil)throw new IOException("Telegram solicita esperar antes de continuar. Los índices anteriores se conservan.");try{sync(new Channel(u.id(),u.title()));}catch(Exception ex){failures++;}}if(failures>0)throw new IOException(failures+" unidades no pudieron sincronizarse. Sus índices anteriores se conservaron.");}
 void sync(Channel channel)throws Exception{
  synchronized(syncLock){
   long token,owner;synchronized(sessionLock){if(!ready()||account<=0)throw new IOException("La sesión aún se está recuperando");token=generation;owner=account;if(linked.containsKey(channel.id()))linkStatus.put(channel.id(),"Sincronizando…");}
   changed();
   try{syncChannel(channel,token,owner);}catch(Exception e){synchronized(sessionLock){if(generation==token&&linked.containsKey(channel.id()))linkStatus.put(channel.id(),units.containsKey(channel.id())?"Índice anterior · reintentar":"Pendiente · reintentar");}changed();throw e;}
  }
 }
 private void syncChannel(Channel channel,long token,long owner)throws Exception{
  TdApi.Chat chat=(TdApi.Chat)call(new TdApi.GetChat(channel.id()),20);if(!(chat.type instanceof TdApi.ChatTypeSupergroup sg)||!sg.isChannel)throw new IOException("Canal inválido");
  TdApi.Supergroup group=(TdApi.Supergroup)call(new TdApi.GetSupergroup(sg.supergroupId),20);if(group.usernames!=null&&group.usernames.activeUsernames.length>0)throw new IOException("Selecciona un canal privado");
  Map<Long,LibraryIndex.Message> messages=new HashMap<>();long from=0;
  for(int page=0;page<10000;page++){
   synchronized(sessionLock){if(!ready()||generation!=token||account!=owner)throw new IOException("Sesión cerrada");}
   TdApi.Messages result=(TdApi.Messages)call(new TdApi.GetChatHistory(channel.id(),from,0,100,false),40);
   if(result.messages.length==0){LibraryIndex library=LibraryIndex.build(messages.values());synchronized(sessionLock){if(!ready()||generation!=token||account!=owner)throw new IOException("Sesión cerrada");
    Map<Long,LinkedUnits.Link> next=new LinkedHashMap<>(linked);next.put(channel.id(),new LinkedUnits.Link(channel.id(),chat.title));
    vault.write(LinkedUnits.slot(owner),LinkedUnits.encode(next.values()));linked.clear();linked.putAll(next);units.put(channel.id(),new Unit(channel.id(),chat.title,library));linkStatus.put(channel.id(),"Sincronizada");}changed();refreshAvatar(chat,token,owner);return;}
   long oldest=Long.MAX_VALUE;for(TdApi.Message m:result.messages){if(m.chatId!=channel.id())throw new IOException("Canal inconsistente");oldest=Math.min(oldest,m.id);LibraryIndex.Message record=message(m);if(record!=null)messages.put(record.id(),record);}
   if(from!=0&&oldest>=from)throw new IOException("Historial no avanzó; índice anterior conservado");from=oldest;
  }throw new IOException("Historial demasiado grande; índice anterior conservado");
 }
 private void refreshAvatar(TdApi.Chat chat,long token,long owner){
  // Miniature is supplied by TDLib; download only the small photo if needed, never a video or full image.
  Bitmap image=null;try{if(chat.photo!=null){if(chat.photo.minithumbnail!=null&&chat.photo.minithumbnail.data!=null){byte[] bytes=chat.photo.minithumbnail.data;if(bytes.length<=65536)image=decodeAvatar(bytes,null);}if(image==null&&chat.photo.small!=null){TdApi.File file=chat.photo.small;if(file.size<=1024*1024L&&file.expectedSize<=1024*1024L){if(file.local==null||!file.local.isDownloadingCompleted)file=(TdApi.File)call(new TdApi.DownloadFile(file.id,1,0,0,true),10);if(file.local!=null&&file.local.isDownloadingCompleted){File local=new File(file.local.path).getCanonicalFile(),root=context.getNoBackupFilesDir().getCanonicalFile();if(local.getPath().startsWith(root.getPath()+File.separator)&&local.isFile()&&local.length()<=1024*1024L)image=decodeAvatar(null,local.getPath());}}}}}catch(Exception ignored){/* cosmetic only; index stays committed */}
  synchronized(sessionLock){if(!ready()||generation!=token||account!=owner||!linked.containsKey(chat.id))return;if(image!=null)avatars.put(chat.id,image);else if(chat.photo==null)avatars.remove(chat.id);}changed();
 }
 private Bitmap decodeAvatar(byte[] bytes,String path){BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;if(bytes!=null)BitmapFactory.decodeByteArray(bytes,0,bytes.length,o);else BitmapFactory.decodeFile(path,o);if(o.outWidth<=0||o.outHeight<=0||o.outWidth>2048||o.outHeight>2048)return null;o.inSampleSize=1;while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>192)o.inSampleSize*=2;o.inJustDecodeBounds=false;return bytes!=null?BitmapFactory.decodeByteArray(bytes,0,bytes.length,o):BitmapFactory.decodeFile(path,o);}
 int read(long unitId,LibraryIndex.Node node,long offset,int size,byte[] bytes)throws Exception{
  if(offset<0||size<0||size>bytes.length)throw new IOException("Rango inválido");if(offset>=node.size())return 0;int wanted=(int)Math.min(size,node.size()-offset),done=0;long base=0;
  synchronized(rangeLock){if(unit(unitId)==null)throw new IOException("Unidad no disponible");for(LibraryIndex.Part part:node.parts()){long end=Math.addExact(base,part.size());if(offset+done>=end){base=end;continue;}while(done<wanted&&offset+done<end){long pos=offset+done-base;int n=(int)Math.min(Math.min(wanted-done,end-(offset+done)),256*1024);
    TdApi.File current=(TdApi.File)call(new TdApi.GetFile(part.fileId()),15);
    if(current.size!=part.size())throw new IOException("Documento remoto cambió");
    TdApi.FileDownloadedPrefixSize prefix=(TdApi.FileDownloadedPrefixSize)call(new TdApi.GetFileDownloadedPrefixSize(part.fileId(),pos),15);
    if(prefix.size<n){if(new StatFs(context.getNoBackupFilesDir().getAbsolutePath()).getAvailableBytes()<512L*1024*1024+n)throw new IOException("Espacio local insuficiente");
     current=(TdApi.File)call(new TdApi.DownloadFile(part.fileId(),16,pos,n,true),60);
     prefix=(TdApi.FileDownloadedPrefixSize)call(new TdApi.GetFileDownloadedPrefixSize(part.fileId(),pos),15);
     if(prefix.size<n)throw new IOException("Rango remoto incompleto");
    }
    if(current.local.path==null||current.local.path.isEmpty())current=(TdApi.File)call(new TdApi.GetFile(part.fileId()),15);
    File file=new File(current.local.path).getCanonicalFile();File root=context.getNoBackupFilesDir().getCanonicalFile();if(!file.getPath().startsWith(root.getPath()+File.separator))throw new IOException("Ruta local inesperada");
    try(RandomAccessFile in=new RandomAccessFile(file,"r")){in.seek(pos);in.readFully(bytes,done,n);}done+=n;
   }base=end;if(done==wanted)break;}}
  if(done!=wanted)throw new IOException("Rango segmentado incompleto");return done;
 }
}
