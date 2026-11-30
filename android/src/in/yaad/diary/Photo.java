package in.yaad.diary;
import android.content.*;import android.database.Cursor;import android.net.Uri;import android.os.ParcelFileDescriptor;import java.io.*;
public class Photo extends ContentProvider {
 static final Uri URI=Uri.parse("content://in.yaad.diary.capture/prescription.jpg");
 public boolean onCreate(){return true;}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  if(!URI.equals(u))throw new FileNotFoundException();
  return ParcelFileDescriptor.open(new File(getContext().getCacheDir(),"capture.jpg"),ParcelFileDescriptor.parseMode(mode));}
 public String getType(Uri u){return "image/jpeg";}public Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}public int delete(Uri u,String s,String[]a){throw new UnsupportedOperationException();}public int update(Uri u,ContentValues v,String s,String[]a){throw new UnsupportedOperationException();}
}
