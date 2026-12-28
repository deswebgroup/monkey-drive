package club.monkey.drive.mobile;

import org.json.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.zip.GZIPInputStream;
import java.util.regex.*;

final class LibraryIndex {
    static final String DIRECT="Telegram App", JOURNAL="Monkey Drive index v1 ", CHECKPOINT="Monkey Drive checkpoint v2 ";
    static final Pattern MEDIA=Pattern.compile("(?i)\\.(mkv|mp4|m4v|mov|avi|webm|mpeg|mpg|ts|m2ts|wmv|flv|3gp|ogv|jpe?g|png|webp)$");
    static final Pattern CAPTION=Pattern.compile("^Monkey Drive / (.*) / ([^/]+) / 0$");
    record Message(long id,String text,String name,String mime,long size,int fileId) { boolean document(){return fileId>0&&size>0;} }
    record Part(long id,long size,int fileId){}
    record Node(String path,boolean dir,long size,List<Part> parts,String mime){}
    record Frame(long id,JSONObject json){}
    final Map<String,Node> nodes;
    final long bytes;
    final int count;
    LibraryIndex(Map<String,Node> input){nodes=Collections.unmodifiableMap(new LinkedHashMap<>(input));long b=0;int c=0;for(Node n:nodes.values())if(!n.dir()){b=Math.addExact(b,n.size());c++;}bytes=b;count=c;}
    static String canonical(String p){return p.replaceFirst("(?i)^Telegram Direct(?=/|$)",DIRECT);}
    static boolean protectedRoot(String p){return DIRECT.equalsIgnoreCase(canonical(p));}
    static String key(String path){return path.toLowerCase(Locale.ROOT);}
    static boolean safeName(String s){return s!=null&&!s.isEmpty()&&s.length()<=180&&!s.matches("(?s).*[<>:\"/\\\\|?*\\x00-\\x1f].*")&&!s.endsWith(".")&&!s.endsWith(" ")&&!s.matches("(?i)^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\\..*)?$");}
    static boolean valid(String p){if(p==null||p.isEmpty()||p.length()>2048)return false;String[] a=p.split("/",-1);for(String s:a)if(!safeName(s))return false;return true;}
    static String parent(String p){int i=p.lastIndexOf('/');return i<0?"":p.substring(0,i);}
    static String name(String p){return p.substring(p.lastIndexOf('/')+1);}
    static boolean inside(String p,String root){return key(p).equals(key(root))||key(p).startsWith(key(root)+"/");}
    static String mime(String p,String fallback){String s=key(p);if(s.endsWith(".mkv"))return "video/x-matroska";if(s.endsWith(".mp4")||s.endsWith(".m4v"))return "video/mp4";if(s.endsWith(".webm"))return "video/webm";if(s.endsWith(".mov"))return "video/quicktime";if(s.endsWith(".jpg")||s.endsWith(".jpeg"))return "image/jpeg";if(s.endsWith(".png"))return "image/png";if(s.endsWith(".webp"))return "image/webp";return fallback!=null&&!fallback.equals("application/octet-stream")?fallback:MEDIA.matcher(p).find()?"video/*":"application/octet-stream";}
    static Node folder(String path){return new Node(path,true,0,List.of(),"vnd.android.document/directory");}
    static void insert(Map<String,Node> map,Node n)throws IOException{
        if(!valid(n.path()))throw new IOException("Ruta de índice inválida");
        String p=parent(n.path());if(!p.isEmpty())insert(map,folder(p));
        Node old=map.get(key(n.path()));if(old!=null){if(old.dir()&&n.dir())return;throw new IOException("Conflicto de ruta remota");}
        map.put(key(n.path()),n);
    }
    static String sha(String s)throws Exception{byte[] bytes=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));StringBuilder b=new StringBuilder();for(byte x:bytes)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();}
    static String decompress(byte[] b)throws IOException{try(GZIPInputStream in=new GZIPInputStream(new ByteArrayInputStream(b));ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] block=new byte[8192];int n;while((n=in.read(block))!=-1){if(out.size()+n>64*1024*1024)throw new IOException("Checkpoint demasiado grande");out.write(block,0,n);}return out.toString(StandardCharsets.UTF_8.name());}}
    static List<Frame> frames(List<Message> messages,String prefix,boolean gzip)throws Exception{
        Map<String,Map<Integer,String>> groups=new HashMap<>();List<Frame> out=new ArrayList<>();
        for(Message m:messages){if(m.text()==null||!m.text().startsWith(prefix))continue;JSONObject v;try{v=new JSONObject(m.text().substring(prefix.length()));}catch(JSONException e){continue;}
            String id=v.optString("id");if(!id.matches("[a-f0-9-]{36}"))continue;
            Map<Integer,String> chunks=groups.computeIfAbsent(id,k->new HashMap<>());
            if(v.has("i")){int i=v.optInt("i",-1);String data=v.optString("data");if(i>=0&&i<1000&&data.length()<=3000)chunks.put(i,data);continue;}
            int n=v.optInt("n",0);if(n<1||n>1000)continue;
            try{StringBuilder b=new StringBuilder();for(int i=0;i<n;i++){String s=chunks.get(i);if(s==null)throw new IOException("Índice incompleto");b.append(s);}
                String data=b.toString();if(!sha(data).equals(v.optString("hash")))throw new IOException("Checksum de índice incorrecto");
                byte[] raw=Base64.getDecoder().decode(data);JSONObject value=new JSONObject(gzip?decompress(raw):new String(raw,StandardCharsets.UTF_8));out.add(new Frame(m.id(),value));
            }catch(Exception e){if(!gzip)throw e;}finally{groups.remove(id);}
        }return out;
    }
    static Node decodeNode(JSONObject n,Map<Long,Message> docs,long cutoff)throws Exception{
        String p=canonical(n.getString("path"));if(!valid(p))throw new IOException("Ruta inválida");if(n.getBoolean("dir"))return folder(p);
        long size=n.getLong("size");JSONArray parts=n.getJSONArray("parts");if(size<=0||parts.length()==0||parts.length()>200000)throw new IOException("Tamaño inválido");
        List<Part> result=new ArrayList<>();Set<Long> ids=new HashSet<>();long sum=0;boolean missing=false;String mime=null;
        for(int i=0;i<parts.length();i++){JSONObject part=parts.getJSONObject(i);long id=part.getLong("id"),s=part.getLong("size");if(id<=0||id>cutoff||s<=0||!ids.add(id))throw new IOException("Referencia inválida");sum=Math.addExact(sum,s);Message d=docs.get(id);if(d==null||d.size()!=s)missing=true;else {result.add(new Part(id,s,d.fileId()));if(mime==null)mime=d.mime();}}
        if(sum!=size)throw new IOException("Tamaño de segmentos incorrecto");
        return missing?null:new Node(p,false,size,List.copyOf(result),mime(p,mime));
    }
    static Set<Long> refs(JSONObject n)throws JSONException{Set<Long> r=new HashSet<>();if(!n.getBoolean("dir")){JSONArray a=n.getJSONArray("parts");for(int i=0;i<a.length();i++)r.add(a.getJSONObject(i).getLong("id"));}return r;}
    static LibraryIndex build(Collection<Message> input)throws Exception{
        List<Message> messages=new ArrayList<>(input);messages.sort(Comparator.comparingLong(Message::id));Map<Long,Message> docs=new HashMap<>();
        for(Message m:messages)if(m.document())docs.put(m.id(),m);
        Map<String,Node> map=new LinkedHashMap<>();for(String root:List.of(DIRECT))insert(map,folder(root));
        long cutoff=0;Set<Long> claimed=new HashSet<>();
        for(Frame cp:frames(messages,CHECKPOINT,true)){
            try{long c=cp.json().getLong("cutoff");if(c<0||c>=cp.id())continue;JSONArray ns=cp.json().getJSONArray("nodes");if(ns.length()>200000)continue;
                Map<String,Node> tmp=new LinkedHashMap<>();for(String root:List.of(DIRECT))insert(tmp,folder(root));Set<Long> used=new HashSet<>();Set<String> paths=new HashSet<>();
                for(int i=0;i<ns.length();i++){JSONObject n=ns.getJSONObject(i);if(!paths.add(key(n.getString("path"))))throw new IOException("Ruta duplicada");for(long id:refs(n))if(!used.add(id))throw new IOException("Documento duplicado");Node decoded=decodeNode(n,docs,c);if(decoded!=null)insert(tmp,decoded);}
                map=tmp;cutoff=c;claimed=used;
            }catch(Exception ignored){/* preserve older verified checkpoint */}
        }
        List<Message> tail=new ArrayList<>();for(Message m:messages)if(m.id()>cutoff)tail.add(m);
        List<Frame> ops=frames(tail,JOURNAL,false);List<Frame> moves=new ArrayList<>();
        for(Frame f:ops){JSONObject r=f.json();String op=r.getString("op"),to=canonical(r.getString("to"));if(!Set.of("move","put","mkdir","rmdir").contains(op)||!valid(to))throw new IOException("Operación inválida");
            JSONArray ns=r.getJSONArray("nodes");if(op.equals("rmdir")){if(ns.length()!=0||protectedRoot(to))throw new IOException("Eliminación inválida");if(map.values().stream().noneMatch(n->!n.dir()&&inside(n.path(),to)))map.values().removeIf(n->n.dir()&&inside(n.path(),to));continue;}if(ns.length()<1||ns.length()>200000)throw new IOException("Operación vacía");Set<Long> used=new HashSet<>();List<Node> list=new ArrayList<>();
            for(int i=0;i<ns.length();i++){JSONObject n=ns.getJSONObject(i);if(!inside(canonical(n.getString("path")),to))throw new IOException("Destino inconsistente");used.addAll(refs(n));Node decoded=decodeNode(n,docs,f.id());if(decoded!=null)list.add(decoded);}
            if(op.equals("move")){String from=canonical(r.getString("from"));if(!valid(from)||protectedRoot(from)||protectedRoot(to))throw new IOException("Origen inválido");map.values().removeIf(n->inside(n.path(),from));moves.add(f);}
            map.values().removeIf(n->!n.dir()&&n.parts().stream().anyMatch(p->used.contains(p.id())));
            for(Node n:list)insert(map,n);claimed.addAll(used);
        }
        // Recover a single unsplit document from its official Monkey caption.
        List<Message> descending=new ArrayList<>(messages);Collections.reverse(descending);
        for(Message m:descending){if(!m.document()||m.id()<=cutoff||claimed.contains(m.id())||m.name()==null)continue;
            Matcher caption=CAPTION.matcher(m.text()==null?"":m.text());if(!caption.matches()||!caption.group(2).equals(m.name())||m.name().matches("(?i)segment-\\d+\\.bin"))continue;
            String p=canonical(caption.group(1).isEmpty()?m.name():caption.group(1)+"/"+m.name());if(!valid(p)||map.containsKey(key(p)))continue;boolean moved=false;for(Frame f:moves)if(m.id()<f.id()&&inside(p,canonical(f.json().getString("from")))){moved=true;break;}if(moved)continue;
            insert(map,new Node(p,false,m.size(),List.of(new Part(m.id(),m.size(),m.fileId())),mime(p,m.mime())));claimed.add(m.id());
        }
        // Incoming documents of any format; never internal chunks or protocol messages.
        for(Message m:messages){if(!m.document()||claimed.contains(m.id())||m.text()!=null&&m.text().trim().startsWith("Monkey Drive")||m.name()!=null&&m.name().matches("(?i)segment-\\d+\\.bin"))continue;
            String type=m.mime()==null?"":m.mime(),n=m.name();
            String ext=type.equals("image/jpeg")?".jpg":type.equals("image/png")?".png":type.equals("image/webp")?".webp":type.equals("video/webm")?".webm":type.equals("video/x-matroska")?".mkv":type.equals("video/quicktime")?".mov":type.equals("video/x-msvideo")?".avi":type.equals("video/mpeg")?".mpeg":type.equals("video/mp4")?".mp4":".bin";
            if(!safeName(n))n="Telegram-"+m.id()+ext;
            String p=DIRECT+"/"+n;if(map.containsKey(key(p))){int dot=n.lastIndexOf('.');String suffix=" ("+m.id()+")",end=dot>0?n.substring(dot,Math.min(n.length(),dot+32)):"";String stem=dot>0?n.substring(0,dot):n;n=stem.substring(0,Math.min(stem.length(),180-suffix.length()-end.length()))+suffix+end;p=DIRECT+"/"+n;int retry=0;while(map.containsKey(key(p)))p=DIRECT+"/Telegram-"+m.id()+"-"+(++retry)+end;}
            insert(map,new Node(p,false,m.size(),List.of(new Part(m.id(),m.size(),m.fileId())),mime(p,m.mime())));claimed.add(m.id());
        }
        return new LibraryIndex(map);
    }
    List<Node> children(String path){List<Node> out=new ArrayList<>();for(Node n:nodes.values())if(key(parent(n.path())).equals(key(path)))out.add(n);java.text.Collator alphabet=java.text.Collator.getInstance(Locale.forLanguageTag("es"));alphabet.setStrength(java.text.Collator.PRIMARY);out.sort(Comparator.comparing(Node::dir).reversed().thenComparing(n->name(n.path()),alphabet).thenComparing(n->key(n.path())));return out;}
}
