import React, { useEffect, useRef } from "react";
import {
  Sunrise,
  Sun,
  Sunset,
  Moon,
  X,
  Check,
  Clock3,
  AlarmClock,
  MinusCircle,
  CircleHelp,
} from "lucide-react";
export const locales = { hi: "hi-IN", en: "en-IN", mr: "mr-IN", ta: "ta-IN" };
export const languages = {
  hi: "हिन्दी",
  en: "English",
  mr: "मराठी",
  ta: "தமிழ்",
};
export const translator = (lang) => (hi, en, mr, ta) =>
  ({ hi, en, mr, ta })[lang] || en || hi;
export const SlotIcons = [Sunrise, Sun, Sunset, Moon];
export const slotsUI = (t) => [
  t("सुबह", "Morning", "सकाळ", "காலை"),
  t("दोपहर", "Afternoon", "दुपार", "மதியம்"),
  t("शाम", "Evening", "संध्याकाळ", "மாலை"),
  t("रात", "Night", "रात्र", "இரவு"),
];
export const foodUI = (t, f) =>
  ({
    after: t("खाने के बाद", "After food", "जेवणानंतर", "உணவுக்குப் பின்"),
    before: t("खाने से पहले", "Before food", "जेवणापूर्वी", "உணவுக்கு முன்"),
    with: t("खाने के साथ", "With food", "जेवणासोबत", "உணவுடன்"),
  })[f] || "";
export const stateUI = (t) => ({
  taken: t("ले ली", "Taken", "घेतली", "எடுத்தேன்"),
  pending: t("बाकी है", "Pending", "बाकी", "நிலுவை"),
  snoozed: t("बाद में", "Snoozed", "नंतर", "ஒத்திவைப்பு"),
  missed: t("छूट गई", "Missed", "चुकली", "தவறியது"),
  unknown: t(
    "पुष्टि नहीं हुई",
    "No confirmation",
    "पुष्टी नाही",
    "உறுதி இல்லை",
  ),
});
export function Status({ s, t }) {
  const I = {
    taken: Check,
    pending: Clock3,
    snoozed: AlarmClock,
    missed: MinusCircle,
    unknown: CircleHelp,
  }[s];
  return (
    <span className={"status " + s}>
      <I size={15} />
      {stateUI(t)[s]}
    </span>
  );
}
export function Modal({ title, close, children, full = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={full ? "full" : ""}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" className="iconbtn" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export const disclaimer = "JeevanSwar is a reminder tool, not medical advice.";
export const finalLine = "Apne doctor se poochhein agar koi doubt ho.";
export async function gemini(task, lang, data) {
  const r = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, lang: languages[lang], ...data }),
    signal: AbortSignal.timeout(50000),
  });
  if (!r.ok) throw Error("Unavailable");
  return r.json();
}

