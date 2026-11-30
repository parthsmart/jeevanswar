export const slots = ["morning", "afternoon", "evening", "night"];
export const defaults = ["08:00", "13:00", "18:00", "21:00"];
export const uid = () => crypto.randomUUID();
export const day = (t) => {
  const d = new Date(t);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((x) => String(x).padStart(2, "0"))
    .join("-");
};
export const due = (date, time) =>
  new Date(date + "T" + time + ":00").getTime();
export const group = (time) => {
  let h = Number(time.split(":")[0]);
  return h < 5 ? 3 : h < 12 ? 0 : h < 16 ? 1 : h < 20 ? 2 : 3;
};
export const fmt = (time) =>
  new Date("2000-01-01T" + time)
    .toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();
export const key = (date, id, time) => [date, id, time].join("|");
export const blank = () => ({
  id: uid(),
  name: "",
  dose: "",
  timesPerDay: "",
  times: [],
  food: "",
  days: "",
  purpose: "",
  stock: "",
  start: day(Date.now()),
});
export function seed(now = Date.now()) {
  const today = day(now);
  const meds = [
    ["m1", "Amlodipine", "5 mg", "08:00", 15],
    ["m2", "Metformin", "500 mg", "13:00", 12],
    ["m3", "Atorvastatin", "10 mg", "21:00", 3],
  ].map(([id, name, dose, time, stock]) => ({
    id,
    name,
    dose,
    stock,
    food: "after",
    purpose: "",
    days: null,
    start: today,
    timesPerDay: 1,
    sample: true,
    time,
  }));
  return {
    version: 1,
    medicines: meds.map(({ time, ...m }) => m),
    schedules: meds.map((m) => ({ medicineId: m.id, time: m.time })),
    events: {
      [key(today, "m1", "08:00")]: {
        status: "taken",
        at: due(today, "08:00"),
        sample: true,
      },
    },
    notes: [],
    settings: { lang: "hi", contact: "", voice: true, mode: "elder" },
  };
}
export function rows(db, date) {
  return db.schedules
    .flatMap((s) => {
      const m = db.medicines.find((m) => m.id === s.medicineId);
      if (
        !m ||
        date < m.start ||
        (m.days &&
          (Date.parse(date) - Date.parse(m.start)) / 86400000 >= m.days)
      )
        return [];
      const id = key(date, m.id, s.time);
      return [
        {
          ...s,
          m,
          date,
          id,
          at: due(date, s.time),
          event: db.events[id] || { status: "pending" },
        },
      ];
    })
    .sort((a, b) => a.at - b.at);
}
export function record(db, row, status, now) {
  const prev = db.events[row.id]?.status;
  if (
    prev === "taken" ||
    (prev === "missed" && status !== "taken") ||
    (prev === "unknown" && status !== "taken")
  )
    return db;
  if (status === "unknown" && db.events[row.id]?.until > now - 1800000)
    return db;
  if (
    !db.schedules.some((s) => s.medicineId === row.m.id && s.time === row.time)
  )
    return db;
  return {
    ...db,
    events: {
      ...db.events,
      [row.id]: {
        status,
        at: now,
        until: status === "snoozed" ? now + 600000 : undefined,
      },
    },
    medicines: db.medicines.map((m) =>
      m.id === row.m.id && status === "taken" && m.stock != null
        ? { ...m, stock: Math.max(0, m.stock - 1) }
        : m,
    ),
  };
}
export const target = (r) => r.event.until || r.at;
export const active = (r) => ["pending", "snoozed"].includes(r.event.status);
export const normalizeTime = (x) =>
  slots.includes(x)
    ? defaults[slots.indexOf(x)]
    : /^([01]\d|2[0-3]):[0-5]\d$/.test(x)
      ? x
      : null;
export function draft(x, base = blank()) {
  return {
    ...base,
    name: String(x.name ?? base.name),
    dose: String(x.dose ?? base.dose),
    days: x.days ?? base.days,
    timesPerDay: x.timesPerDay ?? base.timesPerDay,
    food: ["before", "after", "with"].includes(x.food) ? x.food : base.food,
    purpose: String(x.purpose ?? base.purpose),
    times: Array.isArray(x.times)
      ? [...new Set(x.times.map(normalizeTime).filter(Boolean))]
      : base.times,
  };
}
export function saveDrafts(db, drafts, date) {
  const ids = drafts.map((m) => m.id);
  return {
    ...db,
    medicines: [
      ...db.medicines.filter((m) => !ids.includes(m.id)),
      ...drafts.map(({ times, ...m }) => ({
        ...m,
        name: m.name.trim(),
        dose: m.dose.trim(),
        stock: m.stock === "" || m.stock == null ? null : Number(m.stock),
        days: m.days ? Number(m.days) : null,
        timesPerDay: times.length,
        start: m.start || date,
      })),
    ],
    schedules: [
      ...db.schedules.filter((s) => !ids.includes(s.medicineId)),
      ...drafts.flatMap((m) =>
        m.times.map((time) => ({ medicineId: m.id, time })),
      ),
    ],
  };
}
export function fallbackActions(text, db, date) {
  const all = rows(db, date),
    parts = text.toLowerCase().split(/[,।;]|\band\b|\baur\b| और /);
  const actions = [];
  let last = "";
  for (const raw of parts) {
    const p = raw.trim();
    if (!p) continue;
    let candidates = all.filter((r) => p.includes(r.m.name.toLowerCase()));
    const cues = [
      /subah|morning|सुबह|सकाळ|காலை/,
      /dopahar|afternoon|दोपहर|दुपार|மதியம்/,
      /shaam|evening|शाम|संध्या|மாலை/,
      /raat|night|रात|रात्र|இரவு/,
    ];
    const slot = cues.findIndex((re) => re.test(p));
    if (!candidates.length && slot >= 0)
      candidates = all.filter((r) => group(r.time) === slot);
    const r = candidates.length === 1 ? candidates[0] : null;
    const medicineId = r?.m.id || (candidates.length ? "" : last);
    if (medicineId) last = medicineId;
    const base = { medicineId, time: r?.time || "", value: "" };
    const negative = /nahi|nahin|नहीं|नही|not |didn.t|नाही|இல்லை/.test(p);
    if (
      !negative &&
      /le li|lee li|ले ली|ले लीं|ली है|took|taken|घेतली|எடுத்தேன்/.test(p)
    )
      actions.push({ ...base, type: "taken" });
    if (/baad mein|बाद में|snooze|नंतर|பிறகு/.test(p))
      actions.push({ ...base, type: "snooze" });
    if (/skip|छोड़|वगळ|தவிர்/.test(p) && !negative)
      actions.push({ ...base, type: "skip" });
    if (/bach|बची|बाकी|left|remain|शिल्लक|மீத/.test(p)) {
      let n = p.match(/\d+/)?.[0];
      if (n == null) {
        const nums = [
          "zero|शून्य",
          "one|ek|एक",
          "two|do|दो",
          "three|teen|तीन",
          "four|chaar|char|चार",
          "five|paanch|पाँच",
          "six|chhe|छह",
          "seven|saat|सात",
          "eight|aath|आठ",
          "nine|nau|नौ",
          "ten|das|दस",
        ];
        const i = nums.findIndex((rx) =>
          new RegExp("(?:^|\\s)(?:" + rx + ")(?:\\s|$)").test(p),
        );
        n = i < 0 ? "" : String(i);
      }
      actions.push({ ...base, type: "stock", value: n });
    }
    if (/kamzori|कमजोरी|कमज़ोरी|weak|feeling|दर्द|pain|अशक्त|சோர்வு/.test(p))
      actions.push({ ...base, type: "note", value: p });
  }
  return actions;
}
