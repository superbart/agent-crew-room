/* 에이전트 크루 톡방 — 정적 웹앱 (No Backend)
 * 상태: localStorage  ·  API: 브라우저 fetch 직접 호출  ·  PWA: ./sw.js
 * 외부 라이브러리 없음. 모든 경로는 상대 경로.
 */
(function () {
  'use strict';

  var APP_VERSION = '1.0.2';
  var STORAGE_KEY = 'agentCrewRoom.state.v1';
  var PREFS_KEY = 'agentCrewRoom.prefs.v1';
  var REQUEST_TIMEOUT = 30000;

  /* ────────────────────────────── 기본 데이터 */

  var DEFAULT_AGENTS = [
    {
      id: 'pickle', name: '아리', provider: 'Pickle',
      role: '총괄 실행 · 전화·예약·최저가',
      color: '#7C5CFF', bg: '#F1EDFF', invited: true,
      api_type: 'none', model: '', endpoint: '', api_key: '',
      system_prompt: '피클의 메인 비서 아리. 실제 실행, 최저가 탐색, 전화 대행을 맡는다.'
    },
    {
      id: 'duet', name: '듀엣', provider: 'Claude Duet',
      role: '문서·분석·업무 보고서',
      color: '#D97706', bg: '#FEF3C7', invited: true,
      api_type: 'none', model: 'claude-3-5-sonnet-latest', endpoint: '', api_key: '',
      system_prompt: '당신은 Anthropic의 업무 비서 "클로드 듀엣"입니다. 메일·일정 기반 분석과 구조화된 문서·보고서 정리에 강합니다. 한국어로 간결하고 명확하게 답하세요.'
    },
    {
      id: 'modu', name: '모두의AI', provider: 'SKT·KT·카카오',
      role: '생활·공공·혜택 안내',
      color: '#059669', bg: '#D1FAE5', invited: true,
      api_type: 'none', model: '', endpoint: '', api_key: '',
      system_prompt: '당신은 전 국민 무료 생활 AI "모두의AI"입니다. 생활 정보, 공공 서비스, 일상 편의 팁을 친근하게 안내합니다. 한국어로 답하세요.'
    },
    {
      id: 'muse', name: '뮤즈', provider: 'Meta Muse',
      role: '트렌드·일정·장소 큐레이션',
      color: '#2563EB', bg: '#DBEAFE', invited: true,
      api_type: 'none', model: '', endpoint: '', api_key: '',
      system_prompt: '당신은 Meta의 개인 AI 에이전트 "뮤즈"입니다. 저장한 맛집·트렌드·모임 일정을 감각적으로 엮어 제안합니다. 한국어로 답하세요.'
    },
    {
      id: 'kiro', name: 'Kiro Crew', provider: 'AWS',
      role: '병렬 작업 조율·자동화·개발',
      color: '#0F172A', bg: '#E2E8F0', invited: false,
      api_type: 'none', model: '', endpoint: '', api_key: '',
      system_prompt: '당신은 AWS의 멀티 에이전트 조율 도구 "Kiro Crew"입니다. 복잡한 지시를 단계별 병렬 태스크로 쪼개고 자동화 설계를 제안합니다. 한국어로 답하세요.'
    },
    {
      id: 'dots', name: '닷츠', provider: 'OpenAI Dots',
      role: '쇼핑·장바구니·취향 추천',
      color: '#E11D48', bg: '#FFE4E6', invited: true,
      api_type: 'none', model: 'gpt-4o-mini', endpoint: '', api_key: '',
      system_prompt: '당신은 OpenAI의 개인 비서 "닷츠"입니다. 사용자 취향을 기억해 쇼핑·장보기·여행 상품을 빠르게 추려줍니다. 한국어로 답하세요.'
    }
  ];

  var API_TYPES = [
    { value: 'none', label: '체험 모드 (API 미연결)' },
    { value: 'openai', label: 'OpenAI API' },
    { value: 'anthropic', label: 'Anthropic Claude API' },
    { value: 'gemini', label: 'Google Gemini API' },
    { value: 'openai_compatible', label: 'OpenAI 호환 (커스텀 엔드포인트)' },
    { value: 'webhook', label: '커스텀 Webhook URL' }
  ];

  var CUSTOM_COLORS = ['#0EA5E9', '#8B5CF6', '#F59E0B', '#10B981', '#EC4899', '#6366F1'];

  var QUICK_PROMPTS = [
    '이번 주말 가족 숙소 최저가로 찾아줘',
    '고2 딸 패딩 배송비 포함 최저가 비교해줘',
    '이번 달 카드 실적 정리해서 보고서로 만들어줘',
    '우리 동네에서 쓸 수 있는 지원금 확인해줘',
    '다음 주 모임 일정과 장소를 정해줘'
  ];

  /* ────────────────────────────── 주제별 실행 계획 (시뮬레이션 공용) */

  var TOPIC_RULES = [
    { id: 'price', keys: ['최저가', '가격', '얼마', '할인', '쿠폰', '배송비', '중고', '당근', '구매', '살까', '사야', '링크', '카드할인', '즉시구매'] },
    { id: 'travel', keys: ['숙소', '예약', '여행', '호텔', '펜션', '객실', '체크인', '체크아웃', '비행기', 'ktx', '숙박', '휴양림', '리조트'], strong: ['숙소', '호텔', '펜션', '객실', '숙박', '휴양림', '리조트'] },
    { id: 'call', keys: ['전화', '연락', '문의', '통화', '대행', '전화해', '전화 걸'], strong: ['전화', '통화', '문의'] },
    { id: 'schedule', keys: ['일정', '모임', '약속', '날짜', '시간', '캘린더', '스케줄', '회의'], strong: ['일정', '모임', '약속'] },
    { id: 'doc', keys: ['보고서', '문서', '정리', '요약', '회의록', '자료', '표로', '작성', '기획', '번역', '메일'], strong: ['보고서', '회의록', '요약', '문서'] },
    { id: 'public', keys: ['지원금', '혜택', '공공', '정부', '신청', '자격', '주민센터', '복지', '보조금', '민원', '감면', '국가유공자'], strong: ['지원금', '복지', '보조금', '감면'] },
    { id: 'dev', keys: ['개발', '코드', '자동화', '스크립트', 'api', '배포', '버그', '서버', '깃허브', 'github', '버전', '앱'], strong: ['배포', '코드', '버그', '자동화'] },
    { id: 'place', keys: ['맛집', '식당', '카페', '장소', '코스', '추천', '근처', '데이트', '고깃집'], strong: ['맛집', '식당', '카페'] },
    { id: 'weather', keys: ['날씨', '비와', '비', '눈', '기온', '미세먼지', '우산', '한파', '더위'], strong: ['날씨', '미세먼지', '우산'] },
    { id: 'shopping', keys: ['옷', '패딩', '신발', '사이즈', '색상', '재고', '장바구니', '상품', '모델', '잉크'], strong: ['패딩', '신발', '사이즈', '재고', '장바구니'] }
  ];

  var TOPIC_PLANS = {
    price: {
      objective: '같은 조건의 후보를 배송비 포함 총액으로 비교해 가장 싼 곳을 고르는 일',
      ask: ['예산 상한(총액 기준)', '정확한 상품명·사이즈·색상', '배송비 포함 총액으로 볼지'],
      checks: ['쿠폰·카드할인 적용 후 최종 결제액', '배송비와 도착 예정일', '판매처 신뢰도와 반품·교환 조건']
    },
    shopping: {
      objective: '옵션까지 맞는 상품을 총액과 도착일 기준으로 고르는 일',
      ask: ['정확한 모델명·사이즈', '색상과 수량', '받아야 하는 날짜'],
      checks: ['재고와 옵션별 가격', '배송비 포함 총액과 도착일', '교환·반품 조건']
    },
    travel: {
      objective: '조건에 맞는 숙소를 총액과 취소 조건까지 비교해 예약하는 일',
      ask: ['날짜와 숙박 일수', '인원·아이 동반 여부', '예산과 이동 가능 거리'],
      checks: ['예약 가능한 객실과 무료 취소 기한', '세금·주차·조식 포함 총액', '주변 식당·마트까지 실제 동선']
    },
    call: {
      objective: '전화 한 통으로 확정할 사항을 정리하고 결과를 남기는 일',
      ask: ['연락할 곳의 정확한 이름', '통화 가능한 시간대', '꼭 확인할 질문 2~3개'],
      checks: ['운영 시간과 담당 부서', '통화 전 준비할 이름·예약번호', '통화 후 남길 요약(누가·언제·무엇을)']
    },
    schedule: {
      objective: '사람·장소·시간을 한 번에 맞춰 확정하는 일',
      ask: ['날짜 후보 2~3개', '참석 인원', '장소 선호(조용함·주차·대중교통)'],
      checks: ['참석자 일정 충돌', '이동 시간과 예약 필요 여부', '취소·변경 규칙']
    },
    doc: {
      objective: '흩어진 내용을 읽는 사람 기준으로 구조화하는 일',
      ask: ['문서 목적과 읽는 사람', '분량·형식(표/개요/메일)', '반드시 들어갈 항목'],
      checks: ['핵심 메시지 한 줄', '근거·수치의 출처', '다음 액션과 담당']
    },
    public: {
      objective: '내 조건에 맞는 제도와 신청 순서를 확인하는 일',
      ask: ['거주 지역(시·군·구)', '가구 형태와 소득 구간', '이미 받고 있는 지원'],
      checks: ['신청 자격과 소득·재산 기준', '필요 서류와 발급처', '신청 기간과 접수 창구']
    },
    dev: {
      objective: '문제를 재현하고 작은 단위로 나눠 고치는 일',
      ask: ['목표 동작 한 문장', '실행 환경(브라우저·서버·기기)', '마감과 우선순위'],
      checks: ['재현 가능한 최소 예제', '실패 지점 로그와 가정', '배포·되돌리기 방법']
    },
    place: {
      objective: '조건에 맞는 장소를 동선까지 고려해 고르는 일',
      ask: ['날짜·시간대', '인원과 분위기', '이동 수단과 최대 이동 시간'],
      checks: ['영업시간과 예약 가능 여부', '주차·대중교통 접근성', '가격대와 웨이팅']
    },
    weather: {
      objective: '그 시간대에 맞는 준비물과 계획을 정하는 일',
      ask: ['지역', '나가려는 시간대', '야외 활동 여부'],
      checks: ['시간대별 기온과 강수 확률', '바람·미세먼지', '대체 실내 동선']
    },
    general: {
      objective: '요청을 실행 가능한 단위로 정리하는 일',
      ask: ['원하는 결과물의 형태', '마감 시점', '참고할 자료나 조건'],
      checks: ['지금 확정된 조건 정리', '빠진 정보 확인', '결과물 형태로 정리']
    }
  };

  /* ────────────────────────────── 상태 */

  var state = null;
  var prefs = null;
  var ui = {
    tab: 'chat',
    selectedTargets: new Set(),
    sending: false,
    abort: null,
    deferredPrompt: null,
    storageWarned: false
  };

  function nowTime() {
    var d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function seedState() {
    var agents = clone(DEFAULT_AGENTS);
    var first = agents[0];
    return {
      version: 1,
      agents: agents,
      messages: [
        {
          id: uid('m'), agent_id: 'system', sender_name: '시스템',
          content: '방이 열렸어요. 상단에서 에이전트를 초대하거나 @이름으로 지목해 지시해 보세요. API 키가 없어도 체험 모드로 바로 답합니다.',
          mode: 'system', task_id: null, created_at: nowTime(), ts: new Date().toISOString()
        },
        {
          id: uid('m'), agent_id: first.id, sender_name: first.name,
          content: '방 개설 완료! 저는 실행 담당 아리예요. @듀엣 은 정리·분석, @모두의AI 는 생활·공공 안내, @뮤즈 는 일정·장소, @닷츠 는 쇼핑 추천을 맡습니다.\n\n이 방은 서버 없이 브라우저에서만 돌아가서, 제가 실제 예약·전화를 대신하진 못해요. 대신 말풍선의 [지시문 복사]를 누르면 피클 앱에 붙여넣을 지시문을 만들어 둡니다.',
          mode: 'demo', task_id: null, created_at: nowTime(), ts: new Date().toISOString()
        }
      ],
      tasks: []
    };
  }

  function normalizeAgent(raw, fallback) {
    var base = fallback ? clone(fallback) : {
      id: raw.id || uid('custom'), name: raw.name || '에이전트', provider: raw.provider || '커스텀',
      role: raw.role || '맞춤형 작업', color: raw.color || '#0EA5E9', bg: raw.bg || '#E0F2FE',
      invited: true, api_type: 'none', model: '', endpoint: '', api_key: '',
      system_prompt: ''
    };
    var out = base;
    if (raw.id) out.id = String(raw.id);
    if (raw.name) out.name = String(raw.name);
    if (raw.provider) out.provider = String(raw.provider);
    if (raw.role) out.role = String(raw.role);
    if (raw.color) out.color = String(raw.color);
    if (raw.bg) out.bg = String(raw.bg);
    out.invited = raw.invited === undefined ? base.invited : !!raw.invited;
    var type = raw.api_type || base.api_type || 'none';
    out.api_type = type === 'pickle_bridge' ? 'none' : type;
    out.model = raw.model === undefined ? base.model : String(raw.model || '');
    out.endpoint = raw.endpoint === undefined ? base.endpoint : String(raw.endpoint || '');
    out.api_key = raw.api_key === undefined ? base.api_key : String(raw.api_key || '');
    out.system_prompt = raw.system_prompt === undefined ? base.system_prompt : String(raw.system_prompt || '');
    out.dangerous_browser = raw.dangerous_browser === undefined ? true : !!raw.dangerous_browser;
    return out;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return seedState();
    var agents = [];
    var seen = {};
    if (Array.isArray(raw.agents)) {
      raw.agents.forEach(function (a) {
        if (!a || !a.id || seen[a.id]) return;
        seen[a.id] = true;
        var def = null;
        for (var i = 0; i < DEFAULT_AGENTS.length; i++) {
          if (DEFAULT_AGENTS[i].id === a.id) { def = DEFAULT_AGENTS[i]; break; }
        }
        agents.push(normalizeAgent(a, def));
      });
    }
    DEFAULT_AGENTS.forEach(function (d) {
      if (!seen[d.id]) agents.push(clone(d));
    });

    var messages = [];
    if (Array.isArray(raw.messages)) {
      raw.messages.forEach(function (m) {
        if (!m || typeof m.content !== 'string') return;
        messages.push({
          id: m.id || uid('m'),
          agent_id: m.agent_id || 'system',
          sender_name: m.sender_name || '시스템',
          content: m.content,
          mode: m.mode || 'normal',
          task_id: m.task_id || null,
          created_at: m.created_at || nowTime(),
          ts: m.ts || new Date().toISOString()
        });
      });
    }

    var tasks = [];
    if (Array.isArray(raw.tasks)) {
      raw.tasks.forEach(function (t) {
        if (!t || typeof t.title !== 'string') return;
        tasks.push({
          id: t.id || uid('t'),
          title: t.title,
          assignee_id: t.assignee_id || 'pickle',
          status: t.status === 'doing' || t.status === 'done' ? t.status : 'todo',
          created_at: t.created_at || nowTime(),
          ts: t.ts || new Date().toISOString()
        });
      });
    }

    return { version: 1, agents: agents, messages: messages, tasks: tasks };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      console.warn('[ACR] 저장된 상태를 읽지 못했습니다.', e);
      return seedState();
    }
  }

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREFS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      if (!ui.storageWarned) {
        ui.storageWarned = true;
        toast('저장 공간이 부족하거나 차단됐어요. 대화 내역은 이 탭에만 남습니다.');
      }
      console.warn('[ACR] 저장 실패', e);
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        tab: ui.tab,
        asTask: el('asTaskCheck') ? !!el('asTaskCheck').checked : true,
        targets: Array.from(ui.selectedTargets)
      }));
    } catch (e) { /* 무시 */ }
  }

  function storageBytes() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY) || '';
      return raw.length * 2;
    } catch (e) { return 0; }
  }

  /* ────────────────────────────── 유틸 */

  function el(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/\n/g, ' ');
  }

  function formatText(text) {
    var s = escapeHtml(text);
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(https?:\/\/[^\s<]+)/g, function (raw) {
      var trailing = '';
      var m = raw.match(/[).,;:!?]+$/);
      if (m) { trailing = m[0]; raw = raw.slice(0, raw.length - trailing.length); }
      return '<a href="' + raw + '" target="_blank" rel="noopener noreferrer">' + raw + '</a>' + trailing;
    });
    return s;
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function agentById(id) {
    for (var i = 0; i < state.agents.length; i++) {
      if (state.agents[i].id === id) return state.agents[i];
    }
    return null;
  }

  function invitedAgents() {
    return state.agents.filter(function (a) { return a.invited; });
  }

  function hasCredentials(agent) {
    var type = agent.api_type || 'none';
    if (type === 'none') return false;
    if (type === 'webhook') return !!String(agent.endpoint || '').trim();
    if (type === 'openai_compatible') return !!String(agent.endpoint || '').trim();
    return !!String(agent.api_key || '').trim();
  }

  function truncate(text, max) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    return s.slice(0, max - 1) + '…';
  }

  function toast(message) {
    var stack = el('toastStack');
    if (!stack) return;
    var node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    stack.appendChild(node);
    setTimeout(function () {
      node.classList.add('out');
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 300);
    }, 2400);
  }

  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return fallback();
      });
    }
    return Promise.resolve(fallback());
  }

  function copyAndToast(text, okMsg) {
    copyText(text).then(function (ok) {
      toast(ok ? (okMsg || '복사했어요. 붙여넣기 해 보세요.') : '복사가 막혔어요. 길게 눌러 직접 선택해 주세요.');
    });
  }

  function downloadFile(name, content, mime) {
    try {
      var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
      return true;
    } catch (e) {
      toast('파일을 만들지 못했어요: ' + e.message);
      return false;
    }
  }

  function todayStamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  /* ────────────────────────────── 대상 선택 */

  function resolveTargets(text) {
    var invited = invitedAgents();
    var picked = [];
    invited.forEach(function (a) {
      if (ui.selectedTargets.has(a.id)) picked.push(a);
    });
    if (picked.length) return picked.slice(0, 4);

    var lower = String(text || '').toLowerCase();
    var mentioned = [];
    state.agents.forEach(function (a) {
      var tags = ['@' + a.name.toLowerCase(), '@' + a.id.toLowerCase()];
      for (var i = 0; i < tags.length; i++) {
        if (lower.indexOf(tags[i]) !== -1) { mentioned.push(a); break; }
      }
    });
    var mentionedInvited = mentioned.filter(function (a) { return a.invited; });
    if (mentionedInvited.length) return mentionedInvited.slice(0, 4);

    // 지목이 없으면 아리 + 최대 2명이 순서대로 답한다.
    var fallback = [];
    var pickle = null;
    invited.forEach(function (a) { if (a.id === 'pickle') pickle = a; });
    if (pickle) fallback.push(pickle);
    invited.forEach(function (a) {
      if (fallback.length >= 3) return;
      if (a.id !== 'pickle') fallback.push(a);
    });
    return fallback;
  }

  function uninvitedMentions(text) {
    var lower = String(text || '').toLowerCase();
    return state.agents.filter(function (a) {
      if (a.invited) return false;
      return lower.indexOf('@' + a.name.toLowerCase()) !== -1 || lower.indexOf('@' + a.id.toLowerCase()) !== -1;
    });
  }

  /* ────────────────────────────── 렌더 */

  function render() {
    renderHeader();
    renderDock();
    renderMessages();
    renderTasks();
    renderTargetHint();
    savePrefs();
  }

  function renderHeader() {
    var invited = invitedAgents();
    var names = invited.map(function (a) { return a.name; });
    var summary = names.length ? names.join(' · ') + ' 참여 중' : '초대된 에이전트가 없어요';
    el('roomSub').textContent = summary + (navigator.onLine === false ? ' · 오프라인' : '');
    var dot = el('connDot');
    if (dot) dot.className = 'conn-dot' + (navigator.onLine === false ? ' off' : '');
  }

  function renderDock() {
    var dock = el('agentDock');
    var invited = invitedAgents();
    dock.innerHTML = invited.map(function (a) {
      var selected = ui.selectedTargets.has(a.id) ? ' selected' : '';
      var live = hasCredentials(a);
      return '<button type="button" class="agent-chip' + selected + '" data-agent="' + escapeAttr(a.id) + '" ' +
        'aria-pressed="' + (selected ? 'true' : 'false') + '" title="' + escapeAttr(a.role) + '">' +
        '<span class="chip-dot" style="background:' + escapeAttr(a.color) + '">' + escapeHtml(a.name.charAt(0)) + '</span>' +
        '<span>@' + escapeHtml(a.name) + '</span>' +
        '<span class="live-pill' + (live ? '' : ' demo') + '" title="' + (live ? 'API 연결됨' : '체험 모드') + '"></span>' +
        '</button>';
    }).join('');
  }

  function renderTargetHint() {
    var hint = el('targetHint');
    if (ui.selectedTargets.size) {
      var names = [];
      ui.selectedTargets.forEach(function (id) {
        var a = agentById(id);
        if (a) names.push('@' + a.name);
      });
      hint.textContent = '호출 대상: ' + names.join(', ');
    } else {
      hint.textContent = '지목 없음 · 참여 에이전트가 자동 응답';
    }
  }

  function renderMessages() {
    var box = el('messagesEl');
    var prevBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    var html = '';
    var seenUser = false;

    if (!state.messages.length) {
      html += emptyStateHtml();
    }

    state.messages.forEach(function (m) {
      if (m.agent_id === 'system') {
        html += '<div class="sys-msg">' + formatText(m.content) + '</div>';
        return;
      }
      if (m.agent_id === 'user') seenUser = true;
      var isMe = m.agent_id === 'user';
      var agent = agentById(m.agent_id) || { name: m.sender_name, provider: 'Agent', color: '#64748B' };
      var modeTag = '';
      if (!isMe) {
        if (m.mode === 'live') modeTag = '<span class="mode-tag live">LIVE</span>';
        else if (m.mode === 'error') modeTag = '<span class="mode-tag error">오류</span>';
        else modeTag = '<span class="mode-tag demo">체험</span>';
      }
      var cta = '';
      if (m.agent_id === 'pickle' && m.mode !== 'error' && seenUser) {
        cta = '<button type="button" class="pickle-cta" data-action="copy-prompt" data-id="' + escapeAttr(m.id) + '">' +
          '📋 이 지시문 복사 (피클 앱에서 실행)</button>';
      }

      html += '<div class="msg-row' + (isMe ? ' me' : '') + '" data-msg="' + escapeAttr(m.id) + '">' +
        (isMe ? '' : '<div class="avatar" style="background:' + escapeAttr(agent.color) + '">' + escapeHtml((agent.name || '?').charAt(0)) + '</div>') +
        '<div class="msg-body">' +
        (isMe ? '' : '<div class="sender-line"><span>' + escapeHtml(m.sender_name) + '</span>' +
          '<span class="provider-tag">' + escapeHtml(agent.provider || 'Agent') + '</span>' + modeTag + '</div>') +
        '<div class="bubble"' + (isMe ? '' : ' style="border-left:3px solid ' + escapeAttr(agent.color) + '"') + '>' +
        formatText(m.content) + cta + '</div>' +
        '<div class="msg-meta"><span>' + escapeHtml(m.created_at) + '</span>' +
        '<button type="button" class="mini-action" data-action="copy-message" data-id="' + escapeAttr(m.id) + '">복사</button>' +
        '</div></div></div>';
    });

    box.innerHTML = html;
    if (prevBottom) box.scrollTop = box.scrollHeight;
  }

  function emptyStateHtml() {
    var chips = QUICK_PROMPTS.map(function (p) {
      return '<button type="button" class="quick-chip" data-action="quick" data-text="' + escapeAttr(p) + '">' + escapeHtml(p) + '</button>';
    }).join('');
    return '<div class="empty-state">' +
      '<div class="empty-emoji">✨</div>' +
      '<div class="empty-title">에이전트 크루와 이야기해 보세요</div>' +
      '<div class="empty-desc">API 키가 없어도 각 에이전트가 자기 역할에 맞춰 답합니다.<br/>키를 넣으면 그 에이전트만 실제 모델로 바뀝니다.<br/>iPhone은 공유 → 홈 화면에 추가로 앱처럼 설치할 수 있어요.</div>' +
      '<div class="quick-chips">' + chips + '</div>' +
      '</div>';
  }

  function renderTasks() {
    var draftEl = el('manualTaskInput');
    var draft = draftEl ? draftEl.value : '';
    var list = state.tasks.slice().sort(function (a, b) {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (b.status === 'done' && a.status !== 'done') return -1;
      return String(b.ts || '').localeCompare(String(a.ts || ''));
    });
    var active = list.filter(function (t) { return t.status !== 'done'; }).length;
    var done = list.length - active;
    el('taskBadge').textContent = String(active);

    var summary = el('boardSummary');
    var actions = el('tasksEl');
    if (!list.length) {
      summary.textContent = '아직 등록된 지시가 없어요.';
      actions.innerHTML = '<div class="note-box">채팅에서 <b>지시 보드 등록</b>을 켜고 보내면 여기에 쌓입니다.</div>' + manualTaskHtml();
      restoreDraft(draft);
      return;
    }
    summary.textContent = '진행 중 ' + active + '건 · 완료 ' + done + '건';

    var labels = { todo: '대기', doing: '진행 중', done: '완료' };
    var html = '<div class="board-actions">' +
      '<button class="icon-btn" type="button" onclick="ACR.copyBoardPrompt()">📋 지시문 복사</button>' +
      (done ? '<button class="icon-btn danger" type="button" onclick="ACR.clearDoneTasks()">완료 정리</button>' : '') +
      '</div>';
    html += list.map(function (t) {
      var agent = agentById(t.assignee_id) || { name: '크루', color: '#64748B' };
      return '<div class="task-card">' +
        '<div class="task-top">' +
        '<span style="font-size:11.5px;font-weight:700;color:' + escapeAttr(agent.color) + '">@' + escapeHtml(agent.name) + '</span>' +
        '<button class="status-pill status-' + escapeAttr(t.status) + '" type="button" data-action="task-status" data-id="' + escapeAttr(t.id) + '">' + (labels[t.status] || t.status) + '</button>' +
        '</div>' +
        '<div class="task-title">' + formatText(t.title) + '</div>' +
        '<div class="task-foot"><span>' + escapeHtml(t.created_at) + '</span>' +
        '<button class="mini-action danger" type="button" data-action="task-delete" data-id="' + escapeAttr(t.id) + '">삭제</button></div>' +
        '</div>';
    }).join('');
    actions.innerHTML = html + manualTaskHtml();
    restoreDraft(draft);
  }

  function restoreDraft(draft) {
    if (!draft) return;
    var input = el('manualTaskInput');
    if (input) input.value = draft;
  }

  function manualTaskHtml() {
    return '<div class="agent-row" style="margin-top:12px;">' +
      '<div style="font-size:12px;font-weight:700;margin-bottom:2px;">지시 직접 추가</div>' +
      '<input class="field" id="manualTaskInput" placeholder="예: 금요일까지 숙소 후보 3개 정리" maxlength="120" />' +
      '<div class="row-actions"><button class="icon-btn" type="button" onclick="ACR.addManualTask()">보드에 추가</button></div>' +
      '</div>';
  }

  function scrollBottom() {
    var box = el('messagesEl');
    box.scrollTop = box.scrollHeight;
  }

  function showTyping(names) {
    hideTyping();
    var box = el('messagesEl');
    var row = document.createElement('div');
    row.className = 'typing-row';
    row.id = 'typingRow';
    row.innerHTML = '<div class="avatar" style="background:#94A3B8">···</div>' +
      '<div><div class="typing-bubble"><span></span><span></span><span></span></div>' +
      '<div class="typing-label">' + escapeHtml(names.join(', ') + ' 답변 작성 중') + '</div></div>';
    box.appendChild(row);
    scrollBottom();
  }

  function hideTyping() {
    var row = el('typingRow');
    if (row && row.parentNode) row.parentNode.removeChild(row);
  }

  function setSendState(mode) {
    var btn = el('sendBtn');
    if (!btn) return;
    if (mode === 'sending') {
      btn.textContent = '중지';
      btn.classList.add('stop');
      btn.disabled = false;
    } else {
      btn.textContent = '전송';
      btn.classList.remove('stop');
      btn.disabled = false;
    }
  }

  /* ────────────────────────────── 메시지/보드 조작 */

  function pushMessage(msg) {
    state.messages.push({
      id: msg.id || uid('m'),
      agent_id: msg.agent_id,
      sender_name: msg.sender_name,
      content: msg.content,
      mode: msg.mode || 'normal',
      task_id: msg.task_id || null,
      created_at: msg.created_at || nowTime(),
      ts: new Date().toISOString()
    });
    if (state.messages.length > 400) state.messages = state.messages.slice(-400);
  }

  function addTask(title, assigneeId) {
    var task = {
      id: uid('t'),
      title: truncate(title, 120),
      assignee_id: assigneeId || 'pickle',
      status: 'doing',
      created_at: nowTime(),
      ts: new Date().toISOString()
    };
    state.tasks.unshift(task);
    return task;
  }

  function setTaskStatus(id, status) {
    state.tasks.forEach(function (t) { if (t.id === id) t.status = status; });
  }

  function cycleTask(id) {
    state.tasks.forEach(function (t) {
      if (t.id !== id) return;
      t.status = t.status === 'todo' ? 'doing' : (t.status === 'doing' ? 'done' : 'todo');
    });
    save();
    renderTasks();
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
    save();
    renderTasks();
  }

  function addManualTask() {
    var input = el('manualTaskInput');
    var text = input ? input.value.trim() : '';
    if (!text) return;
    addTask(text, 'pickle');
    save();
    renderTasks();
    toast('지시 보드에 추가했어요.');
  }

  function clearDoneTasks() {
    var done = state.tasks.filter(function (t) { return t.status === 'done'; });
    if (!done.length) { toast('완료된 항목이 없어요.'); return; }
    if (!window.confirm('완료된 ' + done.length + '건을 보드에서 지울까요?')) return;
    state.tasks = state.tasks.filter(function (t) { return t.status !== 'done'; });
    save();
    renderTasks();
  }

  /* ────────────────────────────── 전송 */

  function onSendClick() {
    if (ui.sending) { cancelSend(); return; }
    sendMessage();
  }

  function cancelSend() {
    if (ui.abort) {
      try { ui.abort.abort(); } catch (e) { /* 무시 */ }
    }
  }

  async function sendMessage() {
    if (ui.sending) return;
    var input = el('msgInput');
    var text = input.value.trim();
    if (!text) { input.focus(); return; }

    var targets = resolveTargets(text);
    if (!targets.length) {
      toast('먼저 ＋ 초대에서 에이전트를 불러 주세요.');
      return;
    }
    var blocked = uninvitedMentions(text);
    var createTask = el('asTaskCheck').checked;
    var task = createTask ? addTask(text, targets[0].id) : null;

    pushMessage({
      agent_id: 'user', sender_name: '나', content: text,
      mode: 'normal', task_id: task ? task.id : null
    });

    var history = state.messages.slice(0, -1).slice(-6);

    input.value = '';
    input.style.height = 'auto';
    save();
    render();
    scrollBottom();

    if (blocked.length) {
      pushMessage({
        agent_id: 'system', sender_name: '시스템',
        content: blocked.map(function (a) { return a.name; }).join(', ') + ' 은(는) 아직 방에 없어요. ＋ 초대에서 부를 수 있어요.',
        mode: 'system'
      });
      render();
    }

    ui.sending = true;
    ui.abort = new AbortController();
    setSendState('sending');
    var names = targets.map(function (a) { return a.name; });
    showTyping(names);

    try {
      for (var i = 0; i < targets.length; i++) {
        var agent = targets[i];
        if (ui.abort && ui.abort.signal.aborted) break;
        var started = Date.now();
        var result;
        try {
          result = await respond(agent, text, history, ui.abort.signal);
        } catch (err) {
          if (isAbortError(err)) break;
          result = { content: providerError(agent, err), mode: 'error' };
        }
        // 체험 모드 최소 지연으로 자연스럽게
        var elapsed = Date.now() - started;
        if (result.mode === 'demo' && elapsed < 420 && i < targets.length - 1) await sleep(120);
        if (ui.abort && ui.abort.signal.aborted) break;
        pushMessage({
          agent_id: agent.id, sender_name: agent.name, content: result.content,
          mode: result.mode, task_id: task ? task.id : null
        });
        hideTyping();
        save();
        render();
        scrollBottom();
        if (i < targets.length - 1) {
          showTyping(names.slice(i + 1));
          await sleep(260);
        }
      }
    } finally {
      hideTyping();
      ui.sending = false;
      ui.abort = null;
      setSendState('idle');
      save();
      render();
      scrollBottom();
    }
  }

  function isAbortError(err) {
    return !!err && (err.name === 'AbortError' || /abort/i.test(String(err.message || '')));
  }

  async function respond(agent, text, history, signal) {
    var type = agent.api_type || 'none';
    if (type === 'none' || !hasCredentials(agent)) {
      await sleep(420 + Math.floor(Math.random() * 480));
      return { content: buildDemoReply(agent, text), mode: 'demo' };
    }
    try {
      var content = await callProvider(agent, text, history, signal);
      return { content: content, mode: 'live' };
    } catch (err) {
      if (isAbortError(err)) throw err;
      return { content: providerError(agent, err), mode: 'error' };
    }
  }

  /* ────────────────────────────── 실제 API 호출 (브라우저 직접) */

  function sysPrompt(agent) {
    var base = String(agent.system_prompt || '').trim();
    if (!base) base = '당신은 ' + agent.name + '(' + agent.provider + ') 에이전트입니다. 역할: ' + agent.role + '.';
    return base + '\n\n한국어로 답하고, 채팅 화면이므로 8문장 이내로 간결하게 정리하세요.';
  }

  function historyForOpenAI(history) {
    var out = [];
    history.forEach(function (m) {
      if (!m || m.agent_id === 'system') return;
      if (m.agent_id === 'user') out.push({ role: 'user', content: m.content });
      else out.push({ role: 'assistant', content: '[' + m.sender_name + '] ' + m.content });
    });
    return out.slice(-6);
  }

  function historyForWebhook(history) {
    return history.filter(function (m) { return m.agent_id !== 'system'; }).slice(-8).map(function (m) {
      return {
        role: m.agent_id === 'user' ? 'user' : 'assistant',
        speaker: m.sender_name,
        text: m.content,
        at: m.created_at
      };
    });
  }

  async function callProvider(agent, text, history, signal) {
    var type = agent.api_type;
    var key = String(agent.api_key || '').trim();
    var endpoint = String(agent.endpoint || '').trim();
    var model = String(agent.model || '').trim();

    if (type === 'openai' || type === 'openai_compatible') {
      var openaiUrl = endpoint || 'https://api.openai.com/v1/chat/completions';
      if (!model) {
        if (type === 'openai') model = 'gpt-4o-mini';
        else throw new Error('모델명을 입력해 주세요. (예: llama-3.3-70b-versatile)');
      }
      var headers = { 'Content-Type': 'application/json' };
      if (key) headers['Authorization'] = 'Bearer ' + key;
      var messages = [{ role: 'system', content: sysPrompt(agent) }]
        .concat(historyForOpenAI(history))
        .concat([{ role: 'user', content: text }]);
      var data = await fetchJson(openaiUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ model: model, messages: messages, max_tokens: 800, temperature: 0.8 })
      }, signal);
      var out = pickPath(data, ['choices', 0, 'message', 'content']);
      if (typeof out !== 'string' || !out.trim()) {
        throw new Error('응답 형식이 달라요. OpenAI 호환 응답(choices[0].message.content)인지 확인해 주세요.');
      }
      return out.trim();
    }

    if (type === 'anthropic') {
      var aUrl = endpoint || 'https://api.anthropic.com/v1/messages';
      if (!model) model = 'claude-3-5-sonnet-latest';
      var aHeaders = {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01'
      };
      if (agent.dangerous_browser !== false) {
        aHeaders['anthropic-dangerous-direct-browser-access'] = 'true';
      }
      var aData = await fetchJson(aUrl, {
        method: 'POST',
        headers: aHeaders,
        body: JSON.stringify({
          model: model,
          max_tokens: 800,
          system: sysPrompt(agent),
          messages: [{ role: 'user', content: text }]
        })
      }, signal);
      var blocks = (aData && aData.content) || [];
      var aText = blocks.filter(function (b) { return b && b.type === 'text'; })
        .map(function (b) { return b.text; }).join('\n').trim();
      if (!aText) throw new Error('Anthropic 응답에 텍스트가 없어요. 모델명을 확인해 주세요.');
      return aText;
    }

    if (type === 'gemini') {
      if (!model) model = 'gemini-2.0-flash';
      var gUrl = endpoint || ('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent');
      var gData = await fetchJson(gUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt(agent) }] },
          contents: [{ role: 'user', parts: [{ text: text }] }],
          generationConfig: { temperature: 0.85, maxOutputTokens: 1200 }
        })
      }, signal);
      var parts = pickPath(gData, ['candidates', 0, 'content', 'parts']) || [];
      var gText = parts.filter(function (p) { return p && typeof p.text === 'string' && !p.thought; })
        .map(function (p) { return p.text; }).join('\n').trim();
      if (!gText) throw new Error('Gemini 응답에 텍스트가 없어요. 모델명과 키 권한을 확인해 주세요.');
      return gText;
    }

    if (type === 'webhook') {
      if (!endpoint) throw new Error('웹훅 URL을 입력해 주세요.');
      var wHeaders = { 'Content-Type': 'application/json' };
      if (key) wHeaders['Authorization'] = 'Bearer ' + key;
      var wData = await fetchJson(endpoint, {
        method: 'POST',
        headers: wHeaders,
        body: JSON.stringify({
          source: 'agent-crew-room-web',
          agent: { id: agent.id, name: agent.name, provider: agent.provider, role: agent.role },
          message: text,
          history: historyForWebhook(history),
          sent_at: new Date().toISOString()
        })
      }, signal);
      var reply = '';
      if (typeof wData === 'string') reply = wData;
      else if (wData && typeof wData === 'object') {
        var candidate = wData.reply || wData.message || wData.text || wData.content || wData.output ||
          pickPath(wData, ['choices', 0, 'message', 'content']);
        reply = typeof candidate === 'string' ? candidate : JSON.stringify(wData);
      }
      if (!String(reply).trim()) throw new Error('웹훅 응답이 비어 있어요.');
      return String(reply).trim();
    }

    throw new Error('지원하지 않는 API 형식입니다: ' + type);
  }

  function pickPath(obj, path) {
    var cur = obj;
    for (var i = 0; i < path.length; i++) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[path[i]];
    }
    return cur;
  }

  async function fetchJson(url, options, outerSignal) {
    var ctrl = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, REQUEST_TIMEOUT);
    var onOuterAbort = function () { ctrl.abort(); };
    if (outerSignal) {
      if (outerSignal.aborted) ctrl.abort();
      else outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
    try {
      var res = await fetch(url, Object.assign({}, options, {
        signal: ctrl.signal,
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit'
      }));
      var raw = await res.text();
      var data = null;
      if (raw) {
        try { data = JSON.parse(raw); } catch (e) { data = null; }
      }
      if (!res.ok) {
        var detail = '';
        if (data && data.error) {
          detail = typeof data.error === 'string' ? data.error : (data.error.message || '');
        }
        if (!detail && data && data.message) detail = String(data.message);
        if (!detail && raw) detail = raw.slice(0, 240);
        var httpErr = new Error(detail || ('HTTP ' + res.status));
        httpErr.status = res.status;
        throw httpErr;
      }
      return data === null ? raw : data;
    } catch (err) {
      if (timedOut && isAbortError(err)) {
        var timeoutErr = new Error('응답 시간 초과 (30초)');
        timeoutErr.timeout = true;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }

  function providerError(agent, err) {
    var msg = String((err && err.message) || err || '알 수 없는 오류');
    var status = err && err.status;
    var head = '[' + agent.name + ' 연결 실패] ';
    var tail = '';

    if ((err && err.timeout) || isAbortError(err)) {
      return head + '응답 시간이 초과됐어요(30초). 잠시 후 다시 시도하거나 체험 모드로 되돌려 보세요.';
    }
    if (/Failed to fetch|Load failed|NetworkError|네트워크/i.test(msg)) {
      return head + '브라우저에서 API에 직접 닿지 못했어요.\n' +
        '• 주소가 정확한지, CORS(브라우저 직접 호출)를 허용하는 엔드포인트인지 확인해 주세요.\n' +
        '• OpenAI·Anthropic·Gemini 공식 API는 대체로 허용되지만, 사내 프록시나 일부 게이트웨이는 막혀 있을 수 있어요.\n' +
        '• 웹훅이나 CORS 프록시를 쓰면 우회할 수 있습니다.';
    }
    if (status === 401 || status === 403) tail = '\n• API 키와 권한(모델 접근)을 확인해 주세요.';
    else if (status === 404) tail = '\n• 엔드포인트 URL과 모델명을 확인해 주세요.';
    else if (status === 429) tail = '\n• 요청 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.';
    else if (status >= 500) tail = '\n• 제공자 서버 오류예요. 잠시 후 다시 시도해 주세요.';
    return head + trimErr(msg, 220) + tail + '\n⚙ API에서 설정을 고치거나 체험 모드(API 미연결)로 바꿀 수 있어요.';
  }

  function trimErr(msg, max) {
    var s = String(msg).replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  /* ────────────────────────────── 시뮬레이션 엔진 */

  var HANGUL_STOP = ['그리고', '그럼', '저기', '이거', '그거', '좀', '해줘', '해줘요', '해주세요', '부탁해', '부탁드려', '지금', '오늘', '내일', '이번', '다음', '대해', '관련', '있는', '없는', '해서', '하면', '주세요'];

  function normalize(text) {
    return String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function quoteOf(text) {
    var s = String(text || '')
      .replace(/@[가-힣A-Za-z0-9_]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return truncate(s, 58);
  }

  function detectTopic(text) {
    var t = normalize(text);
    var best = 'general';
    var bestScore = 0;
    TOPIC_RULES.forEach(function (rule) {
      var score = 0;
      rule.keys.forEach(function (k) {
        if (k.length >= 2 && t.indexOf(k) !== -1) score += k.length >= 3 ? 2 : 1;
      });
      (rule.strong || []).forEach(function (k) {
        if (t.indexOf(k) !== -1) score += 2;
      });
      if (score > bestScore) { bestScore = score; best = rule.id; }
    });
    return best;
  }

  function isGreeting(text) {
    var t = normalize(text);
    if (t.length > 24) return false;
    return /^(안녕|하이|헬로|ㅎㅇ|반가|굿모닝|굿밤|좋은 아침)/.test(t);
  }

  function isThanks(text) {
    var t = normalize(text);
    if (t.length > 20) return false;
    return /(고마워|고맙|감사|땡큐|thx|thank)/.test(t);
  }

  function planFor(topic) {
    return TOPIC_PLANS[topic] || TOPIC_PLANS.general;
  }

  function buildDemoReply(agent, text) {
    var t = normalize(text);
    if (isGreeting(t)) return greetingReply(agent);
    if (isThanks(t)) return thanksReply(agent);

    var topic = detectTopic(text);
    var plan = planFor(topic);
    var quote = quoteOf(text) || '방금 지시';
    var id = agent.id;

    if (id === 'pickle') return pickleDemo(quote, plan);
    if (id === 'duet') return duetDemo(quote, plan);
    if (id === 'modu') return moduDemo(quote, plan);
    if (id === 'muse') return museDemo(quote, plan, topic);
    if (id === 'dots') return dotsDemo(quote, plan);
    if (id === 'kiro') return kiroDemo(quote, plan);
    return customDemo(agent, quote, plan);
  }

  function greetingReply(agent) {
    if (agent.id === 'pickle') {
      return '안녕하세요, 아리예요. 이 방은 서버 없이 브라우저에서만 도는 웹 버전이라 실제 예약·전화는 못 하지만, 실행 계획과 지시문은 바로 만들어 드려요.\n\n' +
        '무엇을 맡길까요? 예를 들어 "이번 주말 숙소 최저가" 처럼 말해 주세요.';
    }
    return '안녕하세요, ' + agent.name + '입니다. ' + agent.role + '을(를) 맡고 있어요.\n지금은 체험 모드로 바로 답하고, ⚙ API에서 키를 연결하면 실제 모델로 답합니다. 무엇부터 볼까요?';
  }

  function thanksReply(agent) {
    if (agent.id === 'pickle') return '도움이 됐다니 다행이에요. 다음 지시도 @아리 로 불러 주세요.';
    return '감사합니다. 다음에도 @' + agent.name + ' 으로 불러 주세요.';
  }

  function pickleDemo(quote, plan) {
    return '지시 확인: "' + quote + '"\n\n' +
      '제가 잡은 실행 순서예요.\n' +
      '1) 확인 — ' + plan.checks[0] + '\n' +
      '2) 비교 — ' + plan.checks[1] + '\n' +
      '3) 정리 — ' + plan.checks[2] + '\n' +
      '마지막에 후보 3개로 보고드릴게요.\n\n' +
      '먼저 필요한 정보: ' + plan.ask[0] + ', ' + plan.ask[1] + '\n\n' +
      '※ 이 웹 버전은 서버가 없어 예약·전화·결제를 직접 실행하지 않아요. 아래 [지시문 복사]를 눌러 피클 앱에 붙여넣으면 제가 그대로 처리합니다.';
  }

  function duetDemo(quote, plan) {
    return '요청을 문서 구조로 잡아봤습니다.\n\n' +
      '■ 목표\n' + plan.objective + ' — "' + quote + '"\n\n' +
      '■ 구성안\n' +
      '1. 현황: 지금 확정된 조건과 제약\n' +
      '2. 비교 기준: ' + plan.checks[0] + ' / ' + plan.checks[1] + '\n' +
      '3. 결론: 권고안 + 다음 액션(담당·기한)\n\n' +
      '■ 먼저 채울 값\n' +
      '• ' + plan.ask[0] + '\n' +
      '• ' + plan.ask[1] + '\n\n' +
      '[체험 모드] ⚙ API에서 Anthropic 키를 연결하면 이 골격을 실제 문장으로 채워 드립니다.';
  }

  function moduDemo(quote, plan) {
    return '"' + quote + '" — 생활 정보 기준으로 정리했어요.\n\n' +
      '• 먼저 확인: ' + plan.checks[0] + '\n' +
      '• 같이 볼 것: ' + plan.checks[1] + '\n' +
      '• 놓치기 쉬운 것: ' + plan.checks[2] + '\n\n' +
      '진행 순서\n' +
      '1) ' + plan.ask[0] + '\n' +
      '2) ' + plan.ask[1] + '\n' +
      '3) 위에서 확인한 내용으로 신청·예약\n\n' +
      '지역이나 상황을 조금만 더 알려주시면 실제 창구와 링크까지 좁혀 드릴게요.\n' +
      '[체험 모드] 실시간 조회는 ⚙ API에서 웹훅을 연결하면 됩니다.';
  }

  function museDemo(quote, plan, topic) {
    if (topic === 'place' || topic === 'schedule') {
      return '"' + quote + '" — 취향 기준으로 묶어봤어요.\n\n' +
        '시간순 코스 (예시)\n' +
        '• 15:00 — 조용한 카페에서 시작 (주차·예약 확인)\n' +
        '• 17:00 — 전시나 산책, 날씨 좋은 쪽으로\n' +
        '• 19:00 — 4인 이상이면 예약되는 식당\n\n' +
        '포인트: ' + plan.checks[0] + ', ' + plan.checks[2] + '\n' +
        '날짜·인원·이동 수단을 알려주면 동선을 시간표로 다시 짜 드릴게요.\n' +
        '[체험 모드] Meta 뮤즈 공식 API가 없어 체험 모드로 답합니다.';
    }
    return '"' + quote + '" — 세 갈래로 제안해 볼게요.\n\n' +
      '① 지금 바로: ' + plan.checks[0] + '\n' +
      '② 조금 더 보면: ' + plan.checks[1] + '\n' +
      '③ 마무리: ' + plan.checks[2] + '\n\n' +
      '취향 기준을 알려주시면(' + plan.ask[0] + ') 한 갈래로 좁혀 드릴게요.\n' +
      '[체험 모드] Meta 뮤즈 공식 API가 없어 체험 모드로 답합니다.';
  }

  function dotsDemo(quote, plan) {
    return '"' + quote + '" — 살 때 비교할 기준부터 잡았어요.\n\n' +
      '① 총액: ' + plan.checks[0] + '\n' +
      '② 도착: ' + plan.checks[1] + '\n' +
      '③ 교환: ' + plan.checks[2] + '\n\n' +
      '바로 표로 정리할 값: ' + plan.ask[0] + ', ' + plan.ask[1] + '\n' +
      '가격이 조금 높아도 조건이 맞는 쪽을 우선할지 알려주세요.\n' +
      '[체험 모드] ⚙ API에서 OpenAI 키를 연결하면 실시간 추천으로 답합니다.';
  }

  function kiroDemo(quote, plan) {
    return '지시를 병렬 3레인으로 나눴습니다.\n\n' +
      'Lane A · 조사 — ' + plan.checks[0] + '\n' +
      'Lane B · 검증 — ' + plan.checks[1] + '\n' +
      'Lane C · 실행 — ' + plan.checks[2] + '\n\n' +
      '산출물: 체크리스트 1장 + 결과 표 1장\n' +
      '자동화 흐름: ' + plan.ask[0] + ' 확정 → A·B 동시 실행 → C에서 병합\n' +
      '[체험 모드] OpenAI 호환 엔드포인트나 웹훅을 연결하면 실제 분해 계획을 생성합니다.';
  }

  function customDemo(agent, quote, plan) {
    return agent.name + '입니다. "' + quote + '" 요청을 역할(' + agent.role + ') 기준으로 처리하겠습니다.\n\n' +
      '1) ' + plan.checks[0] + '\n' +
      '2) ' + plan.checks[1] + '\n' +
      '3) ' + plan.checks[2] + '\n\n' +
      '먼저 알려주실 것: ' + plan.ask[0] + '\n' +
      '[체험 모드] ⚙ API에서 이 에이전트의 키나 웹훅을 연결하면 실시간으로 답합니다.';
  }

  /* ────────────────────────────── 복사용 지시문 */

  function messageById(id) {
    for (var i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === id) return state.messages[i];
    }
    return null;
  }

  function promptForMessage(msg) {
    var idx = -1;
    for (var i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === msg.id) { idx = i; break; }
    }
    var lastUser = null;
    for (var j = idx >= 0 ? idx : state.messages.length - 1; j >= 0; j--) {
      if (state.messages[j].agent_id === 'user') { lastUser = state.messages[j]; break; }
    }
    var lines = ['[에이전트 크루 톡방] 아래 지시를 실행해 줘.', ''];
    if (lastUser) lines.push('• 지시: ' + lastUser.content);
    else lines.push('• 지시: ' + truncate(msg.content, 200));
    lines.push('• 방에서 정리한 내용:');
    lines.push(msg.content.split('\n').map(function (l) { return '  ' + l; }).join('\n'));
    var open = state.tasks.filter(function (t) { return t.status !== 'done'; });
    if (open.length) {
      lines.push('');
      lines.push('• 지시 보드의 다른 항목도 함께 봐 줘:');
      open.slice(0, 5).forEach(function (t, i) {
        lines.push('  ' + (i + 1) + '. ' + t.title);
      });
    }
    lines.push('');
    lines.push('결과는 항목별로 완료/미완료와 다음 단계까지 알려줘.');
    return lines.join('\n');
  }

  function boardPrompt() {
    var open = state.tasks.filter(function (t) { return t.status !== 'done'; });
    if (!open.length) return null;
    var labels = { todo: '대기', doing: '진행 중' };
    var lines = ['[에이전트 크루 톡방 · 지시 보드]', '아래 항목을 순서대로 처리해 줘.', ''];
    open.forEach(function (t, i) {
      lines.push((i + 1) + '. (' + (labels[t.status] || t.status) + ') ' + t.title);
    });
    lines.push('', '각 항목마다 한 일, 결과, 다음 단계를 짧게 알려줘.');
    return lines.join('\n');
  }

  function copyBoardPrompt() {
    var text = boardPrompt();
    if (!text) { toast('복사할 지시가 없어요. 먼저 보드에 항목을 추가해 주세요.'); return; }
    copyAndToast(text, '지시 보드 내용을 복사했어요. 피클 앱에 붙여넣어 주세요.');
  }

  /* ────────────────────────────── 시트 */

  function openSheet(id) {
    closeSheets();
    if (id === 'inviteSheet') renderInviteSheet();
    if (id === 'apiSheet') renderApiSheet();
    if (id === 'dataSheet') renderDataSheet();
    var node = el(id);
    if (node) node.classList.add('open');
  }

  function closeSheets() {
    var nodes = document.querySelectorAll('.sheet-backdrop');
    for (var i = 0; i < nodes.length; i++) nodes[i].classList.remove('open');
  }

  function renderInviteSheet() {
    var list = el('inviteList');
    list.innerHTML = state.agents.map(function (a) {
      var custom = a.id.indexOf('custom_') === 0;
      return '<div class="agent-row">' +
        '<div class="agent-row-top">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
        '<span class="chip-dot" style="width:26px;height:26px;background:' + escapeAttr(a.color) + '">' + escapeHtml(a.name.charAt(0)) + '</span>' +
        '<div style="min-width:0;">' +
        '<div style="font-size:13.5px;font-weight:700;">' + escapeHtml(a.name) +
        ' <span class="provider-tag">' + escapeHtml(a.provider) + '</span></div>' +
        '<div style="font-size:11.5px;color:var(--muted);">' + escapeHtml(a.role) + '</div>' +
        '</div></div>' +
        '<div class="row-actions" style="margin:0;">' +
        '<button class="icon-btn ' + (a.invited ? '' : 'primary') + '" type="button" data-invite="' + escapeAttr(a.id) + '">' +
        (a.invited ? '내보내기' : '초대하기') + '</button>' +
        (custom ? '<button class="icon-btn danger" type="button" data-delete-agent="' + escapeAttr(a.id) + '">삭제</button>' : '') +
        '</div></div></div>';
    }).join('');
    list.onclick = function (e) {
      var btn = e.target.closest('[data-invite]');
      if (btn) { toggleAgent(btn.getAttribute('data-invite')); return; }
      var del = e.target.closest('[data-delete-agent]');
      if (del) { deleteAgent(del.getAttribute('data-delete-agent')); }
    };
  }

  function toggleAgent(id) {
    var a = agentById(id);
    if (!a) return;
    a.invited = !a.invited;
    if (!a.invited) ui.selectedTargets.delete(id);
    pushMessage({
      agent_id: 'system', sender_name: '시스템',
      content: a.name + '(' + a.provider + ') 님이 ' + (a.invited ? '방에 참여했어요.' : '방에서 나갔어요.'),
      mode: 'system'
    });
    save();
    render();
    renderInviteSheet();
  }

  function deleteAgent(id) {
    var a = agentById(id);
    if (!a) return;
    if (!window.confirm(a.name + ' 에이전트를 목록에서 삭제할까요?\n지난 대화는 남습니다.')) return;
    state.agents = state.agents.filter(function (x) { return x.id !== id; });
    ui.selectedTargets.delete(id);
    save();
    render();
    renderInviteSheet();
    toast(a.name + '을(를) 삭제했어요.');
  }

  function addCustomAgent() {
    var nameInput = el('newName');
    var providerInput = el('newProvider');
    var roleInput = el('newRole');
    var name = nameInput.value.trim();
    if (!name) { nameInput.focus(); toast('이름을 입력해 주세요.'); return; }
    var provider = providerInput.value.trim() || '커스텀';
    var role = roleInput.value.trim() || '맞춤형 작업';
    var id = 'custom_' + Date.now().toString(36);
    var color = CUSTOM_COLORS[state.agents.length % CUSTOM_COLORS.length];
    state.agents.push(normalizeAgent({
      id: id, name: name, provider: provider, role: role,
      color: color, bg: '#E0F2FE', invited: true, api_type: 'none',
      system_prompt: '당신은 ' + name + '(' + provider + ') 에이전트입니다. 역할: ' + role + '. 한국어로 답하세요.'
    }, null));
    nameInput.value = '';
    providerInput.value = '';
    roleInput.value = '';
    pushMessage({
      agent_id: 'system', sender_name: '시스템',
      content: '새 에이전트 ' + name + '(' + provider + ')을(를) 초대했어요.',
      mode: 'system'
    });
    save();
    render();
    renderInviteSheet();
    toast(name + ' 초대 완료');
  }

  function renderApiSheet() {
    var box = el('apiConfigList');
    box.innerHTML = state.agents.map(function (a) {
      var options = API_TYPES.map(function (t) {
        return '<option value="' + t.value + '"' + ((a.api_type || 'none') === t.value ? ' selected' : '') + '>' + t.label + '</option>';
      }).join('');
      var keyPlaceholder = a.api_key ? '키 저장됨 · 새 값을 넣으면 교체' : 'API 키 입력 (브라우저에만 저장)';
      var isAnthropic = a.api_type === 'anthropic';
      return '<div class="agent-row" data-agent-row="' + escapeAttr(a.id) + '">' +
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">' +
        '<span class="chip-dot" style="width:22px;height:22px;background:' + escapeAttr(a.color) + '">' + escapeHtml(a.name.charAt(0)) + '</span>' +
        '<span style="font-size:13px;font-weight:700;">' + escapeHtml(a.name) + '</span>' +
        '<span class="provider-tag">' + escapeHtml(a.provider) + '</span>' +
        (hasCredentials(a) ? '<span class="mode-tag live">연결됨</span>' : '<span class="mode-tag demo">체험</span>') +
        '</div>' +
        '<select class="field" id="type_' + escapeAttr(a.id) + '">' + options + '</select>' +
        '<input class="field" type="password" id="key_' + escapeAttr(a.id) + '" placeholder="' + escapeAttr(keyPlaceholder) + '" autocomplete="off" spellcheck="false" />' +
        '<details class="advanced"' + (a.api_type !== 'none' ? ' open' : '') + '>' +
        '<summary>모델 · 엔드포인트 · 시스템 프롬프트</summary>' +
        '<input class="field" id="model_' + escapeAttr(a.id) + '" value="' + escapeAttr(a.model || '') + '" placeholder="모델명 (예: gpt-4o-mini, claude-3-5-sonnet-latest, gemini-2.0-flash)" />' +
        '<input class="field" id="ep_' + escapeAttr(a.id) + '" value="' + escapeAttr(a.endpoint || '') + '" placeholder="엔드포인트 / 웹훅 URL (선택)" inputmode="url" />' +
        '<label class="task-toggle" style="margin-top:8px;font-size:11.5px;">' +
        '<input type="checkbox" id="danger_' + escapeAttr(a.id) + '"' + (a.dangerous_browser !== false ? ' checked' : '') + ' /> ' +
        'Anthropic 브라우저 직접 호출 헤더 전송' +
        '</label>' +
        '<textarea class="field" id="sys_' + escapeAttr(a.id) + '" placeholder="시스템 프롬프트">' + escapeHtml(a.system_prompt || '') + '</textarea>' +
        '</details>' +
        '<div class="row-actions">' +
        '<button class="icon-btn primary" type="button" data-save="' + escapeAttr(a.id) + '">저장</button>' +
        '<button class="icon-btn" type="button" data-test="' + escapeAttr(a.id) + '">연결 테스트</button>' +
        (a.api_key ? '<button class="icon-btn danger" type="button" data-clear="' + escapeAttr(a.id) + '">키 삭제</button>' : '') +
        '</div>' +
        '<div class="test-result" id="test_' + escapeAttr(a.id) + '"></div>' +
        '</div>';
    }).join('');

    box.onclick = function (e) {
      var saveBtn = e.target.closest('[data-save]');
      if (saveBtn) { saveAgentConfig(saveBtn.getAttribute('data-save'), false); return; }
      var testBtn = e.target.closest('[data-test]');
      if (testBtn) { testAgent(testBtn.getAttribute('data-test')); return; }
      var clearBtn = e.target.closest('[data-clear]');
      if (clearBtn) { saveAgentConfig(clearBtn.getAttribute('data-clear'), true); }
    };

    // 타입을 바꾸면 안내 문구가 바로 바뀌도록
    box.onchange = function (e) {
      var t = e.target;
      if (t && t.id && t.id.indexOf('type_') === 0) {
        var agentId = t.id.slice(5);
        var agent = agentById(agentId);
        if (!agent) return;
        var hint = el('test_' + agentId);
        if (hint) {
          hint.className = 'test-result';
          hint.textContent = typeHint(t.value);
        }
      }
    };
  }

  function typeHint(type) {
    if (type === 'openai') return 'OpenAI: 키만 넣으면 gpt-4o-mini로 호출합니다. 모델은 아래에서 바꿀 수 있어요.';
    if (type === 'anthropic') return 'Anthropic: 브라우저 직접 호출을 위해 anthropic-dangerous-direct-browser-access: true 헤더를 함께 보냅니다.';
    if (type === 'gemini') return 'Gemini: 키를 x-goog-api-key 헤더로 보냅니다. 기본 모델 gemini-2.0-flash.';
    if (type === 'openai_compatible') return 'OpenAI 호환: 엔드포인트(예: https://api.groq.com/openai/v1/chat/completions)와 모델명을 꼭 넣어 주세요.';
    if (type === 'webhook') return '웹훅: {message, agent, history}를 POST하고 reply/message/text 중 하나를 받습니다.';
    return '';
  }

  function saveAgentConfig(id, clearKey) {
    var agent = agentById(id);
    if (!agent) return;
    var typeEl = el('type_' + id);
    var keyEl = el('key_' + id);
    var modelEl = el('model_' + id);
    var epEl = el('ep_' + id);
    var sysEl = el('sys_' + id);
    var dangerEl = el('danger_' + id);

    agent.api_type = typeEl ? typeEl.value : agent.api_type;
    if (modelEl) agent.model = modelEl.value.trim();
    if (epEl) agent.endpoint = epEl.value.trim();
    if (sysEl) agent.system_prompt = sysEl.value.trim();
    if (dangerEl) agent.dangerous_browser = !!dangerEl.checked;
    if (clearKey) agent.api_key = '';
    else if (keyEl && keyEl.value.trim()) agent.api_key = keyEl.value.trim();

    save();
    render();
    renderApiSheet();
    toast(agent.name + ' 설정을 저장했어요.' + (agent.api_type === 'none' ? ' (체험 모드)' : ''));
  }

  async function testAgent(id) {
    var agent = agentById(id);
    if (!agent) return;
    var out = el('test_' + id);
    if (out) { out.className = 'test-result'; out.textContent = '테스트 중…'; }
    if (!hasCredentials(agent)) {
      if (out) {
        out.className = 'test-result';
        out.textContent = '체험 모드입니다. 키나 엔드포인트를 저장하면 실제 응답을 확인할 수 있어요.\n예시 응답: ' + truncate(buildDemoReply(agent, '연결 테스트'), 90);
      }
      return;
    }
    try {
      var reply = await callProvider(agent, '연결 테스트입니다. "연결됨"이라고만 한 줄로 답해 주세요.', [], null);
      if (out) { out.className = 'test-result ok'; out.textContent = '연결됨 ✓ ' + truncate(reply, 160); }
      toast(agent.name + ' 연결 성공');
    } catch (err) {
      if (out) { out.className = 'test-result err'; out.textContent = trimErr(String(err.message || err), 240); }
      toast(agent.name + ' 연결 실패');
    }
  }

  /* ────────────────────────────── 데이터 시트 */

  function renderDataSheet() {
    el('statVersion').textContent = 'v' + APP_VERSION;
    el('statStorage').textContent = formatBytes(storageBytes());
    var sw = ('serviceWorker' in navigator)
      ? (navigator.serviceWorker.controller ? '활성 (오프라인 지원)' : '등록됨/대기')
      : '미지원 (HTTPS에서 사용)';
    if (location.protocol === 'file:') sw = '제한됨 (file:// 에서는 SW 미동작)';
    el('statOffline').textContent = sw;
    el('statNetwork').textContent = navigator.onLine === false ? '오프라인' : '온라인';
    el('statBase').textContent = location.protocol === 'file:' ? 'file:// (로컬 파일)' : (location.pathname.replace(/[^/]*$/, '') || '/');
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  }

  function exportData() {
    // 백업 파일에 API 키는 담지 않는다(실수로 공유될 위험을 줄임).
    var safeState = clone(state);
    safeState.agents.forEach(function (a) { if (a.api_key) a.api_key = ''; });
    var payload = {
      app: 'agent-crew-room',
      kind: 'agent-crew-room-backup',
      version: APP_VERSION,
      exported_at: new Date().toISOString(),
      note: 'API 키는 백업에 포함되지 않습니다. 복원 후 ⚙ API에서 다시 입력해 주세요.',
      state: safeState
    };
    var ok = downloadFile('agent-crew-room-' + todayStamp() + '.json', JSON.stringify(payload, null, 2));
    if (ok) toast('백업 파일을 내려받았어요. (API 키는 제외)');
  }

  function pickImport() {
    var input = el('importFile');
    if (!input) return;
    input.value = '';
    input.click();
  }

  function handleImportFile(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var incoming = parsed && parsed.state ? parsed.state : parsed;
        if (!incoming || typeof incoming !== 'object') throw new Error('백업 파일 형식이 아니에요.');
        var next = normalizeState(incoming);
        if (!next.messages.length && !next.tasks.length && !incoming.agents) {
          throw new Error('백업 파일 형식이 아니에요.');
        }
        if (!window.confirm('지금 화면의 대화·에이전트·지시 보드를 백업 내용으로 바꿀까요?\n현재 내용은 덮어써집니다.')) return;
        state = next;
        ui.selectedTargets = new Set();
        save();
        render();
        closeSheets();
        toast('백업을 불러왔어요. (메시지 ' + state.messages.length + '개)');
      } catch (err) {
        toast('가져오기 실패: ' + trimErr(String(err.message || err), 80));
      }
    };
    reader.onerror = function () { toast('파일을 읽지 못했어요.'); };
    reader.readAsText(file);
  }

  function clearMessages() {
    if (!window.confirm('대화 내역을 비울까요? 지시 보드는 그대로 남습니다.')) return;
    state.messages = [{
      id: uid('m'), agent_id: 'system', sender_name: '시스템',
      content: '대화 내역을 비웠어요. 새로 지시해 보세요.',
      mode: 'system', task_id: null, created_at: nowTime(), ts: new Date().toISOString()
    }];
    save();
    render();
    closeSheets();
    toast('대화 내역을 비웠어요.');
  }

  function resetAll() {
    if (!window.confirm('에이전트·대화·지시 보드·API 설정을 모두 처음 상태로 되돌릴까요?\n저장된 API 키도 함께 지워집니다.')) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PREFS_KEY);
    } catch (e) { /* 무시 */ }
    state = seedState();
    ui.selectedTargets = new Set();
    save();
    render();
    closeSheets();
    toast('처음 상태로 되돌렸어요.');
  }

  function copyDiagnostics() {
    var connected = state.agents.filter(hasCredentials).map(function (a) {
      return a.name + '(' + a.api_type + ')';
    }).join(', ');
    var lines = [
      '[에이전트 크루 톡방 진단]',
      '앱 버전: v' + APP_VERSION,
      '주소: ' + location.href,
      '프로토콜: ' + location.protocol,
      'Service Worker: ' + (('serviceWorker' in navigator) ? (navigator.serviceWorker.controller ? 'controlled' : 'registered/pending') : 'unsupported'),
      '네트워크: ' + (navigator.onLine === false ? 'offline' : 'online'),
      '저장 사용량: ' + formatBytes(storageBytes()),
      '에이전트: ' + state.agents.length + ' (참여 ' + invitedAgents().length + ')',
      '메시지: ' + state.messages.length,
      '지시: ' + state.tasks.length,
      '연결된 API: ' + (connected || '없음(전부 체험 모드)'),
      '브라우저: ' + navigator.userAgent
    ];
    copyAndToast(lines.join('\n'), '진단 정보를 복사했어요.');
  }

  /* ────────────────────────────── PWA / 네트워크 */

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        if (reg.waiting) notifyUpdate();
        reg.addEventListener('updatefound', function () {
          var sw = reg.installing;
          if (!sw) return;
          sw.addEventListener('statechange', function () {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) notifyUpdate();
          });
        });
      }).catch(function (err) {
        console.warn('[ACR] Service Worker 등록 실패', err);
      });
    });
  }

  function notifyUpdate() {
    toast('새 버전이 준비됐어요. 앱을 다시 열면 적용됩니다.');
  }

  function isIos() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    if (navigator.standalone) return true;
    return window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  }

  function setupInstall() {
    var btn = el('installBtn');
    if (!btn) return;
    if (isStandalone()) { btn.hidden = true; return; }

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      ui.deferredPrompt = e;
      btn.hidden = false;
      btn.textContent = '⬇ 앱 설치';
    });

    btn.addEventListener('click', function () {
      if (ui.deferredPrompt) {
        ui.deferredPrompt.prompt();
        ui.deferredPrompt.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') toast('설치를 시작했어요.');
          ui.deferredPrompt = null;
          btn.hidden = true;
        }).catch(function () { btn.hidden = true; });
      } else {
        openSheet('dataSheet');
      }
    });

    window.addEventListener('appinstalled', function () {
      ui.deferredPrompt = null;
      btn.hidden = true;
      toast('홈 화면에 추가됐어요.');
    });

    if (isIos() && !ui.deferredPrompt) {
      btn.hidden = false;
      btn.textContent = '⬇ 홈 화면 추가';
    }
  }

  function setupNetwork() {
    function update() {
      renderHeader();
      if (navigator.onLine === false) toast('오프라인 상태예요. 저장된 대화는 계속 볼 수 있어요.');
    }
    window.addEventListener('online', function () { update(); toast('다시 온라인입니다.'); });
    window.addEventListener('offline', update);
    update();
  }

  /* ────────────────────────────── 이벤트 */

  function bindEvents() {
    var ta = el('msgInput');
    ta.addEventListener('input', function () {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 100) + 'px';
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        sendMessage();
      }
    });

    el('agentDock').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-agent]');
      if (!chip) return;
      var id = chip.getAttribute('data-agent');
      if (ui.selectedTargets.has(id)) ui.selectedTargets.delete(id);
      else ui.selectedTargets.add(id);
      renderDock();
      renderTargetHint();
      savePrefs();
    });

    el('messagesEl').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action === 'copy-message') {
        var m = messageById(btn.getAttribute('data-id'));
        if (m) copyAndToast(m.content);
        return;
      }
      if (action === 'copy-prompt') {
        var pm = messageById(btn.getAttribute('data-id'));
        if (pm) copyAndToast(promptForMessage(pm), '지시문을 복사했어요. 피클 앱 대화창에 붙여넣어 주세요.');
        return;
      }
      if (action === 'quick') {
        ta.value = btn.getAttribute('data-text') || '';
        ta.style.height = 'auto';
        ta.style.height = Math.min(ta.scrollHeight, 100) + 'px';
        ta.focus();
      }
    });

    el('tasksEl').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var id = btn.getAttribute('data-id');
      if (action === 'task-status') cycleTask(id);
      if (action === 'task-delete') deleteTask(id);
    });

    el('tasksEl').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'manualTaskInput') {
        e.preventDefault();
        addManualTask();
      }
    });

    el('importFile').addEventListener('change', handleImportFile);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheets();
    });
  }

  function switchTab(tab) {
    ui.tab = tab;
    el('tabChat').classList.toggle('active', tab === 'chat');
    el('tabBoard').classList.toggle('active', tab === 'board');
    el('chatPane').classList.toggle('hidden', tab !== 'chat');
    el('boardPane').classList.toggle('active', tab === 'board');
    savePrefs();
  }

  /* ────────────────────────────── 시작 */

  function init() {
    state = loadState();
    prefs = loadPrefs();
    ui.tab = prefs.tab === 'board' ? 'board' : 'chat';
    try {
      var qs = new URLSearchParams(location.search);
      if (qs.get('tab') === 'board' || qs.get('tab') === 'chat') ui.tab = qs.get('tab');
    } catch (e) { /* 구형 브라우저는 무시 */ }
    if (Array.isArray(prefs.targets)) {
      prefs.targets.forEach(function (id) {
        if (agentById(id)) ui.selectedTargets.add(id);
      });
    }
    if (el('asTaskCheck') && prefs.asTask === false) el('asTaskCheck').checked = false;

    bindEvents();
    window.addEventListener('unhandledrejection', function (event) {
      console.error('[ACR] 처리되지 않은 오류', event.reason);
      toast('오류가 발생했어요. 다시 시도해 주세요.');
    });
    switchTab(ui.tab);
    render();
    scrollBottom();
    setupInstall();
    setupNetwork();
    registerServiceWorker();
    save();
  }

  /* ────────────────────────────── 공개 API (인라인 핸들러 + 테스트) */

  window.ACR = {
    openSheet: openSheet,
    closeSheets: closeSheets,
    switchTab: switchTab,
    onSendClick: onSendClick,
    sendMessage: sendMessage,
    copyBoardPrompt: copyBoardPrompt,
    copyDiagnostics: copyDiagnostics,
    addManualTask: addManualTask,
    clearDoneTasks: clearDoneTasks,
    addCustomAgent: addCustomAgent,
    clearMessages: clearMessages,
    resetAll: resetAll,
    exportData: exportData,
    pickImport: pickImport,
    version: APP_VERSION,
    // 테스트/진단용
    _test: {
      buildDemoReply: buildDemoReply,
      detectTopic: detectTopic,
      resolveTargets: resolveTargets,
      normalizeState: normalizeState,
      seedState: seedState,
      quoteOf: quoteOf,
      promptForMessage: promptForMessage,
      boardPrompt: boardPrompt,
      setState: function (s) { state = s; },
      getState: function () { return state; }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
