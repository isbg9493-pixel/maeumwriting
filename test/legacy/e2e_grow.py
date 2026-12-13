"""🌱 2026-12-11 개편 점검: 다시 쓰기 고리 · 내 글 서랍 · 오늘 할 일/강제 끄기 · 오늘의 글 · 댓글 단추 · 학생 요약 · 감정 흐름 · 미리 만들기
   먼저: sh test/build-test.sh   실행: python3 test/e2e_grow.py   (e2e.py 의 가짜 Firebase·GAS 를 그대로 빌려 쓴다)"""
import asyncio, sys, os, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e
from e2e import TREE, TODAY, page_for, PORT, ERR, async_playwright

def day(n): return (datetime.date.fromisoformat(TODAY) + datetime.timedelta(days=n)).isoformat()
def next_school_day():
    d = datetime.date.fromisoformat(TODAY) + datetime.timedelta(days=1)
    while d.weekday() >= 5: d += datetime.timedelta(days=1)
    return d.isoformat()

DIARY = '오늘 체육 시간에 피구를 했다. 나는 공을 맞았다.\n\n그 순간 나는 억울했다. 공이 선 밖에서 날아왔기 때문이다.\n\n다음에는 차분히 말할 것이다.'
Y = TREE['years']['2026']
TREE['private']['users']['2026']['s03'] = {'id': 's03', 'pw': 'ijkl', 'name': '최별', 'mustChangePassword': False}
Y['writings']['s01']['w1'] = {'date': TODAY, 'type': 'diary', 'originalDraft': DIARY, 'final': DIARY, 'at': TODAY + 'T01:00:00Z', 'teacherComment': '그때 마음을 더 자세히 써 볼까?', 'commentSeen': True, 'commentAt': TODAY + 'T02:00:00Z'}
Y['writeIdx'] = {'s01': {TODAY: {'diary': 'w1'}}}
done = {'completed': True, 'score': 5, 'total': 5, 'results': []}
Y['quiz']['s01'] = {TODAY: {'vocab': done, 'reading': done}}
Y['moods'][TODAY] = {'s01': {'category': 'green', 'emotion': '편안함', 'intensity': 2, 'reason': '그냥'}}
Y['moodIdx']['s01'][TODAY] = True
# 감정 흐름: 박솔 = 최근 3번 연속 화남·슬픔, 최별 = 열흘 전 기록 뒤로 없음
for n, c in [(-3, 'red'), (-2, 'blue'), (-1, 'red')]: Y['moods'].setdefault(day(n), {})['s02'] = {'category': c, 'emotion': '화남', 'intensity': 2, 'reason': '..'}
Y['moods'].setdefault(day(-10), {})['s03'] = {'category': 'green', 'emotion': '편안함', 'intensity': 2, 'reason': '..'}
Y['quizSummary'] = {TODAY: {'reading': {'s02': {'score': 1, 'total': 5, 'lv': 'mid', 'summary': '이 글은 고양이에 대한 글이다.'}}}}

async def login(pg, uid, pw):
    await pg.goto(f'http://127.0.0.1:{PORT}/index.html')
    await pg.get_by_placeholder('아이디를 입력해줘').fill(uid)
    await pg.get_by_placeholder('비밀번호').fill(pw)
    await pg.get_by_role('button', name='로그인하기').click()

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        SH = e2e.SHOTS

        # ── ① 학생: 댓글 받은 글 다시 쓰기 + 내 글 서랍
        st = await page_for(br, 'student', True)
        await login(st, 's01', 'abcd')
        await st.locator('#today-todo .garden').wait_for()
        await st.get_by_role('button', name='나의 일기').click()            # 오늘 낸 글 → 글 보기
        await st.get_by_text('그때 마음을 더 자세히 써 볼까?').wait_for()
        await st.locator('[data-rewrite]').click()
        assert await st.locator('[data-rewrite-save]').is_disabled(), '안 고치면 못 냄'
        await st.locator('[data-rewrite-text]').fill(DIARY.replace('그 순간 나는 억울했다.', '그 순간 나는 얼굴이 화끈거릴 만큼 억울했다.') + ' 그러면 친구도 내 마음을 알 것이다.')
        await st.locator('[data-rewrite-save]').click()
        await st.locator('[data-rev-view]').wait_for()
        w = Y['writings']['s01']['w1']
        assert w['rev']['n'] == 1 and '화끈거릴' in w['rev']['text'] and w['revSeen'] is False, w
        assert w['final'] == DIARY, '처음 낸 글은 그대로'
        assert await st.locator('[data-rev-view] [data-changes]').get_attribute('data-changes') == '2', '달라진 문장 2개 표시'
        await st.screenshot(path=f'{SH}/s-rewrite.png', full_page=True)
        await st.get_by_text('← 뒤로 가기').click()
        await st.get_by_role('button', name='🗂️ 내 글 서랍').click()
        await st.locator('#growth').wait_for()
        assert await st.locator('[data-stat=count]').inner_text() == '2' and await st.locator('[data-stat=rev]').inner_text() == '1'
        await st.get_by_text('내 마음 달력').wait_for()
        await st.wait_for_timeout(400)
        await st.screenshot(path=f'{SH}/s-growth.png', full_page=True)
        print('다시 쓰기·내 글 서랍 OK')

        # ── ② 선생님: 다시 쓴 글 확인 · 댓글 단추 · 학생 요약 · 감정 흐름 · 미리 만들기 · 설정
        te = await page_for(br, 'teacher')
        await te.goto(f'http://127.0.0.1:{PORT}/index.html')
        await te.get_by_role('button', name='선생님').click()
        await te.get_by_placeholder('선생님 비밀번호 (기본: 1234)').fill('1234')
        await te.get_by_role('button', name='선생님 로그인').click()
        await te.get_by_text('👩‍🏫 선생님 대시보드').wait_for()
        await te.locator('[data-flow]').wait_for()
        flow = await te.locator('[data-flow]').inner_text()
        assert '박솔 · 3번 연속' in flow and '최별 · 10일째 기록 없음' in flow, flow
        await te.screenshot(path=f'{SH}/t-flow.png')
        await te.get_by_role('button', name='알림').click()
        await te.get_by_text('김하늘 · [나의 일기] 다시 쓴 글').wait_for()
        await te.keyboard.press('Escape'); await te.mouse.click(5, 400)
        await te.get_by_role('button', name='📝 글 모아보기').click()
        await te.locator('#wt-s01').get_by_text('🌱').wait_for()
        await te.locator('#wt-s01 button').first.click()
        await te.locator('[data-rev-card]').wait_for()
        await te.get_by_text('🌱 다시 쓴 글 · 새 글').wait_for()
        await te.wait_for_timeout(300)
        assert Y['writings']['s01']['w1']['revSeen'] is True, '열어 보면 읽음'
        await te.screenshot(path=f'{SH}/t-rev.png')
        await te.get_by_text('수정').first.click()
        await te.locator('textarea').first.fill('마음이 잘 드러나서 좋아요.')
        await te.locator('[data-preset-add]').first.click()
        await te.wait_for_timeout(300)
        assert TREE['shared']['commentPresets']['writing'] == ['마음이 잘 드러나서 좋아요.'], TREE['shared'].get('commentPresets')
        await te.locator('textarea').first.fill('')
        await te.locator('[data-presets=writing] button', has_text='마음이 잘 드러나서').first.click()
        assert await te.locator('textarea').first.input_value() == '마음이 잘 드러나서 좋아요.', '단추를 누르면 들어감'
        async with te.expect_popup() as pop:
            await te.locator('[data-report]').click()
        rp = await pop.value
        await rp.wait_for_load_state()
        txt = await rp.inner_text('body')
        assert '김하늘 — 마음 쑥쑥 요약' in txt and '다시 쓴 글' in txt and '나의 일기 2' in txt, txt[:300]
        await rp.screenshot(path=f'{SH}/t-report.png', full_page=True)
        await rp.close()
        await te.get_by_role('button', name='닫기').click()
        print('다시 쓴 글 확인·댓글 단추·학생 요약·감정 흐름 OK')

        await te.get_by_role('button', name='어휘·독해·수준').click()
        await te.locator('[data-summaries]').get_by_text('이 글은 고양이에 대한 글이다.').wait_for()
        await te.locator('[data-premake-next]').click()
        await te.get_by_text('미리 만들었어요').wait_for(timeout=15000)
        nd = next_school_day()
        made = TREE['private']['daily']['2026'][nd]['lv']
        assert made['mid']['vocab'] and made['mid']['reading'] and made['hi']['vocab'], list(made)
        await te.get_by_text('다음 등교일 자료를 보는 중').wait_for()
        print('한 문장 요약·미리 만들기 OK')

        await te.get_by_role('button', name='선생님 설정').click()
        await te.locator('[data-force-study]').click(); await te.wait_for_timeout(400)
        await te.locator('[data-today-type]').select_option('diary')
        await te.wait_for_timeout(400)
        assert Y['config']['forceStudy'] is False and Y['config']['todayType'] == 'diary', Y['config']
        await te.screenshot(path=f'{SH}/t-flow-setting.png', full_page=True)

        # ── ③ 강제를 끈 반의 학생: 마음만 하고 바로 메뉴 → 오늘 할 일에 안 한 것 표시 → 오늘의 글이 크게
        s3 = await page_for(br, 'student3', True)
        await login(s3, 's03', 'ijkl')
        await s3.get_by_text('오늘 하루는 어땠어?').wait_for()
        await s3.get_by_text('평온 계열').click(); await s3.get_by_role('button', name='차분함').click()
        await s3.get_by_placeholder('편하게 한 줄로 적어봐!').fill('아침이 조용해서')
        await s3.get_by_role('button', name='내 마음 전송하기 🚀').click()
        await s3.locator('#today-todo .garden').wait_for()                      # 어휘·독해를 거치지 않고 메뉴로
        assert await s3.locator('[data-todo=vocab]').get_attribute('data-done') == '0'
        await s3.locator('#today-writing').get_by_text('나의 일기').wait_for()
        await s3.get_by_text('다른 글도 써 볼까?').wait_for()
        await s3.wait_for_timeout(500)
        await s3.screenshot(path=f'{SH}/s-menu-free.png', full_page=True)
        await s3.locator('[data-todo=vocab]').click()
        await s3.get_by_text('🔤 오늘의 어휘').wait_for()
        assert await s3.get_by_text('🔒').count() == 0, '강제를 끄면 잠금 안내가 없음'
        await s3.get_by_text('← 뒤로 가기').click()
        await s3.locator('#today-writing').click()
        await s3.locator('.step-path li.now', has_text='생각 꺼내기').wait_for()
        print('강제 끄기·오늘 할 일·오늘의 글 OK')

        # 다시 켜면 예전처럼 어휘부터
        Y['config']['forceStudy'] = True
        await s3.reload()
        await s3.get_by_text('🔒 오늘의 어휘·독해 학습을 마쳐야').wait_for()
        print('강제 켜기 OK')
        await br.close()
    print('페이지 오류:', ERR or '없음')
    if ERR: sys.exit(1)

if __name__ == '__main__':
    asyncio.run(main())
