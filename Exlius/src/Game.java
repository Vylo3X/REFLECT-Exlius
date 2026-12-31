package games.exlius.launcher;
import android.app.*;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.io.*;
public class Game extends Activity {
 WebView w;
 static void configure(WebView v){
  WebSettings s=v.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setMediaPlaybackRequiresUserGesture(false);v.setBackgroundColor(0xff000000);
 }
 static WebResourceResponse asset(String n, InputStream in){
  return new WebResourceResponse(Pack.type(n),n.matches(".*\\.(js|css|html)")?"UTF-8":null,in);
 }
 static WebResourceResponse denied(){return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);}
 public void onCreate(Bundle b){
  super.onCreate(b);
  // Restored tasks must return through the launcher's version check.
  if(b!=null){finish();return;}
  w=new WebView(this);configure(w);setContentView(w);
  File folder=new File(getFilesDir(),getIntent().getStringExtra("dir"));
  w.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.getUrl().toString().startsWith(Pack.BASE+"/");}
   public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if("data".equals(r.getUrl().getScheme())||"blob".equals(r.getUrl().getScheme()))return null;
    if(!r.getUrl().toString().startsWith(Pack.BASE+"/"))return denied();
    String name=r.getUrl().getPath().substring(1);
    if(name.startsWith("api/"))return null;
    if(name.isEmpty()||name.equals("online"))name="index.html";
    if(!name.matches("[a-zA-Z0-9_-]+\\.[a-z0-9]+"))return denied();
    try{return asset(name,new FileInputStream(new File(folder,name)));}catch(IOException e){return null;}
   }
  });
  w.loadUrl(Pack.BASE+"/"+(getIntent().getBooleanExtra("profile",false)?"?profile":""));
 }
 public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)getWindow().getDecorView().setSystemUiVisibility(5894);}
 public void onBackPressed(){new AlertDialog.Builder(this).setMessage("Return to Exlius and leave this game?").setNegativeButton("Stay",null).setPositiveButton("Leave",(d,i)->finish()).show();}
 protected void onPause(){if(w!=null)w.onPause();super.onPause();}
 protected void onResume(){super.onResume();if(w!=null)w.onResume();}
 protected void onDestroy(){if(w!=null)w.destroy();super.onDestroy();}
}
