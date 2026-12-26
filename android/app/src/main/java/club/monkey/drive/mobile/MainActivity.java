package club.monkey.drive.mobile;
import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
 private static final int BLACK=0xff1c1d20,CARD=0xff292c32,GRAY=0xff5a606b,ORANGE=0xffff5f00,WHITE=0xfff5f5f5,MUTED=0xffbdc2ca,GREEN=0xff64d99b;
 private TelegramEngine engine;private LinearLayout page;private final ExecutorService work=Executors.newSingleThreadExecutor();private boolean busy=false;private String notice="",path="";private long selected=0;private String renderedState="",renderedError="";
 @Override public void onCreate(Bundle saved){super.onCreate(saved);engine=TelegramEngine.get(this);engine.listener=()->runOnUiThread(()->{if(!isFinishing()&&(!engine.state().equals(renderedState)||!engine.error().equals(renderedError)||engine.ready()&&!busy))render();});render();run("Recuperando sesión…",()->engine.restore());}
 @Override protected void onDestroy(){engine.listener=()->{};work.shutdown();super.onDestroy();}
 private int dp(int n){return (int)(getResources().getDisplayMetrics().density*n+.5f);}
 private TextView text(String s,int sp,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private GradientDrawable bg(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
 private LinearLayout card(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(16),dp(14),dp(16),dp(14));l.setBackground(bg(CARD,16));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(12);page.addView(l,p);return l;}
 private void add(LinearLayout l,View v){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(8);l.addView(v,p);}
 private void button(LinearLayout l,String label,boolean primary,Runnable action){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextColor(primary?BLACK:WHITE);b.setBackground(bg(primary?ORANGE:GRAY,10));b.setEnabled(!busy);b.setOnClickListener(v->action.run());add(l,b);}
 private EditText field(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setSingleLine(true);e.setTextColor(WHITE);e.setHintTextColor(MUTED);e.setHint(hint);e.setInputType(type);e.setSaveEnabled(false);add(l,e);return e;}
 private String fmt(long bytes){if(bytes>=1073741824L)return String.format(Locale.US,"%.2f GiB",bytes/1073741824.0);if(bytes>=1048576)return String.format(Locale.US,"%.1f MiB",bytes/1048576.0);return bytes/1024+" KiB";}
 interface Task{void run()throws Exception;}
 private void run(String label,Task task){if(busy)return;busy=true;notice=label;render();work.execute(()->{String msg="";try{task.run();}catch(Exception e){msg=e instanceof java.io.IOException?e.getMessage():"No se pudo completar la operación. Revisa configuración y conexión.";}String result=msg;runOnUiThread(()->{if(isFinishing())return;busy=false;notice=result;render();});});}
 private void render(){
  renderedState=engine.state();renderedError=engine.error();ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BLACK);page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(dp(20),dp(18),dp(20),dp(32));scroll.addView(page);scroll.setOnApplyWindowInsetsListener((v,insets)->{page.setPadding(dp(20)+insets.getSystemWindowInsetLeft(),dp(18)+insets.getSystemWindowInsetTop(),dp(20)+insets.getSystemWindowInsetRight(),dp(32)+insets.getSystemWindowInsetBottom());return insets;});setContentView(scroll);scroll.requestApplyInsets();
  add(page,text("MONKEY DRIVE",25,ORANGE,true));add(page,text("DESWEBGROUP  /  BIBLIOTECA MULTIMEDIA",11,MUTED,true));
  if(!notice.isEmpty())add(page,text(notice,14,MUTED,false));if(!engine.error().isEmpty())add(page,text(engine.error(),14,0xffffa894,false));
  if(!engine.ready()){auth();return;}
  List<TelegramEngine.Unit> units=engine.units();long total=0;int files=0;for(TelegramEngine.Unit u:units){total+=u.library().bytes;files+=u.library().count;}
  LinearLayout stats=card();add(stats,text("● Telegram conectado",13,GREEN,true));add(stats,text(fmt(total),32,WHITE,true));add(stats,text("Espacio remoto registrado · "+files+" archivos · "+units.size()+" unidades",14,MUTED,false));
  add(stats,text("Solo lectura · sin cuota total declarada",12,MUTED,false));
  TelegramEngine.Unit u=engine.unit(selected);
  if(u==null){add(page,text("Mis unidades",20,WHITE,true));for(TelegramEngine.Unit item:units){LinearLayout c=card();add(c,text(item.title(),18,WHITE,true));add(c,text(fmt(item.library().bytes)+" · "+item.library().count+" archivos",13,MUTED,false));button(c,"Explorar biblioteca",true,()->{selected=item.id();path="";render();});}
   LinearLayout c=card();button(c,"Vincular canal privado",true,()->run("Consultando canales…",()->{List<TelegramEngine.Channel> channels=engine.channels();runOnUiThread(()->choose(channels));}));button(c,"Cerrar sesión",false,()->new AlertDialog.Builder(this).setMessage("¿Cerrar esta sesión de Telegram en el celular? No se eliminan los archivos remotos.").setNegativeButton("Cancelar",null).setPositiveButton("Cerrar",(d,w)->engine.logout()).show());
  }else{
   LinearLayout c=card();add(c,text(u.title(),19,WHITE,true));add(c,text(path.isEmpty()?"Biblioteca":path,14,MUTED,false));button(c,path.isEmpty()?"← Mis unidades":"← Subir nivel",false,()->{if(path.isEmpty())selected=0;else path=LibraryIndex.parent(path);render();});
   button(c,"Sincronizar canal",false,()->run("Sincronizando biblioteca…",()->engine.sync(new TelegramEngine.Channel(u.id(),u.title()))));
   List<LibraryIndex.Node> nodes=u.library().children(path);if(nodes.isEmpty())add(c,text("Carpeta vacía",14,MUTED,false));
   for(LibraryIndex.Node n:nodes){if(!n.dir()&&!LibraryIndex.MEDIA.matcher(n.path()).find())continue;LinearLayout item=card();add(item,text((n.dir()?"📁  ":"▶  ")+LibraryIndex.name(n.path()),16,WHITE,true));if(!n.dir())add(item,text(fmt(n.size()),13,MUTED,false));button(item,n.dir()?"Abrir carpeta":"Abrir archivo",false,()->{if(n.dir()){path=n.path();render();}else open(u,n);});}
  }
  add(page,text("Monkey Drive 1.1.1 · desarrollo Android",12,MUTED,false));
 }
 private void choose(List<TelegramEngine.Channel> channels){if(isFinishing())return;if(channels.isEmpty()){notice="No se encontraron canales privados.";render();return;}String[] titles=channels.stream().map(c->c.title()+" · "+c.id()).toArray(String[]::new);new AlertDialog.Builder(this).setTitle("Selecciona el canal de Monkey Drive").setItems(titles,(d,i)->{TelegramEngine.Channel c=channels.get(i);new AlertDialog.Builder(this).setMessage("¿Vincular "+c.title()+"? Solo se leerá el canal.").setNegativeButton("Cancelar",null).setPositiveButton("Vincular",(x,y)->run("Reconstruyendo índice remoto…",()->engine.sync(c))).show();}).setNegativeButton("Cancelar",null).show();}
 private void auth(){LinearLayout c=card();String s=engine.state();add(c,text("Vincular Telegram",20,WHITE,true));add(c,text("Sesión propia, protegida en este dispositivo. No compartas las claves ni los códigos.",14,MUTED,false));
  if(s.equals("setup")||s.equals("closed")){EditText id=field(c,"App API ID",InputType.TYPE_CLASS_NUMBER),hash=field(c,"App API Hash",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);button(c,"Conectar",true,()->{try{int api=Integer.parseInt(id.getText().toString());String h=hash.getText().toString().trim();run("Conectando…",()->engine.configure(api,h));}catch(Exception e){notice="API ID inválido";render();}});button(c,"Portal oficial de Telegram",false,()->startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://my.telegram.org/"))));}
  else if(Set.of("phone","code","password").contains(s)){EditText field=field(c,s.equals("phone")?"Número internacional":s.equals("code")?"Código de Telegram":"Contraseña de verificación",s.equals("phone")?InputType.TYPE_CLASS_PHONE:s.equals("password")?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_CLASS_TEXT);button(c,"Continuar",true,()->{String v=field.getText().toString();field.setText("");engine.submit(v);});}
  else add(c,text("Esperando autorización de Telegram. Si solicita un método no disponible, utiliza la aplicación oficial y vuelve a intentar.",14,MUTED,false));
 }
 private void open(TelegramEngine.Unit u,LibraryIndex.Node n){android.net.Uri uri=DocumentsContract.buildDocumentUri(TelegramEngine.AUTHORITY,MonkeyProvider.id(u.id(),n.path()));Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,n.mime());i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);try{startActivity(Intent.createChooser(i,"Abrir contenido"));}catch(ActivityNotFoundException e){notice="No hay reproductor compatible con este archivo.";render();}}
 @Override public void onBackPressed(){if(!path.isEmpty()){path=LibraryIndex.parent(path);render();}else if(selected!=0){selected=0;render();}else super.onBackPressed();}
}
