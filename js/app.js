import * as G from './engine.js';
import * as fx from './fx.js';
import { mountToys } from './toys.js';
import { pic } from './pics.js';
const { D, TEMPS, FOES, MODS, PERKS, EVENTS, ACH } = G;
const $ = s => document.querySelector(s), app = $('#app'), hud = $('#hud'), dlg = $('#card');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = x => Math.round(x * 100), KEY = 'kp.v1', ABC = 'ABCD';
const btn = (act, label, cls = '', extra = '') => `<button class="${cls}" data-a="${act}" ${extra}>${label}</button>`;
const topic = id => D.topics.find(t => t.id === id);
let view = 'home', Z = null, sortS = null, orderS = [], examDone = null, tick = 0, cloud = null, armed = '', H = null, pv = { id: '', st: 'list' }, ret = 'map';

/* ---------- 存檔：瀏覽器本機，線上版另外同步到自己的私人空間 ---------- */
function save() { G.S.ts = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(G.S)); } catch { } if (cloud) { clearTimeout(cloud.t); cloud.t = setTimeout(push, 2500); } }
async function push() { if (!cloud) return; if (cloud.busy) { cloud.t = setTimeout(push, 1500); return; } cloud.busy = true; try { await cloud.ref.set({ json: JSON.stringify(G.S), xp: G.S.xp }); } catch { } cloud.busy = false; }
async function connect(tries = 0) {
  try {
    if (!window.claude?.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
    const id = await user.id(); if (!id) return; const ref = db.collection('data/users/' + id).doc('save'), snap = await ref.get();
    if (snap.metadata?.fromCache) { if (tries < 5) setTimeout(connect, 6000, tries + 1); return; } // 還沒跟伺服器確認過，先不要寫入
    cloud = { ref }; const d = snap.exists ? snap.data() : null;
    if (d && d.xp > G.S.xp) { const o = JSON.parse(d.json); if (view === 'home' || (view === 'hello' && H?.st === 'lv')) { G.adopt(o); view = 'home'; render(); } else cloud.later = o; } else if (G.S.n) push();
  } catch { }
}

/* ---------- 共用片段 ---------- */
const meter = (v, max, cls = '') => `<i class="meter ${cls}"><b style="width:${Math.max(0, Math.min(100, v / max * 100))}%"></b></i>`;
const TYPE = { mcq: '選擇題', hunt: '找出錯的那句', sort: '左右分類', order: '排順序' };
const kind = it => it.sc ? '考場情境題' : TYPE[it.type];
const HOW = { hunt: '下面有一句是錯的，把它抓出來。', order: '依照順序點選。', sort: '八個項目，一個一個丟到左邊或右邊。對六個以上就算答對。' };
function drawHud() {
  const l = G.level(); hud.innerHTML = `<button class="brand" data-a="go:home">知識協定</button>
  <div class="lv"><span>Lv.${l.l}</span>${meter(l.xp, l.need)}<span class="dim">${G.rank(l.l)}</span></div>
  ${btn('sound', G.S.sound ? '音效 開' : '音效 關', 'quiet', `aria-pressed="${G.S.sound}"`)}`;
}
function temps(T, sub, lock = -1) {
  return `<div class="bet"><p>先選你有多確定，再點答案</p><div class="temps" role="radiogroup" aria-label="你有多確定">${TEMPS.map((t, i) => `<button role="radio" aria-checked="${i === T}" data-a="temp:${i}" class="t${i}" ${i === lock ? 'disabled' : ''}><b>${t.say}</b>${i === lock ? '<span>被封鎖了</span>' : `<span>答對${sub(i)[0]}</span><span>答錯${sub(i)[1]}</span>`}</button>`).join('')}</div></div>`;
}
const PAST = () => new Set(D.papers.map(p => p.r)).size;
const zero = t => `<p class="zero"><b>零</b><span>${t}</span></p>`;
// 課程和知識卡的展開區塊：記住玩家上次是打開還是收起來。d 考卷說法、k 考卷用詞、h 做法
const fold = o => `<details class="howto" data-o="${o}"${G.S.op?.[o] ? ' open' : ''}>`;
const howHtml = k => { const h = D.lessons[k].h; return h ? `${fold('h')}<summary>好奇它具體怎麼做？${h.toy ? '（可以動手玩）' : ''}</summary><h4>${esc(h.t)}</h4><ol class="how">${h.s.map((x, i) => `<li><b>${i + 1}</b><span>${esc(x)}</span></li>`).join('')}</ol>${h.toy ? `<div class="toy" data-toy="${h.toy}"></div>` : ''}<p class="dim">這段是給好奇的人看的，不用背。</p></details>` : ''; };
const termHtml = k => { const t = D.lessons[k].k; return t ? `${fold('k')}<summary>考卷還會出現這些詞</summary><dl>${t.map(([n, x]) => `<dt>${esc(n)}</dt><dd>${esc(x)}</dd>`).join('')}</dl></details>` : ''; };
const cardHtml = c => `<h3>${esc(c.n)}</h3><p class="en">${esc(c.en)}</p>${D.freq[c.id] ? `<p class="dim">最近 ${PAST()} 次官方考卷，一共考了 ${D.freq[c.id]} 題</p>` : ''}${pic(c.id)}<p class="plain">${esc(D.lessons[c.id].p)}</p><dl><dt>考卷上會這樣講</dt><dd>${esc(c.d)}</dd><dt>生活案例</dt><dd>${esc(c.x)}</dd><dt>容易搞混</dt><dd>${esc(c.w)}</dd></dl>${termHtml(c.id)}${howHtml(c.id)}`;

// 情境題把故事和「在問什麼」分開排
const stem = it => { const m = it.sc && it.q.match(/^(.*。」?)([^。]+)$/); return m ? `<p class="scene">${esc(m[1])}</p><h2 class="q">${esc(m[2])}</h2>` : `<h2 class="q">${esc(it.q)}</h2>`; };
const brief = it => it.q.length > 60 ? it.q.slice(0, 40) + '…' : it.q;
// 題目本體；res 有值時顯示對錯
function qBody(it, q, res, mid = '') {
  if (it.type === 'mcq') return `${stem(it)}${mid}<ol class="opts">${q.ord.map((o, i) => { const off = q.off.includes(o), c = res ? (o === 0 ? 'right' : o === res.val ? 'wrong' : 'mute') : off ? 'off' : ''; return `<li><button class="${c}" data-a="ans:${o}" ${res || off ? 'disabled' : ''}><b>${ABC[i]}</b><span>${esc(it.a[o])}${q.lie === o ? '<em class="lie">它說是這個</em>' : ''}</span></button></li>`; }).join('')}</ol>`;
  if (it.type === 'hunt') return `<h2 class="q">${HOW.hunt}</h2>${mid}<ol class="opts hunt">${it.s.map((s, i) => `<li><button class="${res ? (i === it.f ? 'right' : i === res.val ? 'wrong' : 'mute') : ''}" data-a="ans:${i}" ${res ? 'disabled' : ''}><b>${i + 1}</b><span>${esc(s)}</span></button></li>`).join('')}</ol>`;
  if (it.type === 'order') {
    if (res) return `<h2 class="q">${esc(it.q)}</h2><ol class="opts">${it.s.map((s, i) => `<li><button disabled class="${(res.seq || [])[i] === i ? 'right' : 'mute'}"><b>${i + 1}</b><span>${esc(s)}</span></button></li>`).join('')}</ol>`;
    return `<h2 class="q">${esc(it.q)}</h2><p class="dim">${HOW.order}</p>${mid}<ol class="opts">${q.ord.map(o => { const n = orderS.indexOf(o); return `<li><button class="${n >= 0 ? 'on' : ''}" data-a="ord:${o}"><b>${n >= 0 ? n + 1 : '·'}</b><span>${esc(it.s[o])}</span></button></li>`; }).join('')}</ol>`;
  }
  if (res) return `<h2 class="q">${esc(it.l)}，還是${esc(it.r)}？</h2><p>答對 ${res.val} / 8</p><ul class="sorted">${(res.log || []).map(x => `<li class="${x.ok ? '' : 'no'}"><span>${esc(x.s)}</span><b>${esc(x.side === 'L' ? it.l : it.r)}</b></li>`).join('')}</ul>`;
  if (!sortS) return `<h2 class="q">${esc(it.l)}，還是${esc(it.r)}？</h2><p class="dim">${HOW.sort}你有 60 秒，點按鈕或左右滑都可以。</p>${mid}${btn('sortgo', '開始', 'main')}`;
  const c = q.ord[sortS.i], s = it[c[0]][+c.slice(1)];
  return `<div class="sort"><div class="clock">${meter(sortS.left, 60)}</div><div class="dots">${q.ord.map((_, i) => `<i class="${i < sortS.log.length ? (sortS.log[i].ok ? 'y' : 'n') : i === sortS.i ? 'c' : ''}"></i>`).join('')}</div><p class="drop" id="drop">${esc(s)}</p><div class="two">${btn('side:L', '<small>←</small>' + esc(it.l), 'side')}${btn('side:R', esc(it.r) + '<small>→</small>', 'side')}</div></div>`;
}
const why = it => esc(it.type === 'sort' ? it.key : it.e);

/* ---------- 首頁 ---------- */
const VIEWS = {
  home() {
    const S = G.S, st = G.streakNow(), du = G.due().length, today = S.daily?.d === G.dayKey(), lit = Object.keys(S.l).length, n = G.nextCh(), r = S.run && S.run.phase !== 'over' ? S.run : null, story = r && r.story !== undefined;
    const acc = S.hist.length ? pct(S.hist.slice(-50).reduce((a, h) => a + h[1], 0) / Math.min(50, S.hist.length)) + '%' : '', ch = D.chapters[n];
    const cta = story ? btn('resume', `繼續第 ${r.story + 1} 章收容戰`, 'main') : S.les && !S.les.one ? btn('lesson', `繼續第 ${S.les.ch + 1} 章`, 'main') : S.goal === 'quiz' ? btn('go:bank', '開始刷題', 'main') : ch && !S.free ? btn('learn:' + n, S.lv || n ? `第 ${n + 1} 章：${ch.n}` : '從第一章開始', 'main') : btn('go:dive', '下潛', 'main');
    app.innerHTML = `<section class="hero"><canvas id="fx" aria-hidden="true"></canvas><div class="pitch"><p class="mp">MARGIN PROTOCOL</p><h1>知識協定</h1>
      <p class="lead">${S.goal === 'quiz' ? '範圍、難度、題數自己挑，答完馬上看解析。不會的觀念可以隨時從頭學。' : n > 0 || S.free || S.lv ? '研究所裡的 AI 概念失控了。學會一個，就收容一個。' : '你不用懂 AI。這裡有一台失憶的機器叫「零」，它也什麼都不懂。你們一起從頭學。'}</p>${cta}
      <p class="dim">iPAS AI 應用規劃師・初級</p>${btn('setup', '重新選擇程度和目標', 'quiet')}</div></section>
    <section class="wrap list">${(S.goal === 'quiz' ? (a => [a[1], a[0], ...a.slice(2)]) : a => a)([['story', '學習', '聽故事、猜猜看、教零，再打一場', `${G.chDone()} / ${D.chapters.length} 章`],
        ['bank', '刷題', '自己挑範圍和難度，馬上看解析', `做過 ${Object.keys(S.q).length} 題`],
        ['dive', '下潛', G.diveOpen() ? '七層隨機戰鬥，收集模組，打首領' : `學完第 ${G.DIVE_AT} 章開放，只考你學過的`, r && !story ? `第 ${r.floor + 1} 層進行中` : ''],
        ['daily', '每日研究', !G.dailyOpen() ? `學完第 ${G.DAILY_AT} 章開放` : today ? `今天拿了 ${+S.daily.score} 分，明天換新題` : '今天的 10 題，押把握拚高分', st ? `連續 ${st} 天` : ''],
        ['review', '錯題與急救', du ? '有題目到了該複習的時間' : '分辨最容易搞混的觀念', du ? `${du} 題待複習` : ''],
        ['map', '知識圖譜', '點亮節點，解鎖永久能力', `學了 ${lit} / ${D.concepts.length}`],
        ['exam', '模擬鑑定', '照正式考試的題數與時間', S.exams.length ? `最近 ${S.exams.at(-1).score} 分` : ''],
        ['paper', '考古題', '官方考卷配答案卡，自動算分', (a => a ? `最近 ${a.score} 分` : '')(Object.values(S.pp).filter(x => x.n).sort((a, b) => a.d < b.d ? 1 : -1)[0])],
        ['file', '研究檔案', '弱點分析、把握校準、成就', acc && `正確率 ${acc}`]]).map(([v, n, d, x]) => `<button class="row" data-a="go:${v}"><b>${n}</b><span>${d}</span><i>${x}</i></button>`).join('')}
    </section><footer class="wrap">MARGIN PROTOCOL 獨立學習作品。練習題皆為原創，考古題只提供官方考卷的連結。與 iPAS 主辦單位無關。</footer>`;
    fx.set('zero', 1);
  },

  /* ---------- 第一次進來：程度、目標、路線 ---------- */
  hello() {
    if (!$('#panel')) app.innerHTML = `<section class="fight"><div class="stage"><canvas id="fx" aria-hidden="true"></canvas><div id="foe"></div><div id="pop"></div></div><div id="panel"></div></section>`;
    $('.fight').className = 'fight lesson hello p-' + H.st; fx.set('zero', 1); $('#foe').innerHTML = '';
    const opt = (act, a) => `<ul class="lines draft">${a.map(([v, n, d]) => `<li><button data-a="${act}:${v}"><b>${n}</b><span>${d}</span></button></li>`).join('')}</ul>`;
    $('#panel').innerHTML = ({
      lv: () => `<p class="story">「嗨，我是零。先讓我認識你一下。」</p><h2 class="step">你對 AI 有多熟？</h2>${opt('lv', [[0, '初學者', '幾乎沒碰過，專有名詞都看不懂。'], [1, '有點認識', '用過 ChatGPT，聽過一些名詞，但說不清楚。'], [2, '有基礎', '上過課或念過教材，想補弱點。']])}`,
      goal: () => `<h2 class="step">今天想做什麼？</h2>${opt('goal', [['learn', '我要學習', ['從零開始，一次一個觀念，用故事和大白話講。', '先做 12 題小測驗，只學你還不會的。', '先做 12 題進階小測驗，找出要補的地方。'][H.lv]], ['quiz', '我要刷題', '直接做選擇題，範圍和難度自己挑，答完馬上看解析。']])}${btn('hback', '上一步', 'quiet')}`,
      test: () => { const q = H.qs[H.i], it = D.items[q.id]; return `<div class="qh"><span class="mp">小測驗</span><span>${H.i + 1} / ${H.qs.length}</span></div>${meter(H.i, H.qs.length)}${H.i ? '' : zero('每題代表一個章節。不會就按「我不知道」，不要用猜的，這樣我才知道要教你什麼。不計分，也不會進錯題本。')}<h2 class="q">${esc(it.q)}</h2><ol class="opts">${q.ord.map((o, i) => `<li><button data-a="pt:${o}"><b>${ABC[i]}</b><span>${esc(it.a[o])}</span></button></li>`).join('')}</ol>${btn('pt:-1', '我不知道', 'ghost')}`; },
      plan: () => { const S = G.S, n = G.nextCh(), todo = D.chapters.map((c, i) => [c, i]).filter(([, i]) => !S.ch[i]);
        const L = S.goal === 'quiz' ? ['挑範圍、難度和題數。' + (S.lv ? '' : '我先幫你選了基礎題。'), '答完馬上看為什麼。答錯會自動收進錯題本，隔幾天再考你一次。', '有看不懂的觀念，點「看知識卡」；結束後可以從頭學它。']
          : ['我會講一個生活情境，你憑直覺猜，猜錯沒關係。', '聽懂之後換你教我，再用學會的東西打一場小戰鬥。', '一章大約五個觀念。學完三章，會開放可以一直重玩的「下潛」。'];
        const base = todo.filter(([c]) => !c.adv), adv = todo.length - base.length;
        return `<h2 class="step">${S.goal === 'quiz' ? '刷題這樣玩' : H.qs ? (base.length ? `你已經會 ${H.qs.length - base.length} 章，<br>還有 ${base.length} 章要學` : `前 ${H.qs.length} 章你都會了`) : '學習這樣玩'}</h2><ol class="how">${L.map((x, i) => `<li><b>${i + 1}</b><span>${x}</span></li>`).join('')}</ol>${H.qs && base.length ? `<p class="dim">建議順序：${base.map(([c, i]) => `${i + 1}. ${c.n}`).join('、')}${adv ? `，最後是「考場篇」${adv} 章` : ''}。</p>` : H.qs && adv ? `<p class="dim">接下來是「考場篇」${adv} 章，專門講官方考卷愛考、前面還沒教到的觀念。</p>` : ''}<p class="acts">${S.goal === 'quiz' ? btn('go:bank', '去挑題目', 'main') : n >= 0 ? btn('learn:' + n, `開始第 ${n + 1} 章：${D.chapters[n].n}`, 'main') : btn('go:dive', '去下潛', 'main')}${btn('go:home', '先看首頁', 'ghost')}</p>`; },
    })[H.st]();
  },
  bank() {
    fx.mount(null); const S = G.S, b = S.bank, n = G.bankItems().length, take = Math.min(b.n, n);
    const seg = (k, t, a) => `<div class="seg"><h3>${t}</h3><div role="radiogroup" aria-label="${t}">${a.map(([v, x]) => `<button role="radio" aria-checked="${b[k] === v}" data-a="bk:${k}:${v}">${x}</button>`).join('')}</div></div>`;
    app.innerHTML = `<section class="wrap page"><h1>刷題</h1><p class="lead">原創選擇題，答完馬上看解析。答錯會自動收進錯題本。</p>
    ${seg('t', '範圍', [['all', '全部'], ...D.module.subjects.map((s, i) => [s.id, `科目${'一二'[i]}`]), ...D.topics.map(t => [t.id, t.n])])}${seg('d', '難度', [[0, '全部'], [1, '基礎'], [2, '進階'], [3, '考場情境']])}${seg('f', '題目', [['all', '全部'], ['new', '沒做過的'], ['wrong', '我的錯題']])}${seg('n', '題數', [[10, '10 題'], [20, '20 題'], [50, '50 題']])}
    <p class="acts">${btn('bankgo', n ? `開始，${take} 題` : '這個範圍沒有題目', 'main', n ? '' : 'disabled')}</p><p class="dim">${n ? `符合條件的有 ${n} 題。` : '換一個範圍、難度或題目類型看看。'}${b.d === 3 ? '考場情境是照官方考卷的出題方式寫的長題，每一題都是一個工作現場。' : ''}想練正式考試的節奏，可以去<button class="link" data-a="go:exam">模擬鑑定</button>。</p></section>`;
  },

  /* ---------- 主線 ---------- */
  story() {
    fx.mount(null); const S = G.S;
    app.innerHTML = `<section class="wrap page"><h1>學習</h1><p class="lead">${S.lv ? '小測驗答對的章節已經標成完成，想複習還是可以點進去。' : ''}每章大約五個觀念。先猜，再聽懂，然後換你教零，最後用剛學會的東西打一場。沒教過的不會考你。</p>
    ${[0, 1].map(adv => { const li = D.chapters.map((c, i) => { if (!!c.adv !== !!adv) return ''; const o = G.chOpen(i), n = c.c.filter(G.learned).length; return `<li><button data-a="learn:${i}" ${o ? '' : 'disabled'}><b><em>${i + 1}</em>${c.n}</b><span>${c.c.map(k => D.byId[k].n).join('、')}</span><i>${S.ch[i] ? '已完成' : S.les?.ch === i ? '進行中' : o ? (n ? `學了 ${n} / ${c.c.length}` : '開始') : '未開放'}</i></button></li>`; }).join(''); return li && `${adv ? '<h2 class="sub">考場篇</h2><p class="adv">最近的官方考卷愛考，但前面還沒教到的觀念。學完上面的章節再來，會輕鬆很多。</p>' : ''}<ul class="lines chs">${li}</ul>`; }).join('')}
    <p class="dim">${S.free ? '目前全部題目都已開放，包括還沒學過的。' : '已經有 AI 基礎的話，可以直接開放所有章節、下潛和題目。'}</p><p class="acts">${btn('free', S.free ? '改回只考我學過的' : '我有基礎，全部開放', 'ghost')}</p></section>`;
  },
  lesson() {
    if (!$('#panel')) app.innerHTML = `<section class="fight"><div class="stage"><canvas id="fx" aria-hidden="true"></canvas><div id="foe"></div><div id="pop"></div></div><div id="panel"></div></section>`;
    const L = G.S.les, C = L.one ? null : D.chapters[L.ch], c = D.byId[L.id], T = D.lessons[L.id], total = C ? C.c.length * 2 : 1;
    const step = !C ? 0 : L.st === 'open' ? 0 : L.st === 'ask' ? L.i : L.st === 'told' ? L.i + 1 : L.st === 'ready' ? total : total - L.queue.length;
    $('.fight').className = 'fight lesson p-' + L.st; fx.set('zero', 1);
    $('#foe').innerHTML = `<div class="top"><div><h2>${C ? C.n : c.n}</h2><p class="en">${C ? `第 ${L.ch + 1} 章` : '單獨練習'}</p></div></div>${C ? meter(step, total) : ''}`;
    $('#panel').innerHTML = ({
      open: () => `<p class="story">${esc(C.open)}</p>${btn('lnext', '開始', 'main')}`,
      ask: () => `<p class="story">${esc(T.s)}</p><p class="dim">憑直覺猜就好，猜錯不扣分。</p><ol class="opts">${L.ord.map((o, i) => `<li><button data-a="guess:${o}"><b>${ABC[i]}</b><span>${esc(T.a[o][0])}</span></button></li>`).join('')}</ol>`,
      told: () => `<p class="picked">你說：${esc(T.a[L.pick][0])}</p><p class="story">${esc(T.a[L.pick][1])}</p><div class="reveal"><p class="dim">這件事有名字，叫做</p><h1>${esc(c.n)}</h1><p class="en">${esc(c.en)}</p></div>${pic(c.id)}<p class="plain">${esc(T.p)}</p>${T.m ? `<dl><dt>順便記住</dt><dd>${esc(T.m)}</dd></dl>` : ''}<div>${fold('d')}<summary>同一件事，考卷上會這樣講</summary><p class="dim">考卷的句子比較硬，意思和上面一樣。看過、認得就好，不用背。</p><p>${esc(c.d)}</p></details>${termHtml(c.id)}${howHtml(c.id)}</div><p class="acts">${btn('lnext', !C ? '學會了' : L.i + 1 < C.c.length ? '下一個' : '換我教零', 'main')}</p>`,
      recall: () => `<h2 class="step">換你教零</h2><p class="story">零拿著一張紙條問你：「${esc(c.x)}」這是在說哪一個？</p><ol class="opts">${L.opts.map((o, i) => `<li><button data-a="teach:${o}"><b>${ABC[i]}</b><span>${esc(D.byId[o].n)}</span></button></li>`).join('')}</ol>`,
      recalled: () => `<div class="ver ${L.ok ? 'ok' : 'no'}"><b>${L.ok ? '零聽懂了' : `零歪著頭，好像不是「${esc(D.byId[L.pick].n)}」`}</b><p>${L.ok ? '' : `這是「${esc(c.n)}」。`}${esc(T.p)}</p></div>${pic(c.id)}${L.ok ? '' : '<p class="dim">等一下它會再問你一次。</p>'}<p class="acts">${btn('lnext', '繼續', 'main')}</p>`,
      ready: () => `<h2 class="step">${FOES[C.foe].n}出現了</h2><p class="story">${G.S.tut < 4 ? '你剛學會的東西，就是你的武器。它會出題，答對就打中它，把它的血扣完就贏了。不用記規則，我會在旁邊跟你說。' : '用剛學會的東西打敗它。'}</p>${G.S.tut < 4 ? '' : `<p class="tip">${FOES[C.foe].rule}</p>`}<p class="dim">這場只考教過的。</p><p class="acts">${btn('sfight:' + L.ch, '開始戰鬥', 'main')}</p>`,
    })[L.st]();
  },
  dive() {
    fx.mount(null); const S = G.S, r = S.run && S.run.story === undefined && S.run.phase !== 'over' ? S.run : S.park;
    app.innerHTML = `<section class="wrap page"><h1>下潛</h1><p class="lead">七層隨機戰鬥，每贏一場選一個模組，最底層是首領。一趟約 25 題，${S.free ? '目前會考全部範圍。' : '只考你在主線學過的觀念。'}</p>
    ${!G.diveOpen() && !r ? `<p>學完主線第 ${G.DIVE_AT} 章就會開放，你已經完成 ${G.chDone()} 章。</p>${btn('go:story', '去學習', 'main')}` : r ? `<p class="acts">${S.run?.story !== undefined ? '<span class="dim">先打完或放棄主線的收容戰，就能回到這趟下潛。</span>' + btn('resume', '回收容戰', 'main') : btn('resume', `繼續下潛，第 ${r.floor + 1} 層`, 'main') + btn('quit', armed === 'quit' ? '再按一次，放棄這趟' : '放棄這趟', 'ghost')}</p>` : `<ul class="lines draft">${Array.from({ length: S.depth }, (_, i) => S.depth - i).map(d => `<li><button data-a="dive:${d}"><b>深度 ${d}</b><span>${d === 1 ? '標準難度。' : `異常體更耐打，也更痛。`}${d >= 3 ? '首領是模型崩潰。' : ''}</span></button></li>`).join('')}</ul>`}</section>`;
  },

  /* ---------- 下潛 ---------- */
  run() {
    if (!$('#panel')) app.innerHTML = `<section class="fight"><div class="stage"><canvas id="fx" aria-hidden="true"></canvas><div id="foe"></div><div id="pop"></div></div><div id="panel"></div></section>`;
    const r = G.S.run; if (r.story !== undefined && r.phase === 'hand') G.choose(0);
    const f = r.foe, F = FOES[f.id], inFight = ['hand', 'ask', 'result'].includes(r.phase), hidden = f.rule === 'blackbox' && f.hp > 0;
    $('.fight').className = 'fight p-' + r.phase;
    fx.set(inFight ? (f.id === 'collapse' && f.turn % 4 > 1 ? f.rule : f.id) : 'core', inFight ? f.hp / f.max : 1); if (r.story !== undefined && !inFight) fx.set('zero', 1);
    $('#foe').innerHTML = inFight ? `<div class="top"><div><h2>${F.n}</h2><p class="en">${F.en}${f.tier ? (f.tier === 2 ? '・首領' : '・菁英') : ''}</p></div><p class="hp">${hidden ? '<small>血量</small> ？' : `<small>血量</small> ${f.hp}<small> / ${f.max}</small>`}</p></div>${hidden ? '<i class="meter unk"></i>' : meter(f.hp, f.max, 'foe')}<p class="say">「${esc(f.line)}」</p><p class="rule">${G.S.tut < 2 ? '' : FOES[f.rule].rule}</p>` : r.story !== undefined ? '' : `<div class="top"><div><h2>第 ${r.floor + 1} 層</h2><p class="en">深度 ${r.depth}</p></div></div>`;
    const me = `<div class="me"><span class="hpn">你的血量 <b>${r.hp}</b> / ${r.max}</span>${meter(r.hp, r.max, r.hp / r.max < .3 ? 'low' : '')}${r.story !== undefined ? '' : `<span>Token <b>${r.tok}</b></span>`}${r.combo > 1 ? `<span>連對 <b>${r.combo}</b></span>` : ''}</div>`;
    const mods = r.mods.length ? `<details class="mods"><summary>模組 ${r.mods.length}</summary><ul>${r.mods.map(m => `<li><b>${MODS[m].n}</b>${MODS[m].eff}</li>`).join('')}</ul></details>` : '';
    const track = `<ol class="track" aria-label="進度">${Array.from({ length: G.FLOORS }, (_, i) => `<li class="${i < r.floor ? 'done' : i === r.floor ? 'now' : ''} ${i === 6 ? 'boss' : i === 3 ? 'elite' : ''}"></li>`).join('')}</ol>`;
    $('#panel').innerHTML = (r.phase === 'over' ? '' : me) + PHASE[r.phase](r) + (r.phase === 'over' || r.phase === 'ask' || r.story !== undefined ? '' : track + mods);
  },

  map() {
    fx.mount(null);
    app.innerHTML = `<section class="wrap page"><h1>知識圖譜</h1><p class="lead">答對會點亮節點，最多三級；答錯會退一級。點還沒學過的節點，可以直接從頭學。每個主題掌握度到 ${pct(G.PERK_AT)}%，下潛時就多一項永久能力。</p>
    ${D.module.subjects.map((s, i) => `<h2 class="sub"><span>科目${'一二'[i]}</span>${s.n}</h2>${D.topics.filter(t => t.s === s.id).map(t => { const m = G.topicMastery(t.id); return `<div class="branch"><div class="bh"><h3>${t.n}</h3><span class="${G.perk(t.id) ? 'got' : 'dim'}">${PERKS[t.id]}${G.perk(t.id) ? '，已解鎖' : ''}</span><span class="n">${pct(m)}%</span>${G.topicItems(t.id).length ? btn('prac:' + t.id, '練習', 'quiet') : ''}</div>${meter(m, 1)}<ul class="nodes">${D.concepts.filter(c => c.t === t.id).map(c => `<li><button class="m${G.mastery(c.id)}" data-a="card:${c.id}"><i aria-hidden="true"></i>${esc(c.n)}<span class="sr">，等級 ${G.mastery(c.id)}</span></button></li>`).join('')}</ul></div>`; }).join('')}`).join('')}</section>`;
  },

  review() {
    fx.mount(null); const du = G.due(), all = Object.keys(G.S.e);
    app.innerHTML = `<section class="wrap page"><h1>錯題與急救</h1>
    <h2 class="sub">錯題複習</h2><p>${du.length ? `有 ${du.length} 題到了該複習的時間。答對後會隔 1、3、7 天再出現，全部通過就從錯題本畢業。` : all.length ? `今天沒有到期的錯題，還有 ${all.length} 題排在之後。` : '還沒有錯題。去下潛撞幾次牆吧，錯過的題之後答對，傷害會加倍。'}</p>
    ${du.length ? btn('due', `複習 ${Math.min(10, du.length)} 題`, 'main') : ''}
    ${all.length ? `<details><summary>錯題清單（${all.length}）</summary><ul class="lines">${all.map(id => { const it = D.items[id]; return `<li><button data-a="card:${it.k}"><span>${esc((it.q && brief(it)) || (it.type === 'sort' ? it.l + '，還是' + it.r + '？' : '抓幻覺：' + D.byId[it.k].n))}</span><i>錯 ${G.S.e[id].w} 次</i></button></li>`; }).join('')}</ul></details>` : ''}
    <h2 class="sub">考前急救室</h2><p>${D.sorts.length} 組最常搞混的觀念，60 秒左右分類。</p>
    <ul class="lines">${D.sorts.map(s => `<li><button data-a="drill:${s.id}"><b>${esc(s.l)}<em>或</em>${esc(s.r)}</b><span>${esc(s.key)}</span></button></li>`).join('')}</ul></section>`;
  },

  exam() {
    fx.mount(null); const x = G.S.exam, ex = D.module.exam;
    if (x) return examView(x); if (examDone) return examResult(examDone);
    app.innerHTML = `<section class="wrap page"><h1>模擬鑑定</h1><p class="lead">正式考試每科 ${ex.count} 題單選、${ex.minutes} 分鐘，${ex.pass} 分及格。同時報考兩科時，平均要達 ${ex.pass} 分，而且每科不低於 ${ex.floor} 分。</p>
    ${D.module.subjects.map((s, i) => `<div class="branch"><div class="bh"><h3>科目${'一二'[i]}　${s.n}</h3></div><p class="acts">${btn(`exam:${s.id}:1`, `正式場 ${ex.count} 題`, 'main')}${btn(`exam:${s.id}:0`, '快速場 20 題', 'ghost')}</p></div>`).join('')}
    <p class="dim">大約六成是考場情境題，各主題的比例照最近 ${PAST()} 次官方考卷，沒做過的題目會先出現。想寫真正考過的題目，去<button class="link" data-a="go:paper">考古題</button>。</p>
    ${G.S.exams.length ? `<h2 class="sub">紀錄</h2><ul class="lines flat">${[...G.S.exams].reverse().map(e => `<li><span>${esc(e.d)}　${topicSubj(e.s)}　${e.full ? '正式場' : '快速場'}</span><i>${e.score} 分</i></li>`).join('')}</ul>` : ''}</section>`;
  },

  paper() { fx.mount(null); const p = G.paper(pv.id), x = p && G.S.pp[p.id]; if (!p || (pv.st === 'sheet' && !x?.a) || (pv.st === 'done' && !x?.last)) pv.st = p ? 'intro' : 'list'; app.innerHTML = PAPER[pv.st](p, x); },

  file() {
    fx.mount(null); const S = G.S, ts = [...D.topics].map(t => { const h = S.hist.filter(x => x[0] === t.id); return { ...t, n0: h.length, a: h.length ? h.reduce((a, x) => a + x[1], 0) / h.length : null, m: G.topicMastery(t.id) }; }), weak = ts.filter(t => t.n0 >= 3).sort((a, b) => a.a - b.a)[0];
    const cal = S.cal.map(([a, b]) => a + b ? pct(a / (a + b)) : null), over = cal[2] !== null && S.cal[2][0] + S.cal[2][1] >= 5 && cal[2] < 75;
    app.innerHTML = `<section class="wrap page"><h1>研究檔案</h1><p class="lead">${S.n ? `已完成 ${S.n} 題，答對 ${S.ok} 題，訂正 ${S.fixed} 題。${weak ? `目前最該補的是「${weak.n}」，近期正確率 ${pct(weak.a)}%。` : ''}` : '還沒有紀錄。先下潛一趟，這裡就會長出你的分析。'}</p>
    ${weak ? btn('prac:' + weak.id, `練「${weak.n}」`, 'main') : ''}
    <h2 class="sub">近期正確率</h2><ul class="bars">${ts.map(t => `<li><span>${t.n}</span>${meter(t.a || 0, 1)}<b>${t.a === null ? '未作答' : pct(t.a) + '%'}</b></li>`).join('')}</ul>
    <h2 class="sub">把握校準</h2><p>${over ? '你說「很確定」的時候，其實常常會錯。考試時這種題最值得回頭檢查。' : '你的把握準不準？理想狀況是越確定，正確率越高。'}</p><ul class="bars">${TEMPS.map((t, i) => `<li><span>${t.say}</span>${meter(cal[i] || 0, 100)}<b>${cal[i] === null ? '未使用' : cal[i] + '%'}</b></li>`).join('')}</ul>
    <h2 class="sub">成就</h2><ul class="ach">${Object.entries(ACH).map(([k, [n, d, h]]) => `<li class="${S.ach[k] ? 'got' : ''}"><b>${h && !S.ach[k] ? '？？？' : n}</b><span>${h && !S.ach[k] ? '隱藏成就' : d}</span></li>`).join('')}</ul>
    <h2 class="sub">收容紀錄</h2><ul class="lines flat">${Object.entries(FOES).map(([k, f]) => `<li><span>${S.foes[k] ? `<b>${f.n}</b>　取材自「${D.byId[f.k].n}」` : '未知異常體'}</span><i>${S.foes[k] ? `收容 ${+S.foes[k]} 次` : ''}</i></li>`).join('')}</ul>
    <h2 class="sub">官方資料</h2><p>考試規定和範圍以官方公告為準。</p><ul class="lines">${D.module.links.map(l => `<li><a href="${l.u}" target="_blank" rel="noopener">${l.n}</a></li>`).join('')}</ul>
    <h2 class="sub">備份進度</h2><p>玩到哪裡會自動存在這個瀏覽器。換手機、換瀏覽器，或改從主畫面圖示開啟時，把進度碼複製過去貼上。</p><label for="code" class="sr">進度碼</label><textarea id="code" rows="3" placeholder="在這裡貼上進度碼"></textarea><p class="acts">${btn('export', '產生並複製進度碼', 'ghost')}${btn('import', '讀取進度碼', 'ghost')}</p></section>`;
  },

  quiz() {
    fx.mount(null); const it = D.items[Z.ids[Z.i]];
    if (Z.phase === 'done') { app.innerHTML = `<section class="wrap page end"><p class="mp">${Z.title}</p><h1>${Z.daily ? `${Z.score} 分` : `答對 ${Z.ok} / ${Z.ids.length}`}</h1><p class="lead">${Z.daily ? dailySay() : Z.ok === Z.ids.length ? '全對。這幾個節點現在很亮。' : '答錯的已經收進錯題本，下潛時再遇到，答對傷害加倍。'}</p><p class="marks" aria-hidden="true">${Z.log.map(x => `<i class="${x ? 'y' : 'n'}"></i>`).join('')}</p>${Z.log.includes(false) ? `<h2 class="sub">這次答錯的觀念</h2><ul class="nodes">${[...new Set(Z.ids.filter((_, i) => !Z.log[i]).map(id => D.items[id].k))].map(k => `<li><button class="m${G.mastery(k)}" data-a="card:${k}"><i></i>${esc(D.byId[k].n)}</button></li>`).join('')}</ul>` : ''}<p class="acts">${btn('go:' + (Z.back === 'home' ? 'story' : Z.back), Z.back === 'home' ? '去學習' : '返回', 'main')}${btn('go:home', '回首頁', 'ghost')}</p></section>`; return; }
    const mid = `${Z.daily && Z.phase === 'ask' && !sortS ? temps(Z.T, i => [['＋5 分', '不扣分'], ['＋10 分', '扣 5 分'], ['＋20 分', '扣 20 分']][i]) : ''}`;
    app.innerHTML = `<section class="wrap page quiz"><div class="qh"><span class="mp">${Z.title}</span><span>${Z.i + 1} / ${Z.ids.length}${Z.daily ? `　${Z.score} 分` : ''}</span></div>${meter(Z.i, Z.ids.length)}
    ${it.sc && Z.phase === 'ask' && !Object.keys(G.S.q).some(id => D.items[id]?.sc) ? zero('這種長題是照官方考卷的樣子寫的。先看最後一句在問什麼，再回頭找線索，會快很多。') : ''}<p class="tag">${topic(it.t).n}・${kind(it)}</p>
    ${qBody(it, Z.q, Z.phase === 'result' ? Z.res : null, mid)}
    ${Z.phase === 'result' ? verdict(it, Z.res) + (Z.res.ok ? '' : pic(it.k)) + `<p class="acts">${btn('qnext', Z.i + 1 < Z.ids.length ? '下一題' : '看結果', 'main')}${btn('card:' + it.k, '看知識卡', 'ghost')}</p>` : ''}</section>`;
  },
};
const topicSubj = s => D.module.subjects.find(x => x.id === s).n;
const verdict = (it, res, extra = '') => `<div class="ver ${res.ok ? 'ok' : 'no'}"><b>${res.ok ? '答對了' : '答錯了'}${extra}</b><p>${why(it)}</p></div>`;
const dailySay = () => Z.score >= 130 ? '又準又敢押，這就是校準良好的模型。' : Z.score >= 70 ? '穩定輸出。試著分清楚「我知道」和「我覺得我知道」。' : '今天的損失有點大，但有損失才有梯度。明天再來。';

/* ---------- 下潛各階段 ---------- */
const PHASE = {
  hand(r) {
    return `<h2 class="step">挑一題來答</h2>${G.S.dv >= 3 ? '' : zero('下潛可以自己挑題目。右邊的數字是答對時它會扣多少血，越難的題扣越多。上面的 Token 可以用來翻卡，或刪掉錯的選項。')}<ul class="hand">${r.hand.map((h, i) => { const it = D.items[h.id], hide = r.foe.rule === 'blackbox'; return `<li><button data-a="choose:${i}" class="${h.echo ? 'echo' : ''}"><small>${hide ? '不給看' : topic(it.t).n}</small><b>${hide ? '？？？' : it.sc ? '情境題' : TYPE[it.type]}</b><span>${h.echo ? '你之前錯過，傷害加倍' : hide ? '選了才知道' : '難度 ' + '●'.repeat(it.d) + '○'.repeat(3 - it.d)}</span><em><small>答對扣它</small>${hide ? '？' : G.preview(it, h.echo, r.T)}</em></button></li>`; }).join('')}</ul>`;
  },
  ask(r) {
    const it = D.items[r.q.id], q = r.q;
    const S = G.S, free = !G.ragCost(), cost = n => free ? '' : `（${n} Token）`;
    const mid = sortS || S.tut < 1 ? '' : temps(r.T, i => ['扣它 ' + G.preview(it, q.echo, i), '扣你 ' + G.backfire(i)], r.foe.lock);
    const say = sortS ? '' : S.tut === 0 ? `上面那個就是${FOES[r.foe.id].n}，它有 ${r.foe.max} 點血。你答對，它就扣血；答錯，換你扣血。先把它扣到 0 就贏了。來，點一個答案。`
      : S.tut === 1 ? '這次多一件事：先跟我說你有多確定。「很確定」打得最痛，可是答錯也最傷。沒把握就選「不太確定」，答錯只受一點傷。'
      : S.tut === 2 ? (r.foe.rule === 'mirage' ? '小心，它開始插嘴了。它會指著一個選項說「就是這個」，大約一半是騙你的，所以要自己想。' : '看一下它旁邊的灰字，那是它的特殊招式。') + '忘記的話，按下面的「翻卡複習」，偷看不扣分。'
      : S.tut === 3 ? '連續答對，傷害會越來越高。答錯的題等一下會再出現，那時答對傷害加倍。好了，我不吵你了。' : '';
    return `${say ? zero(say) : `<p class="tag">${kind(it)}${q.echo ? '・你之前錯過這題，答對傷害加倍' : ''}</p>`}
    ${q.retry ? '<p class="tip">集成學習生效，再選一次。</p>' : ''}${qBody(it, q, null, mid)}
    ${q.rag ? `<aside class="rag">${cardHtml(D.byId[it.k])}</aside>` : ''}
    ${sortS || S.tut < 2 ? '' : `<p class="acts tools">${q.rag ? '' : btn('rag', '翻卡複習' + cost(1), 'ghost', r.tok < G.ragCost() ? 'disabled' : '')}${it.type === 'mcq' && !q.pruned && r.story === undefined ? btn('prune', '刪掉兩個錯的（2 Token）', 'ghost', r.tok < 2 ? 'disabled' : '') : ''}</p>`}`;
  },
  result(r) {
    const it = D.items[r.q.id], s = r.res, dead = r.foe.hp <= 0;
    return `${verdict(it, s, s.ok ? `，它扣 ${s.dmg} 血` : s.guard ? '，護欄幫你擋下了' : `，你扣 ${s.hurt} 血`)}${s.saved ? '<p class="tip">早停生效，你留下最後 1 點生命。</p>' : ''}${!s.ok && r.hp > 0 ? '<p class="dim">沒關係，這題等一下會再出現一次，那時答對傷害加倍。</p>' : ''}${s.ok ? '' : pic(it.k)}
    <p class="acts">${btn('next', r.hp <= 0 ? '看結果' : dead ? '打贏了' : '下一題', 'main')}${btn('card:' + it.k, '看知識卡', 'ghost')}</p>${qBody(it, r.q, s)}`;
  },
  draft(r) {
    return `<h2 class="step">收容完成，選一個模組</h2><ul class="lines draft">${r.draft.map(m => `<li><button data-a="take:${m}"><b>${MODS[m].n}</b><span>${MODS[m].eff}</span><i>${MODS[m].why}</i></button></li>`).join('')}</ul>${btn('take:', '都不要，換 2 個 Token', 'quiet')}`;
  },
  doors(r) {
    return `<h2 class="step">往哪裡走</h2><ul class="lines draft">${r.doors.map((d, i) => { const [n, s] = d.t === 'fight' ? [FOES[d.id].n + (d.tier ? '・菁英' : ''), FOES[d.id].rule + (d.tier ? '獎勵多一個選項。' : '')] : d.t === 'rest' ? ['冷卻室', '恢復生命，或把錯題調出來當武器。'] : ['未知訊號', '裡面有事發生。可能是好事。']; return `<li><button data-a="enter:${i}"><b>${n}</b><span>${s}</span></button></li>`; }).join('')}</ul>${r.floor < 6 ? `<p class="dim">最底層的首領是${FOES[r.bossId].n}。</p>` : ''}`;
  },
  rest(r) { return `<h2 class="step">冷卻室</h2><ul class="lines draft"><li><button data-a="rest:cool"><b>冷卻</b><span>恢復 45% 生命。</span></button></li><li><button data-a="rest:tune"><b>複習</b><span>恢復 15% 生命，得到 2 個 Token，並把最多 3 題錯題調出來，答對傷害加倍。</span></button></li></ul>`; },
  event(r) {
    const e = EVENTS.find(x => x.id === r.ev);
    return r.evr ? `<h2 class="step">${e.t}</h2><p class="story">${r.evr.t}</p>${r.evr.mod ? `<p class="tip"><b>${MODS[r.evr.mod].n}</b>　${MODS[r.evr.mod].eff}</p>` : ''}${btn('onward', '繼續往下', 'main')}` : `<h2 class="step">${e.t}</h2><p class="story">${e.b}</p><ul class="lines draft">${e.o.map((o, i) => `<li><button data-a="ev:${i}"><b>${o.n}</b></button></li>`).join('')}</ul>`;
  },
  over(r) {
    if (r.story !== undefined) return storyOver(r);
    const s = r.stats, hot = s.cal[2], wrong = [...new Set(s.wrong.map(id => D.items[id].k))];
    return `<h1>${r.won ? '收容完成' : `停在第 ${r.floor + 1} 層`}</h1><p class="lead">${r.won ? `${FOES[r.foe.id].n}安靜了下來。${r.depth < 9 && G.S.depth === r.depth + 1 ? `深度 ${r.depth + 1} 已開放。` : ''}` : `${FOES[r.foe.id].n}把你推回了地面。答錯的題下次再遇到，答對傷害加倍。`}</p>
    <ul class="stats"><li><b>${s.ok}/${s.n}</b>答對</li><li><b>${s.best}</b>最多連對</li><li><b>${s.echo}</b>錯題討回</li><li><b>+${G.S.xp - r.xp0}</b>經驗</li></ul>
    ${hot[0] + hot[1] >= 3 ? `<p>你說「很確定」的 ${hot[0] + hot[1]} 題裡，對了 ${hot[0]} 題。${hot[0] / (hot[0] + hot[1]) >= .8 ? '你很清楚自己會什麼。' : '這裡藏著你以為自己會的觀念。'}</p>` : ''}
    ${wrong.length ? `<h2 class="sub">這趟絆倒你的觀念</h2><ul class="nodes">${wrong.map(k => `<li><button class="m${G.mastery(k)}" data-a="card:${k}"><i></i>${esc(D.byId[k].n)}</button></li>`).join('')}</ul>` : ''}
    <p class="acts">${btn('dive:' + (r.won ? G.S.depth : r.depth), '再下潛一次', 'main')}${btn('go:home', '回首頁', 'ghost')}</p>`;
  },
};

function storyOver(r) {
  const C = D.chapters[r.story], n = G.nextCh();
  return r.won ? `<h1>第 ${r.story + 1} 章完成</h1><p class="story">${esc(C.close)}</p><ul class="stats"><li><b>${r.stats.ok}/${r.stats.n}</b>答對</li><li><b>${r.stats.best}</b>最多連對</li><li><b>${Object.keys(G.S.l).length}</b>已學觀念</li><li><b>+${G.S.xp - r.xp0}</b>經驗</li></ul>${r.story + 1 === G.DIVE_AT ? '<p class="tip">下潛開放了。裡面只會考你學過的。</p>' : ''}${n >= 0 && D.chapters[n].adv && !C.adv ? '<p class="tip">基礎都學完了。接下來是「考場篇」，專門講官方考卷愛考、前面還沒教到的觀念。從現在開始，下潛和每日研究也會出現考場情境題。</p>' : ''}<ul class="nodes">${C.c.map(k => `<li><button class="m${G.mastery(k)}" data-a="card:${k}"><i></i>${esc(D.byId[k].n)}</button></li>`).join('')}</ul><p class="acts">${n >= 0 ? btn('learn:' + n, `第 ${n + 1} 章：${D.chapters[n].n}`, 'main') : btn('go:paper', '去寫考古題', 'main')}${btn('go:home', '回首頁', 'ghost')}</p>`
    : `<h1>差一點</h1><p class="story">零把你拉回走廊：「沒關係，我們再看一次。」</p>${r.stats.wrong.length ? `<p>剛剛卡住的是這幾個，點開看一下再上：</p><ul class="nodes">${[...new Set(r.stats.wrong.map(id => D.items[id].k))].map(k => `<li><button class="m${G.mastery(k)}" data-a="card:${k}"><i></i>${esc(D.byId[k].n)}</button></li>`).join('')}</ul>` : ''}<p class="acts">${btn('sfight:' + r.story, '再打一次', 'main')}${btn('go:story', '回學習', 'ghost')}</p>`;
}

/* ---------- 模擬考 ---------- */
const left = x => Math.max(0, x.end - Date.now()), mmss = ms => `${Math.floor(ms / 6e4)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, '0')}`;
function examView(x) {
  const q = x.qs[x.i], it = D.items[q.id], done = x.qs.filter(y => y.a >= 0).length;
  app.innerHTML = `<section class="wrap page quiz"><div class="qh"><span class="mp">${topicSubj(x.s)}</span><b id="clock">${mmss(left(x))}</b></div>${meter(done, x.qs.length)}<p class="tag">第 ${x.i + 1} 題，已作答 ${done} / ${x.qs.length}</p>
  ${stem(it)}<ol class="opts">${q.ord.map((o, i) => `<li><button class="${q.a === o ? 'on' : ''}" aria-pressed="${q.a === o}" data-a="xa:${o}"><b>${ABC[i]}</b><span>${esc(it.a[o])}</span></button></li>`).join('')}</ol>
  <p class="acts">${btn('xgo:' + (x.i - 1), '上一題', 'ghost', x.i ? '' : 'disabled')}${btn('xgo:' + (x.i + 1), '下一題', 'main', x.i < x.qs.length - 1 ? '' : 'disabled')}${btn('xflag', q.flag ? '取消標記' : '標記這題', 'ghost')}</p>
  <details class="howto"><summary>跳到別題</summary><p class="dim">有底線的是寫過的，紅色的是你標記的。</p><div class="grid">${x.qs.map((y, i) => `<button data-a="xgo:${i}" aria-label="第 ${i + 1} 題" class="${y.a >= 0 ? 'on' : ''} ${y.flag ? 'flag' : ''} ${i === x.i ? 'cur' : ''}">${i + 1}</button>`).join('')}</div></details>
  <p class="acts">${btn('xend', armed === 'xend' ? (done < x.qs.length ? `還有 ${x.qs.length - done} 題沒寫，確定交卷` : '確定交卷') : '交卷', 'ghost')}</p></section>`;
}
function examResult(x) {
  const ex = D.module.exam, by = D.topics.filter(t => t.s === x.s).map(t => { const q = x.qs.filter(y => D.items[y.id].t === t.id); return { n: t.n, a: q.filter(y => y.a === 0).length, b: q.length }; }).filter(t => t.b), bad = x.qs.filter(y => y.a !== 0);
  app.innerHTML = `<section class="wrap page end"><p class="mp">${topicSubj(x.s)}</p><h1>${x.score} 分</h1><p class="lead">${x.score >= ex.pass ? '通過。這個分數達到單科及格線。' : x.score >= ex.floor ? '還差一點。兩科同時報考時，要靠另一科拉高平均。' : '還沒到門檻。先看下面哪個主題失分最多。'}</p><ul class="bars">${by.map(t => `<li><span>${t.n}</span>${meter(t.a, t.b)}<b>${t.a}/${t.b}</b></li>`).join('')}</ul>
  ${bad.length ? `<h2 class="sub">答錯的 ${bad.length} 題</h2>${bad.map(y => { const it = D.items[y.id]; return `<details class="fix"><summary>${esc(brief(it))}</summary>${brief(it) === it.q ? '' : `<p>${esc(it.q)}</p>`}<p>${y.a >= 0 ? `你選了「${esc(it.a[y.a])}」。` : '沒有作答。'}正解是「${esc(it.a[0])}」。</p><p>${esc(it.e)}</p>${btn('card:' + it.k, `看知識卡：${esc(D.byId[it.k].n)}`, 'quiet')}</details>`; }).join('')}` : ''}<p class="acts">${btn('xback', '返回', 'main')}</p></section>`;
}

/* ---------- 考古題：題目在官方網站，這裡收答案 ---------- */
const subj = s => `科目${'一二'[D.module.subjects.findIndex(x => x.id === s)]}`, md = d => `${+d.slice(5, 7)} 月 ${+d.slice(8)} 日`;
const pdf = (p, cls = 'ghost') => `<a class="${cls}" href="${esc(p.u)}" target="_blank" rel="noopener">打開官方考卷</a>`;
const filled = a => [...a].filter(c => c !== '-').length, pclock = x => left(x) ? mmss(left(x)) : '時間到';
// 錯最多的五個觀念輪流出題，先短題再情境題，最多十題
function weakIds(id) {
  const a = G.paperReport(id).weak.slice(0, 5).map(([k]) => { const b = G.conceptItems(k), i = b.findIndex(x => D.items[x].sc); return i > 1 ? [b[0], b[i], ...b.slice(1).filter(x => x !== b[i])] : b; }), ids = [];
  for (let i = 0; a.some(b => b[i]); i++) a.forEach(b => { if (b[i] && !ids.includes(b[i])) ids.push(b[i]); });
  return ids.slice(0, 10);
}
const PAPER = {
  list() {
    const S = G.S, say = x => x?.a ? `寫到 ${filled(x.a)} / ${x.a.length}` : x?.n ? `上次 ${x.score} 分` : '還沒寫';
    return `<section class="wrap page"><h1>考古題</h1><p class="lead">考卷在 iPAS 官方網站上。你看著考卷作答，把答案填在這裡，遊戲幫你計時、算分，再告訴你先補哪些觀念。</p>
    <p class="dim">不知道從哪份開始，就先寫最新的。題目一次比一次長，越新的越像下次會考的。</p>
    ${[...new Set(D.papers.map(p => p.r))].map(r => { const ps = D.papers.filter(p => p.r === r); return `<h2 class="sub round">${r}<small>${md(ps[0].d)}</small></h2><ul class="lines">${ps.map(p => `<li><button data-a="popen:${p.id}"><b>${subj(p.s)}</b><span>${topicSubj(p.s)}</span><i>${say(S.pp[p.id])}</i></button></li>`).join('')}</ul>`; }).join('')}
    <p class="dim">答案以官方考卷上印的為準，${md(D.checked)}核對。考卷打不開時，到<a href="${esc(D.module.links.at(-1).u)}" target="_blank" rel="noopener">官方學習資源頁</a>找同一次的公告試題。</p></section>`;
  },
  intro(p, x) {
    const ex = D.module.exam, on = x?.a;
    return `<section class="wrap page end"><p class="mp">${p.r}</p><h1>${subj(p.s)}</h1><p class="lead">${topicSubj(p.s)}，${p.key.length} 題。正式考試 ${ex.minutes} 分鐘，${ex.pass} 分及格。</p>
    <ol class="how"><li><b>1</b><span>打開官方考卷，題目會開在新的分頁。</span></li><li><b>2</b><span>先把考卷放大、往左推，讓最左邊那一欄跑到畫面外。官方把答案印在題號左邊，不推開會先看到。</span></li><li><b>3</b><span>回來這裡填答案。中途離開沒關係，會記住你寫到哪。</span></li></ol>${pic('paper')}
    <p class="acts">${pdf(p)}</p><p class="acts">${on ? btn('pgo', `接著寫，已經填 ${filled(on)} 題`, 'main') + btn('pstart:1', armed === 'pstart' ? '再按一次，清掉重寫' : '重新開始', 'ghost') : btn('pstart:1', `開始填答，計時 ${ex.minutes} 分鐘`, 'main') + btn('pstart:0', '不計時，慢慢寫', 'ghost')}</p>
    <p class="acts">${x?.last ? btn('plast', `看上次的結果，${x.score} 分`, 'quiet') : ''}${btn('plist', '回考卷列表', 'quiet')}</p></section>`;
  },
  sheet(p, x) {
    const n = x.a.length, done = filled(x.a), pg = Math.floor(x.i / 10), pages = Math.ceil(n / 10), end = pg === pages - 1;
    return `<section class="wrap page quiz sheet"><div class="qh"><span class="mp">${p.r}　${subj(p.s)}</span>${x.end ? `<b id="clock">${pclock(x)}</b>` : ''}</div>${meter(done, n)}<p class="tag">已經填 ${done} / ${n} 題，不會的可以先空著</p>
    <ol class="ans">${Array.from({ length: Math.min(10, n - pg * 10) }, (_, j) => pg * 10 + j).map(i => `<li class="${i === x.i ? 'cur' : ''}"><b>${i + 1}</b><div role="radiogroup" aria-label="第 ${i + 1} 題">${[...ABC].map(c => `<button role="radio" aria-checked="${x.a[i] === c}" data-a="pa:${i}:${c}">${c}</button>`).join('')}</div></li>`).join('')}</ol>
    <nav class="pages" aria-label="題號">${Array.from({ length: pages }, (_, j) => `<button data-a="ppg:${j}" ${j === pg ? 'aria-current="page"' : ''}>${j * 10 + 1} 到 ${Math.min(n, j * 10 + 10)}</button>`).join('')}</nav>
    <p class="acts">${end ? '' : btn('ppg:' + (pg + 1), '下一頁', 'main')}${btn('pend', armed === 'pend' ? (done < n ? `還有 ${n - done} 題沒填，確定交卷` : '確定交卷') : '交卷', end ? 'main' : 'ghost')}${pdf(p)}${btn('plist', '先放著，下次再寫', 'quiet')}</p></section>`;
  },
  done(p, x) {
    const ex = D.module.exam, r = G.paperReport(p.id), n = x.last.length, top = r.weak.slice(0, 5), fix = weakIds(p.id).length;
    const lead = x.score >= ex.pass ? '過了，這份官方考卷你拿到及格分數。' : x.score >= ex.floor ? '只差一點就及格。先補下面這幾個觀念，分數上來得最快。' : '還沒到及格線。沒關係，寫考古題就是為了找出不會的地方，從下面第一個觀念開始補。';
    return `<section class="wrap page end"><p class="mp">${p.r}　${subj(p.s)}</p><h1>${x.score} 分</h1><p class="lead">${lead}${x.over ? `這次超過了 ${ex.minutes} 分鐘，正式考試要再快一點。` : ''}</p>
    <ul class="stats"><li><b>${n - r.wrong.length}</b>答對</li><li><b>${r.wrong.length - r.blank}</b>答錯</li><li><b>${r.blank}</b>沒填</li><li><b>${x.best}</b>最高分</li></ul>
    ${top.length ? `<h2 class="sub">先補這幾個觀念</h2><ul class="lines">${top.map(([k, a]) => `<li><button data-a="card:${k}"><b>${esc(D.byId[k].n)}</b><span>錯在第 ${a.join('、')} 題</span><i>看知識卡</i></button></li>`).join('')}</ul><p class="acts">${btn('pfix', `用 ${fix} 題練這些觀念`, 'main')}</p>` : ''}
    ${r.wrong.length ? `<h2 class="sub">沒拿到分的 ${r.wrong.length} 題</h2><p>打開官方考卷，照題號回去看題目。</p><p class="acts">${pdf(p)}</p><ul class="lines miss">${r.wrong.map(q => { const s = `<b>${q.i + 1}</b><span>考的是「${esc(q.n)}」${q.tip ? `。${esc(q.tip)}` : ''}${p.alt?.[q.i + 1] ? `<br>${esc(p.alt[q.i + 1][1])}` : ''}</span><i>${q.a === '-' ? '沒填' : `你選 ${q.a}`}，答案 ${q.key}</i>`; return `<li>${q.k ? `<button data-a="card:${q.k}">${s}</button>` : `<p>${s}</p>`}</li>`; }).join('')}</ul>` : ''}
    <p class="acts">${btn('plist', '回考卷列表', 'ghost')}${btn('popen:' + p.id, '這份再寫一次', 'ghost')}</p></section>`;
  },
};

/* ---------- 流程 ---------- */
function render() { if (!VIEWS[view]) view = 'home'; if (view === 'home' && !G.S.goal) { view = 'hello'; H = H || { st: 'lv' }; } if (view === 'hello' && !H) H = { st: 'lv' }; if (view === 'run' && !G.S.run) view = 'home'; if (view === 'quiz' && !Z) view = 'home'; if (view === 'lesson' && !G.S.les) view = 'home'; document.body.dataset.v = view; drawHud(); VIEWS[view](); const c = $('#fx'); if (c) fx.mount(c); toasts(); }
function go(v) { if (v !== 'run' && G.S.run?.story !== undefined && G.S.run.phase === 'over') { G.leaveStory(); save(); } if (v === 'paper' && ['home', 'exam'].includes(view) && pv.st !== 'sheet') pv = { id: '', st: 'list' }; view = v; armed = ''; stopSort(); if (cloud?.later && v === 'home') { if (cloud.later.xp > G.S.xp) G.adopt(cloud.later); cloud.later = null; } if (!['run', 'quiz', 'lesson', 'hello'].includes(v)) try { history.replaceState(null, '', v === 'home' ? '#home' : '#' + v); } catch { } render(); scrollTo(0, 0); }
function top() { const p = $('#panel'); if (p && innerWidth < 900) { const y = $('.stage').getBoundingClientRect().top + scrollY - hud.offsetHeight; if (scrollY > y) scrollTo({ top: Math.max(0, y) }); } else scrollTo({ top: 0 }); }
let tq = false;
function toasts() { if (tq || !G.news.length || view === 'hello' || (view === 'run' && G.S.tut < 5 && G.S.run?.phase !== 'over')) return; tq = true; const k = G.news.shift(), t = $('#toast'); t.innerHTML = `<small>成就解鎖</small><b>${ACH[k][0]}</b><span>${ACH[k][1]}</span>`; t.className = 'show'; setTimeout(() => { t.className = ''; setTimeout(() => { tq = false; toasts(); }, 400); }, 2800); }
function pop(txt, cls) { const e = document.createElement('b'); e.className = cls; e.textContent = txt; $('#pop')?.append(e); setTimeout(() => e.remove(), 1100); }
function quiz(title, ids, back, daily = false) { if (!ids.length) return; Z = { title, ids, i: 0, back, daily, score: 0, ok: 0, log: [], T: 1 }; ask(); go('quiz'); }
function ask() { Z.q = G.makeQ(D.items[Z.ids[Z.i]]); Z.phase = 'ask'; Z.res = null; orderS = []; stopSort(); }
function stopSort() { clearInterval(tick); sortS = null; }
const curItem = () => view === 'run' ? D.items[G.S.run.q.id] : D.items[Z.ids[Z.i]], curQ = () => view === 'run' ? G.S.run.q : Z.q;

function submit(val, extra = {}) {
  const it = curItem();
  if (view === 'run') {
    if (G.S.run.phase !== 'ask') return;
    const res = G.answer(val); if (res.retry) { G.S.run.q.retry = true; fx.sfx.tap(); save(); return render(); }
    Object.assign(res, extra); stopSort(); save(); render(); top();
    if (res.ok) { fx.hit(Math.min(2.4, .7 + res.dmg / 18)); fx.sfx.ok(G.S.run.combo); pop('−' + res.dmg, 'dmg'); if (G.S.run.foe.hp <= 0) fx.sfx.win(); }
    else { fx.strike(); fx.sfx.bad(); pop(res.guard ? '擋下' : '−' + res.hurt, 'ow'); document.body.classList.remove('shake'); void document.body.offsetWidth; document.body.classList.add('shake'); }
    return;
  }
  if (Z.phase !== 'ask') return;
  const ok = it.type === 'mcq' ? val === 0 : it.type === 'hunt' ? val === it.f : it.type === 'sort' ? val >= 6 : !!val;
  G.record(it, ok, Z.daily ? Z.T : null); Z.log.push(ok); if (ok) Z.ok++; if (Z.daily) Z.score += ok ? [5, 10, 20][Z.T] : [0, -5, -20][Z.T];
  Z.res = { ok, val, ...extra }; Z.phase = 'result'; stopSort(); ok ? fx.sfx.ok(Z.ok) : fx.sfx.bad(); save(); render(); scrollTo(0, 0);
}
function side(s) {
  if (!sortS || sortS.wait) return; const it = curItem(), q = curQ(), c = q.ord[sortS.i], ok = c[0] === s;
  sortS.log.push({ ok, side: c[0], s: it[c[0]][+c.slice(1)] }); ok ? fx.sfx.ok(sortS.log.filter(x => x.ok).length) : fx.sfx.bad();
  sortS.wait = true; $('#drop')?.classList.add(ok ? 'go' + s : 'miss');
  const me = sortS; setTimeout(() => { if (sortS !== me) return; me.wait = false; me.i++; if (me.i >= 8) return endSort(); render(); }, ok ? 170 : 420);
}
function endSort() { const it = curItem(), q = curQ(), log = sortS.log; for (let i = log.length; i < 8; i++) { const c = q.ord[i]; log.push({ ok: false, side: c[0], s: it[c[0]][+c.slice(1)] }); } submit(log.filter(x => x.ok).length, { log }); }

function finishExam() { examDone = G.gradeExam(); examDone.score >= 70 ? fx.sfx.win() : fx.sfx.lose(); save(); render(); scrollTo(0, 0); }
const ACT = {
  go, sound() { G.S.sound = !G.S.sound; fx.setMute(!G.S.sound); save(); drawHud(); },
  setup() { H = { st: 'lv' }; go('hello'); }, hback() { H.st = 'lv'; render(); },
  lv(i) { H.lv = +i; H.st = 'goal'; fx.sfx.tap(); render(); top(); },
  goal(g) { const S = G.S; S.lv = H.lv; S.goal = g; S.free = g === 'quiz' ? S.free : false; fx.sfx.tap(); if (g === 'quiz') { S.bank = { t: 'all', d: H.lv === 0 ? 1 : H.lv === 2 ? 2 : 0, n: 10, f: 'all' }; H.st = 'plan'; } else if (H.lv) { H.st = 'test'; H.i = 0; H.qs = G.placement(H.lv); } else H.st = 'plan'; if (H.st === 'plan') save(); render(); top(); },
  pt(o) { const q = H.qs[H.i]; q.ok = +o === 0; fx.sfx.tap(); if (++H.i >= H.qs.length) { G.applyPlacement(H.qs); H.st = 'plan'; fx.sfx.win(); save(); } render(); top(); },
  bk(k, v) { G.S.bank[k] = k === 'd' || k === 'n' ? +v : v; fx.sfx.tap(); save(); const y = scrollY; render(); scrollTo(0, y); $(`[data-a="bk:${k}:${v}"]`)?.focus({ preventScroll: true }); },
  bankgo() { quiz('刷題', G.shuffle(G.bankItems()).slice(0, G.S.bank.n).map(x => x.id), 'bank'); },
  learn(i) { i = +i; if (!G.chOpen(i)) return; if (G.S.les && !G.S.les.one && G.S.les.ch === i) return go('lesson'); if (G.S.run?.story !== undefined && G.S.run.phase !== 'over') return go('run'); G.startChapter(i); save(); go('lesson'); }, lesson() { go('lesson'); },
  one(id) { ret = ['paper', 'exam'].includes(view) ? view : 'map'; dlg.close(); G.startLesson(id); save(); go('lesson'); },
  guess(i) { G.lessonGuess(+i); +i ? fx.sfx.tap() : fx.sfx.ok(2); fx.hit(+i ? .5 : 1); save(); render(); top(); },
  teach(id) { G.lessonRecall(id); G.S.les.ok ? fx.sfx.ok(4) : fx.sfx.bad(); fx.hit(.8); save(); render(); top(); },
  lnext() { G.lessonNext(); fx.sfx.tap(); save(); G.S.les ? (render(), top()) : go(ret); },
  sfight(i) { stopSort(); G.storyFight(+i); save(); go('run'); },
  free() { G.S.free = !G.S.free; save(); render(); },
  dive(d) { if (!G.diveOpen()) return go('story'); G.leaveStory(); stopSort(); G.newRun(Math.max(1, Math.min(G.S.depth, +d || 1))); save(); go('run'); }, resume() { go('run'); },
  quit() { if (armed !== 'quit') { armed = 'quit'; return render(); } armed = ''; G.S.run?.story !== undefined ? G.leaveStory() : G.S.run = null; save(); render(); },
  choose(i) { orderS = []; stopSort(); G.choose(+i); fx.sfx.tap(); save(); render(); top(); },
  temp(i) { const t = +i; if (view === 'run') { if (t !== G.S.run.foe.lock) G.S.run.T = t; } else Z.T = t; fx.sfx.tap(); render(); $(`[data-a="temp:${t}"]`)?.focus({ preventScroll: true }); },
  ans(i) { submit(+i); },
  ord(o) { o = +o; const it = curItem(), n = orderS.indexOf(o); n >= 0 ? orderS.splice(n) : orderS.push(o); fx.sfx.tap(); if (orderS.length === it.s.length) { const seq = orderS; orderS = []; submit(seq.every((v, i) => v === i), { seq }); } else render(); },
  sortgo() { sortS = { i: 0, log: [], left: 60 }; const end = Date.now() + 60e3; tick = setInterval(() => { if (!sortS) return; sortS.left = Math.max(0, (end - Date.now()) / 1e3); const b = $('.clock b'); if (b) b.style.width = sortS.left / .6 + '%'; if (!sortS.left && !sortS.wait) endSort(); }, 200); render(); },
  side, rag() { if (G.useRag()) { fx.sfx.tap(); save(); render(); } }, prune() { if (G.usePrune()) { fx.sfx.tap(); save(); render(); } },
  next() { G.proceed(); const r = G.S.run; if (r.phase === 'over') r.won ? fx.sfx.win() : fx.sfx.lose(); save(); render(); top(); },
  take(m) { G.take(m); fx.sfx.tap(); save(); render(); top(); }, enter(i) { G.enter(+i); fx.sfx.tap(); save(); render(); top(); },
  rest(k) { G.rest(k); save(); render(); top(); }, ev(i) { G.eventPick(+i); save(); render(); top(); }, onward() { G.nextFloor(); save(); render(); top(); },
  card(id) { const it = D.byId[id]; dlg.innerHTML = `${cardHtml(it)}<p class="acts">${view === 'map' || view === 'review' || view === 'paper' || view === 'exam' || (view === 'quiz' && Z.phase === 'done') ? (G.learned(id) ? btn('cp:' + id, '練這個觀念', 'main') + btn('one:' + id, '重新聽一次', 'ghost') : btn('one:' + id, '從頭學這個', 'main')) : ''}${btn('close', '關閉', 'ghost')}</p>`; dlg.showModal(); },
  close() { dlg.close(); }, cp(id) { dlg.close(); quiz(D.byId[id].n, G.conceptItems(id), view); },
  prac(t) { quiz(topic(t).n, G.topicItems(t), view); }, due() { quiz('錯題複習', G.shuffle(G.due()).slice(0, 10), 'review'); }, drill(id) { quiz('考前急救室', [id], 'review'); },
  qnext() { if (Z.i + 1 < Z.ids.length) { Z.i++; ask(); } else { Z.phase = 'done'; if (Z.daily) G.S.daily = { d: G.dayKey(), score: Z.score }; fx.sfx.win(); save(); } render(); scrollTo(0, 0); },
  exam(s, full) { examDone = null; G.newExam(s, full === '1'); save(); render(); scrollTo(0, 0); },
  xa(o) { const x = G.S.exam; x.qs[x.i].a = +o; armed = ''; save(); render(); }, xgo(i) { G.S.exam.i = +i; armed = ''; save(); render(); }, xflag() { const x = G.S.exam; x.qs[x.i].flag = !x.qs[x.i].flag; save(); render(); },
  xend() { if (armed !== 'xend') { armed = 'xend'; return render(); } armed = ''; finishExam(); }, xback() { examDone = null; render(); },
  popen(id) { pv = { id, st: 'intro' }; armed = ''; render(); scrollTo(0, 0); }, plist() { pv = { id: '', st: 'list' }; armed = ''; render(); scrollTo(0, 0); },
  pgo() { pv.st = 'sheet'; render(); scrollTo(0, 0); }, plast() { pv.st = 'done'; render(); scrollTo(0, 0); },
  pstart(timed) { if (G.S.pp[pv.id]?.a && armed !== 'pstart') { armed = 'pstart'; return render(); } armed = ''; G.openPaper(pv.id, timed === '1'); fx.sfx.tap(); save(); ACT.pgo(); },
  pa(i, c) { G.fillPaper(pv.id, +i, c); armed = ''; fx.sfx.tap(); save(); const y = scrollY; render(); scrollTo(0, y); $(`[data-a="pa:${i}:${c}"]`)?.focus({ preventScroll: true }); },
  ppg(j) { G.S.pp[pv.id].i = +j * 10; armed = ''; save(); render(); scrollTo(0, 0); },
  pend() { if (armed !== 'pend') { armed = 'pend'; const y = scrollY; render(); return scrollTo(0, y); } armed = ''; G.gradePaper(pv.id); pv.st = 'done'; G.S.pp[pv.id].score >= D.module.exam.pass ? fx.sfx.win() : fx.sfx.lose(); save(); render(); scrollTo(0, 0); },
  pfix() { quiz('補考古題的弱點', weakIds(pv.id), 'paper'); },
  async export(_, __, b) { const t = $('#code'); t.value = btoa(unescape(encodeURIComponent(JSON.stringify(G.S)))); t.select(); try { await navigator.clipboard.writeText(t.value); b.textContent = '已複製'; } catch { b.textContent = '請手動複製上面的文字'; } },
  import(_, __, b) { const v = $('#code').value.trim(); let ok = false; try { ok = G.adopt(JSON.parse(decodeURIComponent(escape(atob(v))))); } catch { } if (!ok) { b.textContent = '進度碼不完整，請重新複製'; return; } if (cloud) cloud.later = null; save(); go('home'); },
};
document.addEventListener('click', e => {
  if (e.target === dlg) return dlg.close(); const f = e.target.closest('.pic'); if (f) { f.outerHTML = pic(f.dataset.pic); return; }
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const [a, ...p] = b.dataset.a.split(':');
  if (a === 'go' && p[0] === 'daily' && !G.dailyOpen()) return go('story');
  if (a === 'go' && p[0] === 'daily') return G.S.daily?.d === G.dayKey() ? quiz('每日研究・重練', G.dailyItems(), 'home') : quiz('每日研究', G.dailyItems(), 'home', true);
  ACT[a]?.(p[0], p[1], b);
});
dlg.addEventListener('close', () => { dlg.innerHTML = ''; });
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches?.('.howto')) return;
  if (d.open) mountToys(d);
  const o = d.dataset.o, op = G.S.op || {}; if (o && !!op[o] !== d.open) { G.S.op = { ...op, [o]: d.open }; save(); }
}, true);
document.addEventListener('keydown', e => {
  if (dlg.open || e.ctrlKey || e.metaKey || e.altKey || /TEXTAREA|INPUT/.test(e.target.tagName)) return;
  if (view === 'paper' && pv.st === 'sheet' && /^[a-d1-4]$/i.test(e.key)) { const x = G.S.pp[pv.id], i = x.i; G.fillPaper(pv.id, i, /\d/.test(e.key) ? ABC[e.key - 1] : e.key.toUpperCase(), false); x.i = Math.min(x.a.length - 1, i + 1); armed = ''; fx.sfx.tap(); save(); return render(); }
  if (sortS && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); return side(e.key === 'ArrowLeft' ? 'L' : 'R'); }
  const sel = /^[1-5]$/.test(e.key) ? `.opts li:nth-child(${e.key}) button,.hand li:nth-child(${e.key}) button,.draft li:nth-child(${e.key}) button` : 'qwe'.includes(e.key) ? `[data-a="temp:${'qwe'.indexOf(e.key)}"]` : e.key === 'Enter' && !e.target.closest('button,a,summary') ? '#panel .main,.quiz .main' : '';
  const b = sel && $(sel); if (b && !b.disabled) { e.preventDefault(); b.click(); }
});
let sx = null; document.addEventListener('pointerdown', e => sx = e.target.closest('.sort') && !e.target.closest('button') ? e.clientX : null); document.addEventListener('pointerup', e => { if (sx !== null && sortS && Math.abs(e.clientX - sx) > 50) side(e.clientX < sx ? 'L' : 'R'); sx = null; });
setInterval(() => { const p = view === 'paper' && pv.st === 'sheet' && G.S.pp[pv.id]; if (p?.end && $('#clock')) $('#clock').textContent = pclock(p); const x = G.S.exam; if (!x) return; if (!left(x)) { finishExam(); if (view !== 'exam') go('exam'); return; } const c = $('#clock'); if (c && view === 'exam') c.textContent = mmss(left(x)); }, 1000);
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS[v] && v !== view && !['run', 'quiz', 'lesson', 'hello'].includes(v)) go(v); });

(async () => {
  try {
    const base = 'data/aiap-basic/', [m, c, q, d, l, p] = await Promise.all(['module', 'concepts', 'questions', 'drills', 'lessons', 'papers'].map(f => fetch(base + f + '.json').then(r => { if (!r.ok) throw Error(f); return r.json(); })));
    G.initData(m, c, q, d, l, p); try { G.adopt(JSON.parse(localStorage.getItem(KEY))); } catch { }
    fx.setMute(!G.S.sound); const v = location.hash.slice(1); if (VIEWS[v] && !['run', 'quiz', 'lesson', 'hello'].includes(v)) view = v; render(); connect();
  } catch (e) { console.error(e); app.innerHTML = '<p class="boot">題庫沒有載入成功，請重新整理頁面。</p>'; }
})();
