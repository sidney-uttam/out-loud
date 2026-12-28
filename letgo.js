/* Letting an entry go. Shows it on a sheet of paper, asks how, confirms, then the person burns it with a match or tears it
   up by hand. o.gone() is called once, when the last of the paper has gone; until then nothing is deleted. */
window.letGo = (o) => {
  const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const icon = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const box = make("div"), room = make("div", "room"), glc = make("canvas"), top = make("canvas", "top"), say = make("div", "say"), keep = make("button", "text keep", "Keep it");
  box.id = "letgo"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Let this entry go");
  box.append(room, glc, top, say, keep); keep.hidden = true;
  const app = document.getElementById("app"); app.inert = true; document.body.append(box);
  const W = box.clientWidth, H = box.clientHeight, D = Math.min(2, devicePixelRatio || 1), g = top.getContext("2d");
  for (const c of [top, glc]) { c.width = W * D; c.height = H * D; }
  const rnd = (a, b) => a + Math.random() * (b - a);
  let sheet, B, mode = "", over = false, raf = 0, last = 0, tick = null, dim = 1;

  /* ---------- The sheet: the entry in its own handwriting, ink and paper ---------- */
  function drawSheet() {
    const w = Math.min(W - 48, 400), safe = H - 270 - 62, R = 2 * D, c = make("canvas"), x = c.getContext("2d");
    let k = 1, lines, h, pad, L, cut = false;
    for (;; k -= 0.05) {
      pad = 24 * Math.max(k, 0.6); L = 38 * k; x.font = `${o.size * k}px "${o.font}", cursive`; lines = [];
      for (const para of o.text.split("\n")) {
        let line = "";
        for (let word of para.split(/\s+/)) {
          while (x.measureText(word).width > w - pad * 2) { let n = word.length; while (n > 1 && x.measureText(word.slice(0, n)).width > w - pad * 2) n--; if (line) lines.push(line); line = ""; lines.push(word.slice(0, n)); word = word.slice(n); }
          if (line && x.measureText(line + " " + word).width > w - pad * 2) { lines.push(line); line = word; } else line = line ? line + " " + word : word;
        }
        lines.push(line);
      }
      h = L * (lines.length + 2.6); if (h <= safe) break; if (k < 0.42) { cut = true; h = safe; break; }
    }
    h = Math.min(safe, Math.max(h, w * 0.86)); B = { x: (W - w) / 2, y: 62 + (safe - h) / 2, w, h };
    c.width = w * R; c.height = h * R; x.scale(R, R); x.fillStyle = o.paper; x.fillRect(0, 0, w, h);
    const base = (i) => L * (i + 2.1); x.fillStyle = x.strokeStyle = o.ink;
    if (o.rule === "lined") { x.globalAlpha = 0.15; for (let i = -1; base(i) + 5 * k < h; i++) x.fillRect(0, base(i) + 5 * k, w, 1); }
    if (o.rule === "dots" || o.rule === "grid") { const s = L / 2, y0 = (base(0) + 5 * k) % s; x.globalAlpha = o.rule === "dots" ? 0.32 : 0.15; for (let y = y0; y < h; y += s) if (o.rule === "grid") x.fillRect(0, y, w, 1); else for (let u = s / 2; u < w; u += s) x.fillRect(u, y, 1.6, 1.6); if (o.rule === "grid") for (let u = s; u < w; u += s) x.fillRect(u, 0, 1, h); }
    x.globalAlpha = 0.6; x.font = '400 12px "Instrument Sans", sans-serif'; x.fillText(o.when, pad, Math.max(18, L * 0.85));
    x.globalAlpha = 1; x.font = `${o.size * k}px "${o.font}", cursive`; lines.forEach((t, i) => base(i) < h && x.fillText(t, pad, base(i)));
    if (cut) { const f = x.createLinearGradient(0, h - 60, 0, h); f.addColorStop(0, o.paper + "00"); f.addColorStop(1, o.paper); x.fillStyle = f; x.fillRect(0, h - 60, w, 60); }
    sheet = c;
  }

  /* ---------- Sound, made on the spot. The phone's silent switch mutes it. ---------- */
  let ac, hiss, fire;
  function sound() { try { ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume().catch(() => {}); hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { ac = null; } }
  function puff(freq, q, vol, len, type = "bandpass") {
    if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
    s.buffer = hiss; f.type = type; f.frequency.value = freq; f.Q.value = q; v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(v).connect(ac.destination); s.start(t, Math.random() * 1.5, len);
  }
  function roar(v) {
    if (!ac) return;
    if (!fire) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(); fire = ac.createGain(); fire.gain.value = 0; s.buffer = hiss; s.loop = true; f.type = "lowpass"; f.frequency.value = 420; s.connect(f).connect(fire).connect(ac.destination); s.start(); }
    fire.gain.setTargetAtTime(v, ac.currentTime, 0.25);
  }

  /* ---------- One loop drives whichever is happening ---------- */
  function loop(now) {
    raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); tick?.(dt);
  }
  const still = () => g.drawImage(sheet, B.x, B.y, B.w, B.h);
  const close = () => { cancelAnimationFrame(raf); ac?.close().catch(() => {}); removeEventListener("keydown", esc); app.inert = false; box.remove(); o.closed?.(); };
  const esc = (e) => { if (e.key === "Escape" && !over && !lit0) close(); };
  addEventListener("keydown", esc);
  let lit0 = false; // the paper is alight: no way back from here
  keep.onclick = () => !lit0 && !over && close();
  function words(...n) { say.replaceChildren(...n); }
  const button = (cls, text, fn) => { const b = make("button", cls, text); b.onclick = fn; return b; };
  function done() {
    if (over) return; over = true; tick = null; box.querySelectorAll('.match,.strip').forEach((n) => n.remove()); o.gone(); keep.hidden = true; box.dataset.s = "gone"; roar(0); room.style.opacity = 0;
    const s = make("p", "", "The entry is deleted from your journal."); s.setAttribute("role", "status");
    const b = button("solid", "Back to my journal", close); words(make("h2", "", "It’s gone."), s, b); b.focus({ preventScroll: true });
  }

  /* ---------- Ask how, then make sure ---------- */
  function choose() {
    const two = make("div", "two"), burn = button("", "", () => sure("burn")), tear = button("", "", () => sure("tear"));
    burn.innerHTML = icon("<path d='M12 21a6.500 6.500 0 0 1-6.500-6.500c0-3 2-4.500 3-7 1 1 1.700 2 1.800 3.200C12 9 12.500 6 11.500 3c4 2 7 6.500 7 11A6.500 6.500 0 0 1 12 21z'/>") + "Burn it";
    tear.innerHTML = icon("<path d='M11 3H6v18h4l2-4-2-3 2.500-4-2-3zM14.500 3H18v18h-4.500l2-4-2-3 2.500-4-2-3z'/>") + "Tear it up"; two.append(burn, tear);
    words(make("h2", "", "How do you want to let this go?"), two, button("plain", "Keep it", close)); burn.focus({ preventScroll: true });
  }
  function sure(m) {
    const verb = m === "burn" ? "burn it" : "tear it up", no = button("plain", "Keep it", close);
    words(make("h2", "", m === "burn" ? "Burn this entry for good?" : "Tear up this entry for good?"),
      make("p", "", "This permanently deletes it from your journal, and you can’t undo it. Backups or copies you saved earlier will still have it."),
      button("solid", "Yes, " + verb, () => { sound(); mode = m; box.dataset.s = "do"; box.classList.add(m); keep.hidden = false; m === "burn" ? burning() : tearing(); }), no);
    no.focus({ preventScroll: true });
  }
  const hint = (t) => { const p = make("p", "", t); p.setAttribute("role", "status"); return p; };

  /* ---------- Burning ---------- */
  function burning() {
    const pts = [], reach = (a) => -45 + 48 * a + 15 * a * a, pen = shader(), bits = []; let T = 0, slow = 0, frames = 0;
    const sy = H - 218, rest = { x: W / 2, y: sy + 46 }; let at = { ...rest }, lit = false;
    const strip = make("div", "strip"); strip.style.top = sy + "px";
    const m = make("button", "match"); m.setAttribute("aria-label", "Light the match and burn the entry");
    m.innerHTML = `<svg viewBox="0 0 64 162" aria-hidden="true"><path d="M29.500 62h5v98h-5z" fill="#d9b98c"/><path class="ch" d="M29.500 62h5v14h-5z" fill="#7a5238"/><ellipse cx="32" cy="58" rx="6" ry="8.500" fill="#8c2539"/><g class="fl"><path d="M32 4c4 16 15 26 13 42a13 13 0 0 1-26 0C18 32 28 24 32 4z" fill="#f08a2c"/><path d="M32 24c2 10 8 15 7 25a7 7 0 0 1-14 0c0-9 6-14 7-25z" fill="#ffe08a"/></g></svg>`;
    const place = () => { m.style.transform = `translate(${at.x}px,${at.y - 6}px)`; };
    place(); box.append(strip, m); words(); const h = hint("Drag the match up past the strip to light it."); h.style.cssText = "position:absolute;bottom:calc(14px + env(safe-area-inset-bottom));padding:0 40px"; say.append(h);
    m.focus({ preventScroll: true });
    const strike = () => { if (lit) return; lit = true; m.classList.add("lit"); puff(3800, 0.7, 0.22, 0.45); if (!pts.length) h.textContent = "Now touch the flame to the paper."; };
    const touch = () => {
      if (!lit || pts.length > 5 || at.x < B.x || at.x > B.x + B.w || at.y < B.y || at.y > B.y + B.h) return;
      if (pts.some((p) => Math.hypot(p.x - at.x, p.y - at.y) < Math.max(70, reach(T - p.t) + 50))) return;
      pts.push({ x: at.x, y: at.y, t: T }); lit0 = true; keep.hidden = true; h.textContent = ""; strip.style.opacity = 0;
    };
    m.onpointerdown = (e) => {
      e.preventDefault(); try { m.setPointerCapture(e.pointerId); } catch {}
      const dx = at.x - e.clientX, dy = Math.min(at.y - e.clientY, -70), x0 = e.clientX, y0 = e.clientY; let moved = false; m.style.transition = "";
      m.onpointermove = (v) => { if (!moved && Math.hypot(v.clientX - x0, v.clientY - y0) < 8) return; moved = true; at = { x: v.clientX + dx, y: v.clientY + dy }; if (at.y < sy + 20) strike(); place(); touch(); };
      m.onpointerup = m.onpointercancel = (v) => { m.onpointermove = m.onpointerup = m.onpointercancel = null; if (pts.length) { m.style.opacity = 0; m.style.pointerEvents = "none"; } else if (!moved && v.type === "pointerup") auto(); else glide(rest); };
    };
    m.onclick = (e) => { if (e.detail === 0) auto(); };
    const glide = (p) => { at = { ...p }; m.style.transition = "transform .8s cubic-bezier(.4,0,.2,1),opacity .5s"; place(); };
    let going = false;
    function auto() { if (going || pts.length) return; going = true; strike(); glide({ x: W / 2, y: B.y + B.h - 14 }); setTimeout(() => { touch(); setTimeout(() => { m.style.opacity = 0; m.style.pointerEvents = "none"; }, 500); }, 820); }

    if (pen) { pen(T, pts); }
    tick = (dt) => {
      if (!pts.length) { if (!pen) still(); return; }
      T += dt; frames++; if (dt > 0.03) slow++; if (frames === 40 && slow > 25 && dim === 1) { dim = 0.7; glc.width = W * D * dim; glc.height = H * D * dim; }
      const depth = (x, y) => Math.max(...pts.map((p) => reach(T - p.t) - Math.hypot(p.x - x, p.y - y)));
      let left = 0; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) if (depth(B.x + (B.w * i) / 12, B.y + (B.h * j) / 12) < 66) left++;
      if (!left) m.style.opacity = 0; const heat = Math.min(1, T / 1.5) * Math.min(1, left / 50); room.style.opacity = heat * (0.42 + Math.random() * 0.07); roar(heat * 0.32); if (Math.random() < heat * 0.22) puff(rnd(1200, 5200), 3, rnd(0.08, 0.35), rnd(0.015, 0.05));
      if (pen) pen(T, pts); else { g.globalAlpha = Math.max(0, 1 - T / 3); still(); g.globalAlpha = 1; }
      for (let i = 0; i < 26 && bits.length < 130; i++) { const x = B.x + Math.random() * B.w, y = B.y + Math.random() * B.h, d = depth(x, y); if (d > -8 && d < 22 && Math.random() < 0.3) { const ash = Math.random() < 0.35; bits.push({ x, y, vx: rnd(-14, 14), vy: rnd(-150, -50), a: 0, l: rnd(0.8, 2.4), s: ash ? rnd(2, 5) : rnd(1, 2.4), ash, w: rnd(0, 6) }); } }
      for (let i = bits.length; i--; ) {
        const b = bits[i]; b.a += dt; if (b.a > b.l) { bits.splice(i, 1); continue; } b.x += (b.vx + Math.sin(b.a * 5 + b.w) * 32) * dt; b.y += b.vy * dt; g.globalAlpha = 1 - b.a / b.l;
        if (b.ash) { g.save(); g.translate(b.x, b.y); g.rotate(b.a * 3 + b.w); g.fillStyle = b.a < 0.35 ? "#d9531e" : "#6e6264"; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); g.restore(); }
        else { g.fillStyle = b.a / b.l < 0.4 ? "#ffd27a" : "#f0772a"; g.beginPath(); g.arc(b.x, b.y, b.s, 0, 7); g.fill(); }
      }
      g.globalAlpha = 1; if (!left && !bits.length) done();
    };
  }
  function shader() { // draws the paper being eaten away, with flames climbing from its edge
    const gl = glc.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return null;
    const fs = `precision highp float;uniform sampler2D P,N;uniform vec2 R;uniform float D,T;uniform vec4 B;uniform vec3 I[6];
float n(vec2 p){return texture2D(N,p/256.).r;}
float field(vec2 q){float a=-1000.;for(int i=0;i<6;i++){if(I[i].z>=0.){float t=T-I[i].z;a=max(a,-45.+48.*t+15.*t*t-distance(q,I[i].xy));}}return a+(n(q*1.1)-.5)*74.+(n(q*4.7+31.)-.5)*15.;}
float in_(vec2 q){vec2 a=step(B.xy,q)*step(q,B.xy+B.zw);return a.x*a.y;}
void main(){vec2 q=vec2(gl_FragCoord.x/D,R.y-gl_FragCoord.y/D);vec4 c=vec4(0.);
if(in_(q)>.5){float f=field(q);vec3 p=texture2D(P,(q-B.xy)/B.zw).rgb;
p=mix(p,p*vec3(.66,.44,.27),smoothstep(-52.,-12.,f));p=mix(p,vec3(.07,.035,.03),smoothstep(-17.,-6.,f));
float e=smoothstep(-6.,-1.5,f);p+=vec3(1.,.4,.08)*e*(.7+n(q*3.+T*90.));float a=1.-smoothstep(-.6,.6,f);c=vec4(min(p,1.)*a,a);}
float l=0.,o=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);for(int k=0;k<12;k++){float h=(float(k)+o)/12.;vec2 s=q+vec2((n(vec2(q.x*1.5,q.y*1.2+T*230.))-.5)*58.*h,h*82.);
if(in_(s)>.5){float f=field(s);l+=smoothstep(-15.,-2.,f)*(1.-smoothstep(5.,24.,f))*(1.-h);}}
l=l/3.*(.25+1.5*n(vec2(q.x*2.6,q.y*1.5+T*380.)));l=clamp(l,0.,1.5);
vec3 w=mix(vec3(.55,.06,.02),vec3(1.,.42,.06),smoothstep(.08,.5,l));w=mix(w,vec3(1.,.86,.45),smoothstep(.5,1.1,l));
float k=smoothstep(.04,.6,l);c.rgb=c.rgb*(1.-k*.75)+w*k;c.a=max(c.a,k*.8);gl_FragColor=vec4(min(c.rgb,1.),c.a);}`;
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(x)); return null; } gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p); const u = (n) => gl.getUniformLocation(p, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const tex = (i, wrap) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
    tex(0, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    const S = 256, z = new Uint8Array(S * S * 4), sum = new Float32Array(S * S); let amp = 0.55;
    for (const c of [8, 16, 32, 64]) { const v = Array.from({ length: c * c }, Math.random), s = S / c, f = (t) => t * t * (3 - 2 * t); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (x / s) | 0, j = (y / s) | 0, a = f(x / s - i), b = f(y / s - j), G = (i, j) => v[(j % c) * c + (i % c)]; sum[y * S + x] += amp * ((G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b); } amp /= 2; }
    sum.forEach((v, i) => { z[i * 4] = Math.max(0, Math.min(255, (v / 1.03 - 0.5) * 380 + 128)); z[i * 4 + 3] = 255; });
    tex(1, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, z);
    gl.uniform1i(u("P"), 0); gl.uniform1i(u("N"), 1); gl.uniform2f(u("R"), W, H); gl.uniform4f(u("B"), B.x, B.y, B.w, B.h); const uT = u("T"), uD = u("D"), uI = u("I[0]");
    return (T, pts) => {
      gl.viewport(0, 0, glc.width, glc.height); gl.uniform1f(uT, T); gl.uniform1f(uD, D * dim);
      const f = new Float32Array(18).fill(-1); pts.forEach((p, i) => f.set([p.x, p.y, p.t], i * 3)); gl.uniform3fv(uI, f); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  /* ---------- Tearing: every swipe rips whatever paper lies under it ---------- */
  function tearing() {
    const cen = (v) => { let A = 0, x = 0, y = 0; v.forEach((p, i) => { const q = v[(i + 1) % v.length], c = p.x * q.y - q.x * p.y; A += c; x += (p.x + q.x) * c; y += (p.y + q.y) * c; }); return { x: x / (3 * A), y: y / (3 * A), A: Math.abs(A / 2) }; };
    const c0 = { x: B.w / 2, y: B.h / 2 };
    let ps = [{ v: [{ x: 0, y: 0 }, { x: B.w, y: 0 }, { x: B.w, y: B.h }, { x: 0, y: B.h }], c: c0, x: B.x + c0.x, y: B.y + c0.y, tx: B.x + c0.x, ty: B.y + c0.y, r: 0, tr: 0, k: 0 }];
    let stroke = null, id = 0, tears = 0, flying = false, lastRip = 0; const dust = [];
    const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) - 0.5; };
    const jag = (l, s) => hash(l.seed + Math.round(s / 5)) * 5 + Math.sin(s * 0.045 + l.seed) * 3.5;
    const local = (p, X, Y) => { const c = Math.cos(p.r), s = Math.sin(p.r), x = X - p.x, y = Y - p.y; return { x: x * c + y * s + p.c.x, y: -x * s + y * c + p.c.y }; };
    const world = (p, q) => { const c = Math.cos(p.r), s = Math.sin(p.r), x = q.x - p.c.x, y = q.y - p.c.y; return { x: x * c - y * s + p.x, y: x * s + y * c + p.y }; };
    const lineIn = (p, k) => { const a = local(p, k.x, k.y), c = Math.cos(p.r), s = Math.sin(p.r); return { x: a.x, y: a.y, dx: k.dx * c + k.dy * s, dy: -k.dx * s + k.dy * c, seed: k.seed }; };
    const side = (l, q) => (q.x - l.x) * -l.dy + (q.y - l.y) * l.dx, along = (l, q) => (q.x - l.x) * l.dx + (q.y - l.y) * l.dy;
    const meet = (l, a, b) => { const i = side(l, a), j = side(l, b), t = i / (i - j); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; };
    const range = (p, l) => { const s = []; p.v.forEach((a, i) => { const b = p.v[(i + 1) % p.v.length]; if (side(l, a) > 0 !== side(l, b) > 0) s.push(along(l, meet(l, a, b))); }); return s.length === 2 ? s.sort((a, b) => a - b) : null; };
    function split(p, l) { // convex pieces; the ragged edge is drawn from the line, so both halves match
      const out = [[], []]; p.v.forEach((a, i) => { const b = p.v[(i + 1) % p.v.length], A = side(l, a) > 0 ? 1 : 0, Z = side(l, b) > 0 ? 1 : 0; out[A].push(a); if (A !== Z) { const m = meet(l, a, b); out[A].push({ ...m, l }); out[Z].push({ ...m, l: a.l }); } });
      const kids = out.map((v, i) => { const c = cen(v), w = world(p, c), d = i ? 1 : -1, nx = -stroke.dy * d, ny = stroke.dx * d, f = rnd(7, 15); return { v, c, x: w.x, y: w.y, r: p.r, tx: Math.min(W - 30, Math.max(30, w.x + nx * f)), ty: Math.min(H - 150, Math.max(70, w.y + ny * f)), tr: p.r + rnd(0.02, 0.1) * d, k: id }; });
      return kids.some((q) => !(q.c.A > 130)) ? null : kids;
    }
    function trace(p) {
      g.beginPath(); p.v.forEach((a, i) => { const b = p.v[(i + 1) % p.v.length]; i ? g.lineTo(a.x, a.y) : g.moveTo(a.x, a.y); if (a.l) ragged(a.l, along(a.l, a), along(a.l, b)); }); g.closePath();
    }
    function ragged(l, s0, s1, open = () => 0) { const d = s1 > s0 ? 5 : -5; for (let s = Math.ceil(s0 / 5) * 5; d > 0 ? s < s1 : s > s1; s += d) { const j = jag(l, s) + open(s); g.lineTo(l.x + l.dx * s - l.dy * j, l.y + l.dy * s + l.dx * j); } }
    function paint(p, flip = 1) {
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, flip); g.translate(-p.c.x, -p.c.y);
      trace(p); g.shadowColor = "#0009"; g.shadowBlur = 12 * D; g.shadowOffsetY = 4 * D; g.fillStyle = o.paper; g.fill(); g.shadowColor = "transparent";
      g.save(); g.clip(); g.drawImage(sheet, 0, 0, B.w, B.h);
      if (stroke?.dx != null && p.k !== stroke.id) { const l = lineIn(p, stroke), R = range(p, l); if (R && stroke.s > R[0]) { const e = Math.min(stroke.s, R[1]), w = (s) => 1 + 7 * (1 - (s - R[0]) / (e - R[0] || 1)); g.beginPath(); g.moveTo(l.x + l.dx * (R[0] - 9), l.y + l.dy * (R[0] - 9)); ragged(l, R[0] - 9, e, w); g.lineTo(l.x + l.dx * e, l.y + l.dy * e); ragged(l, e, R[0] - 9, (s) => -w(s)); g.closePath(); g.fillStyle = "#1a1214"; g.strokeStyle = "#fffdfb"; g.lineWidth = 3; g.stroke(); g.fill(); } }
      g.lineWidth = 4; g.strokeStyle = "#fffdfb"; g.lineJoin = "round"; p.v.forEach((a, i) => { if (!a.l) return; const b = p.v[(i + 1) % p.v.length]; g.beginPath(); g.moveTo(a.x, a.y); ragged(a.l, along(a.l, a), along(a.l, b)); g.lineTo(b.x, b.y); g.stroke(); });
      g.restore(); if (flip < 0.999) { trace(p); g.fillStyle = `rgba(26,18,20,${(0.4 * (1 - Math.abs(flip))).toFixed(2)})`; g.fill(); } g.restore();
    }
    const p1 = hint("Swipe across the paper to tear it."), fling = button("solid", "Throw the pieces away", toss); fling.hidden = true; words(p1, fling);
    function rip(end) { // cut every piece the swipe has got through
      let cut = 0; ps = ps.flatMap((p) => { if (p.k === stroke.id) return [p]; const l = lineIn(p, stroke), R = range(p, l); if (!R || stroke.s < (end ? R[0] + (R[1] - R[0]) * 0.45 : R[1])) return [p]; const kids = split(p, l); if (!kids) return [p]; cut++;
        for (let i = 0; i < 7; i++) { const s = rnd(R[0], R[1]), w = world(p, { x: l.x + l.dx * s, y: l.y + l.dy * s }); dust.push({ ...w, vx: rnd(-50, 50), vy: rnd(-60, 10), a: 0, s: rnd(1, 2.6) }); } return kids; });
      if (cut) { if (!stroke.hit) { stroke.hit = true; tears++; } puff(1900, 0.6, 0.3, 0.16); p1.textContent = ps.length < 6 ? "Keep going. Smaller." : "Keep tearing, or throw the pieces away."; fling.hidden = ps.length < 6; if (ps.length > 60) toss(); }
    }
    top.tabIndex = 0; top.setAttribute("role", "button"); top.setAttribute("aria-label", "Tear the paper"); top.style.outline = "none"; top.focus({ preventScroll: true });
    top.onkeydown = (e) => { if ((e.key !== "Enter" && e.key !== " ") || flying) return; e.preventDefault(); const a = rnd(0, 3.14); stroke = { id: ++id, seed: rnd(1, 900), x: W / 2 + rnd(-50, 50), y: B.y + B.h / 2 + rnd(-60, 60), dx: Math.cos(a), dy: Math.sin(a), s: 2000 }; rip(true); stroke = null; };
    top.onpointerdown = (e) => { if (flying || stroke) return; e.preventDefault(); try { top.setPointerCapture(e.pointerId); } catch {} stroke = { id: ++id, p: e.pointerId, seed: rnd(1, 900), x: e.clientX, y: e.clientY, s: 0 }; };
    top.onpointermove = (e) => {
      if (!stroke || e.pointerId !== stroke.p) return; const x = e.clientX - stroke.x, y = e.clientY - stroke.y, d = Math.hypot(x, y);
      if (stroke.dx == null) { if (d < 14) return; stroke.dx = x / d; stroke.dy = y / d; }
      const s = x * stroke.dx + y * stroke.dy; if (s <= stroke.s) return; const v = s - stroke.s; stroke.s = s;
      if (performance.now() - lastRip > 32 && ps.some((p) => { if (p.k === stroke.id) return false; const R = range(p, lineIn(p, stroke)); return R && s > R[0] && s < R[1]; })) { lastRip = performance.now(); puff(rnd(2200, 5200), 1.1, Math.min(0.4, 0.1 + v * 0.02), 0.07); }
      rip(false);
    };
    top.onpointerup = top.onpointercancel = (e) => { if (!stroke || e.pointerId !== stroke.p) return; if (stroke.dx != null && e.type === "pointerup") rip(true); stroke = null; };
    function toss() { if (flying) return; flying = true; lit0 = true; keep.hidden = true; stroke = null; words(); puff(700, 0.5, 0.3, 0.5); for (const p of ps) { p.vx = (p.x - W / 2) * rnd(0.4, 1.1) + rnd(-50, 50); p.vy = rnd(-620, -300); p.vr = rnd(-4, 4); p.f = rnd(3, 7); p.a = 0; p.w = rnd(0, 6); } }
    tick = (dt) => {
      if (flying) { for (const p of ps) { p.a += dt; p.vy += (p.vy < 0 ? 760 : 420) * dt; p.vy = Math.min(p.vy, 330); p.vx *= 1 - 0.8 * dt; p.x += (p.vx + Math.sin(p.a * 3 + p.w) * 70) * dt; p.y += p.vy * dt; p.r += p.vr * dt; paint(p, Math.cos(p.a * p.f)); } ps = ps.filter((p) => p.y < H + 260 && !(p.y > H + 40 && p.c.A < 3000)); if (!ps.length) return done(); }
      else for (const p of ps) { const e = 1 - Math.exp(-dt * 11); p.x += (p.tx - p.x) * e; p.y += (p.ty - p.y) * e; p.r += (p.tr - p.r) * e; paint(p); }
      g.fillStyle = "#fffdfb"; for (let i = dust.length; i--; ) { const d = dust[i]; d.a += dt; if (d.a > 0.9) { dust.splice(i, 1); continue; } d.vy += 260 * dt; d.x += d.vx * dt; d.y += d.vy * dt; g.globalAlpha = 1 - d.a / 0.9; g.fillRect(d.x, d.y, d.s, d.s); } g.globalAlpha = 1;
    };
  }

  tick = () => still();
  const begin = () => { if (raf) return; drawSheet(); raf = requestAnimationFrame(loop); };
  choose(); Promise.race([document.fonts?.load(`${o.size}px "${o.font}"`), new Promise((r) => setTimeout(r, 800))]).then(begin, begin);
};
