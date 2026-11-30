import { day, rows, record, fallbackActions, uid } from "./model";

export const list = (db, kind) => db.life?.[kind] || [];
export const append = (db, kind, values) => ({
  ...db, life: { ...db.life, [kind]: [...list(db, kind), { ...values, id: uid() }] }
});
export const update = (db, kind, id, patch) => ({
  ...db, life: { ...db.life, [kind]: list(db, kind).map(item => item.id === id ? { ...item, ...patch } : item) }
});
export const localStamp = now => day(now) + "T" + new Date(now).toTimeString().slice(0,5);
export const validPlan = a => a.text.trim() && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(a.when) && Number.isFinite(Date.parse(a.when));
export function planOverlap(db, plan) {
  if (!validPlan(plan)) return "";
  const other=list(db,"plan").find(p=>p.id!==plan.id && !p.done && !p.cancelled && p.when===plan.when);
  if(other) return other.text;
  const [date,time]=plan.when.split("T");
  return rows(db,date).find(r=>r.time===time)?.m.name || "";
}
export const validVital = a => {
  const digits = v => /^\d{1,3}$/.test(v) && Number(v)>0;
  return Boolean((a.bp || a.pulse) && (!a.bp || (a.bp.split("/").length===2 && a.bp.split("/").every(digits))) && (!a.pulse || digits(a.pulse)));
};
export const voiceExamples = {
  hi: "BP 130/85, pulse 78, सुबह चक्कर आया, दवा का रिफ़िल चाहिए, कल 10:00 डॉक्टर",
  en: "BP 130/85, pulse 78, log symptom felt dizzy, refill medicine, doctor appointment tomorrow at 10:00",
  mr: "BP 130/85, pulse 78, सकाळी चक्कर आली, औषध रिफिल, उद्या 10:00 डॉक्टर",
  ta: "BP 130/85, pulse 78, தலைசுற்றல், மருந்து மீண்டும் வாங்க, நாளை 10:00 மருத்துவர்"
};

export function voiceProposals(input, db, date) {
  const words = input.replace(/[०-९௦-௯]/g, n => String(n.charCodeAt(0) % 16 - 6));
  const vital = {type:"vitals", bp:"", pulse:""};
  const actions=[];
  for (const raw of words.split(/[,;।\n]|\s+(?:and|और|आणि|மற்றும்)\s+/i)) {
    const text=raw.trim();
    if (!text) continue;
    const bp = text.match(/\b(\d{1,3})\s*(?:\/|over|बटा|बटे)\s*(\d{1,3})\b/);
    const pulse = text.match(/(?:pulse|heart rate|पल्स|नाड़ी|नाडी|துடிப்பு)\D{0,15}(\d{1,3})/i);
    if (bp) vital.bp=bp[1]+"/"+bp[2];
    if (pulse) vital.pulse=pulse[1];
    if (/\bsos\b|call emergency|ambulance|एम्बुलेंस|आपातकाल|ஆம்புலன்ஸ்/i.test(text)) actions.push({type:"sos",text});
    else if (/running low|almost out|running out|refill|दवा.*(?:खत्म|ख़त्म)|रिफ[़ि]|रिफिल|दवा.*खत्म|மீண்டும் வாங்க|गोलि.*मंग/i.test(text)) actions.push({type:"help",text,category:"refill"});
    else if (/ask.*(?:family|son|daughter)|need help|मदद चाहिए|मदत हवी|உதவி வேண்டும்/i.test(text)) actions.push({type:"help",text,category:"help"});
    else if (/companion|walking partner|साथी|किसी.*साथ.*(?:पार्क|चल|टहल)|walk with someone|நடைத் துணை/i.test(text)) actions.push({type:"companion",text});
    else if (/remind|plan|appointment|doctor|reschedule|डॉक्टर|याद दिला|मुलाकात|மருத்துவர்|நினைவூட்ட/i.test(text) && !/share|report|रिपोर्ट/i.test(text)) {
      const explicit = text.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/);
      const clock = explicit?.[0] || text.match(/\b(1[0-2]|[1-9])\s*(?=am\b|pm\b|बजे)/i)?.[1];
      let time="";
      if(clock){
        const [h,m="00"]=clock.split(":");let hour=Number(h);
        if(hour<=12 && /pm\b|शाम|रात|दोपहर/i.test(text))hour=hour%12+12;
        if(hour===12 && /am\b|सुबह/i.test(text))hour=0;
        time=String(hour).padStart(2,"0")+":"+m;
      }
      const next=new Date(date+"T12:00");next.setDate(next.getDate()+1);
      const on=/tomorrow|कल|उद्या|நாளை/i.test(text)?day(next):date;
      const moving=/reschedule|move my|बदल|खिसका/i.test(text);
      actions.push({type:"plan",text,when:time?on+"T"+time:"",category:/doctor|appointment|डॉक्टर|மருத்துவர்/i.test(text)?"appointment":"task",moving});
    } else if (/kamzori|symptom|dizz|pain|weak|felt|चक्कर|दर्द|कमज़ोरी|कमजोरी|தலைசுற்றல்|வலி/i.test(text)) actions.push({type:"symptoms",text});
    else if (/wellness|check.in|feeling|तबीयत|आरोग्य|நலம்/i.test(text)) actions.push({type:"wellness",text});
  }
  if (vital.bp || vital.pulse) actions.unshift(vital);
  for (const a of fallbackActions(words,db,date)) {
    if (a.type==="note") continue;
    actions.push({...a,text:a.value});
  }
  return actions;
}

export function applyVoice(db, actions, date, now) {
  for (const a of actions.filter(a=>a.type!=="stock")) {
    const row=rows(db,date).find(r=>r.m.id===a.medicineId && r.time===a.time);
    if (a.type==="sos" || a.type==="companion") continue;
    if (a.type==="plan" && a.moving) {
      const existing=list(db,"plan").find(p=>p.id===a.id && !p.done && !p.cancelled);
      if(existing) db=update(db,"plan",existing.id,{when:a.when,notified:false});
      continue;
    }
    if (["taken","skip","snooze"].includes(a.type)) {
      if (row) db=record(db,row,{taken:"taken",skip:"missed",snooze:"snoozed"}[a.type],now);
    } else db=append(db,a.type,{...a,date,at:now});
  }
  for (const a of actions.filter(a=>a.type==="stock")) db={...db,medicines:db.medicines.map(m=>m.id===a.medicineId?{...m,stock:Number(a.text)}:m)};
  return db;
}


