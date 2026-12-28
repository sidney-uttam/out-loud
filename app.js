/* Gives the journal page the same three services it has inside Claude, all on the phone
   itself: storage, speech to text, and saving a file. There is no server. */
(() => {
  const $ = (i) => document.getElementById(i);
  /* ---------- Storage: a database on this phone. Nothing is sent anywhere. The page also keeps its own second copy
     in localStorage, and whichever has the newer version of an entry wins. ---------- */
  const idb = new Promise((ok, no) => {
    const r = indexedDB.open("out-loud-phone", 1); r.onupgradeneeded = () => r.result.createObjectStore("docs", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  idb.catch(() => {});
  const store = async (mode, f) => { const t = (await idb).transaction("docs", mode), q = f(t.objectStore("docs")); return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
  const db = { collection: () => ({
    doc: (id) => ({ set: (v) => store("readwrite", (o) => o.put({ ...v, id })), delete: () => store("readwrite", (o) => o.delete(id)) }),
    onSnapshot(next, bad) {
      store("readonly", (o) => o.getAll()).then((rows) => {
        const m = new Map(rows.map((d) => [d.id, d])); let copy = {}; try { copy = JSON.parse(localStorage.getItem("ol:me")) || {}; } catch {}
        for (const d of Object.values(copy)) if (!d.gone && (m.get(d.id)?.updated || 0) < (d.updated || 0)) { m.set(d.id, d); store("readwrite", (o) => o.put(d)).catch(() => {}); }
        next({ metadata: { fromCache: false }, docs: [...m].map(([id, v]) => ({ id, exists: true, data: () => v })) });
      }).catch(() => bad?.());
    },
  }) };

  /* ---------- Listening: a speech model runs on the phone (src/engine.js), so nothing said is sent anywhere ---------- */
  const RATE = 16000;
  let on = false, stream, ctx, node, partial, final, state, level, stopped = null;
  const eng = { state: "download", v: 0, w: null };
  const prep = Object.assign(document.createElement("p"), { id: "prep", role: "status" }); prep.setAttribute("role", "status");
  function note() {
    prep.hidden = eng.state !== "download" || eng.v === 0 && !eng.first; if (prep.hidden) return;
    prep.textContent = `Getting ready to write what you say: ${eng.v}%. This happens once and downloads about 85 MB, so Wi-Fi is best. You can type or look around meanwhile.`;
  }
  function wake() { // starts the speech model; it stays ready while the app is open
    if (eng.w) return;
    eng.state = "download"; eng.v = 0; eng.first = false;
    let w; try { w = eng.w = new Worker("engine.js"); } catch { eng.state = "failed"; return; }
    w.onerror = () => broke();
    w.onmessage = ({ data: m }) => {
      if (m.t === "progress") { eng.v = m.v; eng.first = true; }
      else if (m.t === "starting") eng.state = "starting";
      else if (m.t === "ready") { eng.state = "ready"; navigator.storage?.persist?.().catch(() => {}); }
      else if (m.t === "partial") partial?.({ text: m.text });
      else if (m.t === "final") final?.({ text: m.text });
      else if (m.t === "stopped") stopped?.();
      else if (m.t === "error") broke();
      note();
    };
  }
  function broke() { eng.w?.terminate(); eng.w = null; eng.state = "failed"; note(); stopped?.(); if (on) { close(); state?.({ state: "idle", reason: "failed" }); } }
  addEventListener("online", () => eng.state === "failed" && wake());
  const say = (m, move) => eng.w?.postMessage(m, move);
  function down(x, from) { // average neighbours down to 16 kHz
    const r = from / RATE, out = new Float32Array(Math.floor(x.length / r));
    for (let i = 0; i < out.length; i++) { const a = Math.floor(i * r), b = Math.max(a + 1, Math.floor((i + 1) * r)); let t = 0; for (let k = a; k < b; k++) t += x[k]; out[i] = t / (b - a); }
    return out;
  }
  function piece(raw) {
    const x = down(raw, ctx.sampleRate); let e = 0; for (const s of x) e += s * s;
    level?.(Math.min(1, Math.sqrt(e / x.length) * 9)); say({ t: "audio", x }, [x.buffer]);
  }
  function close() { on = false; try { node?.disconnect(); } catch {} stream?.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); ctx = node = stream = null; }
  const finish = () => new Promise((r) => { if (!eng.w) return r(); const t = setTimeout(r, 9000); stopped = () => { clearTimeout(t); stopped = null; r(); }; say({ t: "stop" }); });
  const dictation = {
    async start() {
      if (on) return;
      if (!eng.w) wake();
      if (eng.state === "download" && eng.first) throw { code: "preparing", message: `Still getting ready: ${eng.v}%. You can talk as soon as it’s done.` };
      if (eng.state === "failed") throw { code: "unavailable" };
      on = true; say({ t: "start" });
      const c = (ctx = new (window.AudioContext || window.webkitAudioContext)()); c.resume().catch(() => {});
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true } });
        if (!on || ctx !== c) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; await c.audioWorklet.addModule("mic.js"); await c.resume();
        if (!on || ctx !== c) { s.getTracks().forEach((t) => t.stop()); return; }
        node = new AudioWorkletNode(c, "mic"); node.port.onmessage = (e) => on && ctx === c && piece(e.data);
        c.createMediaStreamSource(s).connect(node); node.connect(c.destination);
        s.getTracks()[0].onended = () => { if (on && stream === s) { close(); finish().then(() => state?.({ state: "idle", reason: "ended" })); } };
        state?.({ state: "listening" });
      } catch (e) { close(); say({ t: "drop" }); throw { code: e?.name === "NotFoundError" ? "audio-capture" : "dismissed" }; }
    },
    async stop() { if (on) { close(); await finish(); } state?.({ state: "idle", reason: "stopped" }); },
    onPartial: (f) => { partial = f; }, onFinal: (f) => { final = f; }, onState: (f) => { state = f; }, onLevel: (f) => { level = f; },
    patience: 10000,
  };

  document.addEventListener("visibilitychange", () => { if (!document.hidden && on) ctx?.resume().catch(() => {}); });

  const downloads = { async save({ filename, data }) {
    const file = new File([data], filename, { type: "text/plain" });
    if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { throw { code: e.name === "AbortError" ? "dismissed" : "failed" }; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } };
  const caps = { db, user: { id: async () => "me" }, dictation: navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode ? dictation : null, downloads };
  window.claude = { use: async (n) => caps[n] || null };
  window.OUT_LOUD_APP = "phone";
  document.body.append(Object.assign(document.createElement("div"), { id: "edge" }));
  $("sync").after(prep); note();
  /* On iPhone, Safari and the Home Screen icon keep separate storage, so a journal started in Safari wouldn't show in the app. */
  if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) {
    const g = Object.assign(document.createElement("div"), { id: "gate" });
    g.innerHTML = `<div><h1>Out Loud</h1><p>Add it to your Home Screen to start. Your journal lives in the app, on this phone only.</p>
      <ol><li>Tap the Share button.</li><li>Tap Add to Home Screen, and leave Open as Web App on.</li><li>Open Out Loud from the new icon.</li></ol><button class="text">Use it in Safari instead</button></div>`;
    g.querySelector("button").onclick = () => { g.remove(); wake(); }; document.body.append(g);
  } else addEventListener("load", () => setTimeout(wake, 300));
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
})();
