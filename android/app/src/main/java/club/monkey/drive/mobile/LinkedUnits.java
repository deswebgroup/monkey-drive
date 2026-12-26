package club.monkey.drive.mobile;
import org.json.*;
import java.util.*;

final class LinkedUnits {
 record Link(long id,String title){}
 static String slot(long account){if(account<=0)throw new IllegalArgumentException("Cuenta inválida");return "units-v1-"+account;}
 static Map<Long,Link> decode(JSONObject json)throws JSONException{
  Map<Long,Link> out=new LinkedHashMap<>();if(json==null)return out;
  if(json.getInt("version")!=1)throw new JSONException("Formato de unidades desconocido");
  JSONArray a=json.getJSONArray("units");if(a.length()>1000)throw new JSONException("Demasiadas unidades");
  for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);long id=Long.parseLong(x.getString("id"));String title=x.getString("title");if(id>=0||title.isEmpty()||title.length()>512||out.containsKey(id))throw new JSONException("Unidad inválida");out.put(id,new Link(id,title));}return out;
 }
 static JSONObject encode(Collection<Link> links)throws JSONException{
  JSONArray a=new JSONArray();for(Link x:links)a.put(new JSONObject().put("id",Long.toString(x.id())).put("title",x.title()));
  JSONObject out=new JSONObject().put("version",1).put("units",a);decode(out);return out;
 }
}
