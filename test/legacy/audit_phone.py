"""📱 선생님 화면 폰(390px) 점검: 탭마다 화면을 찍고 가로 넘침·화면 밖 글자·작은 단추(30px 미만)·작은 글씨(11px 미만)·잘린 글자를 센다.
   먼저: sh test/build-test.sh   실행: python3 test/audit_phone.py   사진: /tmp/aud/*.png"""
import asyncio, sys, os, json, datetime
os.environ['PHONE']='1'
sys.path.insert(0,'/home/claude/mindwriting/test')
import e2e
from e2e import TREE, page_for, PORT, async_playwright, TODAY
NAMES=['김가람','김나은','김도윤','김라희','김민서','김보람','박서준','설아','성유진','소하늘','신지호','안예린','유재석','윤채원','양현우','정다은','제민수','조은별','한솔']
IDS=['s%02d'%(i+1) for i in range(19)]
Y=TREE['years']['2026']
Y['students']={i:{'name':n,'loginId':i} for i,n in zip(IDS,NAMES)}
Y['roster']={i:{'name':n} for i,n in zip(IDS,NAMES)}
cats=[('yellow','기쁨'),('blue','속상함'),('red','화남'),('green','편안함')]
Y['moods']={TODAY:{i:{'category':cats[k%4][0],'emotion':cats[k%4][1],'intensity':1+k%5,'reason':'오늘 체육 시간에 피구를 했는데 우리 팀이 이겨서 '+('정말 ' * (k%4))+'기분이 좋았다.','at':TODAY+'T09:0%d:00'%(k%10), **({'comment':'잘했네!','studentReply':'감사합니다 선생님','replySeen':False} if k%5==0 else {})} for k,i in enumerate(IDS[:16])}}
LONG='오늘은 친구와 운동장에서 놀았다. 그런데 갑자기 비가 와서 교실로 뛰어 들어왔다. 옷이 다 젖었지만 웃음이 났다. 선생님께서 수건을 주셨다. 다음에는 우산을 꼭 챙겨야겠다. '
Y['writings']={i:{'w%d'%j:{'date':TODAY,'type':t,'final':LONG*(1+k%3),'originalDraft':LONG,'topic':'비 오는 날','at':TODAY+'T10:00:00','feedback':{'praise':'장면이 생생해요','sentenceTip':{'quote':'웃음이 났다','question':'왜 웃음이 났나요?'}}, **({'teacherComment':'마음이 잘 드러났어요','commentSeen':True,'rev':{'text':LONG+'정말 재미있었다.','at':TODAY+'T11:00:00','n':1},'revSeen':False} if k%4==0 else {})} for j,t in enumerate(['diary','gguldong'][:1+k%2])} for k,i in enumerate(IDS[:15])}
Y['quizSummary']={TODAY:{'vocab':{i:{'score':k%6,'total':5,'lv':['lo','mid','hi'][k%3]} for k,i in enumerate(IDS[:14])},'reading':{i:{'score':(k*2)%6,'total':5,'lv':'mid','summary':'이 글은 벌이 꽃가루를 옮겨 식물이 열매를 맺게 돕는다는 내용이다.'} for k,i in enumerate(IDS[:12])}}}
Y['levels']={i:{'auto':['lo','mid','hi'][k%3],'pct':40+k*3,'n':6} for k,i in enumerate(IDS)}
Y['wall']={'wa%d'%k:{'sid':i,'name':NAMES[k],'type':'diary','date':TODAY,'final':LONG,'topic':'비 오는 날','at':TODAY+'T10:0%d:00'%k} for k,i in enumerate(IDS[:4])}
Y['wallComments']={'wa0':{'c1':{'sid':'s02','name':'김나은','text':'나도 그날 비 맞았어 ㅋㅋ 진짜 재밌었지','at':TODAY+'T12:00:00'}}}
exec(open('/home/claude/mindwriting/test/e2e_insight.py',encoding='utf-8').read().split("async def main")[0].split("Y['students']")[1].split('\n',1)[1])   # 설문 씨앗(blocks·DEC·NOV…)
OUT='/tmp/aud'; os.makedirs(OUT,exist_ok=True)
JS = """() => {
  const W = innerWidth, bad = [];
  const scrollerOf = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return p; } return null; };
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  document.querySelectorAll('body *').forEach((el) => {
    if (!vis(el) || el.closest('svg')) return; const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !scrollerOf(el) && el.children.length === 0) bad.push(['밖으로', el.tagName, (el.textContent || '').trim().slice(0, 24), Math.round(r.left), Math.round(r.right)]);
  });
  const small = [], tiny = [], clip = [];
  document.querySelectorAll('button, a, select, input, summary, [role=button]').forEach((el) => { if (!vis(el)) return; const r = el.getBoundingClientRect(); if (r.height < 30 || r.width < 30) small.push([(el.textContent || el.getAttribute('aria-label') || el.type || '').trim().slice(0, 16), Math.round(r.width), Math.round(r.height)]); });
  document.querySelectorAll('body *').forEach((el) => { if (!vis(el) || el.closest('svg') || el.children.length) return; const t = (el.textContent || '').trim(); if (!t) return; const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 11) tiny.push([t.slice(0, 14), fs]);
    const s = getComputedStyle(el); if ((s.overflow === 'hidden' || s.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1) clip.push([t.slice(0, 20), el.clientWidth, el.scrollWidth]); });
  const u = (a) => { const m = {}; a.forEach((x) => { m[JSON.stringify(x)] = x; }); return Object.values(m); };
  return { over: document.documentElement.scrollWidth - W, bad: u(bad).slice(0, 12), small: u(small).slice(0, 14), tiny: u(tiny).slice(0, 10), clip: u(clip).slice(0, 12) };
}"""
async def main():
    async with async_playwright() as pw:
        br=await pw.chromium.launch(); te=await page_for(br,'teacher'); errs=[]; te.on('pageerror',lambda e:errs.append(str(e)[:200]))
        await te.goto(f'http://127.0.0.1:{PORT}/index.html')
        await te.get_by_role('button',name='선생님').click(); await te.get_by_placeholder('선생님 비밀번호 (기본: 1234)').fill('1234'); await te.get_by_role('button',name='선생님 로그인').click()
        await te.get_by_text('선생님 대시보드').wait_for(); await te.wait_for_timeout(600)
        async def snap(name):
            await te.wait_for_timeout(500); await te.screenshot(path=f'{OUT}/{name}.png',full_page=True); r=await te.evaluate(JS)
            print('==',name,'넘침',r['over'],'| 밖',r['bad'],'| 작은단추',r['small'],'| 작은글씨',r['tiny'],'| 잘림',r['clip'])
        await snap('1-mood')
        tabs=[('글 모아보기','2-writing'),('어휘·독해·수준','3-study'),('담벼락','4-wall'),('학급살이 설문','5-survey'),('선생님 설정','6-settings')]
        for t,n in tabs:
            await te.get_by_role('button',name=t).first.scroll_into_view_if_needed(); await te.get_by_role('button',name=t).first.click(); await snap(n)
            if n=='5-survey':
                for b,m in (('🔎 결과 분석·관계 지도','5b-insight'),('학생별 비교','5c-student'),('응답 원문','5d-raw')):
                    await te.get_by_role('button',name=b).click()
                    if m=='5c-student': await te.locator('select').nth(2).select_option('s05')
                    if m=='5d-raw': await te.locator('details summary').first.click()
                    await snap(m)
        print('errors',errs); await br.close()
asyncio.run(main())
