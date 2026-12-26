package club.monkey.drive.mobile;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.*;
import android.os.storage.StorageManager;
import android.provider.DocumentsContract;
import android.provider.DocumentsProvider;
import android.system.ErrnoException;
import android.system.OsConstants;
import java.io.FileNotFoundException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

public final class MonkeyProvider extends DocumentsProvider {
 private TelegramEngine engine;private Handler reader;
 private static final String[] ROOT={DocumentsContract.Root.COLUMN_ROOT_ID,DocumentsContract.Root.COLUMN_DOCUMENT_ID,DocumentsContract.Root.COLUMN_TITLE,DocumentsContract.Root.COLUMN_SUMMARY,DocumentsContract.Root.COLUMN_FLAGS,DocumentsContract.Root.COLUMN_ICON};
 private static final String[] DOC={DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE,DocumentsContract.Document.COLUMN_SIZE,DocumentsContract.Document.COLUMN_FLAGS};
 record Ref(long channel,String path){}
 @Override public boolean onCreate(){engine=TelegramEngine.get(getContext());HandlerThread t=new HandlerThread("monkey-range");t.start();reader=new Handler(t.getLooper());return true;}
 static String id(long channel,String path){return channel+":"+Base64.getUrlEncoder().withoutPadding().encodeToString(path.getBytes(StandardCharsets.UTF_8));}
 static Ref ref(String id)throws FileNotFoundException{try{int colon=id.indexOf(':');long channel=Long.parseLong(id.substring(0,colon));String p=new String(Base64.getUrlDecoder().decode(id.substring(colon+1)),StandardCharsets.UTF_8);if(!p.isEmpty()&&!LibraryIndex.valid(p))throw new IllegalArgumentException();return new Ref(channel,p);}catch(Exception e){throw new FileNotFoundException("Documento inválido");}}
 private TelegramEngine.Unit unit(Ref r)throws FileNotFoundException{TelegramEngine.Unit u=engine.unit(r.channel());if(u==null)throw new FileNotFoundException("Abre Monkey Drive y sincroniza el canal");return u;}
 private LibraryIndex.Node node(Ref r)throws FileNotFoundException{TelegramEngine.Unit u=unit(r);if(r.path().isEmpty())return LibraryIndex.folder("");LibraryIndex.Node n=u.library().nodes.get(LibraryIndex.key(r.path()));if(n==null)throw new FileNotFoundException("Documento no registrado");return n;}
 @Override public Cursor queryRoots(String[] projection){MatrixCursor c=new MatrixCursor(projection==null?ROOT:projection);for(TelegramEngine.Unit u:engine.units()){MatrixCursor.RowBuilder row=c.newRow();row.add(DocumentsContract.Root.COLUMN_ROOT_ID,Long.toString(u.id()));row.add(DocumentsContract.Root.COLUMN_DOCUMENT_ID,id(u.id(),""));row.add(DocumentsContract.Root.COLUMN_TITLE,u.title());row.add(DocumentsContract.Root.COLUMN_SUMMARY,"Monkey Drive · solo lectura");row.add(DocumentsContract.Root.COLUMN_FLAGS,0);row.add(DocumentsContract.Root.COLUMN_ICON,R.drawable.monkey_brand);}return c;}
 private void add(MatrixCursor c,Ref r,LibraryIndex.Node n)throws FileNotFoundException{MatrixCursor.RowBuilder row=c.newRow();row.add(DocumentsContract.Document.COLUMN_DOCUMENT_ID,id(r.channel(),n.path()));row.add(DocumentsContract.Document.COLUMN_DISPLAY_NAME,n.path().isEmpty()?unit(r).title():LibraryIndex.name(n.path()));row.add(DocumentsContract.Document.COLUMN_MIME_TYPE,n.mime());row.add(DocumentsContract.Document.COLUMN_SIZE,n.dir()?null:n.size());row.add(DocumentsContract.Document.COLUMN_FLAGS,0);}
 @Override public Cursor queryDocument(String documentId,String[] projection)throws FileNotFoundException{Ref r=ref(documentId);MatrixCursor c=new MatrixCursor(projection==null?DOC:projection);add(c,r,node(r));return c;}
 @Override public Cursor queryChildDocuments(String parentDocumentId,String[] projection,String sortOrder)throws FileNotFoundException{Ref r=ref(parentDocumentId);if(!node(r).dir())throw new FileNotFoundException();MatrixCursor c=new MatrixCursor(projection==null?DOC:projection);for(LibraryIndex.Node n:unit(r).library().children(r.path()))add(c,r,n);return c;}
 @Override public boolean isChildDocument(String parentId,String childId){try{Ref p=ref(parentId),c=ref(childId);return p.channel()==c.channel()&&!p.path().equals(c.path())&&(p.path().isEmpty()||LibraryIndex.inside(c.path(),p.path()))&&node(c)!=null;}catch(Exception e){return false;}}
 @Override public ParcelFileDescriptor openDocument(String documentId,String mode,CancellationSignal cancellation)throws FileNotFoundException{
  if(!"r".equals(mode))throw new FileNotFoundException("Solo lectura");Ref r=ref(documentId);LibraryIndex.Node n=node(r);if(n.dir())throw new FileNotFoundException("Carpeta");
  try{return getContext().getSystemService(StorageManager.class).openProxyFileDescriptor(ParcelFileDescriptor.MODE_READ_ONLY,new ProxyFileDescriptorCallback(){
   @Override public long onGetSize(){return n.size();}
   @Override public int onRead(long offset,int size,byte[] data)throws ErrnoException{try{if(cancellation!=null)cancellation.throwIfCanceled();return engine.read(r.channel(),n,offset,size,data);}catch(Exception e){throw new ErrnoException("Lectura Telegram",OsConstants.EIO);}}
   @Override public void onRelease(){}
  },reader);}catch(Exception e){throw new FileNotFoundException("No se pudo abrir la lectura remota");}
 }
}
