package club.monkey.drive.mobile;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Typeface;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
 private static final int BLACK=0xff171a20,CARD=0xff252931,GRAY=0xff111318,LINE=0xff3d434d,ORANGE=0xffff8529,WHITE=0xfff6f7f9,MUTED=0xffaeb5c0,GREEN=0xff64d99b;
 private TelegramEngine engine;private LinearLayout page;private final ExecutorService work=Executors.newSingleThreadExecutor();
 private boolean busy=false;private String notice="",path="",tab="Inicio";private long selected=0;private String renderedState="",renderedError="";private ScrollView scrollView;private String scrollKey="";
 @Override public void onCreate(Bundle saved){super.onCreate(saved);engine=TelegramEngine.get(this);engine.listener=()->runOnUiThread(()->{if(!isFinishing()&&!isDestroyed()&&(!engine.state().equals(renderedState)||!engine.error().equals(renderedError)||engine.ready()&&!busy))render();});render();run("Recuperando sesión…",()->engine.restore());}
 @Override protected void onDestroy(){engine.listener=()->{};work.shutdown();super.onDestroy();}
 private int dp(int n){return (int)(getResources().getDisplayMetrics().density*n+.5f);}
 private TextView text(String s,int sp,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
 private GradientDrawable bg(int color,int radius,boolean border){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));if(border)d.setStroke(dp(1),LINE);return d;}
 private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
 private LinearLayout row(){LinearLayout l=new LinearLayout(this);l.setGravity(Gravity.CENTER_VERTICAL);return l;}
 private android.graphics.drawable.Drawable touch(int color,int radius,boolean border){return new RippleDrawable(ColorStateList.valueOf(0x28ffffff),bg(color,radius,border),bg(Color.WHITE,radius,false));}
 private void clickable(View v,String description,Runnable fn){v.setFocusable(true);v.setContentDescription(description);v.setEnabled(!busy);v.setOnClickListener(w->{if(!busy)fn.run();});}
 private View glyph(String kind,int tint,int size,int surface){LinearLayout box=row();box.setGravity(Gravity.CENTER);box.setBackground(bg(surface,11,false));box.addView(new MobileIcon(this,kind,tint),new LinearLayout.LayoutParams(dp(size),dp(size)));return box;}
 private LinearLayout card(){LinearLayout l=column();l.setPadding(dp(16),dp(14),dp(16),dp(14));l.setBackground(bg(BLACK,16,true));add(page,l);return l;}
 private void add(LinearLayout l,View v){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(9);l.addView(v,p);}
 private void weight(LinearLayout l,View v){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.setMargins(dp(3),0,dp(3),0);l.addView(v,p);}
 private Button action(String label,boolean primary,Runnable fn){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(13);b.setTypeface(Typeface.DEFAULT,Typeface.BOLD);b.setTextColor(primary?BLACK:WHITE);b.setBackground(bg(primary?ORANGE:CARD,10,!primary));b.setMinHeight(dp(48));b.setMinimumHeight(dp(48));b.setPadding(dp(10),dp(8),dp(10),dp(8));b.setEnabled(!busy);b.setAlpha(busy?.5f:1f);b.setOnClickListener(v->fn.run());return b;}
 private void button(LinearLayout l,String label,boolean primary,Runnable fn){add(l,action(label,primary,fn));}
 private EditText field(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setSingleLine(true);e.setTextColor(WHITE);e.setHintTextColor(MUTED);e.setHint(hint);e.setInputType(type);e.setSaveEnabled(false);add(l,e);return e;}
 private String fmt(long bytes){if(bytes>=1073741824L)return String.format(Locale.US,"%.2f GiB",bytes/1073741824.0);if(bytes>=1048576)return String.format(Locale.US,"%.1f MiB",bytes/1048576.0);return bytes/1024+" KiB";}
 interface Task{void run()throws Exception;}
 private void run(String label,Task task){if(busy)return;busy=true;notice=label;render();work.execute(()->{String msg="";try{task.run();}catch(Exception e){msg=e instanceof java.io.IOException?e.getMessage():"No se pudo completar la operación. Revisa configuración y conexión.";}String result=msg;runOnUiThread(()->{if(isFinishing()||isDestroyed())return;busy=false;notice=result;render();});});}
 private void brand(LinearLayout root){LinearLayout r=row();r.setPadding(dp(14),dp(9),dp(14),dp(9));r.setBackgroundColor(BLACK);ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.monkey_brand);logo.setScaleType(ImageView.ScaleType.FIT_CENTER);logo.setContentDescription("Monkey Drive");r.addView(logo,new LinearLayout.LayoutParams(dp(43),dp(43)));LinearLayout labels=column();labels.setPadding(dp(10),0,dp(6),0);labels.addView(text("MONKEY DRIVE",18,WHITE,true));labels.addView(text(tab.equals("Archivos")?"Biblioteca":tab,11,MUTED,false));r.addView(labels,new LinearLayout.LayoutParams(0,-2,1));View sync=glyph("sync",ORANGE,23,0xff3b2a20);sync.setBackground(touch(0xff3b2a20,12,true));sync.setContentDescription("Sincronizar biblioteca");sync.setTooltipText("Sincronizar");sync.setEnabled(engine.ready()&&!busy&&!engine.restoring());sync.setAlpha(sync.isEnabled()?1f:.45f);sync.setFocusable(true);sync.setOnClickListener(v->syncCurrent());r.addView(sync,new LinearLayout.LayoutParams(dp(48),dp(48)));root.addView(r);}
 private void syncCurrent(){if(!engine.ready()||busy||engine.restoring())return;TelegramEngine.Unit u=tab.equals("Archivos")?engine.unit(selected):null;if(u!=null)run("Sincronizando "+u.title()+"…",()->engine.sync(new TelegramEngine.Channel(u.id(),u.title())));else if(!engine.accountReady())engine.retryRestore();else run("Sincronizando unidades…",()->engine.syncLinked());}
 private View navItem(String name){boolean active=name.equals(tab);LinearLayout v=column();v.setGravity(Gravity.CENTER);v.setPadding(dp(6),dp(7),dp(6),dp(7));v.setBackground(touch(active?0xff39291f:BLACK,12,false));int tint=active?ORANGE:MUTED;v.addView(new MobileIcon(this,name.equals("Inicio")?"home":name.equals("Archivos")?"folder":"settings",tint),new LinearLayout.LayoutParams(dp(24),dp(24)));TextView label=text(name,11,tint,true);label.setGravity(Gravity.CENTER);v.addView(label);v.setSelected(active);clickable(v,name,()->{if(!tab.equals(name)){tab=name;render();}});return v;}
 private void render(){
  String key=tab+":"+selected+":"+path;int oldScroll=scrollView!=null&&key.equals(scrollKey)?scrollView.getScrollY():0;scrollKey=key;renderedState=engine.state();renderedError=engine.error();LinearLayout root=column();root.setBackgroundColor(GRAY);brand(root);
  ScrollView scroll=new ScrollView(this);scrollView=scroll;scroll.setFillViewport(false);page=column();page.setGravity(Gravity.TOP);page.setPadding(dp(13),dp(12),dp(13),dp(12));scroll.addView(page);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
  if(engine.ready()){LinearLayout nav=row();nav.setPadding(dp(8),dp(6),dp(8),dp(6));nav.setBackgroundColor(BLACK);for(String t:List.of("Inicio","Archivos","Ajustes"))weight(nav,navItem(t));root.addView(nav);}
  root.setOnApplyWindowInsetsListener((v,insets)->{root.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;});setContentView(root);root.requestApplyInsets();scroll.post(()->{if(scrollView==scroll)scroll.scrollTo(0,oldScroll);});
  if(!notice.isEmpty()||!engine.error().isEmpty()){LinearLayout c=card();if(!notice.isEmpty())add(c,text(notice,14,WHITE,false));if(!engine.error().isEmpty())add(c,text(engine.error(),14,0xffffa894,false));}
  if(!engine.ready()){selected=0;path="";tab="Inicio";auth();return;}
  if(tab.equals("Ajustes")){settings();return;}
  if(tab.equals("Inicio"))dashboard();
  TelegramEngine.Unit u=engine.unit(selected);
  if(tab.equals("Archivos")&&selected!=0&&u!=null){browser(u);return;}
  add(page,text("Mis unidades",21,WHITE,true));unitList();
 }
 private void dashboard(){
  List<TelegramEngine.Unit> units=engine.units();List<TelegramEngine.SavedUnit> saved=engine.savedUnits();long total=0;int files=0;for(TelegramEngine.Unit u:units){total+=u.library().bytes;files+=u.library().count;}
  LinearLayout c=card();add(c,text("● Telegram conectado",13,GREEN,true));add(c,text(fmt(total),34,WHITE,true));add(c,text("Almacenamiento remoto registrado",13,MUTED,false));
  LinearLayout r=row();metric(r,"Archivos",Integer.toString(files));metric(r,"Unidades",Integer.toString(saved.size()));add(c,r);
  add(c,text(units.size()+" de "+saved.size()+" unidades consultadas · Solo lectura",12,MUTED,false));
 }
 private void metric(LinearLayout r,String label,String value){LinearLayout m=column();m.setPadding(dp(12),dp(10),dp(12),dp(10));m.setBackground(bg(CARD,10,true));m.addView(text(label,12,MUTED,false));m.addView(text(value,22,WHITE,true));weight(r,m);}
 private View unitAvatar(long id){Bitmap photo=engine.avatar(id);if(photo==null)return glyph("drive",ORANGE,27,0xff39291f);ImageView img=new ImageView(this);img.setImageBitmap(photo);img.setScaleType(ImageView.ScaleType.CENTER_CROP);img.setBackground(bg(CARD,12,false));img.setClipToOutline(true);return img;}
 private void unitList(){
  if(engine.restoring()){LinearLayout c=card();add(c,text("Recuperando unidades vinculadas…",14,WHITE,true));ProgressBar p=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);p.setIndeterminate(true);add(c,p);}
  for(TelegramEngine.SavedUnit saved:engine.savedUnits()){
   TelegramEngine.Unit u=engine.unit(saved.id());LinearLayout h=row();h.setPadding(dp(12),dp(12),dp(12),dp(12));h.setBackground(touch(CARD,14,true));h.addView(unitAvatar(saved.id()),new LinearLayout.LayoutParams(dp(52),dp(52)));LinearLayout l=column();l.setPadding(dp(12),0,dp(8),0);l.addView(text(saved.title(),16,WHITE,true));l.addView(text(u==null?"Inventario pendiente":fmt(u.library().bytes)+" · "+u.library().count+" archivos",12,MUTED,false));l.addView(text(saved.status(),11,u==null?0xffffb787:GREEN,false));h.addView(l,new LinearLayout.LayoutParams(0,-2,1));h.addView(new MobileIcon(this,"chevron",MUTED),new LinearLayout.LayoutParams(dp(20),dp(20)));clickable(h,u==null?"Recuperar "+saved.title():"Explorar "+saved.title(),()->{if(u==null){run("Sincronizando…",()->engine.sync(new TelegramEngine.Channel(saved.id(),saved.title())));}else{tab="Archivos";selected=u.id();path="";render();}});add(page,h);
  }
  if(engine.accountReady())button(page,"+ Vincular canal privado",true,()->run("Consultando canales…",()->{List<TelegramEngine.Channel> channels=engine.channels();runOnUiThread(()->choose(channels));}));else if(!engine.restoring())button(page,"Recuperar unidades",true,()->engine.retryRestore());
 }
 private void browser(TelegramEngine.Unit u){
  if(!path.isEmpty()){LibraryIndex.Node current=u.library().nodes.get(LibraryIndex.key(path));if(current==null||!current.dir())path="";}
  // A compact title only; Android Back handles the hierarchy.
  TextView title=text(path.isEmpty()?u.title():LibraryIndex.name(path),21,WHITE,true);add(page,title);
  List<LibraryIndex.Node> nodes=u.library().children(path);
  int folders=0;for(LibraryIndex.Node n:nodes)if(n.dir())folders++;
  add(page,text(folders+" carpetas · "+(nodes.size()-folders)+" archivos",12,MUTED,false));
  if(nodes.isEmpty()){LinearLayout empty=card();add(empty,text("Carpeta vacía",15,MUTED,false));return;}
  for(LibraryIndex.Node n:nodes){
   String kind=BrowserPresentation.kind(n);int color=kind.equals("folder")?0xffffc05d:kind.equals("video")?0xffb69aef:kind.equals("image")?0xff69c8f7:0xffb7c0cd;int surface=kind.equals("folder")?0xff3b3022:kind.equals("video")?0xff332940:kind.equals("image")?0xff203541:0xff303640;
   LinearLayout item=row();item.setPadding(dp(10),dp(10),dp(11),dp(10));item.setBackground(touch(CARD,12,true));item.addView(glyph(kind,color,27,surface),new LinearLayout.LayoutParams(dp(48),dp(48)));
   LinearLayout label=column();label.setPadding(dp(11),0,dp(8),0);TextView name=text(LibraryIndex.name(n.path()),15,WHITE,true);name.setMaxLines(3);name.setEllipsize(android.text.TextUtils.TruncateAt.END);label.addView(name);label.addView(text(n.dir()?"Carpeta":fmt(n.size())+" · "+BrowserPresentation.label(kind),12,MUTED,false));item.addView(label,new LinearLayout.LayoutParams(0,-2,1));
   item.addView(new MobileIcon(this,kind.equals("video")?"play":"chevron",kind.equals("video")?color:MUTED),new LinearLayout.LayoutParams(dp(22),dp(22)));clickable(item,"Abrir "+LibraryIndex.name(n.path()),()->{if(n.dir()){path=n.path();render();}else open(u,n);});add(page,item);
  }
 }
 private void settings(){LinearLayout c=card();add(c,text("Cuenta Telegram",20,WHITE,true));add(c,text("Sesión protegida · Solo lectura",13,MUTED,false));for(TelegramEngine.SavedUnit saved:engine.savedUnits())button(c,"Desvincular "+saved.title(),false,()->new AlertDialog.Builder(this).setMessage("¿Quitar esta unidad de este celular? El canal y sus archivos se conservan.").setNegativeButton("Cancelar",null).setPositiveButton("Desvincular",(d,w)->run("Desvinculando…",()->engine.unlink(saved.id()))).show());button(c,"Cerrar sesión",false,()->new AlertDialog.Builder(this).setMessage("¿Cerrar esta sesión de Telegram? No se eliminan los archivos remotos.").setNegativeButton("Cancelar",null).setPositiveButton("Cerrar",(d,w)->engine.logout()).show());add(c,text("Monkey Drive Android "+BuildConfig.VERSION_NAME,13,MUTED,false));}
 private void choose(List<TelegramEngine.Channel> channels){if(isFinishing()||isDestroyed())return;if(channels.isEmpty()){notice="No se encontraron canales privados sin vincular.";render();return;}String[] titles=channels.stream().map(c->c.title()+" · "+c.id()).toArray(String[]::new);new AlertDialog.Builder(this).setTitle("Selecciona el canal de Monkey Drive").setItems(titles,(d,i)->{TelegramEngine.Channel c=channels.get(i);new AlertDialog.Builder(this).setMessage("¿Vincular "+c.title()+"? Solo se leerá el canal.").setNegativeButton("Cancelar",null).setPositiveButton("Vincular",(x,y)->run("Reconstruyendo índice remoto…",()->engine.sync(c))).show();}).setNegativeButton("Cancelar",null).show();}
 private void auth(){LinearLayout c=card();add(c,text("Vincular Telegram",24,WHITE,true));String s=engine.state();add(c,text("Accede a tus unidades desde tu celular. Tu sesión se guarda de forma protegida.",14,MUTED,false));
  if(s.equals("setup")||s.equals("closed")){EditText id=field(c,"App API ID",InputType.TYPE_CLASS_NUMBER),hash=field(c,"App API Hash",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);button(c,"Conectar",true,()->{try{int api=Integer.parseInt(id.getText().toString());String h=hash.getText().toString().trim();run("Conectando…",()->engine.configure(api,h));}catch(Exception e){notice="API ID inválido";render();}});button(c,"Portal oficial de Telegram",false,()->startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://my.telegram.org/"))));}
  else if(Set.of("phone","code","password").contains(s)){EditText field=field(c,s.equals("phone")?"Número internacional":s.equals("code")?"Código de Telegram":"Contraseña de verificación",s.equals("phone")?InputType.TYPE_CLASS_PHONE:s.equals("password")?InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_CLASS_TEXT);button(c,"Continuar",true,()->{String v=field.getText().toString();field.setText("");engine.submit(v);});}
  else add(c,text("Esperando autorización de Telegram.",14,MUTED,false));
 }
 private void open(TelegramEngine.Unit u,LibraryIndex.Node n){android.net.Uri uri=DocumentsContract.buildDocumentUri(TelegramEngine.AUTHORITY,MonkeyProvider.id(u.id(),n.path()));Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,n.mime());i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);try{startActivity(Intent.createChooser(i,"Abrir contenido"));}catch(ActivityNotFoundException e){notice="No hay aplicación compatible con este archivo.";render();}}
 @Override public void onBackPressed(){if(busy)return;if(tab.equals("Archivos")&&!path.isEmpty()){path=LibraryIndex.parent(path);render();}else if(tab.equals("Archivos")&&selected!=0){selected=0;render();}else if(!tab.equals("Inicio")){tab="Inicio";render();}else super.onBackPressed();}
}
