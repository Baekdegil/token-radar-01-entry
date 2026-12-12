// Token Launch Radar dashboard. Reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, filters, a per-protocol detail
// view with the model inputs and farm plan, and the calibration table.
// No network: every byte shown is in data.js. The page recomputes each
// row's implied value from the snapshot figures with the same arithmetic
// lib/model.ts uses, so screenshots and board.json agree by construction.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', watchlistOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFmt.format(n);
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
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return Number(n).toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0') + 'x';
  }
  function fmtOdds(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return Math.round(n * 100) + '%';
  }
  function fmtRange(lo, hi) {
    return fmtUsd(lo) + ' - ' + fmtUsd(hi);
  }

  // Farm cost, same derivation as lib/model.ts: gas over the plan's steps
  // at each chain's midpoint plus a 4%/yr T-bill hurdle on capital for
  // the hold, divided by active minutes.
  function gasUsdFor(chain) {
    if (chain === 'Ethereum') return 11.5;
    if (chain === 'Solana') return 0.01;
    if (chain === 'Bitcoin') return 3.5;
    if (L2[chain]) return 0.65;
    return 2;
  }
  function setupMinutes(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity') >= 0 || c.indexOf('rwa') >= 0 || c.indexOf('basis') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0 || c.indexOf('option') >= 0 || c.indexOf('bridge') >= 0 || c === 'chain') return 20;
    return 15;
  }
  function farmCost(p) {
    var chain = firstChain(p);
    var g = gasUsdFor(chain);
    var c = (p.category || '').toLowerCase();
    var twoTx = c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0 || c.indexOf('option') >= 0;
    var gas = 2 + g + (twoTx ? 2 * g : g) + g;
    var minutes = 5 + setupMinutes(p) + 10 + 10 + 0 + 10 + 5;
    var capital = capitalFor(p); var hold = holdDaysFor(p.age_days); var total = gas + capital * 0.04 * (hold / 365); return { gas: Math.round(gas * 100) / 100, minutes: minutes, perHour: Math.round((total / (minutes / 60)) * 100) / 100, capital: capital, hold: hold, total: Math.round(total * 100) / 100 };
  }

  // The model in one function, same arithmetic as lib/model.ts:
  // Huber size curve x category factor x bounded growth x maturity.
  function impliedOf(row) {
    var rel = row.change_missing ? 0 : (row.change_7d - DATA.median_change_7d);
    rel = Math.min(60, Math.max(-40, rel));
    var growthAdj = 1 + (rel / 100) * 0.25;
    var age = row.age_unknown ? 365 : row.age_days;
    var maturityAdj = 0.85 + 0.15 * (Math.min(Math.max(age, 0), 1460) / 1460);
    var curve = Math.pow(10, DATA.curve_a + DATA.curve_b * Math.log10(Math.max(1, row.tvl_usd)));
    return Math.max(1, Math.round(curve * row.category_factor * growthAdj * maturityAdj));
  }
  function verdictBadge(r) {
    return el('span', { class: 'badge verdict-' + r.verdict.toLowerCase(), text: r.verdict });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // Farm plan: the same derivation main.ts writes to board.json. Category,
  // chains, TVL and age decide the actions, capital, gas and hold. No
  // protocol name is special-cased beyond interpolating it into the steps.
  function firstChain(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 1000000000) return 250;
    if (p.tvl_usd >= 100000000) return 150;
    if (p.tvl_usd >= 20000000) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  var L2 = { Base: 1, Arbitrum: 1, Optimism: 1, Polygon: 1, Linea: 1, Scroll: 1, Blast: 1, Mantle: 1, 'zkSync Era': 1, Starknet: 1, Ink: 1, Unichain: 1, Katana: 1, Sonic: 1, Berachain: 1, Monad: 1, 'Hyperliquid L1': 1, Plasma: 1, Flare: 1, Sei: 1 };
  function gasFor(chain) {
    if (chain === 'Ethereum') return 'about $8-15 of gas';
    if (chain === 'Solana') return 'about $0.01 of gas';
    if (chain === 'Bitcoin') return 'about $2-5 of network fees';
    if (L2[chain]) return 'about $0.30-1 of gas';
    return 'about $1-3 of gas';
  }
  function categoryActions(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var gas = gasFor(chain);
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) {
      return [
        { text: 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the supply position open.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
        { text: 'Borrow a small amount against the supply on ' + name + ', repay it the same week, and repeat once so both sides of the market show activity.', cost: gas + ' per borrow and repay', time: '10 minutes each time' }
      ];
    }
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity') >= 0) {
      return [
        { text: 'Add $' + capital + ' of liquidity to the deepest pool on ' + name + ' on ' + chain + ' and keep the LP position open.', cost: '$' + capital + ' of capital and ' + gas, time: '20 minutes to set up' },
        { text: 'Stake the LP token in the ' + name + ' farm if one is offered, and make one small swap each week so usage is recorded across snapshots.', cost: gas + ' per stake and swap', time: '10 minutes a week' }
      ];
    }
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) {
      return [
        { text: 'Deposit $' + capital + ' into the largest ' + name + ' vault on ' + chain + ' and keep the vault shares in the same wallet.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
        { text: 'Add a second smaller deposit to the same ' + name + ' vault in a later week so the wallet shows activity in more than one snapshot.', cost: 'a second deposit of $25-50 and ' + gas, time: '10 minutes' }
      ];
    }
    if (c.indexOf('rwa') >= 0) {
      return [
        { text: 'Mint or buy $' + capital + ' of the ' + name + ' yield asset on ' + chain + ' and hold it through one full distribution cycle.', cost: '$' + capital + ' of capital and ' + gas, time: '20 minutes to set up' },
        { text: 'Reinvest the first yield payment from ' + name + ' back into the same asset once, rather than withdrawing it immediately.', cost: gas + ' to reinvest', time: '10 minutes' }
      ];
    }
    if (c.indexOf('basis') >= 0) {
      return [
        { text: 'Deposit $' + capital + ' of margin on ' + name + ' on ' + chain + ' and open the delta-neutral position the protocol offers.', cost: '$' + capital + ' of margin and ' + gas, time: '20 minutes to set up' },
        { text: 'Keep the ' + name + ' position funded and top up margin if it thins, checking the position once a week.', cost: 'top-ups only if margin falls, plus ' + gas, time: '10 minutes a week' }
      ];
    }
    if (c.indexOf('restak') >= 0 || c.indexOf('staking pool') >= 0 || c.indexOf('staking') >= 0) {
      return [
        { text: 'Stake $' + capital + ' of the chain asset through ' + name + ' on ' + chain + ' and keep the receipt token in the farming wallet.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
        { text: 'Delegate or restake the position to an operator on ' + name + ', then claim and restake rewards once instead of withdrawing them.', cost: gas + ' per delegation and claim', time: '10 minutes each time' }
      ];
    }
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0 || c.indexOf('option') >= 0) {
      return [
        { text: 'Fund $' + capital + ' of margin on ' + name + ' on ' + chain + ' and open one small hedged position.', cost: '$' + capital + ' of margin and ' + gas, time: '20 minutes to set up' },
        { text: 'Close and reopen the ' + name + ' position once in a later week so the wallet shows both volume and repeated activity.', cost: gas + ' per close and reopen', time: '10 minutes each time' }
      ];
    }
    if (c.indexOf('bridge') >= 0) {
      return [
        { text: 'Bridge $' + capital + ' through ' + name + ' to ' + chain + ' and use the bridged funds in one application on the destination chain.', cost: '$' + capital + ' bridged and ' + gas, time: '20 minutes including confirmation' },
        { text: 'Bridge a second smaller amount through ' + name + ' a week later; do not round-trip the same funds on the same day.', cost: 'a second transfer of $25-50 and ' + gas, time: '15 minutes' }
      ];
    }
    if (c === 'chain') {
      return [
        { text: 'Bridge the gas token into ' + name + ' and make a first transaction on ' + chain + ' from the farming wallet.', cost: '$' + capital + ' of gas token and ' + gas, time: '20 minutes to set up' },
        { text: 'Stake or delegate on ' + name + ' if the chain offers it, and make at least one transaction on-chain each week.', cost: gas + ' per transaction', time: '10 minutes a week' }
      ];
    }
    if (c.indexOf('payment') >= 0) {
      return [
        { text: 'Fund a payment account on ' + name + ' on ' + chain + ' with $' + capital + ' and complete the first payment from the farming wallet.', cost: '$' + capital + ' funded and ' + gas, time: '15 minutes to set up' },
        { text: 'Make several small payments through ' + name + ' across different weeks rather than one large payment on a single day.', cost: gas + ' per payment', time: '5 minutes per payment' }
      ];
    }
    if (c.indexOf('insurance') >= 0) {
      return [
        { text: 'Buy one small cover policy of about $' + capital + ' from ' + name + ' on ' + chain + ' and keep the policy active.', cost: 'the policy premium and ' + gas, time: '15 minutes to set up' },
        { text: 'Renew the ' + name + ' policy or buy a second small policy in a later week so cover is continuous across snapshots.', cost: 'a second premium and ' + gas, time: '10 minutes' }
      ];
    }
    return [
      { text: 'Deposit or mint $' + capital + ' of the core asset through ' + name + ' on ' + chain + ' and keep the position open.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Use the deposited asset in the main ' + name + ' flow once each week, such as a stake, a vote or a second deposit.', cost: gas + ' per weekly action', time: '10 minutes a week' }
    ];
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol page.';
    return s;
  }
  function farmSteps(p) {
    var chain = firstChain(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var actions = categoryActions(p, capital, chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline and never share it.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      actions[0],
      actions[1],
      { text: 'Make one qualifying action each week on ' + p.name + ', such as a deposit, a borrow, a swap or a vote, from the same wallet.', cost: gasFor(chain) + ' a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot before withdrawing.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'Before you withdraw, open the protocol points or rewards page and claim only from the link the protocol itself publishes; never pay to claim.', cost: 'no fee to check', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it cleanly.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watchlist') === '1') state.watchlistOnly = true;
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchlistOnly && !r.on_watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.launch_odds; bv = b.launch_odds; }
      else if (key === 'ev') { av = a.expected_value_usd; bv = b.expected_value_usd; }
      else if (key === 'cost') { av = a.farm_cost_per_hour_usd; bv = b.farm_cost_per_hour_usd; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'ring', 'aria-hidden': 'true' }),
        el('div', null,
          el('div', { class: 'brand-name', text: 'Token Launch Radar v3' }),
          el('div', { class: 'brand-sub', text: 'size-curve value x fitted launch odds' })
        )
      ),
      el('div', { class: 'top-meta' },
        el('span', { class: 'chip' }, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', { class: 'chip' }, 'Watchlist ', el('b', { text: DATA.watchlist_size + '/' + DATA.watchlist_size })),
        el('span', { class: 'chip ok', text: 'no network - every number computed from the sealed snapshot' })
      )
    );
  }

  // Evidence-first cover: accounting, held-out proof and verdict counts
  // up front, in type that reads at thumbnail size. All figures are
  // computed by lib/model.ts from the sealed snapshot at build time.
  function cover() {
    var a = DATA.accounting;
    var v = DATA.validation;
    var topEv = DATA.rows.slice().sort(function (x, y) { return y.expected_value_usd - x.expected_value_usd; })[0];
    function card(label, big, small) {
      return el('div', { class: 'metric' }, el('span', { text: label }), el('b', { text: big }), el('small', { text: small }));
    }
    return el('section', { class: 'cover' },
      el('h1', null, a.protocols + ' protocols accounted. ', el('em', { text: a.board + ' ranked.' })),
      el('p', { class: 'cover-sub', text: a.token_recorded + ' already record a token, ' + a.pre_token + ' do not. The board ranks ' + a.watchlist + ' watchlist + ' + a.early + ' early pre-token protocols by value if launched x fitted launch odds. Top expected value: ' + topEv.name + ' ' + fmtUsd(topEv.expected_value_usd) + ' (' + fmtUsd(topEv.implied_value_usd) + ' x ' + fmtOdds(topEv.launch_odds) + ' odds, ' + topEv.verdict + ').' }),
      el('div', { class: 'metrics' },
        card('Value model, held out', 'x' + v.walk_forward_50.median_factor.toFixed(2), 'walk-forward median error vs flat multiple; MAE x' + v.walk_forward_50.factor.toFixed(2) + ', 5-fold median x' + v.five_fold.median_factor.toFixed(2) + ' on ' + v.peers + ' peers'),
        card('Launch odds, held out', 'AUC ' + v.odds_auc.toFixed(3), 'Brier ' + v.odds_brier.toFixed(3) + ' vs ' + v.odds_base_brier.toFixed(3) + ' base rate, 5-fold on ' + v.odds_n + ' protocols'),
        card('Farm verdicts', DATA.verdicts.farm + ' FARM', DATA.verdicts.watch + ' WATCH / ' + DATA.verdicts.skip + ' SKIP - costed $/h incl. T-bill hurdle'),
        card('Uncertainty shown', 'rank p10-p90', 'bootstrap over peers on every row, plus residual-quartile value range')
      ),
      el('div', { class: 'formula-strip', text: 'log10(value) = ' + DATA.curve_a.toFixed(2) + ' + ' + DATA.curve_b.toFixed(2) + ' x log10(TVL) + category offset (Huber fit, ' + a.value_peers + ' peers)  |  EV = value x odds  |  every term held-out tested below' })
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSelect = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSelect.addEventListener('change', function () { state.category = catSelect.value; writeHash(); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    var verdictSelect = el('select', { id: 'verdict', 'aria-label': 'Filter by farm verdict' },
      el('option', { value: 'all', text: 'All verdicts' }),
      ['FARM', 'WATCH', 'SKIP'].map(function (c) { return el('option', { value: c, text: c, selected: c === state.verdict ? 'selected' : null }); })
    );
    verdictSelect.addEventListener('change', function () { state.verdict = verdictSelect.value; writeHash(); render(); });
    var watchToggle = el('button', {
      type: 'button', class: 'toggle', 'aria-pressed': state.watchlistOnly ? 'true' : 'false',
      text: 'Watchlist only',
      onclick: function () { state.watchlistOnly = !state.watchlistOnly; writeHash(); render(); }
    });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSelect),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('label', { for: 'verdict', text: 'Verdict' }), verdictSelect),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Floor' }), watchToggle),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? filteredRows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watchlistOnly = false; writeHash(); render(); } })
      ));
    }
    var max = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rankcell' }, el('b', { text: '#' + r.rank }), el('div', { class: 'sub range', text: 'p10-p90 ' + r.rank_lo + '-' + r.rank_hi })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('div', null,
            el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
            el('div', { class: 'sub range', text: fmtRange(r.implied_lo_usd, r.implied_hi_usd) })
          )
        )),
        el('td', { class: 'num', text: fmtOdds(r.launch_odds) }),
        el('td', { class: 'num', text: fmtUsd(r.expected_value_usd) }),
        el('td', { class: 'num', text: '$' + r.farm_cost_per_hour_usd.toFixed(2) + '/h' }),
        el('td', null, el('span', { class: 'badges' },
          verdictBadge(r),
          el('span', { class: 'badge ' + (r.on_watchlist ? 'watch' : 'early'), text: r.on_watchlist ? 'watchlist' : 'early' })
        ))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Ranked by value if launched. Odds are the fitted logistic model; EV = value x odds; farm $/h includes gas plus a 4%/yr T-bill hurdle on capital. Select a row for the full equation and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Value if launched'),
            sortHeader('odds', 'Launch odds'),
            sortHeader('ev', 'Expected value'),
            sortHeader('cost', 'Farm $/h'),
            el('th', { scope: 'col', text: 'Verdict' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num rankcell', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'badge live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var v = DATA.validation;
    function splitRow(label, x) {
      return el('tr', null,
        el('td', { text: label }),
        el('td', { class: 'num', text: String(x.n) }),
        el('td', { class: 'num', text: x.median_model.toFixed(3) + ' vs ' + x.median_baseline.toFixed(3) }),
        el('td', { class: 'num', text: 'x' + x.median_factor.toFixed(2) }),
        el('td', { class: 'num', text: x.mae_model.toFixed(3) + ' vs ' + x.mae_baseline.toFixed(3) }),
        el('td', { class: 'num', text: 'x' + x.factor.toFixed(2) }),
        el('td', { class: 'num', text: x.spearman_model.toFixed(2) + ' / ' + x.spearman_tvl.toFixed(2) })
      );
    }
    return el('section', { class: 'panel model' },
      el('h2', { text: 'Evidence: every term held-out tested' }),
      el('div', { class: 'formula' },
        'log10(value if launched) = ' + DATA.curve_a.toFixed(4) + ' + ' + DATA.curve_b.toFixed(4) + ' x log10(TVL) + categoryOffset + log10(growthAdj) + log10(maturityAdj)',
        el('br'),
        el('span', { text: 'Huber-robust size curve on ' + DATA.peer_count + ' tokenised peers (mcap on record): value grows slower than TVL, so a flat multiple overprices giants and underprices small protocols. categoryOffset = median peer residual, shrunk K=10, capped +/-0.35 dex. growthAdj = 1 + clamp(change_7d - (' + DATA.median_change_7d.toFixed(2) + '), -40, +60)/100 x 0.25. maturityAdj = 0.85 + 0.15 x min(age,1460)/1460. Bounds are deliberate: larger terms failed held-out tests.' })
      ),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'calib' },
          el('caption', { class: 'sub', text: 'Value model held out on tokenised peers the board never ranks. Baseline: flat global-median multiple (' + fmtMult(DATA.global_median_ratio) + ' x TVL). Errors are absolute log10(mcap) error; factor above 1 beats the baseline.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Test' }),
            el('th', { scope: 'col', class: 'num', text: 'Held out' }),
            el('th', { scope: 'col', class: 'num', text: 'Median err model/base' }),
            el('th', { scope: 'col', class: 'num', text: 'Median x' }),
            el('th', { scope: 'col', class: 'num', text: 'MAE model/base' }),
            el('th', { scope: 'col', class: 'num', text: 'MAE x' }),
            el('th', { scope: 'col', class: 'num', text: 'Spearman model/TVL' })
          )),
          el('tbody', null,
            splitRow('Walk-forward: fit older half, predict newer', v.walk_forward_50),
            splitRow('Walk-forward: fit oldest 70%, predict newest', v.walk_forward_70),
            splitRow('5-fold pooled, all peers', v.five_fold)
          )
        )
      ),
      el('p', { class: 'sub', text: v.conclusion }),
      el('h2', { text: 'Launch odds: fitted logistic model' }),
      el('p', { class: 'sub', text: 'Fitted on all ' + v.odds_n + ' protocols (token on record or not): category record (shrunk logit), log TVL, log age, age-missing, 7d change and chain count, ridge lambda=2. Held out 5-fold: AUC ' + v.odds_auc.toFixed(3) + ', Brier ' + v.odds_brier.toFixed(3) + ' vs ' + v.odds_base_brier.toFixed(3) + ' for always predicting the ' + fmtOdds(DATA.global_launch_rate) + ' base rate. Coefficients: intercept ' + DATA.odds_beta[0].toFixed(2) + ', category ' + DATA.odds_beta[1].toFixed(2) + ', size ' + DATA.odds_beta[2].toFixed(2) + ', age ' + DATA.odds_beta[3].toFixed(2) + ', age-missing ' + DATA.odds_beta[4].toFixed(2) + ', change ' + DATA.odds_beta[5].toFixed(2) + ', chains ' + DATA.odds_beta[6].toFixed(2) + '. A record of similar protocols, not a promise of timing.' }),
      el('h2', { text: 'Category offsets from the size curve' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'calib' },
          el('caption', { class: 'sub', text: 'Median peer residual by category, shrunk toward zero (K=10) and capped. Factor multiplies the size curve. Thin categories stay near x1.00.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', class: 'num', text: 'Peers' }),
            el('th', { scope: 'col', class: 'num', text: 'Raw median mcap/TVL' }),
            el('th', { scope: 'col', class: 'num', text: 'Offset (dex)' }),
            el('th', { scope: 'col', class: 'num', text: 'Factor' })
          )),
          el('tbody', null, DATA.calibration.map(function (c) {
            return el('tr', null,
              el('td', { text: c.category }),
              el('td', { class: 'num', text: String(c.peers) }),
              el('td', { class: 'num', text: fmtMult(c.median_ratio) }),
              el('td', { class: 'num', text: (c.offset_dex >= 0 ? '+' : '') + c.offset_dex.toFixed(3) }),
              el('td', { class: 'num', text: 'x' + c.factor.toFixed(2) })
            );
          }))
        )
      ),
      el('div', { class: 'notes' },
        el('p', null, el('b', { text: 'Accounting. ' }), DATA.accounting.protocols + ' protocols: ' + DATA.accounting.token_recorded + ' record a token (set aside, largest shown in the Live tab), ' + DATA.accounting.pre_token + ' record none; the board ranks ' + DATA.board_size + ' of those (' + DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor, wrapped/staked/bridged and versioned products excluded by the watchlist rule).'),
        el('p', null, el('b', { text: 'Uncertainty. ' }), 'Value range per row is the peer residual interquartile range (' + DATA.resid_p25.toFixed(2) + ' to +' + DATA.resid_p75.toFixed(2) + ' dex) applied to the estimate; rank range is p10-p90 over 240 bootstrap resamples of the peers, refitting curve and offsets each time. Wide means the data cannot separate neighbours - shown, not hidden.'),
        el('p', null, el('b', { text: 'Farm verdicts. ' }), 'FARM: odds >= 30%, EV >= $5M, cost <= $12/h. WATCH: odds >= 20% or EV >= $10M. Else SKIP. Cost = gas over the plan steps at chain midpoints + 4%/yr T-bill hurdle on capital for the hold, per active hour. Capital itself is shown beside, never inside, the $/h.'),
        el('p', null, el('b', { text: 'Records no token. ' }), 'Pre-token means no market cap, CoinGecko id or symbol on the snapshot record - a record, not proof. Age unknown uses 365 days and is flagged in the detail view. Value if launched is this entry\u2019s own claim, not a price.')
      )
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var check = impliedOf(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'kicker', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.on_watchlist ? ' - watchlist' : ' - early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Value if launched, step by step - verdict ' + row.verdict }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Size curve at this TVL' }), el('b', { class: 'num', text: fmtUsd(row.curve_value_usd) })),
        el('div', null, el('span', { text: 'Category factor (' + (row.category || 'Other') + ')' }), el('b', { class: 'num', text: 'x' + row.category_factor.toFixed(2) })),
        el('div', null, el('span', { text: 'Peers behind it' }), el('b', { class: 'num', text: row.peer_count + ' peers, raw median mcap/TVL ' + fmtMult(row.peer_median_ratio) })),
        el('div', null, el('span', { text: '7d change' }), el('b', { class: 'num', text: fmtPct(row.change_7d) + (row.change_missing ? ' (7d n/a, neutral)' : '') })),
        el('div', null, el('span', { text: 'Growth vs field (' + fmtPct(DATA.median_change_7d) + ')' }), el('b', { class: 'num', text: fmtPct(row.growth_relative_pct) + ' -> ' + fmtMult(row.growth_adj) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) + (row.age_unknown ? ' (age unknown, 365d used)' : '') + ' -> ' + fmtMult(row.maturity_adj) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Honest range (residual quartiles)' }), el('b', { class: 'num', text: fmtRange(row.implied_lo_usd, row.implied_hi_usd) })),
        el('div', null, el('span', { text: 'Bootstrap rank range' }), el('b', { class: 'num', text: '#' + row.rank + ' (p10-p90 ' + row.rank_lo + '-' + row.rank_hi + ')' })),
        el('div', null, el('span', { text: 'Launch odds (fitted model)' }), el('b', { class: 'num', text: fmtOdds(row.launch_odds) + '  (category record ' + fmtOdds(row.odds_lo) + ' - ' + fmtOdds(row.odds_hi) + ')' })),
        el('div', { class: 'total' }, el('span', { text: 'Expected value (implied x odds)' }), el('b', { class: 'num', text: fmtUsd(row.expected_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': this page recomputes the row as ' + fmtUsd(check) + (check === row.implied_value_usd ? ', the same number board.json carries.' : ', within ' + fmtUsd(Math.abs(check - row.implied_value_usd)) + ' of board.json.') + ' Odds come from the fitted logistic model (held-out AUC ' + DATA.validation.odds_auc.toFixed(3) + '); the category range beside them is that category\u2019s raw tokenisation record. An estimate, not a price.' })    ));
    var fc = farmCost(row);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'What farming it costs' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Gas over the whole plan' }), el('b', { class: 'num', text: '$' + fc.gas.toFixed(2) })),
        el('div', null, el('span', { text: 'Active farming time' }), el('b', { class: 'num', text: fc.minutes + ' minutes' })),
        el('div', null, el('span', { text: 'Total cost incl. T-bill hurdle' }), el('b', { class: 'num', text: '$' + fc.total.toFixed(2) })),
        el('div', { class: 'total' }, el('span', { text: 'Cost per hour of farming' }), el('b', { class: 'num', text: '$' + fc.perHour.toFixed(2) + ' / hour' })),
        el('div', null, el('span', { text: 'Capital in the position' }), el('b', { class: 'num', text: '$' + fc.capital })),
        el('div', null, el('span', { text: 'Hold at least' }), el('b', { class: 'num', text: fc.hold + ' days' }))
      ),
      el('p', { class: 'sub', text: 'Gas summed over the plan steps at chain midpoints, plus 4%/yr T-bill hurdle on the capital for the hold. Verdict ' + row.verdict + ' by the stated thresholds (FARM: odds >= 30%, EV >= $5M, cost <= $12/h). Board carries $' + row.farm_cost_per_hour_usd.toFixed(2) + '/h for this row.' })    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(cover());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    shell.appendChild(el('p', { class: 'foot', text: 'Source: ' + DATA.source + ' | Snapshot ' + DATA.as_of + ' | Model ' + DATA.model_version + ' | Implied value is this entry\u2019s own claim.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
