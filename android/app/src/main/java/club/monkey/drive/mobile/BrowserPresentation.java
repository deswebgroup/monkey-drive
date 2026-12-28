package club.monkey.drive.mobile;
import java.util.Locale;
final class BrowserPresentation {
 static String kind(LibraryIndex.Node n){if(n.dir())return "folder";String p=n.path().toLowerCase(Locale.ROOT),m=n.mime()==null?"":n.mime().toLowerCase(Locale.ROOT);if(p.matches(".*\\.(mkv|mp4|m4v|mov|avi|webm|mpeg|mpg|ts|m2ts|wmv|flv|3gp|ogv)$")||m.startsWith("video/"))return "video";if(p.matches(".*\\.(jpe?g|png|webp|gif|bmp|heic|heif|avif|tiff?)$")||m.startsWith("image/"))return "image";return "file";}
 static String label(String kind){return switch(kind){case "video"->"Vídeo";case "image"->"Imagen";default->"Documento";};}
}
