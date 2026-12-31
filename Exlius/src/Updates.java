package games.exlius.launcher;
import android.app.AlertDialog;
import android.content.*;
import android.content.pm.*;
import android.provider.Settings;
import android.net.Uri;
import java.io.*;
import java.security.cert.CertificateFactory;
import java.security.PublicKey;
import java.util.Arrays;

final class Updates {
 final Home h;
 final PackageManager pm;
 final File root;
 volatile File page;
 Release pending;
 boolean running,permission,asked;
 int build,revision;
 String label="Checking Exlius…";
 Updates(Home home){
  h=home;pm=h.getPackageManager();root=h.getFilesDir();
  try{build=local().versionCode;}catch(Exception e){throw new IllegalStateException(e);}
  revision=h.prefs.getInt("design"+build,0);
  if(revision>0&&file(revision).isFile())page=file(revision);else revision=0;
 }
 File file(int id){return new File(root,"design-"+build+"-"+id+".html");}
 PackageInfo local()throws Exception{return pm.getPackageInfo(h.getPackageName(),PackageManager.GET_SIGNATURES);}
 PublicKey key()throws Exception{
  byte[] cert=local().signatures[0].toByteArray();
  return CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(cert)).getPublicKey();
 }
 void status(String s){label=s;h.show();}
 void check(){
  if(running)return;
  running=true;status("Checking Exlius…");
  new Thread(()->{
   try{
    Release r=new Release(Release.get("release.txt",8192),key());
    if(r.build<build||r.build<h.prefs.getInt("highest",0))throw new IOException();
    if(r.build==build&&r.revision>revision){
     byte[] data=r.ui();File next=file(r.revision),tmp=new File(root,"design.tmp");
     try(FileOutputStream f=new FileOutputStream(tmp)){f.write(data);f.getFD().sync();}
     if(!tmp.renameTo(next))throw new IOException();
     h.runOnUiThread(()->{
      if(h.isDestroyed())return;
      running=false;revision=r.revision;h.prefs.edit().putInt("design"+build,revision).apply();
      File previous=page;page=next;
      if(previous!=null&&!previous.equals(next))previous.delete();
      label="Design updated";h.ready=false;h.w.reload();
     });
    }else h.runOnUiThread(()->{
     if(h.isDestroyed())return;
     running=false;
     if(r.build>build){
      pending=r;h.prefs.edit().putInt("highest",r.build).apply();
      status("Exlius "+r.name+" available");prompt();
     }else status("Exlius "+r.name+" is up to date");
    });
   }catch(Exception e){h.runOnUiThread(()->{running=false;status("Couldn't verify Exlius. Tap to retry.");});}
  }).start();
 }
 void prompt(){
  if(asked||!h.foreground||pending==null||h.isFinishing())return;
  asked=true;
  new AlertDialog.Builder(h).setTitle("Update Exlius to "+pending.name+"?")
   .setMessage("Download the signed launcher update. Android will ask you to confirm installation.")
   .setNegativeButton("Later",null).setPositiveButton("Download",(d,i)->download()).show();
 }
 void tap(){if(running)return;if(pending==null)check();else{asked=false;prompt();}}
 void download(){
  if(running||pending==null)return;
  running=true;Release r=pending;status("Downloading Exlius…");
  new Thread(()->{
   try{
    byte[] data=r.apk();File tmp=new File(h.getCacheDir(),"candidate.apk");
    try(FileOutputStream f=new FileOutputStream(tmp)){f.write(data);}
    PackageInfo p=pm.getPackageArchiveInfo(tmp.getPath(),PackageManager.GET_SIGNATURES);
    if(p==null||!h.getPackageName().equals(p.packageName)||p.versionCode!=r.build||p.versionCode<=build||
      !Arrays.equals(p.signatures,local().signatures)||!tmp.renameTo(UpdateFile.apk(h)))throw new IOException();
    h.runOnUiThread(()->{running=false;status("Update ready");if(h.foreground)install();});
   }catch(Exception e){h.runOnUiThread(()->{running=false;status("Update failed. Tap to retry.");});}
  }).start();
 }
 void install(){
  try{
   if(!pm.canRequestPackageInstalls()){
    permission=true;
    h.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+h.getPackageName())));
    return;
   }
   h.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.URI,UpdateFile.MIME).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
  }catch(Exception e){permission=false;status("Installer unavailable. Tap to retry.");}
 }
 void resume(){
  if(permission){permission=false;if(pm.canRequestPackageInstalls())install();else status("Installation canceled. Tap to retry.");}
  else prompt();
 }
}
