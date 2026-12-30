// Pure logic: no DOM access, so it can be unit-tested with `node --test`.
// A classic script (not a module) so the page also works when opened from disk.
(() => {
  const PAGE_SIZE = 6;

  /** Returns the list of books, or throws an Error describing the first problem. */
  function validateBooks(data) {
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Expected a non-empty list of books.');
    }
    const ids = new Set();
    data.forEach((book, index) => {
      const where = `Book #${index + 1}`;
      if (!book || typeof book !== 'object') throw new Error(`${where} is not an object.`);
      for (const key of ['title', 'author', 'category']) {
        if (typeof book[key] !== 'string' || !book[key].trim()) {
          throw new Error(`${where} has a missing or empty "${key}".`);
        }
      }
      if (!Number.isInteger(book.year)) throw new Error(`${where} has an invalid "year".`);
      if (book.id !== undefined) {
        if (ids.has(book.id)) throw new Error(`${where} repeats id ${book.id}.`);
        ids.add(book.id);
      }
    });
    return data;
  }

  async function loadBooks(url, fetchImpl = fetch) {
    let response;
    try {
      response = await fetchImpl(url, { cache: 'no-store' });
    } catch {
      throw new Error('Could not reach the book file. Check your connection and that a local server is running.');
    }
    if (!response.ok) throw new Error(`The book file could not be loaded (HTTP ${response.status}).`);
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('The book file is not valid JSON. Fix data/books.json, then retry.');
    }
    return validateBooks(data);
  }

  /** Case-insensitive search over title and author, combined with an exact category match. */
  function filterBooks(books, { query = '', category = '' } = {}) {
    const needle = query.trim().toLowerCase();
    return books.filter(
      (b) =>
        (!category || b.category === category) &&
        (!needle || b.title.toLowerCase().includes(needle) || b.author.toLowerCase().includes(needle)),
    );
  }

  function sortBooks(books, key = 'title', direction = 'asc') {
    const sign = direction === 'desc' ? -1 : 1;
    return [...books].sort((a, b) => {
      const primary = key === 'year' ? a.year - b.year : a.title.localeCompare(b.title);
      // Equal years always fall back to A–Z so the order is predictable.
      return primary * sign || a.title.localeCompare(b.title);
    });
  }

  function paginate(items, page = 1, size = PAGE_SIZE) {
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / size));
    const current = Math.min(Math.max(1, page), totalPages);
    const start = (current - 1) * size;
    const pageItems = items.slice(start, start + size);
    return {
      items: pageItems,
      page: current,
      totalPages,
      total,
      from: total ? start + 1 : 0,
      to: start + pageItems.length,
      hasPrevious: current > 1,
      hasNext: current < totalPages,
    };
  }

  globalThis.Library = { PAGE_SIZE, validateBooks, loadBooks, filterBooks, sortBooks, paginate };
})();
