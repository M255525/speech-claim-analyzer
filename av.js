/* 語調、嘴巴與臉部動作：計算（node 可 require）＋瀏覽器收集
   - 只量「看得到、聽得到的動作」，不判定內心情緒、不辨識身分、不保存影像或聲音，只留每 0.25 秒一組數字。
   - 臉部偵測：MediaPipe Face Landmarker 0.10.21（Apache-2.0）。1.x 版會回傳使用統計給 Google，不要隨意升級。 */
(function(root){
'use strict';
var K = ['vol', 'f0', 'jaw', 'smile', 'down', 'frown', 'brow'], HZ = 4, MAXBIN = 4 * 3600 * HZ;
var NAME = {vol:'音量', f0:'音高', jaw:'嘴巴張開', smile:'嘴角上揚', down:'嘴角下垂', frown:'皺眉', brow:'挑眉'};
var HIGH = {vol:'音量升高', f0:'音高升高', jaw:'嘴巴張大', smile:'嘴角上揚', down:'嘴角下垂', frown:'皺眉', brow:'挑眉'};
var READ = {smile:'常見於愉快，也可能是禮貌或緊張', down:'常見於不悅，也可能只是發音或習慣', frown:'常見於不悅，也可能是專注、用力或光線太亮', brow:'常見於驚訝，也常用來加強語氣'};
var SPAN = {jaw:16, smile:18, down:10, frown:14, brow:14}; // 臉部動作至少要差這麼多才會拉滿，避免把雜訊放大
function num(v, hi){ return v === null || v === undefined || v === '' || !isFinite(+v) ? null : Math.max(0, Math.min(hi, Math.round(+v))); }
function norm(av){ var o = {}; if(av && typeof av === 'object') Object.keys(av).forEach(function(b){ if(!/^\d+$/.test(b) || +b > MAXBIN || !Array.isArray(av[b])) return; o[b] = K.map(function(k, i){ return num(av[b][i], k === 'f0' ? 600 : 100); }); }); return o; }
function binsOf(x){ var a = [], b = Math.ceil(x.t * HZ), e = Math.floor(x.e * HZ); for(; b <= e; b++) a.push(b); return a; }
function quant(a, q){ if(!a.length) return null; a = a.slice().sort(function(p, r){ return p - r; }); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; }
// 個人基準：和鎖定人物自己的平常狀態比，不和別人比
var DEF = {vol:{lo:30, hi:80, hot:65}, f0:{lo:80, hi:320, hot:240}, jaw:{lo:0, hi:45, hot:28}, smile:{lo:0, hi:60, hot:35}, down:{lo:0, hi:40, hot:22}, frown:{lo:0, hi:60, hot:35}, brow:{lo:0, hi:60, hot:35}};
// live＝true：即時顯示用，資料還少時先用一般範圍，橫條才不會停在 0
function base(av, segs, live){
  var c = K.map(function(){ return []; }), tot = 0, got = 0, face = 0;
  segs.forEach(function(x){ binsOf(x).forEach(function(b){ tot++; var v = av[b]; if(!v) return; got++; if(v[2] !== null) face++; v.forEach(function(n, i){ if(n !== null) c[i].push(n); }); }); });
  var r = {tot:tot, got:got, face:face, r:{}};
  K.forEach(function(k, i){ if(live && c[i].length < 20){ r.r[k] = DEF[k]; r.few = true; return; } if(!c[i].length){ r.r[k] = null; return; } r.r[k] = k === 'vol' || k === 'f0' ? {lo:quant(c[i], .1), hi:Math.max(quant(c[i], .95), quant(c[i], .1) + (k === 'vol' ? 8 : 30)), hot:quant(c[i], .75)} : rest(k, c[i]); });
  function rest(k, a){ var lo = quant(a, .1) * .5, hi = Math.max(lo + SPAN[k], quant(a, .95) * 1.1); return {lo:lo, hi:hi, hot:Math.max(lo + (hi - lo) * .55, quant(a, .75))}; }
  return r;
}
function lev(bs, k, v){ var r = bs.r[k]; return v === null || v === undefined || !r ? null : Math.max(0, Math.min(1, (v - r.lo) / (r.hi - r.lo))); }
function at(av, t){
  var b = Math.round(t * HZ), o = {}, any = false;
  K.forEach(function(k, i){ var s = 0, n = 0; for(var d = -1; d <= 1; d++){ var v = av[b + d]; if(v && v[i] !== null){ s += v[i]; n++; } } o[k] = n ? s / n : null; if(n) any = true; });
  var f = []; for(var d = -8; d <= 0; d++){ var v = av[b + d]; if(v && v[1]) f.push(12 * Math.log2(v[1] / 100)); }
  o.swing = null; if(f.length >= 4){ var m = f.reduce(function(a, c){ return a + c; }, 0) / f.length; o.swing = Math.min(1, Math.sqrt(f.reduce(function(a, c){ return a + (c - m) * (c - m); }, 0) / f.length) / 5); }
  o.any = any; return o;
}
function pearson(p){
  var n = p.length, a = 0, b = 0, i; if(n < 3) return null; for(i = 0; i < n; i++){ a += p[i][0]; b += p[i][1]; } a /= n; b /= n;
  var x = 0, y = 0, z = 0; for(i = 0; i < n; i++){ var u = p[i][0] - a, v = p[i][1] - b; x += u * u; y += v * v; z += u * v; } return x < 1e-9 || y < 1e-9 ? null : z / Math.sqrt(x * y);
}
// 嘴型通常比聲音早一點點，所以同一格和下一格聲音都比，取較高者
function binRel(av, bins, i, j, lag){
  var best = null; for(var d = 0; d <= (lag ? 1 : 0); d++){ var p = []; bins.forEach(function(b){ var u = av[b], v = av[b + d]; if(u && v && u[i] !== null && v[j] !== null) p.push([u[i], v[j]]); }); var r = pearson(p); if(r !== null && (!best || r > best.r)) best = {r:r, n:p.length}; } return best || {r:null, n:0};
}
function sync(av, t){ var b = Math.round(t * HZ), a = []; for(var d = -40; d <= 0; d++) a.push(b + d); var r = binRel(av, a, 2, 0, true); return r.n >= 16 ? r.r : null; }
function mean(av, x){ var s = K.map(function(){ return 0; }), n = K.map(function(){ return 0; }); binsOf(x).forEach(function(b){ if(av[b]) av[b].forEach(function(v, i){ if(v !== null){ s[i] += v; n[i]++; } }); }); var o = {}; K.forEach(function(k, i){ o[k] = n[i] >= 2 ? s[i] / n[i] : null; }); return o; }
function word(r){ var a = Math.abs(r); return a < .2 ? '幾乎沒有' : (r > 0 ? '同升同降' : '一升一降') + '，' + (a < .4 ? '弱' : a < .6 ? '中等' : '強'); }
// v(x)：這句用詞的正負向（−3～3）；s(x)：情緒用詞強度（0～3）
function relate(av, segs, v, s){
  var bins = []; segs.forEach(function(x){ bins = bins.concat(binsOf(x)); });
  var ms = segs.map(function(x){ return {m:mean(av, x), v:v(x), s:s(x)}; });
  function sr(k, f){ var p = ms.filter(function(o){ return o.m[k] !== null; }).map(function(o){ return [o.m[k], f(o)]; }); return {r:pearson(p), n:p.length, sent:true}; }
  var L = [
    {id:'sync', a:'嘴巴張開', b:'音量', o:binRel(av, bins, 2, 0, true), tip:'說話時嘴巴越開、聲音通常越大。對不上時，畫面中的臉可能不是正在說話的人。'},
    {id:'tone', a:'音高', b:'音量', o:binRel(av, bins, 1, 0), tip:'強調或激動時，音高和音量常一起升高。'},
    {id:'brow', a:'挑眉', b:'音高', o:binRel(av, bins, 6, 1), tip:'有些人加強語氣時會同時挑眉。'},
    {id:'smile', a:'嘴角上揚', b:'用詞偏正向', o:sr('smile', function(o){ return o.v; }), tip:'說正向的話時，是否也較常帶著笑容。'},
    {id:'frown', a:'皺眉', b:'用詞偏負向', o:sr('frown', function(o){ return Math.max(0, -o.v); }), tip:'說負向的話時，是否也較常皺眉。'},
    {id:'loud', a:'音量', b:'情緒用詞強度', o:sr('vol', function(o){ return o.s; }), tip:'使用情緒字眼時，聲音是否也較大。'}
  ];
  return L.map(function(x){ var need = x.o.sent ? 10 : 60; return {id:x.id, a:x.a, b:x.b, tip:x.tip, n:x.o.n, sent:!!x.o.sent, ok:x.o.n >= need && x.o.r !== null, r:x.o.r, why:x.o.n < need ? '資料不足' : '沒有變化可比', word:x.o.r === null ? '' : word(x.o.r)}; });
}
function hot(bs, o){ return K.filter(function(k){ var r = bs.r[k]; return r && o[k] !== null && o[k] !== undefined && o[k] > r.hot && lev(bs, k, o[k]) > .55; }); }
// 這個人在哪些時刻最明顯（彼此至少隔 3 秒）
function peaks(av, segs, k, n){
  var i = K.indexOf(k), a = []; segs.forEach(function(x){ binsOf(x).forEach(function(b){ var s = 0, m = 0; for(var d = -1; d <= 1; d++) if(av[b + d] && av[b + d][i] !== null){ s += av[b + d][i]; m++; } if(m >= 2) a.push([b, s / m]); }); });
  if(a.length < 8) return []; a.sort(function(p, q){ return q[1] - p[1] || p[0] - q[0]; }); var mid = a[Math.floor(a.length / 2)][1], out = [];
  for(var j = 0; j < a.length && out.length < n; j++){ if(a[j][1] - mid < (k === 'f0' ? 15 : 6)) break; if(!out.some(function(b){ return Math.abs(b - a[j][0]) < 3 * HZ; })) out.push(a[j][0]); }
  return out.map(function(b){ return b / HZ; }).sort(function(p, q){ return p - q; });
}
// 和哪些項目最常一起變化
function partners(av, segs, k){
  var i = K.indexOf(k), bins = []; segs.forEach(function(x){ bins = bins.concat(binsOf(x)); });
  return K.filter(function(q){ return q !== k; }).map(function(q){ var r = binRel(av, bins, i, K.indexOf(q)); return {k:q, r:r.r, n:r.n}; }).filter(function(o){ return o.n >= 60 && o.r !== null && Math.abs(o.r) >= .2; }).sort(function(a, b){ return Math.abs(b.r) - Math.abs(a.r); }).slice(0, 2);
}
function describe(av, bs, x){ var m = mean(av, x); return hot(bs, m).map(function(k){ return HIGH[k]; }); }

// 虛構範例用的模擬數值
function fake(segs, v){
  var o = {}, end = segs.length ? segs[segs.length - 1].e : 0;
  for(var b = 1; b <= end * HZ; b++){
    var t = b / HZ, x = segs.filter(function(s){ return s.t <= t && t <= s.e; })[0], w = Math.abs(Math.sin(b * 1.7) * .6 + Math.sin(b * .63) * .4);
    if(!x){ o[b] = [12, null, 4, 12, 5, 10, 10]; continue; }
    var e = v(x), low = x.spk === '林經理', j = Math.round(8 + w * 38 + Math.abs(e) * 3);
    o[b] = [Math.round(42 + w * 26 + Math.abs(e) * 6), Math.round((low ? 118 : 195) + w * 28 + Math.abs(e) * 12 + Math.sin(b * .31) * 9), j, Math.round(14 + Math.max(0, e) * 16 + Math.sin(b * .21) * 5), Math.round(6 + Math.max(0, -e) * 5), Math.round(12 + Math.max(0, -e) * 18 + Math.cos(b * .17) * 5), Math.round(14 + Math.abs(e) * 8 + w * 10)];
  } return norm(o);
}

/* ---------- 瀏覽器收集 ---------- */
var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21', MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
var mk = null, conn = null;
function loadFace(){
  if(mk) return mk;
  mk = import(CDN + '/vision_bundle.mjs').then(async function(M){
    var fs = await M.FilesetResolver.forVisionTasks(CDN + '/wasm'), F = M.FaceLandmarker, opt = function(d){ return {baseOptions:{modelAssetPath:MODEL, delegate:d}, outputFaceBlendshapes:true, runningMode:'VIDEO', numFaces:4}; };
    conn = {lips:F.FACE_LANDMARKS_LIPS, line:[].concat(F.FACE_LANDMARKS_FACE_OVAL, F.FACE_LANDMARKS_LEFT_EYE, F.FACE_LANDMARKS_RIGHT_EYE), brow:[].concat(F.FACE_LANDMARKS_LEFT_EYEBROW, F.FACE_LANDMARKS_RIGHT_EYEBROW)};
    try{ return await F.createFromOptions(fs, opt('GPU')); }catch(e){ return F.createFromOptions(fs, opt('CPU')); }
  });
  mk.catch(function(){ mk = null; }); return mk;
}
function pitch(buf, sr){
  var q = Math.max(1, Math.round(sr / 12000)), n = Math.floor(buf.length / q), x = new Float32Array(n), i, j, e = 0; for(i = 0; i < n; i++){ var s = 0; for(j = 0; j < q; j++) s += buf[i * q + j]; x[i] = s / q; e += x[i] * x[i]; }
  if(Math.sqrt(e / n) < .004) return null; var fs = sr / q, lo = Math.floor(fs / 400), hi = Math.min(Math.ceil(fs / 70), n >> 1), c = [], best = 0, m = n - hi;
  for(var L = lo; L <= hi; L++){ var a = 0, p = 0, r = 0; for(i = 0; i < m; i++){ a += x[i] * x[i + L]; p += x[i] * x[i]; r += x[i + L] * x[i + L]; } c[L] = a / (Math.sqrt(p * r) + 1e-9); if(c[L] > best) best = c[L]; }
  if(best < .55) return null; for(L = lo + 1; L < hi; L++) if(c[L] > best * .9 && c[L] >= c[L - 1] && c[L] >= c[L + 1]) return fs / L; return null;
}
function boxOf(lm){ var a = 1, b = 0, c = 1, d = 0; lm.forEach(function(p){ a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }); return {x:(a + b) / 2, s:(b - a) * (d - c)}; }
function shapes(cat){ var m = {}; cat.forEach(function(c){ m[c.categoryName] = c.score; }); function p(a){ return ((m[a + 'Left'] || 0) + (m[a + 'Right'] || 0)) * 50; } return {jaw:(m.jawOpen || 0) * 100, smile:p('mouthSmile'), down:p('mouthFrown'), frown:p('browDown'), brow:Math.max((m.browInnerUp || 0) * 100, p('browOuterUp'))}; }
// 看一格畫面：回傳選定那張臉的動作
function look(face, v, pick){
  var d = face.detectForVideo(v, look.t = Math.max((look.t || 0) + 1, performance.now())), L = d.faceLandmarks || [], k = 0, r = {n:L.length, face:null, lm:null};
  if(L.length){ var bx = L.map(boxOf); bx.forEach(function(b, i){ if(pick === 'left' ? b.x < bx[k].x : pick === 'right' ? b.x > bx[k].x : b.s > bx[k].s) k = i; }); r.face = shapes(d.faceBlendshapes[k].categories); r.lm = L[k]; r.ar = v.videoWidth / v.videoHeight; }
  return r;
}
/* ---------- 上傳的檔案 ---------- */
async function decode(file){ var ab = await file.arrayBuffer(), O = window.OfflineAudioContext, c = new O(1, 16000, 16000), b = await c.decodeAudioData(ab), n = b.length, out = new Float32Array(n), k = b.numberOfChannels; for(var j = 0; j < k; j++){ var d = b.getChannelData(j); for(var i = 0; i < n; i++) out[i] += d[i] / k; } return out; }
// 整段聲音一次算完：每 0.25 秒一組 [音量, 音高]
async function voice(pcm, sr, put, alive, prog){
  var N = Math.floor(pcm.length / sr * HZ), w = Math.round(sr * .085), t0 = performance.now();
  for(var b = 0; b <= N; b++){
    var a = Math.max(0, Math.min(pcm.length - w, Math.round(b / HZ * sr - w / 2))), x = pcm.subarray(a, a + w), m = 0, sa = Math.max(0, a - w), sb = Math.min(pcm.length, a + 2 * w), e = 0;
    for(var i = sa; i < sb; i += 2){ e += pcm[i] * pcm[i]; m++; }
    put(b, Math.max(0, Math.min(100, (20 * Math.log10(Math.sqrt(e / Math.max(1, m)) + 1e-6) + 60) / 60 * 100)), pitch(x, sr));
    if(performance.now() - t0 > 30){ if(prog) prog(b / N); await new Promise(function(r){ setTimeout(r, 0); }); if(!alive()) return false; t0 = performance.now(); }
  } return true;
}
function wav(pcm, sr, a, b){
  var i0 = Math.max(0, Math.floor(a * sr)), i1 = Math.min(pcm.length, Math.ceil(b * sr)), n = Math.max(0, i1 - i0), B = new ArrayBuffer(44 + n * 2), d = new DataView(B), s = function(o, t){ for(var i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true);
  for(var i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i0 + i])) * 32767, true); return B;
}
// 沒有逐字稿時，依停頓把聲音切成一段一段
function splitVoice(av, end){
  var v = []; Object.keys(av).forEach(function(b){ if(av[b][0] !== null) v.push(av[b][0]); }); if(!v.length) return []; var lo = quant(v, .1), hi = quant(v, .9), th = hi - lo < 8 ? Math.min(lo, 20) : lo + (hi - lo) * .35, out = [], s = null, q = 0, N = Math.floor(end * HZ);
  for(var b = 0; b <= N; b++){ var on = av[b] && av[b][0] !== null && av[b][0] > th; if(on){ if(s === null) s = b; q = 0; } else if(s !== null) q++; if(s !== null && (q >= 2 || b === N || b - s >= 15 * HZ)){ var e = (b - q) / HZ + .2, a = s / HZ; if(e - a >= .5) out.push({t:Math.max(.05, a), e:Math.min(end, e)}); s = null; q = 0; } } return out;
}
var cap = {on:false};
function can(){ return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.CropTarget); }
async function start(el, o){
  if(cap.on) return; if(!can()) throw new Error('這個瀏覽器不支援。請改用電腦版 Chrome 或 Edge。');
  var st; loadFace().catch(function(){});
  try{ st = await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15, displaySurface:'browser'}, audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false, suppressLocalAudioPlayback:false}, preferCurrentTab:true, selfBrowserSurface:'include', surfaceSwitching:'exclude'}); }
  catch(e){ throw new Error(e.name === 'NotAllowedError' ? '沒有開始：分享被取消或被拒絕。' : '無法分享畫面：' + e.message); }
  var tr = st.getVideoTracks()[0], me = cap = {on:true, st:st}, fin = function(){ stop(); if(o.onEnd) o.onEnd(); };
  try{
    try{ await tr.cropTo(await CropTarget.fromElement(el)); }catch(e){ throw new Error('請選「這個分頁」，不要選其他分頁、視窗或整個螢幕。'); }
    var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([tr]); await v.play();
    var au = st.getAudioTracks()[0], an = null, buf; if(au){ me.ctx = new AudioContext(); await me.ctx.resume(); an = me.ctx.createAnalyser(); an.fftSize = 4096; me.ctx.createMediaStreamSource(new MediaStream([au])).connect(an); buf = new Float32Array(an.fftSize); }
    var face; try{ face = await loadFace(); }catch(e){ throw new Error('臉部偵測元件載入失敗，請檢查網路後再試。'); }
    if(!me.on) return; tr.addEventListener('ended', fin); var last = 0;
    me.tm = setInterval(function(){
      var r = {vol:null, f0:null, face:null, lm:null, n:0}, now = performance.now();
      if(an){ an.getFloatTimeDomainData(buf); var e = 0; for(var i = 0; i < buf.length; i++) e += buf[i] * buf[i]; var db = 20 * Math.log10(Math.sqrt(e / buf.length) + 1e-6); r.vol = Math.max(0, Math.min(100, (db + 60) / 60 * 100)); r.f0 = pitch(buf, me.ctx.sampleRate); }
      if(v.readyState >= 2 && v.videoWidth > 8 && now > last){ last = now; try{
        var g = look(face, v, o.pick()); r.n = g.n; r.face = g.face; r.lm = g.lm; r.ar = g.ar; }catch(x){ me.err = x; } }
      o.onFrame(r);
    }, 110);
    return {audio:!!au};
  }catch(e){ if(cap === me) stop(); throw e; }
}
function stop(){ var c = cap; cap = {on:false}; c.on = false; clearInterval(c.tm); if(c.st) c.st.getTracks().forEach(function(t){ t.stop(); }); if(c.ctx) c.ctx.close().catch(function(){}); }

var API = {K:K, HZ:HZ, NAME:NAME, HIGH:HIGH, READ:READ, norm:norm, base:base, lev:lev, at:at, pearson:pearson, sync:sync, mean:mean, relate:relate, hot:hot, describe:describe, peaks:peaks, partners:partners, word:word, fake:fake, pitch:pitch, binsOf:binsOf, can:can, loadFace:loadFace, look:look, decode:decode, voice:voice, wav:wav, splitVoice:splitVoice, start:start, stop:stop, active:function(){ return cap.on; }, conn:function(){ return conn; }};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.SCAV = API;
})(typeof window !== 'undefined' ? window : this);
