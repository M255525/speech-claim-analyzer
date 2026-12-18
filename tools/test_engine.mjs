import { createRequire } from 'module'; import assert from 'assert';
const E = createRequire(import.meta.url)('../engine.js'); let n = 0; const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; }, ok = (a, m) => { assert.ok(a, m); n++; };
for (const u of ['https://www.youtube.com/watch?v=abcdefghijk&t=3s', 'https://youtu.be/abcdefghijk?si=x', 'https://m.youtube.com/watch?app=desktop&v=abcdefghijk', 'youtube.com/shorts/abcdefghijk', 'https://www.youtube.com/live/abcdefghijk?feature=share', 'abcdefghijk']) eq(E.videoId(u), 'abcdefghijk', u);
for (const u of ['', 'https://evil.com/watch?v=abcdefghijk', 'https://www.youtube.com/@abc', 'javascript:alert(1)']) eq(E.videoId(u), '', u);
eq(E.parseTime('1:02:03'), 3723); eq(E.parseTime('2:05'), 125); eq(E.parseTime('00:00:01,500'), 1.5); eq(E.parseTime('12s'), 12); ok(isNaN(E.parseTime('x'))); eq(E.fmt(3723), '1:02:03'); eq(E.fmt(65), '1:05');
let s = E.parseTranscript('0:05\n大家好。今天很熱！\n0:12\n我們開始吧'); eq(s.length, 3); eq(s[0].t, 5); ok(s[1].t > 5 && s[1].t < 12); eq(s[2].t, 12);
s = E.parseTranscript('1\n00:00:01,000 --> 00:00:03,000\n王先生：你好。\n\n2\n00:00:03,000 --> 00:00:05,000\n謝謝'); eq(s.map(x => [x.t, x.e, x.spk, x.text]), [[1, 3, '王先生', '你好。'], [3, 5, '王先生', '謝謝']]);
s = E.parseTranscript('甲：你好。\n乙：您好，請坐。'); eq(s.map(x => x.spk), ['甲', '乙']); ok(s[1].t > 0);
s = E.parseTranscript('```json\n{"segments":[{"t":"0:01","e":"0:02","s":"講者A","x":"一"},{"t":"0:03","s":"講者B","x":"二'); eq(s.length, 1, 'truncated');
eq(E.salvage('{"items":[{"id":"a","q":"x}]"},{"id":"b"', 'items').items.length, 1); ok(E.salvage('{"items":[{"id":"a"', 'items').cut);
eq(E.fixOffset([{ t: '0:05', e: '0:07' }], 600)[0].t, 605); eq(E.fixOffset([{ t: '10:05' }], 600)[0].t, '10:05');
const a = E.ruleAnalyze('我們保證三個月回本，絕對沒有問題。'); eq(a.type, '承諾'); ok(a.tags.some(t => t.code === 'PS_ABS' && t.quote === '保證'));
let c = E.cleanAi({ type: '亂', tags: [{ code: 'VA_YES', quote: '12家', why: '他明顯在說謊' }, { code: 'VA_YES', quote: '不存在' }, { code: 'toString', quote: '12家' }] }, '有12家店'); eq(c.tags.length, 1); eq(c.tags[0].why, E.CODES.VA_YES.why); eq(c.dropped, 2); eq(c.type, '其他');
const d = E.sample(), an = {}; d.segs.forEach(x => an[x.id] = E.ruleAnalyze(x.text)); const me = d.segs.filter(x => x.spk === d.target), st = E.stats(me, an);
ok(d.summary.inconsistent[0].a && d.summary.inconsistent[0].b && d.summary.verify.every(v => v.id)); ok(st.enough); eq(E.blocks(me, an).length, 2);
for (const x of d.segs) for (const t of an[x.id].tags) ok(x.text.includes(t.quote));
eq(E.cleanSummary({ inconsistent: [{ a: 's1', b: 's999', why: 'x' }], ask: ['他為什麼說謊？', '可以提供資料嗎？'] }, d.segs).inconsistent.length, 0);
// 同一句重複判斷結果要一致（全域正規表示式不可殘留狀態）
for (const x of d.segs) eq(E.ruleAnalyze(x.text), an[x.id]);
const em = t => { const e = E.ruleAnalyze(t).emo; return e.k + e.n; };
eq(em('我真的很開心！'), '愉快3'); eq(em('我不開心'), '難過1'); eq(em('我不擔心'), '平穩0'); eq(em('好像有人來'), '平穩0'); eq(em('我很生氣'), '生氣2'); eq(em('今天有三家店'), '平穩0');
eq(E.cleanAi({ type: '事實', tags: [], emo: { k: '緊張', n: 9, quote: '擔心', why: '他明顯心虛' } }, '我擔心').emo, { k: '緊張', n: 3, quote: '擔心', why: '用了緊張的字眼' });
eq(E.cleanAi({ tags: [], emo: { k: '緊張', n: 2, quote: '沒說過' } }, '我擔心').emo.k, '平穩'); eq(E.cleanAi({ tags: [], emo: { k: '憂鬱症', n: 2, quote: '我' } }, '我擔心').emo.k, '平穩');
{ const g = E.normSegs([{ t: 0, e: 4, x: '我很生氣', p: 3 }, { t: 20, e: 22, x: '謝謝', p: '9' }, { t: 60, e: 61, x: '好', p: null }]), a2 = {}; g.forEach(x => a2[x.id] = E.ruleAnalyze(x.text)); eq(g.map(x => x.p), [3, 3, undefined]);
  const L = t => E.live(g, a2, t); eq(L(0).w, 0); ok(L(2).v < 0 && L(2).p === 1 && L(2).emo['生氣'] > .6); ok(L(12).emo['生氣'] < L(2).emo['生氣']); ok(L(21).v > L(12).v); eq(L(55).w, 0); eq(L(60.5).p, null); }
{ const A = createRequire(import.meta.url)('../av.js'), sg = [{ id: 's1', t: 0, e: 20 }, { id: 's2', t: 25, e: 30 }], av = {};
  for (let b = 0; b <= 120; b++) { const w = Math.abs(Math.sin(b * .9)); av[b] = [30 + w * 40, 100 + w * 60, w * 50, 10, 5, b % 7, null]; }
  const N = A.norm({ ...av, x: [1], 5: 'bad', 999999999: [1, 1, 1, 1, 1, 1, 1] }); eq(Object.keys(N).length, 120); eq(N[1].length, 7); eq(A.norm(null), {});
  const r = A.relate(N, sg, () => 0, () => 0); ok(r[0].ok && r[0].r > .95, 'sync'); ok(!r[3].ok); eq(r[3].why, '資料不足'); ok(A.sync(N, 10) > .9); eq(A.sync({}, 10), null);
  const bs = A.base(N, sg); ok(bs.got > 90 && bs.face === bs.got); eq(A.lev(bs, 'vol', 0), 0); eq(A.lev(bs, 'vol', 100), 1); eq(A.lev(bs, 'brow', 10), null); eq(A.base({}, sg).r.vol, null); eq(A.at({}, 3).any, false);
  for (const f of [90, 130, 220, 350]) { const x = Float32Array.from({ length: 4096 }, (_, i) => .2 * Math.sin(2 * Math.PI * f * i / 48000) + .1 * Math.sin(4 * Math.PI * f * i / 48000)), p = A.pitch(x, 48000); ok(Math.abs(p - f) / f < .04, f + ' ' + p); } eq(A.pitch(new Float32Array(4096), 48000), null);
  eq(A.pearson([[1, 1], [1, 2], [1, 3]]), null);
  const pk = A.peaks(N, sg, 'jaw', 3); ok(pk.length === 3 && pk[1] - pk[0] >= 3); eq(A.peaks({}, sg, 'jaw', 3), []); eq(A.peaks(N, sg, 'smile', 3), []); eq(A.partners(N, sg, 'jaw')[0].k === 'vol' || A.partners(N, sg, 'jaw')[0].k === 'f0', true); ok(A.lev(bs, 'jaw', 0) < .1 && A.lev(bs, 'jaw', 50) > .9);
  const few = A.base({}, sg, true); ok(A.lev(few, 'vol', 60) > .5 && A.lev(few, 'jaw', 30) > .5, '資料少時橫條仍會動');
  const pcm = new Float32Array(16000 * 12); for (let i = 0; i < pcm.length; i++) { const s = i / 16000; if (s % 4 < 2.5) pcm[i] = .3 * Math.sin(2 * Math.PI * 180 * s); } const va = {}; ok(await A.voice(pcm, 16000, (b, v, p) => { va[b] = [Math.round(v), p && Math.round(p), null, null, null, null, null]; }, () => true)); ok(Math.abs(va[4][1] - 180) < 6 && va[4][0] > 70 && va[13][0] < 20, JSON.stringify([va[4], va[13]]));
  const sp = A.splitVoice(va, 12); eq(sp.length, 3); ok(Math.abs(sp[1].t - 4) < .5 && Math.abs(sp[1].e - 6.5) < .6, JSON.stringify(sp)); const w = new DataView(A.wav(pcm, 16000, 2, 4)); eq(w.byteLength, 44 + 64000); eq(w.getUint32(24, true), 16000); }
console.log('ok', n); for (const x of me) console.log(x.id, E.fmt(x.t), an[x.id].type, an[x.id].tags.map(t => E.CODES[t.code].name + '「' + t.quote + '」').join(' ')); console.log(st);
