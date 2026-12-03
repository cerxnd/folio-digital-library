import './styles/classical.css';
import './styles/app.css';
import { LibraryScene } from './scene.js';
import { searchBooks, coverColor } from './books.js';

const KEY = 'folio-library-v1';
const SW = ['#6b2a22', '#2f4a3a', '#1f2d44', '#8a6a3a', '#4a3a5a', '#2a2622', '#9b3b2f', '#3c5560'];
const GENRES = ['Fiction', 'Non-fiction', 'Poetry', 'History', 'Philosophy', 'Science', 'Biography', 'Essays'];
const STATUSES = ['To read', 'Reading', 'Finished'];

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

// ───────────────────────────── state
const state = { phase: 'intro', goal: '20', goalN: 0, books: {}, modal: null, form: null, hover: null, wide: false, day: false };
try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s) Object.assign(state, { goalN: s.goal || 0, goal: String(s.goal || 20), books: s.books || {}, day: !!s.day });
} catch (e) { /* fresh start */ }
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify({ goal: state.goalN, books: state.books, day: state.day })); }
  catch (e) { console.warn('Could not save library', e); }
};
const doneCount = () => Object.keys(state.books).filter(k => +k < state.goalN).length;

// ───────────────────────────── scene
const scene = new LibraryScene($('stage'), {
  onHover: (s) => { state.hover = s; renderHud(); },
  onPick: (i) => openSlot(i),
  onWideChange: (w) => { state.wide = w; renderHud(); },
});
if (import.meta.env.DEV) window.__folio = scene;

// ───────────────────────────── chrome: top bar, intro, hud
const SUN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
const MOON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

function renderChrome() {
  const shelf = state.phase === 'shelf';
  $('intro').hidden = shelf;
  $('goalReadout').hidden = !shelf;
  $('goalCount').textContent = `${doneCount()} / ${state.goalN}`;
  const tt = $('timeToggle'), label = state.day ? 'Switch to evening' : 'Switch to daylight';
  tt.innerHTML = state.day ? MOON : SUN; tt.title = label; tt.setAttribute('aria-label', label);
  renderHud();
}
function renderHud() {
  const shelf = state.phase === 'shelf', open = state.modal != null;
  $('hud').hidden = !shelf || open;
  if (!shelf) return;
  const done = doneCount(), hb = state.hover != null ? state.books[state.hover] : null;
  $('hint').textContent = state.wide ? 'Drag to look around. Scroll or select a book to return to your shelf.'
    : state.hover != null ? (hb ? `${hb.title}${hb.author ? ' — ' + hb.author : ''}` : `Place ${state.hover + 1} · empty`)
      : (done ? 'Choose a book to add or update its details.' : 'Your shelf is ready. Choose an empty place for your first book.');
  $('viewLabel').textContent = state.wide ? 'Back to my shelf' : 'Wide view';
  $('progress').style.width = state.goalN ? Math.round(done / state.goalN * 100) + '%' : '0%';
}

$('goalInput').value = state.goal;
$('goalInput').addEventListener('input', (e) => { state.goal = e.target.value; });
$('goalInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitGoal(); });
$('reserveBtn').addEventListener('click', () => submitGoal());
document.querySelectorAll('.quick').forEach(b => b.addEventListener('click', () => { state.goal = b.dataset.n; $('goalInput').value = state.goal; }));
$('viewBtn').addEventListener('click', () => scene.setWide(!state.wide));
$('changeGoalBtn').addEventListener('click', () => {
  state.phase = 'intro'; state.hover = null; state.wide = false;
  scene.phase = 'intro'; scene.unfocus(); renderChrome();
});
$('timeToggle').addEventListener('click', () => { state.day = !state.day; scene.setDay(state.day); persist(); renderChrome(); });

function submitGoal() {
  const N = Math.max(1, Math.min(120, parseInt(state.goal, 10) || 0));
  if (!N || !scene.renderer) return;
  const books = {}; Object.keys(state.books).forEach(k => { if (+k < N) books[k] = state.books[k]; });
  Object.assign(state, { goalN: N, goal: String(N), books, phase: 'shelf', wide: false });
  $('goalInput').value = state.goal;
  scene.setBooks(books); scene.reserve(N); scene.phase = 'shelf'; scene.wide = false; scene.focusZone(2.8);
  persist(); renderChrome();
}
function backupAll() {
  const keys = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('folio-')) keys[k] = localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify({ app: 'folio', exportedAt: new Date().toISOString(), keys }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `folio-yedek-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function restoreFrom(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(String(rd.result));
      if (!d || d.app !== 'folio' || typeof d.keys !== 'object') throw new Error('bad');
      const names = Object.keys(d.keys).filter(k => k.startsWith('folio-') && typeof d.keys[k] === 'string');
      if (!names.length) throw new Error('empty');
      if (!confirm('Yedek geri yüklensin mi? Şu anki verin silinmez, ayrı bir yedek anahtara kopyalanır.')) return;
      const stamp = Date.now();
      names.forEach(k => {
        const cur = localStorage.getItem(k);
        if (cur != null) localStorage.setItem(`${k}-geri-yukleme-oncesi-${stamp}`, cur);
        localStorage.setItem(k, d.keys[k]);
      });
      location.reload();
    } catch (e) { alert('Bu dosya geçerli bir Folio yedeği değil.'); }
  };
  rd.readAsText(file);
}
$('backupBtn').addEventListener('click', backupAll);
$('restoreBtn').addEventListener('click', () => $('restoreFile').click());
$('restoreFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) restoreFrom(f); e.target.value = ''; });
// ───────────────────────────── catalogue card
let previewQ = null;
const queuePreview = () => {
  if (previewQ) return;
  previewQ = requestAnimationFrame(() => { previewQ = null; if (state.modal != null) scene.previewSlot(state.modal, { ...state.form }); });
};

function openSlot(i) {
  const b = state.books[i];
  state.form = { title: '', author: '', status: 'Reading', start: today(), end: '', pages: '', current: '', rating: 0, notes: '', tags: [], color: SW[i % SW.length], cover: '', ...(b || {}) };
  state.form.tags = [...(state.form.tags || [])];
  state.modal = i; state.hover = null;
  scene.modalOpen = true; scene.pickSlot(i);
  renderHud();
  // Let the book slide off the shelf before the card lands on top of it.
  setTimeout(() => { if (state.modal === i) renderModal(); }, 420);
}
function closeModal({ keep } = {}) {
  const i = state.modal; if (i == null) return;
  state.modal = null; state.form = null; $('modalRoot').innerHTML = '';
  scene.modalOpen = false; if (!keep) scene.restoreSlot(i); scene.returnSlot(i);
  renderChrome();
}
function saveBook() {
  const i = state.modal, f = { ...state.form };
  if (!f.title.trim()) f.title = 'Untitled';
  state.books = { ...state.books, [i]: f }; persist();
  scene.setBooks(state.books); scene.fillSlot(i, f);
  closeModal({ keep: true });
}
function removeBook() {
  const i = state.modal, books = { ...state.books }; delete books[i];
  state.books = books; persist(); scene.setBooks(books); scene.emptySlot(i);
  closeModal({ keep: true });
}

const STAR = (on) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;

function renderModal() {
  const f = state.form, i = state.modal, canRemove = !!state.books[i];
  $('modalRoot').innerHTML = `
  <div class="backdrop" data-act="backdrop">
    <div class="card-c" role="dialog" aria-modal="true" aria-label="Catalogue card">
      <div class="card-head">
        <span class="card-no">No. ${String(i + 1).padStart(2, '0')}</span>
        <span class="card-kind">Catalogue card</span>
        <button class="btn btn-icon" data-act="close" style="width:28px;height:28px;" aria-label="Close"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
      </div>
      <div class="card-cover-col">
        <div class="plate cover-plate" id="coverPlate"></div>
        <label class="btn btn-secondary cover-btn">
          <span id="coverLabel"></span>
          <input type="file" accept="image/*" id="coverFile" style="display:none;">
        </label>
      </div>
      <div class="card-fields">
        <div class="f-row">
          <span class="f-lab">Title</span>
          <div class="title-wrap">
            <input class="f-in f-title" id="fTitle" value="${esc(f.title)}" placeholder="Search Open Library…" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="suggest">
            <span class="search-spin" id="spin" hidden></span>
            <div class="suggest" id="suggest" role="listbox" hidden></div>
          </div>
        </div>
        <div class="f-row">
          <span class="f-lab">Author</span>
          <input class="f-in f-author" id="fAuthor" value="${esc(f.author)}" placeholder="—">
        </div>
        <div class="f-row dates">
          <span class="f-lab">Started</span>
          <input class="f-in f-date" type="date" id="fStart" value="${esc(f.start)}">
          <span class="f-lab">Finished</span>
          <input class="f-in f-date" type="date" id="fEnd" value="${esc(f.end)}">
        </div>
        <div class="f-row pages">
          <span class="f-lab">Pages</span>
          <input class="f-in f-num" type="number" min="0" id="fCurrent" value="${esc(f.current)}" placeholder="0">
          <span class="f-of">of</span>
          <input class="f-in f-num" type="number" min="0" id="fPages" value="${esc(f.pages)}" placeholder="320">
          <span class="f-pct" id="readPct"></span>
        </div>
        <div class="f-row">
          <span class="f-lab">Status</span>
          <div class="statuses" id="statuses"></div>
        </div>
        <div class="f-row genre">
          <span class="f-lab">Genre</span>
          <div class="genres" id="genres"></div>
        </div>
        <div class="f-row rating">
          <span class="f-lab">Rating</span>
          <div class="stars" id="stars"></div>
          <span></span>
          <div class="swatches" id="swatches"></div>
        </div>
        <div class="f-row notes">
          <span class="f-lab">Notes</span>
          <textarea class="f-notes" id="fNotes" rows="2" placeholder="A line you underlined…">${esc(f.notes)}</textarea>
        </div>
        <div class="card-actions">
          ${canRemove ? '<button class="btn btn-ghost" data-act="remove" style="color:var(--color-accent-700);">Withdraw</button>' : ''}
          <div class="grow"></div>
          <button class="btn btn-secondary" data-act="close">Cancel</button>
          <button class="btn btn-primary" data-act="save">File on shelf</button>
        </div>
      </div>
      <div class="card-hole"></div>
    </div>
  </div>`;
  bindModal();
  renderCardParts();
  if (!f.title) $('fTitle').focus();
}

function renderCardParts() {
  const f = state.form;
  // The drawn cover always sits underneath, so a slow or missing photo never leaves a blank plate.
  $('coverPlate').innerHTML = `<div class="cover-blank" style="background:${esc(f.color)}"><span class="t">${esc(f.title || 'Title')}</span><span class="a">${esc(f.author || 'Author')}</span></div>`
    + (f.cover ? `<img src="${esc(f.cover)}" alt="" onerror="this.remove()">` : '');
  $('coverLabel').textContent = f.cover ? 'Change cover' : 'Upload cover';
  const cur = parseFloat(f.current) || 0, tot = parseFloat(f.pages) || 0;
  $('readPct').textContent = tot > 0 ? Math.min(100, Math.round(cur / tot * 100)) + '%' : '0%';
  $('statuses').innerHTML = STATUSES.map(l => `<button class="${f.status === l ? 'on' : ''}" data-status="${l}">${l}</button>`).join('');
  const tags = f.tags || [], allG = [...GENRES, ...tags.filter(t => !GENRES.includes(t))];
  $('genres').innerHTML = allG.map(g => `<button class="${tags.includes(g) ? 'on' : ''}" data-genre="${esc(g)}">${esc(g)}</button>`).join('');
  $('stars').innerHTML = [1, 2, 3, 4, 5].map(n => `<button data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">${STAR((f.rating || 0) >= n)}</button>`).join('');
  $('swatches').innerHTML = SW.map(c => `<button class="${f.color === c ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Spine colour ${c}"></button>`).join('');
}

function setField(k, v, { preview = false } = {}) {
  state.form[k] = v;
  renderCardParts();
  if (preview) queuePreview();
}

function bindModal() {
  const root = $('modalRoot');
  root.querySelector('.backdrop').addEventListener('click', (e) => { if (e.target.dataset.act === 'backdrop') closeModal(); });
  root.addEventListener('click', onCardClick);
  const text = (id, k, preview) => $(id).addEventListener('input', (e) => { state.form[k] = e.target.value; if (k === 'title' || k === 'author' || k === 'current' || k === 'pages') renderCardParts(); if (preview) queuePreview(); });
  text('fAuthor', 'author', true); text('fStart', 'start'); text('fEnd', 'end');
  text('fCurrent', 'current'); text('fPages', 'pages'); text('fNotes', 'notes');
  $('fTitle').addEventListener('input', (e) => { state.form.title = e.target.value; renderCardParts(); queuePreview(); scheduleSearch(); });
  $('fTitle').addEventListener('keydown', onTitleKey);
  $('fTitle').addEventListener('blur', () => setTimeout(hideSuggest, 150));
  $('coverFile').addEventListener('change', onCoverFile);
}

function onCardClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset, f = state.form;
  if (d.act === 'close') return closeModal();
  if (d.act === 'save') return saveBook();
  if (d.act === 'remove') return removeBook();
  if (d.status) {
    if (d.status === 'Finished' && !f.end) { f.end = today(); $('fEnd').value = f.end; }
    return setField('status', d.status);
  }
  if (d.genre) { const tags = f.tags || []; return setField('tags', tags.includes(d.genre) ? tags.filter(x => x !== d.genre) : [...tags, d.genre]); }
  if (d.star) { const n = +d.star; return setField('rating', f.rating === n ? 0 : n); }
  if (d.color) return setField('color', d.color, { preview: true });
  if (d.pick != null) return applyResult(+d.pick);
}

function onCoverFile(e) {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 520 / img.width), c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', .85);
      coverColor(url).then(col => { if (!state.form) return; state.form.cover = url; if (col) state.form.color = col; renderCardParts(); queuePreview(); });
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(file);
}

// ───────────────────────────── Open Library search in the Title field
let searchT = null, searchCtl = null, results = [], active = -1;
function scheduleSearch() {
  clearTimeout(searchT);
  const q = state.form.title.trim();
  if (q.length < 3) { hideSuggest(); return; }
  searchT = setTimeout(() => runSearch(q), 350);
}
async function runSearch(q) {
  if (searchCtl) searchCtl.abort();
  searchCtl = new AbortController();
  $('spin').hidden = false;
  try {
    results = await searchBooks(q, { signal: searchCtl.signal });
    active = -1; showSuggest();
  } catch (e) {
    if (e.name !== 'AbortError') { results = []; showSuggest('Open Library could not be reached. You can still type the details yourself.'); }
  } finally { if ($('spin')) $('spin').hidden = true; }
}
function showSuggest(msg) {
  const el = $('suggest'); if (!el || state.modal == null) return;
  el.innerHTML = msg ? `<div class="s-empty">${esc(msg)}</div>`
    : results.length ? results.map((r, k) => `
      <button type="button" role="option" data-pick="${k}" class="${k === active ? 'active' : ''}" onmousedown="event.preventDefault()">
        ${r.thumb ? `<img class="thumb" src="${esc(r.thumb)}" alt="" loading="lazy">` : '<span class="thumb"></span>'}
        <span style="min-width:0"><div class="s-t">${esc(r.title)}</div><div class="s-a">${esc(r.author || 'Unknown author')}</div></span>
        <span class="s-y">${esc(r.year)}</span>
      </button>`).join('') + '<div class="s-foot">From Open Library</div>'
      : '<div class="s-empty">No matches. Keep typing, or fill the card in by hand.</div>';
  el.hidden = false; $('fTitle').setAttribute('aria-expanded', 'true');
}
function hideSuggest() {
  clearTimeout(searchT); if (searchCtl) searchCtl.abort();
  const el = $('suggest'); if (el) { el.hidden = true; el.innerHTML = ''; }
  if ($('fTitle')) $('fTitle').setAttribute('aria-expanded', 'false');
  if ($('spin')) $('spin').hidden = true;
}
function onTitleKey(e) {
  const open = !$('suggest').hidden && results.length;
  if (e.key === 'ArrowDown' && open) { e.preventDefault(); active = (active + 1) % results.length; showSuggest(); }
  else if (e.key === 'ArrowUp' && open) { e.preventDefault(); active = (active - 1 + results.length) % results.length; showSuggest(); }
  else if (e.key === 'Enter' && open && active >= 0) { e.preventDefault(); applyResult(active); }
  else if (e.key === 'Escape' && !$('suggest').hidden) { e.stopPropagation(); hideSuggest(); }
}
function applyResult(k) {
  const r = results[k]; if (!r || !state.form) return;
  const f = state.form;
  Object.assign(f, { title: r.title, author: r.author, olKey: r.key });
  if (r.pages) f.pages = String(r.pages);
  if (r.cover) f.cover = r.cover;
  if (r.genres.length) f.tags = [...new Set([...(f.tags || []), ...r.genres])];
  $('fTitle').value = f.title; $('fAuthor').value = f.author; $('fPages').value = f.pages;
  hideSuggest(); renderCardParts(); queuePreview();
  if (r.cover) coverColor(r.cover).then(col => { if (col && state.form && state.form.cover === r.cover) { state.form.color = col; renderCardParts(); queuePreview(); } });
}

window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.modal != null) closeModal(); });

// ───────────────────────────── boot
scene.day = state.day;
scene.init({ goalN: state.goalN, books: state.books }).then(() => {
  $('loading').hidden = true;
  if (state.goalN > 0) state.phase = 'shelf';
  renderChrome();
}).catch((err) => {
  console.error(err);
  $('loading').textContent = 'The library could not open — WebGL may be unavailable in this browser.';
});
