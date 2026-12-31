package games.exlius.launcher;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
public class Publish {
 static String hash(byte[] a)throws Exception{
  StringBuilder b=new StringBuilder();
  for(byte x:MessageDigest.getInstance("SHA-256").digest(a))b.append(String.format("%02x",x&255));
  return b.toString();
 }
 public static void main(String[] args)throws Exception{
  int build=Integer.parseInt(args[0]),rev=Integer.parseInt(args[2]);
  Path dir=Paths.get(args[3]);Files.createDirectories(dir);
  byte[] apk=Files.readAllBytes(Paths.get(args[4])),ui=Files.readAllBytes(Paths.get("assets/index.html"));
  KeyStore ks=KeyStore.getInstance("PKCS12");char[] pass=System.getenv("SIGN_PASS").toCharArray();
  try(InputStream in=new FileInputStream(System.getenv("SIGN_KEY"))){ks.load(in,pass);}
  String alias=ks.aliases().nextElement();
  byte[] payload=("EXLIUS1 "+build+" "+args[1]+" "+rev+" "+hash(apk)+" "+hash(ui)).getBytes(StandardCharsets.US_ASCII);
  Signature sig=Signature.getInstance("SHA256withRSA");sig.initSign((PrivateKey)ks.getKey(alias,pass));sig.update(payload);
  Base64.Encoder enc=Base64.getEncoder();
  byte[] envelope=(enc.encodeToString(payload)+"."+enc.encodeToString(sig.sign())).getBytes(StandardCharsets.US_ASCII);
  PublicKey key=ks.getCertificate(alias).getPublicKey();
  Release r=new Release(envelope,key);Release.verify(ui,r.uiHash);Release.verify(apk,r.apkHash);
  byte[] test=ui.clone();test[0]^=1;
  try{Release.verify(test,r.uiHash);throw new AssertionError();}catch(SignatureException expected){}
  test=envelope.clone();test[3]=test[3]=='A'?(byte)'B':(byte)'A';
  try{new Release(test,key);throw new AssertionError();}catch(SignatureException expected){}
  Files.write(dir.resolve("Exlius-"+build+".apk"),apk);
  Files.write(dir.resolve("ui-"+rev+".txt"),ui);
  Files.write(dir.resolve("release.txt"),envelope);
  System.out.println("Release verified, tamper tests passed");
 }
}
