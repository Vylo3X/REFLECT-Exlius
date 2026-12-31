package games.exlius.launcher;
import android.content.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.database.*;
import android.provider.OpenableColumns;
import java.io.*;

public final class UpdateFile extends ContentProvider {
 static final Uri URI=Uri.parse("content://games.exlius.launcher.update/Exlius.apk");
 static final String MIME="application/vnd.android.package-archive";
 static File apk(Context c){return new File(c.getCacheDir(),"Exlius.apk");}
 public boolean onCreate(){return true;}
 public String getType(Uri u){return URI.equals(u)?MIME:null;}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  if(!URI.equals(u)||!"r".equals(mode))throw new FileNotFoundException();
  return ParcelFileDescriptor.open(apk(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
 }
 public Cursor query(Uri u,String[] cols,String a,String[] b,String c){
  if(!URI.equals(u))return null;
  if(cols==null)cols=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
  MatrixCursor m=new MatrixCursor(cols);MatrixCursor.RowBuilder row=m.newRow();
  for(String col:cols){
   if(OpenableColumns.DISPLAY_NAME.equals(col))row.add("Exlius.apk");
   else if(OpenableColumns.SIZE.equals(col))row.add(apk(getContext()).length());
   else row.add(null);
  }
  return m;
 }
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
