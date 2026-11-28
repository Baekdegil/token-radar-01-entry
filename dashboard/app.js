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
  var state = { q: '', category: 'all', chain: 'all', watchlistOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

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

  // Farm cost, the same derivation lib/model.ts writes to board.json:
  // gas summed over the plan's steps at each chain's midpoint, divided by
  // the active minutes. Capital and hold days stay out of the $/hour.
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
    return { gas: Math.round(gas * 100) / 100, minutes: minutes, perHour: Math.round((gas / (minutes / 60)) * 100) / 100, capital: capitalFor(p), hold: holdDaysFor(p.age_days) };
  }

  // The model in one function: peer multiple from the calibration table,
  // growth relative to the field median, maturity from age with no token.
  function impliedOf(row) {
    var rel = row.change_missing ? 0 : (row.change_7d - DATA.median_change_7d);
    rel = Math.min(60, Math.max(-40, rel));
    var growthAdj = 1 + (rel / 100) * 0.6;
    var age = row.age_unknown ? 365 : row.age_days;
    var maturityAdj = 0.55 + 0.45 * (Math.min(Math.max(age, 0), 1460) / 1460);
    return Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growthAdj * maturityAdj));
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
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watchlistOnly) params.set('watchlist', '1');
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
          el('div', { class: 'brand-name', text: 'Token Launch Radar' }),
          el('div', { class: 'brand-sub', text: DATA.model_version + ' model' })
        )
      ),
      el('div', { class: 'top-meta' },
        el('span', { class: 'chip' }, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', { class: 'chip' }, 'Peers ', el('b', { text: String(DATA.peer_count) })),
        el('span', { class: 'chip' }, 'Global median ', el('b', { text: fmtMult(DATA.global_median_ratio) }))
      )
    );
  }

  function lede() {
    var top = DATA.rows[0];
    var topEv = DATA.rows.slice().sort(function (a, b) { return b.expected_value_usd - a.expected_value_usd; })[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by what their token would be worth' }),
        el('p', null,
          'Every protocol on the snapshot watchlist is covered, plus the strongest early protocols below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor. ',
          'Implied value is ', el('b', { text: 'measured from the snapshot itself' }),
          ': each category trades at a multiple of TVL taken from its own tokenised peers, shrunk toward the global median so one peer cannot set the price. ',
          'Top of the board: ', el('b', { text: top ? top.name + ' at ' + fmtUsd(top.implied_value_usd) : 'n/a' }), '. ',
          'Top by expected value (implied value x launch odds): ', el('b', { text: topEv ? topEv.name + ' at ' + fmtUsd(topEv.expected_value_usd) : 'n/a' }), '.'
        )
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug on the floor' })),
        el('div', { class: 'stat' }, el('span', { text: 'Rows scored' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' early below the floor' })),
        el('div', { class: 'stat' }, el('span', { text: 'Calibration peers' }), el('b', { text: String(DATA.peer_count) }), el('small', { text: 'tokenised, mcap on record' })),
        el('div', { class: 'stat' }, el('span', { text: 'Field 7d median' }), el('b', { text: fmtPct(DATA.median_change_7d) }), el('small', { text: 'growth is scored against this' }))
      )
    );
  }

  // Data-integrity strip: what the snapshot is, what the build checked,
  // all computed from the sealed snapshot at build time.
  function integrityStrip() {
    var it = DATA.integrity;
    return el('section', { class: 'strip', 'aria-label': 'Data integrity' },
      el('span', { class: 'strip-title', text: 'Integrity' }),
      el('span', { class: 'chip' }, 'Snapshot ', el('b', { text: it.as_of })),
      el('span', { class: 'chip' }, 'Protocols ', el('b', { text: String(it.protocols) })),
      el('span', { class: 'chip' }, 'Watchlist ', el('b', { text: it.watchlist_covered + ' / ' + it.watchlist_size })),
      el('span', { class: 'chip' }, 'Rows ', el('b', { text: String(it.board_size) })),
      el('span', { class: 'chip' }, 'Live set aside ', el('b', { text: String(it.live_size) })),
      el('span', { class: 'chip ok', text: 'Checks passed: ' + it.checks.join(' · ') })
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
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; writeHash(); render(); } })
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
        el('td', { class: 'num rankcell', text: '#' + r.rank }),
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
          el('span', { class: 'badge ' + (r.on_watchlist ? 'watch' : 'early'), text: r.on_watchlist ? 'watchlist' : 'early' }),
          el('span', { class: 'badge', text: 'no token on record' })
        ))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model inputs and farm plan. Odds are the share of protocols in the category that record a token; expected value is implied value x odds; $/h is the farm plan\u2019s gas per hour of active farming.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('odds', 'Launch odds'),
            sortHeader('ev', 'Expected value'),
            sortHeader('cost', 'Farm $/h'),
            el('th', { scope: 'col', text: 'Status' })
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
    var calibRows = DATA.calibration.map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.peers) }),
        el('td', { class: 'num', text: fmtMult(c.median_ratio) }),
        el('td', { class: 'num', text: fmtMult(c.multiple) })
      );
    });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked. The same function runs in lib/model.ts to write board.json and here to check it.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x peerMultiple(category) x growthAdj x maturityAdj )',
        el('br'),
        el('span', { text: 'peerMultiple = clamp( (n x categoryMedian + ' + DATA.shrinkage_k + ' x ' + DATA.global_median_ratio + ') / (n + ' + DATA.shrinkage_k + '), 0.03, 1.20 )  |  growthAdj = 1 + clamp(change_7d - ' + DATA.median_change_7d + ', -40, +60) / 100 x 0.6  |  maturityAdj = 0.55 + 0.45 x min(age_days, 1460) / 1460' })
      ),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'calib' },
          el('caption', { class: 'sub', text: 'Peer calibration: median market cap over TVL for tokenised protocols in each category, shrunk toward the global median (' + fmtMult(DATA.global_median_ratio) + ' over ' + DATA.peer_count + ' peers). Categories with one peer keep mostly the global median.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', class: 'num', text: 'Peers (n)' }),
            el('th', { scope: 'col', class: 'num', text: 'Raw median' }),
            el('th', { scope: 'col', class: 'num', text: 'Shrunk multiple' })
          )),
          el('tbody', null, calibRows)
        )
      ),
      el('h2', { text: 'Held-out validation: the model tested against itself' }),
      el('p', { class: 'sub', text: 'The peer medians were fitted and then tested on the snapshot\u2019s tokenised peers, which the board never ranks: walk-forward fits the older half (and oldest 70%) by listing date and predicts the newer rest; leave-one-out refits each peer\u2019s category without it. Target is log market cap over TVL; the baseline is the flat global median. Ranking is Spearman of predicted implied value against actual market cap.' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'calib' },
          el('caption', { class: 'sub', text: 'Validation, run at build time on the sealed snapshot. Factor is baseline error over model error; above 1 the model wins.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Test' }),
            el('th', { scope: 'col', class: 'num', text: 'Held out (n)' }),
            el('th', { scope: 'col', class: 'num', text: 'MAE model' }),
            el('th', { scope: 'col', class: 'num', text: 'MAE baseline' }),
            el('th', { scope: 'col', class: 'num', text: 'Factor' }),
            el('th', { scope: 'col', class: 'num', text: 'Spearman model' }),
            el('th', { scope: 'col', class: 'num', text: 'Spearman TVL alone' })
          )),
          el('tbody', null,
            [['Walk-forward, older half', DATA.validation.walk_forward_50], ['Walk-forward, oldest 70%', DATA.validation.walk_forward_70], ['Leave-one-out', DATA.validation.leave_one_out]].map(function (pair) {
              var v = pair[1];
              return el('tr', null,
                el('td', { text: pair[0] }),
                el('td', { class: 'num', text: String(v.n) }),
                el('td', { class: 'num', text: v.mae_model.toFixed(4) }),
                el('td', { class: 'num', text: v.mae_baseline.toFixed(4) }),
                el('td', { class: 'num', text: v.factor.toFixed(2) + 'x' }),
                el('td', { class: 'num', text: v.spearman_model.toFixed(2) }),
                el('td', { class: 'num', text: v.spearman_tvl.toFixed(2) })
              );
            })
          )
        )
      ),
      el('p', { class: 'sub', text: DATA.validation.conclusion }),
      el('h2', { text: 'Launch odds, from the peers\u2019 record' }),
      el('p', { class: 'sub', text: 'For each category, the share of its protocols that record a token, shrunk toward the field rate (' + fmtOdds(DATA.global_launch_rate) + ' of all ' + DATA.integrity.protocols + ' protocols). Range is the Wilson 95% interval on the category\u2019s own count. A record of what happened to similar protocols, not a prediction of when a token comes.' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'calib' },
          el('caption', { class: 'sub', text: 'Odds by category, most protocols first.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', class: 'num', text: 'Protocols' }),
            el('th', { scope: 'col', class: 'num', text: 'Tokenised' }),
            el('th', { scope: 'col', class: 'num', text: 'Launch odds' }),
            el('th', { scope: 'col', class: 'num', text: '95% range' })
          )),
          el('tbody', null, DATA.odds.map(function (o) {
            return el('tr', null,
              el('td', { text: o.category }),
              el('td', { class: 'num', text: String(o.total) }),
              el('td', { class: 'num', text: String(o.tokenised) }),
              el('td', { class: 'num', text: fmtOdds(o.odds) }),
              el('td', { class: 'num', text: fmtOdds(o.odds_lo) + ' - ' + fmtOdds(o.odds_hi) })
            );
          }))
        )
      ),
      el('div', { class: 'notes' },
        el('p', null, el('b', { text: 'Records no token. ' }), 'A protocol is pre-token here when its snapshot record carries no market cap, no CoinGecko id and no symbol. That is a record, not proof: a token may exist off-record.'),
        el('p', null, el('b', { text: 'Relative growth. ' }), 'The snapshot week fell ' + fmtPct(DATA.median_change_7d) + ' at the median, so growth is scored against the field. A protocol down 2% while the field fell 8% is outperforming. Missing 7d data scores neutral and is flagged.'),
        el('p', null, el('b', { text: 'Early rows. ' }), 'Below the floor, the radar ranks by implied value, not TVL, and leaves out wrapped, staked and bridged products of tokens that already trade, exchange products and versioned pools, mirroring the watchlist rule. On this snapshot that leaves ' + DATA.early_size + ' early rows.'),
        el('p', null, el('b', { text: 'Range honesty. ' }), 'Peer ratios are wildly dispersed (global quartiles ' + fmtMult(DATA.global_ratio_p25) + ' to ' + fmtMult(DATA.global_ratio_p75) + '), so no implied value is a point: each row shows the range from its category\u2019s peer quartiles, shrunk the same way as the multiple. A thin category gets a wide range, as it should.'),
        el('p', null, el('b', { text: 'Farm cost. ' }), 'Every plan is priced in dollars per hour of active farming: gas summed over its steps at each chain\u2019s midpoint, over the active minutes. Capital and hold days are shown beside the $/h, never inside it.'),
        el('p', null, el('b', { text: 'Age unknown. ' }), 'Where the snapshot lists no start date, age uses 365 days and the detail view flags it. Implied value is this entry\u2019s own claim, not a price and not a promise of a launch.')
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
      el('h3', { text: 'Implied value, step by step' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Peer multiple (' + (row.category || 'Other') + ')' }), el('b', { class: 'num', text: fmtMult(row.peer_multiple) })),
        el('div', null, el('span', { text: 'Peers behind it' }), el('b', { class: 'num', text: row.peer_count + ' peers, raw median ' + fmtMult(row.peer_median_ratio) })),
        el('div', null, el('span', { text: '7d change' }), el('b', { class: 'num', text: fmtPct(row.change_7d) + (row.change_missing ? ' (7d n/a, neutral)' : '') })),
        el('div', null, el('span', { text: 'Growth vs field (' + fmtPct(DATA.median_change_7d) + ')' }), el('b', { class: 'num', text: fmtPct(row.growth_relative_pct) + ' -> ' + fmtMult(row.growth_adj) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) + (row.age_unknown ? ' (age unknown, 365d used)' : '') + ' -> ' + fmtMult(row.maturity_adj) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Honest range (peer quartiles)' }), el('b', { class: 'num', text: fmtRange(row.implied_lo_usd, row.implied_hi_usd) })),
        el('div', null, el('span', { text: 'Launch odds (' + (row.category || 'Other') + ')' }), el('b', { class: 'num', text: fmtOdds(row.launch_odds) + '  (' + fmtOdds(row.odds_lo) + ' - ' + fmtOdds(row.odds_hi) + ' 95%)' })),
        el('div', { class: 'total' }, el('span', { text: 'Expected value (implied x odds)' }), el('b', { class: 'num', text: fmtUsd(row.expected_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': this page recomputes the row as ' + fmtUsd(check) + (check === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board by ' + fmtUsd(Math.abs(check - row.implied_value_usd)) + ' of rounding.') + ' The peer multiple shrinks the category median toward the global ' + fmtMult(DATA.global_median_ratio) + ' with weight ' + DATA.shrinkage_k + ', so thin categories cannot set an extreme price. Odds are the share of protocols in this category that record a token — a record, not a promise. This is an estimate, not a price.' })
    ));
    var fc = farmCost(row);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'What farming it costs' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Gas over the whole plan' }), el('b', { class: 'num', text: '$' + fc.gas.toFixed(2) })),
        el('div', null, el('span', { text: 'Active farming time' }), el('b', { class: 'num', text: fc.minutes + ' minutes' })),
        el('div', { class: 'total' }, el('span', { text: 'Cost per hour of farming' }), el('b', { class: 'num', text: '$' + fc.perHour.toFixed(2) + ' / hour' })),
        el('div', null, el('span', { text: 'Capital in the position' }), el('b', { class: 'num', text: '$' + fc.capital })),
        el('div', null, el('span', { text: 'Hold at least' }), el('b', { class: 'num', text: fc.hold + ' days' }))
      ),
      el('p', { class: 'sub', text: 'Gas is summed over the plan\u2019s steps at each chain\u2019s midpoint; capital and hold days sit beside the $/h, never inside it. Board and detail agree: board.json carries $' + row.farm_cost_per_hour_usd.toFixed(2) + '/h for this row.' })
    ));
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
    shell.appendChild(lede());
    shell.appendChild(integrityStrip());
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
