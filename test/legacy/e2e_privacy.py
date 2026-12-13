"""
🔒 개인정보 점검 (가짜 Firebase + 가짜 GAS)
  sh test/build-test.sh && python3 test/e2e_privacy.py
① 오래 가만히 두면 자동 로그아웃(시험에선 4초) + 기기를 두고 간 뒤 새로 열어도 로그아웃
② 지난 학년도 📦 내보내기(ZIP: 목록·학생별 HTML·선생님용 백업) → 🗑️ 지우기(글자 확인) → years·private·meta 에서 사라짐
"""
import asyncio, sys, io, json, zipfile
import e2e
from e2e import TREE, page_for, PORT, ERR
from playwright.async_api import async_playwright

URL = f'http://127.0.0.1:{PORT}/index.html'

async def main():
    # 지난 학년도(2025) 기록
    TREE['meta']['years']['2025'] = {'label': '2025학년도'}
    TREE['private']['users']['2025'] = {'old1': {'id': 'old1', 'pw': 'x', 'name': '옛하늘'}}
    TREE['private'].setdefault('daily', {})['2025'] = {'2025-12-01': {'lv': {}}}
    TREE['years']['2025'] = {
        'students': {'old1': {'name': '옛하늘', 'loginId': 'old1'}, 'old2': {'name': '옛솔', 'loginId': 'old2'}},
        'writings': {'old1': {'w1': {'date': '2025-11-03', 'type': 'diary', 'topic': '가을 소풍', 'final': '소풍 가서 <b>김밥</b>을 먹었다.\n즐거웠다.', 'teacherComment': '맛있었겠다!'}}},
        'moods': {'2025-11-03': {'old1': {'category': 'yellow', 'emotion': '신남', 'intensity': 4, 'reason': '소풍'}}},
        'surveyRes': {'2025-11': {'old1': {'q1_1': ['old2']}}},
    }
    async with async_playwright() as pw:
        br = await pw.chromium.launch()

        # ── ① 자동 로그아웃
        st = await page_for(br, 'student', True)
        await st.add_init_script('window.__msIdleMs = 4000')
        await st.goto(URL)
        await st.get_by_placeholder('아이디를 입력해줘').fill('s01')
        await st.get_by_placeholder('비밀번호').fill('abcd')
        await st.get_by_role('button', name='로그인하기').click()
        await st.get_by_text('오늘 하루는 어땠어?').wait_for()
        await st.get_by_text('곧 자동으로 로그아웃돼요').wait_for(timeout=8000)
        await st.get_by_text('오래 쓰지 않아서 자동으로 로그아웃했어요').wait_for(timeout=8000)
        await st.get_by_placeholder('아이디를 입력해줘').wait_for()
        print('자동 로그아웃 OK')
        # 다시 로그인 → 기기를 그대로 두고 감(마지막 사용 시각을 옛날로) → 새로 열면 로그아웃
        await st.get_by_placeholder('아이디를 입력해줘').fill('s01')
        await st.get_by_placeholder('비밀번호').fill('abcd')
        await st.get_by_role('button', name='로그인하기').click()
        await st.get_by_text('오늘 하루는 어땠어?').wait_for()
        await st.evaluate("localStorage.setItem('ms_last_act', String(Date.now() - 3600000))")
        await st.reload()
        await st.get_by_text('다시 로그인해 주세요').wait_for(timeout=8000)
        await st.get_by_placeholder('아이디를 입력해줘').wait_for()
        print('다시 열 때 자동 로그아웃 OK')

        # ── ② 학년도 내보내기 → 지우기
        te = await page_for(br, 'teacher')
        await te.goto(URL)
        await te.get_by_role('button', name='선생님').click()
        await te.get_by_placeholder('선생님 비밀번호 (기본: 1234)').fill('1234')
        await te.get_by_role('button', name='선생님 로그인').click()
        await te.get_by_role('button', name='선생님 설정').click()
        await te.get_by_text('📚 학년도 관리').wait_for()
        row = te.locator('div.bg-white.rounded-xl', has_text='2025학년도')
        async with te.expect_download() as dl:
            await row.get_by_role('button', name='📦 내보내기').click()
        d = await dl.value
        assert d.suggested_filename == '마음쑥쑥 2025학년도 기록.zip', d.suggested_filename
        z = zipfile.ZipFile(io.BytesIO(open(await d.path(), 'rb').read()))
        names = z.namelist(); print('ZIP 안:', names)
        assert '목록.html' in names and '선생님용_전체백업.json' in names
        page1 = z.read('학생별/옛하늘 old1.html').decode('utf-8')
        assert '소풍 가서 &lt;b&gt;김밥' in page1 and '맛있었겠다!' in page1 and '신남' in page1 and '아주 강하게' not in page1 and '강하게' in page1, page1[:500]
        assert 'q1_1' not in page1 and '옛솔' not in page1, '학생 파일에 설문(친구 이야기)이 없어야 함'
        back = json.loads(z.read('선생님용_전체백업.json'))
        assert back['data']['surveyRes'], '선생님용 백업에는 설문까지'
        assert z.testzip() is None
        await te.get_by_text('2025학년도 기록을 내려받았어요').wait_for()
        print('내보내기 OK')
        # 지우기: 글자를 틀리면 안 지움
        te.remove_listener('dialog', te.auto_dialog)
        answers = ['2025 지울래']
        async def on_dialog(dg):
            if dg.type == 'prompt': await dg.accept(answers.pop(0))
            else: await dg.accept()
        te.on('dialog', on_dialog)
        await row.get_by_role('button', name='🗑️ 지우기').click()
        await te.get_by_text('글자가 달라서 지우지 않았어요.').wait_for()
        assert '2025' in TREE['years']
        answers.append('2025 지우기')
        await row.get_by_role('button', name='🗑️ 지우기').click()
        await te.get_by_text('2025학년도 기록을 모두 지웠어요').wait_for()
        assert '2025' not in TREE['years'] and '2025' not in TREE['private']['users'] and '2025' not in TREE['private']['daily'] and '2025' not in TREE['meta']['years']
        assert await te.locator('span.font-bold', has_text='2025학년도').count() == 0
        # 학생 로그인 중인 학년도에는 지우기 단추가 없음
        assert await te.locator('div.bg-white.rounded-xl', has_text='2026학년도').get_by_role('button', name='🗑️ 지우기').count() == 0
        await te.screenshot(path=f'{e2e.SHOTS}/t-year-purge.png')
        print('학년도 지우기 OK')
        await br.close()
    print('페이지 오류:', ERR or '없음')
    if ERR: sys.exit(1)

asyncio.run(main())
