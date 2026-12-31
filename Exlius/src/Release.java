package games.exlius.launcher;
import java.io.*;
import java.net.*;
import java.security.*;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

final class Release {
 final int build, revision;
 final String apkHash, uiHash, name;
 static final String ROOT=Pack.BASE+"/exlius/";
 Release(byte[] envelope,PublicKey key)throws Exception{
  String[] parts=new String(envelope,StandardCharsets.US_ASCII).trim().split("\\.");
  if(parts.length!=2)throw new IOException();
  byte[] payload=Base64.getDecoder().decode(parts[0]);
  Signature verifier=Signature.getInstance("SHA256withRSA");
  verifier.initVerify(key);verifier.update(payload);
  if(!verifier.verify(Base64.getDecoder().decode(parts[1])))throw new SignatureException();
  String[] fields=new String(payload,StandardCharsets.US_ASCII).split(" ");
  if(fields.length!=6||!fields[0].equals("EXLIUS1"))throw new IOException();
  build=Integer.parseInt(fields[1]);name=fields[2];revision=Integer.parseInt(fields[3]);
  apkHash=fields[4];uiHash=fields[5];
  if(build<=0||revision<1||!name.matches("[0-9.]{1,20}")||!(apkHash+uiHash).matches("[0-9a-f]{128}")||apkHash.length()!=64)throw new IOException();
 }
 static byte[] get(String path,int limit)throws IOException{
  HttpURLConnection c=(HttpURLConnection)new URL(ROOT+path).openConnection();
  c.setUseCaches(false);c.setInstanceFollowRedirects(false);c.setConnectTimeout(9000);c.setReadTimeout(15000);
  c.setRequestProperty("Cache-Control","no-cache");
  try{
   if(c.getResponseCode()!=200)throw new IOException();
   try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] b=new byte[16384];int n;
    while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException();out.write(b,0,n);}
    return out.toByteArray();
   }
  }finally{c.disconnect();}
 }
 static byte[] verify(byte[] data,String hash)throws Exception{
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(data);
  for(int i=0;i<32;i++)if((digest[i]&255)!=Integer.parseInt(hash.substring(2*i,2*i+2),16))throw new SignatureException();
  return data;
 }
 byte[] ui()throws Exception{return verify(get("ui-"+revision+".txt",2097152),uiHash);}
 byte[] apk()throws Exception{return verify(get("Exlius-"+build+".apk",24000000),apkHash);}
}
