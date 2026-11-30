import { Health, Planner, Session, TodayLife, Connect, Care, VoiceReview, FamilyRequests } from "./LifePages.jsx";
import { append, list, update } from "./life";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AlarmClock,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  FilePlus2,
  FlaskConical,
  Heart,
  House,
  Languages,
  Leaf,
  MessageCircle,
  Mic,
  Pencil,
  Pill,
  Play,
  Plus,
  Settings2,
  ShieldCheck,
  Sun,
  UserRound,
  UsersRound,
  Volume2,
  Waves,
  X,
} from "lucide-react";
import {
  active,
  day,
  fmt,
  group,
  key,
  record,
  rows,
  seed,
  target,
} from "./model";
import {
  disclaimer,
  foodUI,
  languages,
  locales,
  Modal,
  SlotIcons,
  slotsUI,
  stateUI,
  Status,
  translator,
} from "./ui";
import { Actions, Explanation, Prescription } from "./Flows";
import "./style.css";
const KEY = "yaad.diary.v1";
function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  const value = seed();
  localStorage.setItem(KEY, JSON.stringify(value));
  return value;
}
function App() {
  const [db, D] = useState(load),
    [page, P] = useState(() =>
      db.settings.mode === "family" ? "family" : "today",
    ),
    [panel, S] = useState(null),
    [demo, Q] = useState(null),
    [offset, O] = useState(0),
    [clock, C] = useState(Date.now),
    [voice, V] = useState(""),
    [toast, T] = useState(""),
    [reminder, R] = useState(null),
    [install, I] = useState(null);
  const rec = useRef(null),
    announced = useRef(new Set()),
    timer = useRef(),
    epoch = useRef(0);
  const data = demo || db,
    lang = data.settings.lang,
    t = translator(lang),
    now = clock + offset,
    date = day(now),
    all = rows(data, date),
    names = slotsUI(t),
    taken = all.filter((r) => r.event.status === "taken").length;
  const labels = {
    today: t("आज", "Today", "आज", "இன்று"),
    meds: t("दवाइयाँ", "Medicines", "औषधे", "மருந்துகள்"),
    health: t("सेहत","Health","आरोग्य","உடல்நலம்"),
    connect: t("साथी","Connect","सोबत","தொடர்பு"),
    care: t("सहायता","Care","मदत","பராமரிப்பு"),
    family: t("परिवार", "Family", "कुटुंब", "குடும்பம்"),
    settings: t("सेटिंग्स", "Settings", "सेटिंग्ज", "அமைப்புகள்"),
  };
  function notice(v) {
    T(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 4500);
  }
  function commit(fn, feedback = true) {
    if (demo) Q((old) => fn(old || data));
    else {
      const write = () => {
        try {
          const d = fn(load());
          localStorage.setItem(KEY, JSON.stringify(d));
          D(d);
          if (feedback)
            notice(t("सहेजा गया", "Saved", "जतन केले", "சேமிக்கப்பட்டது"));
        } catch {
          notice(
            t(
              "सहेज नहीं पाए",
              "Could not save",
              "जतन झाले नाही",
              "சேமிக்க முடியவில்லை",
            ),
          );
        }
      };
      if (navigator.locks) navigator.locks.request(KEY, write);
      else write();
    }
    if (demo && feedback)
      notice(
        t(
          "डेमो में सहेजा",
          "Saved in demo",
          "डेमोमध्ये जतन",
          "செயல்விளக்கத்தில் சேமிக்கப்பட்டது",
        ),
      );
  }
  const settings = (p) =>
    commit((d) => ({ ...d, settings: { ...d.settings, ...p } }), false);
  function stop() {
    epoch.current++;
    if (rec.current) {
      rec.current.abort();
      rec.current = null;
    }
    window.speechSynthesis?.cancel();
    V("");
  }
  function close() {
    stop();
    S(null);
  }
  function speak(txt) {
    if (!data.settings.voice || !window.speechSynthesis) return;
    stop();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = locales[lang];
    u.rate = 0.9;
    u.onstart = () =>
      V(t("बोल रहा है…", "Speaking…", "बोलत आहे…", "பேசுகிறது…"));
    u.onend = u.onerror = () => V("");
    speechSynthesis.speak(u);
  }
  function listen(cb) {
    stop();
    const session = epoch.current;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const fail = () =>
      V(
        t(
          "माइक उपलब्ध नहीं है। लिखें या बटन दबाएँ।",
          "Microphone unavailable. Type or tap a button.",
          "माइक उपलब्ध नाही. लिहा किंवा बटण दाबा.",
          "மைக் கிடைக்கவில்லை. எழுதவும் அல்லது பொத்தானை அழுத்தவும்.",
        ),
      );
    if (!SR) {
      fail();
      return;
    }
    const r = new SR();
    rec.current = r;
    r.lang = locales[lang];
    r.interimResults = false;
    let failure = false;
    r.onresult = (e) => {
      if (epoch.current === session) {
        V("");
        cb(e.results[0][0].transcript);
      }
    };
    r.onerror = () => {
      if (epoch.current === session) {
        failure = true;
        fail();
      }
    };
    r.onend = () => {
      if (epoch.current === session && !failure) V("");
    };
    try {
      r.start();
      V(t("सुन रहा है…", "Listening…", "ऐकत आहे…", "கேட்கிறது…"));
    } catch {
      fail();
    }
  }
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    const tick = () => C(Date.now());
    const id = setInterval(tick, 5000);
    const sync = (e) => {
      if (e.key === KEY) D(load());
    };
    const prompt = (e) => {
      e.preventDefault();
      I(e);
    };
    window.addEventListener("storage", sync);
    window.addEventListener("beforeinstallprompt", prompt);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("storage", sync);
      window.removeEventListener("beforeinstallprompt", prompt);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const pending = [...rows(data, day(yesterday)), ...all]
    .filter(active)
    .sort((a, b) => target(a) - target(b));
  useEffect(() => {
    const stale = pending.filter((r) => now - target(r) >= 1800000);
    if (stale.length) {
      commit(
        (d) => stale.reduce((s, r) => record(s, r, "unknown", now), d),
        false,
      );
      if (stale.some((r) => r.id === reminder?.id)) {
        R(null);
        stop();
      }
      return;
    }
    if (reminder && !pending.some((r) => r.id === reminder.id)) {
      R(null);
      stop();
      return;
    }
    const due = pending.find(
      (r) => target(r) <= now && !announced.current.has(r.id + "|" + target(r)),
    );
    if (!due || reminder) return;
    announced.current.add(due.id + "|" + target(due));
    R(due);
    announce(due);
  }, [clock, offset, data, reminder]);
  function announce(r) {
    const msg = [names[group(r.time)], r.m.name, r.m.dose, foodUI(t, r.m.food)]
      .filter(Boolean)
      .join(", ");
    speak(
      t(
        "दवा का समय है। ",
        "It is time for your medicine. ",
        "औषधाची वेळ झाली आहे. ",
        "மருந்து எடுக்கும் நேரம். ",
      ) + msg,
    );
    if (!demo && window.Notification?.permission === "granted") {
      const opts = { body: msg, tag: r.id, icon: "/icon-192.png" };
      navigator.serviceWorker
        ?.getRegistration()
        .then((reg) =>
          reg
            ? reg.showNotification("JeevanSwar", opts)
            : new Notification("JeevanSwar", opts),
        )
        .catch(() => {});
    }
  }
  function response(status) {
    if (!reminder) return;
    commit((d) => record(d, reminder, status, Date.now() + offset));
    R(null);
    stop();
  }
  function demoStart() {
    close();
    stop();
    const sim = demo || structuredClone(db);
    let rs = rows(sim, day(now))
      .filter(active)
      .sort((a, b) => target(a) - target(b));
    let next = rs.find((r) => target(r) >= now) || rs[0];
    if (!next) {
      const nextDay = new Date(now);
      nextDay.setDate(nextDay.getDate() + 1);
      next = rows(sim, day(nextDay)).filter(active)[0];
    }
    if (!next) {
      notice("No scheduled dose");
      return;
    }
    announced.current.clear();
    R(null);
    const real = Date.now();
    Q(sim);
    O(target(next) - real);
    C(real);
  }
  function endDemo() {
    close();
    R(null);
    Q(null);
    O(0);
    C(Date.now());
    announced.current.clear();
  }
  const next = all.filter(active).sort((a, b) => target(a) - target(b))[0];
  const low = data.medicines.filter((m) => {
    const n = all.filter((r) => r.m.id === m.id).length;
    return n && m.stock != null && m.stock <= 3 * n;
  });
  function go(p) {
    close();
    P(p);
    if (p === "family") settings({ mode: "family" });
    else if (p === "today") settings({ mode: "elder" });
    window.scrollTo(0, 0);
  }
  const plannerAnnounced = useRef(new Set());
  useEffect(() => {
    if (demo) return;
    const duePlan = list(data,"plan").find(p=>!p.done&&!p.cancelled&&!p.notified&&Date.parse(p.when)<=now&&now-Date.parse(p.when)<1800000&&!plannerAnnounced.current.has(p.id+"|"+p.when));
    if (!duePlan) return;
    plannerAnnounced.current.add(duePlan.id+"|"+duePlan.when);
    commit(d=>update(d,"plan",duePlan.id,{notified:true}),false);
    const title=t("याद दिलाना","Planner reminder","स्मरणपत्र","நினைவூட்டல்");
    notice(title+" · "+duePlan.text);
    if(!panel&&!reminder) speak(title+". "+duePlan.text);
    if(window.Notification?.permission==="granted") navigator.serviceWorker?.getRegistration().then(reg=>reg?reg.showNotification(title,{body:duePlan.text,tag:duePlan.id}):new Notification(title,{body:duePlan.text,tag:duePlan.id})).catch(()=>{});
  },[clock,data,demo]);
  const ctx = {
    t,
    lang,
    db: data,
    close,
    listen,
    speak,
    commit,
    date,
    now,
    voice, settings, go,
    open:(type,entry)=>{stop();S({type,entry})},
    addLife:(kind,values)=>commit(d=>append(d,kind,{...values,date,at:now})),
  };
  const add = () => S({ type: "rx" });
  const dateText = new Date(now).toLocaleDateString(locales[lang], {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  function refill(m) {
    if (!data.settings.contact) {
      go("settings");
      notice(
        t(
          "परिवार का WhatsApp नंबर सहेजें",
          "Save a family WhatsApp number",
          "WhatsApp क्रमांक जतन करा",
          "WhatsApp எண்ணைச் சேமிக்கவும்",
        ),
      );
      return;
    }
    window.open(
      "https://wa.me/" +
        data.settings.contact +
        "?text=" +
        encodeURIComponent(
          t(
            "अम्मा की दवा फिर चाहिए",
            "Amma needs a refill",
            "अम्मांना औषध पुन्हा हवे",
            "அம்மாவுக்கு மருந்து தேவை",
          ) +
            " — " +
            m.name +
            " (" +
            m.stock +
            ")",
        ),
      "_blank",
      "noopener,noreferrer",
    );
  }
  const addLabel = t(
    "पर्ची जोड़ें",
    "Add prescription",
    "चिठ्ठी जोडा",
    "சீட்டு சேர்க்கவும்",
  );
  function medicineList() {
    return data.medicines.map((m) => (
      <article className="medrow" key={m.id}>
        <span className="tile teal">
          <Pill />
        </span>
        <div className="grow">
          <h3>{m.name}</h3>
          <p>
            {m.dose} ·{" "}
            {data.schedules
              .filter((s) => s.medicineId === m.id)
              .map((s) => fmt(s.time))
              .join(", ")}
          </p>
        </div>
        <button
          aria-label={"Explain " + m.name}
          onClick={() => S({ type: "explain", m })}
        >
          <BookOpen />
        </button>
        <button
          aria-label={"Edit " + m.name}
          onClick={() => S({ type: "rx", m })}
        >
          <Pencil />
        </button>
      </article>
    ));
  }
  return (
    <>
      <header className="mast">
        <div className="bar">
          <a
            href="#today"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              go("today");
            }}
          >
            <img src="/favicon.png" alt="" />
            <strong>JeevanSwar</strong>
            <span>जीवनस्वर</span>
          </a>
          <div className="headtools"><button className="settings-shortcut" aria-label={labels.settings} onClick={()=>go("settings")}><Settings2 size={20}/></button>
            <div className="toggle">
              <button
                className={data.settings.mode === "elder" ? "selected" : ""}
                onClick={() => go("today")}
              >
                <UserRound size={17} />
                {t("बुज़ुर्ग", "Elder", "ज्येष्ठ", "மூத்தவர்")}
              </button>
              <button
                className={data.settings.mode === "family" ? "selected" : ""}
                onClick={() => go("family")}
              >
                <UsersRound size={17} />
                {labels.family}
              </button>
            </div>
            <label className="lang">
              <Languages size={19} />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => settings({ lang: e.target.value })}
              >
                {Object.entries(languages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
          </div>
        </div>
      </header>
      <main data-page={page}>
        {!data.settings.disclaimerSeen && (
          <aside className="firstnotice">
            <ShieldCheck size={18} />
            <span>{disclaimer}</span>
            <button
              aria-label="Dismiss disclaimer"
              onClick={() => settings({ disclaimerSeen: true })}
            >
              <X size={18} />
            </button>
          </aside>
        )}
        {demo && (
          <div className="demostrip">
            <FlaskConical /> Demo ·{" "}
            {new Date(now).toLocaleTimeString(locales[lang], {
              hour: "2-digit",
              minute: "2-digit",
            })}
            <button onClick={endDemo}>
              {" "}
              {t("डेमो बंद करें", "Exit demo", "डेमो बंद करा", "வெளியேறு")}
            </button>
          </div>
        )}
        {page === "today" ? (
          <>
            <div className="intro">
              <div>
                <div className="date">
                  <CalendarDays size={17} />
                  {dateText}
                </div>
                <h1>
                  {t(
                    "नमस्ते, अम्मा",
                    "Namaste, Amma",
                    "नमस्कार, अम्मा",
                    "வணக்கம், அம்மா",
                  )}{" "}
                  <span className="flower">✺</span>
                </h1>
              </div>
              <button className="demo" onClick={demoStart}>
                <Play size={17} />
                {t("डेमो मोड", "Demo mode", "डेमो मोड", "செயல்விளக்கம்")}
              </button>
            </div>
            <div className="heroGrid">
              <section className="hero">
                <div className="heroInfo">
                  <div className="kicker">
                    <span className="pulse" />{" "}
                    {t(
                      "अगली खुराक",
                      "Next dose",
                      "पुढील मात्रा",
                      "அடுத்த வேளை",
                    )}{" "}
                    {lang !== "en" && <span>/ NEXT DOSE</span>}
                  </div>
                  <h2>
                    {next
                      ? fmt(
                          next.event.until
                            ? new Date(next.event.until)
                                .toTimeString()
                                .slice(0, 5)
                            : next.time,
                        )
                      : "—"}
                  </h2>
                  <strong>
                    {next?.m.name ||
                      t(
                        "आज और रिमाइंडर नहीं",
                        "No more reminders today",
                        "आज पूर्ण",
                        "இன்று முடிந்தது",
                      )}{" "}
                    {next && <i>{next.m.dose}</i>}
                  </strong>
                  {next && (
                    <div className="meal">
                      <Clock3 size={16} />
                      {names[group(next.time)]}
                      {next.m.food && " · " + foodUI(t, next.m.food)}
                    </div>
                  )}
                </div>
                <div className="daily-progress"><span>{taken} / {all.length} {t("खुराक ली","doses taken","मात्रा घेतल्या","எடுத்த வேளைகள்")}</span><progress max={all.length||1} value={taken}/></div>
                <img className="amma" src="/hero.png" alt="" />
              </section>
              <section className="quick-tools">
                <button className="quick-scan" aria-label={addLabel} onClick={add}><span className="quick-icon"><FilePlus2/></span><span>{addLabel}<small>{t("फ़ोटो या टेक्स्ट","Photo or text","फोटो किंवा मजकूर","படம் அல்லது உரை")}</small></span></button>
                <button className="quick-voice" onClick={()=>S({type:"actions",auto:true})}><span className="quick-icon"><Mic/></span><span>{t("बोलकर बताएं","Speak an update","बोलून सांगा","பேசிப் பதிவிடுங்கள்")}<small>{t("या लिखें","Or type","किंवा लिहा","அல்லது எழுதவும்")}</small></span></button>
              </section>
            </div>
            <div className="sectionhead">
              <div>
                <div className="kicker dark">
                  <span className="dash" />
                  DAILY SCHEDULE
                </div>
                <h2>
                  {t(
                    "आज की दवाइयाँ",
                    "Today’s medicines",
                    "आजची औषधे",
                    "இன்றைய மருந்துகள்",
                  )}
                </h2>
              </div>

            </div>
            <div className="schedule">
              {names.map((name, i) => {
                const list = all.filter((r) => group(r.time) === i),
                  Icon = SlotIcons[i];
                return (
                  <article className={"slot slot" + i} key={i}>
                    <header>
                      <span className="slotIcon">
                        <Icon size={28} />
                      </span>
                      <div>
                        <h3>{name}</h3>
                        {lang !== "en" && (
                          <small>
                            {["Morning", "Afternoon", "Evening", "Night"][i]}
                          </small>
                        )}
                      </div>
                      <span className="time">
                        {list.length
                          ? list
                              .map((r) => fmt(r.time))
                              .filter((v, i, a) => a.indexOf(v) === i)
                              .join(" · ")
                          : "—"}
                      </span>
                    </header>
                    <div className="slotbody">
                      {list.length ? (
                        list.map((r) => (
                          <button
                            key={r.id}
                            className="dose"
                            onClick={() => S({ type: "dose", r })}
                          >
                            <div>
                              <b>
                                <Pill size={16} />
                                {r.m.name}
                              </b>
                              <p>
                                {r.m.dose}
                                {r.m.food && " · " + foodUI(t, r.m.food)}
                              </p>
                            </div>
                            <Status t={t} s={r.event.status} />
                          </button>
                        ))
                      ) : (
                        <div className="empty">
                          <Leaf size={18} />
                          {t(
                            "कोई दवा नहीं",
                            "No medicines scheduled",
                            "औषध नाही",
                            "மருந்து இல்லை",
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="intro">
              <div>
                <div className="date">
                  <CalendarDays size={17} />
                  {dateText}
                </div>
                <h1>{labels[page]}</h1>
              </div>
              {["meds","family"].includes(page) && (
                <button className="primary" onClick={add}>
                  <Plus />
                  {addLabel}
                </button>
              )}
            </div>
            {page === "meds" && medicineList()}
            {page === "family" && (
              <>
                <div className="stats">
                  {[
                    [
                      taken + "/" + all.length,
                      t(
                        "पुष्ट खुराक",
                        "Confirmed doses",
                        "पुष्टी केलेल्या मात्रा",
                        "உறுதி செய்தவை",
                      ),
                    ],
                    [
                      all.filter((r) =>
                        ["unknown", "missed"].includes(r.event.status),
                      ).length,
                      t(
                        "छूटी / अपुष्ट",
                        "Missed / unconfirmed",
                        "चुकलेली / अपुष्ट",
                        "தவறியவை / உறுதியில்லை",
                      ),
                    ],
                    [
                      low.length,
                      t(
                        "रिफ़िल चाहिए",
                        "Refills needed",
                        "रिफिल हवे",
                        "மீண்டும் வாங்க",
                      ),
                    ],
                  ].map(([n, l]) => (
                    <div key={l}>
                      <strong>{n}</strong>
                      <p>{l}</p>
                    </div>
                  ))}
                </div>
                {all
                  .filter((r) => ["unknown", "missed"].includes(r.event.status))
                  .map((r) => (
                    <div key={r.id} className="medrow">
                      <b>{r.m.name}</b>
                      <span>{fmt(r.time)}</span>
                      <Status s={r.event.status} t={t} />
                    </div>
                  ))}
                {low.map((m) => (
                  <div className="refill" key={m.id}>
                    <div>
                      <strong>
                        {t(
                          "रिफ़िल चाहिए",
                          "Refill needed",
                          "रिफिल हवे",
                          "மீண்டும் வாங்க",
                        )}{" "}
                        · {m.name}
                      </strong>
                      <p>
                        {m.stock}{" "}
                        {t(
                          "गोलियाँ बाकी",
                          "tablets left",
                          "गोळ्या बाकी",
                          "மாத்திரைகள் மீதி",
                        )}
                      </p>
                    </div>
                    <button onClick={() => refill(m)}>
                      <MessageCircle size={20} />
                      WhatsApp
                    </button>
                  </div>
                ))}
                <h2>{labels.meds}</h2>
                {medicineList()}
                {data.notes
                  .filter((n) => n.date === date)
                  .map((n) => (
                    <p className="medrow" key={n.id}>
                      <Heart />
                      {n.text}
                    </p>
                  ))}
              </>
            )}
            {page === "settings" && (
              <SettingsView
                key={lang}
                {...{ ctx, settings, install, I, notice }}
              />
            )}
          </>
        )}
        {page === "today" &&
          low.map((m) => (
            <div className="refill" key={m.id}>
              <div>
                <strong>
                  {t(
                    "रिफ़िल चाहिए",
                    "Refill needed",
                    "रिफिल हवे",
                    "மீண்டும் வாங்க",
                  )}{" "}
                  · {m.name}
                </strong>
                <p>
                  {m.stock}{" "}
                  {t(
                    "गोलियाँ बाकी",
                    "tablets left",
                    "गोळ्या बाकी",
                    "மாத்திரைகள் மீதி",
                  )}
                </p>
              </div>
              <button onClick={() => refill(m)}>
                <MessageCircle size={18} /> WhatsApp
              </button>
            </div>
          ))}
        {page==="today" && <TodayLife ctx={ctx}/>}
        {page==="health" && <Health ctx={ctx} add={add} medicineCount={data.medicines.length}/>}
        {page==="connect" && <Connect ctx={ctx}/>}
        {page==="care" && <Care ctx={ctx}/>}
        {page==="family" && <FamilyRequests ctx={ctx}/>}
        <footer>
          <ShieldCheck size={18} />
          {disclaimer}
        </footer>
      </main>
      <nav aria-label="Main navigation">
        <div>
          {["today","health","voice","connect","care"].map((k,i) => {
            const v=k==="voice"?t("बोलें","Speak","बोला","பேசவும்"):labels[k];
            const Icon=[House,Heart,Mic,UsersRound,ShieldCheck][i];
            return (
              <button
                key={k}
                onClick={() => k==="voice"?ctx.open("actions"):go(k)}
                aria-current={page === k ? "page" : undefined}
                className={k==="voice"?"nav-speak":page === k ? "current" : ""}
              >
                <Icon size={22} />
                <span>{v}</span>
              </button>
            );
          })}
        </div>
      </nav>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {panel?.type === "rx" && <Prescription ctx={ctx} initial={panel.m} />}
      {panel?.type === "actions" && <VoiceReview ctx={ctx} auto={panel.auto} />}
      {panel?.type === "medicineActions" && <Actions ctx={ctx} />}
      {panel?.type === "planner" && <Planner ctx={ctx} initial={panel.entry}/>}
      {panel?.type === "session" && <Session ctx={ctx} kind={panel.entry}/>}
      {panel?.type === "explain" && <Explanation ctx={ctx} m={panel.m} />}
      {panel?.type === "dose" && (
        <Modal title={panel.r.m.name} close={close}>
          <p>
            {fmt(panel.r.time)} · {panel.r.m.dose} · {foodUI(t, panel.r.m.food)}
          </p>
          <Status
            s={
              all.find((r) => r.id === panel.r.id)?.event.status ||
              panel.r.event.status
            }
            t={t}
          />
          <button
            className="wide"
            onClick={() => S({ type: "explain", m: panel.r.m })}
          >
            <BookOpen />
            {t(
              "दवा समझें",
              "Explain medicine",
              "औषध समजून घ्या",
              "மருந்து விளக்கம்",
            )}
          </button>
          {active(panel.r) && (
            <button
              className="primary wide"
              onClick={() => {
                commit((d) => record(d, panel.r, "taken", now));
                close();
              }}
            >
              <Check />
              {t("मैंने ले ली", "I took it", "मी घेतली", "எடுத்தேன்")}
            </button>
          )}
        </Modal>
      )}
      {reminder && (
        <Modal
          full
          title={demo ? "Demo · JeevanSwar" : "JeevanSwar"}
          close={() => {
            R(null);
            stop();
          }}
        >
          <div className="remContent">
            <span className="bell">
              <Bell size={46} />
            </span>
            <h2>
              {t(
                "दवा का समय",
                "Medicine reminder",
                "औषधाची वेळ",
                "மருந்து நேரம்",
              )}
            </h2>
            <p>
              {names[group(reminder.time)]} · {fmt(reminder.time)}
            </p>
            <h3>
              {reminder.m.name} · {reminder.m.dose}
            </h3>
            <p>{foodUI(t, reminder.m.food)}</p>
            <button className="primary wide" onClick={() => response("taken")}>
              <CheckCheck />
              {t("ले ली", "Taken", "घेतली", "எடுத்தேன்")}
            </button>
            <button className="wide" onClick={() => response("snoozed")}>
              <AlarmClock />
              {t(
                "10 मिनट बाद",
                "Snooze 10 min",
                "१० मिनिटांनी",
                "10 நிமிடம் கழித்து",
              )}
            </button>
            <button className="wide" onClick={() => response("missed")}>
              {t("छोड़ें", "Skip", "वगळा", "தவிர்")}
            </button>
            <button
              onClick={() =>
                listen((v) => {
                  if (/baad|बाद|later|snooze|नंतर|பிறகு/i.test(v))
                    response("snoozed");
                  else if (/skip|छोड़|वगळ|தவிர்/i.test(v)) response("missed");
                  else if (
                    !/not|nahi|नहीं|नाही|இல்லை/i.test(v) &&
                    /le li|ले ली|taken|took|घेतली|எடுத்தேன்/i.test(v)
                  )
                    response("taken");
                  else
                    V(
                      t(
                        "कृपया बटन चुनें",
                        "Please tap a response",
                        "बटण निवडा",
                        "பதிலைத் தேர்ந்தெடுக்கவும்",
                      ),
                    );
                })
              }
            >
              <Mic />
              {t(
                "जवाब बोलें",
                "Speak response",
                "उत्तर बोला",
                "பதில் சொல்லவும்",
              )}
            </button>
            <p role="status">{voice}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
function SettingsView({ ctx, settings, install, I, notice }) {
  const { db, t } = ctx,
    [phone, H] = useState(db.settings.contact || ""),
    [permission, N] = useState(
      window.Notification?.permission || "unsupported",
    );
  return (
    <section className="settingspanel">
      <label>
        {t(
          "परिवार का WhatsApp नंबर",
          "Family WhatsApp number",
          "कुटुंबाचा WhatsApp क्रमांक",
          "குடும்ப WhatsApp எண்",
        )}
        <input
          type="tel"
          placeholder="+91 98765 43210"
          value={phone}
          onChange={(e) => H(e.target.value)}
        />
      </label>
      <button
        className="primary"
        onClick={() => {
          const n = phone.replace(/[\s()+-]/g, "");
          if (n && !/^\d{10,15}$/.test(n)) {
            notice(
              t(
                "पूरा नंबर दर्ज करें",
                "Enter a full phone number",
                "पूर्ण क्रमांक लिहा",
                "முழு எண்ணை உள்ளிடவும்",
              ),
            );
            return;
          }
          settings({ contact: n.length === 10 ? "91" + n : n });
          notice(t("सहेजा गया", "Saved", "जतन केले", "சேமிக்கப்பட்டது"));
        }}
      >
        <Check />
        {t(
          "नंबर सहेजें",
          "Save number",
          "क्रमांक जतन करा",
          "எண்ணைச் சேமிக்கவும்",
        )}
      </button>
      <hr />
      <button
        aria-pressed={db.settings.voice}
        onClick={() => settings({ voice: !db.settings.voice })}
      >
        <Volume2 />
        {t("आवाज़", "Voice", "आवाज", "குரல்")} ·{" "}
        {db.settings.voice ? "ON" : "OFF"}
      </button>
      <button
        onClick={async () => {
          try {
            if (window.Notification) N(await Notification.requestPermission());
          } catch {
            N("unsupported");
          }
        }}
      >
        <Bell />
        {t("सूचनाएँ", "Notifications", "सूचना", "அறிவிப்புகள்")} · {permission}
      </button>
      {install && (
        <button
          onClick={async () => {
            await install.prompt();
            await install.userChoice;
            I(null);
          }}
        >
          {t(
            "ऐप इंस्टॉल करें",
            "Install JeevanSwar",
            "अ‍ॅप स्थापित करा",
            "செயலியை நிறுவு",
          )}
        </button>
      )}
    </section>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (import.meta.env.PROD && !window.YaadAndroid && "serviceWorker" in navigator)
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("/sw.js").catch(() => {}),
  );


