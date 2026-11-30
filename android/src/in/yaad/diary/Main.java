package in.yaad.diary;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.speech.RecognizerIntent;
import android.speech.tts.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public class Main extends Activity {
 static final String ORIGIN="https://appassets.androidplatform.net";
 static final String DEFAULT_API="https://yaad-amma-care-41c8.parthg-26300610.chatgpt.site/api/gemini";
 static final String CHANNEL="dose-reminders";
 WebView web; TextToSpeech tts; volatile boolean ready; String speechRequest,permissionRequest; ValueCallback<Uri[]> chooser;
 final ExecutorService io=Executors.newFixedThreadPool(2);
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  web=new WebView(this);
  FrameLayout frame=new FrameLayout(this);frame.setBackgroundColor(Color.rgb(248,248,242));frame.addView(web);setContentView(frame);
  getWindow().setStatusBarColor(Color.rgb(255,254,250));getWindow().setNavigationBarColor(Color.rgb(255,254,250));
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  if(Build.VERSION.SDK_INT>=35)frame.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;});
  WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setBlockNetworkLoads(true);
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){Uri u=req.getUrl();if(ORIGIN.equals(u.getScheme()+"://"+u.getAuthority()))return false;if(req.hasGesture())openExternal(u);return true;}
   public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
    Uri u=req.getUrl();String p=u.getPath();if(!ORIGIN.equals(u.getScheme()+"://"+u.getAuthority())||p==null||p.contains("..")||!"GET".equals(req.getMethod()))return missing();
    if(p.equals("/"))p="/index.html";String type=p.endsWith(".html")?"text/html":p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
    try{return new WebResourceResponse(type,type.startsWith("image/")?null:"UTF-8",getAssets().open(p.substring(1)));}catch(IOException ex){return missing();}
   }
  });
  web.setWebChromeClient(new WebChromeClient(){public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p){
   if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
   try{Intent i;if(p.isCaptureEnabled()){new File(getCacheDir(),"capture.jpg").delete();i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);i.putExtra(MediaStore.EXTRA_OUTPUT,Photo.URI);i.setClipData(ClipData.newRawUri("Prescription",Photo.URI));i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);startActivityForResult(i,21);}else{i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("image/*");i.addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(i,20);}}catch(ActivityNotFoundException e){chooser.onReceiveValue(null);chooser=null;Toast.makeText(Main.this,"Choose a photo from your gallery.",Toast.LENGTH_LONG).show();}return true;
  }});
  getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL,"Medicine reminders",NotificationManager.IMPORTANCE_HIGH));
  tts=new TextToSpeech(this,s->ready=s==TextToSpeech.SUCCESS);
  tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){public void onStart(String id){}public void onDone(String id){reply(id,true,"");}public void onError(String id){reply(id,false,"Voice unavailable");}public void onStop(String id,boolean interrupted){reply(id,true,"");}});
  web.addJavascriptInterface(new Bridge(),"YaadAndroid");web.loadUrl(ORIGIN+"/");
 }
 WebResourceResponse missing(){return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 void reply(String id,boolean ok,String val){if(id==null)return;runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.yaadResult("+JSONObject.quote(id)+","+ok+","+JSONObject.quote(val)+")",null);});}
 void openExternal(Uri uri) {
  Intent intent;
  if ("tel".equals(uri.getScheme()) && uri.getSchemeSpecificPart().matches("[+]?[0-9]{3,15}"))
   intent = new Intent(Intent.ACTION_DIAL, uri);
  else if ("https".equals(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null)
   intent = new Intent(Intent.ACTION_VIEW, uri);
  else return;
  try {startActivity(intent);}catch(ActivityNotFoundException e){Toast.makeText(this,"No phone app can open this action.",Toast.LENGTH_SHORT).show();}
 }
 String locationRequest;
 boolean hasLocation() {return checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED || checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
 void finishLocation(String id, android.location.Location location) {
  if (!id.equals(locationRequest)) return;
  locationRequest=null;
  if (location==null) {reply(id,false,"Location unavailable");return;}
  reply(id,true,"{\"latitude\":"+location.getLatitude()+",\"longitude\":"+location.getLongitude()+"}");
 }
 void locate(String id) {
  if(!hasLocation()){finishLocation(id,null);return;}
  android.location.LocationManager manager=getSystemService(android.location.LocationManager.class);
  android.location.Criteria criteria=new android.location.Criteria();
  String provider=manager.getBestProvider(criteria,true);
  if(provider==null){finishLocation(id,null);return;}
  Handler handler=new Handler(Looper.getMainLooper());
  try {
   if(Build.VERSION.SDK_INT>=30){
    CancellationSignal cancel=new CancellationSignal();
    manager.getCurrentLocation(provider,cancel,getMainExecutor(),location->finishLocation(id,location));
    handler.postDelayed(()->{finishLocation(id,null);cancel.cancel();},12000);
   }else{
    android.location.LocationListener listener=new android.location.LocationListener(){
     public void onLocationChanged(android.location.Location location){manager.removeUpdates(this);finishLocation(id,location);}
     public void onProviderEnabled(String p){}
     public void onProviderDisabled(String p){}
     public void onStatusChanged(String p,int status,Bundle extras){}
    };
    manager.requestSingleUpdate(provider,listener,Looper.getMainLooper());
    handler.postDelayed(()->{manager.removeUpdates(listener);finishLocation(id,null);},12000);
   }
  }catch(RuntimeException e){finishLocation(id,null);}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);
  if(request==20||request==21){if(chooser==null)return;Uri u=result!=RESULT_OK?null:request==21?Photo.URI:data==null?null:data.getData();if(u!=null&&!"content".equals(u.getScheme()))u=null;chooser.onReceiveValue(null);chooser=null;if(u!=null)loadPickedPhoto(u);}
  if(request==22){ArrayList<String> words=result==RESULT_OK&&data!=null?data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS):null;boolean ok=words!=null&&!words.isEmpty();reply(speechRequest,ok,ok?words.get(0):"No voice input");speechRequest=null;}
 }
 boolean isDemoPhoto(Uri uri) {
  try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(uri,"r")){
   if(fd==null || (fd.getLength()!=-1 && fd.getLength()!=265121))return false;
   try(InputStream in=fd.createInputStream()){
    java.security.MessageDigest digest=java.security.MessageDigest.getInstance("SHA-256");
    byte[] block=new byte[8192];int count=0,n;
    while((n=in.read(block))!=-1){count+=n;if(count>265121)return false;digest.update(block,0,n);}
    return count==265121 && new java.math.BigInteger(1,digest.digest()).toString(16).equals("50460204f05350113a930f287f9e3e456a9b427d83a81fdc51a361a1eba5c578");
   }
  }catch(Exception ignored){return false;}
 }
 void loadPickedPhoto(Uri uri) {
  io.execute(() -> {
   android.graphics.Bitmap bitmap = null;
   String encoded = "";
   try {
    if(isDemoPhoto(uri)){
     runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.dispatchEvent(new CustomEvent('yaad-photo',{detail:'sample-prescription'}))",null);});
     return;
    }
    if (Build.VERSION.SDK_INT >= 28) {
     bitmap = android.graphics.ImageDecoder.decodeBitmap(
       android.graphics.ImageDecoder.createSource(getContentResolver(), uri),
       (decoder, info, source) -> {
        int w = info.getSize().getWidth(), h = info.getSize().getHeight();
        double ratio = Math.min(1.0, 2400.0 / Math.max(w,h));
        decoder.setTargetSize(Math.max(1,(int)(w*ratio)),Math.max(1,(int)(h*ratio)));
        decoder.setAllocator(android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE);
       });
    } else {
     android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
     o.inJustDecodeBounds = true;
     try(InputStream in = getContentResolver().openInputStream(uri)) {
      android.graphics.BitmapFactory.decodeStream(in,null,o);
     }
     o.inSampleSize = 1;
     while(Math.max(o.outWidth,o.outHeight)/o.inSampleSize>3000) o.inSampleSize*=2;
     o.inJustDecodeBounds = false;
     try(InputStream in = getContentResolver().openInputStream(uri)) {
      bitmap=android.graphics.BitmapFactory.decodeStream(in,null,o);
     }
    }
    if(bitmap==null)throw new IOException();
    ByteArrayOutputStream buffer=new ByteArrayOutputStream();
    if(!bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG,87,buffer))throw new IOException();
    encoded=android.util.Base64.encodeToString(buffer.toByteArray(),android.util.Base64.NO_WRAP);
   } catch(Exception | OutOfMemoryError ignored) {
    encoded="";
   } finally {
    if(bitmap!=null)bitmap.recycle();
    if(Photo.URI.equals(uri)){revokeUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);new File(getCacheDir(),"capture.jpg").delete();}
   }
   final String result=encoded;
   runOnUiThread(()->{if(!isDestroyed())web.evaluateJavascript("window.dispatchEvent(new CustomEvent('yaad-photo',{detail:"+JSONObject.quote(result)+"}))",null);});
  });
 }
 @Override public void onRequestPermissionsResult(int req,String[] perms,int[] values){super.onRequestPermissionsResult(req,perms,values);if(req==23){reply(permissionRequest,true,new Bridge().notificationState());permissionRequest=null;}if(req==24&&locationRequest!=null)locate(locationRequest);}
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){d.dispatchEvent(new Event('cancel',{cancelable:true}));return true}const n=document.querySelector('nav button');if(n&&!n.hasAttribute('aria-current')){n.click();return true}return false})()",v->{if(!"true".equals(v))moveTaskToBack(true);});}
 @Override protected void onDestroy(){if(tts!=null){tts.stop();tts.shutdown();}io.shutdownNow();web.destroy();super.onDestroy();}
 final class Bridge{
  @JavascriptInterface public void location(String id){runOnUiThread(()->{
   if(locationRequest!=null){reply(id,false,"Location request already open");return;}
   locationRequest=id;
   if(hasLocation())locate(id);
   else requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,android.Manifest.permission.ACCESS_COARSE_LOCATION},24);
  });}
  @JavascriptInterface public void openLink(String url){runOnUiThread(()->openExternal(Uri.parse(url)));}
  @JavascriptInterface public void silence(){if(tts!=null)tts.stop();}
  @JavascriptInterface public void speak(String id,String text,String lang){if(!ready||tts.setLanguage(Locale.forLanguageTag(lang))<0){reply(id,false,"Voice unavailable");return;}tts.setSpeechRate(.9f);if(tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)==TextToSpeech.ERROR)reply(id,false,"Voice unavailable");}
  @JavascriptInterface public void listen(String id,String lang){runOnUiThread(()->{if(speechRequest!=null){reply(id,false,"Busy");return;}speechRequest=id;Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,lang);try{startActivityForResult(i,22);}catch(ActivityNotFoundException ex){speechRequest=null;reply(id,false,"Use the keyboard");}});}
  @JavascriptInterface public String notificationState(){return getSystemService(NotificationManager.class).areNotificationsEnabled()?"granted":"default";}
  @JavascriptInterface public void permission(String id){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){permissionRequest=id;requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},23);}else reply(id,true,notificationState());});}
  @JavascriptInterface public void notify(String title,String body,String tag){if(!"granted".equals(notificationState()))return;PendingIntent launch=PendingIntent.getActivity(Main.this,0,new Intent(Main.this,Main.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);Notification n=new Notification.Builder(Main.this,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title).setContentText(body).setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(launch).setAutoCancel(true).build();getSystemService(NotificationManager.class).notify(tag.hashCode(),n);}
  @JavascriptInterface public void configure(){runOnUiThread(()->{EditText input=new EditText(Main.this);input.setSingleLine(true);input.setInputType(17);input.setText(getPreferences(0).getString("endpoint",DEFAULT_API));new AlertDialog.Builder(Main.this).setTitle("Gemini server").setMessage("Prescription text and photos are sent to this HTTPS endpoint for processing. Use your own Yaad server with GEMINI_API_KEY configured.").setView(input).setNegativeButton(android.R.string.cancel,null).setPositiveButton(android.R.string.ok,(d,w)->{String val=input.getText().toString().trim();Uri u=Uri.parse(val);if("https".equals(u.getScheme())&&u.getHost()!=null&&u.getUserInfo()==null)getPreferences(0).edit().putString("endpoint",val).apply();else Toast.makeText(Main.this,"Enter an HTTPS endpoint.",Toast.LENGTH_LONG).show();}).show();});}
  @JavascriptInterface public void request(String id,String payload){io.execute(()->{HttpURLConnection c=null;try{if(payload.length()>8000000)throw new IOException();URL url=new URL(getPreferences(0).getString("endpoint",DEFAULT_API));if(!url.getProtocol().equals("https"))throw new IOException();c=(HttpURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(45000);c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setDoOutput(true);try(OutputStream os=c.getOutputStream()){os.write(payload.getBytes(StandardCharsets.UTF_8));}if(c.getResponseCode()!=200)throw new IOException();try(BufferedReader reader=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){StringBuilder result=new StringBuilder();String line;while((line=reader.readLine())!=null){if(result.length()+line.length()>200000)throw new IOException();result.append(line);}new JSONObject(result.toString());reply(id,true,result.toString());}}catch(Exception e){reply(id,false,"AI service unavailable");}finally{if(c!=null)c.disconnect();}});}
 }
}
