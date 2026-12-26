package club.monkey.drive.mobile;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
 private static final int BLACK=0xff1c1d20,CARD=0xff25282d,GRAY=0xff5a606b,LINE=0xff3d424b,ORANGE=0xffff5f00,WHITE=0xfff6f7f9,MUTED=0xffaeb5c0,GREEN=0xff64d99b;
 private TelegramEngine engine;private LinearLayout page;private final ExecutorService work=Executors.newSingleThreadExecutor();
 private boolean busy=false;private String notice="",path="",tab="Inicio";private long selected=0;private String renderedState="",renderedError="";
 @Override public void onCreate(Bundle saved){super.onCreate(saved);engine=TelegramEngine.get(this);engine.listener=()->runOnUiThread(()->{if(!isFinishing()&&!isDestroyed()&&(!engine.state().equals(renderedState)||!engine.error().equals(renderedError)||engine.ready()&&!busy))render();});render();run("Recuperando sesión…",()->engine.restore());}
 @Override protected void onDestroy(){engine.listener=()->{};work.shutdown();super.onDestroy();}
 private int dp(int n){return (int)(getResources().getDisplayMetrics().density*n+.5f);}
 private TextView text(String s,int sp,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private GradientDrawable bg(int color,int radius,boolean border){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));if(border)d.setStroke(dp(1),LINE);return d;}
 private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
 private LinearLayout row(){LinearLayout l=new LinearLayout(this);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
 private LinearLayout card(){LinearLayout l=column();l.setPadding(dp(16),dp(14),dp(16),dp(14));l.setBackground(bg(BLACK,16,true));add(page,l);return l;}
 private void add(LinearLayout l,View v){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(9);l.addView(v,p);}
 private void weight(LinearLayout l,View v){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.setMargins(dp(3),0,dp(3),0);l.addView(v,p);}
 private Button action(String label,boolean primary,Runnable fn){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(13);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setTextColor(primary?BLACK:WHITE);b.setBackground(bg(primary?ORANGE:CARD,10,!primary));b.setMinHeight(dp(48));b.setMinimumHeight(dp(48));b.setPadding(dp(10),dp(8),dp(10),dp(8));b.setEnabled(!busy);b.setAlpha(busy?.5f:1f);b.setOnClickListener(v->fn.run());return b;}
 private void button(LinearLayout l,String label,boolean primary,Runnable fn){add(l,action(label,primary,fn));}
 private EditText field(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setSingleLine(true);e.setTextColor(WHITE);e.setHintTextColor(MUTED);e.setHint(hint);e.setInputType(type);e.setSaveEnabled(false);add(l,e);return e;}
 private String fmt(long bytes){if(bytes>=1073741824L)return String.format(Locale.US,"%.2f GiB",bytes/1073741824.0);if(bytes>=1048576)return String.format(Locale.US,"%.1f MiB",bytes/1048576.0);return bytes/1024+" KiB";}
 interface Task{void run()throws Exception;}
 private void run(String label,Task task){if(busy)return;busy=true;notice=label;render();work.execute(()->{String msg="";try{task.run();}catch(Exception e){msg=e instanceof java.io.IOException?e.getMessage():"No se pudo completar la operación. Revisa configuración y conexión.";}String result=msg;runOnUiThread(()->{if(isFinishing()||isDestroyed())return;busy=false;notice=result;render();});});}
 private void brand(LinearLayout root){LinearLayout r=row();r.setPadding(dp(16),dp(12),dp(16),dp(12));r.setBackgroundColor(BLACK);ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.monkey_brand);logo.setScaleType(ImageView.ScaleType.FIT_CENTER);logo.setContentDescription("Monkey Drive");r.addView(logo,new LinearLayout.LayoutParams(dp(54),dp(54)));LinearLayout labels=column();labels.setPadding(dp(12),0,0,0);add(labels,text("MONKEY DRIVE",21,WHITE,true));labels.addView(text("DESWEBGROUP",10,ORANGE,true));r.addView(labels,new LinearLayout.LayoutParams(0,-2,1));root.addView(r);}
 private void render(){
  renderedState=engine.state();renderedError=engine.error();LinearLayout root=column();root.setBackgroundColor(GRAY);brand(root);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);page=column();page.setPadding(dp(16),dp(16),dp(16),dp(12));scroll.addView(page);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
  if(engine.ready()){LinearLayout nav=row();nav.setPadding(dp(8),dp(6),dp(8),dp(6));nav.setBackgroundColor(BLACK);for(String t:List.of("Inicio","Archivos","Ajustes"))weight(nav,action(t,t.equals(tab),()->{tab=t;if(t.equals("Archivos")){selected=0;path="";}render();}));root.addView(nav);}
  root.setOnApplyWindowInsetsListener((v,insets)->{root.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});setContentView(root);root.requestApplyInsets();
  if(!notice.isEmpty()||!engine.error().isEmpty()){LinearLayout c=card();if(!notice.isEmpty())add(c,text(notice,14,WHITE,false));if(!engine.error().isEmpty())add(c,text(engine.error(),14,0xffffa894,false));}
  if(!engine.ready()){auth();return;}
  if(tab.equals("Ajustes")){settings();return;}
  if(tab.equals("Inicio"))dashboard();
  TelegramEngine.Unit u=engine.unit(selected);
  if(tab.equals("Archivos")&&selected!=0&&u!=null){browser(u);return;}
  add(page,text(tab.equals("Inicio")?"Mis unidades":"Selecciona una unidad",21,WHITE,true));unitList();
 }
 private void dashboard(){
  List<TelegramEngine.Unit> units=engine.units();List<TelegramEngine.SavedUnit> saved=engine.savedUnits();long total=0;int files=0;for(TelegramEngine.Unit u:units){total+=u.library().bytes;files+=u.library().count;}
  LinearLayout c=card();add(c,text("● Telegram conectado",13,GREEN,true));add(c,text(fmt(total),34,WHITE,true));add(c,text("Almacenamiento remoto registrado",13,MUTED,false));
  LinearLayout r=row();metric(r,"Archivos",Integer.toString(files));metric(r,"Unidades",Integer.toString(saved.size()));add(c,r);
  add(c,text(units.size()+" de "+saved.size()+" unidades consultadas · Solo lectura",12,MUTED,false));
 }
 private void metric(LinearLayout r,String label,String value){LinearLayout m=column();m.setPadding(dp(12),dp(10),dp(12),dp(10));m.setBackground(bg(CARD,10,true));m.addView(text(label,12,MUTED,false));m.addView(text(value,22,WHITE,true));weight(r,m);}
 private void unitList(){
  if(engine.restoring()){LinearLayout c=card();add(c,text("Recuperando unidades vinculadas…",14,WHITE,true));ProgressBar p=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);p.setIndeterminate(true);add(c,p);}
  for(TelegramEngine.SavedUnit saved:engine.savedUnits()){
   TelegramEngine.Unit u=engine.unit(saved.id());LinearLayout c=card();LinearLayout h=row();TextView icon=text("▣",26,ORANGE,true);icon.setGravity(Gravity.CENTER);icon.setBackground(bg(CARD,10,true));h.addView(icon,new LinearLayout.LayoutParams(dp(48),dp(48)));LinearLayout l=column();l.setPadding(dp(12),0,0,0);l.addView(text(saved.title(),17,WHITE,true));l.addView(text(u==null?"Inventario pendiente":fmt(u.library().bytes)+" · "+u.library().count+" archivos",12,MUTED,false));h.addView(l,new LinearLayout.LayoutParams(0,-2,1));add(c,h);add(c,text(saved.status(),12,u==null?0xffffb787:GREEN,false));
   LinearLayout actions=row();if(u!=null)weight(actions,action("Explorar",true,()->{tab="Archivos";selected=u.id();path="";render();}));weight(actions,action(u==null?"Reintentar":"Sincronizar",false,()->run("Sincronizando…",()->engine.sync(new TelegramEngine.Channel(saved.id(),saved.title())))));add(c,actions);
  }
  LinearLayout c=card();if(engine.accountReady())button(c,"+ Vincular canal privado",true,()->run("Consultando canales…",()->{List<TelegramEngine.Channel> channels=engine.channels();runOnUiThread(()->choose(channels));}));else if(!engine.restoring())button(c,"Recuperar unidades",true,()->engine.retryRestore());
 }
 private void browser(TelegramEngine.Unit u){
  if(!path.isEmpty()&&!u.library().nodes.containsKey(LibraryIndex.key(path)))path="";
  LinearLayout c=card();add(c,text(u.title(),19,WHITE,true));add(c,text("Mis unidades / "+(path.isEmpty()?"Biblioteca":path),13,MUTED,false));LinearLayout r=row();weight(r,action(path.isEmpty()?"← Unidades":"← Subir nivel",false,()->{if(path.isEmpty())selected=0;else path=LibraryIndex.parent(path);render();}));weight(r,action("Sincronizar",false,()->run("Sincronizando biblioteca…",()->engine.sync(new TelegramEngine.Channel(u.id(),u.title())))));add(c,r);
  List<LibraryIndex.Node> nodes=u.library().children(path);if(nodes.isEmpty()){add(c,text("Carpeta vacía",14,MUTED,false));return;}
  LinearLayout folders=null;int col=0;for(LibraryIndex.Node n:nodes){if(!n.dir())continue;if(col%2==0){folders=row();add(page,folders);}LinearLayout tile=column();tile.setPadding(dp(12),dp(12),dp(12),dp(12));tile.setBackground(bg(BLACK,12,true));add(tile,text("📁",32,ORANGE,false));add(tile,text(LibraryIndex.name(n.path()),15,WHITE,true));add(tile,text("Carpeta",12,MUTED,false));tile.setFocusable(true);tile.setContentDescription("Abrir carpeta "+LibraryIndex.name(n.path()));tile.setOnClickListener(v->{if(!busy){path=n.path();render();}});weight(folders,tile);col++;}
  if(col%2==1&&folders!=null)weight(folders,new View(this));
  for(LibraryIndex.Node n:nodes){if(n.dir())continue;LinearLayout item=card();LinearLayout line=row();LinearLayout label=column();label.addView(text(LibraryIndex.name(n.path()),15,WHITE,true));label.addView(text(fmt(n.size()),12,MUTED,false));line.addView(label,new LinearLayout.LayoutParams(0,-2,1));line.addView(action("Abrir",false,()->open(u,n)));add(item,line);}
 }
 private void settings(){LinearLayout c=card();add(c,text("Cuenta Telegram",20,WHITE,true));add(c,text("Sesión protegida · Solo lectura",13,MUTED,false));for(TelegramEngine.SavedUnit saved:engine.savedUnits())button(c,"Desvincular "+saved.title(),false,()->new AlertDialog.Builder(this).setMessage("¿Quitar esta unidad de este celular? El canal y sus archivos se conservan.").setNegativeButton("Cancelar",null).setPositiveButton("Desvincular",(d,w)->run("Desvinculando…",()->engine.unlink(saved.id()))).show());button(c,"Cerrar sesión",false,()->new AlertDialog.Builder(this).setMessage("¿Cerrar esta sesión de Telegram? No se eliminan los archivos remotos.").setNegativeButton("Cancelar",null).setPositiveButton("Cerrar",(d,w)->engine.logout()).show());add(c,text("Monkey Drive Android 1.1.4",13,MUTED,false));}
 private void choose(List<TelegramEngine.Channel> channels){if(isFinishing()||isDestroyed())return;if(channels.isEmpty()){notice="No se encontraron canales privados sin vincular.";render();return;}String[] titles=channels.stream().map(c->c.title()+" · "+c.id()).toArray(String[]::new);new AlertDialog.Builder(this).setTitle("Selecciona el canal de Monkey Drive").setItems(titles,(d,i)->{TelegramEngine.Channel c=channels.get(i);new AlertDialog.Builder(this).setMessage("¿Vincular "+c.title()+"? Solo se leerá el canal.").setNegativeButton("Cancelar",null).setPositiveButton("Vincular",(x,y)->run("Reconstruyendo índice remoto…",()->engine.sync(c))).show();}).setNegativeButton("Cancelar",null).show();}
 private void auth(){LinearLayout c=card();add(c,text("Vincular Telegram",24,WHITE,true));String s=engine.state();add(c,text("Accede a tus unidades desde tu celular. Tu sesión se guarda de forma protegida.",14,MUTED,false));
  if(s.equals("setup")||s.equals("closed")){EditText id=field(c,"App API ID",InputType.TYPE_CLASS_NUMBER),hash=field(c,"App API Hash",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);button(c,"Conectar",true,()->{try{int api=Integer.parseInt(id.getText().toString());String h=hash.getText().toString().trim();run("Conectando…",()->engine.configure(api,h));}catch(Exception e){notice="API ID inválido";render();}});button(c,"Portal oficial de Telegram",false,()->startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://my.telegram.org/"))));}
  else if(Set.of("phone","code","password").contains(s)){EditText field=field(c,s.equals("phone")?"Número internacional":s.equals("code")?"Código de Telegram":"Contraseña de verificación",s.equals("phone")?InputType.TYPE_CLASS_PHONE:s.equals("password")?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_CLASS_TEXT);button(c,"Continuar",true,()->{String v=field.getText().toString();field.setText("");engine.submit(v);});}
  else add(c,text("Esperando autorización de Telegram.",14,MUTED,false));
 }
 private void open(TelegramEngine.Unit u,LibraryIndex.Node n){android.net.Uri uri=DocumentsContract.buildDocumentUri(TelegramEngine.AUTHORITY,MonkeyProvider.id(u.id(),n.path()));Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,n.mime());i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);try{startActivity(Intent.createChooser(i,"Abrir contenido"));}catch(ActivityNotFoundException e){notice="No hay aplicación compatible con este archivo.";render();}}
 @Override public void onBackPressed(){if(tab.equals("Archivos")&&!path.isEmpty()){path=LibraryIndex.parent(path);render();}else if(tab.equals("Archivos")&&selected!=0){selected=0;render();}else if(!tab.equals("Inicio")){tab="Inicio";render();}else super.onBackPressed();}
}
