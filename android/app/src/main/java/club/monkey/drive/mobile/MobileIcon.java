package club.monkey.drive.mobile;
import android.content.Context;
import android.graphics.*;
import android.view.View;
final class MobileIcon extends View {
 private final String kind;private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
 MobileIcon(Context c,String kind,int tint){super(c);this.kind=kind;p.setColor(tint);p.setStrokeWidth(1.8f);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);p.setStyle(Paint.Style.STROKE);setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);}
 private void line(Canvas c,float...xy){Path x=new Path();x.moveTo(xy[0],xy[1]);for(int i=2;i<xy.length;i+=2)x.lineTo(xy[i],xy[i+1]);c.drawPath(x,p);}
 @Override protected void onDraw(Canvas c){super.onDraw(c);float s=Math.min(getWidth(),getHeight())/24f;c.save();c.translate((getWidth()-24*s)/2,(getHeight()-24*s)/2);c.scale(s,s);
 switch(kind){
 case "folder":line(c,3,7,9,7,11,9,21,9,21,20,3,20,3,7);line(c,3,7,3,5,10,5,12,7,20,7,20,9);break;
 case "video":c.drawRoundRect(3,3,21,21,2,2,p);line(c,7,3,7,21);line(c,17,3,17,21);for(int y=8;y<=16;y+=8){line(c,3,y,7,y);line(c,17,y,21,y);}line(c,10,8,15,12,10,16,10,8);break;
 case "image":c.drawRoundRect(3,3,21,21,2,2,p);c.drawCircle(8,8,1.7f,p);line(c,4,18,10,12,14,16,17,13,21,17);break;
 case "file":line(c,5,3,14,3,19,8,19,21,5,21,5,3);line(c,14,3,14,8,19,8);line(c,8,13,16,13);line(c,8,17,16,17);break;
 case "home":line(c,3,10,12,3,21,10,19,10,19,21,14,21,14,14,10,14,10,21,5,21,5,10,3,10);break;
 case "settings":c.drawCircle(12,12,4,p);for(int i=0;i<8;i++){c.save();c.rotate(i*45,12,12);line(c,12,3,12,6);c.restore();}c.drawCircle(12,12,8,p);break;
 case "sync":c.drawArc(4,4,20,20,205,145,false,p);line(c,20,4,20,10,14,10);c.drawArc(4,4,20,20,25,145,false,p);line(c,4,20,4,14,10,14);break;
 case "drive":line(c,5,5,19,5,22,15,22,20,2,20,2,15,5,5);line(c,2,15,22,15);line(c,6,18,8,18);line(c,11,18,12,18);break;
 case "play":line(c,9,5,19,12,9,19,9,5);break;
 default:line(c,9,5,16,12,9,19);
 }c.restore();}
}
