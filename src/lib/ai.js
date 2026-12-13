/**
 * AI — Firebase AI Logic (Gemini Developer API). 이 파일만 firebase/ai 를 부른다.
 * 원본 GAS callGemini 와 같은 약속: 프롬프트 글 → JSON 객체. 붐비면 잠깐 쉬었다 다시, 그래도 안 되면 다음 모델.
 * API 키는 Firebase 안에 있고, App Check 가 우리 페이지에서 온 요청만 통과시킨다 (CLAUDE.md 3장).
 */
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { app, APPCHECK_ON, CONFIG } from './firebase.js';

/* 2026-12: gemini-2.5-flash 계열은 새 프로젝트에서 404(새 사용자 불가). 3.5 Flash-Lite 가 무료로 쓰기 좋은 기본, 안 되면 3.6 Flash·3.1 Flash-Lite */
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];
let ai = null;
const models = {};

export const AI_READY = () => !!app && APPCHECK_ON;

function model(name) {
  if (!ai) ai = getAI(app, { backend: new GoogleAIBackend() });
  if (!models[name]) models[name] = getGenerativeModel(ai, { model: name, generationConfig: { responseMimeType: 'application/json' } });
  return models[name];
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function callGemini(promptText) {
  if (!app) throw new Error('설정이 없어요.');
  if (!APPCHECK_ON) throw new Error('AI_SETUP: 선생님이 아직 AI 설정(App Check)을 끝내지 않았어요.');
  const prompt = String(promptText || '').trim();
  if (!prompt) throw new Error('AI에게 보낼 내용이 비어있습니다.');
  const list = (CONFIG.aiModels && CONFIG.aiModels.length ? CONFIG.aiModels : DEFAULT_MODELS);
  const started = Date.now();
  let lastErr = '';
  for (const name of list) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (Date.now() - started > 60000) break;
      try {
        const res = await model(name).generateContent(prompt);
        let raw = res.response.text();
        raw = String(raw).replace(/```json/gi, '').replace(/```/g, '').trim();
        try { return JSON.parse(raw); } catch (e) { lastErr = 'AI 답을 읽지 못했어요'; break; }
      } catch (e) {
        const msg = String((e && e.message) || e);
        lastErr = msg.replace(/https?:\/\/\S+?:\s/, '').replace(/[()]/g, ' ').slice(0, 200);   // 주소는 빼고 [상태] 와 이유만
        console.warn('Gemini ' + name + ' 실패', lastErr);
        if (/404|not found|400|invalid|403|permission|app.?check/i.test(msg)) break;   // 없는 모델·잘못된 요청 → 다음 모델
        await sleep(1000 * Math.pow(2, attempt) + Math.floor(Math.random() * 500));
      }
    }
  }
  if (/404|no longer available|not found/i.test(lastErr)) throw new Error('AI_SETUP: 쓸 수 있는 AI 모델을 찾지 못했어요 (' + lastErr.slice(0, 200) + ')');
  if (/app.?check|403|permission/i.test(lastErr)) throw new Error('AI_SETUP: AI 연결 설정을 확인해 주세요 (' + lastErr.slice(0, 200) + ')');
  if (/429|quota|rate|exhaust/i.test(lastErr)) throw new Error('AI_BUSY: 사용량 한도 (' + lastErr.slice(0, 200) + ')');
  throw new Error('AI_BUSY: AI가 지금 붐벼요 (' + lastErr.slice(0, 200) + ')');
}
