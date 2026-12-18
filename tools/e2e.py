# 端對端測試：AI、YouTube、公告、分享畫面都用假資料，不連外網。
# 設 MP_DIR（內含 tasks-vision 0.10.21 的 package/、face_landmarker.task、face.png）時，臉部偵測改跑真正的 MediaPipe。
import json, os, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); shots = sys.argv[1] if len(sys.argv) > 1 else None
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8951', '-d', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
TMP = tempfile.mkdtemp(); VID, SND, BAD = [os.path.join(TMP, x) for x in ('clip.webm', 'voice.wav', 'bad.mp4')]; open(BAD, 'wb').write(b'x' * 999)
AU = ['-f', 'lavfi', '-i', "aevalsrc='(0.05+0.3*abs(sin(3*t)))*(0.6*sin(2*PI*150*t)+0.4*sin(2*PI*300*t))':s=48000:d=10"]; FF = ['ffmpeg', '-v', 'error', '-y']
subprocess.run(FF + (['-loop', '1', '-i', os.environ['MP_DIR'] + '/face.png'] if os.environ.get('MP_DIR') else ['-f', 'lavfi', '-i', 'testsrc=s=320x240']) + AU + ['-t', '10', '-r', '10', '-s', '320x320', '-c:v', 'libvpx', '-c:a', 'libopus', VID], check=True); subprocess.run(FF + AU + [SND], check=True)
U = 'http://localhost:8951/index.html'; n = 0; errs = []; calls = []
def ok(c, m):
    global n
    assert c, m
    n += 1
YT = '''window.YT={Player:function(id,o){var s=this,t=0,st=2;document.getElementById(id).textContent='MOCK';s.getCurrentTime=function(){return window._run&&st===1?(Math.floor((t+(Date.now()-window._run)/1000)*4)/4):t};s.getPlayerState=function(){return st};s.seekTo=function(x){t=x};s.playVideo=function(){st=1};s.pauseVideo=function(){st=2};window._yt=s;setTimeout(o.events.onReady,10)}};setTimeout(onYouTubeIframeAPIReady,10)'''
def ai(r):
    b = json.loads(r.request.post_data); calls.append((r.request.url, b, r.request.headers)); parts = b['contents'][0]['parts']; p = parts[-1]['text']
    if 'inlineData' in parts[0]:
        n = len([c for c in calls if 'inlineData' in c[1]['contents'][0]['parts'][0]]); o = {'speakers': [{'id': '講者A', 'desc': '女聲'}], 'segments': [{'t': '0:00.5', 'e': '0:03', 's': '講者A', 'p': 2, 'x': '我很開心，有20個人。'}, {'t': '0:04', 'e': '0:07', 's': '講者A', 'p': 1, 'x': '這是第二句。'}]}
    elif 'fileData' in parts[0]:
        off = parts[0].get('videoMetadata', {}).get('startOffset', '0s')
        if off == '0s': o = {'speakers': [{'id': '講者A', 'desc': '主持人'}, {'id': '講者B', 'desc': '<img src=x onerror=alert(1)>'}], 'segments': [{'t': '0:01', 'e': '0:03', 's': '講者A', 'x': '請問有幾家店？'}, {'t': '0:04', 'e': '0:08', 's': '講者B', 'p': 3, 'x': '我們有12家店。<b>x</b>'}]}
        else: o = {'speakers': [], 'segments': [{'t': '0:05', 'e': '0:09', 's': '講者B', 'x': '其實是9家，專家都說很好。'}]}
    elif '要分析的句子' in p:
        ids = re.findall(r'^(s\d+)｜(.*)$', p, re.M)
        o = {'items': [{'id': i, 'type': '事實', 'tags': [{'code': 'VA_YES', 'quote': t[2:6], 'why': '有數字'}, {'code': 'VA_YES', 'quote': '捏造的引文', 'why': 'x'}], 'check': '查官網'} for i, t in ids]}
    else: o = {'overview': '發言簡短。', 'inconsistent': [{'a': 's2', 'b': 's3', 'why': '店數不同', 'maybe': '時間點不同'}], 'verify': [{'id': 's2', 'how': '查官網門市'}], 'ask': ['差別是什麼？', '他為什麼說謊？']}
    r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, json={'candidates': [{'content': {'parts': [{'text': json.dumps(o, ensure_ascii=False)}]}}]})
MP = os.environ.get('MP_DIR')
FAKE = '''const c=[{start:0,end:1}];export const FilesetResolver={forVisionTasks:async()=>({})};export class FaceLandmarker{static async createFromOptions(){return new FaceLandmarker()}detectForVideo(){const w=Math.abs(Math.sin(Date.now()/300));return{faceLandmarks:[[{x:.2,y:.2},{x:.6,y:.8}]],faceBlendshapes:[{categories:[{categoryName:'jawOpen',score:w*.5},{categoryName:'mouthSmileLeft',score:.6},{categoryName:'mouthSmileRight',score:.6}]}]}}}
for(const k of ['LIPS','FACE_OVAL','LEFT_EYE','RIGHT_EYE','LEFT_EYEBROW','RIGHT_EYEBROW'])FaceLandmarker['FACE_LANDMARKS_'+k]=c;'''
SHARE = '''navigator.mediaDevices.getDisplayMedia=async function(o){window._gdm=o;const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d'),im=new Image();im.src='/__face.png';await im.decode().catch(()=>{});setInterval(()=>{g.fillStyle='#345';g.fillRect(0,0,640,360);if(im.naturalWidth)g.drawImage(im,120,0,400,360)},50);const s=c.captureStream(15);s.getVideoTracks()[0].cropTo=async()=>{if(window._bad)throw new Error('x')};const a=new AudioContext(),q=a.createOscillator(),n=a.createGain(),d=a.createMediaStreamDestination();q.type='sawtooth';q.frequency.value=150;q.connect(n);n.connect(d);q.start();setInterval(()=>{n.gain.value=.02+.3*Math.abs(Math.sin(Date.now()/300))},30);s.addTrack(d.stream.getAudioTracks()[0]);window._st=s;return s};window.CropTarget={fromElement:async()=>({})};0'''
def route(r):
    u = r.request.url
    if '__face.png' in u: return r.fulfill(path=MP + '/face.png') if MP else r.abort()
    if 'cdn.jsdelivr.net' in u: H = {'access-control-allow-origin': '*'}; f = u.split('@0.10.21/')[1]; return r.fulfill(path=f'{MP}/package/{f}', headers={**H, 'content-type': 'application/wasm' if f.endswith('.wasm') else 'text/javascript'}) if MP else r.fulfill(content_type='text/javascript', headers=H, body=FAKE)
    if 'face_landmarker.task' in u: return r.fulfill(path=MP + '/face_landmarker.task', headers={'access-control-allow-origin': '*'})
    if u.startswith('http://localhost:8951') or u.startswith('blob:') or u.startswith('data:'): return r.continue_()
    if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'})
    if 'generativelanguage' in u: return ai(r)
    if 'iframe_api' in u: return r.fulfill(content_type='text/javascript', body=YT)
    if 'script.google.com' in u: return r.fulfill(headers={'access-control-allow-origin': '*'}, json={'marquee': ['測試公告 [連結](https://example.com)', '第二則公告']})
    return r.abort()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); cx = b.new_context(viewport={'width': 1280, 'height': 860}, accept_downloads=True, service_workers='allow'); cx.route('**/*', route); g = cx.new_page()
        g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: d.accept())
        def shot(k): shots and g.screenshot(path=f'{shots}/{k}.png')
        g.goto(U); ok('不是測謊工具' in g.inner_text('#modalBox'), '首訪警語'); g.click('text=我知道了'); g.wait_for_selector('#marqueeBar.show'); ok(g.locator('#marqueeTrack a').count() == 2, '跑馬燈連結')
        ok(float(g.evaluate("parseFloat(marqueeTrack.style.animationDuration)")) >= 10, '跑馬燈速度'); shot('1source')
        # 範例
        g.click('text=載入範例'); ok(g.locator('.ln').count() == 0 and '按播放後' in g.inner_text('#sheet'), '播放前不顯示'); g.click('#tg'); g.wait_for_timeout(1800); k = g.locator('.ln').count(); ok(0 < k < 4, f'逐句出現 {k}')
        g.evaluate("document.getElementById('seek').value=62;document.getElementById('seek').dispatchEvent(new Event('input',{bubbles:true}))"); g.wait_for_timeout(700); shot('2live'); ok(g.locator('#lb .lr').count() == 11 and g.locator('#av .lr').count() == 8 and '林經理' in g.inner_text('#lbNow'), 'live bar'); ok(g.locator('.lr.na').count() == 1, '無聲音資料'); ok('模擬' in g.inner_text('#avNote') and '同步' in g.inner_text('#avRel'), '範例的嘴型同步'); ok(g.locator('.ln').count() >= 11, '拖曳後同步'); ok(g.locator('.ln.now').count() == 1, '目前句')
        W = lambda i: g.evaluate(f"parseFloat(document.getElementById('{i}').style.width)")
        g.click('#tg'); g.evaluate("document.getElementById('seek').value=16;document.getElementById('seek').dispatchEvent(new Event('input',{bubbles:true}))"); ok(W('b-e0') > 30 and W('b-detail') > 50, '愉快與細節上升'); g.evaluate("document.getElementById('seek').value=98;document.getElementById('seek').dispatchEvent(new Event('input',{bubbles:true}))"); ok(W('b-e1') > 30 and g.evaluate("document.getElementById('b-v').className") == 'neg', '緊張上升、偏負向'); g.wait_for_timeout(450); shot('2live2')
        bx = g.locator('#avFace').bounding_box(); g.mouse.click(bx['x'] + bx['width'] * .3, bx['y'] + bx['height'] * .72); ok(g.get_attribute('[data-av=jaw]', 'aria-pressed') == 'true' and '嘴巴張開' in g.inner_text('#avSel') and '音量' in g.inner_text('#avSel'), '點嘴巴連動'); g.mouse.click(bx['x'] + bx['width'] * .3, bx['y'] + bx['height'] * .3); ok(g.get_attribute('[data-av=brow]', 'aria-pressed') == 'true', '點眉毛連動')
        g.click('[data-av=frown]'); ok('可能是專注' in g.inner_text('#avSel'), '點橫條看說明'); shot('8sel'); g.locator('#avSel [data-seek]').first.click(); ok(abs(g.evaluate('_tool.V.t') - 97) < 9 and g.is_visible('#avSel'), f"跳到最明顯時刻 {g.evaluate('_tool.V.t')}"); g.click('[data-av=frown]'); ok(not g.is_visible('#avSel'), '再點一次關閉'); lb = g.locator('#avLane').bounding_box(); t1 = g.evaluate('_tool.V.t'); g.mouse.click(lb['x'] + lb['width'] * .4, lb['y'] + 30); ok(g.evaluate('_tool.V.t') < t1, '點曲線跳轉')
        g.locator('#strip').click(position={'x': 5, 'y': 5}); ok(g.evaluate('_tool.V.t') < 10, '走勢圖跳轉')
        g.check('#optAll'); ok(g.locator('.ln').count() == 21, '全部句子'); ok(g.locator('.ln:not(.other)').count() == 15, '鎖定人物'); t0 = g.locator('.tag').count(); g.locator('.tag button').first.click(); ok(g.locator('.tag').count() == t0 - 1, '移除標記')
        g.click('nav >> text=3 報告'); r = g.inner_text('.rep'); ok(all(x in r for x in ['不判斷真假', '前後對不上的說法', '12 家', '學理依據', '情緒表達的變化', '語調、嘴巴與臉部的關聯', '嘴巴張開 ↔ 音量', '人工修正 1 處', '限制']), '報告內容'); ok('說謊機率' not in r, '不給分數'); shots and g.locator('.rep').screenshot(path=f'{shots}/3report.png')
        g.evaluate("window.print=function(){window._pt=document.title;window.dispatchEvent(new Event('afterprint'))};0"); g.click('nav >> text=2 即時分析'); g.click('.tools >> text=輸出 PDF'); g.wait_for_function('window._pt'); ok('林經理' in g.evaluate('_pt') and g.is_visible('.rep') and g.title() == '口語陳述心理分析', '輸出 PDF')
        if shots: g.pdf(path=f'{shots}/report.pdf', prefer_css_page_size=True)
        with g.expect_download() as d: g.click('text=下載報告網頁')
        s = open(d.value.path(), encoding='utf8').read(); ok('逐句標記' in s and '<script' not in s, '報告下載'); ok('| 時間 |' in g.evaluate('_tool.md()'), 'Markdown')
        g.emulate_media(media='print'); ok(not g.is_visible('.tabs') and g.is_visible('.rep') and g.is_visible('#pdfWatermark'), '列印'); g.emulate_media(media='screen')
        g.evaluate("var o=JSON.parse(localStorage.getItem('sca.state'));delete o.av;localStorage.setItem('sca.state',JSON.stringify(o));0"); g.reload(); ok(g.evaluate('Object.keys(_tool.S.av).length') > 100, '舊範例補數值')
        # AI 讀 YouTube
        g.click('nav >> text=1 選影片'); g.fill('#url', 'https://youtu.be/abcdefghijk'); g.click('text=開始讀取影片'); ok('需要 Gemini 金鑰' in g.inner_text('#srcMsg'), '缺金鑰提示')
        g.click('text=前往設定'); g.fill('#aiKey', 'TESTKEY'); g.click('#modalBox >> text=關閉'); ok('已設定' in g.inner_text('#panel-source'), '金鑰狀態'); ok(g.input_value('#url').endswith('abcdefghijk'), '網址保留')
        g.fill('#r1', '15:00'); g.click('text=開始讀取影片'); g.wait_for_selector('.side'); v = [c for c in calls if 'fileData' in c[1]['contents'][0]['parts'][0]]; ok(len(v) == 2, '分段讀取'); ok(v[0][1]['contents'][0]['parts'][0]['fileData']['fileUri'] == 'https://www.youtube.com/watch?v=abcdefghijk', '影片網址'); ok('TESTKEY' not in v[0][0] and v[0][2]['x-goog-api-key'] == 'TESTKEY', '金鑰放標頭')
        S = g.evaluate('JSON.parse(JSON.stringify(_tool.S))'); ok([x['t'] for x in S['segs']] == [1, 4, 605], f"時間校正 {S['segs']}"); ok(S['target'] == '講者B', '預設人物'); ok(g.locator('#pickNote img').count() == 0 and g.locator('#sheet b').count() == 0, '防止插入網頁碼')
        g.click('#aiBtn'); g.wait_for_function("liveMsg.innerText.includes('AI 分析完成')"); ok('已自動排除' in g.inner_text('#liveMsg'), '假引文排除'); ok(g.locator('.why').count() > 0, 'AI 理由')
        # YouTube 同步
        g.uncheck('#optAll'); g.evaluate('_yt.seekTo(5);_yt.playVideo()'); g.wait_for_timeout(500); ok(g.locator('.ln').count() == 2, '跟著 YouTube 出現'); ok(g.locator('.lr.na').count() == 0 and g.evaluate("parseFloat(document.getElementById('b-p').style.width)") > 90 and '語氣強烈' in g.inner_text('#lbNow'), '語氣強度'); g.locator('.tm').nth(1).click(); ok(abs(g.evaluate('_yt.getCurrentTime()') - 4) < .01, '點時間跳轉')
        # 語調、嘴巴、臉部
        ok(not g.is_checked('#avOn') and g.locator('[data-act=avAsk]').count() == 0 and 'YouTube 的開發者政策' in g.inner_text('.avw'), 'YouTube 預設不勾、有警語'); g.check('#avOn'); ok('開始同步顯示' in g.inner_text('#avRel'), '尚未收集'); g.evaluate(SHARE); g.evaluate('window._bad=true'); g.click('[data-act=avAsk]'); ok('不會上傳' in g.inner_text('#modalBox'), '收集說明'); g.click('[data-act=avGo]'); g.wait_for_function("avRel.innerText.includes('不要選其他分頁')"); ok(g.evaluate('SCAV.active()') is False and g.evaluate("_st.getTracks().every(t=>t.readyState=='ended')"), '選錯分頁會停止分享')
        g.evaluate("window._bad=false;_yt.seekTo(0);_yt.pauseVideo();0"); g.click('[data-act=avAsk]'); g.click('[data-act=avGo]'); g.wait_for_selector('[data-act=avStop]', timeout=60000); g.wait_for_timeout(600); ok(len(g.evaluate('Object.keys(_tool.S.av)')) == 0, '暫停或廣告時不記錄')
        g.evaluate('window._run=Date.now();_yt.playVideo()'); g.wait_for_timeout(9000); shot('4av'); g.click('[data-act=avStop]'); av = g.evaluate('_tool.S.av'); print('bins', len(av), list(av.items())[6:9]); ok(len(av) > 25 and all(x[0] is not None and x[2] is not None for x in list(av.values())[2:-1]), '收集到聲音與臉部'); ok(all(140 < x[1] < 160 for x in av.values() if x[1]), '音高'); ok(g.evaluate("_st.getTracks().every(t=>t.readyState=='ended')") and g.evaluate('_gdm.preferCurrentTab'), '停止分享')
        ok('avg' and '已收集' in g.inner_text('#avNote'), '收集比例'); g.evaluate('window._run=0;0')
        g.click('nav >> text=3 報告'); r = g.inner_text('.rep'); ok('偵測到臉' in r, '關聯報告'); g.click('nav >> text=2 即時分析'); g.uncheck('#avOn'); ok(g.locator('#avFace').count() == 0, '取消勾選就隱藏'); g.click('nav >> text=3 報告'); ok('偵測到臉' not in g.inner_text('.rep'), '取消後報告不含'); r = g.inner_text('.rep'); ok('店數不同' in r and '他為什麼說謊' not in r and '發言量不足' in r, 'AI 報告'); ok(g.locator('.rep a[href*="t=605s"]').count() > 0, '時間連結')
        # 改名、換人
        g.click('nav >> text=2 即時分析'); g.click('text=改名或合併人物'); g.fill('[data-ren="講者B"]', '王先生'); g.click('text=儲存'); ok('王先生' in g.inner_text('#pick'), '改名'); g.click('#pick >> text=講者A'); ok(g.evaluate('_tool.S.sum') is None, '換人清除舊結論')
        # 清除內容
        g.click('.tools >> text=清除內容'); g.click('#modalBox >> text=取消'); ok(g.evaluate('_tool.S.segs.length') == 3, '取消清除'); g.click('.tools >> text=清除內容'); g.click('#modalBox >> text=確定清除'); ok(g.evaluate('_tool.S.segs.length') == 0 and g.input_value('#url') == '' and 'TESTKEY' in g.evaluate("localStorage.getItem('sca.ai')"), '清除內容、保留金鑰')
        # 貼上逐字稿
        g.click('nav >> text=1 選影片'); g.fill('#paste', '0:01\n大家好。\n0:05\n今天有20個人。'); g.click('text=使用這份逐字稿'); ok(g.evaluate('_tool.S.segs.length') == 2, '貼上')
        g.click('text=貼回 AI 回覆'); g.fill('#aiBox', '好的：{"items":[{"id":"s2","type":"事實","tags":[{"code":"VA_YES","quote":"20個人","why":"有人數"}],"check":""}]}'); g.click('#modalBox >> text=套用'); ok('已套用 1 句' in g.inner_text('#liveMsg'), '貼回')
        # 上傳檔案
        W2 = lambda i: g.evaluate(f"parseFloat(document.getElementById('{i}').style.width)"); g.click('nav >> text=1 選影片')
        def up(f, sel='#panel-source [data-act=pickFile]'):
            with g.expect_file_chooser() as c: g.click(sel)
            c.value.set_files(f)
        up(BAD); g.wait_for_function("srcMsg.innerText.includes('讀不懂')"); ok(True, '壞檔提示'); up(VID); g.wait_for_function("window.fileNote&&fileNote.innerText.includes('語調完成，臉部完成')", timeout=60000)
        av = g.evaluate('_tool.S.av'); fc = [x for x in av.values() if x[2] is not None]; print('upload bins', len(av), 'face', len(fc), av['6']); ok(len(av) >= 38 and len(fc) > len(av) * (.5 if MP else .9), '整支自動分析'); ok(140 < av['6'][1] < 165, '檔案音高'); ok(not [c for c in calls if 'inlineData' in c[1]['contents'][0]['parts'][0]], '未按讀取前不傳聲音')
        g.click('[data-act=rawGo]'); g.wait_for_selector('.med'); ok(g.is_checked('#avOn') and '有權使用' in g.inner_text('.avw'), '上傳檔案預設勾選'); ok(g.evaluate('_tool.S.src') == 'raw' and g.locator('[data-act=avAsk]').count() == 0, '免逐字稿、免分享'); g.evaluate("document.querySelector('.med').play()"); g.wait_for_timeout(600); g.wait_for_function("parseFloat(document.getElementById('a-vol').style.width)>40"); ok(W2('a-vol') > 10 and W2('a-smile') > 30, f"播放中橫條會動 {W2('a-vol')} {W2('a-smile')}"); shot('5file')
        g.click('nav >> text=3 報告'); r = g.inner_text('.rep'); ok('語調與臉部動作報告' in r and '嘴巴張開 ↔ 音量' in r and '逐句標記' not in r, '無逐字稿報告')
        g.click('nav >> text=1 選影片'); shot('6src'); g.click('[data-act=read]'); g.wait_for_selector('.side'); c0 = [c for c in calls if 'inlineData' in c[1]['contents'][0]['parts'][0]]; ok(len(c0) == 1 and c0[0][1]['contents'][0]['parts'][0]['inlineData']['mimeType'] == 'audio/wav', '只傳聲音'); ok(g.evaluate('_tool.S.segs.length') == 2 and g.evaluate('_tool.S.segs[0].t') == .5 and g.evaluate('Object.keys(_tool.S.av).length') >= 38, '檔案轉文字並保留語調臉部')
        g.locator('.tm').nth(0).click() if g.locator('.tm').count() else g.evaluate("document.querySelector('.med').play()"); g.wait_for_timeout(1200); ok(g.locator('.ln.now').count() == 1, '跟著檔案出現'); g.evaluate("document.querySelector('.med').pause()"); g.click('nav >> text=3 報告'); ok('clip.webm' in g.inner_text('.rep'), '報告檔名')
        g.click('nav >> text=2 即時分析'); g.reload(); g.wait_for_selector('#trans [data-act=pickFile]'); ok(g.evaluate('Object.keys(_tool.S.av).length') >= 38, '重新整理保留數值'); up(VID, '#trans [data-act=pickFile]'); g.wait_for_selector('.med'); ok(g.evaluate('_tool.S.segs.length') == 2, '重選同檔保留分析')
        g.click('nav >> text=1 選影片'); up(SND); g.wait_for_function("fileNote.innerText.includes('語調完成，聲音檔沒有畫面')"); ok(g.evaluate('_tool.S.segs.length') == 0, '換檔清空'); g.click('[data-act=rawGo]'); g.wait_for_selector('audio.med'); g.evaluate("document.querySelector('.med').play()"); g.wait_for_function("parseFloat(document.getElementById('a-vol').style.width)>40"); g.wait_for_function("parseFloat(document.getElementById('a-vol').style.width)<25"); ok(True, '聲音檔橫條起伏'); ok(g.locator('#avPick').count() == 0, '聲音檔不選臉'); shot('7audio')
        g.click('nav >> text=1 選影片'); g.fill('#paste', '0:01\n大家好。\n0:05\n今天有20個人。'); g.click('text=使用這份逐字稿'); ok(g.evaluate('_tool.S.segs.length') == 2 and g.locator('.med').count() == 1, '檔案搭配貼上的逐字稿')
        # 設定
        g.click('text=⚙ 常用設定'); g.locator('summary', has_text='顯示').click(); g.click('text=大字 >> nth=-1'); ok(g.evaluate("document.documentElement.dataset.fsize") == 'xl', '大字'); 
        if not g.locator('[data-sec=data]').get_attribute('open') is not None: g.locator('summary', has_text='資料').click()
        with g.expect_download() as d: g.click('text=下載備份檔')
        bk = d.value.path(); ok('TESTKEY' not in open(bk, encoding='utf8').read(), '備份不含金鑰'); g.click('text=清除全部資料'); g.click('text=確定清除'); ok(g.evaluate('_tool.S.segs.length') == 0 and g.evaluate("localStorage.getItem('sca.ai')") is None, '清除')
        g.click('text=⚙ 常用設定'); g.set_input_files('#restoreFile', bk); g.wait_for_selector('.side'); ok(g.evaluate('_tool.S.segs.length') == 2, '還原')
        g.reload(); g.wait_for_selector('.side'); ok(not g.is_visible('#modal'), '第二次不跳警語'); ok(g.evaluate("navigator.serviceWorker.ready.then(r=>r.active.scriptURL)").endswith('service-worker.js'), 'SW'); ok(g.evaluate("fetch('manifest.json').then(r=>r.json()).then(j=>j.icons.length)") == 3, 'manifest')
        # 手機
        g.evaluate("localStorage.setItem('sca.fsize','m')"); g.set_viewport_size({'width': 390, 'height': 844}); g.reload(); g.click('nav >> text=1 選影片'); g.click('text=載入範例'); g.check('#optAll')
        for t in ['2 即時分析', '1 選影片', '3 報告', '學理與限制']:
            g.click(f'nav >> text={t}'); g.wait_for_timeout(150); ok(g.evaluate('document.documentElement.scrollWidth') <= 390, f'390px {t}'); shot('m-' + t[0])
        g.goto(U.replace('index', 'privacy')); ok(g.locator('a[href="https://www.youtube.com/t/terms"]').count() and g.locator('a[href="https://policies.google.com/privacy"]').count() and g.evaluate('document.documentElement.scrollWidth') <= 390, '隱私權頁'); shot('m-privacy')
        g.goto(U.replace('index', 'manual') + '#creator'); ok('tsaimark@gmail.com' in g.inner_text('#creator'), '創作者'); ok(g.evaluate('document.documentElement.scrollWidth') <= 390, '手冊 390px')
        ok(not errs, errs); b.close(); print('ok', n)
finally: srv.kill()
