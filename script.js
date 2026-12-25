'use strict';
const $ = id => document.getElementById(id);

/* calc-start: безопасный разбор выражения без eval */
function calc(src) {
  let s = src.replace(/[+\-*/]+$/, '');
  const open = (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
  if (open > 0) s += ')'.repeat(open);
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  function num() {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) throw new Error('syntax');
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function primary() {
    if (peek() === '(') {
      i++;
      const v = expr();
      if (peek() !== ')') throw new Error('syntax');
      i++;
      return v;
    }
    return num();
  }
  function factor() {
    if (peek() === '-') { i++; return -factor(); }
    if (peek() === '+') { i++; return factor(); }
    let v = primary();
    while (peek() === '%') { i++; v /= 100; }
    return v;
  }
  function term() {
    let v = factor();
    while (peek() === '*' || peek() === '/') {
      const o = s[i++], r = factor();
      if (o === '*') v *= r;
      else { if (r === 0) throw new Error('div0'); v /= r; }
    }
    return v;
  }
  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') {
      const o = s[i++], r = term();
      v = o === '+' ? v + r : v - r;
    }
    return v;
  }
  const result = expr();
  if (i !== s.length || !isFinite(result)) throw new Error('syntax');
  return Number(result.toPrecision(12));
}
/* calc-end */

const state = { expr: '', top: '', done: false, error: '', history: loadHistory() };
const OPS = '+-*/';
const isOperand = c => /[\d)%]/.test(c || '');
const pretty = e => e.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\./g, ',');

function fmt(n) {
  if (n !== 0 && (Math.abs(n) >= 1e15 || Math.abs(n) < 1e-9)) return String(Number(n.toExponential(6)));
  return String(n);
}

/* ---------- Ввод ---------- */
function press(k) {
  if (state.error) { state.expr = ''; state.top = ''; state.error = ''; state.done = false; if (k === 'C' || k === '⌫') return render(); }
  if (k === 'C') { Object.assign(state, { expr: '', top: '', done: false }); return render(); }
  if (k === '=') return equals();
  if (k === '⌫') {
    if (state.done) { state.done = false; state.top = ''; }
    state.expr = state.expr.slice(0, -1);
    return render();
  }
  if (k === '±') return negate();

  // после «=» цифра/скобка начинает новое выражение, операция продолжает результат
  if (state.done) {
    if (/[\d.(]/.test(k)) state.expr = '';
    state.done = false; state.top = '';
  }
  const e = state.expr, last = e.slice(-1);
  if (e.length >= 60) return;

  if (/\d/.test(k)) {
    const seg = (e.match(/[\d.]*$/) || [''])[0];
    if (seg === '0') state.expr = e.slice(0, -1) + k;
    else state.expr = e + (/[)%]/.test(last) ? '*' : '') + k;
  } else if (k === '.') {
    const seg = (e.match(/[\d.]*$/) || [''])[0];
    if (seg.includes('.')) return;
    state.expr = e + (/[)%]/.test(last) ? '*0.' : seg === '' ? '0.' : '.');
  } else if (OPS.includes(k)) {
    if (e === '' || last === '(') { if (k === '-') state.expr = e + '-'; }
    else if (OPS.includes(last)) {
      if (k === '-' && '*/'.includes(last)) state.expr = e + k;
      else {
        const stripped = e.replace(/[+\-*/]{1,2}$/, '');
        state.expr = stripped ? stripped + k : (k === '-' ? '-' : '');
      }
    } else state.expr = e + k;
  } else if (k === '(') {
    state.expr = e + (isOperand(last) ? '*' : '') + '(';
  } else if (k === ')') {
    const open = (e.match(/\(/g) || []).length - (e.match(/\)/g) || []).length;
    if (open > 0 && isOperand(last)) state.expr = e + ')';
  } else if (k === '%') {
    if (isOperand(last)) state.expr = e + '%';
  }
  render();
}

function negate() {
  const e = state.expr;
  if (state.done) { state.done = false; state.top = ''; }
  const last = e.slice(-1), prev = e.slice(-2, -1);
  if (last === '-' && !isOperand(prev)) state.expr = e.slice(0, -1);       // снять унарный минус
  else if (last === '-') state.expr = e.slice(0, -1) + '+';                // a−  →  a+
  else if (last === '+' && isOperand(prev)) state.expr = e.slice(0, -1) + '-';
  else if (e === '' || last === '(' || '*/+'.includes(last)) state.expr = e + '-';
  else {                                                                    // меняем знак последнего числа
    const m = /(^|[+\-*/(])(-?)(\d+\.?\d*|\.\d+)$/.exec(e);
    if (m) state.expr = e.slice(0, m.index) + m[1] + (m[2] ? '' : '-') + m[3];
  }
  render();
}

function equals() {
  const e = state.expr;
  if (!e || state.done) return;
  try {
    const r = calc(e);
    if (r === null) return;
    const res = fmt(r);
    state.history.unshift({ e: pretty(e), r: pretty(res) });
    state.history = state.history.slice(0, 50);
    saveHistory();
    state.top = pretty(e) + ' =';
    state.expr = res;
    state.done = true;
  } catch (err) {
    state.error = err.message === 'div0' ? 'Деление на ноль' : 'Ошибка выражения';
  }
  render();
}

/* ---------- Отрисовка ---------- */
function render() {
  const main = $('main');
  const text = state.error || pretty(state.expr) || '0';
  main.textContent = text;
  main.className = 'main' + (state.error ? ' err' : text.length > 14 ? ' sm' : text.length > 9 ? ' md' : '');

  let top = state.error ? '' : state.top;
  if (!state.error && !state.done && /[+\-*/%()]/.test(state.expr.replace(/^-/, ''))) {
    try { const p = calc(state.expr); if (p !== null) top = '= ' + pretty(fmt(p)); } catch { top = ''; }
  }
  $('top').textContent = top;
  renderHistory();
}

/* ---------- История ---------- */
function loadHistory() {
  try { const h = JSON.parse(localStorage.getItem('calc.history')); return Array.isArray(h) ? h : []; }
  catch { return []; }
}
function saveHistory() { try { localStorage.setItem('calc.history', JSON.stringify(state.history)); } catch {} }

function renderHistory() {
  const ul = $('histList');
  ul.textContent = '';
  state.history.forEach(h => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const small = document.createElement('small'), span = document.createElement('span');
    small.textContent = h.e + ' =';
    span.textContent = h.r;
    b.append(small, span);
    b.onclick = () => {
      Object.assign(state, { expr: h.r.replace(/−/g, '-').replace(/,/g, '.'), top: h.e + ' =', done: true, error: '' });
      toggleHistory(false);
      render();
    };
    li.appendChild(b);
    ul.appendChild(li);
  });
  $('histEmpty').hidden = state.history.length > 0;
  $('clearHist').disabled = !state.history.length;
}

function toggleHistory(show) {
  const panel = $('history');
  show = show === undefined ? panel.hidden : show;
  panel.hidden = !show;
  $('histBtn').setAttribute('aria-expanded', show);
  $('histBtn').textContent = show ? 'Закрыть' : 'История';
}

/* ---------- Тема ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('calc.theme', t); } catch {}
  $('themeBtn').textContent = t === 'dark' ? '☀' : '☾';
  $('themeBtn').title = t === 'dark' ? 'Светлая тема' : 'Тёмная тема';
}

/* ---------- События ---------- */
$('keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) press(b.dataset.k); });
$('histBtn').onclick = () => toggleHistory();
$('clearHist').onclick = () => { state.history = []; saveHistory(); renderHistory(); };
$('themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const map = { Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C', ',': '.', 'x': '*', 'X': '*', '×': '*', '÷': '/' };
  const k = map[e.key] || e.key;
  if (!/^([0-9.+\-*/%()=]|C|⌫)$/.test(k)) return;
  if (e.key === 'Enter' && document.activeElement.closest('#keys,.chip')) return; // Enter на кнопке сработает сам
  e.preventDefault();
  if (e.key === 'Escape' && !$('history').hidden) return toggleHistory(false);
  press(k);
  const btn = document.querySelector(`#keys [data-k="${CSS.escape(k)}"]`);
  if (btn) { btn.classList.add('press'); setTimeout(() => btn.classList.remove('press'), 90); }
});

setTheme(document.documentElement.dataset.theme);
render();
