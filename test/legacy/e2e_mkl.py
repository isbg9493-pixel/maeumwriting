"""
💰 MKL 연결 점검 (가짜 Firebase + 가짜 GAS + 가짜 체크보드 은행)
  sh test/build-test.sh && python3 test/e2e_mkl.py
선생님 연결 코드가 있는 반에서: 학생이 '💰 MKL 연결' → 체크보드 이름·비밀번호 → 감정·어휘 제출 때 MKL 적립, 같은 날 두 번은 안 쌓임
"""
import asyncio, sys
import e2e
from e2e import TREE, page_for, PORT, ERR, TODAY
from playwright.async_api import async_playwright

# 엔진 bank-client.js 대역: 메모리 안의 체크보드 (규칙 대신 같은 날 같은 ref 중복·하루 상한 5 흉내)
FAKE_BANK = r"""
const S = window.__hub = window.__hub || { bind: null, pins: { s01: '2580' }, ledger: [], daily: 0 };
export const isEasyPin = (v) => /^(\d)\1{3}$/.test(v) || '0123456789'.includes(v);
export const configFromCode = (c) => (String(c).split('.').length === 3 ? {} : null);
export async function connectHub() {
  const subs = new Set();
  const H = { sid: null, apps: { writing: { on: true, cap: 5, max: 3 } },
    async roster() { return [{ sid: 's01', no: 1, name: '김하늘' }, { sid: 's02', no: 2, name: '박솔' }]; },
    async className() { return '테스트반'; },
    async hasPin(s) { return !!S.pins[s]; }, async resume() { return S.bind; },
    async login(s, p) { if (S.pins[s] === p) { S.bind = s; return true; } return false; },
    async createPin(s, p) { if (S.pins[s]) return 'exists'; S.pins[s] = p; S.bind = s; return true; },
    async logout() { S.bind = null; }, async idToken() { return JSON.stringify({ hub: S.bind }); }, onChange(f) { subs.add(f); }, stop() {}, async start(s) { H.sid = s; return H; },
    balance() { return S.ledger.reduce((a, e) => a + e.amt, 0); }, today() { return S.daily; }, cap() { return 5; },
    async earn(app, amt, why, ref) {
      if (S.ledger.some((e) => e.ref === ref)) return { got: 0, reason: 'dup' };
      const g = Math.min(amt, 5 - S.daily); if (g <= 0) return { got: 0, reason: 'cap' };
      S.ledger.push({ app, amt: g, why, ref }); S.daily += g; subs.forEach((f) => f(H)); return { got: g, reason: 'ok' };
    } };
  return H;
}
"""

async def main():
    TREE['years']['2026']['config'] = {'mklHub': 'key.proj.asia-southeast1'}
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        st = await page_for(br, 'student', True)
        async def bank(r): await r.fulfill(body=FAKE_BANK, content_type='text/javascript', headers={'Access-Control-Allow-Origin': '*'})
        await st.context.route('**/wonri-engine/v1/bank-client.js*', bank)
        await st.goto(f'http://127.0.0.1:{PORT}/index.html')
        await st.get_by_placeholder('아이디를 입력해줘').fill('s01')
        await st.get_by_placeholder('비밀번호').fill('abcd')
        await st.get_by_role('button', name='로그인하기').click()
        await st.get_by_text('오늘 하루는 어땠어?').wait_for()
        await st.get_by_role('button', name='💰 MKL 연결').click()
        await st.get_by_role('button', name='1김하늘').wait_for()
        await st.screenshot(path=f'{e2e.SHOTS}/s-mkl-link.png')
        await st.get_by_role('button', name='다음').click()
        await st.get_by_placeholder('••••').fill('1111')
        await st.get_by_role('button', name='연결하기').click()
        await st.get_by_text('비밀번호가 달라요.').wait_for()
        await st.get_by_placeholder('••••').fill('2580')
        await st.get_by_role('button', name='연결하기').click()
        await st.get_by_role('button', name='💰 0').wait_for()
        assert TREE['years']['2026']['mkl']['s01'] == {'hub': 's01'}, TREE['years']['2026'].get('mkl')
        print('MKL 연결 OK')
        await st.get_by_text('신남 계열').click(); await st.get_by_role('button', name='설렘').click()
        await st.get_by_placeholder('편하게 한 줄로 적어봐!').fill('방학이 다가와서')
        await st.get_by_role('button', name='내 마음 전송하기 🚀').click()
        await st.get_by_role('button', name='💰 1').wait_for()
        await st.get_by_text('✏️ 퀴즈 풀러 가기').click()
        for i in range(6): await st.locator('div.p-6').nth(i).get_by_role('button').nth(1).click()
        await st.get_by_text('✅ 채점하기').click()
        await st.get_by_role('button', name='💰 2').wait_for()
        led = await st.evaluate('window.__hub.ledger')
        assert [e['ref'] for e in led] == [f'writing:mood:{TODAY}', f'writing:vocab:{TODAY}'], led
        print('MKL 적립 OK', led)

        # ── 🔢 다음부터는 체크보드 비밀번호 4자리로 로그인 (새 기기 = 새 창)
        st2 = await page_for(br, 'student-pin', True)
        await st2.context.route('**/wonri-engine/v1/bank-client.js*', bank)
        await st2.goto(f'http://127.0.0.1:{PORT}/index.html')
        await st2.get_by_role('button', name='✅ 체크보드 비밀번호 4자리로 들어가기').click()
        await st2.get_by_role('button', name='박솔').click()          # 박솔: 체크보드 비번 없음
        await st2.get_by_placeholder('••••').fill('3690')
        await st2.get_by_role('button', name='들어가기', exact=True).click()
        await st2.get_by_text('아직 체크보드 비밀번호가 없어요').wait_for()
        await st2.evaluate("window.__hub.pins.s02 = '3690'")          # 비번은 있지만 글쓰기 MKL 연결 안 함
        await st2.get_by_placeholder('••••').fill('3690')
        await st2.get_by_role('button', name='들어가기', exact=True).click()
        await st2.get_by_text('처음 한 번은 아이디로 로그인해서').wait_for()
        await st2.get_by_role('button', name='다른 이름').click()
        await st2.get_by_role('button', name='김하늘').click()
        await st2.get_by_placeholder('••••').fill('1111')
        await st2.get_by_role('button', name='들어가기', exact=True).click()
        await st2.get_by_text('비밀번호가 달라요.').wait_for()
        await st2.screenshot(path=f'{e2e.SHOTS}/s-pin-login.png')
        await st2.get_by_placeholder('••••').fill('2580')
        await st2.get_by_role('button', name='들어가기', exact=True).click()
        await st2.get_by_role('button', name='💰 0').wait_for()          # 들어오자마자 MKL 도 이어짐 (새 창이라 가짜 장부는 비어 있음)
        assert await st2.evaluate("localStorage.getItem('ms_login_mode')") == 'pin'
        print('비밀번호 4자리 로그인 OK')
        # 다음에 열면 바로 4자리 화면 (김하늘 미리 골라 둠)
        await st2.evaluate("sessionStorage.clear()")
        await st2.goto(f'http://127.0.0.1:{PORT}/index.html')
        await st2.get_by_text('1번 김하늘').wait_for()
        print('다음 접속 때 4자리 화면 OK')
        await br.close()
    print('페이지 오류:', ERR or '없음')
    if ERR: sys.exit(1)

asyncio.run(main())
