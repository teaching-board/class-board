/* 과외 칠판 — Firebase 연결층
   - 선생님: 이메일 로그인 → 학생 목록(학생마다 전용 링크)
   - 학생: 전용 링크만 열면 입장(익명 로그인, 계정 불필요)
   - 칠판 앱이 기대하는 room / db / assets 기능을 Firebase로 제공
   - 마이크 음성 통화(WebRTC, 신호는 Realtime Database로 주고받음) */
(function () {
  'use strict';
  const CFG = window.FIREBASE_CONFIG || {};
  const BASE = location.origin + location.pathname;
  const hp = new URLSearchParams(location.hash.slice(1));
  const rawKey = (hp.get('k') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const KEY = rawKey.length >= 12 ? rawKey : null;
  window.CLASS_KEY = KEY;

  /* ---------- small helpers ---------- */
  const css = `
  .fbv{position:fixed;inset:0;z-index:100;background:var(--desk,#e7e3dc);overflow:auto;font:15px/1.5 "IBM Plex Sans KR",system-ui,sans-serif;color:var(--ink,#1d1c1a)}
  .fbv .wrap{max-width:720px;margin:0 auto;padding:32px 18px 60px}
  .fbv h1{font-size:30px;line-height:1.15;margin:0 0 6px}
  .fbv .lead{color:var(--mute,#6d6962);margin:0 0 22px}
  .fbv .card2{background:var(--bar,#fbfaf7);border:1px solid var(--line,#dad5cc);border-radius:16px;padding:20px;margin-bottom:16px}
  .fbv label{display:block;font-weight:600;font-size:14px;margin:12px 0 6px}
  .fbv input{width:100%;height:46px;border-radius:10px;border:1px solid var(--line,#dad5cc);background:var(--desk,#fff);padding:0 12px;font-size:16px;color:inherit}
  .fbv .b{height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line,#dad5cc);background:var(--bar,#fff);font:inherit;font-weight:600;color:inherit;cursor:pointer;white-space:nowrap}
  .fbv .b.p{background:#e5483b;border-color:#e5483b;color:#fff}
  .fbv .b.arm{background:#9b1c10;border-color:#9b1c10;color:#fff}
  .fbv .row2{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .fbv .row2>input{flex:1;min-width:180px}
  .fbv .err{color:#b42318;font-size:14px;min-height:20px;margin-top:8px}
  .fbv .st{display:flex;align-items:center;gap:10px;padding:14px 0;border-top:1px solid var(--line,#dad5cc);flex-wrap:wrap}
  .fbv .st:first-child{border-top:0}
  .fbv .st .nm{flex:1;min-width:140px}
  .fbv .st .nm b{display:block;font-size:17px}
  .fbv .st .nm small{color:var(--mute,#6d6962)}
  .fbv .link{width:100%;font-size:13px;height:38px;margin-top:6px}
  .fbv .empty{color:var(--mute,#6d6962);padding:8px 0}
  .fbv .usage{padding:4px 0 14px;display:flex;flex-direction:column;gap:6px;font-size:14px}.fbv .usage small{color:var(--mute,#6d6962);line-height:1.5}
  .fbv .usage.warn small{color:#c0392b;font-weight:600}.fbv .ubar{height:10px;border-radius:6px;background:rgba(0,0,0,.08);overflow:hidden}.fbv .ubar i{display:block;height:100%;border-radius:6px}
  .fbv .use{margin-left:4px}
  .fbv .top2{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
  .fbmsg{position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:var(--desk,#e7e3dc);padding:20px;font:16px/1.6 "IBM Plex Sans KR",system-ui,sans-serif;text-align:center;color:var(--ink,#1d1c1a)}
  .vgrp{display:flex;align-items:center;gap:2px;background:var(--chip,#efebe4);border-radius:10px;padding:2px}
  .vgrp button{height:38px;border:0;border-radius:8px;background:transparent;font:inherit;font-weight:600;font-size:13.5px;padding:0 10px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:inherit;cursor:pointer}
  .vgrp .mic.on{background:#16a34a;color:#fff}
  .vgrp .mic.muted{background:#e5483b;color:#fff}
  .vgrp .vs{font-size:12px;color:var(--mute,#6d6962);padding:0 6px;white-space:nowrap}
  .vgrp svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
  .backbtn{height:36px;border:1px solid var(--line,#dad5cc);border-radius:9px;background:var(--bar,#fff);font:inherit;font-size:13px;font-weight:600;padding:0 10px;color:inherit;cursor:pointer;white-space:nowrap}
  .vgrp .dot2{width:8px;height:8px;border-radius:50%;background:#b8b3aa;display:inline-block}
  .vgrp .dot2.ok{background:#4ade80}.vgrp .dot2.wait{background:#facc15}.vgrp .dot2.bad{background:#ef4444}
  .vgrp .hang{width:36px;padding:0;justify-content:center;font-size:18px}
  .vgrp [hidden]{display:none!important}
  @media(max-width:1320px){.vgrp .vs{display:none}#stxt{display:none}.peers .chip .r{display:none}.backbtn .lt{display:none}.top>.brand{display:none}.top .peers{display:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== undefined && v !== null) e.setAttribute(k, v); }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }
  function message(text) { document.body.append(el('div', { class: 'fbmsg' }, el('div', null, ...text.split('\n').map(t => el('p', null, t))))); }
  function randKey(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); const c = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...a].map(x => c[x % c.length]).join(''); }
  const nowTxt = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
  const isAnon = u => !u || u.isAnonymous;
  const errKo = e => {
    const c = (e && e.code) || '';
    return ({
      'auth/invalid-email': '이메일 형식이 올바르지 않아요.',
      'auth/missing-password': '비밀번호를 입력해 주세요.',
      'auth/weak-password': '비밀번호는 6자 이상이어야 해요.',
      'auth/email-already-in-use': '이미 가입된 이메일이에요. 로그인을 눌러 주세요.',
      'auth/invalid-credential': '이메일이나 비밀번호가 맞지 않아요.',
      'auth/wrong-password': '비밀번호가 맞지 않아요.',
      'auth/user-not-found': '가입되지 않은 이메일이에요. 계정 만들기를 눌러 주세요.',
      'auth/too-many-requests': '시도가 너무 많아요. 잠시 뒤 다시 해 주세요.',
      'auth/operation-not-allowed': 'Firebase에서 이 로그인 방식이 꺼져 있어요. 가이드의 "로그인 방식 켜기"를 확인해 주세요.',
      'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
      'PERMISSION_DENIED': '권한이 없어요. Firebase 규칙을 가이드대로 붙여넣었는지 확인해 주세요.'
    })[c] || ('오류가 났어요: ' + (c || (e && e.message) || '알 수 없음'));
  };

  if (!CFG.apiKey || !CFG.databaseURL || !CFG.projectId) {
    message('아직 Firebase 설정값이 비어 있어요.\nconfig.js 파일에 Firebase 설정값을 붙여넣어 주세요.\n(설정 가이드의 "설정값 붙여넣기" 단계)');
    return;
  }
  if (!window.firebase) { message('Firebase를 불러오지 못했어요.\n인터넷 연결을 확인하고 새로고침해 주세요.'); return; }

  firebase.initializeApp(CFG);
  const auth = firebase.auth(), rdb = firebase.database();

  function firstUser() { return new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }); }); }

  /* ======================= teacher: login + student list ======================= */
  async function landing() {
    const view = el('div', { class: 'fbv' }); document.body.append(view);
    const u = await firstUser();
    if (u && !isAnon(u)) dashboard(view, u); else loginForm(view);
  }
  function loginForm(view) {
    view.textContent = '';
    const email = el('input', { type: 'email', autocomplete: 'username', placeholder: 'teacher@example.com' });
    const pw = el('input', { type: 'password', autocomplete: 'current-password', placeholder: '6자 이상' });
    const err = el('div', { class: 'err', role: 'alert' });
    const go = async (create) => {
      err.textContent = '';
      try {
        if (auth.currentUser && auth.currentUser.isAnonymous) await auth.signOut();
        const cred = create ? await auth.createUserWithEmailAndPassword(email.value.trim(), pw.value) : await auth.signInWithEmailAndPassword(email.value.trim(), pw.value);
        dashboard(view, cred.user);
      } catch (e) { err.textContent = errKo(e); }
    };
    view.append(el('div', { class: 'wrap' },
      el('h1', null, '과외 칠판'), el('p', { class: 'lead' }, '선생님 로그인. 학생은 로그인 없이 전용 링크로 들어와요.'),
      el('form', { class: 'card2', onsubmit: e => { e.preventDefault(); go(false); } },
        el('label', null, '이메일'), email, el('label', null, '비밀번호'), pw, err,
        el('div', { class: 'row2', style: 'margin-top:14px' }, el('button', { class: 'b p', type: 'submit' }, '로그인'), el('button', { class: 'b', type: 'button', onclick: () => go(true) }, '처음이면 계정 만들기')))));
  }
  function dashboard(view, user) {
    view.textContent = '';
    const list = el('div', null, el('div', { class: 'empty' }, '불러오는 중…'));
    const nm = el('input', { placeholder: '학생 이름 (예: 김민수 고2 수학)', maxlength: '24' });
    const err = el('div', { class: 'err', role: 'alert' });
    const add = async () => {
      const name = nm.value.trim().slice(0, 24); if (!name) { err.textContent = '학생 이름을 입력해 주세요.'; return; }
      err.textContent = ''; const k = randKey(16), t = Date.now();
      try {
        await rdb.ref('classes/' + k + '/meta').set({ name, teacher: user.uid, createdAt: t });
        await rdb.ref('teachers/' + user.uid + '/classes/' + k).set({ name, createdAt: t });
        nm.value = '';
      } catch (e) { err.textContent = errKo(e); }
    };
    view.append(el('div', { class: 'wrap' },
      el('div', { class: 'top2' }, el('div', null, el('h1', null, '내 학생'), el('p', { class: 'lead' }, '학생마다 전용 링크가 있어요. 링크를 한 번 보내 주면 학생은 매번 그 링크로 들어와요.')),
        el('button', { class: 'b', onclick: async () => { await auth.signOut(); loginForm(view); } }, '로그아웃')),
      el('form', { class: 'card2', onsubmit: e => { e.preventDefault(); add(); } }, el('label', null, '학생 추가'), el('div', { class: 'row2' }, nm, el('button', { class: 'b p', type: 'submit' }, '추가')), err),
      el('div', { class: 'card2' }, list)));
    rdb.ref('teachers/' + user.uid + '/classes').on('value', s => {
      const rows = []; s.forEach(c => { const v = c.val() || {}; rows.push({ k: c.key, name: String(v.name || '학생').slice(0, 24), t: +v.createdAt || 0 }); });
      rows.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      list.textContent = '';
      if (!rows.length) { list.append(el('div', { class: 'empty' }, '아직 학생이 없어요. 위에서 학생을 추가해 주세요.')); return; }
      const total = el('div', { class: 'usage' }, '저장 공간 계산 중…'); list.append(total);
      const sizes = [];
      for (const r of rows) { const row = studentRow(r, user); list.append(row); sizes.push(classUsage(r.k).then(b => { const sm = row.querySelector('.use'); if (sm) sm.textContent = '· 약 ' + mb(b); return b; }, () => 0)); }
      Promise.all(sizes).then(a => { const b = a.reduce((x, y) => x + y, 0), pc = Math.min(100, b / (1024 * 1048576) * 100);
        total.textContent = ''; total.append(el('div', { class: 'ut' }, el('b', null, '저장 공간'), ' 약 ' + mb(b) + ' / 1GB (' + pc.toFixed(pc < 10 ? 1 : 0) + '%)'),
          el('div', { class: 'ubar' }, el('i', { style: 'width:' + Math.max(1, pc) + '%;background:' + (pc >= 80 ? '#d9534f' : pc >= 60 ? '#e0a030' : '#3a9a5b') })),
          el('small', null, pc >= 80 ? '거의 찼어요! 가득 차면 이번 달 동안 모든 수업이 멈춰요. 학생들이 기록을 PDF로 저장한 뒤 끝난 학생을 삭제해 주세요.' : '대략적인 값이에요. 정확한 값은 Firebase 콘솔 → Realtime Database → Usage에서 볼 수 있어요.'));
        if (pc >= 80) total.classList.add('warn');
        const cb = el('button', { class: 'b', type: 'button', style: 'align-self:flex-start;margin-top:4px' }, '안 쓰는 파일 정리');
        const cm = el('small', null, '수업 기록에서 지웠거나 올리다 실패한 PDF·사진을 지워요. 남아 있는 수업 기록과 지금 칠판에서 쓰는 파일은 지우지 않아요.');
        cb.onclick = async () => { cb.disabled = true; cb.textContent = '정리하는 중…';
          try { let n = 0, b = 0; for (const r of rows) { const o = await cleanClass(r.k, t => { cb.textContent = r.name + ' 정리 중… ' + t; }); n += o.n; b += o.b; }
            cm.textContent = n ? n + '개 파일, 약 ' + mb(b) + '를 정리했어요. Firebase 사용량 화면에는 몇 시간 늦게 반영될 수 있어요.' : '지울 파일이 없어요. 남은 용량은 지금 쓰고 있는 PDF와 수업 기록이에요.';
          } catch (e) { cm.textContent = '정리하지 못했어요: ' + errKo(e); }
          cb.disabled = false; cb.textContent = '안 쓰는 파일 정리'; };
        total.append(cb, cm); });
    }, e => { list.textContent = ''; list.append(el('div', { class: 'err' }, errKo(e))); });
  }
  const mb = b => b >= 1048576 * 100 ? Math.round(b / 1048576) + 'MB' : (b / 1048576).toFixed(1) + 'MB';
  /* delete files of a class that nothing points to any more (deleted lessons, failed uploads) */
  async function cleanClass(k, prog) {
    const user = auth.currentUser; if (!user) throw new Error('login');
    const tok = await user.getIdToken(), url = String(CFG.databaseURL || '').replace(/\/$/, '');
    const res = await fetch(url + '/classes/' + k + '/files.json?shallow=true&auth=' + encodeURIComponent(tok));
    if (!res.ok) throw new Error('list ' + res.status);
    const keys = Object.keys((await res.json()) || {}); if (!keys.length) return { n: 0, b: 0 };
    /* everything still referenced: all saved lessons (pages, PDFs, pictures) and this device's copy of the current board */
    const used = new Set(), scan = t => { const re = /fbfile:([a-z0-9]{8,40})/g; let m; while ((m = re.exec(t))) used.add(m[1]); };
    const dbs = await rdb.ref('classes/' + k + '/db').once('value');
    dbs.forEach(c => { if (c.key !== 'zfiles') scan(JSON.stringify(c.val())); });
    try { scan(localStorage.getItem('tb.' + k) || ''); } catch (e) { }
    let n = 0, b = 0, i = 0;
    for (const f of keys) { i++; prog && prog(i + '/' + keys.length); if (used.has(f)) continue;
      const m = (await rdb.ref('classes/' + k + '/files/' + f + '/m').once('value')).val();
      if (m && +m.t && Date.now() - m.t < (window.__cleanAge ?? 6 * 3600e3)) continue; /* just uploaded: maybe not saved in a lesson yet */
      await rdb.ref('classes/' + k + '/files/' + f).remove(); rdb.ref('classes/' + k + '/db/zfiles/' + f).remove().catch(() => { });
      n++; b += m ? (+m.size || 0) * 1.37 : 0; }
    return { n, b };
  }
  async function classUsage(k) {
    const [f, l] = await Promise.all([rdb.ref('classes/' + k + '/db/zfiles').once('value'), rdb.ref('classes/' + k + '/db/lessons').once('value')]);
    let b = 0;
    f.forEach(c => { try { b += (+JSON.parse(c.val().j).size || 0) * 1.37; } catch (e) { } });
    l.forEach(c => { try { const d = JSON.parse(c.val().j); b += +d.bytes > 0 ? +d.bytes * 1.15 : (+d.strokes || 0) * 450; } catch (e) { } });
    return b;
  }
  function studentRow(r, user) {
    const link = BASE + '#k=' + r.k;
    const linkIn = el('input', { class: 'link', value: link, readonly: '', 'aria-label': r.name + ' 학생 링크' });
    let arm = 0;
    const del = el('button', { class: 'b', type: 'button' }, '삭제');
    del.onclick = async () => {
      if (!arm) { del.classList.add('arm'); del.textContent = '정말 삭제?'; arm = setTimeout(() => { arm = 0; del.classList.remove('arm'); del.textContent = '삭제'; }, 3000); return; }
      clearTimeout(arm);
      try { await rdb.ref('classes/' + r.k).remove(); await rdb.ref('teachers/' + user.uid + '/classes/' + r.k).remove(); } catch (e) { alertRow(e); }
    };
    const copy = el('button', { class: 'b', type: 'button' }, '링크 복사');
    copy.onclick = async () => { try { await navigator.clipboard.writeText(link); copy.textContent = '복사됨'; } catch (e) { linkIn.select(); copy.textContent = '길게 눌러 복사'; } setTimeout(() => copy.textContent = '링크 복사', 2000); };
    const ren = el('button', { class: 'b', type: 'button' }, '이름 바꾸기');
    const nameB = el('b', null, r.name);
    ren.onclick = () => {
      const inp = el('input', { value: r.name, maxlength: '24', style: 'height:38px;font-size:15px' });
      const ok = el('button', { class: 'b', type: 'button' }, '저장');
      ok.onclick = async () => { const v = inp.value.trim().slice(0, 24); if (!v) return; try { await rdb.ref('classes/' + r.k + '/meta/name').set(v); await rdb.ref('teachers/' + user.uid + '/classes/' + r.k + '/name').set(v); } catch (e) { alertRow(e); } };
      nameB.replaceWith(el('div', { class: 'row2' }, inp, ok)); ren.remove();
    };
    const errB = el('div', { class: 'err' });
    function alertRow(e) { errB.textContent = errKo(e); }
    return el('div', { class: 'st' },
      el('div', { class: 'nm' }, nameB, el('small', null, nowTxt(r.t) + ' 추가', el('span', { class: 'use' }, '')), linkIn, errB),
      el('div', { class: 'row2' }, el('button', { class: 'b p', type: 'button', onclick: () => { location.href = link; location.reload(); } }, '수업 열기'), copy, ren, del));
  }

  /* ======================= classroom ======================= */
  async function classroom() {
    let u = await firstUser();
    try { if (!u) u = (await auth.signInAnonymously()).user; }
    catch (e) { message('입장하지 못했어요.\n' + errKo(e)); return; }
    let meta;
    try { const s = await rdb.ref('classes/' + KEY + '/meta').once('value'); meta = s.val(); }
    catch (e) { message('수업에 들어가지 못했어요.\n' + errKo(e)); return; }
    if (!meta) { message('없는 수업 링크예요.\n선생님에게 링크를 다시 받아 주세요.'); return; }
    const role = meta.teacher === u.uid ? 'teacher' : 'student';
    const LS = 'tb.' + KEY;
    try {
      const d = JSON.parse(localStorage.getItem(LS) || '{}') || {};
      const prevName = d.me && typeof d.me.nm === 'string' && d.me.nm ? d.me.nm : '';
      const nm = role === 'teacher' ? (prevName && d.me.role === 'teacher' ? prevName : ((u.email || '').split('@')[0] || '선생님').slice(0, 10) + ' 쌤') : (prevName && d.me.role === 'student' ? prevName : String(meta.name || '학생').split(' ')[0].slice(0, 12));
      d.me = { nm: nm.slice(0, 12), role };
      localStorage.setItem(LS, JSON.stringify(d));
    } catch (e) { }
    const roomP = makeRoom(KEY, u, role);
    window.claude = { use: async name => name === 'room' ? roomP : name === 'db' ? makeDb(KEY) : name === 'assets' ? makeAssets(KEY) : null };
    document.title = String(meta.name || '수업').slice(0, 24) + ' · 과외 칠판';
    if (typeof window.__app === 'function') window.__app();
    if (role === 'teacher') {
      const b = el('button', { class: 'backbtn', type: 'button', title: '학생 목록으로', onclick: () => { location.href = BASE; } }, '← ', el('span', { class: 'lt' }, '학생 '), '목록');
      const brand = document.querySelector('.brand'); if (brand) brand.after(b);
    }
    setupVoice(roomP, role);
    /* one window per device: a newer window of this class takes over, older ones go quiet (no duplicate name chips, no double voice) */
    try {
      const bc = new BroadcastChannel('classboard-' + KEY), me = Math.random().toString(36).slice(2);
      bc.postMessage({ t: 'new', id: me, role });
      bc.onmessage = ev => {
        const m = ev.data || {}; if (m.t !== 'new' || m.id === me || m.role !== role) return;
        try { rdb.goOffline(); } catch (e) { }
        const ov = el('div', { style: 'position:fixed;inset:0;z-index:9999;background:rgba(20,20,22,.72);display:grid;place-items:center' });
        const box = el('div', { style: 'background:#fff;color:#222;border-radius:16px;padding:28px 30px;max-width:340px;text-align:center;font:600 16px/1.5 system-ui,sans-serif' }, '이 수업이 다른 창에서 열렸어요.', el('br'), el('span', { style: 'font-weight:400;font-size:14px;color:#666' }, '이 창은 멈췄어요. 이 창에서 계속하려면 아래를 누르세요.'));
        const btn = el('button', { type: 'button', style: 'margin-top:16px;padding:10px 18px;border-radius:10px;border:0;background:#d94b3f;color:#fff;font:600 15px system-ui' }, '여기서 계속하기');
        btn.onclick = () => location.reload(); box.append(el('br'), btn); ov.append(box); document.body.append(ov); bc.close();
      };
    } catch (e) { }
  }

  /* ---------- room: presence + live events over Realtime Database ---------- */
  function makeRoom(k, user, role) {
    const base = rdb.ref('classes/' + k), cid = randKey(16);
    const liveRef = base.child('live'), myLive = liveRef.child(cid), evRef = base.child('ev');
    let pres = {}, conn = false, peersArr = Object.freeze([]), pending = 0, lastWrite = 0;
    const connH = [], peerH = [], topicH = new Map(), pjs = new Map(), prev = new Map();
    const writePres = () => { pending = 0; lastWrite = Date.now(); myLive.set({ p: JSON.stringify(pres), t: Date.now() }).catch(() => { }); };
    rdb.ref('.info/connected').on('value', s => {
      conn = !!s.val();
      if (conn) { myLive.onDisconnect().remove(); writePres(); }
      for (const h of connH) try { h(conn); } catch (e) { }
    });
    liveRef.on('value', s => {
      const v = s.val() || {}, next = new Map(), joined = [], updated = [];
      for (const [id, o] of Object.entries(v)) {
        const pj = o && typeof o.p === 'string' ? o.p : '{}';
        let peer = prev.get(id);
        if (!peer || pjs.get(id) !== pj) {
          let p = {}; try { p = JSON.parse(pj) || {}; } catch (e) { }
          const fresh = Object.freeze({ peer: id, by: null, isMe: id === cid, sameTab: id === cid, kind: 'viewer', guest: false, presence: Object.freeze(p), updatedAt: Date.now() });
          (peer ? updated : joined).push(fresh); peer = fresh; pjs.set(id, pj);
        }
        next.set(id, peer);
      }
      const left = [...prev.keys()].filter(id => !next.has(id)).map(id => prev.get(id));
      for (const p of left) pjs.delete(p.peer);
      prev.clear(); for (const [a, b] of next) prev.set(a, b);
      peersArr = Object.freeze([...next.values()]);
      const ch = { peers: peersArr, joined, left, updated };
      for (const h of peerH) try { h(ch); } catch (e) { }
    });
    let evCount = 0; const startKey = evRef.push().key;
    evRef.orderByKey().startAt(startKey).on('child_added', s => {
      evCount++; const v = s.val(); if (!v || typeof v.t !== 'string' || typeof v.d !== 'string') return;
      let d; try { d = JSON.parse(v.d); } catch (e) { return; }
      const msg = { topic: v.t, data: d, peer: String(v.f || ''), by: null, isMe: v.f === cid, sameTab: v.f === cid, kind: 'viewer', guest: false };
      for (const h of (topicH.get(v.t) || [])) try { h(msg); } catch (e) { }
    });
    // tidy old events (anyone can; cheap)
    const prune = () => evRef.orderByChild('ts').endAt(Date.now() - 120000).limitToFirst(400).once('value').then(s => { const up = {}; s.forEach(c => { up[c.key] = null; }); if (Object.keys(up).length) return evRef.update(up); }).catch(() => { });
    setTimeout(prune, 4000); setInterval(prune, 90000);
    window.addEventListener('pagehide', () => { try { myLive.remove(); } catch (e) { } });
    const api = {
      emit(topic, data) {
        if (!conn) return Promise.resolve();
        const r = evRef.push();
        r.set({ t: topic, d: JSON.stringify(data === undefined ? null : data), f: cid, ts: Date.now() }).catch(() => { });
        setTimeout(() => r.remove().catch(() => { }), 45000);
        return Promise.resolve();
      },
      on(topic, h) { if (!topicH.has(topic)) topicH.set(topic, []); topicH.get(topic).push(h); return () => { const a = topicH.get(topic) || []; const i = a.indexOf(h); if (i >= 0) a.splice(i, 1); }; },
      presence(patch) {
        for (const [a, b] of Object.entries(patch || {})) { if (b === null) delete pres[a]; else pres[a] = b; }
        // own copy right away
        const pj = JSON.stringify(pres); pjs.set(cid, pj);
        const me = Object.freeze({ peer: cid, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: Object.freeze(JSON.parse(pj)), updatedAt: Date.now() });
        prev.set(cid, me); peersArr = Object.freeze([...prev.values()]);
        if (!pending) { const wait = Math.max(0, 33 - (Date.now() - lastWrite)); pending = setTimeout(writePres, wait); }
        return Promise.resolve();
      },
      peers() { return peersArr; },
      onPeers(h) { peerH.push(h); setTimeout(() => h({ peers: peersArr, joined: peersArr, left: [], updated: [] }), 0); return () => { const i = peerH.indexOf(h); if (i >= 0) peerH.splice(i, 1); }; },
      connected() { return conn; },
      onConnection(h) { connH.push(h); setTimeout(() => h(conn), 0); return () => { const i = connH.indexOf(h); if (i >= 0) connH.splice(i, 1); }; },
      canSendToClaudeSession: async () => 'off',
      myId: cid,
      _dbg: () => ({ topics: [...topicH.keys()], conn, n: evCount })
    };
    window.__fbRoom = api;
    return api;
  }

  /* ---------- db: the small document-store subset the board uses ---------- */
  function makeDb(k) {
    const root = rdb.ref('classes/' + k + '/db');
    const enc = s => s.replace(/[.#$\[\]]/g, '_');
    const meta = { fromCache: false, hasPendingWrites: false };
    const wrapErr = e => { const err = { code: /permission/i.test(String(e && (e.code || e.message))) ? 'invalid_argument' : 'unavailable', message: String(e && e.message || e) }; throw err; };
    function split(path) { const s = path.split('/'); return { col: s.slice(0, -1).join('|'), id: s[s.length - 1] }; }
    function snap(id, v) { let data; if (v && typeof v.j === 'string') { try { data = JSON.parse(v.j); } catch (e) { } } return { id, exists: data !== undefined, data: () => data, metadata: meta }; }
    function doc(path) {
      const { col, id } = split(path), r = root.child(enc(col)).child(enc(id));
      return {
        id, path,
        get: () => r.once('value').then(s => snap(id, s.val()), wrapErr),
        set: d => r.set({ j: JSON.stringify(d), o: typeof d.savedAt === 'number' ? d.savedAt : 0 }).catch(wrapErr),
        update: d => r.once('value').then(s => { const cur = snap(id, s.val()); if (!cur.exists) throw { code: 'invalid_argument', message: 'missing' }; const m = Object.assign({}, cur.data(), d); return r.set({ j: JSON.stringify(m), o: typeof m.savedAt === 'number' ? m.savedAt : 0 }); }).catch(wrapErr),
        delete: () => r.remove().catch(wrapErr),
        collection: c => coll(path + '/' + c)
      };
    }
    function coll(path, ord, lim) {
      const r = root.child(enc(path.split('/').join('|')));
      const build = s => { let docs = []; s.forEach(c => { const d = snap(c.key, c.val()); if (d.exists) docs.push(d); });
        if (ord) docs.sort((a, b) => { const x = +a.data()[ord.f] || 0, y = +b.data()[ord.f] || 0; return ord.dir === 'desc' ? y - x : x - y; });
        if (lim) docs = docs.slice(0, lim); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta }; };
      return {
        path, doc: id => doc(path + '/' + (id || randKey(16))),
        orderBy: (f, dir) => coll(path, { f, dir }, lim), limit: n => coll(path, ord, n), where: () => coll(path, ord, lim),
        get: () => r.once('value').then(build, wrapErr),
        add: d => { const ref = doc(path + '/' + randKey(16)); return ref.set(d).then(() => ref); },
        onSnapshot(next, err) { const h = s => { try { next(build(s)); } catch (e) { } }; r.on('value', h, e => err && err({ code: 'unavailable', message: String(e) })); return () => r.off('value', h); }
      };
    }
    return { doc, collection: p => coll(p) };
  }

  /* ---------- assets: PDFs and photos stored in the Realtime Database itself (free plan, no Storage needed) ---------- */
  const FILE_LIMIT = 50 * 1024 * 1024, CH = 512 * 1024;
  window.FILE_LIMIT = FILE_LIMIT;
  window.FB_VER = 7;
  const fileCache = new Map(), urlCache = new Map();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function toB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function fromB64(t) { const s = atob(t || ''), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  /* files never change, so each device keeps a copy (IndexedDB) and downloads it only once: saves the free monthly download quota */
  let idbP = null;
  function idb() { if (!idbP) idbP = new Promise((res) => { try { const r = indexedDB.open('classboard-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } }); return idbP; }
  async function idbGet(k) { try { const d = await idb(); if (!d) return null; return await new Promise(res => { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } }
  async function idbPut(k, v) { try { const d = await idb(); if (d) d.transaction('f', 'readwrite').objectStore('f').put(v, k); } catch (e) { } }
  window.__fbFetchFile = url => {
    const fid = String(url).slice(7);
    if (!/^[a-z0-9]{8,40}$/.test(fid) || !KEY) return Promise.reject(new Error('bad file'));
    if (!fileCache.has(fid)) {
      const p = (async () => {
        const hit = await idbGet(fid); if (hit && hit.buf) return hit;
        const fr = rdb.ref('classes/' + KEY + '/files/' + fid);
        let m = null;
        for (let t = 0; t < 30 && !m; t++) { m = (await fr.child('m').once('value')).val(); if (!m) await sleep(700); }
        if (!m || !(m.n > 0)) throw new Error('missing file');
        const parts = await Promise.all(Array.from({ length: Math.min(200, m.n) }, (_, i) => (async () => { for (let t = 0; ; t++) { try { const v = (await fr.child('c/' + i).once('value')).val(); if (v == null) throw new Error('chunk'); return fromB64(v); } catch (e) { if (t >= 3) throw e; await sleep(800 * (t + 1)); } } })()));
        const all = new Uint8Array(parts.reduce((a, b) => a + b.length, 0)); let o = 0; for (const x of parts) { all.set(x, o); o += x.length; }
        const out = { buf: all.buffer, type: String(m.type || '') }; idbPut(fid, out); return out;
      })();
      p.catch(() => fileCache.delete(fid));
      fileCache.set(fid, p);
    }
    return fileCache.get(fid);
  };
  window.__fbFileURL = url => {
    if (!urlCache.has(url)) { const p = window.__fbFetchFile(url).then(r => URL.createObjectURL(new Blob([r.buf], { type: r.type }))); p.catch(() => urlCache.delete(url)); urlCache.set(url, p); }
    return urlCache.get(url);
  };
  window.__fbHasFile = async key => { try { if (!KEY || !/^[a-z0-9]{16,36}$/.test(key)) return null; const m = (await rdb.ref('classes/' + KEY + '/files/' + key + '/m').once('value')).val(); return m && m.n > 0 ? 'fbfile:' + key : null; } catch (e) { return null; } };
  function makeAssets(k) {
    const fref = rdb.ref('classes/' + k + '/files');
    return {
      async upload(blob, opt) {
        if (blob.size > FILE_LIMIT) throw new Error('too big');
        const key = opt && typeof opt.key === 'string' && /^[a-z0-9]{16,36}$/.test(opt.key) ? opt.key : '';
        if (key) { try { const ex = (await fref.child(key + '/m').once('value')).val(); if (ex && ex.n > 0) return { url: 'fbfile:' + key, sizeBytes: +ex.size || 0, contentType: ex.type || '', reused: true }; } catch (e) { } }
        const fid = key || Date.now().toString(36) + randKey(10), u8 = new Uint8Array(await blob.arrayBuffer()), n = Math.max(1, Math.ceil(u8.length / CH));
        const put = async i => { for (let t = 0; ; t++) { try { return await fref.child(fid + '/c/' + i).set(toB64(u8.subarray(i * CH, (i + 1) * CH))); } catch (e) { if (t >= 3) throw e; await sleep(800 * (t + 1)); } } };
        let nx = 0, done = 0; const prog = () => { if (n > 2 && window.__toast) window.__toast('PDF·사진 올리는 중… ' + Math.round(100 * done / n) + '%', 60000); }; prog();
        await Promise.all(Array.from({ length: Math.min(4, n) }, async () => { while (nx < n) { await put(nx++); done++; prog(); } }));
        await fref.child(fid + '/m').set({ type: blob.type || '', size: blob.size, n, t: Date.now() });
        rdb.ref('classes/' + k + '/db/zfiles/' + fid).set({ j: JSON.stringify({ size: blob.size, t: Date.now() }), o: Date.now() }).catch(() => { });
        fileCache.set(fid, Promise.resolve({ buf: u8.buffer, type: blob.type || '' }));
        idbPut(fid, { buf: u8.buffer, type: blob.type || '' });
        return { url: 'fbfile:' + fid, sizeBytes: blob.size, contentType: blob.type };
      },
      list: async () => ({ assets: [], usage: {} }),
      delete: async () => { }
    };
  }

  /* ======================= voice (mic only) ======================= */
  async function setupVoice(roomP, role) {
    const room = await roomP;
    if (!navigator.mediaDevices || !window.RTCPeerConnection) return;
    const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    const ic = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
    const micI = ic('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>');
    const offI = ic('<path d="M3 3l18 18"/><path d="M9 9v2a3 3 0 005 2.2M15 10V6a3 3 0 00-5.7-1.3"/><path d="M5 11a7 7 0 0011.3 5.5M19 11a7 7 0 01-.7 3"/><path d="M12 18v3"/>');
    const grp = el('div', { class: 'vgrp' });
    const mic = el('button', { class: 'mic', type: 'button' }); const hang = el('button', { class: 'hang', type: 'button', title: '음성 통화 끝내기', 'aria-label': '음성 통화 끝내기', hidden: '' }, '×');
    const vs = el('span', { class: 'vs' });
    const audio = el('audio', { autoplay: '', playsinline: '' }); audio.style.display = 'none';
    grp.append(mic, vs, hang, audio);
    const timer = document.getElementById('timerBox'); if (timer) timer.before(grp); else document.querySelector('.top').append(grp);
    let stream = null, on = false, muted = false, pc = null, pcPeer = null, pendIce = [], failT = 0;
    const myId = () => room.myId;
    const other = () => room.peers().find(p => !p.sameTab && p.presence && p.presence.voice);
    function render() {
      mic.className = 'mic' + (on ? (muted ? ' muted' : ' on') : '');
      const o = other(), stt = pc ? pc.connectionState : '';
      const status = !on ? '' : !o ? '상대 기다리는 중' : stt === 'connected' ? (o.presence.muted ? '연결됨 · 상대 음소거' : '연결됨') : stt === 'failed' ? '연결 실패' : '연결 중…';
      const cls = !on ? '' : stt === 'connected' ? 'ok' : stt === 'failed' ? 'bad' : 'wait';
      mic.innerHTML = (on && muted ? offI : micI) + '<span>' + (!on ? '음성' : muted ? '음소거' : '마이크') + '</span>' + (on ? '<i class="dot2 ' + cls + '"></i>' : '');
      mic.title = (!on ? '마이크로 음성 통화 시작' : (muted ? '눌러서 음소거 풀기' : '눌러서 음소거')) + (status ? ' · ' + status : '');
      mic.setAttribute('aria-label', mic.title);
      hang.hidden = !on;
      vs.textContent = status;
    }
    function closePc() { if (pc) { try { pc.close(); } catch (e) { } } pc = null; pcPeer = null; pendIce = []; clearTimeout(failT); audio.srcObject = null; }
    function makePc(peer) {
      closePc(); pcPeer = peer;
      pc = new RTCPeerConnection({ iceServers: ICE });
      for (const t of stream.getTracks()) pc.addTrack(t, stream);
      pc.onicecandidate = e => { if (e.candidate) room.emit('rtc', { to: peer, type: 'ice', c: e.candidate.toJSON() }); };
      pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => { vs.textContent = '화면을 한 번 눌러 소리 켜기'; document.addEventListener('pointerdown', () => audio.play().catch(() => { }), { once: true }); }); };
      pc.onconnectionstatechange = () => {
        render();
        if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) { clearTimeout(failT); failT = setTimeout(() => { if (pc && pc.connectionState !== 'connected') { const p = pcPeer; closePc(); if (on) connect(true); } }, 6000); }
        if (pc && pc.connectionState === 'failed') toastOnce('음성 연결이 잘 안 돼요. 계속 안 되면 구글 미트를 함께 써 주세요.');
      };
      return pc;
    }
    let toasted = false; function toastOnce(t) { if (toasted) return; toasted = true; const tt = document.getElementById('toast'); if (tt) { tt.textContent = t; tt.classList.add('on'); setTimeout(() => tt.classList.remove('on'), 5000); } }
    async function connect(force) {
      const o = other();
      if (!on || !o) { if (pc && (!o || o.peer !== pcPeer)) closePc(); render(); return; }
      if (pc && pcPeer === o.peer && !force) return;
      if (myId() < o.peer) { // I make the offer
        makePc(o.peer);
        try { const off = await pc.createOffer(); await pc.setLocalDescription(off); room.emit('rtc', { to: o.peer, type: 'offer', sdp: pc.localDescription.toJSON() }); } catch (e) { }
      } else if (force) { room.emit('rtc', { to: o.peer, type: 'again' }); }
      render();
    }
    room.on('rtc', async m => {
      if (m.sameTab || !m.data || m.data.to !== myId() || !on) return;
      const d = m.data;
      try {
        if (d.type === 'offer' && d.sdp) {
          makePc(m.peer); await pc.setRemoteDescription(d.sdp);
          for (const c of pendIce.splice(0)) await pc.addIceCandidate(c).catch(() => { });
          const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
          room.emit('rtc', { to: m.peer, type: 'answer', sdp: pc.localDescription.toJSON() });
        } else if (d.type === 'answer' && d.sdp && pc && m.peer === pcPeer) {
          await pc.setRemoteDescription(d.sdp);
          for (const c of pendIce.splice(0)) await pc.addIceCandidate(c).catch(() => { });
        } else if (d.type === 'ice' && d.c) {
          if (pc && m.peer === pcPeer && pc.remoteDescription) await pc.addIceCandidate(d.c).catch(() => { }); else pendIce.push(d.c);
        } else if (d.type === 'again') { connect(true); }
      } catch (e) { }
      render();
    });
    room.onPeers(() => connect(false));
    mic.onclick = async () => {
      if (!on) {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
        catch (e) { toasted = false; toastOnce('마이크를 쓸 수 없어요. 브라우저 설정에서 마이크 권한을 허용해 주세요.'); return; }
        on = true; muted = false; audio.play().catch(() => { });
        room.presence({ voice: true, muted: false }); render(); connect(false); return;
      }
      muted = !muted; for (const t of stream.getAudioTracks()) t.enabled = !muted; room.presence({ muted }); render();
    };
    const hangUp = () => { on = false; muted = false; closePc(); if (stream) for (const t of stream.getTracks()) t.stop(); stream = null; room.presence({ voice: null, muted: null }); render(); };
    hang.onclick = hangUp;
    /* leaving the lesson window (other app, other tab, screen locked, closing, back to the list) turns the mic off */
    let awayT = 0;
    document.addEventListener('visibilitychange', () => { clearTimeout(awayT); if (document.visibilityState === 'hidden' && on) awayT = setTimeout(() => { if (document.visibilityState === 'hidden' && on) { hangUp(); window.__micOffAway = true; } }, 1500);
      else if (document.visibilityState === 'visible' && window.__micOffAway) { window.__micOffAway = false; toasted = false; toastOnce('창을 벗어나서 마이크를 껐어요. 다시 말하려면 마이크를 눌러 주세요.'); } });
    addEventListener('pagehide', () => { if (on) hangUp(); });
    setInterval(render, 2000);
    render();
  }

  /* ---------- start ---------- */
  const start = () => { if (KEY) classroom(); else landing(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
