"""🔗 학급살이 분석 열람 링크 점검 (2026-12-12)
   먼저: sh test/build-test.sh   실행: python3 test/e2e_share.py   (PHONE=1 이면 폰 크기)
   선생님이 링크 만들기 → 로그인 안 한 새 창에서: 코드 틀림/맞음 → 종합·학생 탭 → 이름은 가려짐 → 선생님 비밀번호로 이름 보기/가리기
   → PDF(이 쪽·모든 쪽) → 기한 지남 → 선생님이 닫음. 가짜 규칙: share 는 meta 누구나·box 는 기한 안에만, shareIdx·shareNames 는 선생님만."""
import asyncio, sys, os, json, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
exec(open(os.path.join(HERE, 'e2e_insight.py'), encoding='utf-8').read().split('async def main')[0])   # 19명 가짜 응답 그대로

_db = e2e.db
async def db(source, op, path, a=None, b=''):
    uid = (a if op == 'get' else b) or ''
    ks = [x for x in path.split('/') if x]
    targets = [ks] if op != 'update' else [ks + [x for x in k.split('/') if x] for k in a]
    for t in targets:
        if t and t[0] in ('share', 'shareIdx', 'shareNames') and uid != 'teacher':
            ok = False
            if op == 'get' and t[0] == 'share' and len(t) >= 3:
                if t[2] == 'meta': ok = True
                elif t[2] == 'box' and len(t) >= 4: ok = ((e2e.getp(f'share/{t[1]}/meta') or {}).get('exp', 0) > time.time() * 1000)
            if not ok: raise Exception('permission_denied')
    return await _db(source, op, path, a, b)
e2e.db = db
PW = '선생님 비밀번호 (기본: 1234)'

async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        te = await page_for(br, 'teacher'); errs = []; te.on('pageerror', lambda e: errs.append(str(e)))
        await te.goto(f'http://127.0.0.1:{PORT}/index.html')
        await te.get_by_role('button', name='선생님').click(); await te.get_by_placeholder(PW).fill('1234')
        await te.get_by_role('button', name='선생님 로그인').click(); await te.get_by_text('👩‍🏫 선생님 대시보드').wait_for()
        await te.get_by_role('button', name='학급살이 설문').click(); await te.get_by_text('응답 18 / 19명').wait_for()
        await te.get_by_role('button', name='🔗 열람 링크').click()
        await te.get_by_text('이 달에 만든 링크가 없어요.').wait_for()
        assert '마감한 뒤' in await te.locator('[data-sharepanel]').inner_text(), '받는 중 안내'
        await te.locator('[data-make]').click(); await te.locator('[data-share-row]').wait_for()
        url = await te.locator('[data-url]').input_value(); code = await te.locator('[data-code]').inner_text()
        assert len(code) == 6 and code.isdigit() and '?share=' in url and '#' in url
        await te.screenshot(path=f'{e2e.SHOTS}/t-share-panel.png', full_page=True)
        sid_ = url.split('share=')[1].split('#')[0]; secret = url.split('#')[1]
        pub = json.dumps(TREE['share'], ensure_ascii=False)
        assert list(TREE['share'][sid_]['box'].keys()) == [code], '코드가 주소'
        assert '김' not in pub and '체육' not in pub and secret not in pub and 'q2_3' not in pub, '공개 칸은 암호문뿐'
        assert secret not in json.dumps(TREE['share']) and 'q2_3' in TREE['shareNames'][sid_]['json']
        assert TREE['shareIdx'][sid_]['code'] == code

        # 로그인 안 한 새 창
        vi = await page_for(br, 'viewer'); out = []; gas_calls = []
        vi.on('pageerror', lambda e: errs.append('[viewer] ' + str(e)))
        vi.on('request', lambda q: out.append(q.url) if ('127.0.0.1' not in q.url and 'fake-gas' not in q.url and 'jsdelivr' not in q.url and 'fonts.g' not in q.url and not q.url.startswith('data:')) else None)
        vi.on('request', lambda q: gas_calls.append(q.post_data or '') if 'fake-gas' in q.url else None)
        await vi.add_init_script("window.__prints = []; window.print = () => { window.__prints.push(document.querySelectorAll('[data-page]').length); window.dispatchEvent(new Event('afterprint')); };")
        await vi.goto(url)
        await vi.get_by_label('열람 코드').wait_for()
        bad = '111111' if code != '111111' else '222222'
        await vi.get_by_label('열람 코드').fill(bad); await vi.get_by_role('button', name='열기').click()
        await vi.get_by_text('열람 코드가 맞지 않아요.').wait_for()
        await vi.get_by_label('열람 코드').fill(code); await vi.get_by_role('button', name='열기').click()
        await vi.locator('[data-share]').wait_for()
        assert await vi.locator('[data-share]').get_attribute('data-names') == 'off'
        assert await vi.locator('.sh-tabs button').count() == 20, '종합 + 19명 탭'
        allp = await vi.locator('[data-page="all"]').inner_text()
        assert '응답 18 / 19명' in allp and '3-1' in allp and await vi.locator('#sociomap').count() == 0, '종합(이름 가림)은 숫자만'
        for n in NAMES: assert n not in allp, '종합에 학생 이름 없음'
        await vi.screenshot(path=f'{e2e.SHOTS}/v-share-all.png', full_page=True)
        await vi.locator('[data-tab="s05"]').click()
        p5 = await vi.locator('[data-page="s05"]').inner_text()
        assert '김민서' in p5 and '체육 시간에 놀려서 속상했어' in p5, '받은 글(6-1)'
        assert '김나은' not in p5 and await vi.locator('[data-by]').count() == 0 and await vi.locator('[data-mine]').count() == 0, '누가 골랐는지 없음'
        assert '11월' in p5 and '12월' in p5, '달마다 받은 수'
        await vi.screenshot(path=f'{e2e.SHOTS}/v-share-student.png', full_page=True)
        w = await vi.evaluate('document.documentElement.scrollWidth - innerWidth'); assert w <= 1, f'가로 넘침 {w}'
        # 로그인 안 한 사람은 이름 칸·목록을 못 읽음
        for path in (f'shareNames/{sid_}', 'shareIdx', f'share/{sid_}', f'share/{sid_}/box'):
            try: await vi.evaluate('p => window.__db("get", p, "")', path); assert False, path + ' 가 읽힘'
            except Exception as e: assert 'permission' in str(e), e
        # 🔒 이름 보기: 틀린 비밀번호 → 맞는 비밀번호
        await vi.locator('[data-reveal]').click(); await vi.locator('#sh-pw').fill('0000'); await vi.get_by_role('button', name='확인').click()
        await vi.get_by_text('선생님 비밀번호가 틀렸습니다.').wait_for()
        assert await vi.locator('[data-by]').count() == 0
        await vi.locator('#sh-pw').fill('1234'); await vi.get_by_role('button', name='확인').click()
        await vi.locator('[data-warn]').wait_for()
        p5 = await vi.locator('[data-page="s05"]').inner_text()
        assert '김나은' in p5 and await vi.locator('[data-mine]').count() == 1, '이름 보기: 고른 친구 + 이 학생이 고른 것'
        assert await vi.evaluate('sessionStorage.getItem("fake_user")') is None, '이름을 받은 뒤 로그인은 남기지 않음'
        await vi.screenshot(path=f'{e2e.SHOTS}/v-share-student-names.png', full_page=True)
        await vi.locator('[data-tab="all"]').click(); await vi.locator('#sociomap [data-node]').first.wait_for()
        assert await vi.locator('#sociomap [data-node]').count() == 19, '이름 보기 종합 = 분석·지도'
        # 📄 PDF
        await vi.locator('[data-pdf="one"]').click(); await vi.wait_for_timeout(400)
        await vi.locator('[data-pdf="all"]').click(); await vi.wait_for_timeout(600)
        assert await vi.evaluate('window.__prints') == [1, 20], await vi.evaluate('window.__prints')
        await vi.locator('[data-hide]').click()
        assert await vi.locator('[data-by]').count() == 0 and await vi.locator('#sociomap').count() == 0, '이름 가리기'
        # 새로고침: 이 탭에서는 코드를 다시 묻지 않고, 이름은 다시 가려짐
        await vi.reload(); await vi.locator('[data-share]').wait_for()
        assert await vi.locator('[data-share]').get_attribute('data-names') == 'off'
        assert not out, f'밖으로 나간 요청: {out[:3]}'
        assert all('"login"' in c and 'q2_' not in c for c in gas_calls) and len(gas_calls) == 2, 'GAS 로는 비밀번호 확인만'
        # ⏰ 기한이 지나면 닫힘 (규칙이 암호문 읽기를 막음)
        exp0 = TREE['share'][sid_]['meta']['exp']; TREE['share'][sid_]['meta']['exp'] = int(time.time() * 1000) - 1000
        await vi.reload(); await vi.locator('[data-closed]').wait_for(); assert '기한' in await vi.locator('[data-closed]').inner_text()
        try: await vi.evaluate('p => window.__db("get", p, "")', f'share/{sid_}/box/{code}'); assert False
        except Exception as e: assert 'permission' in str(e)
        TREE['share'][sid_]['meta']['exp'] = exp0
        # 선생님이 닫기
        await te.locator('[data-close]').click(); await te.get_by_text('이 달에 만든 링크가 없어요.').wait_for()
        assert not TREE.get('share') and not TREE.get('shareNames') and not TREE.get('shareIdx'), '닫으면 세 칸 모두 지움'
        await vi.reload(); await vi.locator('[data-closed]').wait_for(); assert '닫았거나' in await vi.locator('[data-closed]').inner_text()
        # 달 응답을 지우면 그 달 링크도 닫힘
        await te.locator('[data-make]').click(); await te.locator('[data-share-row]').wait_for(); assert len(TREE['share']) == 1
        await te.locator('[data-wipe]').click(); await te.wait_for_timeout(600)
        assert not TREE.get('share') and not TREE.get('shareNames') and '2026-12' not in TREE['years']['2026'].get('surveyRes', {}), '달을 지우면 링크도 닫힘'
        assert not errs, errs
        print('열람 링크 OK')
        await br.close()
asyncio.run(main())
