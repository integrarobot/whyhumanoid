// Companies directory: pure filter and search rules, shared by the page, the tests and any later consumer.
// Identity words (names, aliases, tickers) and product words are matched apart. With the component maker role selected,
// a product only counts when its record names this company as the maker of that same product, in the chosen family.
// Without a role, every recorded association stays searchable (a designer, a seller, a robot named in its records).
(function (root) {
  'use strict';
  var fold = function (s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  // "CMP TAC 001", "cmp-tac-001" and "CMPTAC001" are the same code and stay one word.
  var codes = function (s) { return s.replace(/\bcmp[\s\-_]*([a-z]{3})[\s\-_]*(\d{3})(?!\d)/g, ' cmp-$1-$2 '); };
  var split = function (s) { return codes(fold(s)).split(/[^\p{L}\p{N}\-]+/u).map(function (w) { return w.replace(/^-+|-+$/g, ''); }).filter(Boolean); };
  var isCode = function (w) { return /^cmp-/.test(w); };
  // The words of a text: each word and, for hyphenated ones that are not product codes, its parts.
  function words(text) {
    var out = new Set();
    split(text).forEach(function (w) { out.add(w); if (w.indexOf('-') > 0 && !isCode(w)) w.split('-').forEach(function (p) { if (p) out.add(p); }); });
    return Array.from(out);
  }
  var terms = function (query) { return split(query); };
  function has(list, term) {
    if (list.some(function (w) { return w.indexOf(term) === 0; })) return true;
    if (term.indexOf('-') < 0 || isCode(term)) return false;
    return term.split('-').filter(Boolean).every(function (p) { return list.some(function (w) { return w.indexOf(p) === 0; }); });
  }
  var inFamily = function (product, family) { return !family || product.family === family || 'class:' + product.group === family; };

  // data: { products: [{ id, words, family, group }], companies: [{ id: words, roles: [key], countries: [name],
  //         products: [{ i, made }], robots: [{ words, made }] }] }
  // state: { q, roles: [key], scope, country, family }; scope is what an integrator's record establishes about humanoids. Returns null, or { products: [index], robots: [index] } matched.
  function match(company, data, state) {
    var roles = state.roles || [];
    if (!roles.every(function (r) { return company.roles.indexOf(r) >= 0; })) return null;
    if (state.scope && company.scope !== state.scope) return null;
    if (state.country && company.countries.indexOf(state.country) < 0) return null;
    var component = roles.indexOf('component_maker') >= 0;
    var robot = roles.indexOf('robot_maker') >= 0;
    var pool = company.products.filter(function (p) { return (!component || p.made) && inFamily(data.products[p.i], state.family); });
    if (state.family && !pool.length) return null;
    var rest = terms(state.q).filter(function (t) { return !has(company.id, t); });
    var picked = function (list) { return list.map(function (p) { return p.i; }); };
    if (!rest.length) return { products: state.family ? picked(pool) : [], robots: [] };
    // Every remaining word must belong to one product, or to one robot; words are never gathered from several.
    var products = pool.filter(function (p) { var w = data.products[p.i].words; return rest.every(function (t) { return has(w, t); }); });
    var robots = [];
    if (robot || !component) company.robots.forEach(function (r, i) { if ((!robot || r.made) && rest.every(function (t) { return has(r.words, t); })) robots.push(i); });
    return products.length || robots.length ? { products: picked(products), robots: robots } : null;
  }

  // The page's compact data block, expanded once.
  function expand(raw) {
    return {
      products: raw.products.map(function (p) { return { id: p[0], name: p[1], family: raw.families[p[2]][0], group: raw.families[p[2]][1], words: words(p[0] + ' ' + p[1] + ' ' + raw.families[p[2]][0] + ' ' + raw.families[p[2]][2]) }; }),
      companies: raw.companies.map(function (c) {
        return {
          id: words(c.n), roles: raw.roles.filter(function (r, i) { return (c.r || 0) & (1 << i); }),
          scope: c.s === undefined ? null : raw.scopes[c.s],
          countries: (c.c || []).map(function (i) { return raw.countries[i]; }),
          products: (c.p || []).map(function (p) { return { i: p[0], role: raw.product_roles[p[1]][0], made: raw.product_roles[p[1]][1] === 1 }; }),
          robots: (c.m || []).map(function (n) { return { name: n, made: true, words: words(n) }; }).concat((c.a || []).map(function (n) { return { name: n, made: false, words: words(n) }; })),
        };
      }),
    };
  }
  root.WHCompanies = Object.freeze({ words: words, terms: terms, match: match, expand: expand });
})(globalThis);
