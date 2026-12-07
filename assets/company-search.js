// Public company identities only. Names and aliases come from the same model as /companies/.
// Match company names rather than mentions in descriptions; a product query must keep its own results.
(function (root) {
  'use strict';
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '); };
  function match(profiles, query) {
    var q = norm(query);
    if (q.length < 2) return [];
    var terms = q.split(' ');
    return (profiles || []).map(function (p) {
      var names = [p.name].concat(p.names || []).map(norm).filter(Boolean);
      var rank = names.includes(q) || (p.tickers || []).some(function (t) { return norm(t) === q; }) ? 0
        : names.some(function (n) { return n.startsWith(q); }) ? 1
        : names.some(function (n) { return terms.every(function (t) { return n.split(' ').some(function (w) { return w.startsWith(t); }); }); }) ? 2 : 3;
      return { profile: p, rank: rank };
    }).filter(function (x) { return x.rank < 3; })
      .sort(function (a, b) { return a.rank - b.rank || a.profile.name.localeCompare(b.profile.name); })
      .map(function (x) { return x.profile; });
  }
  root.WHCompanySearch = Object.freeze({ match: match });
})(globalThis);
