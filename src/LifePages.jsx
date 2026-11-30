import React,{useState,useEffect} from "react";
import {Mic,Heart,Stethoscope,CalendarDays,HandHeart,UsersRound,Phone,Volume2,AlarmClock,Leaf,Check,Plus,Trash2,MapPin} from "lucide-react";
import {Modal} from "./ui";
import {day,rows,fmt} from "./model";
import {list,append,update,localStamp,voiceProposals,voiceExamples,applyVoice,planOverlap,validVital,validPlan} from "./life";

const label = (ctx, hi, en) => ctx.t(hi,en);
const whenText = value => new Date(value).toLocaleString([], {dateStyle:"medium",timeStyle:"short"});
const messages = (phone, text="") => "https://wa.me/"+phone.replace(/^\+/,"")+(text?"?text="+encodeURIComponent(text):"");
function external(url) {
  if(window.YaadAndroid) window.YaadAndroid.openLink(url);
  else if(url.startsWith("tel:")) location.href=url;
  else window.open(url,"_blank","noopener,noreferrer");
}
const dial = phone => external("tel:"+phone);
const newPlan = (ctx,category="task",text="")=>({text,when:localStamp(ctx.now),category});
const demoPeople = [
  {name:"Meena",detail:"Morning walks · Hindi"},{name:"Sunita",detail:"Gardening · Marathi"}
];
const demoGroups = [{name:"Park walking group",detail:"Morning · Outdoors"},{name:"Reading circle",detail:"Afternoon · Indoors"}];

function EntryList({items,children}) {
  return items.length>0 && <ul className="life-list">{[...items].reverse().map(item=><li key={item.id}>{children(item)}</li>)}</ul>;
}
function Card({title,icon:Icon,children}) {
  return <section className="life-card"><h2>{Icon&&<Icon size={23}/>} {title}</h2>{children}</section>;
}
function NoteForm({ctx,kind,title,items,read=false}) {
  const [text,set]=useState("");
  return <Card title={title} icon={Heart}><form onSubmit={e=>{e.preventDefault();if(text.trim()){ctx.addLife(kind,{text:text.trim()});set("")}}}>
    <label>{label(ctx,"अपनी बात लिखें","Your notes")}<textarea required value={text} onChange={e=>set(e.target.value)}/></label>
    <div className="buttons"><button type="button" onClick={()=>ctx.listen(set)}><Mic/>{label(ctx,"बोलें","Speak")}</button><button className="primary" disabled={!text.trim()}><Check/>{label(ctx,"सहेजें","Save")}</button></div>
  </form><EntryList items={items}>{n=><><small>{whenText(n.at)}</small><p>{n.text}</p>{read&&<button onClick={()=>ctx.speak(n.text)}><Volume2/>{label(ctx,"सुनें","Read aloud")}</button>}</>}</EntryList></Card>;
}
function VitalFields({ctx,value,change}) {
  return <div className="fields"><label>{label(ctx,"रक्तचाप","Blood pressure")}<input inputMode="text" placeholder="130/85" value={value.bp} onChange={e=>change({bp:e.target.value})}/></label>
    <label>{label(ctx,"नाड़ी","Pulse")}<input inputMode="numeric" placeholder="78" value={value.pulse} onChange={e=>change({pulse:e.target.value})}/></label></div>;
}
function Vitals({ctx}) {
  const [value,V]=useState({bp:"",pulse:""});
  return <Card title={label(ctx,"रक्तचाप और नाड़ी","BP and pulse")} icon={Heart}>
    <form onSubmit={e=>{e.preventDefault();if(validVital(value)){ctx.addLife("vitals",value);V({bp:"",pulse:""})}}}>
      <VitalFields ctx={ctx} value={value} change={p=>V({...value,...p})}/>
      <button className="primary" disabled={!validVital(value)}><Check/>{label(ctx,"रीडिंग सहेजें","Save reading")}</button>
    </form><EntryList items={list(ctx.db,"vitals")}>{v=><><small>{whenText(v.at)}</small><p>{[v.bp&&"BP "+v.bp+" mmHg",v.pulse&&"Pulse "+v.pulse+" bpm"].filter(Boolean).join(" · ")}</p></>}</EntryList>
  </Card>;
}
function Doctor({ctx}) {
  const [name,N]=useState(ctx.db.settings.doctorName||""),[phone,P]=useState(ctx.db.settings.doctorPhone||""),[url,U]=useState(ctx.db.settings.bookingURL||"");
  const [report,R]=useState(null),[saved,S]=useState(false);
  const number=phone.replace(/[\s()-]/g,"");
  const valid=/^\+?\d{10,15}$/.test(number);
  const international=number.length===10?"+91"+number:number;
  const doctor=ctx.db.settings.doctorPhone;
  const symptoms=list(ctx.db,"symptoms");
  const includeSummary=()=>R(symptoms.slice(-10).map(n=>whenText(n.at)+" — "+n.text).join("\n"));
  return <Card title={label(ctx,"डॉक्टर से जुड़ें","Doctor Connect")} icon={Stethoscope}>
    <form onSubmit={e=>{e.preventDefault();if(valid){ctx.settings({doctorName:name.trim(),doctorPhone:international,bookingURL:url.trim()});S(true)}}}>
      <label>{label(ctx,"डॉक्टर का नाम","Doctor’s name")}<input value={name} onChange={e=>N(e.target.value)}/></label>
      <label>{label(ctx,"फ़ोन नंबर","Phone number")}<input type="tel" required value={phone} onChange={e=>P(e.target.value)}/></label>
      <label>{label(ctx,"क्लिनिक की बुकिंग लिंक","Clinic booking link (optional)")}<input type="url" placeholder="https://" value={url} onChange={e=>U(e.target.value)}/></label>
      <button disabled={!valid||(url.trim()&&!url.trim().startsWith("https://"))}>{label(ctx,"संपर्क सहेजें","Save doctor")}</button>{saved&&<span role="status"> ✓</span>}
    </form>
    <div className="buttons life-actions">
      <button disabled={!doctor} onClick={()=>dial(doctor)}><Phone/>{label(ctx,"डॉक्टर को कॉल करें","Call doctor")}</button>
      <button disabled={!symptoms.length} onClick={includeSummary}>{label(ctx,"रिपोर्ट जाँचें","Review symptom summary")}</button>
      {ctx.db.settings.bookingURL&&<button onClick={()=>external(ctx.db.settings.bookingURL)}>{label(ctx,"क्लिनिक में बुक करें","Book with clinic")}</button>}
      <button onClick={()=>ctx.open("planner",newPlan(ctx,"appointment",ctx.db.settings.doctorName||""))}><CalendarDays/>{label(ctx,"मुलाक़ात जोड़ें","Plan an appointment")}</button>
    </div>
    {report!==null&&<section className="life-inset"><label>{label(ctx,"भेजने से पहले जाँचें","Review before sharing")}<textarea value={report} onChange={e=>R(e.target.value)} /></label>
      <div className="buttons"><button onClick={()=>ctx.speak(report)} disabled={!report.trim()}><Volume2/>{label(ctx,"सुनें","Read aloud")}</button>
      <button onClick={()=>external(messages(doctor,report))} disabled={!doctor||!report.trim()}>{label(ctx,"WhatsApp पर भेजें","Open WhatsApp to share")}</button></div></section>}
    <small>{label(ctx,"मुलाक़ात प्लान में जोड़ने से क्लिनिक की पुष्टि नहीं होती।","A planner entry is a personal reminder. Booking confirmation comes from the clinic.")}</small>
  </Card>;
}
export function Health({ctx,medicineCount,add}) {
  return <div className="life-grid"><Card title={label(ctx,"दवाइयाँ","Medicines")} icon={Heart}>
    <p>{medicineCount} {label(ctx,"दवाइयाँ","medicines")}</p>
    <div className="buttons"><button className="primary" onClick={add}><Plus/>{label(ctx,"पर्ची जोड़ें","Add prescription")}</button><button onClick={()=>ctx.go("meds")}>{label(ctx,"दवाइयाँ देखें","View medicines")}</button></div>
    <EntryList items={list(ctx.db,"prescriptions")}>{r=><details><summary>{r.written||r.date} · Prescription record</summary>{r.medicines.map((m,i)=><p key={i}><strong>{m.name}</strong> {m.dose}<br/>{m.directions}</p>)}</details>}</EntryList>
  </Card><Vitals ctx={ctx}/><NoteForm ctx={ctx} kind="wellness" title={label(ctx,"आज कैसा महसूस हुआ?","Daily wellness check-in")} items={list(ctx.db,"wellness")}/>
    <NoteForm ctx={ctx} kind="symptoms" title={label(ctx,"लक्षण डायरी","Symptom diary")} items={list(ctx.db,"symptoms")} read/><Doctor ctx={ctx}/></div>;
}
function PlanFields({ctx,value,change}) {
  const overlap=planOverlap(ctx.db,value);
  return <>{overlap&&<p role="status">{label(ctx,"इस समय पहले से तय है","Also scheduled at this time")}: {overlap}</p>}<label>{label(ctx,"क्या करना है?","What is it?")}<input required value={value.text} onChange={e=>change({text:e.target.value})}/></label>
    <label>{label(ctx,"तारीख़ और समय","Date and time")}<input type="datetime-local" required value={value.when} onChange={e=>change({when:e.target.value})}/></label>
    <label>{label(ctx,"किस तरह का काम?","Type")}<select value={value.category} onChange={e=>change({category:e.target.value})}>
      <option value="task">{label(ctx,"काम","Task")}</option><option value="appointment">{label(ctx,"मुलाक़ात","Appointment")}</option><option value="activity">{label(ctx,"गतिविधि","Activity")}</option>
    </select></label></>;
}
export function Planner({ctx,initial}) {
  const [value,V]=useState(initial||newPlan(ctx));
  return <Modal title={label(ctx,"मेरा प्लान","My planner")} close={ctx.close}>
    <form onSubmit={e=>{e.preventDefault();if(!validPlan(value))return;
      if(value.id)ctx.commit(d=>update(d,"plan",value.id,{...value,notified:false}));else ctx.addLife("plan",value);
      ctx.close();
    }}>
      <PlanFields ctx={ctx} value={value} change={p=>V({...value,...p})}/>
      <button type="button" onClick={()=>ctx.listen(text=>{
        const plan=voiceProposals(text,ctx.db,ctx.date).find(a=>a.type==="plan");
        V({...value,text,when:plan?.when||value.when,category:plan?.category||value.category});
      })}><Mic/>{label(ctx,"बोलें","Speak")}</button>
      <button className="primary wide" disabled={!validPlan(value)}><Check/>{label(ctx,"प्लान सहेजें","Save plan")}</button>
      <small role="status">{ctx.voice}</small>
    </form>
  </Modal>;
}
const sessions = {
  yoga: [
    ["बिना पहियों वाली मज़बूत कुर्सी पर बैठें। दोनों पैर ज़मीन पर रखें।","Sit on a stable chair without wheels. Rest both feet on the floor."],
    ["कंधे ढीले छोड़ें। एड़ियाँ धीरे उठाएँ और वापस रखें।","Relax your shoulders. Slowly lift your heels and lower them."],
    ["आराम से बैठें और सामान्य साँस लें।","Rest comfortably and breathe normally."]
  ],
  meditation: [
    ["आराम से बैठें। साँस जैसे आ रही है, बस ध्यान दें।","Sit comfortably. Notice your normal breathing."],
    ["ध्यान भटके तो धीरे से फिर साँस पर ध्यान लाएँ।","When your mind wanders, gently return your attention to your breathing."],
    ["आसपास की आवाज़ें सुनें। जब तैयार हों, अपना दिन जारी रखें।","Notice the sounds around you. Continue your day when you are ready."]
  ]
};
export function Session({ctx,kind}) {
  const [step,S]=useState(0),[seconds,T]=useState(30),[run,R]=useState(false);
  const steps=sessions[kind], content=label(ctx,...steps[step]);
  useEffect(()=>{if(!run)return;const id=setInterval(()=>T(x=>Math.max(0,x-1)),1000);return()=>clearInterval(id)},[run]);
  useEffect(()=>{if(seconds===0)R(false)},[seconds]);
  return <Modal title={kind==="yoga"?label(ctx,"कुर्सी योग","Chair yoga"):label(ctx,"ध्यान","Guided meditation")} close={ctx.close}>
    <p>{content}</p><p aria-live="polite">{seconds}s</p>
    <div className="buttons"><button onClick={()=>{R(!run);if(!run)ctx.speak(content)}} disabled={!seconds}>{run?label(ctx,"रुकें","Pause"):label(ctx,"शुरू करें","Start")}</button>
    <button className="primary" onClick={()=>{if(step+1===steps.length){ctx.addLife("sessions",{text:kind});ctx.close()}else{S(step+1);T(30);R(false)}}}>{step+1===steps.length?label(ctx,"पूरा करें","Finish"):label(ctx,"अगला","Next")}</button></div>
  </Modal>;
}
export function TodayLife({ctx}) {
  const plans=list(ctx.db,"plan").filter(p=>!p.done && !p.cancelled).sort((a,b)=>a.when.localeCompare(b.when));
  return <div className="life-grid"><Card title={label(ctx,"मेरा प्लान","My planner")} icon={CalendarDays}>
    <button onClick={()=>ctx.open("planner")}><Plus/>{label(ctx,"काम या मुलाक़ात जोड़ें","Add a task or appointment")}</button>
      {!plans.length&&<p>{label(ctx,"अभी कोई काम तय नहीं है।","Nothing planned yet.")}</p>}
    <ul className="life-list">{plans.map(p=><li key={p.id}><strong>{p.text}</strong><p>{whenText(p.when)}</p><div className="buttons">
      <button onClick={()=>ctx.open("planner",p)}>{label(ctx,"बदलें","Edit")}</button><button onClick={()=>ctx.commit(d=>update(d,"plan",p.id,{done:true}))}><Check/>{label(ctx,"पूरा हुआ","Done")}</button>
      <button onClick={()=>ctx.commit(d=>update(d,"plan",p.id,{cancelled:true}))}>{label(ctx,"रद्द करें","Cancel")}</button></div></li>)}</ul>
  </Card><Card title={label(ctx,"अपने लिए समय","Time for yourself")} icon={Leaf}>
    <div className="buttons"><button disabled={!!ctx.db.settings.pauseMovement} onClick={()=>ctx.open("session","yoga")}>{label(ctx,"कुर्सी योग","Gentle chair yoga")}</button><button onClick={()=>ctx.open("session","meditation")}>{label(ctx,"ध्यान","Guided meditation")}</button></div>
    <label><input type="checkbox" checked={!!ctx.db.settings.pauseMovement} onChange={e=>ctx.settings({pauseMovement:e.target.checked})}/>{label(ctx,"डॉक्टर की सलाह पर शारीरिक गतिविधियाँ रोकें","Pause movement sessions on my clinician’s advice")}</label>
  </Card></div>;
}

export function Connect({ctx}) {
  const [interests,I]=useState(ctx.db.settings.interests||"");
  const searches=interests.toLowerCase().split(/[,\s]+/).filter(Boolean);
  const rank=x=>searches.some(s=>(x.name+" "+x.detail).toLowerCase().includes(s))?0:1;
  const blocked=ctx.db.settings.blockedProfiles||[];
  const people=demoPeople.filter(p=>!blocked.includes(p.name)).sort((a,b)=>rank(a)-rank(b));
  const joined=list(ctx.db,"connections");
  function request(item,type){ctx.addLife("connections",{name:item.name,category:type,status:"requested"})}
  return <div className="life-grid"><Card title={label(ctx,"मेरी रुचियाँ","My interests")} icon={Heart}>
    <label>{label(ctx,"आपको क्या पसंद है?","What do you enjoy?")}<input value={interests} onChange={e=>I(e.target.value)}/></label>
    <div className="buttons"><button onClick={()=>ctx.listen(I)}><Mic/>{label(ctx,"बोलें","Speak")}</button><button onClick={()=>ctx.settings({interests})}>{label(ctx,"सहेजें","Save interests")}</button></div>
  </Card>
  {[[demoGroups,"group",label(ctx,"समूह और गतिविधियाँ","Groups and activities")],[people,"person",label(ctx,"साथी खोजें","Find a companion")]].map(([items,type,title])=><Card key={type} title={title} icon={UsersRound}>
    <small>{label(ctx,"डेमो · उदाहरण प्रोफ़ाइल","Demo · Sample listings")}</small>
    <ul className="life-list">{items.map(item=>{const r=joined.find(c=>c.name===item.name);return <li key={item.name}><strong>{item.name}</strong><p>{item.detail}</p>
      {r?.status==="accepted"?<button onClick={()=>ctx.open("planner",newPlan(ctx,"activity",item.name))}>{label(ctx,"प्लान में जोड़ें","Add to planner")}</button>:
      r?<button onClick={()=>ctx.commit(d=>update(d,"connections",r.id,{status:"accepted"}))}>{label(ctx,"डेमो स्वीकृति दिखाएँ","Simulate acceptance")}</button>:
      <button onClick={()=>request(item,type)}>{type==="group"?label(ctx,"जुड़ने का डेमो अनुरोध","Demo join request"):label(ctx,"साथी के लिए डेमो अनुरोध","Demo connection request")}</button>}
      {type==="person"&&<details><summary>{label(ctx,"प्रोफ़ाइल विकल्प","Profile options")}</summary>
        <button onClick={()=>ctx.settings({blockedProfiles:[...blocked,item.name]})}>{label(ctx,"इस डेमो प्रोफ़ाइल को ब्लॉक करें","Block this demo profile")}</button></details>}
    </li>})}</ul>
  </Card>)}</div>;
}

export function Care({ctx}) {
  const [text,T]=useState(""),[category,C]=useState("help"),[contact,N]=useState(ctx.db.settings.contact||"");
  const digits=contact.replace(/\D/g,"");
  const phone=ctx.db.settings.contact;
  const [loc,L]=useState(null),[status,S]=useState("");
  const getLocation=async()=>{
    S(label(ctx,"स्थान खोज रहे हैं…","Finding your location…"));L(null);
    try {
      const p=window.YaadAndroid?JSON.parse(await window.yaadNative("location")):await new Promise((ok,bad)=>navigator.geolocation.getCurrentPosition(p=>ok(p.coords),bad,{timeout:10000}));
      L("https://www.google.com/maps?q="+p.latitude+","+p.longitude);S("");
    } catch {S(label(ctx,"स्थान नहीं मिला। फ़ोन की अनुमति जाँचें।","Location unavailable. Check phone permissions."))}
  };
  return <div className="life-grid"><Card title={label(ctx,"आपातकालीन मदद","Emergency help")} icon={Phone}>
    <div className="buttons"><button className="life-sos" onClick={()=>dial("112")}><Phone/>{label(ctx,"112 डायल करें","Dial 112 · India")}</button>
      <button disabled={!phone} onClick={()=>dial("+"+phone)}>{label(ctx,"परिवार को कॉल करें","Call trusted contact")}</button></div>
    <small>{label(ctx,"कॉल फ़ोन के डायलर में खुलेगी। सहायता ऑपरेटर से माँगें।","The phone dialer opens. Request medical assistance from the operator.")}</small>
  </Card><Card title={label(ctx,"विश्वसनीय संपर्क","Trusted contact")} icon={UsersRound}>
    <form onSubmit={e=>{e.preventDefault();ctx.settings({contact:digits.length===10?"91"+digits:digits})}}>
      <label>{label(ctx,"WhatsApp नंबर","WhatsApp number")}<input type="tel" value={contact} onChange={e=>N(e.target.value)}/></label>
      <button disabled={digits.length>15||(digits.length>0&&digits.length<10)}>{label(ctx,"संपर्क सहेजें","Save contact")}</button>
    </form><div className="life-actions"><button onClick={()=>ctx.go("family")}>{label(ctx,"परिवार का डैशबोर्ड","Family dashboard")}</button><p><small>{label(ctx,"यह डैशबोर्ड इसी फ़ोन पर है।","The dashboard is on this device.")}</small></p></div>
  </Card><Card title={label(ctx,"सहायता अनुरोध","Refill and help requests")} icon={HandHeart}>
    <form onSubmit={e=>{e.preventDefault();if(text.trim()){ctx.addLife("help",{text:text.trim(),category});T("")}}}>
      <label>{label(ctx,"मदद का प्रकार","Request type")}<select value={category} onChange={e=>C(e.target.value)}><option value="help">{label(ctx,"मदद","Help")}</option><option value="refill">{label(ctx,"रिफ़िल","Refill")}</option></select></label>
      <label>{label(ctx,"क्या चाहिए?","What do you need?")}<input value={text} onChange={e=>T(e.target.value)}/></label>
      <div className="buttons"><button type="button" onClick={()=>ctx.listen(T)}><Mic/>{label(ctx,"बोलें","Speak")}</button><button className="primary" disabled={!text.trim()}>{label(ctx,"अनुरोध सहेजें","Save request")}</button></div>
    </form>
    <EntryList items={list(ctx.db,"help")}>{r=><><strong>{r.text}</strong><p>{r.done?label(ctx,"पूरी हुई","Resolved"):r.accepted?label(ctx,"परिवार ने स्वीकार किया","Accepted by family"):label(ctx,"खुला अनुरोध","Open request")}</p>
      {!r.done&&<div className="buttons"><button disabled={!phone} onClick={()=>external(messages(phone,r.text))}>WhatsApp</button>
      <button onClick={()=>ctx.commit(d=>update(d,"help",r.id,{done:true}))}><Check/>{label(ctx,"समाधान हुआ","Mark resolved")}</button></div>}</>}</EntryList>
  </Card><Card title={label(ctx,"स्थान साझा करें","Share location")} icon={MapPin}>
    <button disabled={!phone} onClick={getLocation}>{label(ctx,"एक बार का स्थान देखें","Preview current location")}</button>
    {status&&<p role="status">{status}</p>}
    {loc&&<div className="life-inset"><p>{label(ctx,"वर्तमान स्थान भेजें?","Share this location with your trusted contact?")}</p><div className="buttons"><button onClick={()=>external(messages(phone,loc))}>{label(ctx,"WhatsApp खोलें","Open WhatsApp")}</button><button onClick={()=>L(null)}>{label(ctx,"रद्द करें","Cancel")}</button></div></div>}
    <p>{label(ctx,"लाइव स्थान साझा करने के लिए WhatsApp में Location चुनें। वहीं से साझा करना बंद करें।","For live sharing, open the chat and choose Location → Share live location. You can stop sharing in that chat.")}</p>
    <button disabled={!phone} onClick={()=>external(messages(phone))}>{label(ctx,"लाइव स्थान के लिए चैट खोलें","Open chat for live location")}</button>
  </Card></div>;
}

export function FamilyRequests({ctx}) {
  const requests=list(ctx.db,"help").filter(r=>!r.done);
  if(!requests.length)return null;
  return <Card title={label(ctx,"सहायता के अनुरोध","Help requests")} icon={HandHeart}>
    <EntryList items={requests}>{r=><><strong>{r.text}</strong>
      {r.accepted?<p>{label(ctx,"स्वीकार किया गया","Accepted")}</p>:
        <button onClick={()=>ctx.commit(d=>update(d,"help",r.id,{accepted:true}))}>{label(ctx,"ज़िम्मेदारी लें","I’ll handle this")}</button>}</>}</EntryList>
  </Card>;
}

export function VoiceReview({ctx,auto}) {
  const [text,T]=useState(""),[actions,A]=useState(null);
  const onText=value=>{T(value);A(voiceProposals(value,ctx.db,ctx.date))};
  useEffect(()=>{if(auto)ctx.listen(onText)},[]);
  const change=(i,p)=>A(actions.map((a,n)=>i===n?{...a,...p}:a));
  const names={companion:label(ctx,"साथी खोजें","Find a companion"),vitals:label(ctx,"रक्तचाप / नाड़ी","BP and pulse"),symptoms:label(ctx,"लक्षण","Symptom note"),wellness:label(ctx,"हालचाल","Wellness"),help:label(ctx,"मदद","Help or refill"),plan:label(ctx,"प्लान","Planner"),sos:"SOS",stock:label(ctx,"बची गोलियाँ","Stock count"),taken:label(ctx,"दवा ले ली","Dose taken"),skip:label(ctx,"खुराक छोड़ी","Skip dose"),snooze:label(ctx,"10 मिनट बाद","Snooze dose")};
  const medicineAction=a=>["stock","taken","skip","snooze"].includes(a.type);
  const scheduled=rows(ctx.db,ctx.date);
  const valid=a=>a.type==="vitals"?validVital(a):a.type==="plan"?validPlan(a)&&(!a.moving||!!a.id):medicineAction(a)?
    ctx.db.medicines.some(m=>m.id===a.medicineId)&&(a.type==="stock"?/^\d+$/.test(a.text)&&Number.isSafeInteger(+a.text):scheduled.some(r=>r.m.id===a.medicineId&&r.time===a.time)):a.text.trim();
  return <Modal title={label(ctx,"बोलकर बताएं","Tell Dawai Dost")} close={ctx.close}>
    <label>{label(ctx,"एक साथ कई बातें बताएं","Tell us several things at once")}<textarea value={text} onChange={e=>{T(e.target.value);A(null)}} placeholder={voiceExamples[ctx.lang]}/></label>
    <div className="buttons"><button onClick={()=>ctx.listen(onText)}><Mic/>{label(ctx,"बोलें","Speak")}</button><button className="primary" disabled={!text.trim()} onClick={()=>onText(text)}>{label(ctx,"काम जाँचें","Review actions")}</button><button onClick={()=>onText(voiceExamples[ctx.lang])}>{label(ctx,"डेमो वाक्य आज़माएँ","Try demo sentence")}</button></div>
    <p role="status">{ctx.voice}</p>
    {actions&&(!actions.length?<p>{label(ctx,"कोई काम नहीं मिला। उदाहरण आज़माएँ या संबंधित स्क्रीन पर जाएँ।","Try the example or enter the details on the relevant screen.")}</p>:<>
      {actions.map((a,i)=><section key={i} className="life-inset"><div className="life-between"><strong>{names[a.type]}</strong><button aria-label="Remove action" onClick={()=>A(actions.filter((_,n)=>i!==n))}><Trash2/></button></div>
        {a.moving && <label>{label(ctx,"किस प्लान का समय बदलें?","Which plan should move?")}<select value={a.id||""} onChange={e=>change(i,{id:e.target.value})}><option value="">—</option>{list(ctx.db,"plan").filter(p=>!p.done&&!p.cancelled).map(p=><option key={p.id} value={p.id}>{p.text}</option>)}</select></label>}
        {a.type==="vitals"?<VitalFields ctx={ctx} value={a} change={p=>change(i,p)}/>:a.type==="plan"?<PlanFields ctx={ctx} value={a} change={p=>change(i,p)}/>:a.type==="sos"?
          <button className="life-sos" onClick={()=>dial("112")}><Phone/>{label(ctx,"112 डायल करें","Dial 112")}</button>:<>
          {medicineAction(a)&&<label>{label(ctx,"दवा","Medicine")}<select value={a.medicineId||""} onChange={e=>change(i,{medicineId:e.target.value,time:""})}><option value="">—</option>{ctx.db.medicines.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
          {medicineAction(a)&&a.type!=="stock"?<label>{label(ctx,"समय","Time")}<select value={a.time||""} onChange={e=>change(i,{time:e.target.value})}><option value="">—</option>{scheduled.filter(r=>r.m.id===a.medicineId).map(r=><option key={r.id} value={r.time}>{fmt(r.time)}</option>)}</select></label>:
            <input aria-label={names[a.type]} inputMode={a.type==="stock"?"numeric":"text"} value={a.text||""} onChange={e=>change(i,{text:e.target.value})}/>}</>}
      </section>)}
      <button className="primary wide" disabled={!actions.some(a=>a.type!=="sos")||actions.some(a=>!valid(a))} onClick={()=>{ctx.commit(d=>applyVoice(d,actions,ctx.date,ctx.now));if(actions.some(a=>a.type==="companion"))ctx.go("connect");else ctx.close();ctx.speak(label(ctx,"काम की पुष्टि हुई।","Actions confirmed."))}}><Check/>{label(ctx,"चुने हुए काम सहेजें","Confirm selected actions")}</button>
    </>)}
    <button onClick={()=>ctx.open("medicineActions")}>{label(ctx,"दवा की आवाज़ वाली एंट्री","Medicine voice tools")}</button>
  </Modal>;
}
