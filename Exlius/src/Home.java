package games.exlius.launcher;
import android.app.*;
import android.content.*;
import android.os.*;
import android.webkit.*;
import android.view.*;
import java.io.*;
import org.json.JSONObject;
public class Home extends Activity {
 Updates updates; WebView w; SharedPreferences prefs;
 final Pack pack=new Pack();
 String active,latest="",status="idle",message="";
 boolean auto,ready;
 long size;
 final Handler ui=new Handler(Looper.getMainLooper());
 void size(){size=0;if(!active.isEmpty()){File[] fs=new File(getFilesDir(),active).listFiles();if(fs!=null)for(File f:fs)size+=f.length();}}
 void show(){
  if(!ready||isDestroyed())return;
  try{
   JSONObject s=new JSONObject().put("launcher",updates.label).put("active",active).put("latest",latest).put("status",status).put("message",message).put("auto",auto).put("size",size).put("bytes",pack.bytes).put("count",pack.count);
   w.evaluateJavascript("render("+s+")",null);
  }catch(Exception ignored){}
 }
 void tick(){show();if(status.equals("loading"))ui.postDelayed(this::tick,200);}
 boolean busy(){return status.equals("checking")||status.equals("loading");}
 boolean foreground;
 void check(boolean install){check(install,null);}
 void check(boolean install,String launch){
  if(busy())return;
  status="checking";latest="";message="Checking for updates…";show();
  new Thread(()->{
   try{
    String id=pack.check();
    ui.post(()->{
     if(isDestroyed())return;
     latest=id;status="idle";
     if(Gate.current(active,id)){
      message="Up to date";
      if(launch!=null && foreground && !isFinishing()){
       startActivity(new Intent(this,Game.class).putExtra("dir",active).putExtra("profile",launch.equals("profile")));
      }
     }
     else if(install||auto&&!active.isEmpty()){download();return;}
     else if(!active.isEmpty())message="Update required to play.";
     show();
    });
   }catch(Exception e){ui.post(()->{latest="";status="offline";message="Cannot verify the latest version. Reconnect and retry.";show();});}
  }).start();
 }
 void download(){
  status="loading";pack.pause=false;pack.bytes=0;pack.count=0;String id=latest;tick();
  new Thread(()->{
   File folder=new File(getFilesDir(),id);
   try{
    pack.install(folder);
    if(!prefs.edit().putString("active",id).commit())throw new IOException();
    ui.post(()->{
     String old=active;active=id;status="idle";message="Ready to play";size();show();
     if(!old.isEmpty()&&!old.equals(id))Pack.delete(new File(getFilesDir(),old));
    });
   }catch(Exception e){ui.post(()->{
    status="paused";message=pack.pause?"Download paused":"Connection or storage problem. Tap Resume.";show();
   });}
  }).start();
 }
 void action(String a){
  switch(a){
   case "launcher":updates.tap();break;
   case "invite":startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,"Play REFLECT with me "+Pack.BASE+"/online"),"Share REFLECT"));break;
   case "check":check(false);break;
   case "download":check(true);break;
   case "pause":if(status.equals("loading"))pack.pause=true;break;
   case "auto":auto=!auto;prefs.edit().putBoolean("auto",auto).apply();show();break;
   case "play":case "profile":
    if(!active.isEmpty() && foreground && !busy())check(false,a);break;
   case "remove":
    if(!busy())new AlertDialog.Builder(this).setMessage("Remove downloaded game files? Your profile and settings will stay on this phone.").setNegativeButton("Cancel",null).setPositiveButton("Remove",(d,i)->{
     if(busy())return;
     prefs.edit().remove("active").apply();active="";size=0;status="idle";message="Game files removed";
     for(File file:getFilesDir().listFiles())if(file.getName().matches("[a-f0-9]{12}-[a-f0-9]{12}"))Pack.delete(file);
     show();
    }).show();break;
  }
 }
 public void onCreate(Bundle b){
  super.onCreate(b);prefs=getSharedPreferences("launcher",0);active=prefs.getString("active","");auto=prefs.getBoolean("auto",false);size();
  updates=new Updates(this);w=new WebView(this);Game.configure(w);setContentView(w);
  w.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i.consumeSystemWindowInsets();});
  w.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if(!r.getUrl().toString().startsWith("https://launcher.invalid/"))return Game.denied();
    String n=r.getUrl().getLastPathSegment();
    try{
     File page=updates.page;
     if("index.html".equals(n)&&page!=null)return Game.asset(n,new FileInputStream(page));
     return Game.asset(n,getAssets().open(n));}catch(Exception e){return Game.denied();}
   }
   public void onPageFinished(WebView v,String url){ready=true;show();if(!active.isEmpty())check(false);}
  });
  w.addJavascriptInterface(new Object(){@JavascriptInterface public void send(String a){ui.post(()->action(a));}},"Launcher");
  w.loadUrl("https://launcher.invalid/index.html");updates.check();
 }
 protected void onResume(){
  super.onResume();foreground=true;updates.resume();
  if(ready && !active.isEmpty() && !status.equals("paused"))check(false);
 }
 protected void onPause(){foreground=false;super.onPause();}
 protected void onDestroy(){pack.pause=true;ready=false;w.destroy();super.onDestroy();}
}
