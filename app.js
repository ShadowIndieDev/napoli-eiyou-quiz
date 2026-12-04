// キッチンナポリ えいようクイズ v1.1 — 「たべもの なかまわけ げーむ」v3.3.1 の遊び方のまま、発表用の見た目にした版。
// v1.1：発表専用。曜日のタブとスプレッドシートの保存先をなくし、クイズは1つ。この端末のブラウザに保存する。
(() => {
'use strict';
const $ = id => document.getElementById(id);
const COLOR = {
    red: { name: 'あか', role: '（からだを つくる）' },
    yellow: { name: 'きいろ', role: '（ちからを くれる）' },
    green: { name: 'みどり', role: '（からだを まもる）' }
};
const emoji = e => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150"><text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="100">${e}</text></svg>`);
const COLOR_KANJI = { red: '赤', yellow: '黄', green: '緑' };
const DEFAULT_ICONS = { red: emoji('🥩'), yellow: emoji('🍙'), green: emoji('🥦') };
const STORE_KEY = 'napoliQuiz.data.v1';
const MAX_FOODS = 200;

const safeUrl = u => /^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
const clean = obj => ({
    foods: (Array.isArray(obj?.foods) ? obj.foods : []).slice(0, MAX_FOODS)
        .map(f => ({ name: String(f?.name || '').slice(0, 40), url: safeUrl(f?.url), color: f?.color, isActive: f?.isActive !== false }))
        .filter(f => f.name && COLOR[f.color]),
    icons: Object.fromEntries(['red', 'yellow', 'green'].map(c => [c, safeUrl(obj?.icons?.[c])]).filter(([, v]) => v))
});

let storageOK = true;
let quiz = { foods: [], icons: {} };
try { quiz = clean(JSON.parse(localStorage.getItem(STORE_KEY) || 'null') || {}); } catch { storageOK = false; }

function setStatus(text, warn = false) { const el = $('sync-status'); el.textContent = text; el.classList.toggle('warn', warn); }
function current() { return quiz; }
function icons() { const i = quiz.icons || {}; return { red: safeUrl(i.red) || DEFAULT_ICONS.red, yellow: safeUrl(i.yellow) || DEFAULT_ICONS.yellow, green: safeUrl(i.green) || DEFAULT_ICONS.green }; }

// 変更はこの端末のブラウザに保存する。保存できない環境（プライベートブラウズなど）でも、開いている間は使える。
function saveQuiz(change) {
    const draft = JSON.parse(JSON.stringify(quiz));
    change(draft);
    quiz = clean(draft);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(quiz)); storageOK = true; setStatus(''); }
    catch { storageOK = false; setStatus('この端末に保存できません。閉じると消えるので、共有コードで控えを作ってください。', true); }
    renderSettings();
    showStart();
    return true;
}

let tab = 'game';
function switchTab(t) {
    tab = t;
    ['game', 'settings'].forEach(id => { $(id).classList.toggle('active', id === t); $('tab-' + id).classList.toggle('active', id === t); });
    if (t === 'settings') renderSettings(); else showStart();
}

function applyIcons() { const ic = icons(); ['red', 'yellow', 'green'].forEach(c => $('icon-img-' + c).src = ic[c]); }

function renderSettings() {
    $('save-note').textContent = storageOK ? 'クイズはこの端末のブラウザに保存されます（ほかの端末へは共有コードで移せます）。' : 'この端末に保存できません。閉じると消えるので、共有コードで控えを作ってください。';
    const i = quiz.icons || {};
    ['red', 'yellow', 'green'].forEach(c => { const el = $('setting-icon-' + c); if (document.activeElement !== el) el.value = i[c] || ''; });
    const list = $('food-list');
    if (!quiz.foods.length) { const p = document.createElement('p'); p.className = 'empty-list'; p.textContent = 'まだ登録がありません。'; list.replaceChildren(p); return; }
    list.replaceChildren(...quiz.foods.map((food, index) => {
        const item = document.createElement('div');
        item.className = 'setting-item' + (food.isActive === false ? ' inactive' : '');
        const main = document.createElement('div'); main.className = 'item-main';
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'toggle-checkbox'; cb.checked = food.isActive !== false; cb.title = 'チェックを外すと出題されません';
        cb.onchange = () => saveQuiz(dd => { dd.foods[index].isActive = cb.checked; });
        const no = document.createElement('span'); no.className = 'item-no'; no.textContent = (index + 1) + '.';
        const label = document.createElement('span'); label.textContent = `${food.name}（${COLOR_KANJI[food.color] || ''}）`;
        main.append(cb, no, label);
        const btns = document.createElement('div'); btns.className = 'item-buttons';
        const mk = (text, cls, fn, disabled) => { const b = document.createElement('button'); b.className = 'action-btn ' + cls; b.textContent = text; b.disabled = !!disabled; b.onclick = fn; return b; };
        btns.append(
            mk('↑', 'btn-updown', () => saveQuiz(dd => { [dd.foods[index - 1], dd.foods[index]] = [dd.foods[index], dd.foods[index - 1]]; }), index === 0),
            mk('↓', 'btn-updown', () => saveQuiz(dd => { [dd.foods[index + 1], dd.foods[index]] = [dd.foods[index], dd.foods[index + 1]]; }), index === quiz.foods.length - 1),
            mk('削除', 'btn-delete', () => { if (confirm(`「${food.name}」を削除しますか？`)) saveQuiz(dd => { dd.foods.splice(index, 1); }); })
        );
        item.append(main, btns);
        return item;
    }));
}

// ---------- ゲーム（2.0.3 と同じ流れ） ----------
let remainingFoods = [], currentFood = null, questionHistory = [], currentAnswered = false, audioContext = null;

function initAudio() { if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)(); }
function playSound(type) {
    try { initAudio(); } catch { return; }
    const o = audioContext.createOscillator(), g = audioContext.createGain(), t = audioContext.currentTime;
    o.connect(g); g.connect(audioContext.destination);
    if (type === 'correct') { o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1108.73, t + 0.1); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.5); o.start(); o.stop(t + 0.5); }
    else if (type === 'wrong') { o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.01, t + 0.3); o.start(); o.stop(t + 0.3); }
    else if (type === 'finish') { o.type = 'sine'; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => o.frequency.setValueAtTime(f, t + i * 0.15)); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.01, t + 1.5); o.start(); o.stop(t + 1.5); }
}
const judgeButtons = () => document.querySelectorAll('#play-screen .judge-btn');
function showFood(food) {
    $('food-name-display').textContent = food.name;
    const src = safeUrl(food.url);
    $('food-image').hidden = !src; if (src) $('food-image').src = src; else $('food-image').removeAttribute('src');
    $('message-area').replaceChildren(); $('message-area').className = '';
    $('next-btn').classList.remove('show'); $('next-btn').textContent = 'つぎへ！';
    $('button-container').hidden = false;
    judgeButtons().forEach(b => b.disabled = false);
}
function updateBackButton() { $('back-btn').disabled = questionHistory.length === 0; }

function initGame() {
    applyIcons();
    questionHistory = []; currentAnswered = false; currentFood = null; remainingFoods = [];
    updateBackButton();
    $('start-screen').hidden = true; $('play-screen').hidden = false; $('finish-screen').hidden = true;
    const active = current().foods.filter(f => f.isActive !== false);
    if (!active.length) {
        $('food-name-display').textContent = current().foods.length ? 'しゅつだいが すべて オフ になっています。' : 'クイズは まだ ありません。';
        $('food-image').hidden = true; $('food-image').removeAttribute('src');
        $('message-area').replaceChildren(); $('next-btn').classList.remove('show');
        $('button-container').hidden = false; judgeButtons().forEach(b => b.disabled = true);
        return;
    }
    remainingFoods = [...active];
    nextQuestion();
}
// v1.3 開始画面：タイトル・3つのなかま・問題の数。「はじめる」かEnter・Space・Shift（v1.6 から Ctrl も）で1問目へ。
function showStart() {
    applyIcons();
    questionHistory = []; currentAnswered = false; currentFood = null; remainingFoods = [];
    for (const c of ['red', 'yellow', 'green']) $('start-icon-' + c).src = icons()[c];
    const n = current().foods.filter(f => f.isActive !== false).length;
    $('start-count').textContent = n ? `ぜんぶで ${n}もん` : (current().foods.length ? 'しゅつだいが すべて オフ になっています。設定で チェックを 入れてください。' : 'クイズは まだ ありません。設定から 登録してください。');
    $('start-btn').disabled = !n; $('start-key').hidden = !n;
    $('start-screen').hidden = false; $('play-screen').hidden = true; $('finish-screen').hidden = true;
}
function nextQuestion() {
    if (currentFood && currentAnswered) questionHistory.push(currentFood);
    if (!remainingFoods.length) { currentFood = null; updateBackButton(); showFinishScreen(); return; }
    currentFood = remainingFoods.shift(); currentAnswered = false;
    showFood(currentFood); updateBackButton();
}
function goBackQuestion() {
    if (!questionHistory.length) return;
    if (currentFood) remainingFoods.unshift(currentFood);
    currentFood = questionHistory.pop(); currentAnswered = false;
    $('finish-screen').hidden = true; $('play-screen').hidden = false;
    showFood(currentFood); updateBackButton();
}
function checkAnswer(color) {
    if (!currentFood || currentAnswered) return;
    const area = $('message-area');
    if (color === currentFood.color) {
        playSound('correct'); currentAnswered = true;
        $('button-container').hidden = true;
        const img = document.createElement('img'); img.className = 'result-icon ' + color; img.alt = 'えらんだイラスト'; img.src = icons()[color];
        const sub = document.createElement('span'); sub.className = 'result-sub'; sub.textContent = `${COLOR[color].name}の たべもの ${COLOR[color].role}`;
        area.replaceChildren(img, 'せいかい！🎉', document.createElement('br'), sub); area.className = 'good';
        $('next-btn').textContent = remainingFoods.length ? 'つぎへ！' : 'けっかをみる！';
        $('next-btn').classList.add('show');
    } else {
        area.textContent = 'ちがうよ！もういちど かんがえてみよう🤔'; area.className = 'retry';
    }
}
function showFinishScreen() { playSound('finish'); $('play-screen').hidden = true; $('finish-screen').hidden = false; }

// ---------- 操作 ----------
judgeButtons().forEach(b => b.onclick = () => checkAnswer(b.dataset.color));
$('next-btn').onclick = nextQuestion;
$('back-btn').onclick = goBackQuestion;
$('replay-btn').onclick = initGame;
$('start-btn').onclick = () => { if (!$('start-btn').disabled) initGame(); };
$('tab-game').onclick = () => switchTab('game');
$('tab-settings').onclick = () => switchTab('settings');

$('add-food').onclick = () => {
    const name = $('new-name').value.trim(), url = $('new-url').value.trim(), color = $('new-color').value;
    if (!name || !url) { alert('名前と画像のURLを入れてください。'); return; }
    if (!safeUrl(url)) { alert('画像のURLは https:// で始まる物を入れてください。'); return; }
    if (quiz.foods.length >= MAX_FOODS) { alert(`登録は${MAX_FOODS}こまでです。いくつか消してください。`); return; }
    saveQuiz(d => d.foods.push({ name, url, color, isActive: true }));
    $('new-name').value = ''; $('new-url').value = '';
    alert(`${name}を追加しました。`);
};
$('save-icons').onclick = () => {
    const vals = {};
    for (const c of ['red', 'yellow', 'green']) {
        const v = $('setting-icon-' + c).value.trim();
        if (v && !safeUrl(v)) { alert('イラストのURLは https:// で始まる物を入れてください。'); return; }
        if (v) vals[c] = v;
    }
    saveQuiz(d => { d.icons = vals; });
    alert('ボタンのイラストを保存しました。');
};
// ---------- 共有コード（2.0.3・なかまわけ げーむ v3 と同じ形：FG1＝圧縮、FG0＝圧縮なし。前の版のコードも読める） ----------
async function compressText(text) {
    if (!window.CompressionStream) throw new Error('unsupported');
    const buf = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
    const bytes = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
}
async function decompressText(b64) {
    if (!window.DecompressionStream) throw new Error('unsupported');
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
}
const legacyEncode = obj => btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
const legacyDecode = s => JSON.parse(decodeURIComponent(escape(atob(s))));
async function decodeShare(text) {
    text = text.trim();
    const m = text.match(/FG[01]:[A-Za-z0-9+/=_-]+/); if (m) text = m[0];
    try { const p = new URL(text).searchParams.get('data'); if (p) text = p; } catch { /* URLでなければそのまま */ }
    if (text.startsWith('FG1:')) return JSON.parse(await decompressText(text.slice(4)));
    if (text.startsWith('z:')) return JSON.parse(await decompressText(text.slice(2)));
    if (text.startsWith('FG0:')) return legacyDecode(text.slice(4));
    return legacyDecode(text);
}
$('share-make').onclick = async () => {
    const obj = { foods: quiz.foods, icons: quiz.icons || {} };
    let code;
    try { code = 'FG1:' + await compressText(JSON.stringify(obj)); } catch { code = 'FG0:' + legacyEncode(obj); }
    $('share-code-output').value = code;
    try { await navigator.clipboard.writeText(code); } catch { /* コピーできない環境でも表示はする */ }
    $('share-status').textContent = `共有コードを作りました（${code.length.toLocaleString()}文字）。`;
};
$('share-copy').onclick = async () => {
    const code = $('share-code-output').value.trim();
    if (!code) { alert('先に「共有コードを作る」を押してください。'); return; }
    try { await navigator.clipboard.writeText(code); alert('共有コードをコピーしました！チャットなどに貼り付けて送れます。'); }
    catch { $('share-code-output').focus(); $('share-code-output').select(); alert('自動コピーできませんでした。選択された文字をコピーしてください。'); }
};
$('share-import').onclick = async () => {
    const text = $('import-data-text').value.trim();
    if (!text) { alert('共有コードを貼り付けてください。'); return; }
    let obj;
    try { obj = await decodeShare(text); if (!obj || !Array.isArray(obj.foods)) throw new Error('bad'); }
    catch { alert('共有コードを読めませんでした。コピーした文字が途中で切れている可能性があります。'); return; }
    if (!confirm('今のクイズは、共有コードの内容で上書きされます。よろしいですか？')) return;
    const dropped = obj.foods.filter(f => f && f.url && !safeUrl(f.url)).length;
    saveQuiz(d => { d.foods = obj.foods; d.icons = obj.icons || {}; });
    $('import-data-text').value = '';
    alert('データを読み込みました！' + (dropped ? `\n（https で始まらない画像のURL ${dropped}件は、使えないため外しました）` : ''));
};

// v1.4: F で全画面の入／切（発表中にタスクバーなどを隠す）。パスタとつないだページの中では、そのページごと全画面にする。
function toggleFullscreen() {
    if (window.parent !== window) { try { window.parent.__napoliFullscreen(); } catch { window.parent.postMessage({ napoli: 'fullscreen' }, '*'); } return; }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen?.().catch(() => {});
}
window.addEventListener('keydown', e => {
    if (e.repeat || e.target?.closest?.('input, select, textarea')) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); Bgm.toggle(); }
});

// ---------- v1.5 BGM：新しく作った曲「たべもの なかまは なにいろ？」（quiz-bgm.mp3、51.4秒でくり返す） ----------
// ブラウザは、画面にふれるかキーを押すまで音を出さない。その時から鳴る。発表のページの中では、クイズの画面に来た時だけ鳴る。
const Bgm = (() => {
    const LOOP = 51.428571, VOL = 0.22, KEY = 'napoli-quiz-bgm';
    let buf = null, loading = null, playing = null, away = window.parent !== window;
    let on = true; try { on = localStorage.getItem(KEY) !== 'off'; } catch { }
    async function bytes() {
        if (window.__QUIZ_BGM) { const b = atob(window.__QUIZ_BGM), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
        const r = await fetch('quiz-bgm.mp3?v=1.5'); if (!r.ok) throw new Error('bgm ' + r.status); return r.arrayBuffer();
    }
    function load() { if (!loading) loading = bytes().then(a => audioContext.decodeAudioData(a)).then(b => (buf = b)).catch(() => null); return loading; }
    function render() { const b = $('bgm-btn'); if (b) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '♪ BGM' : '♪ BGM 切'; } }
    async function start() {
        if (!on || away || playing) return;
        try { initAudio(); } catch { return; }
        audioContext.resume().catch(() => { });
        await load();
        if (!buf || !on || away || playing) return;
        const src = audioContext.createBufferSource(), g = audioContext.createGain(), t = audioContext.currentTime;
        src.buffer = buf; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(LOOP, buf.duration);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL, t + 1.2);
        src.connect(g); g.connect(audioContext.destination); src.start(); playing = { src, g };
    }
    function stop(s = 1) {
        if (!playing) return; const { src, g } = playing, t = audioContext.currentTime; playing = null;
        g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + s);
        try { src.stop(t + s + .05); } catch { }
    }
    // ふれた・押した時に音を出せるようにする（まだ鳴っていなければ始める）。
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { if (audioContext) audioContext.resume().catch(() => { }); start(); }, true);
    window.addEventListener('message', e => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.napoli === 'away') { away = true; stop(1.2); }
        else if (e.data.napoli === 'here') { away = false; start(); }
    });
    render(); start();
    return {
        toggle() { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { } render(); if (on) start(); else stop(.4); },
        playing: () => !!playing && audioContext?.state === 'running'
    };
})();
window.__quizBgm = Bgm;
$('bgm-btn').onclick = e => { Bgm.toggle(); e.currentTarget.blur(); };
window.addEventListener('keydown', e => {
    if (tab !== 'game' || e.repeat || e.target?.closest?.('input, select, textarea')) return;
    const k = e.key === 'Enter' ? 'red' : (e.key === ' ' || e.code === 'Space') ? 'yellow' : (e.key === 'Shift' || e.key === 'Control') ? 'green' : null;
    if (!k) return;
    if (!$('start-screen').hidden) { e.preventDefault(); if (!$('start-btn').disabled) initGame(); return; }
    if (!$('finish-screen').hidden) { e.preventDefault(); initGame(); return; }
    if (!currentFood) return;
    e.preventDefault();
    if ($('next-btn').classList.contains('show')) nextQuestion(); else checkAnswer(k);
});
// ほかのタブ・ウィンドウで直した時は、こちらも読み直す。
window.addEventListener('storage', e => { if (e.key !== STORE_KEY) return; try { quiz = clean(JSON.parse(e.newValue || 'null') || {}); } catch { return; } renderSettings(); showStart(); });

if (!storageOK) setStatus('この端末に保存できません。閉じると消えるので、共有コードで控えを作ってください。', true);
renderSettings(); showStart();
})();
