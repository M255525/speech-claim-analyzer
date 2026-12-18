/* 口語陳述心理分析：畫面
   標準五件套（跑馬燈、⚙ 常用設定、首訪警語、手冊＋創作者、PWA＋訪客數）＋主功能。
   標記規則、提示詞、AI 回覆清理都在 engine.js（window.SCA）。 */
(function(){
'use strict';
var E = window.SCA, A = window.SCAV, PFX = 'sca.', APP = 'speech-claim-analyzer';
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); return true; }catch(e){ return false; } }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function r1(v){ return Math.round(v * 10) / 10; }

var COUNTER = 'https://visitor-badge.laobi.icu/badge?page_id=m255525.speechclaimanalyzer';
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
var TABS = [['source', '1 選影片'], ['live', '2 即時分析'], ['report', '3 報告'], ['about', '學理與限制']];
var SRC = {ai:'AI 讀取 YouTube', file:'AI 讀取上傳的檔案', raw:'沒有逐字稿，只分析聲音與臉部', paste:'貼上的逐字稿', sample:'虛構範例'};

/* ---------- 資料 ---------- */
function blank(){ return {vid:'', url:'', title:'', range:['', ''], src:'', segs:[], spk:{}, target:'', an:{}, sum:null, edits:0, model:'', av:{}, avVid:'', avOn:null, file:null}; }
function normState(s){
  var b = blank(); s = s && typeof s === 'object' ? s : {};
  ['url', 'title', 'target', 'model'].forEach(function(k){ b[k] = String(s[k] || '').slice(0, 300); });
  b.vid = E.videoId(b.url); b.src = SRC[s.src] ? s.src : ''; b.edits = Math.max(0, +s.edits || 0);
  if(Array.isArray(s.range)) b.range = [String(s.range[0] || '').slice(0, 10), String(s.range[1] || '').slice(0, 10)];
  b.avOn = typeof s.avOn === 'boolean' ? s.avOn : null;
  b.segs = E.normSegs(s.segs);
  if(s.spk) Object.keys(s.spk).forEach(function(k){ b.spk[k] = String(s.spk[k]).slice(0, 60); });
  b.segs.forEach(function(x){
    var a = s.an && s.an[x.id]; if(!a || !Array.isArray(a.tags)){ b.an[x.id] = E.ruleAnalyze(x.text); return; }
    var c = E.cleanAi(a, x.text); c.src = a.src === 'ai' ? 'ai' : 'rule'; c.edited = !!a.edited; delete c.dropped; b.an[x.id] = c;
  });
  b.av = A.norm(s.av); b.avVid = String(s.avVid || '').slice(0, 260);
  if(s.file && typeof s.file === 'object' && s.file.name) b.file = {name:String(s.file.name).slice(0, 200), size:Math.max(0, +s.file.size || 0), dur:Math.max(0, +s.file.dur || 0), kind:s.file.kind === 'audio' ? 'audio' : 'video'};
  if(s.sum){ b.sum = E.cleanSummary(s.sum, b.segs); b.sum.demo = !!s.sum.demo; }
  if(b.src === 'sample' && !Object.keys(b.av).length) b.av = A.fake(b.segs, function(x){ return E.emoV(b.an[x.id].emo); }); // 舊版存的範例補上模擬數值
  if(!b.segs.some(function(x){ return x.spk === b.target; })) b.target = mainSpk(b.segs);
  return b;
}
function mainSpk(segs){ var c = {}, best = ''; segs.forEach(function(x){ c[x.spk] = (c[x.spk] || 0) + E.chars(x.text); if(!best || c[x.spk] > c[best]) best = x.spk; }); return best; }
var S = normState(lsJson('state', null));
var V = {tab:S.segs.length ? lsGet('tab') || 'live' : 'source', t:0, all:lsGet('all') === '1', only:lsGet('only') === '1', busy:false, msg:'', bad:false};
if(!TABS.some(function(t){ return t[0] === V.tab; })) V.tab = 'source';
var saveWarned = false;
function save(){ if(!lsSet('state', JSON.stringify(S)) && !saveWarned){ saveWarned = true; toast('瀏覽器空間不足，請到 ⚙ 下載備份檔'); } }
function mine(){ return S.segs.filter(function(x){ return x.spk === S.target; }); }
function seg(id){ return S.segs.filter(function(x){ return x.id === id; })[0]; }
function setSegs(segs, o){
  S.segs = segs; S.an = {}; segs.forEach(function(x){ S.an[x.id] = E.ruleAnalyze(x.text); });
  S.spk = o.spk || {}; S.src = o.src; S.title = o.title || ''; S.target = o.target || mainSpk(segs); S.sum = o.sum || null; S.edits = 0; S.model = o.model || '';
  if(S.src === 'sample'){ S.av = A.fake(segs, segV); S.avVid = 'sample'; } else if(!mediaKey() || S.avVid !== mediaKey()){ S.av = {}; S.avVid = ''; }
  V.t = 0; save();
}
function mediaKey(){ return S.file ? 'file:' + S.file.name + ':' + S.file.size : S.vid; }
// 音量、音高、嘴型、臉部：由使用者勾選。上傳檔案與範例預設開，YouTube 預設關（可能不符合 YouTube 開發者政策）
function avOn(){ return S.avOn === null ? S.src === 'sample' || !!S.file : S.avOn; }
function isRaw(){ return S.src === 'raw'; }
function segV(x){ return E.emoV(S.an[x.id].emo); }
function segN(x){ return S.an[x.id].emo.n; }

/* ---------- 分頁 1：來源 ---------- */
function sourceHTML(){
  var c = window.TOOL_AI.cfg(), g = c.provider === 'gemini' && c.key;
  var f = S.file;
  return '<div class="two"><div class="card"><h3>貼上 YouTube 網址</h3><label class="fld">影片網址<input id="url" type="url" inputmode="url" value="' + esc(S.url) + '" placeholder="https://www.youtube.com/watch?v=…"></label>' + (S.segs.length || S.url || f ? '<div class="btns"><button class="btn alt danger" data-act="clear">清除內容</button></div>' : '') + '</div>' +
    '<div class="card" id="drop"><h3>或上傳影片、聲音</h3><p>支援 MP4、WebM、MP3、M4A、WAV 等。檔案留在你的電腦，語調和臉部會自動分析，<b>不用分享畫面</b>。</p><p class="small">⚠ 請確認你有權使用這個檔案，並已取得影片中當事人的同意。</p><div class="btns"><button class="btn" data-act="pickFile">' + (f ? '換一個檔案' : '選擇檔案') + '</button>' + (f ? '<button class="btn alt" data-act="rawGo">不轉文字，直接看語調與臉部</button>' : '') + '</div><p class="small" id="fileNote"></p></div></div>' +
    '<div class="two"><div class="card"><h3>讓 AI 轉成逐字稿</h3><p>由 Gemini（Google 的 AI）聽內容，自動分出誰在說話、每句的時間。' + (f ? '只會把<b>聲音</b>傳給 Gemini，不會傳畫面。' : 'YouTube 影片必須是<b>公開</b>的，不公開或私人影片讀不到。') + '</p>' +
      '<div class="rng"><label class="fld">從哪裡開始<input id="r0" value="' + esc(S.range[0]) + '" placeholder="0:00" autocomplete="off"></label><label class="fld">到哪裡結束<input id="r1" value="' + esc(S.range[1]) + '" placeholder="全部" autocomplete="off"></label></div>' +
      '<p class="small">' + (f ? '不填就是整個檔案，工具會每 5 分鐘分段讀取。' : '超過 10 分鐘的影片，建議填結束時間，工具會每 10 分鐘分段讀取，比較不會漏句。') + '</p>' +
      '<p class="small">金鑰：' + (g ? '已設定（' + esc(window.TOOL_AI.status()) + '）' : '尚未設定 Gemini 金鑰。') + ' <button class="linkbtn" data-act="aiset">' + (g ? '更改' : '前往設定') + '</button></p>' +
      '<div class="btns"><button class="btn" data-act="read"' + (V.busy ? ' disabled' : '') + '>' + (f ? '開始讀取檔案' : '開始讀取影片') + '</button>' + (V.busy ? '<button class="btn alt" data-act="stop">停止</button>' : '') + '</div></div>' +
    '<div class="card"><h3>或貼上逐字稿</h3><p>不用金鑰。可貼 YouTube「顯示轉錄稿」的內容、字幕檔（SRT、VTT），或含「姓名：」的文字。</p><label class="fld">逐字稿<textarea id="paste" rows="6" placeholder="0:05 主持人：歡迎來到今天的節目。&#10;0:09 王先生：大家好。"></textarea></label>' +
      '<div class="btns"><button class="btn" data-act="paste">使用這份逐字稿</button><button class="btn alt" data-act="copyTrans">複製提示詞給 Gemini</button></div><p class="small">沒有金鑰時，可以把提示詞貼到 Gemini 網頁版，再把它的回覆整段貼回上面。</p></div></div>' +
    '<div id="srcMsg">' + msgHTML() + '</div>' +
    '<div class="card"><h3>先看範例</h3><p>一段虛構的設備說明會，可以直接看到即時標記與報告。</p><div class="btns"><button class="btn alt" data-act="sample">載入範例</button></div></div>';
}
function msgHTML(){ return V.msg ? '<div class="msg' + (V.bad ? ' bad' : '') + '" role="status">' + esc(V.msg) + '</div>' : ''; }
function say(m, bad){ V.msg = m; V.bad = !!bad; ['srcMsg', 'liveMsg'].forEach(function(id){ if($(id)) $(id).innerHTML = msgHTML(); }); }

/* ---------- Gemini 讀 YouTube ---------- */
var ctl = null;
async function readVideo(){
  readForm(); var c = window.TOOL_AI.cfg(), fl = S.file;
  if(fl && !FILE){ say('請重新選擇檔案「' + fl.name + '」。檔案不會存在瀏覽器裡，重新整理後要再選一次。', true); return; }
  if(!fl && !S.vid){ say('請先貼上正確的 YouTube 影片網址，或上傳影片、聲音。', true); $('url').focus(); return; }
  if(c.provider !== 'gemini' || !c.key){ say('轉成逐字稿需要 Gemini 金鑰。請按「前往設定」，AI 服務選 Gemini 並填入金鑰；或改用右邊的貼上逐字稿。', true); return; }
  var from = S.range[0] ? E.parseTime(S.range[0]) : 0, to = S.range[1] ? E.parseTime(S.range[1]) : NaN;
  if(!isFinite(from) || (S.range[1] && !(to > from))){ say('時間格式看不懂，請用「分:秒」，例如 12:30，而且結束要晚於開始。', true); return; }
  if(S.segs.length && S.src !== 'sample' && !window.confirm('重新讀取會取代目前的逐字稿和標記，要繼續嗎？')) return;
  if(fl){ if(!isFinite(to) || to > fl.dur) to = fl.dur; if(from >= to){ say('開始時間超過檔案長度。', true); return; } }
  V.busy = true; ctl = new AbortController(); render();
  var all = [], spk = {}, pos = from, err = '', cut = false, vid = S.vid, STEP = fl ? 300 : 600, pcm = null, model = window.TOOL_AI.geminiModelFix((c.modelCustom || '').trim() || c.model || window.TOOL_AI.PROVIDERS.gemini.models[0][0]);
  try{
    if(fl){ say('正在取出聲音…'); pcm = await filePcm(); }
    for(var i = 0; i < 90; i++){
      var end = isFinite(to) ? Math.min(pos + STEP, to) : NaN, whole = !pos && !isFinite(end);
      say('正在讀取' + (fl ? '聲音 ' : '') + (whole ? '整支影片' : ' ' + E.fmt(pos) + '–' + (isFinite(end) ? E.fmt(end) : '結尾')) + '，可能要幾分鐘，請不要關閉頁面…' + (all.length ? '（已完成 ' + all.length + ' 句）' : ''));
      var known = Object.keys(spk).map(function(k){ return k + '（' + spk[k] + '）'; }).join('、');
      var txt = fl ? await geminiAudio(c.key, model, A.wav(pcm, 16000, pos, end), E.transcribePrompt({clip:true, known:known}), ctl.signal) : await geminiVideo(c.key, model, vid, pos, end, E.transcribePrompt({range:whole ? '' : E.fmt(pos) + ' 到 ' + (isFinite(end) ? E.fmt(end) : '結尾'), known:known}), ctl.signal);
      var j = E.salvage(txt, 'segments'), items = fl ? shift(j.items, pos, end) : E.fixOffset(j.items, pos);
      if(j.obj && Array.isArray(j.obj.speakers)) j.obj.speakers.forEach(function(x){ if(x && x.id && !spk[x.id]) spk[String(x.id)] = String(x.desc || '').slice(0, 60); });
      items.forEach(function(x){ if(x && x.s && spk[x.s] == null) spk[x.s] = ''; });
      all = all.concat(items);
      if(j.cut){ var last = items.length ? E.parseTime(items[items.length - 1].e || items[items.length - 1].t) : NaN; if(last > pos + 20){ pos = last; continue; } cut = true; if(!isFinite(end)) break; }
      if(!isFinite(end) || end >= to) break;
      pos = end;
    }
  }catch(e){ err = e.name === 'AbortError' ? '已停止' : e.message; }
  V.busy = false;
  var segs = E.normSegs(all);
  if(!segs.length){ render(); say(err ? '讀取失敗：' + err : '沒有讀到任何說話內容。' + (fl ? '請確認檔案裡有人說話。' : '請確認影片是公開的，而且有人說話。'), true); return; }
  setSegs(segs, {src:fl ? 'file' : 'ai', spk:spk, model:model}); goTab('live', true);
  say((err ? '讀取中斷（' + err + '），先保留已完成的 ' : '讀取完成，共 ') + segs.length + ' 句。' + (cut ? '有些段落回覆不完整，可能漏句。' : '') + '請確認鎖定的人物是否正確，再按「AI 深入分析」。', !!err || cut);
}
function shift(items, start, end){ return items.filter(function(x){ return x && isFinite(E.parseTime(x.t)); }).map(function(x){ var o = {}; Object.keys(x).forEach(function(k){ o[k] = x[k]; }); o.t = Math.min(end, E.parseTime(x.t) + start); var e = E.parseTime(x.e); if(isFinite(e)) o.e = Math.min(end, e + start); return o; }); }
async function geminiAudio(key, model, buf, prompt, signal){
  var b64 = await new Promise(function(ok, no){ var r = new FileReader(); r.onload = function(){ ok(r.result.split(',')[1]); }; r.onerror = function(){ no(new Error('聲音轉換失敗')); }; r.readAsDataURL(new Blob([buf], {type:'audio/wav'})); });
  var r = await post('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {'content-type':'application/json', 'x-goog-api-key':key}, {contents:[{role:'user', parts:[{inlineData:{mimeType:'audio/wav', data:b64}}, {text:prompt}]}], generationConfig:{responseMimeType:'application/json', maxOutputTokens:65536}}, signal);
  if(!r.ok) throw new Error(friendly(r)); return gemText(r.j);
}
function gemText(j){ var cd = j.candidates && j.candidates[0], t = ((cd && cd.content && cd.content.parts) || []).filter(function(p){ return !p.thought; }).map(function(p){ return p.text || ''; }).join(''); if(!t) throw new Error('AI 沒有回傳內容' + (cd && cd.finishReason ? '（' + cd.finishReason + '）' : '')); return t; }

/* ---------- 上傳的檔案：留在記憶體，不存進瀏覽器 ---------- */
var FILE = null;
function dropFile(){ if(!FILE) return; var f = FILE; FILE = null; if(f.sv){ f.sv.pause(); f.sv.removeAttribute('src'); } clearInterval(f.tm); URL.revokeObjectURL(f.url); }
async function filePcm(){ var f = FILE; if(!f) throw new Error('請重新選擇檔案'); if(!f.pcm) f.pcm = A.decode(f.file).catch(function(){ f.pcm = null; throw new Error('這個檔案沒有可讀取的聲音，或格式不支援'); }); return f.pcm; }
function pickFile(){ var i = document.createElement('input'); i.type = 'file'; i.accept = 'video/*,audio/*,.m4a,.mkv'; i.id = 'mediaFile'; i.hidden = true; document.body.appendChild(i); i.addEventListener('change', function(){ if(i.files[0]) useFile(i.files[0]); i.remove(); }); i.click(); }
async function useFile(file){
  if(V.busy){ toast('讀取進行中，請先停止'); return; }
  if(file.size > 1.5e9){ say('檔案超過 1.5 GB，瀏覽器可能無法處理。請先剪短或壓縮。', true); return; }
  var url = URL.createObjectURL(file), key = 'file:' + file.name.slice(0, 200) + ':' + file.size, m = document.createElement('video'); m.preload = 'metadata'; m.muted = true;
  var ok = await new Promise(function(r){ m.onloadedmetadata = function(){ r(true); }; m.onerror = function(){ r(false); }; setTimeout(function(){ r(false); }, 20000); m.src = url; });
  if(!ok){ URL.revokeObjectURL(url); say('瀏覽器讀不懂這個檔案，請轉成 MP4、WebM、MP3 或 WAV。', true); return; }
  var dur = m.duration; if(!isFinite(dur)){ dur = await new Promise(function(r){ m.ondurationchange = function(){ if(isFinite(m.duration)) r(m.duration); }; m.currentTime = 1e7; setTimeout(function(){ r(0); }, 5000); }); }
  var kind = m.videoWidth ? 'video' : 'audio', same = mediaKey() === key; m.removeAttribute('src');
  if(!dur){ URL.revokeObjectURL(url); say('讀不到檔案長度，請轉檔後再試。', true); return; }
  if(dur > 4 * 3600){ URL.revokeObjectURL(url); say('檔案超過 4 小時，請先剪短。', true); return; }
  if(!same && S.segs.length && S.src !== 'sample' && !window.confirm('換檔案會取代目前的影片、逐字稿和標記，要繼續嗎？')){ URL.revokeObjectURL(url); return; }
  if(A.active()) A.stop(); dropFile(); if(!same){ S = blank(); V.t = 0; }
  S.file = {name:file.name.slice(0, 200), size:file.size, dur:dur, kind:kind}; S.avVid = key; FILE = {file:file, url:url, voice:0, scan:kind === 'video' ? 0 : 1, kind:kind, dur:dur}; AV.err = ''; AV.lm = null; V.msg = ''; save();
  if($('url')) $('url').value = '';
  if(V.tab === 'live' && S.segs.length) render(); else goTab('source', true);
  prepFile();
}
function setBin(b, i, v){ var a = S.av[b] || (S.av[b] = [null, null, null, null, null, null, null]); a[i] = v === null || v === undefined ? null : Math.round(v); }
function hasFace(b){ var a = S.av[b]; return !!(a && a[2] !== null); }
async function prepFile(){
  var f = FILE, owner = S; note();
  f.ready = (async function(){
    var N = Math.floor(f.dur * A.HZ), have = 0; for(var b = 0; b <= N; b++) if(S.av[b] && S.av[b][0] !== null) have++;
    if(have < N * .95){ var pcm = await filePcm(); if(FILE !== f) return; await A.voice(pcm, 16000, function(b, v, p){ setBin(b, 0, v); setBin(b, 1, p); }, function(){ return FILE === f && S === owner; }, function(p){ f.voice = p; note(); }); }
    if(FILE === f){ f.voice = 1; AV.dirty = true; save(); note(); if(V.tab === 'live') drawAv(); }
  })().catch(function(e){ if(FILE === f){ f.voice = -1; note(); } });
  if(f.kind === 'video') scanFace(f, owner); await f.ready;
}
// 背景用 4 倍速先看完整支影片；主畫面播放時先讓給即時偵測
async function scanFace(f, owner){
  var face; try{ face = await A.loadFace(); }catch(e){ if(FILE === f){ f.scan = -1; AV.err = '臉部偵測元件載入失敗，請檢查網路後重新選擇檔案。'; note(); } return; }
  if(FILE !== f) return; f.face = face; var v = f.sv = document.createElement('video'), N = Math.floor(f.dur * A.HZ), last = -1; v.muted = true; v.playsInline = true; v.src = f.url; v.playbackRate = 4; clearInterval(f.tm); var tick = 0;
  function next(b){ while(b <= N && f.seen[b]) b++; return b; } f.seen = {}; for(var i = 0; i <= N; i++) if(hasFace(i)) f.seen[i] = 1;
  f.tm = setInterval(function(){
    if(FILE !== f || S !== owner){ clearInterval(f.tm); v.pause(); return; }
    if(!avOn() || PL.mode === 'file' && PL.yt && PL.yt.getPlayerState() === 1){ if(!v.paused) v.pause(); return; }
    var b = Math.round(v.currentTime * A.HZ), nx = next(Math.max(0, f.pos || 0)); f.scan = Math.min(1, nx / Math.max(1, N - 1));
    if(nx >= N - 1 || v.ended){ clearInterval(f.tm); v.pause(); f.scan = 1; AV.dirty = true; save(); note(); if(V.tab === 'live') drawAv(); return; }
    if(nx - b > 8 && !v.seeking){ v.currentTime = nx / A.HZ; return; }
    if(v.paused && !v.seeking) v.play().catch(function(){});
    if(v.readyState >= 2 && !v.seeking && b !== last){ var gap = last >= 0 && b > last ? b - last : 1; last = b; f.pos = b; f.seen[b] = 1;
      if(gap > 2 && gap < 12 && v.playbackRate > 1) v.playbackRate = Math.max(1, v.playbackRate * .7); // 電腦較慢就自動放慢，避免漏格
      try{ var r = A.look(face, v, AV.pick); putFace(b, r.face); for(var z = 1; z <= 2 && z < Math.max(2, gap + 1) && b - z >= 0; z++) if(!f.seen[b - z]){ f.seen[b - z] = 1; putFace(b - z, r.face); } }catch(e){} }
    if(++tick % 40 === 0){ AV.dirty = true; note(); if(V.tab === 'live') drawAv(); } if(tick % 400 === 0) save();
  }, 40);
}
function putFace(b, f){ ['jaw', 'smile', 'down', 'frown', 'brow'].forEach(function(k, i){ setBin(b, i + 2, f ? f[k] : null); }); }
function fileState(){
  if(!S.file) return ''; if(!FILE) return '檔案不會存在瀏覽器裡，要播放請重新選擇。';
  var a = FILE.voice < 0 ? '沒有可分析的聲音' : FILE.voice >= 1 ? '語調完成' : '語調 ' + Math.round(FILE.voice * 100) + '%'; return a + (FILE.kind === 'audio' ? '，聲音檔沒有畫面' : FILE.scan < 0 ? '，臉部元件載入失敗' : FILE.scan >= 1 ? '，臉部完成' : '，臉部 ' + Math.round(FILE.scan * 100) + '%');
}
function note(){ if($('fileNote')) $('fileNote').textContent = S.file ? S.file.name + '（' + E.fmt(S.file.dur) + '）｜' + fileState() : '也可以把檔案拖曳到這裡。'; if($('avNote') && S.file) $('avNote').textContent = fileState(); }
async function rawGo(){
  if(!FILE){ say('請先選擇檔案。', true); return; } if(S.segs.length && !isRaw() && S.src !== 'sample' && !window.confirm('這會取代目前的逐字稿和標記，要繼續嗎？')) return;
  var f = FILE; say('正在分析語調…'); await f.ready; if(FILE !== f) return;
  var p = A.splitVoice(S.av, f.dur).map(function(x){ return {t:x.t, e:x.e, spk:'全部聲音', text:'（未轉文字）'}; }); if(!p.length) p = [{t:.05, e:f.dur, spk:'全部聲音', text:'（未轉文字）'}];
  S.avOn = true; setSegs(E.normSegs(p), {src:'raw'}); goTab('live', true); say('目前只有語調與臉部。需要逐句分析時，請回到「選影片」轉成逐字稿。');
}

async function geminiVideo(key, model, vid, from, to, prompt, signal){
  var B = 'https://generativelanguage.googleapis.com/v1beta/', H = {'content-type':'application/json', 'x-goog-api-key':key}, yt = 'https://www.youtube.com/watch?v=' + vid;
  var part = {fileData:{fileUri:yt}}, clip = from > 0 || isFinite(to);
  if(clip){ part.videoMetadata = {startOffset:Math.floor(from) + 's'}; if(isFinite(to)) part.videoMetadata.endOffset = Math.ceil(to) + 's'; }
  var bodyA = {contents:[{role:'user', parts:[part, {text:prompt}]}], generationConfig:{responseMimeType:'application/json', mediaResolution:'MEDIA_RESOLUTION_LOW', maxOutputTokens:65536}};
  var r = await post(B + 'models/' + encodeURIComponent(model) + ':generateContent', H, bodyA, signal);
  if(r.ok) return gemText(r.j);
  // 新版介面備援（官方文件的 YouTube 範例寫法）
  if(r.status === 400 || r.status === 404){
    var v = {type:'video', uri:yt}; if(clip && isFinite(to)) v.processing = {type:'static', start_offset:Math.floor(from), end_offset:Math.ceil(to)};
    if(!clip || isFinite(to)){
      var q = await post(B + 'interactions', H, {model:model, input:[{type:'text', text:prompt}, v], store:false}, signal);
      if(q.ok){ var o = (q.j.steps || []).filter(function(x){ return x.type === 'model_output'; }).map(function(x){ return (x.content || []).map(function(y){ return y.text || ''; }).join(''); }).join(''); if(o) return o; }
    }
  }
  throw new Error(friendly(r));
}
function friendly(r){
  var m = r.msg || '';
  if(r.status === 429) return '使用量已達上限，請稍後再試或換一把金鑰。';
  if(r.status === 401 || r.status === 403 || /API key/i.test(m)) return '金鑰無效或沒有權限，也可能是影片不公開。（' + m + '）';
  return 'HTTP ' + r.status + '：' + m;
}
async function post(url, headers, body, signal){
  for(var k = 1; ; k++){
    var resp; try{ resp = await fetch(url, {method:'POST', headers:headers, body:JSON.stringify(body), signal:signal}); }catch(e){ if(e.name === 'AbortError') throw e; throw new Error('連不到 AI 服務，請檢查網路。'); }
    var raw = await resp.text(), j = {}; try{ j = JSON.parse(raw); }catch(e){}
    if(resp.ok) return {ok:true, j:j};
    if({500:1, 503:1}[resp.status] && k < 3){ say('服務忙碌，' + k * 6 + ' 秒後重試…'); await new Promise(function(f){ setTimeout(f, k * 6000); }); if(signal.aborted) throw new DOMException('', 'AbortError'); continue; }
    return {ok:false, status:resp.status, msg:String((j.error && j.error.message) || raw).slice(0, 220)};
  }
}

/* ---------- AI 逐句分析與整段比對 ---------- */
function tgtName(){ return S.target; }
async function aiAnalyze(){
  if(V.busy) return; var me = mine(); if(!me.length) return; if(isRaw()){ say('需要先有逐字稿，才能分析說話內容。請回到「選影片」轉成逐字稿。', true); return; }
  if(!window.TOOL_AI.ready()){ say('還沒有設定 AI 金鑰。可以到 ⚙ 設定，或按「複製提示詞」貼到任何 AI，再貼回結果。現在顯示的是規則標記。', true); return; }
  V.busy = true; var owner = S, who = S.target, todo = me.filter(function(x){ return !S.an[x.id].edited; }), done = 0, drop = 0, err = ''; renderLive();
  try{
    for(var i = 0; i < todo.length; i += 20){
      var part = todo.slice(i, i + 20), k = S.segs.indexOf(part[0]);
      say('AI 正在逐句分析：' + done + '／' + todo.length + ' 句');
      var ctx = S.segs.slice(Math.max(0, k - 6), k).map(function(x){ return x.spk + '：' + x.text; }).join('\n');
      var res = applyItems(await window.TOOL_AI.callLLM(E.analyzePrompt(part, ctx, who), null, true, say), part);
      if(S !== owner || S.target !== who) throw new Error('分析途中換了人物或影片，已停止');
      done += res.n; drop += res.drop; save(); drawSheet();
    }
    say('正在比對前後說法…');
    var sm = E.cleanSummary(window.TOOL_AI.parseJson(await window.TOOL_AI.callLLM(E.summaryPrompt(me, who), null, true, say)), S.segs);
    if(S === owner && S.target === who){ S.sum = sm; S.model = window.TOOL_AI.status(); save(); }
  }catch(e){ err = e.message; }
  V.busy = false; renderLive(); drawReport();
  say(err ? '分析中斷：' + err + '。已完成 ' + done + ' 句，其餘仍是規則標記。' : 'AI 分析完成，共 ' + done + ' 句' + (done < todo.length ? '（' + (todo.length - done) + ' 句沒有回覆，維持規則標記）' : '') + (drop ? '；有 ' + drop + ' 個標記的引文和原句對不上，已自動排除' : '') + '。', !!err);
}
function applyItems(txt, part){
  var ok = {}, n = 0, drop = 0; part.forEach(function(x){ ok[x.id] = x; });
  E.salvage(txt, 'items').items.forEach(function(it){ var x = it && ok[it.id]; if(!x) return; delete ok[it.id]; var a = E.cleanAi(it, x.text); drop += a.dropped; delete a.dropped; S.an[x.id] = a; n++; });
  return {n:n, drop:drop};
}

/* ---------- 分頁 2：即時分析 ---------- */
function speakers(){ var c = {}; S.segs.forEach(function(x){ c[x.spk] = (c[x.spk] || 0) + 1; }); return Object.keys(c).sort(function(a, b){ return c[b] - c[a]; }).map(function(k){ return {k:k, n:c[k]}; }); }
function liveHTML(){
  if(!S.segs.length) return '<div class="card empty"><p style="margin:auto">還沒有逐字稿。請先選影片，或載入範例看看。</p><div class="btns" style="justify-content:center"><button class="btn" data-go="source">去選影片</button><button class="btn alt" data-act="sample">載入範例</button></div></div>';
  return '<div id="liveMsg">' + msgHTML() + '</div><div class="live"><div class="side"><div class="screenwrap"><div class="screen" id="screen"></div><div class="trans" id="trans"></div><div class="lb" id="lb"></div></div>' +
    '<div><div class="card"><h3>鎖定誰的發言</h3><div class="pick" id="pick"></div><p class="small" id="pickNote"></p></div><div class="tally" id="tally"></div>' +
    '<div class="btns"><button class="btn" data-act="ai" id="aiBtn">AI 深入分析</button><button class="btn alt" data-act="copyAn">複製提示詞</button><button class="btn alt" data-act="pasteAi">貼回 AI 回覆</button></div></div></div>' +
    '<div><div class="tools"><label><input type="checkbox" id="optAll"' + (V.all ? ' checked' : '') + '>一次顯示全部</label><label><input type="checkbox" id="optOnly"' + (V.only ? ' checked' : '') + '>只看鎖定人物</label><span class="grow"></span><button class="ibtn" data-act="pdf">輸出 PDF</button><button class="ibtn danger" data-act="clear">清除內容</button></div><div class="av" id="av"></div><div class="sheet" id="sheet" tabindex="0" aria-label="逐句標記"></div></div></div>';
}
function drawPick(){
  if(!$('pick')) return; var sp = speakers();
  $('pick').innerHTML = sp.map(function(x){ return '<button data-spk="' + esc(x.k) + '" aria-pressed="' + (x.k === S.target) + '">' + esc(x.k) + '<small>' + x.n + ' 句</small></button>'; }).join('');
  $('pickNote').innerHTML = (S.spk[S.target] ? esc(S.spk[S.target]) + '。' : '') + (sp.length < 2 ? '逐字稿沒有分出不同的人，可以在右邊每句旁邊改人物。' : '') + ' <button class="linkbtn" data-act="rename">改名或合併人物</button>';
  $('aiBtn').disabled = V.busy; $('aiBtn').textContent = V.busy ? '分析中…' : 'AI 深入分析';
}
function hl(x, a){
  var m = []; a.tags.forEach(function(t){ var i = x.text.indexOf(t.quote); if(i >= 0 && !m.some(function(q){ return i < q.e && i + t.quote.length > q.s; })) m.push({s:i, e:i + t.quote.length, c:E.LENS[E.CODES[t.code].l].color}); });
  m.sort(function(p, q){ return p.s - q.s; }); var o = '', k = 0; m.forEach(function(q){ o += esc(x.text.slice(k, q.s)) + '<mark class="c-' + q.c + '">' + esc(x.text.slice(q.s, q.e)) + '</mark>'; k = q.e; }); return o + esc(x.text.slice(k));
}
function lineHTML(x){
  var tm = '<button class="tm num" data-seek="' + x.t + '" aria-label="跳到 ' + E.fmt(x.t) + '">' + E.fmt(x.t) + '</button>';
  var sel = '<select class="spk" data-reassign="' + x.id + '" aria-label="這句是誰說的">' + speakers().map(function(s){ return '<option' + (s.k === x.spk ? ' selected' : '') + '>' + esc(s.k) + '</option>'; }).join('') + '<option value="+">＋ 新人物…</option></select>';
  if(x.spk !== S.target) return '<div class="ln other" id="ln-' + x.id + '">' + tm + '<div class="bd">' + sel + ' ' + esc(x.text) + '</div></div>';
  var a = S.an[x.id];
  return '<div class="ln" id="ln-' + x.id + '">' + tm + '<div class="bd"><p class="q">' + hl(x, a) + '</p><div class="meta"><span class="ty">' + a.type + '</span>' +
    a.tags.map(function(t, i){ var c = E.CODES[t.code]; return '<span class="tag c-' + E.LENS[c.l].color + '" title="' + esc(E.LENS[c.l].name + '：「' + t.quote + '」' + t.why) + '">' + c.name + '<button data-rm="' + x.id + '.' + i + '" aria-label="移除標記：' + c.name + '">×</button></span>'; }).join('') + (a.emo.k !== E.CALM ? '<span class="tag c-em" title="' + esc('情緒用詞：「' + a.emo.quote + '」') + '">情緒：' + a.emo.k + '<button data-rmemo="' + x.id + '" aria-label="移除情緒：' + a.emo.k + '">×</button></span>' : '') + sel + '</div>' +
    (a.src === 'ai' && a.tags.length ? '<p class="why">' + a.tags.map(function(t){ return '「' + esc(t.quote) + '」' + esc(t.why); }).join('；') + '</p>' : '') + (a.check ? '<p class="why"><b>查證方向：</b>' + esc(a.check) + '</p>' : '') + '</div></div>';
}
var shown = -1, nowId = '';
function visible(){ return S.segs.filter(function(x){ return (V.all || V.t > 0 && x.t <= V.t + .05) && (!V.only || x.spk === S.target); }); }
function drawSheet(){
  var b = $('sheet'); if(!b) return; var v = visible(); shown = v.length; nowId = '';
  b.innerHTML = v.length ? v.map(lineHTML).join('') : '<div class="empty">按播放後，說到哪一句，標記就出現到哪一句。<br>想直接看全部，請勾選「一次顯示全部」。</div>';
  mark(true); drawTally(); if($('b-v')){ redrawStrip(); drawBars(); } else buildBars();
  if($('avFace')){ AV.dirty = true; drawAv(); } else buildAv();
}
function drawTally(){
  if(!$('tally')) return; var me = mine().filter(function(x){ return V.all || V.t > 0 && x.t <= V.t + .05; }), st = E.stats(me, S.an);
  $('tally').innerHTML = Object.keys(E.LENS).map(function(k){ var l = E.LENS[k]; return '<div class="c-' + l.color + '" title="' + l.plain + '"><b class="num">' + (k === 'VA' ? st.by.VA_YES + '<small>／' + st.vn + '</small>' : st.lens[k]) + '</b><small>' + (k === 'VA' ? '可查證／全部' : l.name) + '</small></div>'; }).join('');
}
/* 即時心理指標（live bar） */
var LB = [['detail', '情境細節', 'rm', '時間、地點、感官等細節'], ['yes', '可查證', 'va', '數字、文件等查得到的細節'], ['hedge', '模糊保留', 'lg', '保留語氣或來源不明'], ['push', '說服力道', 'ps', '使用說服話術的密集程度']];
function buildBars(){
  var b = $('lb'); if(!b) return;
  function row(id, name, cls, tip){ return '<div class="lr c-' + cls + '" title="' + tip + '"><span>' + name + '</span><i><u id="b-' + id + '"></u></i></div>'; }
  b.innerHTML = '<div class="lbh"><b id="lbNow"></b><small>說出口的情緒，不代表內心感受</small></div><div class="lbg"><div><div class="lr dv c-em" title="用詞偏負向或偏正向"><span>負向↔正向</span><i><u id="b-v"></u></i></div>' + row('p', '語氣強度', 'em', '聲音的音量、起伏與速度，需由 AI 讀取影片') +
    E.KINDS.map(function(k, i){ return row('e' + i, k, 'em', '最近的話用了多少' + k + '的字眼'); }).join('') + '</div><div>' + LB.map(function(x){ return row(x[0], x[1], x[2], x[3]); }).join('') + '<div class="strip" id="strip" title="整段情緒走勢，往上偏正向、往下偏負向，點一下可跳到該處"></div></div></div>';
  redrawStrip(); drawBars();
}
function stripSVG(h){
  var me = mine(), end = S.segs.length ? S.segs[S.segs.length - 1].e : 1, m = h / 2;
  return '<svg viewBox="0 0 1000 ' + h + '" preserveAspectRatio="none" width="100%" height="' + h + '" aria-hidden="true"><line x1="0" x2="1000" y1="' + m + '" y2="' + m + '" stroke="#AEB8C6"/>' + me.map(function(x){
    var e = S.an[x.id].emo, v = E.emoV(e), l = e.k === E.CALM ? 1.5 : Math.max(4, Math.abs(v || e.n) / 3 * (m - 2)), y = v > 0 ? m - l : v < 0 ? m : m - l / 2, w = Math.max(4, (x.e - x.t) / end * 1000);
    return '<rect x="' + (x.t / end * 1000).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + l.toFixed(1) + '" fill="' + (v > 0 ? '#6A4BB0' : v < 0 ? '#B85C14' : '#7C8797') + '"/>'; }).join('') + '</svg>';
}
function redrawStrip(){ if($('strip')) $('strip').innerHTML = stripSVG(44) + '<em id="head"></em>'; moveHead(); }
function moveHead(){ if($('head') && S.segs.length) $('head').style.left = Math.min(100, V.t / S.segs[S.segs.length - 1].e * 100) + '%'; }
function drawBars(){
  if(!$('b-v')) return; var me = mine(), r = E.live(me, S.an, V.t), v = $('b-v').style, hasVoice = me.some(function(x){ return x.p != null; });
  v.width = Math.abs(r.v) * 50 + '%'; v.left = r.v < 0 ? 50 - Math.abs(r.v) * 50 + '%' : '50%'; $('b-v').className = r.v < 0 ? 'neg' : '';
  $('b-p').style.width = (r.p || 0) * 100 + '%'; $('b-p').closest('.lr').classList.toggle('na', !hasVoice);
  E.KINDS.forEach(function(k, i){ $('b-e' + i).style.width = r.emo[k] * 100 + '%'; }); LB.forEach(function(x){ $('b-' + x[0]).style.width = r.bars[x[0]] * 100 + '%'; });
  var top = E.KINDS.slice().sort(function(a, b){ return r.emo[b] - r.emo[a]; })[0], s;
  if(isRaw()) s = '未轉文字，沒有用詞指標'; else if(!(V.t > 0)) s = '播放後開始變化'; else if(r.w < .25) s = S.target + '：目前沒有發言';
  else s = S.target + '：' + (r.emo[top] > .15 ? '用詞表達' + top : '用詞平穩') + (r.p != null ? '，語氣' + E.POWER[Math.round(r.p * 3)] : '');
  if($('lbNow').textContent !== s) $('lbNow').textContent = s; moveHead();
}
function mark(jump){
  var cur = null; S.segs.forEach(function(x){ if(x.t <= V.t + .05 && (!V.only || x.spk === S.target)) cur = x; });
  var id = cur && V.t > 0 ? cur.id : ''; if(id === nowId) return; nowId = id;
  document.querySelectorAll('.ln.now').forEach(function(e){ e.classList.remove('now'); });
  var el = id && $('ln-' + id), b = $('sheet'); if(!el) return; el.classList.add('now');
  if(b.scrollHeight > b.clientHeight + 4) b.scrollTo({top:el.offsetTop - b.clientHeight * .55, behavior:jump ? 'auto' : 'smooth'});
}
function onTime(t){
  V.t = t; if(V.tab !== 'live' || !$('sheet')) return;
  if(!V.all){ var v = visible(); if(v.length !== shown){ if(shown > 0 && v.length > shown){ $('sheet').insertAdjacentHTML('beforeend', v.slice(shown).map(lineHTML).join('')); shown = v.length; drawTally(); } else drawSheet(); } }
  mark(); drawBars(); if(!A.active()) drawAv(); drawClock();
}

/* ---------- 語調、嘴巴、臉部（計算與收集在 av.js） ---------- */
var AV = {lm:null, lt:0, ar:1, n:0, err:'', bs:null, dirty:false, acc:{}, sv:0, pick:'big', audio:true};
var AVG = [['語調', [['vol', '音量'], ['f0', '音高'], ['swing', '語調起伏']]], ['嘴巴', [['jaw', '張開'], ['smile', '嘴角上揚'], ['down', '嘴角下垂']]], ['臉部', [['frown', '皺眉'], ['brow', '挑眉']]]];
function hasAv(){ return Object.keys(S.av).length > 0; }
function avBase(){ if(!AV.bs || AV.dirty){ AV.bs = A.base(S.av, mine(), true); AV.dirty = false; AV.bt = Date.now(); } return AV.bs; }
function buildAv(){
  var b = $('av'); if(!b) return; AV.dirty = true; b.hidden = !(S.src === 'sample' || S.file || S.vid); if(b.hidden){ b.innerHTML = ''; return; }
  var yt = S.src !== 'sample' && !S.file, box = '<div class="avo"><label><input type="checkbox" id="avOn"' + (avOn() ? ' checked' : '') + '>分析音量、音高、嘴型、臉部動作</label><p class="avw">⚠ ' + (S.src === 'sample' ? '範例是虛構的，數值為模擬。' : yt ? '<b>勾選前請注意：</b>這會擷取本分頁播放的聲音和畫面，可能不符合 YouTube 的開發者政策。請只用於你有權分析的影片；要公開或商業使用時，請改用上傳檔案。' : '請確認你有權使用這個檔案。') + '只量動作大小，不能判定情緒或真假。<button class="linkbtn" data-act="warn">使用警語</button></p></div>';
  if(!avOn()){ b.innerHTML = box; return; } var on = A.active(), smp = S.src === 'sample', fl = !!S.file, sel = '<label class="small">看哪張臉 <select id="avPick"><option value="big">最大的</option><option value="left">最左邊</option><option value="right">最右邊</option></select></label>';
  b.innerHTML = box + '<div class="avh"><b>語調・嘴巴・臉部</b><span id="avNote" class="small"></span><span class="grow"></span>' +
    (smp ? '' : fl ? (FILE && FILE.kind === 'video' ? sel : '') : on ? sel + '<button class="ibtn danger" data-act="avStop">停止收集</button>' : '<button class="' + (hasAv() ? 'ibtn' : 'btn') + '" data-act="avAsk">' + (hasAv() ? '繼續同步' : '開始同步顯示') + '</button>') + '</div>' +
    '<div class="avg"><canvas id="avFace" width="680" height="600" role="img" aria-label="臉部與嘴巴描線，旁邊標示動作大小" title="點眉毛或嘴巴，看詳細說明"></canvas><div class="avb">' + AVG.map(function(g){ return '<div><em>' + g[0] + '</em>' + g[1].map(function(x){ return '<button class="lr c-av" data-av="' + x[0] + '" aria-pressed="' + (AV.sel === x[0]) + '" title="點一下看說明與最明顯的時刻"><span>' + x[1] + '</span><i><u id="a-' + x[0] + '"></u><s id="pk-' + x[0] + '"></s></i></button>'; }).join('') + '</div>'; }).join('') + '</div><canvas id="avLane" title="點一下跳到那個時間"></canvas></div><div class="avd" id="avSel" hidden></div>' +
    '<p class="avr" id="avRel"></p>';
  if($('avPick')) $('avPick').value = AV.pick; AV.pk = {}; drawAv(); drawSel(true);
}
var HOTC = '#2B5FB8', INK = '#24324A';
function avLit(k, hs){ return AV.sel === k || (!AV.sel && hs.indexOf(k) >= 0); }
function drawFace(o, bs){
  var c = $('avFace'); if(!c) return; var g = c.getContext('2d'), W = 206, H = 300; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 340, 300); g.lineCap = g.lineJoin = 'round'; var cn = A.conn(), hs = A.hot(bs, o), no = o.jaw === null, by = 92, my = 212, bx = 160, mx = 140;
  var mouth = ['jaw', 'smile', 'down'].some(function(k){ return avLit(k, hs); }), brow = ['frown', 'brow'].some(function(k){ return avLit(k, hs); });
  if(AV.lm && cn && performance.now() - AV.lt < 500){
    var L = AV.lm, x0 = 1, x1 = 0, y0 = 1, y1 = 0; L.forEach(function(p){ x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    var k = Math.min((W - 14) / ((x1 - x0) * AV.ar), (H - 20) / (y1 - y0)), X = function(p){ return W / 2 + (p.x - (x0 + x1) / 2) * AV.ar * k; }, Y = function(p){ return H / 2 + (p.y - (y0 + y1) / 2) * k; };
    var line = function(a, col, w){ var r = {x:0, y:0, n:0}; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); a.forEach(function(q){ var p = L[q.start], z = L[q.end]; if(!p || !z) return; g.moveTo(X(p), Y(p)); g.lineTo(X(z), Y(z)); r.x = Math.max(r.x, X(p)); r.y += Y(p); r.n++; }); g.stroke(); r.y /= Math.max(1, r.n); return r; };
    line(cn.line, '#8793A6', 2.2); var rb = line(cn.brow, brow ? HOTC : INK, brow ? 6 : 4), rm = line(cn.lips, mouth ? HOTC : INK, mouth ? 6 : 4); bx = rb.x; by = rb.y; mx = rm.x; my = rm.y;
  } else {
    var v = function(k){ return no ? 0 : A.lev(bs, k, o[k]) || 0; }, ink = no ? '#C5CDD9' : INK, soft = no ? '#DCE2EA' : '#8793A6', cx = 103;
    g.lineWidth = 3; g.strokeStyle = soft; g.beginPath(); g.ellipse(cx, 150, 90, 130, 0, 0, 7); g.stroke();
    [-1, 1].forEach(function(s){ g.strokeStyle = soft; g.lineWidth = 3; g.beginPath(); g.ellipse(cx + s * 37, 126, 16, 9, 0, 0, 7); g.stroke(); g.strokeStyle = !no && brow ? HOTC : ink; g.lineWidth = !no && brow ? 7 : 5; var y = 98 - v('brow') * 20; g.beginPath(); g.moveTo(cx + s * 60, y + 3); g.quadraticCurveTo(cx + s * 40, y - 8, cx + s * 18, y + v('frown') * 18); g.stroke(); });
    var cy = 214, w = 34 + v('smile') * 12, cr = (v('down') - v('smile')) * 17, j = v('jaw') * 34; g.strokeStyle = !no && mouth ? HOTC : ink; g.lineWidth = !no && mouth ? 7 : 5; g.beginPath(); g.moveTo(cx - w, cy + cr); g.quadraticCurveTo(cx, cy - 5 - cr * .4, cx + w, cy + cr); g.quadraticCurveTo(cx, cy + 7 + j * 2 - cr * .4, cx - w, cy + cr); g.closePath(); if(j > 4){ g.fillStyle = '#D9DFE8'; g.fill(); } g.stroke(); bx = 163; mx = cx + w;
  }
  // 直接標在眉毛與嘴巴旁邊的橫條
  function tip(x, y, at, ks, lit){ g.strokeStyle = lit && !no ? HOTC : '#AEB8C6'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + 5, y); g.lineTo(216, at); g.stroke(); var top = at - ks.length * 18;
    ks.forEach(function(q, i){ var yy = top + i * 36, l = no ? 0 : A.lev(bs, q[0], o[q[0]]) || 0, on = avLit(q[0], hs) && !no; g.font = (on ? '700 ' : '') + '22px "Noto Sans TC",sans-serif'; g.textBaseline = 'alphabetic'; g.fillStyle = on ? HOTC : '#566174'; g.fillText(q[1], 220, yy + 19); g.fillStyle = '#E1E6EE'; g.fillRect(220, yy + 24, 116, 8); g.fillStyle = on ? HOTC : INK; g.fillRect(220, yy + 24, 116 * l, 8); }); }
  tip(bx, by, 82, [['brow', '挑眉'], ['frown', '皺眉']], brow); tip(mx, my, 212, [['jaw', '嘴巴張開'], ['smile', '嘴角上揚'], ['down', '嘴角下垂']], mouth);
}
function drawLanes(bs){
  var c = $('avLane'); if(!c) return; var d = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if(!W) return; if(c.width !== Math.round(W * d) || c.height !== Math.round(H * d)){ c.width = Math.round(W * d); c.height = Math.round(H * d); }
  var g = c.getContext('2d'), R = [['vol', '音量'], ['f0', '音高'], ['jaw', '張嘴'], AV.sel === 'down' ? ['down', '下垂'] : ['smile', '微笑'], AV.sel === 'brow' ? ['brow', '挑眉'] : ['frown', '皺眉']], pick = AV.sel === 'swing' ? 'f0' : AV.sel, rh = (H - 16) / R.length, t0 = Math.max(0, V.t - 14), t1 = t0 + 18, lx = 34, X = function(t){ return lx + (t - t0) / (t1 - t0) * (W - lx); };
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.font = '11px "Noto Sans TC",sans-serif'; g.textBaseline = 'middle';
  mine().forEach(function(x){ if(x.e < t0 || x.t > t1) return; var v = segV(x), n = segN(x), a = Math.max(lx, X(x.t)), b = Math.min(W, X(x.e)); g.fillStyle = '#EEF2F8'; g.fillRect(a, 0, b - a, H - 16); g.fillStyle = v > 0 ? '#6A4BB0' : v < 0 ? '#B85C14' : n ? '#7C8797' : '#C5CDD9'; g.fillRect(a, H - 13, Math.max(1, b - a - 1), 11); });
  g.fillStyle = '#566174'; g.fillText('用詞', 2, H - 7);
  R.forEach(function(r, i){ var y = i * rh, ix = A.K.indexOf(r[0]); var on = pick === r[0]; g.fillStyle = on ? HOTC : '#566174'; g.fillText(r[1], 2, y + rh / 2); g.strokeStyle = '#DCE2EA'; g.lineWidth = 1; g.beginPath(); g.moveTo(lx, y + rh - .5); g.lineTo(W, y + rh - .5); g.stroke();
    g.globalAlpha = pick && !on ? .3 : 1; g.strokeStyle = on ? HOTC : INK; g.lineWidth = on ? 2.6 : 1.7; g.beginPath(); var pen = false; for(var b = Math.floor(t0 * A.HZ); b <= t1 * A.HZ; b++){ var v = S.av[b], l = v ? A.lev(bs, r[0], v[ix]) : null; if(l === null){ pen = false; continue; } var px = X(b / A.HZ), py = y + rh - 2 - l * (rh - 5); if(px < lx) continue; if(pen) g.lineTo(px, py); else g.moveTo(px, py); pen = true; } g.stroke(); g.globalAlpha = 1; });
  g.strokeStyle = '#B3372B'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(V.t), 0); g.lineTo(X(V.t), H); g.stroke();
}
function drawAv(){
  if(!$('avFace')) return; var bs = avBase(), o = A.at(S.av, V.t), nw = AV.now && performance.now() - AV.nt < 450 ? AV.now : null, cur = mine().filter(function(x){ return x.t <= V.t && V.t <= x.e + .3; })[0], s;
  if(nw) A.K.forEach(function(k){ if(nw[k] !== null && nw[k] !== undefined){ o[k] = nw[k]; o.any = true; } }); // 播放中直接用這一刻的數值，橫條不會慢半拍
  ['vol', 'f0', 'jaw', 'smile', 'down', 'frown', 'brow'].forEach(function(k){ $('a-' + k).style.width = (A.lev(bs, k, o[k]) || 0) * 100 + '%'; }); $('a-swing').style.width = (o.swing || 0) * 100 + '%';
  var hs = A.hot(bs, o), tn = performance.now(); document.querySelectorAll('[data-av]').forEach(function(b){ var k = b.dataset.av, l = k === 'swing' ? o.swing || 0 : A.lev(bs, k, o[k]) || 0, p = AV.pk[k] || (AV.pk[k] = {v:0, t:tn}); b.classList.toggle('hot', k === 'swing' ? l > .6 : hs.indexOf(k) >= 0);
    if(l >= p.v){ p.v = l; p.t = tn; } else if(tn - p.t > 900) p.v = Math.max(l, p.v - .04); $('pk-' + k).style.left = p.v * 100 + '%'; });
  drawFace(o, bs); drawLanes(bs); if(AV.sel) drawSel(A.active() && Date.now() - (AV.selAt || 0) > 10000 && !($('avSel').contains(document.activeElement)));
  var pct = bs.tot ? Math.round(bs.got / bs.tot * 100) : 0, n = $('avNote');
  n.textContent = S.src === 'sample' ? '範例的數值是模擬的' : S.file ? fileState() : A.active() ? '同步中，已完成 ' + pct + '%' + (AV.audio ? '' : '（沒有聲音）') + (AV.n ? '' : '，畫面中沒有臉') : hasAv() ? '已收集 ' + pct + '%' : '';
  if(AV.err) s = AV.err; else if(!hasAv() && !A.active()) s = S.file ? (FILE ? '正在準備，馬上就好。' : '請重新選擇檔案。') : '按「開始同步顯示」並同意分享這個分頁，橫條就會跟著影片動。'; else if(A.active() && !hasAv()) s = '已就緒，請播放影片。'; else if(!o.any) s = '這個時間點沒有資料。'; else {
    var h = cur ? A.hot(bs, o) : [], e = cur ? S.an[cur.id].emo : null, sy = A.sync(S.av, V.t);
    s = !cur ? (isRaw() ? '目前沒有聲音。' : S.target + '目前沒有發言。') : (h.length ? '同時出現：' + h.map(function(k){ return A.HIGH[k]; }).join('＋') : '語調和表情接近平常') + (isRaw() ? '' : e.k !== E.CALM ? '，用詞表達' + e.k : '，用詞平穩') + '。';
    if(sy !== null) s += '　近 10 秒嘴型與音量：' + (sy >= .4 ? '同步' : sy >= .2 ? '部分同步' : '對不上，畫面中的臉可能不是說話的人');
  }
  if($('avRel').textContent !== s) $('avRel').textContent = s; $('avRel').classList.toggle('bad', !!AV.err);
}
// 點選的項目：現在多明顯、可能原因、常一起變化的項目、最明顯的時刻
function drawSel(full){
  var b = $('avSel'); if(!b) return; var k = AV.sel; b.hidden = !k; if(!k) return; var key = k === 'swing' ? 'f0' : k, bs = avBase();
  if(full || !$('selNow')){
    var me = mine(), pk = A.peaks(S.av, me, key, 6), pt = A.partners(S.av, me, key), nm = k === 'swing' ? '語調起伏' : A.NAME[k]; AV.selAt = Date.now();
    b.innerHTML = '<p><b>' + nm + '</b>：<span id="selNow"></span><button class="linkbtn" data-act="avUnsel">關閉</button></p>' + (A.READ[k] ? '<p class="small">' + A.READ[k] + '。</p>' : '<p class="small">' + (k === 'vol' ? '聲音大小，受收音和背景音樂影響。' : k === 'f0' ? '聲音高低，強調或激動時常會升高。' : k === 'swing' ? '最近 2 秒音高的變化幅度，越大代表語調越有起伏。' : '說話時嘴巴張開的程度，通常跟著音量變化。') + '</p>') +
      '<p class="small"><b>常一起變化：</b>' + (pt.length ? pt.map(function(x){ return A.NAME[x.k] + '（' + A.word(x.r) + '）'; }).join('、') : '資料還不夠，或沒有明顯關聯') + '</p><div class="pkl"><b class="small">最明顯的時刻：</b>' + (pk.length ? pk.map(function(t){ return '<button class="ibtn num" data-seek="' + Math.max(.1, t - .5) + '">' + E.fmt(t) + '</button>'; }).join('') : '<span class="small">資料還不夠</span>') + '</div>';
  }
  var o = A.at(S.av, V.t), v = AV.now && performance.now() - AV.nt < 450 && k !== 'swing' ? AV.now[k] : o[k], l = k === 'swing' ? v : A.lev(bs, k, v), t = l === null || l === undefined ? '這一刻沒有資料　' : (l > .75 ? '現在很明顯' : l > .45 ? '現在有些明顯' : l > .2 ? '現在輕微' : '現在不明顯') + '（' + Math.round(l * 100) + '%）　'; if($('selNow').textContent !== t) $('selNow').textContent = t;
}
function avSelect(k){ AV.sel = AV.sel === k ? '' : k; document.querySelectorAll('[data-av]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.dataset.av === AV.sel)); }); drawAv(); drawSel(true); }
function avFrame(r){
  AV.n = r.n; if(r.lm){ AV.lm = r.lm; AV.lt = performance.now(); AV.ar = r.ar; }
  var fc = r.face || {}; AV.now = smooth({vol:r.vol, f0:r.f0, jaw:fc.jaw, smile:fc.smile, down:fc.down, frown:fc.frown, brow:fc.brow}); AV.nt = performance.now();
  var now = Date.now(); if(now - (AV.bt || 0) > 1000) AV.dirty = true; if(PL.yt && PL.yt.getPlayerState && PL.yt.getPlayerState() === 1 && PL.lc && now - PL.lc < 700){
    var b = Math.round((PL.lt + (now - PL.lc) / 1000) * A.HZ), f = r.face || {}, v = [r.vol, r.f0, f.jaw, f.smile, f.down, f.frown, f.brow];
    if(AV.b !== b){ AV.b = b; AV.acc = A.K.map(function(){ return [0, 0]; }); }
    v.forEach(function(x, i){ if(x !== null && x !== undefined){ AV.acc[i][0] += x; AV.acc[i][1]++; } });
    S.av[b] = AV.acc.map(function(a){ return a[1] ? Math.round(a[0] / a[1]) : null; }); S.avVid = S.vid;
    if(now - AV.sv > 8000){ AV.sv = now; AV.dirty = true; save(); }
  }
  drawAv();
}
function smooth(n){ var p = AV.now && performance.now() - AV.nt < 450 ? AV.now : null; if(p) A.K.forEach(function(k){ if(typeof n[k] === 'number' && typeof p[k] === 'number') n[k] = p[k] * .35 + n[k] * .65; }); return n; }
// 上傳的影片：直接看播放器畫面，不用分享分頁
setInterval(function(){
  if(PL.mode !== 'file' || !FILE || !avOn() || V.tab !== 'live' || !PL.yt || PL.yt.getPlayerState() !== 1) return;
  var el = PL.el, t = el.currentTime, b = Math.round(t * A.HZ), r = null, v = S.av[b] || [];
  if(FILE.face && el.videoWidth && el.readyState >= 2){ try{ r = A.look(FILE.face, el, AV.pick); }catch(e){} }
  if(r){ AV.n = r.n; if(r.lm){ AV.lm = r.lm; AV.lt = performance.now(); AV.ar = r.ar; } if(!hasFace(b)) putFace(b, r.face); if(FILE.seen) FILE.seen[b] = 1; }
  var f = r && r.face || {}; AV.now = smooth({vol:v[0], f0:v[1], jaw:f.jaw, smile:f.smile, down:f.down, frown:f.frown, brow:f.brow}); AV.nt = performance.now();
  if(Date.now() - (AV.bt || 0) > 1500) AV.dirty = true; drawAv();
}, 100);
async function avStart(){
  closeModal(); AV.err = ''; var el = $('screen'); if(!el) return; if(S.avVid !== S.vid){ S.av = {}; S.avVid = S.vid; }
  try{ var r = await A.start(el, {pick:function(){ return AV.pick; }, onFrame:avFrame, onEnd:function(){ AV.dirty = true; save(); buildAv(); }}); AV.audio = !r || r.audio; if(r && !r.audio) toast('沒有分享聲音，語調不會有資料'); if(PL.yt && PL.yt.playVideo) PL.yt.playVideo(); }
  catch(e){ AV.err = e.message; } buildAv();
}

/* ---------- 播放器：YouTube；不能嵌入時改用計時播放 ---------- */
var PL = {yt:null, mode:'', vid:'', on:false, last:0, why:''}, apiP = null;
function ytApi(){
  if(apiP) return apiP;
  apiP = new Promise(function(ok, no){
    if(window.YT && YT.Player) return ok();
    var t = setTimeout(function(){ no(new Error('timeout')); }, 9000); window.onYouTubeIframeAPIReady = function(){ clearTimeout(t); ok(); };
    var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = function(){ clearTimeout(t); no(new Error('load')); }; document.head.appendChild(s);
  });
  apiP.catch(function(){ apiP = null; }); return apiP;
}
function mountPlayer(){
  var box = $('screen'); if(!box) return; PL.on = false; PL.yt = null; PL.el = null; var vid = S.src === 'sample' ? '' : S.vid, token = PL.tok = {};
  if(S.file && S.src !== 'sample'){ if(FILE) mountFile(box); else { clock('檔案「' + S.file.name + '」不會存在瀏覽器裡，重新選擇後就能播放'); $('trans').insertAdjacentHTML('beforeend', '<button class="ibtn" data-act="pickFile">選擇檔案</button>'); } return; }
  if(!vid){ clock(S.src === 'sample' ? '範例沒有影片，用計時方式播放' : '沒有填影片網址，用計時方式播放'); return; }
  if(location.protocol === 'file:'){ clock('直接開啟檔案時無法播放 YouTube，放上網站後就能播放'); return; }
  PL.mode = 'yt'; box.innerHTML = '<div class="sub"><small>載入影片中…</small></div>'; $('trans').innerHTML = '';
  ytApi().then(function(){
    if(PL.tok !== token || !$('screen')) return; $('screen').innerHTML = '<div id="ytp"></div>';
    var p = new YT.Player('ytp', {width:'100%', height:'100%', videoId:vid, playerVars:{playsinline:1, rel:0, origin:location.origin}, events:{
      onReady:function(){ if(PL.tok !== token) return; PL.yt = p; if(V.t > 0) { p.seekTo(V.t, true); p.pauseVideo(); } },
      onError:function(ev){ if(PL.tok === token) clock({101:1, 150:1}[ev.data] ? '影片擁有者不允許嵌入播放' : '影片無法播放（代碼 ' + ev.data + '）'); }}});
  }).catch(function(){ if(PL.tok === token) clock('連不到 YouTube'); });
}
function mountFile(box){
  PL.mode = 'file'; $('trans').innerHTML = ''; var au = FILE.kind === 'audio'; box.innerHTML = au ? '<div class="sub" id="capt"></div>' : ''; var el = document.createElement(au ? 'audio' : 'video'); el.controls = true; el.playsInline = true; el.src = FILE.url; el.className = 'med'; box.appendChild(el); PL.el = el;
  PL.yt = {getCurrentTime:function(){ return el.currentTime; }, getPlayerState:function(){ return el.paused || el.ended || el.seeking ? 2 : 1; }, seekTo:function(t){ el.currentTime = t; }, playVideo:function(){ el.play().catch(function(){}); }, pauseVideo:function(){ el.pause(); }}; if(V.t > 0) el.currentTime = V.t; PL.why = '按播放開始'; drawCapt();
}
function drawCapt(){ if(!$('capt')) return; var c = null; S.segs.forEach(function(x){ if(x.t <= V.t && V.t < x.e + .3) c = x; }); $('capt').innerHTML = c && V.t > 0 ? '<small>' + esc(c.spk) + '</small><span>' + esc(c.text) + '</span>' : '<small>' + esc(S.file && FILE ? S.file.name : PL.why) + '</small>'; }
function clock(why){ PL.mode = 'clock'; PL.yt = null; PL.on = false; PL.why = why; var b = $('screen'); if(!b) return; b.innerHTML = '<div class="sub" id="capt"></div>'; var end = S.segs[S.segs.length - 1].e;
  $('trans').innerHTML = '<button class="btn" data-act="toggle" id="tg">播放</button><input type="range" id="seek" min="0" max="' + Math.ceil(end) + '" step="0.5" value="' + V.t + '" aria-label="播放位置"><span class="num small" id="ck"></span>'; drawClock(); }
function drawClock(){
  if(PL.mode === 'file'){ drawCapt(); return; }
  if(PL.mode !== 'clock' || !$('capt')) return; var c = null; S.segs.forEach(function(x){ if(x.t <= V.t && V.t < x.e + .3) c = x; });
  $('capt').innerHTML = c ? '<small>' + esc(c.spk) + '</small><span>' + esc(c.text) + '</span>' : '<small>' + esc(PL.why) + '</small>';
  $('ck').textContent = E.fmt(V.t) + '／' + E.fmt(S.segs[S.segs.length - 1].e); if(document.activeElement !== $('seek')) $('seek').value = V.t; $('tg').textContent = PL.on ? '暫停' : '播放';
}
function seekTo(t){ if(V.tab !== 'live') goTab('live'); V.t = t + .06; if(PL.yt && PL.yt.seekTo){ PL.yt.seekTo(t, true); PL.yt.playVideo(); } drawSheet(); drawClock(); }
setInterval(function(){
  var n = Date.now(), d = (n - PL.last) / 1000; PL.last = n;
  if((PL.mode === 'yt' || PL.mode === 'file') && PL.yt && PL.yt.getCurrentTime){ var st = PL.yt.getPlayerState(); if(st === 1 || st === 2){ var t = PL.yt.getCurrentTime() || 0; if(t !== PL.lt){ PL.lc = t > PL.lt && t - PL.lt < 1.5 ? n : 0; PL.lt = t; } if(Math.abs(t - V.t) > .04) onTime(t); } }
  else if(PL.mode === 'clock' && PL.on){ var end = S.segs.length ? S.segs[S.segs.length - 1].e : 0; V.t = Math.min(end, V.t + Math.min(d, 1)); if(V.t >= end) PL.on = false; onTime(V.t); }
}, 120);

/* ---------- 分頁 3：報告 ---------- */
function fileName(){ return '口語陳述心理分析-' + S.target.replace(/[\\\/:*?"<>|#&']/g, '') + '-' + today(); }
function ytLink(t){ return S.vid && S.src !== 'sample' ? 'https://www.youtube.com/watch?v=' + S.vid + '&t=' + Math.floor(t) + 's' : ''; }
function tl(x){ var u = ytLink(x.t); return u ? '<a href="' + u + '" target="_blank" rel="noopener">' + E.fmt(x.t) + '</a>' : E.fmt(x.t); }
function q(id){ var x = seg(id); return x ? tl(x) + '「' + esc(x.text) + '」' : ''; }
function facts(){
  var me = mine(), st = E.stats(me, S.an), ai = me.filter(function(x){ return S.an[x.id].src === 'ai'; }).length;
  return {me:me, st:st, ai:ai, bl:E.blocks(me, S.an), how:ai === me.length ? 'AI 標記（' + S.model + '）' : ai ? 'AI 標記 ' + ai + ' 句、規則標記 ' + (me.length - ai) + ' 句' : '規則標記（關鍵詞比對，較粗略）'};
}
function reportBody(){
  if(isRaw()) return '<h1>語調與臉部動作報告</h1><p class="s">檔案：' + esc(S.file ? S.file.name : '') + '｜產出日期 ' + today() + '</p><div class="note"><b>這份報告不判斷真假，也不判定情緒。</b>它只描述聽得到的語調和看得到的動作。沒有逐字稿，所以不含說話內容的分析。</div>' + avReport(mine()) + '<h2>學理依據</h2>' + refsHTML() + '<h2>限制</h2><ul>' + E.LIMITS.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul><p class="s">由「口語陳述心理分析」產出・工具創作者 Mark Tsai（蔡豐全）</p>';
  var f = facts(), st = f.st, sm = S.sum, mx = Math.max.apply(null, f.bl.map(function(b){ return b.s.density; }).concat([.01]));
  var h = '<h1>口語陳述心理分析報告</h1><p><b>對象：</b>' + esc(S.target) + (S.spk[S.target] ? '（' + esc(S.spk[S.target]) + '）' : '') + '　<b>發言：</b>' + st.n + ' 句、' + st.chars + ' 字</p>' +
    '<p class="s">' + (S.title ? esc(S.title) + '｜' : '') + (S.vid && S.src !== 'sample' ? '影片：<a href="https://www.youtube.com/watch?v=' + S.vid + '">https://www.youtube.com/watch?v=' + S.vid + '</a>｜' : '') + (S.file ? '檔案：' + esc(S.file.name) + '｜' : '') + '逐字稿來源：' + (SRC[S.src] || '') + '｜標記方式：' + esc(f.how) + '｜人工修正 ' + S.edits + ' 處｜產出日期 ' + today() + '</p>' +
    '<div class="note"><b>這份報告不判斷真假。</b>它描述說話內容的特徵，幫助你決定要追問什麼、查證什麼，不能用來認定任何人說謊。</div>';
  if(sm && sm.overview) h += '<h2>整體觀察</h2><p>' + esc(sm.overview) + '</p>';
  h += '<h2>四個面向的標記數</h2><div class="tw"><table><thead><tr><th>面向</th><th>標記內容</th><th>合計</th></tr></thead><tbody>' + Object.keys(E.LENS).map(function(k){
    var l = E.LENS[k], d = Object.keys(E.CODES).filter(function(c){ return E.CODES[c].l === k && st.by[c]; }).map(function(c){ return E.CODES[c].name + ' ' + st.by[c]; }).join('、');
    return '<tr><td><span class="g ' + l.color + '">' + l.name + '</span><br><span class="s">' + l.plain + '</span></td><td>' + (d || '沒有標記到') + '</td><td class="n">' + st.lens[k] + '</td></tr>'; }).join('') + '</tbody></table></div>';
  h += '<h2>和自己的其他段落比較</h2>';
  if(!st.enough) h += '<p>發言量不足（至少需要 12 句、250 字），不計算整段指標，避免過度解讀。</p>';
  else h += '<p>每 100 字有 <b>' + r1(st.density) + '</b> 個情境細節；在可以歸類的說法中，<b>' + (st.verify == null ? '—' : Math.round(st.verify) + '%') + '</b> 帶有可查證的細節（共 ' + st.vn + ' 處）。語速約每分鐘 ' + Math.round(st.rate) + ' 字（依逐字稿時間估算）。</p>' +
    (f.bl.length ? '<div class="tw"><table><thead><tr><th>段落</th><th>情境細節／每 100 字</th><th>可查證比例</th></tr></thead><tbody>' + f.bl.map(function(b){ return '<tr><td>' + E.fmt(b.from) + '–' + E.fmt(b.to) + '</td><td><span class="bb" style="width:' + (b.s.density / mx * 8).toFixed(1) + 'rem"></span>' + r1(b.s.density) + '</td><td>' + (b.s.verify == null ? '沒有可歸類的說法' : '<span class="bb v" style="width:' + (b.s.verify / 100 * 8).toFixed(1) + 'rem"></span>' + Math.round(b.s.verify) + '%（' + b.s.by.VA_YES + '／' + b.s.vn + '）') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="s">段落之間有高低很正常，話題不同就會不同。只適合用來找「這裡可以再問細一點」的地方。</p>' : '');
  var pk = f.me.filter(function(x){ return S.an[x.id].emo.k !== E.CALM; });
  h += '<h2>情緒表達的變化</h2><p>' + (pk.length ? E.KINDS.filter(function(k){ return st.emo[k]; }).map(function(k){ return k + ' ' + st.emo[k] + ' 句'; }).join('、') + '，其餘 ' + st.emo[E.CALM] + ' 句用詞平穩。' : '沒有找到明顯的情緒用詞。') + (st.pn ? '平均語氣強度 ' + r1(st.power / st.pn) + '（0 平淡～3 強烈，AI 依聲音判讀）。' : '語氣強度沒有資料，需由 AI 讀取影片。') + '</p>' + stripSVG(60) + '<p class="s">橫軸是影片時間，往上偏正向、往下偏負向。這是說出口的情緒，不代表內心感受，也和真假無關。</p>' +
    (pk.length ? '<ul>' + pk.slice().sort(function(a, b){ return S.an[b.id].emo.n - S.an[a.id].emo.n || a.t - b.t; }).slice(0, 6).map(function(x){ var e = S.an[x.id].emo; return '<li><b>' + e.k + '</b> ' + q(x.id) + '<span class="s">：「' + esc(e.quote) + '」' + esc(e.why) + '</span></li>'; }).join('') + '</ul>' : '');
  h += avReport(f.me);
  if(sm){
    h += '<h2>前後對不上的說法</h2>' + (sm.inconsistent.length ? '<ol>' + sm.inconsistent.map(function(x){ return '<li>' + q(x.a) + '<br>' + q(x.b) + '<br><b>對不上的地方：</b>' + esc(x.why) + (x.maybe ? '<br><b>可能的合理解釋：</b>' + esc(x.maybe) : '') + '</li>'; }).join('') + '</ol>' : '<p>沒有找到明顯對不上的說法。</p>');
    if(sm.verify.length) h += '<h2>優先查證</h2><ol>' + sm.verify.map(function(x){ return '<li>' + q(x.id) + '<br><b>怎麼查：</b>' + esc(x.how) + '</li>'; }).join('') + '</ol>';
    if(sm.ask.length) h += '<h2>可以追問的問題</h2><ul>' + sm.ask.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  } else h += '<h2>前後對不上的說法</h2><p>這一項需要 AI 協助，目前還沒有執行。</p>';
  h += '<h2>逐句標記</h2><div class="tw"><table><thead><tr><th>時間</th><th>原句</th><th>類型</th><th>標記與依據</th></tr></thead><tbody>' + f.me.map(function(x){ var a = S.an[x.id];
    return '<tr><td class="n">' + tl(x) + '</td><td>' + esc(x.text) + '</td><td style="white-space:nowrap">' + a.type + '</td><td>' + (a.tags.map(function(t){ var c = E.CODES[t.code], l = E.LENS[c.l]; return '<div><span class="g ' + l.color + '">' + l.name + '・' + c.name + '</span>「' + esc(t.quote) + '」<span class="s">' + esc(t.why) + '</span></div>'; }).join('') + (a.emo.k !== E.CALM ? '<div><span class="g em">情緒・' + a.emo.k + '</span>「' + esc(a.emo.quote) + '」</div>' : '') || '<span class="s">沒有標記</span>') + (a.check ? '<div><b>查證：</b>' + esc(a.check) + '</div>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  h += '<h2>學理依據</h2>' + refsHTML() + '<h2>限制</h2><ul>' + E.LIMITS.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul><p class="s">由「口語陳述心理分析」產出・工具創作者 Mark Tsai（蔡豐全）</p>';
  return h;
}
function avData(me){ var bs = A.base(S.av, me); return {bs:bs, rel:A.relate(S.av, me, segV, segN), pct:bs.tot ? Math.round(bs.got / bs.tot * 100) : 0, fp:bs.got ? Math.round(bs.face / bs.got * 100) : 0}; }
function avReport(me){
  if(!avOn()) return isRaw() ? '<p>沒有勾選「分析音量、音高、嘴型、臉部動作」，所以沒有內容。</p>' : '';
  var h = '<h2>語調、嘴巴與臉部的關聯</h2>'; if(!hasAv()) return h + '<p>還沒有資料。請在「即時分析」按「開始同步顯示」，或改用上傳的影片、聲音。</p>';
  var d = avData(me), bs = d.bs, end = S.segs[S.segs.length - 1].e, N = 240, sy = d.rel[0];
  h += '<p>' + (S.src === 'sample' ? '<b>範例的數值是模擬的。</b>' : '') + '已收集此人發言時間的 ' + d.pct + '%，其中 ' + d.fp + '% 偵測到臉。' + (sy.ok && sy.r < .2 ? '<b>嘴型和聲音對不上，畫面中的臉可能不是說話的人，以下臉部資料請勿採用。</b>' : '') + '</p>';
  h += '<svg viewBox="0 0 1000 200" width="100%" role="img" aria-label="語調、嘴巴、臉部與用詞情緒的時間對照">' + [['vol', '音量'], ['f0', '音高'], ['jaw', '張嘴'], ['smile', '微笑'], ['frown', '皺眉']].map(function(r, i){
    var ix = A.K.indexOf(r[0]), y = i * 34 + 32, p = '', pen = false; for(var k = 0; k < N; k++){ var s = 0, n = 0, a = Math.floor(k * end * A.HZ / N), z = Math.max(a + 1, Math.floor((k + 1) * end * A.HZ / N)); for(; a < z; a++) if(S.av[a] && S.av[a][ix] !== null){ s += S.av[a][ix]; n++; } var l = n ? A.lev(bs, r[0], s / n) : null; if(l === null){ pen = false; continue; } p += (pen ? 'L' : 'M') + (70 + k / N * 930).toFixed(1) + ' ' + (y - l * 26).toFixed(1); pen = true; }
    return '<text x="0" y="' + (y - 8) + '" font-size="17" fill="#566174">' + r[1] + '</text><line x1="70" x2="1000" y1="' + (y + 1) + '" y2="' + (y + 1) + '" stroke="#DCE2EA"/><path d="' + p + '" fill="none" stroke="#24324A" stroke-width="1.8"/>'; }).join('') + '<text x="0" y="192" font-size="17" fill="#566174">用詞</text>' +
    me.map(function(x){ var v = segV(x); return '<rect x="' + (70 + x.t / end * 930).toFixed(1) + '" y="178" width="' + Math.max(2, (x.e - x.t) / end * 930 - 1).toFixed(1) + '" height="15" fill="' + (v > 0 ? '#6A4BB0' : v < 0 ? '#B85C14' : segN(x) ? '#7C8797' : '#C5CDD9') + '"/>'; }).join('') + '</svg><p class="s">橫軸是影片時間。曲線高低是和這個人自己的平常狀態相比。最下排：紫色是用詞偏正向，橘色是偏負向，灰色是平穩。</p>';
  h += '<div class="tw"><table><thead><tr><th>比較項目</th><th>關聯</th><th>怎麼看</th></tr></thead><tbody>' + d.rel.map(function(x){ return '<tr><td>' + x.a + ' ↔ ' + x.b + '</td><td style="white-space:nowrap">' + (x.ok ? x.word + '<br><span class="s">r = ' + x.r.toFixed(2) + '，' + x.n + (x.sent ? ' 句' : ' 筆') + '</span>' : '<span class="s">' + x.why + '</span>') + '</td><td>' + x.tip + '</td></tr>'; }).join('') + '</tbody></table></div><p class="s">r 是相關係數，從 −1 到 1，越接近 0 越沒有關聯。相關只代表常一起變化，不代表誰造成誰，也不能推論內心感受或真假。</p>';
  var ls = me.map(function(x){ return {x:x, d:A.describe(S.av, bs, x)}; }).filter(function(o){ return o.d.length >= 2; }).sort(function(a, b){ return b.d.length - a.d.length || a.x.t - b.x.t; }).slice(0, 8);
  if(ls.length) h += '<p><b>多個動作同時變明顯的句子</b></p><ul>' + ls.map(function(o){ var e = S.an[o.x.id].emo; return '<li>' + q(o.x.id) + '<br><span class="s">' + o.d.join('、') + (e.k !== E.CALM ? '；用詞表達' + e.k : '') + '</span></li>'; }).join('') + '</ul>';
  return h + '<p class="s">皺眉、微笑等動作有很多種原因。例如嘴角上揚' + A.READ.smile + '；皺眉' + A.READ.frown + '。</p>';
}
function refsHTML(){ return '<ul>' + E.REFS.map(function(r){ return '<li><b>' + (r.k === 'ALL' ? '人的判斷力' : r.k === 'EM' ? '情緒表達' : E.LENS[r.k].name) + '：</b>' + (r.u ? '<a href="' + r.u + '" target="_blank" rel="noopener">' + esc(r.t) + '</a>' : esc(r.t)) + '<br><span class="s small">' + esc(r.n) + '</span></li>'; }).join('') + '</ul>'; }
function reportHTML(){
  if(!S.segs.length) return liveHTML();
  return '<div class="card"><div class="btns" style="margin-top:0"><button class="btn" data-act="pdf">輸出 PDF</button><button class="btn alt" data-act="dlHtml">下載報告網頁</button><button class="btn alt" data-act="copyMd">複製成 Markdown</button><button class="btn alt danger" data-act="clear">清除內容</button></div><p class="small">按「輸出 PDF」後，在列印視窗的「目的地」選「另存為 PDF」，再按儲存。</p>' + (S.sum || isRaw() ? '' : '<p class="small">還沒執行 AI 深入分析，報告目前只有規則標記。</p>') + '</div><article class="rep">' + reportBody() + '</article>';
}
function drawReport(){ if(V.tab === 'report') $('panel-report').innerHTML = reportHTML(); }
function mdCell(s){ return String(s).replace(/\|/g, '｜').replace(/\n/g, ' '); }
function mdReport(){
  var f = facts(), st = f.st, sm = S.sum, L = [], T = function(x){ var u = ytLink(x.t); return u ? '[' + E.fmt(x.t) + '](' + u + ')' : E.fmt(x.t); }, Q = function(id){ var x = seg(id); return x ? T(x) + '「' + x.text + '」' : ''; };
  L.push('# 口語陳述心理分析報告', '', '- 對象：' + S.target, '- 發言：' + st.n + ' 句、' + st.chars + ' 字', '- 標記方式：' + f.how + '；人工修正 ' + S.edits + ' 處', '- 產出日期：' + today()); if(S.vid && S.src !== 'sample') L.push('- 影片：https://www.youtube.com/watch?v=' + S.vid);
  L.push('', '> 這份報告不判斷真假，不能用來認定任何人說謊。', ''); if(sm && sm.overview) L.push('## 整體觀察', sm.overview, '');
  L.push('## 四個面向的標記數', '| 面向 | 合計 |', '|---|---|'); Object.keys(E.LENS).forEach(function(k){ L.push('| ' + E.LENS[k].name + ' | ' + st.lens[k] + ' |'); }); L.push('');
  if(st.enough) L.push('每 100 字 ' + r1(st.density) + ' 個情境細節；可查證比例 ' + (st.verify == null ? '—' : Math.round(st.verify) + '%') + '。', '');
  L.push('## 情緒表達', E.KINDS.filter(function(k){ return st.emo[k]; }).map(function(k){ return k + ' ' + st.emo[k] + ' 句'; }).concat('平穩 ' + st.emo[E.CALM] + ' 句').join('、') + '。這是說出口的情緒，不代表內心感受。', '');
  if(hasAv() && avOn()){ var ad = avData(f.me); L.push('## 語調、嘴巴與臉部的關聯', (S.src === 'sample' ? '（範例的數值是模擬的）' : '') + '已收集 ' + ad.pct + '%，其中 ' + ad.fp + '% 偵測到臉。', '', '| 比較項目 | 關聯 | r |', '|---|---|---|'); ad.rel.forEach(function(x){ L.push('| ' + x.a + ' ↔ ' + x.b + ' | ' + (x.ok ? x.word + ' | ' + x.r.toFixed(2) : x.why + ' | —') + ' |'); }); L.push('', '相關只代表常一起變化，不能推論內心感受或真假。', ''); }
  if(sm){ L.push('## 前後對不上的說法'); if(!sm.inconsistent.length) L.push('沒有找到明顯對不上的說法。'); sm.inconsistent.forEach(function(x, i){ L.push((i + 1) + '. ' + Q(x.a) + ' ↔ ' + Q(x.b) + '：' + x.why + (x.maybe ? '（可能的合理解釋：' + x.maybe + '）' : '')); }); L.push('', '## 優先查證'); sm.verify.forEach(function(x){ L.push('- ' + Q(x.id) + '：' + x.how); }); L.push('', '## 可以追問的問題'); sm.ask.forEach(function(x){ L.push('- ' + x); }); L.push(''); }
  L.push('## 逐句標記', '| 時間 | 原句 | 類型 | 標記 |', '|---|---|---|---|'); f.me.forEach(function(x){ var a = S.an[x.id]; L.push('| ' + T(x) + ' | ' + mdCell(x.text) + ' | ' + a.type + ' | ' + mdCell(a.tags.map(function(t){ return E.CODES[t.code].name + '「' + t.quote + '」'; }).join('、')) + ' |'); });
  L.push('', '## 學理依據'); E.REFS.forEach(function(r){ L.push('- ' + r.t + (r.u ? ' ' + r.u : '') + '（' + r.n + '）'); }); L.push('', '## 限制'); E.LIMITS.forEach(function(x){ L.push('- ' + x); }); return L.join('\n') + '\n';
}

/* ---------- 說明 ---------- */
function aboutHTML(){
  return '<div class="card"><h3>這個工具看什麼</h3><p>它分析「說了什麼、怎麼說」，也能量測語調、嘴型和臉部動作，但不會說誰在說謊。研究顯示，一般人判斷真假的平均答對率只有 54%，表情和動作也沒有可靠的說謊訊號。</p>' +
    Object.keys(E.LENS).map(function(k){ var l = E.LENS[k]; return '<p><span class="tag c-' + l.color + '" style="padding:.1rem .45rem">' + l.name + '</span> ' + l.plain + '<br><span class="small">標記：' + Object.keys(E.CODES).filter(function(c){ return E.CODES[c].l === k; }).map(function(c){ return E.CODES[c].name; }).join('、') + '</span></p>'; }).join('') +
    '<p><span class="tag c-em" style="padding:.1rem .45rem">情緒表達</span> 即時指標用「正負向」和「語氣強度」兩個維度，加上愉快、緊張、生氣、難過、驚訝五類用詞。只看說出口的話和聲音強度，不推測內心。<br><span class="small">指標反映鎖定人物最近說的話，每過 8 秒影響減半，30 秒後歸零。這個速度是本工具自訂的。</span></p><p><span class="tag c-av" style="padding:.1rem .45rem">語調、嘴巴與臉部</span> 由瀏覽器直接量測音量、音高、張嘴、嘴角、皺眉和挑眉，再比較它們是否一起變化。橫條是和這個人自己的平常狀態相比。<br><span class="small">只描述動作，不判定情緒，因為同一個動作可能有很多原因。</span></p></div><div class="card"><h3>參考文獻</h3>' + refsHTML() + '<p class="small">效果量是研究裡兩組差異的大小，約 0.2 算小、0.5 算中等、0.8 以上算大。</p></div><div class="card"><h3>限制</h3><ul>' + E.LIMITS.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul><p><a href="manual.html">看完整操作手冊</a></p></div>';
}

/* ---------- 共用 ---------- */
function copyText(text, msg){
  function fb(){ var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); toast(msg); }catch(e){ toast('複製失敗，請手動選取'); } ta.remove(); }
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function(){ toast(msg); }, fb); else fb();
}
var back = null;
function openModal(h){ if(!$('modal').classList.contains('show')) back = document.activeElement; $('modalBox').innerHTML = h; $('modal').classList.add('show'); $('modalBox').scrollTop = 0; var f = $('modalBox').querySelector('button,a,input,textarea'); if(f) f.focus(); }
function closeModal(){ $('modal').classList.remove('show'); if(back && back.isConnected) back.focus(); }
var toastT;
function toast(m){ var o = document.querySelector('.toast'); if(o) o.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, 3000); }
var WARN_HTML = '<h2>⚠ 使用警語</h2><ul>' +
  '<li><b>這不是測謊工具。</b>它只標記說話內容的特徵，不能判定任何人是否說謊，也不評價人格或誠信。</li>' +
  '<li>請不要把結果用在錄取、考核、法律、感情等會影響他人的決定，也不要擷取片段公開指控別人。</li>' +
  '<li>引用的心理學研究比較的是群體平均，多為英語、德語研究；中文標記還沒有經過信效度驗證。</li>' +
  '<li>逐字稿、人物分辨和 AI 標記都可能出錯，引用前請點時間回影片核對。</li>' +
  '<li>請分析公開影片，或已取得當事人同意的內容，並留意著作權、肖像與個資規定。本工具不是法律或心理專業意見。</li>' +
  '<li>逐字稿和標記只存在這台裝置的瀏覽器。使用 AI 時，影片網址、上傳檔案的聲音或逐字稿會直接傳給你選的 AI 服務，可能產生費用。上傳的影片畫面不會離開你的電腦。</li>' +
  '<li>臉部與語調功能只量測動作大小，不能判定真實情緒，也不會辨識身分。影像和聲音只在這台電腦處理，不上傳、不保存；偵測元件由 jsDelivr 和 Google 的網站下載。</li>' +
  '<li>「分析音量、音高、嘴型、臉部動作」用在 YouTube 影片時，可能不符合 YouTube 的開發者政策，所以預設不勾選。請自行確認你有權分析該影片；公開或商業使用時，請改用上傳檔案。</li>' +
  '<li>使用本工具播放 YouTube 影片，表示你同意受 <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 服務條款</a>約束。資料處理方式請看 <a href="privacy.html">隱私權與條款</a>。</li>' +
  '<li>範例的人物、公司與數字都是虛構的。本工具為非官方工具，與 YouTube、Google Gemini、OpenAI、Anthropic 等無隸屬或合作關係，名稱為其所有者的商標。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="vstack"><button class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function openSettings(force){
  var xl = lsGet('fsize') === 'xl';
  openModal('<div class="bar"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button class="ibtn" data-act="foldall">全部展開／收合</button></div>' +
    sec('ai', '🤖 AI 設定', TOOL_AI.status(), TOOL_AI.settingsHTML() + '<p class="small">讀取 YouTube 一定要選 Gemini。金鑰可到 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> 申請。公用電腦用完請清除金鑰。</p>') +
    sec('data', '💾 資料', '只存在這台裝置', '<p class="small">備份檔包含逐字稿和標記，不含金鑰。</p><div class="vstack"><button class="btn" data-act="backup">下載備份檔</button><button class="btn alt" data-act="restore">從備份檔還原</button><button class="btn red" data-act="wipe">清除全部資料</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden>') +
    sec('view', '🔠 顯示', xl ? '大字' : '標準字', '<div class="vstack"><button class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div>') +
    sec('about', 'ℹ 關於本工具', '', '<p>創作者 Mark Tsai（蔡豐全）<br><a href="manual.html#creator">創作者資料與聯絡方式</a></p><div class="vstack"><a class="btn alt" href="manual.html">📖 操作手冊</a><button class="btn alt" data-act="warn">⚠ 使用警語</button><a class="btn alt" href="privacy.html">🔒 隱私權與條款</a>' +
      (standalone ? '' : '<button class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="vstack"><button class="btn" data-act="close">關閉</button></div>');
  var open = lsJson('fold', []); document.querySelectorAll('.set-sec').forEach(function(d){ d.open = d.dataset.sec === force || open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
  $('restoreFile').addEventListener('change', restoreFile); TOOL_AI.bind(function(){ openSettings('ai'); });
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fsize = lsGet('fsize') === 'xl' ? 'xl' : 'm'; }
function download(name, text, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function restoreFile(ev){
  var f = ev.target.files[0]; if(!f) return; var rd = new FileReader();
  rd.onload = function(){ try{ var j = JSON.parse(rd.result); if(j.app !== APP || !j.state) throw 0; S = normState(j.state); V.t = 0; V.msg = ''; save(); closeModal(); goTab(S.segs.length ? 'live' : 'source', true); toast('已還原備份'); }catch(e){ toast('這不是本工具的備份檔'); } };
  rd.readAsText(f);
}

/* ---------- 畫面與事件 ---------- */
function render(){
  $('app').innerHTML = '<header class="bar"><h1>口語陳述心理分析<small>鎖定一個人，逐句看他說了什麼、怎麼說</small></h1><a class="ibtn" href="manual.html">📖 手冊</a><button class="ibtn" data-act="settings">⚙ 常用設定</button></header>' +
    '<p class="warn-line">這不是測謊工具，結果不能用來認定誰說謊。<button data-act="warn">使用警語</button></p><nav class="tabs" role="tablist">' + TABS.map(function(t){ return '<button role="tab" data-go="' + t[0] + '" aria-selected="' + (V.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
    TABS.map(function(t){ return '<section class="panel" data-p="' + t[0] + '" id="panel-' + t[0] + '"' + (V.tab === t[0] ? '' : ' hidden') + '></section>'; }).join('') +
    '<footer class="foot"><a href="manual.html">操作手冊</a><a href="manual.html#creator">創作者</a><a href="privacy.html">隱私權與條款</a><a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube 服務條款</a><button class="linkbtn" data-act="warn">使用警語</button><p>© 2026 Mark Tsai（蔡豐全）。保留所有權利，可免費使用。</p></footer>';
  fill();
}
function renderLive(){ if(V.tab !== 'live') return; drawPick(); drawSheet(); }
function fill(){
  if(A.active()){ A.stop(); AV.dirty = true; save(); }
  if(V.tab !== 'live'){ PL.tok = null; PL.mode = ''; PL.el = null; PL.yt = null; PL.on = false; $('panel-live').innerHTML = ''; }
  var p = $('panel-' + V.tab); p.innerHTML = {source:sourceHTML, live:liveHTML, report:reportHTML, about:aboutHTML}[V.tab](); note();
  if(V.tab === 'live' && S.segs.length){ drawPick(); drawSheet(); mountPlayer(); }
}
function goTab(t, force){ if(V.tab === t && !force) return; if(V.tab === 'source') readForm(); if(V.tab !== t && !V.busy) V.msg = ''; V.tab = t; lsSet('tab', t); render(); window.scrollTo(0, 0); }
function readForm(){ if(!$('url')) return; if($('url').value.trim() && S.file){ dropFile(); S.file = null; if(!S.segs.length){ S.av = {}; S.avVid = ''; } } S.url = $('url').value.trim().slice(0, 300); S.vid = E.videoId(S.url); S.range = [$('r0').value.trim(), $('r1').value.trim()]; save(); }
function pickTarget(k){ if(V.busy){ toast('分析進行中，請稍候'); return; } if(k === S.target) return; S.target = k; S.sum = null; save(); renderLive(); }
var ACT = {
  settings:function(){ openSettings(); }, aiset:function(){ readForm(); openSettings('ai'); }, close:function(){ closeModal(); if(V.tab === 'source' && !V.busy){ readForm(); var keep = $('paste').value; fill(); $('paste').value = keep; } }, warn:showWarn,
  foldall:function(){ var d = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(d, function(x){ return !x.open; }); d.forEach(function(x){ x.open = any; }); saveFold(); },
  read:readVideo, stop:function(){ if(ctl) ctl.abort(); },
  sample:function(){ if(S.segs.length && S.src !== 'sample' && !window.confirm('載入範例會取代目前的內容，要繼續嗎？')) return; readForm(); dropFile(); S.file = null; var d = E.sample(); setSegs(d.segs, {src:'sample', title:d.title, target:d.target, sum:d.summary, spk:{'林經理':'設備公司業務', '主持人':'提問的人'}}); V.msg = ''; goTab('live', true); },
  paste:function(){ readForm(); var txt = $('paste').value, segs = E.parseTranscript(txt); if(!segs.length){ say('讀不到內容，請確認已貼上逐字稿。', true); return; }
    if(S.segs.length && S.src !== 'sample' && !window.confirm('這會取代目前的逐字稿和標記，要繼續嗎？')) return;
    var sp = {}, j = /"speakers"/.test(txt) ? E.salvage(txt, 'segments').obj : null; if(j && Array.isArray(j.speakers)) j.speakers.forEach(function(x){ if(x && x.id) sp[x.id] = String(x.desc || '').slice(0, 60); });
    setSegs(segs, {src:'paste', spk:sp}); goTab('live', true); say('已整理成 ' + segs.length + ' 句，目前是規則標記。' + (S.url && !S.vid ? '影片網址看不懂，所以沒有載入影片。' : '')); },
  copyTrans:function(){ readForm(); if(S.file){ copyText(E.transcribePrompt({clip:true}), '已複製，請連同檔案一起貼到 Gemini'); return; } if(!S.vid){ say('請先貼上 YouTube 網址，提示詞需要帶入網址。', true); return; } copyText('影片：https://www.youtube.com/watch?v=' + S.vid + '\n' + E.transcribePrompt({range:S.range[0] || S.range[1] ? (S.range[0] || '0:00') + ' 到 ' + (S.range[1] || '結尾') : ''}), '已複製，請貼到 Gemini'); },
  ai:aiAnalyze,
  copyAn:function(){ openModal('<h2>複製提示詞</h2><p>兩份分開貼給 AI，再用「貼回 AI 回覆」各貼一次。</p><div class="vstack"><button class="btn" data-act="copyP1">1 逐句標記</button><button class="btn" data-act="copyP2">2 前後比對與追問</button><button class="btn alt" data-act="close">關閉</button></div>'); },
  copyP1:function(){ copyText(E.analyzePrompt(mine(), '', tgtName()), '已複製逐句標記的提示詞'); }, copyP2:function(){ copyText(E.summaryPrompt(mine(), tgtName()), '已複製前後比對的提示詞'); },
  pasteAi:function(){ openModal('<h2>貼回 AI 回覆</h2><label class="fld">AI 的整段回覆<textarea id="aiBox" rows="8"></textarea></label><p class="small" id="aiBoxMsg"></p><div class="vstack"><button class="btn" data-act="pasteGo">套用</button><button class="btn alt" data-act="close">取消</button></div>'); },
  pasteGo:function(){ var t = $('aiBox').value, m = $('aiBoxMsg');
    if(/"items"/.test(t)){ var r = applyItems(t, mine()); if(!r.n){ m.textContent = '裡面沒有對得上的句子。'; return; } S.model = '手動貼回'; save(); closeModal(); renderLive(); say('已套用 ' + r.n + ' 句' + (r.drop ? '，排除 ' + r.drop + ' 個和原句對不上的標記' : '') + '。'); return; }
    try{ var j = TOOL_AI.parseJson(t); if(!j.overview && !j.inconsistent && !j.verify) throw 0; S.sum = E.cleanSummary(j, mine()); save(); closeModal(); say('已套用前後比對結果，請看報告。'); }catch(e){ m.textContent = '看不懂這段回覆，請貼上完整的 JSON（大括號開頭的內容）。'; } },
  rename:function(){ openModal('<h2>改名或合併人物</h2><p class="small">把兩個人改成同一個名字，就會合併。</p>' + speakers().map(function(x){ return '<label class="fld">' + esc(x.k) + '（' + x.n + ' 句）<input data-ren="' + esc(x.k) + '" value="' + esc(x.k) + '" maxlength="30"></label>'; }).join('') + '<div class="vstack"><button class="btn" data-act="renGo">儲存</button><button class="btn alt" data-act="close">取消</button></div>'); },
  renGo:function(){ if(V.busy){ toast('分析進行中，請稍候'); return; } var m = {}, n = speakers().length; document.querySelectorAll('[data-ren]').forEach(function(i){ m[i.dataset.ren] = i.value.trim() || i.dataset.ren; }); var sp = {}; S.segs.forEach(function(x){ x.spk = m[x.spk]; }); Object.keys(S.spk).forEach(function(k){ var t = m[k] || k; if(!sp[t]) sp[t] = S.spk[k]; }); S.spk = sp; S.target = m[S.target]; if(speakers().length !== n) S.sum = null; save(); closeModal(); renderLive(); },
  avUnsel:function(){ avSelect(AV.sel); },
  avAsk:function(){
    if(!avOn()) return;
    if(!S.vid){ toast('需要先有 YouTube 影片'); return; } if(PL.mode !== 'yt'){ toast('影片要能在這裡播放才能收集'); return; }
    openModal('<h2>同步顯示語調、嘴巴與臉部</h2><p>YouTube 不讓網頁直接讀取畫面和聲音，所以要請你同意分享這個分頁。不想分享的話，可以改用<b>上傳影片或聲音</b>。</p>' + (A.can() ? '<ol><li>按下「開始」後，瀏覽器會問要不要分享，請選<b>這個分頁</b>。</li><li>勾選<b>一併分享分頁音訊</b>，沒勾就沒有語調資料。</li><li>影片會開始播放，請讓它播到你要分析的地方，中途不要捲到看不見影片。</li></ol><p class="small">影像和聲音只在你的電腦裡即時換算成數字，不會上傳，也不會存下畫面或錄音。第一次要下載約 14 MB 的偵測元件。</p><p class="small">它量的是看得到、聽得到的動作，不能判定內心感受。</p><div class="vstack"><button class="btn" data-act="avGo">開始</button><button class="btn alt" data-act="close">取消</button></div>' : '<p>這個功能需要<b>電腦版 Chrome 或 Edge</b>，手機和其他瀏覽器還不支援。</p><p class="small">可以在電腦收集後下載備份檔，再到手機還原來看。</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>')); },
  avGo:function(){ avStart(); }, avStop:function(){ A.stop(); AV.lm = null; AV.dirty = true; save(); buildAv(); },
  toggle:function(){ var end = S.segs[S.segs.length - 1].e; if(!PL.on && V.t >= end - .1){ V.t = 0; drawSheet(); } PL.on = !PL.on; PL.last = Date.now(); drawClock(); },
  dlHtml:function(){ var t = fileName(); download(t + '.html', '<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(t) + '</title><style>body{margin:0 auto;max-width:60rem;padding:1.5rem 1.2rem;font-family:"Noto Sans TC","Microsoft JhengHei",sans-serif}' + $('repCss').textContent + '</style></head><body class="rep">' + reportBody() + '</body></html>', 'text/html'); },
  pdf:function(){
    if(!S.segs.length){ toast('還沒有內容可以輸出'); return; }
    if(V.tab !== 'report') goTab('report'); var old = document.title; document.title = fileName();
    var done = function(){ document.title = old; window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done);
    (document.fonts && document.fonts.ready || Promise.resolve()).then(function(){ setTimeout(function(){ window.print(); }, 60); });
  },
  clear:function(){ if(V.busy){ toast('分析進行中，請先停止或稍候'); return; } openModal('<h2>清除目前的內容？</h2><p>影片網址、逐字稿、標記和報告都會刪掉，無法復原。AI 金鑰和顯示設定會保留。</p><div class="vstack"><button class="btn red" data-act="clearYes">確定清除</button><button class="btn alt" data-act="backup">先下載備份檔</button><button class="btn alt" data-act="close">取消</button></div>'); },
  clearYes:function(){ if(V.busy) return; dropFile(); AV.lm = null; AV.now = null; AV.err = ''; S = blank(); V.t = 0; V.msg = ''; save(); closeModal(); V.tab = 'source'; lsSet('tab', 'source'); render(); window.scrollTo(0, 0); toast('已清除內容'); }, copyMd:function(){ copyText(mdReport(), '已複製，可以貼到 Obsidian'); },
  backup:function(){ download('口語陳述心理分析備份-' + today() + '.json', JSON.stringify({app:APP, v:1, saved:new Date().toISOString(), state:S}, null, 1), 'application/json'); }, restore:function(){ $('restoreFile').click(); },
  wipe:function(){ openModal('<h2>清除全部資料？</h2><p>逐字稿、標記和 AI 金鑰都會刪掉，無法復原。</p><div class="vstack"><button class="btn red" data-act="wipeYes">確定清除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  pickFile:pickFile, rawGo:rawGo,
  wipeYes:function(){ dropFile(); ['state', 'tab', 'ai', 'all', 'only'].forEach(lsDel); S = blank(); V.all = V.only = false; V.msg = ''; V.t = 0; closeModal(); V.tab = 'source'; render(); toast('已清除'); },
  install:function(){ if(window._dp){ window._dp.prompt(); window._dp = null; return; } openModal('<h2>📲 加入主畫面</h2><p>' + (ios ? '用 Safari 開啟，按下方的分享按鈕，再選「加入主畫面」。' : '按瀏覽器右上角的選單，選「安裝應用程式」或「加到主畫面」。') + '</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>'); }
};
document.addEventListener('click', function(ev){
  var t = ev.target, sp = t.closest('#strip'); if(sp){ var bx = sp.getBoundingClientRect(); seekTo(Math.max(0, (ev.clientX - bx.left) / bx.width) * S.segs[S.segs.length - 1].e); return; } if(t === $('modal')){ ACT.close(); return; } if(t.id === 'avFace'){ var fr = t.getBoundingClientRect(), fx = (ev.clientX - fr.left) / fr.width * 340, fy = (ev.clientY - fr.top) / fr.height * 300, ks = fy < 140 ? ['brow', 'frown'] : ['jaw', 'smile', 'down'], n0 = ks.indexOf(AV.sel), ix = fx > 214 ? Math.max(0, Math.min(ks.length - 1, Math.floor((fy - (fy < 140 ? 46 : 158)) / 36))) : (n0 + 1) % ks.length; avSelect(ks[ix]); return; }
  if(t.id === 'avLane'){ var lr = t.getBoundingClientRect(), t0 = Math.max(0, V.t - 14); if(ev.clientX - lr.left > 34) seekTo(Math.max(0, Math.min(S.segs[S.segs.length - 1].e, t0 + (ev.clientX - lr.left - 34) / (lr.width - 34) * 18))); return; }
  t = t.closest('button,[data-act]'); if(!t) return; var d = t.dataset;
  if(d.act && ACT[d.act]) ACT[d.act](); else if(d.go) goTab(d.go); else if(d.av) avSelect(d.av); else if(d.spk) pickTarget(d.spk); else if(d.seek) seekTo(+d.seek);
  else if(d.rm){ var a = d.rm.split('.'), an = S.an[a[0]]; an.tags.splice(+a[1], 1); an.edited = true; S.edits++; save(); redrawStrip(); drawBars(); var el = $('ln-' + a[0]); el.outerHTML = lineHTML(seg(a[0])); nowId = ''; mark(true); drawTally(); }
  else if(d.rmemo){ var an2 = S.an[d.rmemo]; an2.emo = {k:E.CALM, n:0, quote:'', why:''}; an2.edited = true; S.edits++; save(); $('ln-' + d.rmemo).outerHTML = lineHTML(seg(d.rmemo)); nowId = ''; mark(true); redrawStrip(); drawBars(); }
  else if(d.fontsize){ lsSet('fsize', d.fontsize); applyView(); openSettings('view'); }
});
document.addEventListener('change', function(ev){
  var t = ev.target;
  if(t.id === 'avOn'){ S.avOn = t.checked; if(!t.checked && A.active()){ A.stop(); AV.lm = null; AV.now = null; } save(); buildAv(); if($('avOn')) $('avOn').focus(); }
  else if(t.id === 'avPick'){ AV.pick = t.value; AV.lm = null; if(FILE && FILE.kind === 'video'){ Object.keys(S.av).forEach(function(b){ putFace(b, null); }); clearInterval(FILE.tm); if(FILE.sv) FILE.sv.pause(); FILE.scan = 0; FILE.pos = 0; scanFace(FILE, S); note(); } }
  else if(t.id === 'optAll'){ V.all = t.checked; lsSet('all', V.all ? '1' : '0'); drawSheet(); } else if(t.id === 'optOnly'){ V.only = t.checked; lsSet('only', V.only ? '1' : '0'); drawSheet(); }
  else if(t.dataset.reassign){ var x = seg(t.dataset.reassign), v = t.value; if(V.busy){ t.value = x.spk; toast('分析進行中，請稍候'); return; } if(v === '+'){ v = (window.prompt('新人物的名稱') || '').trim().slice(0, 30); if(!v){ t.value = x.spk; return; } } x.spk = v; S.edits++; S.sum = null; save(); renderLive(); }
});
document.addEventListener('dragover', function(e){ if(V.tab === 'source' && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) e.preventDefault(); });
document.addEventListener('drop', function(e){ var f = V.tab === 'source' && e.dataTransfer && e.dataTransfer.files[0]; if(f){ e.preventDefault(); useFile(f); } });
document.addEventListener('input', function(ev){ if(ev.target.id === 'seek'){ V.t = +ev.target.value; drawSheet(); drawClock(); } });
document.addEventListener('keydown', function(e){
  if(!$('modal').classList.contains('show')) return; if(e.key === 'Escape'){ ACT.close(); return; }
  if(e.key === 'Tab'){ var f = $('modalBox').querySelectorAll('button:not([disabled]),a[href],input:not([hidden]),select,textarea,summary'); f = Array.prototype.filter.call(f, function(x){ return x.offsetParent; }); if(!f.length) return; if(e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); } else if(!e.shiftKey && document.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); } }
});

/* ---------- 跑馬燈（工作區共用公告，不可關；每秒 90px） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 90, 10) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

/* ---------- 啟動 ---------- */
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
(function(){ if(!window.TOOL_WATERMARK) return; var w = document.createElement('div'); w.id = 'pdfWatermark'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img alt="" src="' + window.TOOL_WATERMARK + '">'; document.body.appendChild(w); })();
applyView(); render(); initMarquee();
if(!lsGet('warnSeen')){ lsSet('warnSeen', '1'); showWarn(); }
window._tool = {get S(){ return S; }, get V(){ return V; }, md:mdReport}; // 測試掛鉤
})();
