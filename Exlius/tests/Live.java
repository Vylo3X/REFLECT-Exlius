package games.exlius.launcher;
import java.io.*;
import java.security.*;
import java.util.Arrays;
import java.nio.file.*;
public class Live {
 public static void main(String[] args)throws Exception{
  KeyStore k=KeyStore.getInstance("PKCS12");
  try(InputStream in=new FileInputStream(System.getenv("SIGN_KEY"))){k.load(in,System.getenv("SIGN_PASS").toCharArray());}
  Release r=new Release(Release.get("release.txt",8192),k.getCertificate(k.aliases().nextElement()).getPublicKey());
  if(!Arrays.equals(r.ui(),Files.readAllBytes(Paths.get("assets/index.html"))))throw new AssertionError("UI");
  if(!Arrays.equals(r.apk(),Files.readAllBytes(Paths.get(args[0]))))throw new AssertionError("APK");
  System.out.println("Verified "+r.name+" UI "+r.revision+" and APK");
 }
}
