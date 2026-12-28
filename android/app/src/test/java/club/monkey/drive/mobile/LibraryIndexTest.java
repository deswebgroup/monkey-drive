package club.monkey.drive.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.GZIPOutputStream;
import java.io.ByteArrayOutputStream;

public class LibraryIndexTest {
 static LibraryIndex.Message doc(long id,String caption,String name,String mime,long size){return new LibraryIndex.Message(id,caption,name,mime,size,(int)id+100);}
 static List<LibraryIndex.Message> record(String prefix,long first,JSONObject json,boolean gzip)throws Exception{
  byte[] data=json.toString().getBytes(StandardCharsets.UTF_8);if(gzip){ByteArrayOutputStream b=new ByteArrayOutputStream();try(GZIPOutputStream z=new GZIPOutputStream(b)){z.write(data);}data=b.toByteArray();}
  String payload=Base64.getEncoder().encodeToString(data),id="12345678-1234-1234-1234-123456789012";return List.of(new LibraryIndex.Message(first,prefix+new JSONObject().put("id",id).put("i",0).put("data",payload),null,null,0,0),new LibraryIndex.Message(first+1,prefix+new JSONObject().put("id",id).put("n",1).put("hash",LibraryIndex.sha(payload)),null,null,0,0));
 }
 @Test public void directAndCaption()throws Exception{
  LibraryIndex n=LibraryIndex.build(List.of(doc(1,"Monkey Drive / Series / E01.mkv / 0","E01.mkv","application/octet-stream",5),doc(2,"","poster.webp","image/webp",6),doc(3,"","song.mp3","audio/mpeg",8),doc(4,"Monkey Drive / Series / E02.mkv / 0","segment-0.bin","application/octet-stream",10)));
  assertEquals(3,n.count);assertEquals(19,n.bytes);assertTrue(n.nodes.containsKey("series/e01.mkv"));assertTrue(n.nodes.containsKey("telegram app/poster.webp"));
 }
 @Test public void checkpointAndMoveSegmented()throws Exception{
  JSONArray parts=new JSONArray().put(new JSONObject().put("id",1).put("size",5)).put(new JSONObject().put("id",2).put("size",3));
  JSONObject node=new JSONObject().put("path","Series/E02.mkv").put("dir",false).put("size",8).put("parts",parts);
  JSONObject cp=new JSONObject().put("cutoff",2).put("nodes",new JSONArray().put(new JSONObject().put("path","Series").put("dir",true)).put(node));
  List<LibraryIndex.Message> all=new ArrayList<>(List.of(doc(1,"Monkey Drive / Series / E02.mkv / 0","segment-0.bin","application/octet-stream",5),doc(2,"Monkey Drive / Series / E02.mkv / 1","segment-1.bin","application/octet-stream",3)));all.addAll(record(LibraryIndex.CHECKPOINT,3,cp,true));
  JSONObject moved=new JSONObject(node.toString()).put("path","Movies/E02.mkv");all.addAll(record(LibraryIndex.JOURNAL,5,new JSONObject().put("op","move").put("from","Series/E02.mkv").put("to","Movies/E02.mkv").put("nodes",new JSONArray().put(moved)),false));
  LibraryIndex result=LibraryIndex.build(all);assertEquals(1,result.count);assertEquals(2,result.nodes.get("movies/e02.mkv").parts().size());assertFalse(result.nodes.containsKey("series/e02.mkv"));
 }
 @Test public void unsafePaths(){assertFalse(LibraryIndex.valid("Series/../x"));assertFalse(LibraryIndex.valid("Series/CON.mp4"));assertTrue(LibraryIndex.valid("Series/Temporada/E01.mkv"));}
 @Test public void arbitraryRootsAndRemovedFolder()throws Exception{
  JSONObject old=new JSONObject().put("path","Telegram Direct/archive.zip").put("dir",false).put("size",5).put("parts",new JSONArray().put(new JSONObject().put("id",1).put("size",5)));
  JSONObject cp=new JSONObject().put("cutoff",1).put("nodes",new JSONArray().put(new JSONObject().put("path","Movies").put("dir",true)).put(new JSONObject().put("path","Telegram Direct").put("dir",true)).put(old));
  List<LibraryIndex.Message> all=new ArrayList<>(List.of(doc(1,"","archive.zip","application/zip",5)));all.addAll(record(LibraryIndex.CHECKPOINT,2,cp,true));all.addAll(record(LibraryIndex.JOURNAL,4,new JSONObject().put("op","rmdir").put("to","Movies").put("nodes",new JSONArray()),false));
  JSONObject moved=new JSONObject(old.toString()).put("path","Documentos personales/archive.zip");all.addAll(record(LibraryIndex.JOURNAL,6,new JSONObject().put("op","move").put("from","Telegram App/archive.zip").put("to","Documentos personales/archive.zip").put("nodes",new JSONArray().put(moved)),false));
  LibraryIndex result=LibraryIndex.build(all);assertFalse(result.nodes.containsKey("movies"));assertTrue(result.nodes.containsKey("telegram app"));assertTrue(result.nodes.containsKey("documentos personales/archive.zip"));assertEquals(1,result.count);
 }
 @Test public void mobileOrderingIconsAndPendingCompatibility()throws Exception{
  Map<String,LibraryIndex.Node> map=new LinkedHashMap<>();for(String path:List.of("Telegram App","series","Álbum","Movies"))LibraryIndex.insert(map,LibraryIndex.folder(path));LibraryIndex.insert(map,new LibraryIndex.Node("z.mkv",false,5,List.of(new LibraryIndex.Part(1,5,101)),"application/octet-stream"));LibraryIndex.insert(map,new LibraryIndex.Node("a.jpg",false,6,List.of(new LibraryIndex.Part(2,6,102)),"application/octet-stream"));LibraryIndex index=new LibraryIndex(map);assertEquals(List.of("Álbum","Movies","series","Telegram App","a.jpg","z.mkv"),index.children("").stream().map(LibraryIndex.Node::path).toList());assertEquals("image",BrowserPresentation.kind(index.nodes.get("a.jpg")));assertEquals("video",BrowserPresentation.kind(index.nodes.get("z.mkv")));assertEquals("folder",BrowserPresentation.kind(index.nodes.get("telegram app")));LibraryIndex pending=LibraryIndex.build(List.of(doc(7,"Monkey Drive pending / Series / New.mkv / 0","New.mkv","video/x-matroska",12)));assertEquals(0,pending.count);
 }
 @Test public void freshChannelOnlyApp()throws Exception{
  LibraryIndex result=LibraryIndex.build(List.of());assertEquals(Set.of("telegram app"),result.nodes.keySet());assertTrue(LibraryIndex.valid("Documentos personales/Contrato.pdf"));assertTrue(LibraryIndex.valid("archivo.zip"));
 }
}
