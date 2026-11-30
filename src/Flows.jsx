import { readPhoto, preparePhoto, localDrafts, liquidDrafts } from "./prescriptionReader";
import { sampleInfo } from "./sample";
import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  Camera,
  Keyboard,
  Plus,
  Trash2,
  Volume2,
  Check,
  FileText,
  Pill,
  LoaderCircle,
} from "lucide-react";
import {
  blank,
  draft,
  saveDrafts,
  fmt,
  group,
  active,
  rows,
  fallbackActions,
  record,
  uid,
} from "./model";
import { Modal, gemini, foodUI, slotsUI, disclaimer, finalLine } from "./ui";
const demoRows = [
  ["Calpol (250/5)", "4 mL", "Q6H × 3 d"],
  ["Delcon", "3 mL", "TDS × 5 d"],
  ["Levolin", "3 mL", "TDS × 5 d"],
  ["Meftal-P (100/5)", "3 mL", "SOS"],
];
const demoHash = "50460204f05350113a930f287f9e3e456a9b427d83a81fdc51a361a1eba5c578";

export function Prescription({ ctx, initial }) {
  const { t, lang, close, listen, speak, commit, date, db, voice } = ctx;
  const [items, setItems] = useState(
      initial
        ? [
            {
              ...initial,
              times: db.schedules
                .filter((s) => s.medicineId === initial.id)
                .map((s) => s.time),
            },
          ]
        : [],
    ),
    [text, setText] = useState(""),
    [photo, setPhoto] = useState(null),
    [busy, setBusy] = useState(false),
    [error, err] = useState(""),
    [corrections, setCorrections] = useState({});
  const [demo, setDemo] = useState(false);
  const file = useRef(),
    camera = useRef();
  const [archive, setArchive] = useState(false), [historicalDate, setHistoricalDate] = useState("");
  const offlinePhoto = useRef(null);
  const lastPhoto = useRef(null);
  const sourceField = useRef(null);
  const job = useRef(null), oldScan = useRef(false);
  const [scanned, setScanned] = useState(false), [progress, setProgress] = useState(null);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    const picked = event => {
      if(event.detail === "sample-prescription"){setDemo(true);return;}
      if(oldScan.current){setText("");oldScan.current=false;}
      setScanned(false);
      if (!event.detail) {setPhoto(null);err(t("फ़ोटो नहीं खुली। दूसरी फ़ोटो चुनें।","Could not open photo. Choose another.","दुसरा फोटो निवडा.","வேறு படத்தைத் தேர்ந்தெடுக்கவும்."));return;}
      setPhoto({name:"Prescription.jpg",preview:"data:image/jpeg;base64,"+event.detail,image:{mimeType:"image/jpeg",data:event.detail}});
      err("");
    };
    window.addEventListener("yaad-photo", picked);
    return () => window.removeEventListener("yaad-photo", picked);
  }, [lang]);
  const edit = (i, x) =>
    setItems((ms) => ms.map((m, j) => (j === i ? { ...m, ...x } : m)));
  const summary = (ms) =>
    ms
      .map((m) =>
        [
          m.name,
          m.dose,
          m.times.map(fmt).join(", "),
          foodUI(t, m.food),
          m.days ? m.days + " " + t("दिन", "days", "दिवस", "நாட்கள்") : "",
        ]
          .filter(Boolean)
          .join(", "),
      )
      .join(". ");
  const manual = () => {
    setItems([{ ...blank(), start: date }]);
    err("");
  };
  function review(medicines) {
    const ms = medicines.map(m => ({ ...draft(m), directions:m.directions||"", start: date }));
    setItems(ms);
    speak(summary(ms));
  }
  async function rotatePhoto() {
    if(!photo || busy) return;
    setBusy(true);
    try {
      const image=new Image(); image.src=photo.preview; await image.decode();
      const c=document.createElement("canvas"); c.width=image.height; c.height=image.width;
      const g=c.getContext("2d"); g.translate(c.width,0); g.rotate(Math.PI/2); g.drawImage(image,0,0);
      const preview=c.toDataURL("image/jpeg",.92);
      setPhoto({...photo,preview,image:{mimeType:"image/jpeg",data:preview.split(",")[1]}});
      if(oldScan.current)setText("");
      oldScan.current=false;setScanned(false);err("");
    }catch{err(t("फ़ोटो फिर चुनें","Select the photo again","फोटो पुन्हा निवडा","மீண்டும் தேர்வு செய்யவும்"))}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if (!photo || busy || photo===lastPhoto.current || scanned) return;
    lastPhoto.current=photo;
    extract();
  },[photo,busy,scanned]);
  async function extract(cloud = false) {
    if (busy) return;
    const op = new AbortController();
    job.current = op;
    setBusy(true); err("");
    try {
      if (cloud || (photo && !scanned && db.settings.autoVision && offlinePhoto.current !== photo)) {
        const r = await gemini("extract", lang, { text, image: photo?.image });
        if (op.signal.aborted) return;
        if (!Array.isArray(r.medicines) || !r.medicines.some(m=>typeof m?.name==="string" && m.name.trim())) throw Error();
        setArchive(r.medicines.some(m=>!m?.times?.length));
        review(r.medicines.filter(m=>typeof m?.name==="string" && m.name.trim()));
      } else if (photo && !scanned) {
        setProgress(0);
        const result = await readPhoto(photo.preview, lang, setProgress, op.signal);
        if (op.signal.aborted) return;
        const recognized = result.text.trim();
        if (recognized.length < 3 || !/[\p{L}]{2}/u.test(recognized)) throw Error();
        setText(previous => [previous.trim(), recognized].filter(Boolean).join("\n"));
        const printed=localDrafts(recognized);
        const liquids=liquidDrafts(recognized);
        const liquidLines = new Set(liquids.map(m=>m.directions));
        const otherText = recognized.split(/\r?\n/).filter(l=>!liquidLines.has(l.trim())).join("\n");
        const found = liquids.length ? [...liquids,...localDrafts(otherText)] : printed;
        setArchive(liquids.length>0 || !printed.length || found.some(m=>!m.times?.length));
        review(found.length?found:[{name:"",dose:"",directions:recognized}]);
        setScanned(true); oldScan.current=true;requestAnimationFrame(()=>sourceField.current?.scrollIntoView({block:"center"}));
        if(liquids.length || result.confidence<55)err(t("कुछ अक्षर अस्पष्ट हैं। दवा का नाम और हर संख्या मूल पर्ची से मिलाएँ।","Some characters are unclear. Check each medicine name and number against the photo.","काही अक्षरे अस्पष्ट आहेत. नाव व आकडे तपासा.","சில எழுத்துகள் தெளிவில்லை. பெயர், எண்களைச் சரிபார்க்கவும்."));else err(t("फ़ोटो से मिलाकर नीचे का टेक्स्ट जाँचें। गलत अक्षर और संख्या सुधारें।","Check the text against the photo, especially names and numbers.","फोटोशी मजकूर जुळवा. नाव आणि अंक तपासा.","படத்துடன் உரையை ஒப்பிட்டு பெயர், எண்களைச் சரிபார்க்கவும்."));
      } else {
        const candidates = localDrafts(text);
        review(candidates.length ? candidates : [{}]);
        if (!candidates.length) err(t("दवा का विवरण साफ़ नहीं मिला। मूल टेक्स्ट देखकर कार्ड भरें।","Details unclear. Fill the card using the original text.","मूळ मजकूर पाहून कार्ड भरा.","அசல் உரையைப் பார்த்து விவரங்களை நிரப்பவும்."));
      }
    } catch {
      if (!op.signal.aborted && !cloud && db.settings.autoVision && photo && offlinePhoto.current !== photo){offlinePhoto.current=photo;lastPhoto.current=null; err(t("ऑफ़लाइन रीडर पर जा रहे हैं","Using offline reader","ऑफलाइन वाचत आहे","சாதனத்தில் படிக்கிறது"));}
      else if (!op.signal.aborted) err(cloud
        ? t("Gemini सर्वर उपलब्ध नहीं है या पर्ची पढ़ नहीं पाया। फ़ोन पर पढ़ें या टेक्स्ट भरें।","Gemini could not read this prescription. Use the on-device reader or type the text.","Gemini उपलब्ध नाही. फोनवर वाचा किंवा लिहा.","Gemini கிடைக்கவில்லை. சாதனத்தில் படிக்கவும் அல்லது எழுதவும்.")
        : t("लिखावट साफ़ नहीं पढ़ी गई। एक पन्ने की सीधी, रोशनी में फ़ोटो लें, या दवा का नाम लिखें।","Text unclear. Retake one page in good light, or type the medicine details.","मजकूर अस्पष्ट आहे. उजेडात एका पानाचा फोटो घ्या किंवा तपशील लिहा.","எழுத்து தெளிவில்லை. வெளிச்சத்தில் ஒரு பக்கத்தைப் படம் எடுக்கவும் அல்லது விவரங்களை எழுதவும்."));
    } finally {
      if (!op.signal.aborted) {setBusy(false);setProgress(null);}
    }
  }
  function cancelReading() {
    job.current?.abort();
    setBusy(false);
    setProgress(null);
    err("");
  }
  async function correct(i, words) {
    if (!words.trim()) return;
    setBusy(true);
    err("");
    try {
      let p;
      try {
        p = (await gemini("correct", lang, { text: words, context: items[i] }))
          .patch;
        if (!p || typeof p !== "object") throw Error();
      } catch {
        const hits = [
          ...words
            .toLowerCase()
            .matchAll(
              /subah|सुबह|morning|raat|रात|night|दोपहर|afternoon|शाम|evening/g,
            ),
        ].map((x) =>
          /subah|सुबह|morning/.test(x[0])
            ? "08:00"
            : /raat|रात|night/.test(x[0])
              ? "21:00"
              : /शाम|evening/.test(x[0])
                ? "18:00"
                : "13:00",
        );
        if (!hits.length || items[i].times.length > 1) throw Error();
        p = { times: [hits.at(-1)] };
      }
      const m = draft(p, items[i]);
      edit(i, m);
      speak(summary([m]));
      setCorrections({ ...corrections, [i]: "" });
    } catch {
      err(
        t(
          "कृपया नीचे बदलाव करें।",
          "Please edit the fields below.",
          "खाली बदल करा.",
          "கீழே திருத்தவும்.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function photoChange(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if(oldScan.current){setText("");oldScan.current=false;}
    setBusy(true); err(""); setPhoto(null); setScanned(false);
    try {
      if (f.size === 265121 && window.crypto?.subtle) {
        const digest = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
        if (hash === demoHash) {setDemo(true);return;}
      }
      setPhoto(await preparePhoto(f));
    }
    catch { err(t("फ़ोटो खुल नहीं पाई। JPG या PNG चुनें या दोबारा फ़ोटो लें।","Cannot open this image. Choose a JPG/PNG or take another photo.","फोटो उघडला नाही. दुसरा फोटो निवडा.","படத்தைத் திறக்க முடியவில்லை. வேறு படத்தைத் தேர்ந்தெடுக்கவும்.")); }
    finally {setBusy(false);}

  }
  function save(e) {
    e.preventDefault();
    if(archive && !initial){
      if(items.some(m=>!m.name.trim())) {err("Check each medicine name.");return;}
      ctx.addLife("prescriptions",{written:historicalDate,medicines:items.map(m=>({name:m.name,dose:m.dose,directions:m.directions})),source:text});
      close();return;
    }
    if (
      items.some(
        (m) =>
          !m.name.trim() ||
          !m.dose.trim() ||
          !m.times.length ||
          m.times.some((v) => !v) ||
          new Set(m.times).size !== m.times.length ||
          (m.timesPerDay && Number(m.timesPerDay) !== m.times.length),
      )
    ) {
      err(
        t(
          "नाम, खुराक और हर खुराक का अलग समय जाँचें।",
          "Check name, dose, and a distinct time for each daily dose.",
          "नाव, मात्रा आणि प्रत्येक वेळ तपासा.",
          "பெயர், அளவு மற்றும் நேரங்களைச் சரிபார்க்கவும்.",
        ),
      );
      return;
    }
    commit((d) => saveDrafts(d, items, date));
    close();
  }
  if (demo) return <Modal title={t("डेमो पर्ची","Demo prescription","प्रात्यक्षिक चिठ्ठी","மாதிரி மருந்துச் சீட்டு")} close={close}>
    <section className="demo-heading"><FileText aria-hidden="true"/><div><strong>{t("पहले से दर्ज उदाहरण","Prepared sample","पूर्वनोंद केलेला नमुना","முன்பதிவு செய்த மாதிரி")}</strong><div>20 Sep 2022</div></div></section>
    <details className="demo-source"><summary>{t("मूल लिखावट देखें","Compare handwriting","मूळ हस्ताक्षर पहा","கையெழுத்தை ஒப்பிடவும்")}</summary><img src="/sample-handwriting.jpg" alt={t("दवा की चार मूल पंक्तियाँ","Four handwritten medicine entries","औषधांच्या चार मूळ ओळी","நான்கு கையெழுத்து மருந்துப் பதிவுகள்")}/></details>
    <div className="demo-list">{demoRows.map(([name,dose,directions])=><article key={name} className="rx-demo-row"><div><strong>{name}</strong><span>{directions}</span></div><b>{dose}</b></article>)}</div>
    <button className="wide" onClick={()=>speak(demoRows.map(row=>row.join(", ")).join(". "))}><Volume2/>{t("पर्ची सुनें","Listen to prescription","चिठ्ठी ऐका","சீட்டைக் கேளுங்கள்")}</button>
    <p>{t("अंतिम पंक्ति का अतिरिक्त हस्तलिखित नोट अस्पष्ट है।","The additional handwritten note on the last line is unclear.","शेवटच्या ओळीतील अतिरिक्त हस्तलिखित नोंद अस्पष्ट आहे.","கடைசி வரியின் கூடுதல் கையெழுத்துக் குறிப்பு தெளிவில்லை.")}</p>
    <button className="primary wide" onClick={close}>{t("पूरा हुआ","Done","पूर्ण","முடிந்தது")}</button>
  </Modal>;
  return (
    <Modal
      title={
        items.length
          ? t(
              "पर्ची जाँचें",
              "Review prescription",
              "चिठ्ठी तपासा",
              "மருந்துச் சீட்டைச் சரிபார்க்கவும்",
            )
          : t(
              "पर्ची जोड़ें",
              "Add prescription",
              "चिठ्ठी जोडा",
              "மருந்துச் சீட்டு சேர்க்கவும்",
            )
      }
      close={close}
    >
      <div className="rx-path" aria-label="Prescription progress">{[t("पर्ची","Prescription","चिठ्ठी","சீட்டு"),t("टेक्स्ट जाँचें","Check text","मजकूर तपासा","உரையைச் சரிபார்"),t("पुष्टि","Confirm","पुष्टी","உறுதி")].map((v,i)=><span key={i} className={i===(items.length?2:scanned?1:0)?"active":""}>{v}</span>)}</div>
      {photo && !scanned && !items.length && (busy ?
        <section className="scan-status"><div role="status"><strong>{t("पर्ची पढ़ रहे हैं…","Reading prescription…","चिठ्ठी वाचत आहे…","சீட்டைப் படிக்கிறது…")}</strong><progress aria-label="Reading progress" max="100" value={progress || undefined}/></div>
        <button onClick={cancelReading}>{t("रोकें","Cancel scan","थांबवा","நிறுத்தவும்")}</button></section> :
        <button className="primary wide" onClick={()=>extract()}><FileText/>{t("फिर से पढ़ें","Retry scan","पुन्हा वाचा","மீண்டும் படிக்கவும்")}</button>)}
      {photo && <details className="rx-preview" open={!items.length && !scanned}><summary>{t("मूल फ़ोटो देखें","View original photo","मूळ फोटो पहा","அசல் படத்தைப் பார்க்கவும்")}</summary><img src={photo.preview} alt={photo.name} style={{maxWidth:"100%",maxHeight:"32vh",objectFit:"contain",margin:"8px auto"}}/>{!items.length&&<button disabled={busy} onClick={rotatePhoto}>↻ {t("फ़ोटो घुमाएँ","Rotate photo","फोटो फिरवा","படத்தைத் திருப்பு")}</button>}{!items.length&&<button disabled={busy} aria-label="Remove photo" onClick={()=>{setPhoto(null);setScanned(false);}}>×</button>}</details>}
      {items.length>0 && text && <details open><summary>{t("मूल टेक्स्ट","Source text","मूळ मजकूर","அசல் உரை")}</summary><p style={{whiteSpace:"pre-wrap"}}>{text}</p></details>}
      {!items.length ? (
        <>
          <button className="wide demo-entry" disabled={busy} onClick={()=>setDemo(true)}><FileText/>{t("डेमो पर्ची खोलें","Open demo prescription","प्रात्यक्षिक चिठ्ठी उघडा","மாதிரி மருந்துச் சீட்டைத் திறக்கவும்")}</button>
          <fieldset disabled={busy} style={{border:0,padding:0,margin:0}}>          <div className="rx-inputs">
            <button onClick={() => listen(setText)}>
              <Mic />
              {t("बोलें", "Speak", "बोला", "பேசவும்")}
            </button>
            <button onClick={() => file.current.click()}>
              <Camera />
              {t("फ़ोटो चुनें", "Add photo", "फोटो निवडा", "படம் சேர்க்கவும்")}
            </button>
            <button onClick={() => camera.current.click()}>
              <Camera />
              {t("फ़ोटो लें", "Take photo", "फोटो काढा", "படம் எடுக்கவும்")}
            </button>
            <input
              hidden
              ref={camera}
              type="file"
              capture="environment"
              accept="image/jpeg,image/webp,image/png"
              onChange={photoChange}
            />
            <input
              hidden
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={photoChange}
            />
          </div>
<label>
            {t(
              "डॉक्टर की पर्ची बोलें या लिखें",
              "Speak or type the prescription",
              "चिठ्ठी बोला किंवा लिहा",
              "மருந்துச் சீட்டைச் சொல்லவும் அல்லது எழுதவும்",
            )}
            <textarea ref={sourceField}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t(
                "दवा का नाम, खुराक और समय…",
                "Medicine name, dose and time…",
                "औषधाचे नाव, मात्रा आणि वेळ…",
                "மருந்தின் பெயர், அளவு, நேரம்…",
              )}
            />
          </label>
          {!photo || scanned ? <>           <button className="primary wide" disabled={busy || (!text.trim() && (!photo || scanned))} onClick={()=>extract()}>
            <FileText/>{photo && !scanned ? t("फ़ोन पर पर्ची पढ़ें","Read photo on this phone","फोनवर चिठ्ठी वाचा","சாதனத்தில் சீட்டைப் படிக்கவும்") : t("विवरण जाँचें","Review details","तपशील तपासा","விவரங்களைச் சரிபார்க்கவும்")}
          </button>
          {busy && <p role="status">{t("पढ़ रहे हैं…","Reading…","वाचत आहे…","படிக்கிறது…")} {progress!==null && progress+"%"}</p>}
</> : null}
          <details><summary>{t("Gemini से पढ़वाएँ","Read with Gemini","Gemini ने वाचा","Gemini மூலம் படிக்கவும்")}</summary>
            <small>{t("इस विकल्प से फ़ोटो और टेक्स्ट आपके Gemini सर्वर को भेजे जाते हैं।","This sends the photo and text to your Gemini server.","यातून फोटो आणि मजकूर Gemini सर्व्हरवर जातो.","இதனால் படமும் உரையும் Gemini சேவையகத்திற்கு அனுப்பப்படும்.")}</small>
            <button type="button" aria-pressed={Boolean(db.settings.autoVision)} onClick={()=>ctx.settings({autoVision:!db.settings.autoVision})}>{db.settings.autoVision?"Automatic Gemini reading: on":"Use my configured Gemini server automatically"}</button>
            <button className="wide" disabled={busy || !(text.trim() || photo)} onClick={()=>extract(true)}>Gemini</button>
          </details>
          <button className="wide" onClick={manual}>
            <Keyboard />
            {t(
              "खुद भरें",
              "Enter manually",
              "स्वतः भरा",
              "கைமுறையாக நிரப்பவும்",
            )}
          </button></fieldset>
        </>
      ) : (
        <form onSubmit={save}>
          {!initial&&<label>{t("पुष्टि के बाद","After confirmation","पुष्टीनंतर","உறுதி செய்த பின்")}<select value={archive?"record":"schedule"} onChange={e=>setArchive(e.target.value==="record")}><option value="record">Save prescription record only</option><option value="schedule">Create medicine reminders</option></select></label>}
          {archive&&<label>Prescription date<input type="date" value={historicalDate} onChange={e=>setHistoricalDate(e.target.value)}/></label>}
          <button type="button" onClick={() => speak(summary(items))}>
            <Volume2 />
            {t("सुनें", "Read aloud", "ऐका", "கேட்கவும்")}
          </button>
          {items.map((m, i) => (
            <section className="editcard" key={m.id}>
              {!archive && (!m.dose || !m.times.length) && <p className="rx-missing">{t("पर्ची देखकर खाली खुराक या रिमाइंडर का समय भरें।","Check the prescription and fill in the missing dose or reminder time.","चिठ्ठी पाहून मात्रा किंवा वेळ भरा.","சீட்டைப் பார்த்து அளவு அல்லது நேரத்தை நிரப்பவும்.")}</p>}
              <h3>
                <Pill />
                {m.name ||
                  t("नई दवा", "New medicine", "नवीन औषध", "புதிய மருந்து")}
              </h3>
              <div className="fields">
                {[
                  ["name", t("नाम", "Name", "नाव", "பெயர்")],
                  ["dose", t("खुराक", "Dose", "मात्रा", "அளவு")],
                  [
                    "timesPerDay",
                    t(
                      "दिन में कितनी बार",
                      "Times per day",
                      "दिवसातून किती वेळा",
                      "தினசரி எண்ணிக்கை",
                    ),
                  ],
                  ["days", t("दिन", "Duration (days)", "दिवस", "நாட்கள்")],
                  [
                    "stock",
                    t(
                      "बची गोलियाँ",
                      "Tablets left",
                      "उरलेल्या गोळ्या",
                      "மீதமுள்ள மாத்திரைகள்",
                    ),
                  ],
                  ["purpose", t("उद्देश्य", "Purpose", "उद्देश", "நோக்கம்")],
                ].filter(([k])=>!archive||["name","dose"].includes(k)).map(([k, l]) => (
                  <label key={k}>
                    {l}
                    <input
                      required={k === "name" || (!archive && k === "dose")}
                      type={
                        ["stock", "days", "timesPerDay"].includes(k)
                          ? "number"
                          : "text"
                      }
                      min={k === "stock" ? 0 : 1}
                      step="1"
                      value={m[k] ?? ""}
                      onChange={(e) => edit(i, { [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <label>Directions as written<textarea value={m.directions||""} onChange={e=>edit(i,{directions:e.target.value})}/></label>
              {!archive && <>
              <label>
                {t("भोजन", "Food instruction", "जेवण", "உணவு")}
                <select
                  value={m.food}
                  onChange={(e) => edit(i, { food: e.target.value })}
                >
                  <option value="">—</option>
                  {["before", "after", "with"].map((f) => (
                    <option value={f} key={f}>
                      {foodUI(t, f)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t(
                  "याद दिलाने का समय",
                  "Reminder times",
                  "स्मरणाची वेळ",
                  "நினைவூட்டல் நேரம்",
                )}
              </label>
              {m.times.map((tm, j) => (
                <div className="buttons" key={j}>
                  <input
                    aria-label="Reminder time"
                    required
                    type="time"
                    value={tm}
                    onChange={(e) =>
                      edit(i, {
                        times: m.times.map((v, k) =>
                          k === j ? e.target.value : v,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label="Remove time"
                    onClick={() =>
                      edit(i, { times: m.times.filter((_, k) => j !== k) })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => edit(i, { times: [...m.times, ""] })}
              >
                <Plus />
                {t("समय जोड़ें", "Add time", "वेळ जोडा", "நேரம் சேர்க்கவும்")}
              </button>
              </>}
              <label>
                {t("बदलाव बताएं", "Correction", "बदल सांगा", "திருத்தம்")}
                <input
                  value={corrections[i] || ""}
                  onChange={(e) =>
                    setCorrections({ ...corrections, [i]: e.target.value })
                  }
                />
              </label>
              <div className="buttons">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => listen((v) => correct(i, v))}
                >
                  <Mic />
                  {t("बोलें", "Speak", "बोला", "பேசவும்")}
                </button>
                <button
                  disabled={busy || !corrections[i]}
                  type="button"
                  onClick={() => correct(i, corrections[i])}
                >
                  {t("बदलें", "Apply edit", "बदला", "மாற்றவும்")}
                </button>
                {items.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove medicine"
                    onClick={() => setItems(items.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </section>
          ))}
          {!initial && <><button type="button" onClick={()=>setItems(ms=>[...ms,{...blank(),start:date}])}><Plus/>{t("एक और दवा","Add another medicine","आणखी औषध","மற்றொரு மருந்து")}</button>
            <button type="button" onClick={()=>{setItems([]);err("")}}>{t("मूल टेक्स्ट सुधारें","Edit source text","मूळ मजकूर बदला","அசல் உரையைத் திருத்தவும்")}</button></>}
          <button className="primary wide" disabled={busy}>
            <Check />
            {t(
              "पुष्टि करके सहेजें",
              "Confirm and save",
              "पुष्टी करून जतन करा",
              "உறுதி செய்து சேமிக்கவும்",
            )}
          </button>
        </form>
      )}
      <div role="status">
        {busy && <LoaderCircle className="spin" />}
        {voice} {error}
      </div>
    </Modal>
  );
}
export function Actions({ ctx, auto = false }) {
  const { t, db, date, lang, listen, close, commit, now, voice } = ctx;
  const [text, setText] = useState(""),
    [acts, setActs] = useState(null),
    [busy, B] = useState(false),
    [msg, M] = useState("");
  const all = rows(db, date);
  async function parse(v) {
    if (!v.trim()) return;
    setText(v);
    B(true);
    let a;
    try {
      a = (
        await gemini("actions", lang, {
          text: v,
          context: all.map((r) => ({
            id: r.m.id,
            name: r.m.name,
            time: r.time,
          })),
        })
      ).actions;
      if (!Array.isArray(a)) throw Error();
    } catch {
      a = fallbackActions(v, db, date);
    }
    setActs(
      a
        .filter((x) =>
          ["stock", "taken", "note", "snooze", "skip"].includes(x.type),
        )
        .map((x) => ({ ...x, id: uid(), value: String(x.value ?? "") })),
    );
    M("");
    B(false);
  }
  useEffect(() => {
    if (auto) listen(parse);
  }, []);
  const labels = {
    taken: t("दवा ले ली", "Dose taken", "औषध घेतले", "மருந்து எடுத்தேன்"),
    stock: t(
      "बची गोलियाँ",
      "Stock balance",
      "उरलेल्या गोळ्या",
      "மீதமுள்ள மாத்திரைகள்",
    ),
    note: t("सेहत का नोट", "Wellness note", "आरोग्य नोंद", "உடல்நலக் குறிப்பு"),
    skip: t("छूट गई", "Skip", "चुकली", "தவிர்"),
    snooze: t(
      "10 मिनट बाद",
      "Snooze 10 min",
      "१० मिनिटांनी",
      "10 நிமிடம் கழித்து",
    ),
  };
  const update = (id, p) =>
    setActs(acts.map((a) => (a.id === id ? { ...a, ...p } : a)));
  function save() {
    const invalid = acts.some((a) =>
      a.type === "note"
        ? !a.value.trim()
        : !db.medicines.some((m) => m.id === a.medicineId) ||
          (a.type === "stock"
            ? !/^\d+$/.test(a.value) || !Number.isSafeInteger(+a.value)
            : !all.some((r) => r.m.id === a.medicineId && r.time === a.time)),
    );
    if (invalid) {
      M(
        t(
          "हर काम के लिए सही विवरण चुनें।",
          "Choose the details for each action.",
          "प्रत्येक कृतीचे तपशील निवडा.",
          "ஒவ்வொரு செயலுக்கும் விவரங்களைத் தேர்ந்தெடுக்கவும்.",
        ),
      );
      return;
    }
    commit((d) => {
      for (const a of [...acts].sort(
        (a, b) => (a.type === "stock") - (b.type === "stock"),
      )) {
        if (a.type === "stock")
          d = {
            ...d,
            medicines: d.medicines.map((m) =>
              m.id === a.medicineId ? { ...m, stock: Number(a.value) } : m,
            ),
          };
        else if (a.type === "note")
          d = { ...d, notes: [...d.notes, { id: uid(), date, text: a.value }] };
        else
          d = record(
            d,
            all.find((r) => r.m.id === a.medicineId && r.time === a.time),
            { skip: "missed", snooze: "snoozed", taken: "taken" }[a.type],
            now,
          );
      }
      return d;
    });
    close();
  }
  return (
    <Modal
      title={t("आवाज़ से अपडेट", "Voice update", "आवाजाने नोंद", "குரல் பதிவு")}
      close={close}
    >
      <label>
        {t(
          "बोलें या लिखें",
          "Speak or type",
          "बोला किंवा लिहा",
          "பேசவும் அல்லது எழுதவும்",
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="subah ki goli le li, chaar bachi hain…"
        />
      </label>
      <div className="buttons">
        <button disabled={busy} onClick={() => listen(parse)}>
          <Mic />
          {t("बोलें", "Speak", "बोला", "பேசவும்")}
        </button>
        <button disabled={busy || !text.trim()} onClick={() => parse(text)}>
          {t("समझें", "Review actions", "तपासा", "சரிபார்க்கவும்")}
        </button>
      </div>
      <p role="status">
        {busy ? "…" : voice} {msg}
      </p>
      {acts && (
        <>
          {!acts.length && (
            <p>
              {t(
                "काम चुनकर जोड़ें।",
                "Choose an action to add.",
                "कृती निवडा.",
                "ஒரு செயலைச் சேர்க்கவும்.",
              )}
            </p>
          )}
          {acts.map((a) => (
            <div className="editcard" key={a.id}>
              <div className="buttons">
                <select
                  aria-label="Action type"
                  value={a.type}
                  onChange={(e) => update(a.id, { type: e.target.value })}
                >
                  {Object.entries(labels).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Remove action"
                  onClick={() => setActs(acts.filter((x) => x.id !== a.id))}
                >
                  <Trash2 />
                </button>
              </div>
              {a.type !== "note" && (
                <select
                  aria-label="Medicine"
                  value={a.medicineId}
                  onChange={(e) =>
                    update(a.id, { medicineId: e.target.value, time: "" })
                  }
                >
                  <option value="">
                    —{" "}
                    {t(
                      "दवा चुनें",
                      "Choose medicine",
                      "औषध निवडा",
                      "மருந்தைத் தேர்ந்தெடு",
                    )}{" "}
                    —
                  </option>
                  {db.medicines.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
              {["taken", "skip", "snooze"].includes(a.type) && (
                <select
                  aria-label="Dose time"
                  value={a.time}
                  onChange={(e) => update(a.id, { time: e.target.value })}
                >
                  <option value="">
                    — {t("समय", "Time", "वेळ", "நேரம்")} —
                  </option>
                  {all
                    .filter((r) => r.m.id === a.medicineId)
                    .map((r) => (
                      <option key={r.id} value={r.time}>
                        {fmt(r.time)}
                      </option>
                    ))}
                </select>
              )}
              {["stock", "note"].includes(a.type) && (
                <input
                  aria-label={labels[a.type]}
                  type={a.type === "stock" ? "number" : "text"}
                  value={a.value}
                  onChange={(e) => update(a.id, { value: e.target.value })}
                />
              )}
            </div>
          ))}
          <button
            onClick={() =>
              setActs([
                ...acts,
                {
                  id: uid(),
                  type: "note",
                  value: "",
                  time: "",
                  medicineId: "",
                },
              ])
            }
          >
            <Plus />
            {t("काम जोड़ें", "Add action", "कृती जोडा", "செயலைச் சேர்க்கவும்")}
          </button>
          <button
            disabled={!acts.length}
            className="primary wide"
            onClick={save}
          >
            <Check />
            {t(
              "चुने हुए काम सहेजें",
              "Confirm selected actions",
              "निवड जतन करा",
              "தேர்ந்தவற்றைச் சேமிக்கவும்",
            )}
          </button>
        </>
      )}
    </Modal>
  );
}
export function Explanation({ ctx, m }) {
  const { lang, t, db, close, speak } = ctx;
  const [lines, L] = useState([]),
    [failed, F] = useState(false);
  useEffect(() => {
    let live = true;
    gemini("explain", lang, {
      context: {
        name: m.name,
        dose: m.dose,
        food: m.food,
        purpose: m.purpose,
        times: db.schedules
          .filter((s) => s.medicineId === m.id)
          .map((s) => s.time),
      },
    })
      .then((x) => {
        if (
          !Array.isArray(x.lines) ||
          !x.lines.every((l) => typeof l === "string")
        )
          throw Error();
        if (live) L(x.lines.slice(0, 3));
      })
      .catch(() => {
        if (!live) return;
        const info = sampleInfo(m, t);
        if (info)
          L([
            info[0],
            [
              m.dose,
              db.schedules
                .filter((s) => s.medicineId === m.id)
                .map((s) => fmt(s.time))
                .join(", "),
              foodUI(t, m.food),
            ]
              .filter(Boolean)
              .join(" · "),
            info[1],
          ]);
        else F(true);
      });
    return () => {
      live = false;
    };
  }, [m.id, lang]);
  return (
    <Modal title={m.name} close={close}>
      <span className="tag">
        {t(
          "सामान्य जानकारी",
          "General information",
          "सामान्य माहिती",
          "பொதுத் தகவல்",
        )}
      </span>
      {failed ? (
        <p>
          {t(
            "अभी विवरण उपलब्ध नहीं है। अपनी पर्ची देखें।",
            "Explanation unavailable. Refer to your prescription.",
            "माहिती सध्या उपलब्ध नाही. चिठ्ठी पहा.",
            "விளக்கம் கிடைக்கவில்லை. மருந்துச் சீட்டைப் பார்க்கவும்.",
          )}
        </p>
      ) : !lines.length ? (
        <p>…</p>
      ) : (
        lines.map((v, i) => <p key={i}>{v}</p>)
      )}
      <p>{disclaimer}</p>
      <p>{finalLine}</p>
      <button onClick={() => speak([...lines, finalLine].join(". "))}>
        <Volume2 />
        {t("सुनें", "Read aloud", "ऐका", "கேட்கவும்")}
      </button>
    </Modal>
  );
}

