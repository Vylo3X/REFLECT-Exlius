package games.exlius.launcher;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.regex.*;
import java.util.concurrent.*;

final class Pack {
 static final String BASE="https://reflect-hard-copy-vylo.coiledhazel17.chatgpt.site";
 static final String[] files={"phaser.js","onyx.webp","rime.webp","summit.webp","grit.png","mark.svg","anton.woff2","barlow-condensed.woff2","skybound.mp3"};
 static String match(String html,String suffix)throws IOException{
  Matcher m=Pattern.compile("\"/([a-f0-9]{12,64}-"+Pattern.quote(suffix)+")\"").matcher(html);
  if(!m.find())throw new IOException("Unrecognized release");return m.group(1);
 }
 static String type(String name){
  String ext=name.substring(name.lastIndexOf('.')+1);
  switch(ext){
   case "js":return "application/javascript"; case "css":return "text/css";
   case "woff2":return "font/woff2"; case "mp3":return "audio/mpeg";
   case "svg":return "image/svg+xml"; case "html":return "text/html";
   default:return "image/"+ext;
  }
 }
 static void delete(File dir){
  File[] children=dir.listFiles(); if(children!=null)for(File f:children)f.delete(); dir.delete();
 }
 volatile boolean pause;
 volatile long bytes;
 volatile int count;
 String fetch(String name,File target)throws IOException{
  HttpURLConnection c=(HttpURLConnection)new URL(BASE+"/"+name).openConnection();
  c.setConnectTimeout(12000); c.setReadTimeout(15000); c.setInstanceFollowRedirects(false);
  c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache"); c.setRequestProperty("Accept-Encoding","identity");
  try{
   if(c.getResponseCode()!=200)throw new IOException("HTTP "+c.getResponseCode());
   String mime=String.valueOf(c.getContentType());
   if(!name.isEmpty() && mime.contains("text/html"))throw new IOException("Unexpected HTML");
   ByteArrayOutputStream page=new ByteArrayOutputStream();
   try(InputStream in=c.getInputStream();OutputStream out=target==null?page:new FileOutputStream(target)){
    byte[] b=new byte[16384];int n,total=0;
    while((n=in.read(b))!=-1){
     if(pause)throw new InterruptedIOException();
     total+=n;if(total>(target==null?1024*1024:24000000))throw new IOException("Asset size");
     out.write(b,0,n);if(target!=null)bytes+=n;
    }
    if(total<16 || (c.getContentLengthLong()>=0 && total!=c.getContentLengthLong()))throw new IOException("Incomplete asset");
   }
   return page.toString("UTF-8");
  }finally{c.disconnect();}
 }
 String js,css,html;
 String check()throws IOException{
  pause=false;html=fetch("",null);js=match(html,"game.js");css=match(html,"design.css");
  // Only retain the two game scripts in the offline page.
  html=html.replaceAll("(?is)<script(?:\\s*)>.*?</script>","");
  return js.substring(0,12)+"-"+css.substring(0,12);
 }
 void install(File stage)throws IOException{
  stage.mkdirs();bytes=0;count=0;
  List<String> names=new ArrayList<>(Arrays.asList(files));names.add(css);names.add(js);
  for(String name:names){
   if(pause)throw new InterruptedIOException();
   File f=new File(stage,name);
   if(!f.exists()){
    File tmp=new File(stage,"part");
    fetch(name,tmp);if(!tmp.renameTo(f))throw new IOException("Storage");
   }else bytes+=f.length();
   count++;
  }
  try(FileOutputStream out=new FileOutputStream(new File(stage,"index.html"))){out.write(html.getBytes("UTF-8"));}
 }
}
