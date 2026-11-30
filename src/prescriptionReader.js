const trainedLanguage = { hi: "hin", mr: "mar", ta: "tam" };

async function asset(name, signal) {
  const r = await fetch("/ocr/" + name, { signal });
  if (!r.ok) throw Error("Reader unavailable");
  return r.arrayBuffer();
}

export async function readPhoto(photo, lang, progress, signal) {
  let worker, workerURL, stopped = false, timeout, cancel;
  const modelURLs = [];
  const interrupted = new Promise((_, reject) => {
    cancel = () => reject(Error("Reading interrupted"));
    timeout = setTimeout(cancel, 90000);
    signal.addEventListener("abort", cancel, { once: true });
  });
  const run = async () => {
    const codes = ["eng", ...(trainedLanguage[lang] ? [trainedLanguage[lang]] : [])];
    const [script, ...models] = await Promise.all([
      asset("engine.js", signal),
      ...codes.map(code => asset(code + ".traineddata.gz", signal)),
    ]);
    if (stopped || signal.aborted) throw Error("Cancelled");
    const map = {};
    for (const [i, code] of codes.entries()) {
      const url = URL.createObjectURL(new Blob([models[i]]));
      modelURLs.push(url);
      map[location.origin + "/ocr/" + code + ".traineddata.gz"] = url;
    }
    // Load bundled models through main-frame asset interception, including on
    // Android versions that bypass WebView interception for worker fetches.
    const prelude = "const models=" + JSON.stringify(map) + ";const realFetch=self.fetch.bind(self);self.fetch=(u,o)=>realFetch(models[String(u)]||u,o);\n";
    workerURL = URL.createObjectURL(new Blob([prelude, script], { type: "text/javascript" }));
    worker = await window.Tesseract.createWorker(codes.join("+"), 1, {
      langPath: location.origin + "/ocr", workerPath: workerURL, workerBlobURL: false, cacheMethod: "none",
      logger: m => { if (!stopped && m.status === "recognizing text") progress(Math.round(m.progress * 100)); },
      errorHandler: cancel
    });
    if (stopped) { await worker.terminate(); throw Error("Cancelled"); }
    const img = new Image();
    img.src = photo;
    await img.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(3, 2000 / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width*scale);
    canvas.height = Math.round(img.height*scale);
    const g = canvas.getContext("2d");
    g.drawImage(img,0,0,canvas.width,canvas.height);
    const { data } = await worker.recognize(canvas, { rotateAuto: true }, {text:true,blocks:true});
    const lines = (data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[]));
    const advice = lines.find(l=>/^\s*(advice|medications?|prescription|treatment)\s*[:：]?\s*$/i.test(l.text));
    if(advice && canvas.height-advice.bbox.y1>100 && !stopped){
      const region = {left:0,top:advice.bbox.y1,width:canvas.width,height:canvas.height-advice.bbox.y1};
      const second = await worker.recognize(canvas,{rectangle:region});
      if(second.data.text.trim()) return {...second.data, fullText:data.text};
    }
    return data;
  };
  try { return await Promise.race([run(), interrupted]); }
  finally {
    stopped = true;
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
    if (worker) await worker.terminate();
    if (workerURL) URL.revokeObjectURL(workerURL);
    for (const url of modelURLs) URL.revokeObjectURL(url);
  }
}

export async function preparePhoto(file) {
  if (!file.size || file.size > 48 * 1024 * 1024) throw Error("size");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", 0.87);
    return { name: file.name, preview, image: { mimeType: "image/jpeg", data: preview.split(",")[1] } };
  } finally { URL.revokeObjectURL(url); }
}

// Copy explicit fields only. Strength stays with the product name; the amount
// to take must be separately stated or entered by the person reviewing it.
export function localDrafts(text) {
  const result = [];
  const normalized = text.normalize("NFKC").replace(/[०-९]/g, n => String(n.charCodeAt(0)-0x966)).replace(/[௦-௯]/g, n => String(n.charCodeAt(0)-0xbe6));
  const blocks = [];
  for (const line of normalized.split(/[\n;]/).map(v=>v.trim()).filter(Boolean)) {
    // Join recognized instruction continuations only. A new medicine or header starts a new block.
    const instruction = /^(?:take\b|before\b|after\b|for \d|at \d|\d{1,2}:\d\d|\d+(?:[.]\d+)?\s*(?:tablets?|capsules?|days?|गोली|दिन|மாத்திரை)|खाने |जेवण|सुबह|रात|உணவு)/iu.test(line);
    if (blocks.length && instruction) blocks[blocks.length-1] += " " + line;
    else blocks.push(line);
  }
  for (const raw of blocks) {
    const line = raw.trim().replace(/^[•\-]\s+|^\d+[.)]\s+/, "");
    const match = /^(?:(?:tab(?:let)?|cap(?:sule)?)\.?\s+)?([\p{L}][\p{L}\p{M}\d .()-]{0,60}?)\s*(\d+(?:\.\d+)?\s*(?:mg|mcg|µg|मि\.?ग्रा\.?|மி\.கி\.|ml|gm|g))(?=\s|[,;.]|$)(.*)$/iu.exec(line);
    if (!match || /doctor|hospital|patient|clinic|avoid|hold|stop|discontinue|बंद|नहीं/i.test(line)) continue;
    const [, name, strength, instructions] = match;
    const medicine = { name: name.trim() + " " + strength.trim(), dose: "", times: [], food: "", days: "" };
    result.push(medicine);
    // Avoid interpreting conditional, changing, fractional or complex schedules.
    if (/\b(?:if|prn|then|except|alternate|half|as needed|to)\b|[½¼¾/]|\d\s*[-–]\s*\d|अगर|ज़रूरत|आधी/i.test(instructions)) continue;
    const doses = [...instructions.matchAll(/(?:^|[\s,])(\d+(?:\.\d+)?\s*(?:tablets?|capsules?|गोली|गोलियाँ|गोळ्या|மாத்திரை))(?=$|[\s,.])/giu)];
    if (doses.length === 1) medicine.dose = doses[0][1];
    const times = [...instructions.matchAll(/\b([01]?\d|2[0-3])(?::([0-5]\d)\s*([ap]\.?m\.?)?|\s*([ap]\.?m\.?))/gi)];
    medicine.times = [...new Set(times.flatMap(([,hour,minute="00",suffix,shortSuffix]) => {
      const period = suffix || shortSuffix;
      const h = Number(hour);
      if (period && (h<1 || h>12)) return [];
      if (!period && hour.length!==2) return [];
      const parsed = period ? h%12+(period[0].toLowerCase()==="p"?12:0) : h;
      return String(parsed).padStart(2,"0")+":"+minute;
    }))];
    const days = instructions.match(/(?:^|\s)(\d+)\s*(?:days?\b|दिन|दिवस|நாட்கள்)/i);
    if (days) medicine.days = days[1];
    const before = /before (?:food|meals?)|खाने से पहले|जेवणापूर्वी|உணவுக்கு முன்/i.test(instructions);
    const after = /after (?:food|meals?)|खाने के बाद|जेवणानंतर|உணவுக்குப் பின்/i.test(instructions);
    if (before !== after) medicine.food = before ? "before" : "after";
  }
  return result;
}

// Handwritten liquid orders frequently include volume or frequency without an explicit clock time.
export function liquidDrafts(text) {
  return text.split(/\r?\n/).flatMap(raw=>{
    const line=raw.trim();
    if(!line || line.length>140 || !/[A-Za-z\u0900-\u097f]/.test(line))return [];
    if(!/(?:syr(?:up)?|syp|\bm[lL]\b|\d\s*m[lLiI]\b|\bTDS\b|\bSOS\b|\bQ\s*\d+\s*H\b)/i.test(line))return [];
    const volume=line.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*m[lL]\b/i);
    const marker=line.search(/\b(?:m[lL]|TDS|SOS|Q\s*\d+\s*H)\b/i);
    const rawName=line.slice(0,volume?.index ?? (marker<0?line.length:marker)).trim();
    return [{name:rawName.replace(/^(?:syrup|syp|syr)\.?\s+/i,""),dose:volume?volume[1]+" mL":"",directions:line,times:[],days:""}];
  });
}
