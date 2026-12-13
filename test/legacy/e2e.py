"""
마음 쑥쑥 글쓰기 실행 점검 (가짜 Firebase + 가짜 GAS)
  sh test/build-test.sh && python3 test/e2e.py
"""
import asyncio, json, os, sys, threading, http.server, functools, copy, time
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, 'test', 'site')
SHOTS = os.path.join(ROOT, 'test', 'shots' + ('-phone' if os.environ.get('PHONE') else '')); os.makedirs(SHOTS, exist_ok=True)
PORT = 8790
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
threading.Thread(target=lambda: http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE)).serve_forever(), daemon=True).start()
TODAY = time.strftime('%Y-%m-%d')

TREE = {
  'meta': {'currentYear': '2026', 'years': {'2026': {'label': '2026학년도'}}},
  'private': {'users': {'2026': {'s01': {'id': 's01', 'pw': 'abcd', 'name': '김하늘', 'mustChangePassword': False}, 's02': {'id': 's02', 'pw': 'efgh', 'name': '박솔', 'mustChangePassword': False}}}},
  'years': {'2026': {'students': {'s01': {'name': '김하늘', 'loginId': 's01'}, 's02': {'name': '박솔', 'loginId': 's02'}, 's03': {'name': '최별', 'loginId': 's03'}},
                     'settings': {'topic': '겨울 방학에 하고 싶은 일', 'tips': '세 가지만 골라봐'},
                     'writings': {'s01': {'old1': {'date': '2026-11-20', 'type': 'diary', 'final': '예전 글', 'originalDraft': '예전 초안'}}},
                     'moods': {'2026-11-28': {'s01': {'category': 'blue', 'emotion': '속상함', 'intensity': 3, 'reason': '받아쓰기를 못 봐서', 'comment': '다음엔 잘할 거야', 'commentSeen': False, 'commentAt': '2026-11-28T09:00:00Z'}}},
                     'moodIdx': {'s01': {'2026-11-28': True}},
                     'levels': {'s01': {'manual': 'hi'}},
                     'quiz': {'s02': {TODAY: {'vocab': {'completed': True, 'score': 2, 'total': 5, 'results': []}, 'reading': {'completed': True, 'score': 1, 'total': 5, 'results': [{'skill': '추론', 'isCorrect': False}, {'skill': '사실 확인', 'isCorrect': True}]}}}}}},
  'shared': {'topicBank': {'t1': {'topic': '내가 좋아하는 계절', 'tips': ''}}}
}
def parts(p): return [x for x in p.split('/') if x]
def getp(p):
    n = TREE
    for k in parts(p):
        if not isinstance(n, dict) or k not in n: return None
        n = n[k]
    return copy.deepcopy(n)
def setp(p, v):
    ks = parts(p); n = TREE
    for k in ks[:-1]:
        if not isinstance(n.get(k), dict): n[k] = {}
        n = n[k]
    if v is None: n.pop(ks[-1], None)
    else: n[ks[-1]] = copy.deepcopy(v)

async def db(source, op, path, val=None, uid=''):
    if op == 'get': return getp(path)
    if op == 'set': setp(path, val); return None
    if op == 'update':
        for k, v in val.items(): setp(path.rstrip('/') + '/' + k, v)
        return None

def tok(c): return json.dumps(c)
def gas(body):
    a, p = body['action'], body.get('payload', {})
    who = json.loads(body['idToken']) if body.get('idToken') else None
    y = TREE['meta']['currentYear']
    if a == 'login':
        if p.get('isTeacher'):
            if p['pw'] != '1234': raise Exception('선생님 비밀번호가 틀렸습니다.')
            return {'token': tok({'uid': 'teacher', 'role': 'teacher'}), 'user': {'id': 'teacher', 'role': 'teacher', 'name': '선생님'}}
        u = getp(f'private/users/{y}/{p["id"]}')
        if not u or u['pw'] != p['pw']: raise Exception('아이디나 비밀번호가 틀렸습니다.')
        return {'token': tok({'uid': f's_{y}_{p["id"]}', 'role': 'student', 'y': y, 'sid': p['id']}), 'user': {'id': p['id'], 'role': 'student', 'name': u['name'], 'mustChangePassword': u.get('mustChangePassword', False)}}
    if a == 'register':
        if getp(f'private/users/{y}/{p["id"]}'): raise Exception('이미 있는 아이디야.')
        setp(f'private/users/{y}/{p["id"]}', {'pw': p['pw'], 'name': p['name']})
        setp(f'years/{y}/students/{p["id"]}', {'name': p['name']})
        return {'token': tok({'uid': f's_{y}_{p["id"]}', 'role': 'student', 'y': y, 'sid': p['id']}), 'user': {'id': p['id'], 'role': 'student', 'name': p['name']}}
    if a == 'hubCode':
        return {'code': (getp(f'years/{y}/config') or {}).get('mklHub', '')}
    if a == 'loginHub':   # 진짜 GAS는 체크보드 checks/_probe 를 그 입장권으로 읽어 본다 — 여기선 가짜 입장권의 hub 값으로 흉내
        t = json.loads(p.get('idToken') or '{}')
        if t.get('hub') != p.get('hubSid'): raise Exception('체크보드 비밀번호 확인이 안 됐어요. 다시 해 주세요.')
        m = getp(f'years/{y}/mkl') or {}
        sids = [k for k, v in m.items() if (v or {}).get('hub') == p['hubSid']]
        if not sids: raise Exception('처음 한 번은 아이디로 로그인해서 💰 MKL 연결을 해 주세요. 그다음부터 비밀번호 4자리로 들어올 수 있어요.')
        if len(sids) > 1: raise Exception('이 체크보드 이름이 글쓰기 계정 여러 개와 연결돼 있어요. 선생님께 말씀드려요.')
        u = getp(f'private/users/{y}/{sids[0]}')
        return {'token': tok({'uid': f's_{y}_{sids[0]}', 'role': 'student', 'y': y, 'sid': sids[0]}), 'user': {'id': sids[0], 'role': 'student', 'name': u['name'], 'mustChangePassword': u.get('mustChangePassword', False)}}
    if a == 'purgeYear':
        yy = p['year']
        if yy == y: raise Exception('학생이 로그인 중인 학년도는 지울 수 없어요.')
        setp(f'years/{yy}', None); setp(f'private/users/{yy}', None); setp(f'private/daily/{yy}', None); setp(f'meta/years/{yy}', None)
        return {'success': True, 'year': yy}
    if a in ('ensureDaily', 'getDailyFull'):
        yy = who.get('y') or p['year']; lv = p.get('lv') or 'mid'
        if p['kind'] == 'vocab':
            full = {'words': [{'word': f'낱말{i}', 'meaning': f'뜻{i}', 'example': f'예문{i}', 'quiz': {'question': f'문제{i}', 'options': ['가', '나', '다', '라', '마'], 'answerIndex': 1}} for i in range(5)]}
            full['review'] = [{'word': '복습낱말', 'meaning': '전에 배운 뜻', 'example': '', 'from': '2026-12-01', 'quiz': {'question': '복습 문제', 'options': ['가', '나', '다', '라', '마'], 'answerIndex': 1}}]   # 🆕 복습 문제
            pub = {'words': [{**w, 'quiz': {'question': w['quiz']['question'], 'options': w['quiz']['options']}} for w in full['words']],
                   'review': [{'word': r['word'], 'from': r['from'], 'quiz': {'question': r['quiz']['question'], 'options': r['quiz']['options']}} for r in full['review']]}
        else:
            paras = [f'{lv} 첫째 문단입니다.', '둘째 문단입니다.', '셋째 문단입니다.']
            skills = ['사실 확인', '중심 생각', '낱말 뜻', '추론', '구조·평가']
            full = {'title': '지문 제목', 'paragraphs': paras, 'passage': '\n\n'.join(paras), 'questions': [{'skill': skills[i], 'question': f'질문{i}', 'options': ['1', '2', '3', '4', '5'], 'answerIndex': 0, 'explanation': '해설'} for i in range(5)]}
            pub = {'title': full['title'], 'paragraphs': paras, 'passage': full['passage'], 'questions': [{'question': q['question'], 'options': q['options'], 'skill': q['skill']} for q in full['questions']]}
        if not getp(f'private/daily/{yy}/{p["date"]}/lv/{lv}/{p["kind"]}'):
            setp(f'private/daily/{yy}/{p["date"]}/lv/{lv}/{p["kind"]}', {**full, 'level': lv, 'grade': 5}); setp(f'years/{yy}/daily/{p["date"]}/lv/{lv}/{p["kind"]}', pub)
        if a == 'getDailyFull': return getp(f'private/daily/{yy}/{p["date"]}/lv/{lv}/{p["kind"]}')
        return {**pub, 'lv': lv}
    if a == 'regenerateDaily':
        for l in ['lo', 'mid', 'hi']:
            setp(f'private/daily/{p["year"]}/{p["date"]}/lv/{l}/{p["kind"]}', None); setp(f'years/{p["year"]}/daily/{p["date"]}/lv/{l}/{p["kind"]}', None)
        return {'cleared': True}
    if a == 'submitQuiz':
        lv = p.get('lv') or 'mid'
        full = getp(f'private/daily/{who["y"]}/{p["date"]}/lv/{lv}/{p["kind"]}')
        items = (full['words'] + [dict(r, review=True) for r in full.get('review', [])]) if p['kind'] == 'vocab' else full['questions']
        res = [{'question': (it['quiz']['question'] if p['kind'] == 'vocab' else it['question']), 'word': it.get('word'), 'meaning': it.get('meaning'), 'example': it.get('example'), 'explanation': it.get('explanation'), 'skill': it.get('skill', ''),
                'options': (it['quiz']['options'] if p['kind'] == 'vocab' else it['options']), 'answerIndex': (it['quiz']['answerIndex'] if p['kind'] == 'vocab' else it['answerIndex']),
                'studentAnswer': p['answers'][i]} for i, it in enumerate(items)]
        for r in res: r['isCorrect'] = r['studentAnswer'] == r['answerIndex']
        out = {'completed': True, 'score': sum(r['isCorrect'] for r in res), 'total': len(res), 'results': res, 'lv': lv}
        for r, it in zip(res, items):
            if it.get('review'): r['review'] = True
        if p['kind'] == 'reading': out.update(title=full['title'], passage=full['passage'], paragraphs=full['paragraphs'])
        if p['kind'] == 'reading' and p.get('summary'): out['summary'] = p['summary']
        setp(f'years/{who["y"]}/quiz/{who["sid"]}/{p["date"]}/{p["kind"]}', out)
        setp(f'years/{who["y"]}/quizSummary/{p["date"]}/{p["kind"]}/{who["sid"]}', {'score': out['score'], 'total': out['total'], 'lv': lv, **({'summary': out['summary']} if out.get('summary') else {})})
        return out
    if a == 'generateTopic':
        n = len((TREE.get('shared') or {}).get('topicArchive') or {}) + 1
        return {'topic': f'눈이 펑펑 오면 하고 싶은 일 {n}', 'tips': '떠오르는 장면을 그리듯 써 봐', 'questions': ['어디서?', '누구와?', '어떤 소리?'],
                'starters': ['창밖을 보니', '내가 만약'], 'words': ['소복소복', '뽀드득', '설레는', '차가운'], 'source': 'db' if p['mode'] == 'db' else 'ai', 'dbNo': '1' if p['mode'] == 'db' else '', 'dbTopic': '겨울이 왔다는 것을 느낀 순간이 있나요?', 'keyword': p.get('keyword', '')}
    if a == 'generateFeedback':
        return {'strengths': '솔직해서 좋아', 'weaknesses': '조금 더 자세히', 'questions': '왜 그랬을까?', 'guidelines': '예를 하나 넣어봐', 'sentenceTip': {'quote': '나는 속상했다.', 'question': '왜 속상했는지 까닭을 이어 써 볼까?'}}
    raise Exception('unknown ' + a)

ERR = []
async def page_for(br, name, mobile=False):
    phone = os.environ.get('PHONE')   # PHONE=1 이면 모든 화면을 스마트폰 크기로 (화면 점검용)
    vp = {'width': 390, 'height': 844} if phone else ({'width': 1024, 'height': 1366} if mobile else {'width': 1366, 'height': 900})
    ctx = await br.new_context(viewport=vp, device_scale_factor=2 if phone else 1, is_mobile=bool(phone), has_touch=bool(phone))
    await ctx.expose_binding('__db', db)
    async def route(r):
        u = r.request.url
        if 'fake-gas.test' in u:
            try: out = {'success': True, 'data': gas(json.loads(r.request.post_data))}
            except Exception as e: out = {'success': False, 'error': str(e)}
            return await r.fulfill(body=json.dumps(out), content_type='application/json', headers={'Access-Control-Allow-Origin': '*'})
        if 'jsdelivr' in u: return await r.fulfill(body='', content_type='text/css')
        return await r.continue_()
    await ctx.route('**/*', route)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(f'[{name}] {e}'))
    auto = lambda d: asyncio.ensure_future(d.accept())   # 확인 창은 '예'로 (시험이 따로 답하려면 pg.auto_dialog 를 떼어 낸다)
    pg.on('dialog', auto); pg.auto_dialog = auto
    return pg

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        URL = f'http://127.0.0.1:{PORT}/index.html'

        # ── 학생: 로그인 → 감정 → 어휘 → 독해 → 메뉴 → 글똥누기
        st = await page_for(br, 'student', True)
        await st.goto(URL)
        await st.get_by_placeholder('아이디를 입력해줘').fill('s01')
        await st.get_by_placeholder('비밀번호').fill('abcd')
        await st.get_by_role('button', name='로그인하기').click()
        await st.get_by_text('오늘 하루는 어땠어?').wait_for()
        await st.get_by_text('신남 계열').click(); await st.get_by_role('button', name='설렘').click()
        await st.get_by_placeholder('편하게 한 줄로 적어봐!').fill('방학이 다가와서')
        await st.get_by_role('button', name='내 마음 전송하기 🚀').click()
        await st.get_by_text('🔤 오늘의 어휘').wait_for()
        await st.get_by_text('✏️ 퀴즈 풀러 가기').click()
        await st.get_by_text('전에 배운 낱말 "복습낱말"').wait_for()   # 🆕 복습 문제가 마지막에 붙음 (뜻은 안 보임)
        assert await st.get_by_text('전에 배운 뜻').count() == 0, '복습 낱말의 뜻이 미리 보이면 안 됨'
        for i in range(6): await st.locator('div.p-6').nth(i).get_by_role('button').nth(1).click()
        await st.get_by_text('✅ 채점하기').click()
        await st.get_by_text('6 / 6').wait_for()
        await st.get_by_text('🔁 복습').wait_for()
        await st.get_by_text('다음: 오늘의 독해 하러 가기').click()
        await st.get_by_text('지문 제목').first.wait_for()
        await st.get_by_text('hi 첫째 문단입니다.').wait_for()      # 선생님이 '상' 고정 → 상 지문
        await st.get_by_text('3문단').first.wait_for()
        assert await st.get_by_text('상', exact=True).count() == 0, '학생 화면에 수준이 보이면 안 됨'
        for i in range(5): await st.locator('.space-y-6 > div.p-6').nth(i).get_by_role('button').nth(0).click()
        assert await st.get_by_role('button', name='✅ 채점하기').is_disabled(), '한 문장 요약을 써야 채점'
        await st.locator('[data-summary]').fill('이 글은 세 문단으로 된 연습 글이다.')
        await st.get_by_text('✅ 채점하기').click()
        await st.get_by_text('5 / 5').wait_for()
        assert TREE['years']['2026']['quizSummary'][TODAY]['reading']['s01']['summary'].startswith('이 글은'), '요약 저장'
        assert TREE['years']['2026']['quizSummary'][TODAY]['reading']['s01']['lv'] == 'hi'
        assert TREE['private']['daily']['2026'][TODAY]['lv']['hi']['vocab'], '어휘도 상 수준'
        assert 'mid' not in TREE['private']['daily']['2026'][TODAY]['lv'], '안 쓰는 수준은 안 만듦'
        await st.screenshot(path=f'{SHOTS}/s-reading.png', full_page=True)
        await st.get_by_text('학습 마치고 메뉴로 가기').click()
        await st.get_by_text('어떤 글을 써볼까?').wait_for()
        # 🆕 오늘 할 일: 마음·어휘·독해는 끝, 글은 아직
        await st.locator('#today-todo .garden').wait_for()
        for k, d in [('mood', '1'), ('vocab', '1'), ('reading', '1'), ('writing', '0')]:
            assert await st.locator(f'[data-todo={k}]').get_attribute('data-done') == d, k
        await st.wait_for_timeout(500)
        await st.screenshot(path=f'{SHOTS}/s-menu.png', full_page=True)
        await st.get_by_role('button', name='💡 글똥누기').click()
        # 🆕 너무 짧으면 낼 수 없음 (빈 글·한 줄로 MKL 받기 막기)
        await st.locator('textarea').fill('방학 좋다.')
        await st.get_by_text('🏃 선생님께 바로 제출하기').click()
        await st.get_by_text('글자만 더 쓰면 낼 수 있어').first.wait_for()
        assert len(TREE['years']['2026']['writings']['s01']) == 1, '짧은 글은 저장 안 됨'
        await st.locator('textarea').fill('방학에는 눈썰매도 타고 책도 많이 읽고 싶다. 할머니 댁에도 가고 싶다.')
        await st.get_by_text('✨ AI 피드백 받기').click()
        await st.get_by_text('솔직해서 좋아').wait_for()
        assert await st.get_by_text('조금 더 자세히').is_hidden(), '피드백은 3칸만, 나머지는 접힘'
        # 🆕 띄어쓰기만 바꾸면 고친 것으로 치지 않음
        await st.locator('textarea').fill('방학에는  눈썰매도 타고 책도 많이 읽고 싶다.  할머니 댁에도 가고 싶다.')
        assert await st.get_by_role('button', name='✅ 최종 제출하기').is_disabled(), '띄어쓰기만 바꿈'
        await st.locator('textarea').fill('방학에는 친구들과 눈썰매도 타고 책도 열 권 읽고 싶다. 할머니 댁에도 가고 싶다.')
        await st.get_by_text('🌏 담벼락에 공개하기').check()
        await st.get_by_text('✅ 최종 제출하기').click()
        await st.get_by_text('담벼락에도 올렸어').wait_for()
        w = TREE['years']['2026']['writings']['s01']; assert len(w) == 2, w
        wall = TREE['years']['2026']['wall']; assert len(wall) == 1 and list(wall.values())[0]['name'] == '김하늘', wall
        assert TREE['years']['2026']['writeIdx']['s01'][TODAY]['geulttong']
        print('학생 흐름 OK')

        # 새 비계: 나의 일기 (생각 꺼내기 → 문단 쓰기 → 점검 → 모으기 → AI → 고쳐 쓰기)
        await st.get_by_role('button', name='📖 나의 일기').click()
        await st.locator('.step-path li.now', has_text='생각 꺼내기').wait_for()
        assert await st.get_by_text('예: 피구 경기').count() == 0, '예시가 남아 있음'
        ins = st.get_by_placeholder('떠오르는 생각을 적어 봐')
        for i, t in enumerate(['체육 시간 피구', '억울함', '침착하게']): await ins.nth(i).fill(t)
        await st.get_by_text('🧭 막히면 보기').first.click()
        await st.get_by_text('처음 혼자 버스를 탄 날', exact=False).first.wait_for()
        await st.screenshot(path=f'{SHOTS}/s-plan.png', full_page=True)
        await st.get_by_text('✍️ 다음: 문단 쓰기').click()
        tas = st.locator('textarea')
        await tas.nth(0).fill('오늘 체육 시간에 피구를 했다. 나는 공을 맞았다.')
        await tas.nth(1).click()
        await st.get_by_role('button', name='그 순간').click()
        await tas.nth(1).type('나는 너무 억울했다. 공이 선 밖에서 날아왔기 때문이다. 얼굴이 화끈거렸다.')
        await tas.nth(2).fill('이 일을 겪으며 화가 나도 침착하게 말해야겠다고 생각했다. 다음에는 선생님께 차분히 말씀드릴 것이다. 그러면 더 잘 해결될 것이다.')
        await st.get_by_text('문장이 2개야').first.wait_for()
        v = await tas.nth(1).input_value(); assert v.startswith('그 순간 나는'), v
        await st.screenshot(path=f'{SHOTS}/s-compose.png', full_page=True)
        await st.get_by_text('🔍 다음: 중심 문장 찾기').click()
        # 🆕 3단계: 체크 대신 문단마다 중심 문장을 눌러 찾기
        await st.locator('.step-path li.now', has_text='중심 문장 찾기').wait_for()
        assert await st.get_by_role('button', name='문단마다 중심 문장을 찾아 줘').is_disabled()
        for i in range(3): await st.locator(f'[data-para="{i}"] [data-sent="0"]').click()
        await st.get_by_text('📑 한 편의 글로 모으기').click()
        full = await st.locator('textarea').input_value()
        assert full.count('\n\n') == 2, full
        await st.get_by_text('✨ AI 피드백 받기').click()
        await st.get_by_text('이 문장을 다듬어 볼까?').wait_for()
        await st.locator('textarea').fill(full.replace('나는 공을 맞았다.', '나는 공을 맞아서 밖으로 나갔다.'))
        await st.get_by_text('✅ 최종 제출하기').click()
        await st.get_by_text('멋진 글을 제출했어!').wait_for()
        assert TREE['years']['2026']['writeIdx']['s01'][TODAY]['diary']
        print('새 비계 일기 흐름 OK')

        # 새로고침해도 로그인 유지
        await st.reload(); await st.get_by_text('어떤 글을 써볼까?').wait_for()
        print('새로고침 유지 OK')

        # ── 선생님: 로그인 → 댓글 → 학년도
        te = await page_for(br, 'teacher')
        await te.goto(URL)
        await te.get_by_role('button', name='선생님').click()
        await te.get_by_placeholder('선생님 비밀번호 (기본: 1234)').fill('1234')
        await te.get_by_role('button', name='선생님 로그인').click()
        await te.get_by_text('👩‍🏫 선생님 대시보드').wait_for()
        await te.get_by_text('설렘').first.wait_for()
        await te.wait_for_timeout(700)
        await te.screenshot(path=f'{SHOTS}/t-moods.png', full_page=True)
        await te.locator('#mt-s01').click()   # 격자 칸 → 옆 창
        await te.get_by_text('방학이 다가와서').wait_for()
        await te.get_by_text('+ 댓글 달기 (선택)').click()
        await te.get_by_placeholder('이 학생에게만 보이는 따뜻한 댓글을 남겨보세요').fill('방학 기대되지!')
        await te.get_by_role('button', name='저장', exact=True).click()
        await te.wait_for_timeout(300)
        assert TREE['years']['2026']['moods'][TODAY]['s01']['comment'] == '방학 기대되지!'
        await te.screenshot(path=f'{SHOTS}/t-mood-open.png')
        await te.get_by_role('button', name='닫기').click()
        await te.get_by_role('button', name='📝 글 모아보기').click()
        await te.get_by_text('제출').first.wait_for()
        await te.wait_for_timeout(700)
        await te.screenshot(path=f'{SHOTS}/t-writings-table.png', full_page=True)
        # 💬 댓글 기다리는 글 → 차례로 (글 2편 → 하나 저장하면 다음 글)
        await te.get_by_role('button', name='💬 댓글 기다리는 글 2 ▶').click()
        await te.get_by_text('1/2').wait_for()
        await te.wait_for_timeout(700)
        await te.screenshot(path=f'{SHOTS}/t-writings-queue.png')
        await te.get_by_role('button', name='닫기').click()
        # 📚 종류별: 모든 종류 ▾ → 글똥누기 → 이 종류 글 모아 읽기
        await te.get_by_role('button', name='📚 모든 종류 ▾').click()
        await te.screenshot(path=f'{SHOTS}/t-writings-types.png', full_page=True)
        await te.locator('button:has-text("글똥누기1/3명")').click()
        await te.get_by_role('button', name='📖 이 종류 글 모아 읽기 ▶').click()
        await te.get_by_text('겨울 방학에 하고 싶은 일').first.wait_for()
        await te.wait_for_timeout(500)
        await te.screenshot(path=f'{SHOTS}/t-writings-bytype.png')
        await te.get_by_role('button', name='닫기').click()
        await te.get_by_role('button', name='✕ 모든 종류로').click()
        await te.get_by_role('button', name='김하늘 글똥누기').click()   # 카드의 종류 아이콘 → 그 글
        await te.get_by_text('겨울 방학에 하고 싶은 일').first.wait_for()
        await te.get_by_role('button', name='닫기').click()
        await te.locator('#wt-s01 button').first.click()             # 이름 → 그 학생 글 전체
        await te.get_by_text('+ 이 글에 댓글 달기').first.click()
        await te.locator('textarea').fill('열 권 응원해!')
        await te.get_by_role('button', name='댓글 저장').click()
        await te.wait_for_timeout(300)
        assert any(v.get('teacherComment') == '열 권 응원해!' for v in TREE['years']['2026']['writings']['s01'].values())
        await te.get_by_text('초안 · ✨ AI 피드백 자세히').first.click()
        await te.get_by_text('AI가 고른 문장').first.wait_for()
        await te.screenshot(path=f'{SHOTS}/t-writings.png')
        await te.get_by_role('button', name='닫기').click()
        print('선생님 댓글 OK')

        # 학생이 댓글 확인 + 답글
        await st.reload(); await st.get_by_text('방학 기대되지!').first.wait_for()
        await st.get_by_role('button', name='💬 답글 남기기').first.click()
        await st.get_by_placeholder('선생님께 하고 싶은 말을 적어봐').fill('네!')
        await st.get_by_role('button', name='답글 저장').click()
        await st.wait_for_timeout(300)
        assert TREE['years']['2026']['moods'][TODAY]['s01']['studentReply'] == '네!'
        print('학생 답글 OK')

        # 🆕 알림 내역: 지난 감정 댓글 → 그 페이지로, 읽어도 남고 ✕ 로만 지워짐
        await st.get_by_role('button', name='알림').click()
        await st.get_by_text('11/28 감정 댓글').wait_for()
        await st.get_by_text('11/28 감정 댓글').click()
        await st.get_by_text('2026-11-28의 내 마음').wait_for()
        await st.get_by_text('다음엔 잘할 거야').wait_for()
        assert TREE['years']['2026']['moods']['2026-11-28']['s01']['commentSeen'] is True
        await st.get_by_text('← 메뉴로 돌아가기').click()
        await st.get_by_text('어떤 글을 써볼까?').wait_for()
        await st.get_by_role('button', name='알림').click()
        await st.get_by_text('11/28 감정 댓글').wait_for()   # 읽어도 남아 있음
        n0 = await st.get_by_role('button', name='알림 지우기').count()
        await st.get_by_role('button', name='알림 지우기').first.click()
        await st.wait_for_timeout(300)
        assert await st.get_by_role('button', name='알림 지우기').count() == n0 - 1
        assert TREE['years']['2026']['notiHidden']['s01'], '지운 알림 저장'
        await st.reload(); await st.get_by_text('어떤 글을 써볼까?').wait_for()
        await st.get_by_role('button', name='알림').click()
        await st.wait_for_timeout(500)
        assert await st.get_by_role('button', name='알림 지우기').count() == n0 - 1, '새로고침 뒤에도 지운 알림은 안 보임'
        await st.keyboard.press('Escape'); await st.mouse.click(5, 300)
        print('알림 내역 OK')

        # 🆕 담벼락: 박솔이 김하늘 공개 글에 댓글 → 김하늘 알림 → 그 글로
        s2 = await page_for(br, 'student-s02', True)
        await s2.goto(URL)
        await s2.get_by_placeholder('아이디를 입력해줘').fill('s02')
        await s2.get_by_placeholder('비밀번호').fill('efgh')
        TREE['years']['2026']['moods'][TODAY]['s02'] = {'category': 'calm', 'emotion': '편안함', 'intensity': 2, 'reason': '그냥'}
        await s2.get_by_role('button', name='로그인하기').click()
        await s2.get_by_text('우리 반 담벼락').wait_for()
        await s2.get_by_text('우리 반 담벼락').click()
        await s2.get_by_text('김하늘').first.wait_for()
        await s2.get_by_text('눈썰매도 타고').click()
        await s2.get_by_role('button', name='가장 좋았던 부분은…').click()
        await s2.get_by_placeholder('따뜻하고 구체적인 댓글을 남겨 줘').type('눈썰매 부분이 신나 보여!')
        await s2.get_by_role('button', name='등록').click()
        await s2.get_by_text('가장 좋았던 부분은 눈썰매 부분이 신나 보여!').wait_for()
        wc = TREE['years']['2026']['wallComments']; c = list(list(wc.values())[0].values())[0]
        assert c['sid'] == 's02' and c['name'] == '박솔', c
        await s2.screenshot(path=f'{SHOTS}/s-wall.png', full_page=True)
        await st.reload(); await st.get_by_text('어떤 글을 써볼까?').wait_for()
        await st.get_by_text('새 댓글').first.wait_for()
        await st.get_by_role('button', name='알림').click()
        await st.get_by_text('담벼락 댓글 · 박솔').click()
        await st.get_by_text('🧱 우리 반 담벼락').wait_for()
        await st.get_by_text('눈썰매 부분이 신나 보여!').wait_for()
        # 내 글 보기에서 비공개로 돌리기
        await st.get_by_text('← 메뉴로 돌아가기').click()
        await st.get_by_text('✅ 제출 완료! 눌러서 다시 보기').first.click()
        await st.get_by_text('🌏 담벼락에 공개 중').wait_for()
        await st.get_by_role('button', name='비공개로 돌리기').click()
        await st.get_by_text('🔒 비공개 (선생님과 나만 볼 수 있어)').wait_for()
        assert not TREE['years']['2026'].get('wall'), '비공개로 돌리면 담벼락에서 빠짐'
        await st.get_by_role('button', name='🌏 담벼락에 공개하기').click()
        await st.get_by_text('🌏 담벼락에 공개 중').wait_for()
        await st.get_by_text('눈썰매 부분이 신나 보여!').wait_for()   # 다시 공개하면 댓글도 다시 보임
        await st.get_by_text('← 뒤로 가기').click()
        print('담벼락 OK')

        # 🆕 선생님: 담벼락 관리 · 수준 · 학년
        await te.reload(); await te.get_by_text('👩‍🏫 선생님 대시보드').wait_for()
        await te.get_by_role('button', name='담벼락', exact=True).click()
        await te.get_by_text('눈썰매도 타고').first.click()
        await te.get_by_text('눈썰매 부분이 신나 보여!').wait_for()
        await te.get_by_placeholder('선생님 댓글').fill('구체적인 칭찬 좋아요!')
        await te.get_by_role('button', name='등록').click()
        await te.get_by_text('구체적인 칭찬 좋아요!').wait_for()
        await te.get_by_role('button', name='💬 학생 댓글 열림 (눌러서 막기)').click()
        await te.wait_for_timeout(300)
        assert TREE['years']['2026']['config']['commentsOff'] is True
        await te.get_by_role('button', name='🔇 학생 댓글 막힘 (눌러서 열기)').click()
        await te.screenshot(path=f'{SHOTS}/t-wall.png', full_page=True)
        await te.get_by_role('button', name='어휘·독해·수준').click()
        await te.get_by_text('📊 학생별 수준 · 문해력').wait_for()
        await te.locator('tr', has_text='박솔').locator('select').select_option('lo')
        await te.wait_for_timeout(300)
        assert TREE['years']['2026']['levels']['s02']['manual'] == 'lo'
        await te.locator('tr', has_text='박솔').locator('select').select_option('')
        await te.wait_for_timeout(300)
        assert 'manual' not in TREE['years']['2026']['levels']['s02']
        await te.get_by_role('button', name='⟳ 자동 수준 다시 계산').click()
        await te.wait_for_timeout(400)
        print('levels', TREE['years']['2026']['levels'])
        await te.get_by_role('button', name='하 아직').nth(1).click()
        await te.get_by_text('lo 첫째 문단입니다.').wait_for()
        await te.screenshot(path=f'{SHOTS}/t-study.png', full_page=True)
        await te.get_by_role('button', name='선생님 설정').click()
        await te.get_by_text('이 학년도 학생들은').wait_for()
        await te.locator('select', has=te.locator('option', has_text='1학년')).select_option('6')
        await te.wait_for_timeout(300)
        assert TREE['years']['2026']['config']['grade'] == 6
        print('선생님 담벼락·수준·학년 OK')

        # 🆕 글똥누기 주제 만들기 → 보관함 → 오늘의 주제
        await te.get_by_role('button', name='선생님 설정').click()
        await te.get_by_placeholder('반영할 낱말 (선택) 예: 크리스마스, 눈').fill('눈')
        await te.get_by_role('button', name='📚 주제 DB에서 뽑기').click()
        await te.get_by_text('"눈이 펑펑 오면 하고 싶은 일 1"').wait_for()
        await te.get_by_role('button', name='🔄 다시 만들기').click()
        await te.get_by_text('"눈이 펑펑 오면 하고 싶은 일 2"').wait_for()
        await te.get_by_text('🗄️ 만든 주제 보관함 (2)').wait_for()
        await te.screenshot(path=f'{SHOTS}/t-topic.png', full_page=False)
        await te.get_by_role('button', name='오늘의 주제로').last.click()
        await te.wait_for_timeout(400)
        st_set = TREE['years']['2026']['settings']; assert st_set['topic'] == '눈이 펑펑 오면 하고 싶은 일 1' and st_set['questions'], st_set
        print('주제 만들기·보관함 OK')

        # 🆕 학급살이 설문: 선생님 열기 → 학생 응답 → 요약·학생별 비교 → 이름 수정 반영
        await te.get_by_role('button', name='학급살이 설문').click()
        await te.get_by_text('아직 연 설문이 없어요').wait_for()
        await te.locator('input.w-28').fill('2026-12')
        await te.get_by_role('button', name='📋 이 달 설문 열기').click()
        await te.get_by_text('학생 응답 받는 중').wait_for()
        assert TREE['years']['2026']['survey']['2026-12']['open'] is True
        assert TREE['years']['2026']['roster']['s02']['name'] == '박솔'
        await st.reload(); await st.get_by_text('12월 학급살이 되돌아보기').wait_for()
        await st.get_by_text('12월 학급살이 되돌아보기').click()
        await st.get_by_role('button', name='시작하기').click()
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_text('번 문항에 답해 줘').wait_for()
        for i in range(15): await st.locator('div.grid-cols-5').nth(i).get_by_role('button').nth(3).click()
        await st.get_by_role('button', name='다음 →').click()
        assert await st.get_by_role('button', name='김하늘').count() == 0, '나 자신은 빠져야 함'
        # 1블록
        await st.get_by_role('button', name='박솔').first.click()
        await st.locator('textarea').fill('박솔은 모둠 활동에서 친구 말을 끝까지 들어 줬어요.')
        await st.get_by_role('button', name='다음 →').click()
        # 2블록: 2-1, 2-3, 2-4 고르기 + 2-2, 2-5 쓰기
        grids = st.locator('div.grid.grid-cols-3')
        await grids.nth(0).get_by_role('button', name='최별').click()
        await grids.nth(1).get_by_role('button', name='박솔').click()
        await grids.nth(2).get_by_role('button', name='최별').click()
        tas = st.locator('textarea')
        await tas.nth(0).fill('최별이 요즘 말을 부드럽게 해요.'); await tas.nth(1).fill('더 친해지고 싶어서요.')
        # 🆕 모든 친구 고르기에 '없음 · 잘 모르겠음' 단추 / 2-4 는 고른 친구마다 어느 쪽인지 골라야 넘어감
        assert await st.get_by_role('button', name='없음 · 잘 모르겠음').count() == 3, '2-1·2-3·2-4 에 없음 단추'
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_text('최별 옆의 단추를 하나 골라 줘').wait_for()
        await st.locator('[data-kind-row="s03"]').get_by_role('button', name='지금 사이가 어색하거나 불편해요').click()
        # 🆕 2-5 이유는 고른 친구마다 (따로 있던 2-5 칸은 없어짐)
        assert await st.get_by_text('2-5.').count() == 0 and await st.locator('[data-kind-row="s03"] textarea').input_value() == '더 친해지고 싶어서요.'
        await st.locator('[data-kind-row="s03"] textarea').fill('음')
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_text('최별 칸에 불편한 이유를 조금 더 자세히 써 줘').wait_for()
        assert await st.locator('[data-kind-row="s03"] [data-why-label]').inner_text() == '불편한 이유' and '2-4. 우리 반에 ① 지금 사이가 어색하거나 불편한 친구' in await st.locator('body').inner_text()
        await st.locator('[data-kind-row="s03"] textarea').fill('예전에 다퉈서 어색한데 다시 놀고 싶어요.')
        await grids.nth(2).get_by_role('button', name='박솔').click()                       # 한 명 더 골랐다가
        assert await st.locator('[data-kind-row]').count() == 2
        await st.locator('[data-kind-row="s02"]').get_by_role('button', name='아직 어색하지만 친해지고 싶어요').click()
        assert await st.locator('[data-kind-row="s02"] [data-why-label]').inner_text() == '친해지고 싶은 이유'
        await st.locator('[data-kind-row="s02"] textarea').fill('같이 있으면 재미있어서요.')
        await st.locator('[data-kinds]').scroll_into_view_if_needed(); await st.screenshot(path=f'{SHOTS}/s-survey-kinds.png')
        await grids.nth(2).get_by_role('button', name='박솔').click()                       # 다시 뺌 → 그 친구 것은 저장 안 됨
        await grids.nth(0).get_by_role('button', name='없음 · 잘 모르겠음').click()           # 2-1 을 없음으로 → 2-2 는 건너뜀
        await st.get_by_text('이 질문은 건너뛰어도 돼').wait_for()
        await grids.nth(0).get_by_role('button', name='최별').click()                       # 다시 친구로
        await st.get_by_role('button', name='다음 →').click()
        # 3블록: 없음 → 글쓰기 건너뜀
        await st.get_by_role('button', name='없다고 생각합니다').click()
        await st.get_by_text('이 질문은 건너뛰어도 돼').wait_for()
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_role('button', name='없다고 생각합니다').click()
        await st.get_by_role('button', name='다음 →').click()
        await st.locator('textarea').fill('같이 놀면 더 즐거울 거야.')
        await st.get_by_role('button', name='다음 →').click()
        # 🆕 6-1 도 고른 친구마다 따로 쓴다 (단추 없이 글만, 6-2 칸은 없어짐)
        await st.get_by_role('button', name='박솔').click()
        assert await st.get_by_text('6-2.').count() == 0 and await st.locator('[data-kind-row="s02"] button').count() == 0
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_text('박솔 칸을 조금 더 자세히 써 줘').wait_for()
        await st.locator('[data-kind-row="s02"] textarea').fill('놀릴 때 그만하라고 했는데 계속했어. 사과해 주면 좋겠어.')
        await st.get_by_role('button', name='다음 →').click()
        await st.get_by_text('마지막으로 확인해 줘').wait_for()
        await st.screenshot(path=f'{SHOTS}/s-survey-review.png', full_page=True)
        await st.get_by_role('button', name='✅ 제출하기').click()
        await st.get_by_text('설문을 냈어!').wait_for()
        r = TREE['years']['2026']['surveyRes']['2026-12']['s01']
        assert r['q1_1'] == ['s02'] and r['q3_2'] == '' and len(r['self']) == 15 and r['self'][0] == 4, r
        assert r['q2_4'] == ['s03'] and r['q2_4k'] == {'s03': 'unc'} and r['q2_1'] == ['s03'], r
        assert r['q6_1'] == ['s02'] and r['q6_1r'] == {'s02': '놀릴 때 그만하라고 했는데 계속했어. 사과해 주면 좋겠어.'} and r['q6_2'].startswith('박솔: 놀릴 때') and 'q6_1k' not in r, r
        assert r['q2_4r'] == {'s03': '예전에 다퉈서 어색한데 다시 놀고 싶어요.'} and r['q2_5'] == '최별(어색·불편): 예전에 다퉈서 어색한데 다시 놀고 싶어요.', r
        assert await st.get_by_text('12월 학급살이 되돌아보기').count() == 0, '낸 뒤엔 카드가 사라짐'
        await te.reload(); await te.get_by_role('button', name='학급살이 설문').click()
        await te.get_by_text('응답 1 / 3명').wait_for()
        await te.screenshot(path=f'{SHOTS}/t-survey-summary.png', full_page=True)
        await te.get_by_role('button', name='학생별 비교').click()
        await te.locator('select').nth(2).select_option('s02')
        await te.get_by_text('박솔은 모둠 활동에서').wait_for()
        await te.screenshot(path=f'{SHOTS}/t-survey-student.png', full_page=True)
        # 이름 수정 → 명단 반영
        await te.get_by_role('button', name='선생님 설정').click()
        await te.evaluate("window.prompt = () => '박솔이'")
        await te.get_by_role('button', name='이름 수정').nth(1).click()
        await te.wait_for_timeout(500)
        assert TREE['years']['2026']['roster']['s02']['name'] == '박솔이' and TREE['years']['2026']['students']['s02']['name'] == '박솔이'
        assert any(c['name'] == '박솔이' for cs in TREE['years']['2026']['wallComments'].values() for c in cs.values()), '담벼락 댓글 이름도 바뀜'
        print('학급살이 설문 OK')

        # 학년도: 2027 만들기 → 학생 로그인 학년도로 지정 → 새 학생 가입 → 학년도 분리 확인
        await te.get_by_role('button', name='선생님 설정').click()
        await te.get_by_text('📚 학년도 관리').wait_for()
        await te.locator('input[inputmode=numeric]').fill('2027')
        await te.get_by_text('➕ 새 학년도 만들기').click()
        await te.locator('span.font-bold', has_text='2027학년도').wait_for()
        btns = te.get_by_role('button', name='학생 로그인 학년도로 지정')
        print('지정 버튼 수', await btns.count())
        await btns.first.click()
        await te.wait_for_timeout(800)
        print('meta', TREE['meta'])
        assert TREE['meta']['currentYear'] == '2027'
        await te.screenshot(path=f'{SHOTS}/t-years.png')
        st2 = await page_for(br, 'student2', True)
        await st2.goto(URL)
        await st2.get_by_role('button', name='회원가입하기').click()
        await st2.get_by_placeholder('네 이름은 뭐야?').fill('이바다')
        await st2.get_by_placeholder('아이디를 입력해줘').fill('n01')
        await st2.get_by_placeholder('비밀번호').fill('qwer')
        await st2.get_by_role('button', name='가입하고 시작하기').click()
        await st2.get_by_text('오늘 하루는 어땠어?').wait_for()
        assert 'n01' in TREE['years']['2027']['students'] and 'n01' not in TREE['years']['2026']['students']
        await te.locator('select').first.select_option('2027')
        await te.get_by_role('button', name='😊 마음').click()
        await te.get_by_role('button', name='⬜ 아직 1').click()
        await te.get_by_text('이바다').wait_for()
        print('학년도 분리 OK')
        await br.close()
    print('페이지 오류:', ERR or '없음')
    if ERR: sys.exit(1)

if __name__ == '__main__':
    asyncio.run(main())
