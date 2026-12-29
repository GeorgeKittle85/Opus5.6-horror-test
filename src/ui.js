const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export class UI {
  constructor() { this.q = []; this.cur = null; this.noteOpen = false; this.lastPrompt = ''; }
  show(id, v = true) { $(id).classList.toggle('on', v); }
  // Subtitles: kind is '' (speech), 'th' (Nora thinking) or 'it'.
  sub(text, secs = 3, kind = 'th') { this.subT = secs; const e = $('sub'); e.className = 'on ' + kind; e.innerHTML = kind === 'it' ? [...text].map(c => `<i style="--r:${(Math.random() * 2 - 1).toFixed(2)}">${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join('') : esc(text); }
  clearSub() { this.subT = 0; $('sub').classList.remove('on'); }
  objective(t) { const e = $('obj'); if (this.objText === t) return; this.objText = t; e.classList.remove('on'); clearTimeout(this.ot); if (t) { e.textContent = t; void e.offsetWidth; e.classList.add('on'); } }
  hint(t, secs = 6) { const e = $('hint'); e.innerHTML = t; e.classList.toggle('on', !!t); this.hintT = t ? secs : 0; }
  prompt(t, k, prog = 0) { const key = (t || '') + k; if (key !== this.lastPrompt) { this.lastPrompt = key; const e = $('prompt'); e.classList.toggle('on', !!t); if (t) e.innerHTML = `<b>${esc(k)}</b><span>${esc(t)}</span>`; $('dot').classList.toggle('hot', !!t); } $('ring').style.setProperty('--p', prog); $('ring').classList.toggle('on', prog > 0); }
  card(big, small = '') { const e = $('card'); e.innerHTML = big || small ? `<h2>${esc(big)}</h2><p>${esc(small)}</p>` : ''; e.classList.toggle('on', !!(big || small)); }
  note(html, cls = '') { this.noteOpen = true; const e = $('note'); $('paper').className = cls; $('paper').innerHTML = html; e.classList.add('on'); }
  closeNote() { this.noteOpen = false; $('note').classList.remove('on'); }
  update(dt) { if (this.subT > 0 && (this.subT -= dt) <= 0) $('sub').className = ''; if (this.hintT > 0 && (this.hintT -= dt) <= 0) $('hint').classList.remove('on'); }
}
