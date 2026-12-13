"""🔎 설문 결과 분석·교우관계 지도 점검 (2026-12-12)
   먼저: sh test/build-test.sh   실행: python3 test/e2e_insight.py   (PHONE=1 이면 폰 크기)
   가짜 반 19명의 11월·12월 응답을 넣고: 분석 탭 → 지도(선·이름표) → 겹쳐 보기 → 이름 눌러 보기 → 마감하면 분석이 바로 열림 → 밖으로 나가는 요청 없음"""
import asyncio, sys, os, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e
from e2e import TREE, page_for, PORT, async_playwright
from e2e import TREE as T0

NAMES = ['김가람','김나은','김도윤','김라희','김민서','김보람','박서준','설아','성유진','소하늘','신지호','안예린','유재석','윤채원','양현우','정다은','제민수','조은별','한솔']
IDS = ['s%02d' % (i + 1) for i in range(19)]
Y = TREE['years']['2026']
Y['students'] = {i: {'name': n, 'loginId': i} for i, n in zip(IDS, NAMES)}
blocks = [{'title': 't', 'items': [{'id': q, 'type': 'pick', 'tone': t, 'text': q + ' 질문?'} for q, t in (('q1_1','good'),('q2_1','good'),('q2_3','bond'),('q2_4','bond'),('q3_1','hard'),('q4_1','care'),('q6_1','hard'))]}]
SELF = ['문항 %d' % (i + 1) for i in range(15)]
def sv(open_): return {'title': '학급살이 되돌아보기', 'intro': '', 'self': SELF, 'blocks': blocks, 'open': open_}
def r(play, self=4, **kw):
    d = {'at': '2026-12-10T09:00:00', 'self': [self] * 15, 'q2_3': ['s%02d' % x for x in play]}
    for k, v in kw.items(): d[k] = ['_none'] if v == 'none' else ['s%02d' % x for x in v]
    return d
DEC = {
  's01': r([2, 3], q1_1=[2], q3_1=[5], q4_1=[13]), 's02': r([1, 3], q1_1=[1], q3_1=[5], q6_1=[5]), 's03': r([1, 2], q1_1=[1], q3_1=[5]),
  's04': r([5], q4_1=[13], q3_1='none'), 's05': r([4], self=3, q6_1=[2], q3_1='none'), 's06': dict(r([4], q3_1=[5], q6_1=[4], q2_4=[11]), q2_4k={'s11': 'unc'}, q2_4r={'s11': '지난번에 다툰 뒤로 말을 안 해요.'}),
  's07': r([8, 11], q1_1=[8], q2_1=[9]), 's08': r([7, 9], q1_1=[7]), 's09': r([8, 10], q2_1=[7]), 's10': r([9, 14], q3_1=[9]),
  's11': dict(r([1, 7], q2_4=[6]), q2_4k={'s06': 'want'}, q2_4r={'s06': '그림을 잘 그려서 같이 그려 보고 싶어요.'}), 's12': r([11], q1_1=[11]), 's13': r([], self=2, q3_1='none'),
  's15': r([16, 17]), 's16': r([15, 17], q1_1=[15]), 's17': r([15, 16]), 's18': r([19], q2_1=[19]), 's19': r([18], q1_1=[18]),
}   # s14 는 안 냄
NOV = {'s05': r([4], self=4), 's01': r([2], q3_1=[5]), 's13': r([], self=2), 's02': r([1])}
DEC['s01']['q3_2'] = '쉬는 시간에 싫다는데 별명을 불렀어요.'; DEC['s06']['q3_2'] = '줄 설 때 밀었어요.'
DEC['s02']['q6_1r'] = {'s05': '체육 시간에 놀려서 속상했어. 사과해 주면 좋겠어.'}; DEC['s02']['q6_2'] = '김민서: 체육 시간에 놀려서 속상했어. 사과해 주면 좋겠어.'
for b_ in blocks[0]['items'][:]:
    if b_['id'] in ('q3_1', 'q6_1'): blocks[0]['items'].append({'id': b_['id'][:-1] + '2', 'type': 'text', 'of': b_['id'], 'text': b_['id'] + ' 까닭'})
Y['survey'] = {'2026-11': sv(False), '2026-12': sv(True)}
Y['surveyRes'] = {'2026-11': NOV, '2026-12': DEC}

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        te = await page_for(br, 'teacher')
        out = []; te.on('request', lambda q: out.append(q.url) if ('127.0.0.1' not in q.url and 'fake-gas' not in q.url and 'jsdelivr' not in q.url and 'fonts.g' not in q.url and not q.url.startswith('data:')) else None)
        gas_calls = []; te.on('request', lambda q: gas_calls.append(q.post_data or '') if 'fake-gas' in q.url else None)
        errs = []; te.on('pageerror', lambda e: errs.append(str(e)))
        await te.goto(f'http://127.0.0.1:{PORT}/index.html')
        await te.get_by_role('button', name='선생님').click()
        await te.get_by_placeholder('선생님 비밀번호 (기본: 1234)').fill('1234')
        await te.get_by_role('button', name='선생님 로그인').click()
        await te.get_by_text('👩‍🏫 선생님 대시보드').wait_for()
        if os.environ.get('PHONE'): await te.get_by_role('button', name='학급살이 설문').scroll_into_view_if_needed()
        await te.get_by_role('button', name='학급살이 설문').click()
        await te.get_by_text('응답 18 / 19명').wait_for()
        n0 = len(gas_calls)
        await te.get_by_role('button', name='🔎 결과 분석·관계 지도').click()
        await te.locator('[data-insight]').wait_for()
        assert await te.get_by_text('아직 응답을 받는 중이에요').count() == 1, '진행 중 안내'
        assert await te.locator('#sociomap [data-node]').count() == 19, '이름표 19개'
        # 🧊 입체가 기본: 끌면 돌아가고(이름표 자리가 바뀜), 끌다 놓은 것은 누르기로 치지 않음, 평면으로 바꿀 수 있음
        if os.environ.get('PHONE'):   # 폰은 평면부터 — 입체로 바꿔서 같은 점검
            assert await te.locator('#sociomap svg[role=img]').get_attribute('data-mode') == '2d'
            await te.get_by_role('button', name='🧊 입체').click()
        assert await te.locator('#sociomap svg[role=img]').get_attribute('data-mode') == '3d'
        tr0 = await te.locator('[data-node="s01"]').get_attribute('transform')
        await te.locator('#sociomap svg[role=img]').scroll_into_view_if_needed()
        bx = await te.locator('#sociomap svg[role=img]').bounding_box()
        mx, my = bx['x'] + bx['width'] * 0.5, bx['y'] + bx['height'] * 0.5
        if not os.environ.get('PHONE'):   # (폰 흉내에서는 마우스 끌기를 못 해 건너뜀)
            await te.mouse.move(mx, my); await te.mouse.down(); await te.mouse.move(mx + 140, my + 30, steps=6); await te.mouse.up()
            tr1 = await te.locator('[data-node="s01"]').get_attribute('transform')
            assert tr0 != tr1, '끌면 지도가 돌아감'
            assert await te.locator('[data-focus]').count() == 0, '돌린 것은 이름 누르기가 아님'
        ops = set([await te.locator(f'[data-node="{i}"]').get_attribute('opacity') for i in IDS]); assert len(ops) > 5, '깊이에 따라 진하기가 다름'
        await te.screenshot(path=f'{e2e.SHOTS}/t-survey-insight-3d.png')
        await te.get_by_role('button', name='처음 각도로').click()
        assert await te.locator('[data-node="s01"]').get_attribute('transform') == tr0, '처음 각도로'
        await te.get_by_role('button', name='▶ 천천히 돌리기').click(); await te.wait_for_timeout(500)
        assert await te.locator('[data-node="s01"]').get_attribute('transform') != tr0, '천천히 돌리기'
        await te.get_by_role('button', name='⏸ 멈추기').click()
        await te.get_by_role('button', name='▦ 평면').click()
        assert await te.locator('#sociomap svg[role=img]').get_attribute('data-mode') == '2d' and await te.locator('#sociomap [data-node]').count() == 19
        assert await te.get_by_role('button', name='처음 각도로').count() == 0
        await te.get_by_role('button', name='🧊 입체').click()
        lines = await te.locator('#sociomap svg[role=img] > line').count()
        assert lines == 12 + 4, f'서로 고른 12쌍 + 한쪽만 4개 = 16선 (지금 {lines})'
        txt = await te.locator('[data-insight]').inner_text()
        for must in ['무리 5개', '김가람 · 김나은 · 김도윤', '박서준 · 설아 · 성유진 · 소하늘 · 신지호', '김민서 4명', '성유진 1명', '유재석 2명', '김나은 ↔ 김민서', '김보람 → 신지호', '신지호 → 김보람', '김민서 1 → 4', '유재석 2.0', '김민서 3.0 ← 4.0', '11월보다']:
            assert must.replace(' ', '') in txt.replace(' ', '').replace('\n', ''), f'분석에 "{must}" 가 있어야 함'
        import re
        assert re.search(r'같이 논 친구로 아무도 고르지 않은 학생[\s\S]{0,40}김보람[\s\S]{0,12}안예린[\s\S]{0,12}유재석', txt), '아무도 안 고른 학생: 김보람·안예린·유재석'
        assert re.search(r'설문을 안 낸 학생\s*윤채원', txt), '안 낸 학생 윤채원'
        await te.wait_for_timeout(300); await te.screenshot(path=f'{e2e.SHOTS}/t-survey-insight.png', full_page=True)
        assert '김보람 ↔ 신지호' not in txt, '한쪽은 불편·한쪽은 친해지고 싶음 → 서로 친해지고 싶은 사이가 아님'
        # 2-4 줄에서 'A → B' 를 누르면 그 이유만
        await te.locator('[data-insight] button', has_text='김보람 → 신지호').click()
        pb = (await te.locator('[data-pair]').inner_text()).replace('\n', ' ')
        assert '김보람 → 신지호 · 어색·불편: 지난번에 다툰 뒤로 말을 안 해요.' in pb and '신지호 → 김보람 · 친해지고 싶음: 그림을 잘 그려서' in pb, pb
        await te.locator('[data-pair] button', has_text='닫기').click()
        assert await te.locator('[data-pair]').count() == 0
        # 📌 친구들이 고른 학생 → 이름을 누르면 **그 줄의 질문에서** 누가 어떤 까닭으로 골랐는지만 (다른 질문 것은 안 나옴)
        assert await te.locator('[data-why]').count() == 0
        await te.locator('[data-insight] button', has_text='김민서').first.click()        # 3-1 줄의 김민서
        wy = (await te.locator('[data-why="s05"]').inner_text()).replace('\n', ' ')
        assert await te.locator('[data-why]').get_attribute('data-why-row') == 'hard' and await te.locator('[data-why-q]').count() == 1 and await te.locator('[data-why-q="q3_1"]').count() == 1
        assert '김가람: 쉬는 시간에 싫다는데 별명을 불렀어요.' in wy and '김보람: 줄 설 때 밀었어요.' in wy and '김나은: (글 없음)' in wy, wy
        assert '체육 시간에 놀려서' not in wy and '김라희' not in wy and '6-1' not in wy, '6-1·2-3 까닭은 3-1 줄에 안 나옴: ' + wy
        assert await te.locator('[data-focus]').count() == 1, '지도에서도 그 학생 선만'
        await te.locator('[data-why]').scroll_into_view_if_needed(); await te.locator('[data-why]').screenshot(path=f'{e2e.SHOTS}/t-survey-why.png')
        # 다른 줄(4-1 도움 필요)의 유재석 → 그 줄 아래로 옮겨 가고 4-1 것만
        await te.locator('[data-insight] button', has_text='유재석').filter(has_text='2명').click()
        assert await te.locator('[data-why]').count() == 1 and await te.locator('[data-why]').get_attribute('data-why-row') == 'care' and await te.locator('[data-why-q="q4_1"]').count() == 1
        w2 = (await te.locator('[data-why="s13"]').inner_text()).replace('\n', ' ')
        assert '김가람' in w2 and '김라희' in w2 and '2명' in w2, w2
        # 칭찬 줄은 1-1·2-1 두 질문
        await te.locator('[data-insight] button', has_text='박서준').filter(has_text='2명').click()
        assert await te.locator('[data-why]').get_attribute('data-why-row') == 'praise' and await te.locator('[data-why-q]').count() == 2
        await te.locator('[data-why] button', has_text='닫기').click()
        assert await te.locator('[data-why]').count() == 0 and await te.locator('[data-focus]').count() == 0
        # 🎨 긍정(초록) · 부정(주황·빨강) 색
        strokes = await te.eval_on_selector_all('#sociomap svg[role=img] > line', 'ls => ls.map(l => l.getAttribute("stroke"))')
        assert set(strokes) == {'#12805c', '#4fb58f'}, strokes
        await te.locator('[data-neg]').click()
        strokes = await te.eval_on_selector_all('#sociomap svg[role=img] > line', 'ls => ls.map(l => l.getAttribute("stroke"))')
        assert strokes.count('#e8590c') == 3 and strokes.count('#c81e4a') == 5 and strokes.count('#a16207') == 1 and len(strokes) == 25, strokes
        assert '겹쳐 본 선' in await te.locator('[data-shown]').inner_text()
        # 🖨️ 인쇄·PDF: 새 창에 평면 지도 + 켜 둔 선 + 주의 글 (누르는 단추들은 빠짐)
        async with te.context.expect_page() as pi: await te.locator('[data-print]').click()
        pr = await pi.value; await pr.wait_for_load_state()
        await pr.get_by_text('12월 학급살이 설문 결과').wait_for()
        ph = await pr.content()
        assert 'data-mode="2d"' in ph and '확인되지 않은 아이들의 의견' in ph and ph.count('stroke="#c81e4a"') >= 5 and '무리 5개' in ph.replace('</b>', '') or '무리' in ph, '인쇄 창 내용'
        assert await pr.locator('[data-node]').count() == 19 and await pr.locator('[data-print]').is_hidden() and await pr.locator('[data-layers]').is_hidden() and await pr.locator('[data-shown]').is_visible()
        assert await pr.evaluate('getComputedStyle(document.querySelector("[data-insight] .grid")).display') == 'grid', '인쇄 창에 화면 스타일이 옮겨짐'
        await pr.emulate_media(media='print'); await pr.pdf(path='/tmp/insight.pdf', format='A4', print_background=True)
        await pr.close()
        assert await te.locator('#sociomap svg[role=img]').get_attribute('data-mode') == '3d', '인쇄 뒤 입체로 돌아옴'
        await te.locator('[data-neg]').click()
        assert await te.locator('#sociomap svg[role=img] > line').count() == 16
        # 겹쳐 보기
        await te.locator('[data-layers]').get_by_text('속상한 마음이 남은 친구 (6-1)').click()
        assert await te.locator('#sociomap svg[role=img] > line').count() == 16 + 3, '6-1 선 3개가 더해짐'
        await te.locator('[data-layers]').get_by_text('속상한 마음이 남은 친구 (6-1)').click()
        # 이름 눌러 보기 (목록의 단추 → 지도에서 그 학생만)
        await te.locator('[data-node="s11"]').dispatch_event('click')   # 입체에서는 이름표가 겹쳐 보일 수 있어 직접 누름
        f = await te.locator('[data-focus]').inner_text()
        assert '신지호' in f and '서로 고른 친구 박서준' in f and '고른 친구 2명' in f and '안예린' in f, f
        dim = await te.locator('#sociomap [data-node="s16"]').get_attribute('opacity')
        assert dim == '0.22', '상관없는 학생은 흐리게'
        await te.wait_for_timeout(200)
        await te.screenshot(path=f'{e2e.SHOTS}/t-survey-insight-focus.png')
        await te.locator('[data-node="s11"]').dispatch_event('click')   # 입체에서는 이름표가 겹쳐 보일 수 있어 직접 누름
        assert await te.locator('[data-focus]').count() == 0
        # 가로 넘침
        over = await te.evaluate('document.documentElement.scrollWidth - innerWidth')
        assert over <= 1, f'가로 넘침 {over}'
        # 마감하면 분석이 바로 열림
        await te.get_by_role('button', name='반 전체 요약').click()
        await te.get_by_role('button', name='⏹ 마감하기').click()
        await te.locator('[data-insight]').wait_for()
        await te.get_by_text('마감됨').wait_for()
        assert await te.get_by_text('아직 응답을 받는 중이에요').count() == 0 and Y['survey']['2026-12']['open'] is False
        # 지난 달(견줄 달 없음)
        await te.locator('select').nth(1).select_option('2026-11')
        await te.locator('[data-insight]').wait_for()
        t11 = await te.locator('[data-insight]').inner_text()
        assert '달라진 학생' not in t11 and '무리 1개' in t11, '11월: 견줄 달이 없으면 변화 줄 없음'
        # 🔒 분석하면서 밖으로 나간 것 없음 (GAS 로도 응답을 보내지 않는다)
        assert not out, f'밖으로 나간 요청: {out[:3]}'
        for c in gas_calls[n0:]: assert 'q2_3' not in c and 'surveyRes' not in c, 'GAS 로 응답이 나감'
        assert not errs, errs
        print('설문 분석·교우관계 지도 OK  (선', lines, '개)')
        await br.close()
asyncio.run(main())
