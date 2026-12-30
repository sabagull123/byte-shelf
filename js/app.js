// Wrapped so nothing leaks into the global scope.
(() => {
  const { loadBooks, validateBooks, filterBooks, sortBooks, paginate } = globalThis.Library;

  const DATA_URL = './data/books.json';
  const THEME_KEY = 'byte-shelf-theme';
  const BADGES = {
    Fantasy: 'badge-violet',
    'Science Fiction': 'badge-cyan',
    Mystery: 'badge-pink',
    Historical: 'badge-amber',
    'Self-Help': 'badge-lime',
    Nonfiction: 'badge-blue',
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    search: $('search'), category: $('category'), sortSelect: $('sort-select'),
    clear: $('clear-filters'), emptyClear: $('empty-clear'),
    loading: $('loading'), error: $('error'), errorMessage: $('error-message'), retry: $('retry'),
    empty: $('empty'), results: $('results'), rows: $('book-rows'), cards: $('book-cards'),
    pagination: $('pagination'), prev: $('prev'), next: $('next'),
    pageStatus: $('page-status'), announcer: $('announcer'), heading: $('collection-heading'),
  };

  const state = { books: [], query: '', category: '', sortKey: 'title', direction: 'asc', page: 1 };

  /** Browsers block fetch() for pages opened from disk, so use the bundled copy there only. */
  async function getBooks() {
    if (location.protocol === 'file:') return validateBooks(globalThis.BOOKS_FALLBACK);
    return loadBooks(DATA_URL);
  }

  /* ---------- helpers ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** Adds text to a node, wrapping search matches in <mark>. Never uses innerHTML. */
  function highlighted(node, text) {
    const needle = state.query.trim().toLowerCase();
    const at = needle ? text.toLowerCase().indexOf(needle) : -1;
    if (at < 0) node.textContent = text;
    else node.append(text.slice(0, at), el('mark', 'match', text.slice(at, at + needle.length)), text.slice(at + needle.length));
    return node;
  }

  const badge = (category) => el('span', `badge ${BADGES[category] ?? 'badge-blue'}`, category);

  /* ---------- rendering ---------- */
  function row(book) {
    const tr = el('tr', 'table-row');
    const title = highlighted(el('th', 'cell font-semibold text-ink'), book.title);
    title.scope = 'row';
    const category = el('td', 'cell');
    category.append(badge(book.category));
    tr.append(title, highlighted(el('td', 'cell text-muted'), book.author), category, el('td', 'cell tabular-nums', book.year));
    return tr;
  }

  function card(book) {
    const li = el('li', `book-card ${BADGES[book.category] ?? 'badge-blue'}-edge`);
    const meta = el('div', 'mt-3 flex flex-wrap items-center justify-between gap-2');
    meta.append(badge(book.category), el('span', 'text-sm tabular-nums text-muted', `Published ${book.year}`));
    li.append(
      highlighted(el('h3', 'text-lg font-semibold text-ink'), book.title),
      highlighted(el('p', 'text-muted'), book.author),
      meta,
    );
    return li;
  }

  function renderSortState() {
    document.querySelectorAll('th[data-sort]').forEach((th) => {
      const active = th.dataset.sort === state.sortKey;
      if (active) th.setAttribute('aria-sort', state.direction === 'asc' ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
      th.querySelector('.sort-icon').textContent = active ? (state.direction === 'asc' ? '▲' : '▼') : '↕';
    });
    els.sortSelect.value = `${state.sortKey}-${state.direction}`;
  }

  function render() {
    const filtered = filterBooks(state.books, state);
    const view = paginate(sortBooks(filtered, state.sortKey, state.direction), state.page);
    state.page = view.page;

    els.rows.replaceChildren(...view.items.map(row));
    els.cards.replaceChildren(...view.items.map(card));
    els.results.hidden = view.total === 0;
    els.empty.hidden = view.total !== 0;

    const summary = `Page ${view.page} of ${view.totalPages} · ${view.total} ${view.total === 1 ? 'result' : 'results'}`;
    els.pageStatus.textContent = view.total ? `${summary} (showing ${view.from}–${view.to})` : summary;

    // Don't strand keyboard users on a button that is about to be disabled.
    const focused = document.activeElement;
    els.prev.disabled = !view.hasPrevious;
    els.next.disabled = !view.hasNext;
    if (focused === els.prev && els.prev.disabled) (els.next.disabled ? els.heading : els.next).focus();
    if (focused === els.next && els.next.disabled) (els.prev.disabled ? els.heading : els.prev).focus();

    els.clear.disabled = !state.query && !state.category;
    els.announcer.textContent = view.total ? summary : 'No books match your search and filter.';
    renderSortState();
  }

  function fillStats() {
    const years = state.books.map((b) => b.year);
    const categories = [...new Set(state.books.map((b) => b.category))].sort();
    $('stat-books').textContent = state.books.length;
    $('stat-authors').textContent = new Set(state.books.map((b) => b.author)).size;
    $('stat-categories').textContent = categories.length;
    $('stat-years').textContent = `${Math.min(...years)}–${Math.max(...years)}`;
    els.category.replaceChildren(new Option('All categories', ''), ...categories.map((c) => new Option(c, c)));
    els.category.value = state.category;
  }

  /* ---------- loading and recovery ---------- */
  function setControlsDisabled(disabled) {
    [els.search, els.category, els.sortSelect, ...document.querySelectorAll('.sort-button')].forEach((c) => {
      c.disabled = disabled;
    });
  }

  async function load({ fromRetry = false } = {}) {
    els.error.hidden = true;
    els.results.hidden = true;
    els.empty.hidden = true;
    els.pagination.hidden = true;
    els.loading.hidden = false;
    setControlsDisabled(true);
    try {
      state.books = await getBooks();
      fillStats();
      setControlsDisabled(false);
      els.pagination.hidden = false;
      render();
      if (fromRetry) els.search.focus();
    } catch (error) {
      els.errorMessage.textContent = error.message;
      els.error.hidden = false;
      if (fromRetry) els.retry.focus();
    } finally {
      els.loading.hidden = true;
    }
  }

  /* ---------- events ---------- */
  function update(changes) {
    Object.assign(state, changes);
    render();
  }

  function clearFilters() {
    els.search.value = '';
    els.category.value = '';
    update({ query: '', category: '', page: 1 });
    els.search.focus();
  }

  els.search.addEventListener('input', () => update({ query: els.search.value, page: 1 }));
  els.category.addEventListener('change', () => update({ category: els.category.value, page: 1 }));
  els.sortSelect.addEventListener('change', () => {
    const [sortKey, direction] = els.sortSelect.value.split('-');
    update({ sortKey, direction });
  });
  document.querySelectorAll('.sort-button').forEach((button) => {
    button.addEventListener('click', () => {
      const sortKey = button.closest('th').dataset.sort;
      const direction = state.sortKey === sortKey && state.direction === 'asc' ? 'desc' : 'asc';
      update({ sortKey, direction });
    });
  });
  els.prev.addEventListener('click', () => update({ page: state.page - 1 }));
  els.next.addEventListener('click', () => update({ page: state.page + 1 }));
  els.clear.addEventListener('click', clearFilters);
  els.emptyClear.addEventListener('click', clearFilters);
  els.retry.addEventListener('click', () => load({ fromRetry: true }));

  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (event.key === '/' && !typing && !els.search.disabled) {
      event.preventDefault();
      els.search.focus();
    } else if (event.key === 'Escape' && document.activeElement === els.search && els.search.value) {
      event.preventDefault();
      els.search.value = '';
      update({ query: '', page: 1 });
    }
  });

  /* ---------- neon themes (storage is optional) ---------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('input[name="theme"]').forEach((r) => (r.checked = r.value === theme));
  }
  let savedTheme = 'cyber';
  try {
    savedTheme = localStorage.getItem(THEME_KEY) || savedTheme;
  } catch { /* storage blocked: keep the default */ }
  applyTheme(['cyber', 'synthwave', 'aurora'].includes(savedTheme) ? savedTheme : 'cyber');
  document.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      applyTheme(radio.value);
      try { localStorage.setItem(THEME_KEY, radio.value); } catch { /* ignore */ }
    });
  });

  load();
})();
