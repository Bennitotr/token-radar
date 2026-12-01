// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable/sortable table, a per-protocol detail drawer with
// the model's own inputs and the farm plan, plus a Live-token view. No network: every byte
// it shows is already in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var meta = document.getElementById('meta');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The model in one function: the page recomputes a row from the snapshot figures and
  // shows the same number board.json carries, so the arithmetic is visibly shared.
  function impliedOf(row, m) {
    var g = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, g));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * m.base_multiple * growthMult * maturity));
  }

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    }
    if (kids) kids.forEach(function (c) { node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return node;
  }

  if (meta) {
    meta.textContent =
      'Snapshot ' + DATA.as_of + ' · floor ' + fmtUsd(DATA.floor_usd) +
      ' · ' + DATA.watchlist_size + ' on the watchlist · ' + DATA.board_size + ' ranked (' +
      DATA.early_size + ' early finds) · ' + DATA.live_size + ' live tokens · model ' + DATA.model_version;
  }

  var categories = ['all'];
  DATA.rows.forEach(function (r) { if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category); });
  categories.sort();

  function buildControls() {
    var wrap = el('div', { class: 'controls' });
    var search = el('input', { type: 'search', placeholder: 'Filter by name, chain or category…', 'aria-label': 'Filter protocols' });
    search.value = state.q;
    search.addEventListener('input', function () { state.q = search.value.toLowerCase(); render(); });

    var sel = el('select', { 'aria-label': 'Category' });
    categories.forEach(function (c) {
      var o = el('option', { value: c, text: c === 'all' ? 'All categories' : c });
      if (c === state.category) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () { state.category = sel.value; render(); });

    var tabs = el('div', { class: 'tabs', role: 'tablist' });
    [['pre-token', 'Pre-token board'], ['live', 'Live tokens']].forEach(function (pair) {
      var t = el('button', { class: 'tab', role: 'tab', 'aria-selected': state.tab === pair[0] ? 'true' : 'false', text: pair[1] });
      t.addEventListener('click', function () {
        state.tab = pair[0];
        Array.prototype.forEach.call(tabs.children, function (c) { c.setAttribute('aria-selected', c === t ? 'true' : 'false'); });
        render();
      });
      tabs.appendChild(t);
    });

    wrap.appendChild(search);
    wrap.appendChild(sel);
    wrap.appendChild(tabs);
    return wrap;
  }

  function sortRows(rows) {
    var dir = state.dir;
    return rows.slice().sort(function (a, b) {
      var va, vb;
      var key = state.sort;
      if (key === 'name') { va = a.name; vb = b.name; return dir * (va < vb ? -1 : va > vb ? 1 : 0); }
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'change') { va = a.change_7d == null ? -1e18 : a.change_7d; vb = b.change_7d == null ? -1e18 : b.change_7d; }
      else if (key === 'age') { va = a.age_days == null ? -1 : a.age_days; vb = b.age_days == null ? -1 : b.age_days; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return dir * (va - vb);
    });
  }

  function header(label, key, cls) {
    var th = el('th', { class: cls || '' }, [label]);
    th.addEventListener('click', function () {
      if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
      render();
    });
    return th;
  }

  function preTokenTable(rows) {
    var table = el('table');
    var thead = el('thead');
    var hr = el('tr');
    hr.appendChild(el('th', { class: 'rank' }, ['#']));
    hr.appendChild(header('Protocol', 'name'));
    hr.appendChild(header('TVL', 'tvl', 'num'));
    hr.appendChild(header('7d', 'change', 'num'));
    hr.appendChild(header('Age', 'age', 'num hide-sm'));
    hr.appendChild(header('Implied value', 'implied', 'num'));
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    rows.forEach(function (r) {
      var tr = el('tr');
      tr.addEventListener('click', function () { openDrawer(r); });
      tr.appendChild(el('td', { class: 'rank', text: String(r.rank) }));
      var nameTd = el('td');
      nameTd.appendChild(el('div', { class: 'name', text: r.name }));
      var sub = el('div', { class: 'sub' });
      (r.chains || []).slice(0, 3).forEach(function (c) { sub.appendChild(el('span', { class: 'chip', text: c })); });
      nameTd.appendChild(sub);
      tr.appendChild(nameTd);
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      var ch = r.change_7d;
      var chTd = el('td', { class: 'num ' + (ch == null ? '' : ch >= 0 ? 'up' : 'down'), text: fmtPct(ch) });
      tr.appendChild(chTd);
      tr.appendChild(el('td', { class: 'num hide-sm', text: fmtAge(r.age_days) }));
      var imp = impliedOf(r, DATA.model);
      var impTd = el('td', { class: 'num' });
      impTd.appendChild(el('span', { class: 'imp', text: fmtUsd(imp) }));
      tr.appendChild(impTd);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function liveTable(rows) {
    var table = el('table');
    var thead = el('thead');
    var hr = el('tr');
    hr.appendChild(el('th', { class: 'rank' }, ['#']));
    hr.appendChild(header('Protocol', 'name'));
    hr.appendChild(header('TVL', 'tvl', 'num'));
    hr.appendChild(header('Market cap', 'tvl', 'num'));
    hr.appendChild(header('7d', 'change', 'num'));
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    rows.forEach(function (r, i) {
      var tr = el('tr');
      tr.appendChild(el('td', { class: 'rank', text: String(i + 1) }));
      var nameTd = el('td');
      nameTd.appendChild(el('div', { class: 'name', text: r.name }));
      var sub = el('div', { class: 'sub' });
      (r.chains || []).slice(0, 3).forEach(function (c) { sub.appendChild(el('span', { class: 'chip', text: c })); });
      if (r.category) sub.appendChild(el('span', { class: 'chip', text: r.category }));
      nameTd.appendChild(sub);
      tr.appendChild(nameTd);
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
      var ch = r.change_7d;
      tr.appendChild(el('td', { class: 'num ' + (ch == null ? '' : ch >= 0 ? 'up' : 'down'), text: fmtPct(ch) }));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    return table;
  }

  function matches(r) {
    if (state.category !== 'all' && r.category !== state.category) return false;
    if (!state.q) return true;
    var hay = (r.name + ' ' + (r.chains || []).join(' ') + ' ' + (r.category || '')).toLowerCase();
    return hay.indexOf(state.q) >= 0;
  }

  function render() {
    app.innerHTML = '';
    app.appendChild(buildControls());
    var summary = el('p', { class: 'summary' });
    if (state.tab === 'pre-token') {
      var rows = sortRows(DATA.rows.filter(matches));
      summary.appendChild(el('b', { text: String(rows.length) }));
      summary.appendChild(document.createTextNode(' of ' + DATA.board_size + ' ranked protocols · click a row for its farm plan · implied value = TVL × model'));
      app.appendChild(summary);
      app.appendChild(rows.length ? preTokenTable(rows) : el('div', { class: 'empty', text: 'No protocols match this filter.' }));
    } else {
      var live = DATA.live.filter(matches);
      summary.appendChild(el('b', { text: String(live.length) }));
      summary.appendChild(document.createTextNode(' live-token protocols, shown at the market’s own value (not ranked by the model)'));
      app.appendChild(summary);
      app.appendChild(live.length ? liveTable(live) : el('div', { class: 'empty', text: 'No live tokens match this filter.' }));
    }
  }

  var scrim = el('div', { class: 'drawer-scrim' });
  var drawer = el('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Protocol detail' });
  document.body.appendChild(scrim);
  document.body.appendChild(drawer);

  function farmStepsFor(r) {
    // Mirror lib/model.ts farmSteps so the drawer shows the plan without a second data copy.
    var chain = (r.chains && r.chains.length) ? r.chains[0] : 'its main chain';
    var cap = r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50;
    var age = r.age_days;
    var hold = age == null ? 30 : age < 180 ? 60 : age < 365 ? 45 : 30;
    var c = (r.category || '').toLowerCase();
    var action;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) action = 'Supply $' + cap + ' of USDC to ' + r.name + ' on ' + chain + ' and keep the position open.';
    else if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0) action = 'Provide $' + cap + ' of liquidity to ' + r.name + '’s main pool on ' + chain + ' and keep it open.';
    else if (c.indexOf('bridge') >= 0) action = 'Bridge $' + cap + ' of USDC to ' + chain + ' through ' + r.name + ' and use the funds in its app.';
    else if (c.indexOf('stak') >= 0) action = 'Stake $' + cap + ' of the chain’s staking asset through ' + r.name + ' and keep the receipt.';
    else if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) action = 'Deposit $' + cap + ' of USDC as margin on ' + r.name + ' and open one small hedge.';
    else if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) action = 'Deposit $' + cap + ' into a ' + r.name + ' vault on ' + chain + ' and keep the shares.';
    else action = 'Deposit $' + cap + ' of USDC into ' + r.name + ' on ' + chain + ' and keep the position open.';
    return [
      'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      action,
      'Make one qualifying action each week — a deposit, a borrow, a swap or a vote.',
      'Hold the position for at least ' + hold + ' days so the activity spans more than one snapshot.',
      'Before you withdraw, open the protocol’s own points page and claim only from the link it publishes.',
      'Log the wallet, the dates and every transaction so you can repeat or unwind the position.'
    ];
  }

  function openDrawer(r) {
    state.selected = r;
    drawer.innerHTML = '';
    var closeBtn = el('button', { class: 'close', 'aria-label': 'Close', text: '×' });
    closeBtn.addEventListener('click', closeDrawer);
    drawer.appendChild(closeBtn);
    drawer.appendChild(el('h2', { text: r.name }));
    var sub = el('div', { class: 'sub' });
    (r.chains || []).forEach(function (c) { sub.appendChild(el('span', { class: 'chip', text: c })); });
    if (r.category) sub.appendChild(el('span', { class: 'chip', text: r.category }));
    drawer.appendChild(sub);

    var kv = el('dl', { class: 'kv' });
    function row(k, v) { kv.appendChild(el('dt', { text: k })); kv.appendChild(el('dd', { text: v })); }
    row('Rank', '#' + r.rank);
    row('TVL', fmtUsd(r.tvl_usd));
    row('7d change', fmtPct(r.change_7d));
    row('Age', fmtAge(r.age_days));
    row('Implied value', fmtUsd(impliedOf(r, DATA.model)));
    row('Growth ×', r.growth_multiplier + '×');
    row('Maturity ×', r.maturity_multiplier + '×');
    drawer.appendChild(kv);

    drawer.appendChild(el('div', { class: 'section-h', text: 'How to farm it' }));
    var ol = el('ol', { class: 'steps' });
    farmStepsFor(r).forEach(function (s) { ol.appendChild(el('li', { text: s })); });
    drawer.appendChild(ol);

    drawer.classList.add('open');
    scrim.classList.add('open');
  }
  function closeDrawer() {
    drawer.classList.remove('open');
    scrim.classList.remove('open');
    state.selected = null;
  }
  scrim.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  app.setAttribute('aria-busy', 'false');
  render();
})();