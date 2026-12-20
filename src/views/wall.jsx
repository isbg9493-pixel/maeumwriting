/* 🆕 우리 반 담벼락 — 학생이 "공개"한 글만 같은 학년도 친구들이 보고 댓글을 단다
 * 기본은 비공개(선생님과 나만). 공개는 글쓴이가 켜고 끈다. 선생님은 모든 댓글 지우기·글 내리기·담벼락/댓글 잠그기.
 * 데이터: wall/{wid}, wallComments/{wid}/{cid}, wallSeen/{sid}, config/{wallOff, commentsOff} (CLAUDE.md 3장) */
import { useState, useEffect, useRef } from 'react';
import { WRITING_TYPES, formatDateTime } from '../lib/constants.js';
import { focusEl } from '../lib/focus.js';
import { askConfirm } from '../lib/ask';

const STARTERS = ['가장 좋았던 부분은', '궁금한 점은', '나도 비슷한 경험이 있는데', '이 표현이 멋졌어:'];

/* 댓글 목록 + 쓰기 (담벼락과 내 글 보기에서 같이 씀) */
function WallComments({ wid, comments, setComments, me, isTeacher, callAPI, commentsOff, th }) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (saving || !text.trim()) return;
    setSaving(true);
    const c = await callAPI('addWallComment', { wid, text });
    setSaving(false);
    if (c) { setComments([...(comments || []), c]); setText(''); }
  };
  const del = async (cid) => {
    if (!await askConfirm('이 댓글을 지울까?')) return;
    const r = await callAPI('deleteWallComment', { wid, cid });
    if (r) setComments((comments || []).filter((c) => c.id !== cid));
  };
  return (
    <div className="mt-4 pt-4 border-t border-gray-100">
      <p className="text-xs font-bold text-gray-400 mb-2">💬 댓글 {(comments || []).length}개</p>
      <div className="space-y-2">
        {(comments || []).map((c) => (
          <div key={c.id} className={`p-3 rounded-xl text-sm ${c.sid === 'teacher' ? 'bg-indigo-50 border border-indigo-100' : 'bg-gray-50'}`}>
            <div className="flex items-center gap-2 mb-0.5">
              <span className={`font-bold ${c.sid === 'teacher' ? 'text-indigo-600' : 'text-gray-700'}`}>{c.sid === 'teacher' ? '👩‍🏫 ' : ''}{c.name}</span>
              <span className="text-[11px] text-gray-400">{formatDateTime(c.at)}</span>
              {(isTeacher || c.sid === me) && <button type="button" onClick={() => del(c.id)} className="ml-auto text-[11px] font-bold text-gray-400 hover:text-red-500">지우기</button>}
            </div>
            <p className="text-gray-700 whitespace-pre-wrap break-words">{c.text}</p>
          </div>
        ))}
      </div>
      {commentsOff && !isTeacher ? (
        <p className="mt-3 text-xs font-bold text-gray-400">지금은 선생님이 댓글을 잠시 닫아 두셨어.</p>
      ) : (
        <div className="mt-3">
          {!isTeacher && (
            <div className="flex flex-wrap gap-1 mb-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => setText(text ? text + ' ' + s : s + ' ')} className="text-[11px] font-bold px-2 py-1 rounded-full bg-white border border-gray-200 text-gray-500 hover:bg-gray-50">{s}…</button>
              ))}
            </div>
          )}
          <div className="flex gap-2 items-end">
            <textarea value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={isTeacher ? '선생님 댓글' : '따뜻하고 구체적인 댓글을 남겨 줘'} className="flex-1 p-3 text-sm rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-200 resize-none h-16" />
            <button type="button" disabled={saving || !text.trim()} onClick={save} className={`px-4 py-3 rounded-xl text-white text-sm font-bold whitespace-nowrap ${saving || !text.trim() ? 'bg-gray-300' : (th ? th.primary : 'bg-indigo-500')}`}>{saving ? '...' : '등록'}</button>
          </div>
          <p className="text-[11px] text-gray-400 mt-1 text-right">{text.length}/300</p>
        </div>
      )}
    </div>
  );
}

function WallPost({ post, me, isTeacher, seen, callAPI, cfg, th, open, onToggle, onUnpublish }) {
  const [comments, setComments] = useState(post.comments || []);
  const info = WRITING_TYPES[post.type] || { icon: '📝', title: '글' };
  const mine = post.sid === me;
  const fresh = (mine || isTeacher) && comments.some((c) => c.sid !== me && seen && String(c.at) > seen);
  return (
    <div id={'wall-' + post.id} className="p-4 sm:p-5 rounded-3xl bg-white shadow-md border border-gray-100 transition-shadow">
      <button type="button" onClick={onToggle} className="w-full text-left">
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <span className={`text-xs font-bold text-white px-2.5 py-1 rounded-full ${th.primary}`}>{info.icon} {info.title}</span>
          <span className="font-bold text-gray-800">{post.name}{mine ? ' (나)' : ''}</span>
          <span className="text-xs text-gray-400">{post.date}</span>
          {fresh && <span className="text-[11px] font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full">새 댓글</span>}
          <span className="ml-auto text-xs font-bold text-gray-400">💬 {comments.length}</span>
        </div>
        {post.type === 'geulttong' && post.topic && <p className="text-xs font-bold text-yellow-700 bg-yellow-50 rounded-lg px-2 py-1 mb-2 inline-block">주제: {post.topic}</p>}
        <p className={`text-sm text-gray-700 whitespace-pre-wrap leading-relaxed ${open ? '' : 'line-clamp-3'}`}>{post.final}</p>
        {!open && <p className="text-xs font-bold text-gray-400 mt-1">눌러서 펼치기 ▾</p>}
      </button>
      {open && (
        <>
          {(mine || isTeacher) && (
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={() => onUnpublish(post)} className="text-xs font-bold text-gray-500 hover:text-red-500 hover:underline">🔒 {isTeacher && !mine ? '담벼락에서 내리기' : '비공개로 돌리기'}</button>
            </div>
          )}
          <WallComments wid={post.id} comments={comments} setComments={setComments} me={me} isTeacher={isTeacher} callAPI={callAPI} commentsOff={cfg.commentsOff} th={th} />
        </>
      )}
    </div>
  );
}

function WallView({ role, userId, callAPI, th, onBack, focusWid, alertMsg }) {
  const isTeacher = role === 'teacher';
  const [posts, setPosts] = useState(null);
  const [cfg, setCfg] = useState({ wallOff: false, commentsOff: false });
  const [seen, setSeen] = useState('');
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(focusWid || null);
  const focused = useRef(false);

  const load = async () => {
    const [p, c, s] = await Promise.all([callAPI('getWall'), callAPI('getConfig'), callAPI('getWallSeen')]);
    if (c) setCfg(c);
    setSeen(s || '');
    setPosts(p || []);
    callAPI('markWallSeen');
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (posts && focusWid && !focused.current) { focused.current = true; setOpenId(focusWid); focusEl('wall-' + focusWid); }
  }, [posts]);

  const unpublish = async (post) => {
    const msg = post.sid === userId ? '이 글을 비공개로 돌릴까? 친구들 댓글은 남아 있다가 다시 공개하면 함께 보여.' : `${post.name} 학생의 글을 담벼락에서 내릴까요? (글과 댓글은 지워지지 않아요)`;
    if (!await askConfirm(msg)) return;
    const r = await callAPI('unpublishWriting', { writingId: post.id });
    if (r) { setPosts(posts.filter((x) => x.id !== post.id)); alertMsg && alertMsg('담벼락에서 내렸어요.'); }
  };
  const toggleCfg = async (key) => {
    const r = await callAPI('saveConfig', { [key]: !cfg[key] });
    if (r) { setCfg(r); alertMsg && alertMsg(key === 'wallOff' ? (r.wallOff ? '담벼락을 닫았어요.' : '담벼락을 열었어요.') : (r.commentsOff ? '댓글을 막았어요.' : '댓글을 열었어요.')); }
  };

  const list = (posts || []).filter((p) => filter === 'all' || p.sid === userId);

  return (
    <div className="animate-fade-in max-w-3xl mx-auto">
      {onBack && <button onClick={onBack} className="back-btn">← 메뉴로 돌아가기</button>}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <h2 className="text-2xl font-bold">🧱 우리 반 담벼락</h2>
        {!isTeacher && (
          <div className="ml-auto flex gap-1 bg-gray-100 p-1 rounded-xl">
            {[['all', '전체'], ['mine', '내 글']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-lg text-sm font-bold ${filter === k ? 'bg-white shadow text-gray-800' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>
        )}
      </div>

      {isTeacher ? (
        <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 mb-4 text-sm space-y-2">
          <p className="text-gray-600">학생이 <b>공개</b>를 켠 글만 여기에 올라와요 (기본은 비공개). 같은 학년도 학생끼리만 보여요.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => toggleCfg('wallOff')} className={`px-3 py-2 rounded-xl font-bold text-xs ${cfg.wallOff ? 'bg-red-500 text-white' : 'bg-white border border-gray-200 text-gray-700'}`}>{cfg.wallOff ? '🔒 담벼락 닫힘 (눌러서 열기)' : '🧱 담벼락 열림 (눌러서 닫기)'}</button>
            <button type="button" onClick={() => toggleCfg('commentsOff')} className={`px-3 py-2 rounded-xl font-bold text-xs ${cfg.commentsOff ? 'bg-red-500 text-white' : 'bg-white border border-gray-200 text-gray-700'}`}>{cfg.commentsOff ? '🔇 학생 댓글 막힘 (눌러서 열기)' : '💬 학생 댓글 열림 (눌러서 막기)'}</button>
          </div>
        </div>
      ) : (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 mb-4 text-sm text-amber-800 font-bold">
          🌱 친구 글에는 따뜻하고 구체적인 댓글을 달아 줘. 댓글은 선생님도 함께 봐.
          <span className="block font-normal text-amber-700 mt-1">내 글을 올리려면: 지난 글 모아보기 → 글 열기 → "담벼락에 공개하기"</span>
        </div>
      )}

      {posts === null ? (
        <p className="text-center text-gray-400 font-bold py-10 animate-pulse">불러오는 중...</p>
      ) : cfg.wallOff && !isTeacher ? (
        <div className="bg-white rounded-3xl shadow-md p-10 text-center text-gray-400 font-bold">지금은 선생님이 담벼락을 잠시 닫아 두셨어. 🔒</div>
      ) : list.length === 0 ? (
        <div className="bg-white rounded-3xl shadow-md p-10 text-center text-gray-400 font-bold">{filter === 'mine' ? '아직 공개한 내 글이 없어.' : '아직 담벼락에 올라온 글이 없어요.'}</div>
      ) : (
        <div className="space-y-4">
          {list.map((p) => (
            <WallPost key={p.id} post={p} me={userId} isTeacher={isTeacher} seen={seen} callAPI={callAPI} cfg={cfg} th={th}
              open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} onUnpublish={unpublish} />
          ))}
        </div>
      )}
    </div>
  );
}

/* 내 글 보기 화면에 붙는 공개 스위치 + 친구 댓글 */
function PublishToggle({ writingId, userId, callAPI, th }) {
  const [pub, setPub] = useState(null);
  const [comments, setComments] = useState([]);
  const [cfg, setCfg] = useState({});
  useEffect(() => {
    callAPI('isPublic', { writingId }).then((v) => setPub(!!v));
    callAPI('getWallComments', { wid: writingId }).then((c) => setComments(c || []));
    callAPI('getConfig').then((c) => c && setCfg(c));
  }, [writingId]);
  const toggle = async () => {
    if (pub) {
      if (!await askConfirm('비공개로 돌리면 친구들이 더 이상 이 글을 못 봐. 돌릴까?')) return;
      const r = await callAPI('unpublishWriting', { writingId }); if (r) setPub(false);
    } else {
      if (!await askConfirm('이 글을 담벼락에 공개할까? 우리 반 친구들이 읽고 댓글을 달 수 있어.')) return;
      const r = await callAPI('publishWriting', { writingId }); if (r) setPub(true);
    }
  };
  if (pub === null) return null;
  return (
    <div className={`mt-6 p-4 rounded-2xl border-2 ${pub ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex-1 min-w-[12rem]">
          <p className="font-bold text-gray-800">{pub ? '🌏 담벼락에 공개 중' : '🔒 비공개 (선생님과 나만 볼 수 있어)'}</p>
          <p className="text-xs text-gray-500">{pub ? '우리 반 친구들이 읽고 댓글을 달 수 있어.' : '공개하면 우리 반 담벼락에서 친구들이 읽고 댓글을 달 수 있어.'}</p>
        </div>
        {(!cfg.wallOff || pub) && (
          <button type="button" onClick={toggle} className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap ${pub ? 'bg-white border border-gray-300 text-gray-600' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}>{pub ? '비공개로 돌리기' : '🌏 담벼락에 공개하기'}</button>
        )}
      </div>
      {pub && <WallComments wid={writingId} comments={comments} setComments={setComments} me={userId} isTeacher={false} callAPI={callAPI} commentsOff={cfg.commentsOff} th={th} />}
    </div>
  );
}

export { WallView, PublishToggle, WallComments };
