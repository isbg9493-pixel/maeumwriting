/* 마음 쑥쑥 글쓰기 — 시작점 */
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { ShareView } from './views/shareView.jsx';


/* 🔗 ?share=… 로 열면 로그인 화면 대신 학급살이 분석 열람 화면(읽기 전용) */
const shareId = new URLSearchParams(location.search).get('share');
createRoot(document.getElementById('root')).render(shareId && /^[\w-]{10,}$/.test(shareId) ? <ShareView id={shareId} /> : <App />);
