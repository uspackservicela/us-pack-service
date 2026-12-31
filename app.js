// US Pack Service — storefront logic (v2). Reads everything from YOUR Supabase project.
(function () {
  // ---------- wrong-repo tripwire + config guard ----------
  // These files belong to ONE site. If they ever get uploaded into
  // the apparel repo (or the config values were never filled in),
  // a visitor must never see this shop's innards or a setup error:
  // the page becomes a plain branded maintenance screen before
  // anything renders and before any data call is made. Localhost
  // and file:// previews never trip it, and neither does the
  // owner's own ?preview=1 visit from the admin.
  var SITE_ID = 'menu';
  var SITE_HOST = 'us-pack-service.uspackservicela.workers.dev';
  var OTHER_HOST = 'us-pack-service-apparel.uspackservicela.workers.dev';
  function twIsLocal() {
    var h = location.hostname || '';
    return !h || h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:';
  }
  function twConfigOk() {
    var c = window.USPS_CONFIG;
    if (!c) return false;
    var u = String(c.SUPABASE_URL || '');
    var k = String(c.SUPABASE_ANON_KEY || '');
    if (!u || !k) return false;
    if (u.indexOf('PASTE') !== -1 || k.indexOf('PASTE') !== -1) return false;
    return true;
  }
  function twMaintenance() {
    document.title = 'US Pack Service';
    if (document.documentElement) document.documentElement.style.background = '#0a0a0a';
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', twMaintenance);
      return;
    }
    document.body.style.margin = '0';
    document.body.style.background = '#0a0a0a';
    document.body.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0a;color:#f5f0e6;font-family:Inter,system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box;">' +
        '<div>' +
          '<div style="font-family:\'Luckiest Guy\',Impact,sans-serif;font-size:34px;letter-spacing:1px;margin-bottom:14px;">US PACK SERVICE</div>' +
          '<p style="font-size:16px;line-height:1.5;margin:0 0 18px;">We\'re making a quick update \u2014 back in a few minutes.</p>' +
          '<a href="https://instagram.com/uspackservicela" style="color:#ff8c1a;font-weight:700;text-decoration:none;">@uspackservicela on Instagram</a>' +
        '</div>' +
      '</div>';
  }
  if (!twIsLocal() && !/[?&]preview=1/.test(location.search)) {
    if (location.hostname === OTHER_HOST || !twConfigOk()) {
      twMaintenance();
      return;
    }
  }

  // ---------- appearance: Auto (system) / Light / Dark ----------
  // The <head> inline script set data-theme before first paint
  // (stored choice, else the system preference). This module keeps
  // it live: in Auto a system flip re-themes the page mid-visit,
  // and the Appearance segmented control (account view on the
  // menu site, the drawer on apparel) reads + writes the stored
  // choice. Auto is the default and clears the stored key. The
  // admin never loads this file, so it is never themed.
  var THEME_KEY = 'usps-theme';
  var THEME_DEFAULT = 'dark';
  var themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themePref() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      return (t === 'light' || t === 'dark') ? t : null;
    } catch (e) { return null; }
  }
  function themeResolved() {
    var p = themePref();
    if (p) return p;
    if (themeMq) return themeMq.matches ? 'dark' : 'light';
    return THEME_DEFAULT;
  }
  function applyTheme() {
    var t = themeResolved();
    document.documentElement.setAttribute('data-theme', t);
    var mode = themePref() || 'auto';
    var btns = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-theme-choice') === mode;
      btns[i].classList.toggle('on', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0a0a0a' : '#faf6ef');
  }
  if (themeMq) {
    var onThemeFlip = function () { if (!themePref()) applyTheme(); };
    if (themeMq.addEventListener) themeMq.addEventListener('change', onThemeFlip);
    else if (themeMq.addListener) themeMq.addListener(onThemeFlip);
  }
  document.addEventListener('click', function (ev) {
    var el = ev.target;
    var b = el && el.closest ? el.closest('[data-theme-choice]') : null;
    if (!b) return;
    var choice = b.getAttribute('data-theme-choice');
    try {
      if (choice === 'light' || choice === 'dark') localStorage.setItem(THEME_KEY, choice);
      else localStorage.removeItem(THEME_KEY);
    } catch (e) {}
    applyTheme();
  });
  applyTheme();

  var gate = document.getElementById('age-gate');
  var site = document.getElementById('site');

  // Pull-to-refresh for the installed (standalone) app: iOS gives no
  // swipe-down reload there, and the page's overscroll handling
  // suppresses the browser's own — so the gesture lives here. At the
  // very top of the page, a firm, mostly-vertical pull drags the
  // pill in; letting go past the threshold reloads with a
  // cache-busting query, re-fetching even the HTML. The gesture's
  // direction is decided from its first real movement: a sideways
  // swipe is never a pull. The gesture stands down completely while
  // either gate screen is up or the item modal is open, and pulls
  // that start inside a fixed overlay or a scrollable sub-area -
  // a vertical scroller, or a horizontal rail/gallery - are
  // ignored, so normal use is never hijacked.
  (function () {
    var THRESHOLD = 72;
    var startX = 0, startY = 0, pull = 0;
    var tracking = false, decided = false, vertical = false, refreshing = false;
    var pill = null;
    function ensurePill() {
      if (pill) return pill;
      pill = document.createElement('div');
      pill.className = 'ptr-pill';
      pill.textContent = 'Pull to refresh';
      document.body.appendChild(pill);
      return pill;
    }
    function inOverlay(el) {
      while (el && el !== document.body) {
        var s = window.getComputedStyle(el);
        if (s.position === 'fixed') return true;
        if ((s.overflowY === 'auto' || s.overflowY === 'scroll') &&
            el.scrollHeight > el.clientHeight) return true;
        if (s.overflowX === 'auto' || s.overflowX === 'scroll') return true;
        el = el.parentElement;
      }
      return false;
    }
    function gateOrModalUp() {
      var dg = document.getElementById('door-gate');
      var ag = document.getElementById('age-gate');
      var md = document.getElementById('modal');
      return (dg && !dg.classList.contains('hidden')) ||
        (ag && !ag.classList.contains('hidden')) ||
        (md && !md.classList.contains('hidden'));
    }
    function showPill() {
      var p = ensurePill();
      var armed = pull >= THRESHOLD;
      p.textContent = armed ? 'Release to refresh' : 'Pull to refresh';
      p.classList.toggle('armed', armed);
      p.classList.add('show');
      p.style.transform = 'translate(-50%,' + Math.min(pull * 0.55, 58) + 'px)';
    }
    function hidePill() {
      if (!pill) return;
      pill.classList.remove('show', 'armed');
      pill.style.transform = '';
    }
    function doRefresh() {
      refreshing = true;
      var p = ensurePill();
      p.textContent = 'Refreshing\u2026';
      p.classList.add('show');
      p.classList.remove('armed');
      p.style.transform = 'translate(-50%,0)';
      setTimeout(function () {
        location.replace(location.pathname + '?r=' + Date.now() + location.hash);
      }, 180);
    }
    document.addEventListener('touchstart', function (e) {
      if (refreshing) return;
      tracking = false; decided = false; vertical = false; pull = 0;
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      if (inOverlay(e.target)) return;
      if (gateOrModalUp()) return;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!tracking || e.touches.length !== 1) return;
      if (window.scrollY > 0) { tracking = false; hidePill(); return; }
      var dx = e.touches[0].clientX - startX;
      var dy = e.touches[0].clientY - startY;
      if (!decided) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        decided = true;
        vertical = dy > 0 && Math.abs(dy) > Math.abs(dx);
        if (!vertical) { tracking = false; return; }
      }
      pull = dy;
      if (pull <= 0) { hidePill(); return; }
      if (e.cancelable) e.preventDefault();
      showPill();
    }, { passive: false });
    document.addEventListener('touchend', function () {
      if (!tracking) return;
      tracking = false;
      if (pull >= THRESHOLD) doRefresh();
      else hidePill();
      pull = 0;
    });
    document.addEventListener('touchcancel', function () {
      tracking = false; pull = 0; hidePill();
    });
  })();

  // ---------- owner preview (admin draft) ----------
  // The owner edits items in the admin into a draft (localStorage,
  // this same phone) and opens the menu with ?preview=1 to see it
  // before publishing. When the flag is set AND a non-empty draft
  // exists, this visit is a PREVIEW: the door-code and 21+ gates
  // step aside for the owner (his own device, his own draft), the
  // items render from the draft merged over the live rows, and a
  // PREVIEW bar rides above the tab bar. Without the flag the
  // draft is ignored completely - the gates and the shop behave
  // exactly as they always have for everyone, the owner included.
  var DRAFT_KEY = 'usps-menu-draft-v1';
  var previewDraft = null;
  try {
    if (/[?&]preview=1/.test(location.search)) {
      var pd = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (pd && ((pd.inserts && pd.inserts.length) ||
          (pd.deletes && pd.deletes.length) ||
          (pd.upserts && Object.keys(pd.upserts).length) || pd.order)) {
        previewDraft = pd;
      }
    }
  } catch (e) {}
  var PREVIEW = !!previewDraft;
  function mergeDraftItems(rows) {
    var del = {};
    (previewDraft.deletes || []).forEach(function (id) { del[String(id)] = true; });
    var ups = previewDraft.upserts || {};
    var out = [];
    (rows || []).forEach(function (it) {
      if (del[String(it.id)]) return;
      out.push(ups[String(it.id)] || it);
    });
    (previewDraft.inserts || []).forEach(function (r) { out.push(r); });
    if (previewDraft.order) {
      var pos = {}, fb = {};
      previewDraft.order.forEach(function (id, i) { pos[String(id)] = i; });
      out.forEach(function (it, i) { fb[String(it.id)] = i; });
      out.sort(function (a, b) {
        var pa = String(a.id) in pos ? pos[String(a.id)] : 100000 + fb[String(a.id)];
        var pb = String(b.id) in pos ? pos[String(b.id)] : 100000 + fb[String(b.id)];
        return pa - pb;
      });
      // The sections below order by the sort field, so keep it in
      // step with the staged order (in-memory only - never saved).
      out.forEach(function (it, i) { it.sort = (i + 1) * 10; });
    }
    return out;
  }
  // The owner's Hide switch (admin) flags an item hidden: it stays
  // in the database but must never reach the menu. Every surface
  // renders from ITEMS, and ITEMS only ever holds visible items -
  // rows are filtered where they land in the load below, so the
  // category tiles and counts, the Fresh / Trending / Favorites
  // sections, category pages, search, cart and the modal all agree
  // without each renderer having to re-check. Items saved before
  // the hidden column existed have no flag at all and render
  // exactly as they always did.
  function isHidden(item) {
    return !!item && !!item.hidden;
  }
  function visibleItems(rows) {
    return (rows || []).filter(function (i) { return !isHidden(i); });
  }
  if (PREVIEW) {
    var pb = document.createElement('div');
    pb.className = 'preview-bar';
    pb.innerHTML = 'Preview — not live <a href="index.html">See the real menu</a>';
    document.body.appendChild(pb);
  }
  // Gate order: door code FIRST (stealth — a random visitor only sees an
  // invite-only code prompt), the 21+ check only appears after the code.
  function flow() {
    var dg = document.getElementById('door-gate');
    if (PREVIEW) {
      // Owner preview: the gates step aside and the shop shows.
      // No install sheet / guide is scheduled in preview - those
      // are for visitors, and they re-check the gates anyway.
      dg.classList.add('hidden'); gate.classList.add('hidden'); site.classList.remove('hidden');
      updateTopBubble();
      return;
    }
    var needDoor = !doorPassed();
    if (needDoor) {
      gate.classList.add('hidden'); site.classList.add('hidden'); dg.classList.remove('hidden');
    } else if (sessionStorage.getItem('usps-age-ok') !== '1') {
      dg.classList.add('hidden'); site.classList.add('hidden'); gate.classList.remove('hidden');
    } else {
      dg.classList.add('hidden'); gate.classList.add('hidden'); site.classList.remove('hidden');
      scheduleInstall();
      updateTopBubble();
    }
  }
  document.getElementById('gate-yes').addEventListener('click', function () {
    sessionStorage.setItem('usps-age-ok', '1');
    flow();
  });
  document.getElementById('gate-no').addEventListener('click', function () {
    document.getElementById('gate-msg').textContent = 'Come back when you are 21. 🏄‍♂️';
  });

  // ---------- door code gate ----------
  // The pass is remembered for 2 hours from when the code was last typed,
  // stored as "code|timestamp". Inside that window tab switches, app
  // switches and refreshes never re-prompt; once it lapses the gate asks
  // again, so a phone that changes hands later doesn't open on an old
  // pass. A stored pass from before this change carries no timestamp and
  // counts as expired (one re-prompt, then the new window applies).
  var DOOR_TTL = 2 * 60 * 60 * 1000;
  function doorPassed() {
    if (!SETTINGS.door_code) return true;
    var raw = localStorage.getItem('usps-door') || '';
    var cut = raw.lastIndexOf('|');
    if (cut < 0) return false;
    if (raw.slice(0, cut) !== SETTINGS.door_code.toLowerCase()) return false;
    var enteredAt = parseInt(raw.slice(cut + 1), 10);
    if (!enteredAt || isNaN(enteredAt)) return false;
    if (Date.now() - enteredAt > DOOR_TTL) {
      try { localStorage.removeItem('usps-door'); } catch (e) {}
      return false;
    }
    return true;
  }
  function checkDoor() { flow(); }
  function tryDoor() {
    var v = document.getElementById('door-input').value.trim();
    if (SETTINGS.door_code && v.toLowerCase() === SETTINGS.door_code.toLowerCase()) {
      localStorage.setItem('usps-door', v.toLowerCase() + '|' + Date.now());
      checkDoor();
    } else {
      document.getElementById('door-msg').textContent = 'That code is not it — check with whoever sent you. 🛑';
    }
  }
  document.getElementById('door-btn').addEventListener('click', tryDoor);
  document.getElementById('door-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryDoor(); });

  // ---------- navigation ----------
  var VIEWS = ['home', 'category', 'search', 'cart', 'book', 'faq', 'about', 'reviews', 'account'];
  function show(view) {
    VIEWS.forEach(function (v) {
      document.getElementById('view-' + v).classList.toggle('hidden', v !== view);
    });
    document.querySelectorAll('.tabbar .tab[data-nav]').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-nav') === view);
    });
    window.scrollTo({ top: 0 });
  }
  document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-nav]');
    if (n) show(n.getAttribute('data-nav'));
  });
  document.getElementById('profile-btn').addEventListener('click', function () { show('account'); });

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(text) {
    var n = parseFloat(String(text || '').replace(/[^0-9.]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  function stars(n) {
    var s = ''; for (var i = 0; i < 5; i++) s += i < n ? '⭐' : '☆'; return s;
  }

  var cfg = window.USPS_CONFIG || {};
  var configured = cfg.SUPABASE_URL && cfg.SUPABASE_URL.indexOf('PASTE') !== 0;
  var db = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  var SETTINGS = {};
  var ITEMS = [];
  var CATS = [];

  function smsHref(body) {
    if (!SETTINGS.phone) return 'https://tatohome.org/uspsorders';
    return 'sms:' + SETTINGS.phone.replace(/[^+\d]/g, '') + '?&body=' + encodeURIComponent(body || SETTINGS.sms_script || '');
  }
  var DEFAULT_QUESTION_SCRIPT = "What's up — I have a question about products or rates. 🏄‍♂️";
  function wireSmsLinks() {
    document.querySelectorAll('[data-sms-link]').forEach(function (a) {
      var body = a.getAttribute('data-sms-kind') === 'question'
        ? (SETTINGS.sms_script_question || DEFAULT_QUESTION_SCRIPT) : null;
      a.setAttribute('href', smsHref(body));
      if (!SETTINGS.phone) { a.setAttribute('target', '_blank'); }
    });
    var tb = document.getElementById('text-btn'); // legacy id, harmless if absent
    if (tb) tb.classList.add('hidden');
  }

  // ---------- order tap log ----------
  // Orders finish inside the customer's own text/DM apps, so the
  // site can never see whether one actually went out. What it CAN
  // see is the tap: every order action drops a best-effort row
  // into order_events, which the admin reads as "Order taps". The
  // insert is fire-and-forget - it never blocks or delays the
  // handoff, and any failure (the order-events paste not run yet,
  // offline) is silent to the customer.
  function logOrderTap(channel, summary) {
    try {
      if (!db) return;
      db.from('order_events').insert({
        channel: channel,
        summary: String(summary || '').slice(0, 500)
      }).then(function () {}, function () {});
    } catch (e) {}
  }
  // The prewritten SMS buttons (Message / Contact / the Questions
  // card) are plain sms: links - one delegated listener catches
  // every tap without touching their navigation.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('[data-sms-link]') : null;
    if (!a) return;
    var question = a.getAttribute('data-sms-kind') === 'question';
    var body = question ? (SETTINGS.sms_script_question || DEFAULT_QUESTION_SCRIPT) : (SETTINGS.sms_script || '');
    logOrderTap('text', (question ? 'Question text: ' : 'Message text: ') + String(body).slice(0, 160));
  });

  // ---------- cart ----------
  var cart = [];
  try { cart = JSON.parse(localStorage.getItem('usps-cart') || '[]'); } catch (e) { cart = []; }
  function saveCart() {
    localStorage.setItem('usps-cart', JSON.stringify(cart));
    var n = cart.reduce(function (a, c) { return a + c.qty; }, 0);
    var badge = document.getElementById('cart-count');
    badge.textContent = n; badge.classList.toggle('hidden', n === 0);
    renderCart();
  }
  function addToCart(id, qty) {
    var line = cart.filter(function (c) { return c.id === id; })[0];
    if (line) line.qty += qty; else cart.push({ id: id, qty: qty });
    saveCart();
  }
  function renderCart() {
    var wrap = document.getElementById('cart-items');
    var empty = document.getElementById('cart-empty');
    var order = document.getElementById('cart-order');
    if (!cart.length) { wrap.innerHTML = ''; empty.classList.remove('hidden'); order.classList.add('hidden'); return; }
    empty.classList.add('hidden'); order.classList.remove('hidden');
    var total = 0;
    wrap.innerHTML = cart.map(function (line) {
      var it = ITEMS.filter(function (i) { return i.id === line.id; })[0];
      if (!it) return '';
      var lineTotal = money(it.price) * line.qty; total += lineTotal;
      return '<div class="cart-line"><div><strong>' + esc(it.name) + '</strong><br>' +
        '<span class="note">' + esc(it.price) + ' each</span></div>' +
        '<div class="qty-row small"><button class="qty-btn" data-dec="' + it.id + '">−</button><span>' + line.qty + '</span>' +
        '<button class="qty-btn" data-inc="' + it.id + '">+</button>' +
        '<button class="qty-btn danger" data-rem="' + it.id + '">✕</button></div>' +
        '<div class="line-total">$' + lineTotal.toFixed(2).replace(/\.00$/, '') + '</div></div>';
    }).join('');
    document.getElementById('cart-total').textContent = '$' + total.toFixed(2).replace(/\.00$/, '');
  }
  document.getElementById('cart-items').addEventListener('click', function (e) {
    var inc = e.target.getAttribute('data-inc'), dec = e.target.getAttribute('data-dec'), rem = e.target.getAttribute('data-rem');
    if (inc) { cart.filter(function (c) { return c.id === inc; })[0].qty++; saveCart(); }
    if (dec) { var l = cart.filter(function (c) { return c.id === dec; })[0]; l.qty--; if (l.qty < 1) cart = cart.filter(function (c) { return c.id !== dec; }); saveCart(); }
    if (rem) { cart = cart.filter(function (c) { return c.id !== rem; }); saveCart(); }
  });
  document.getElementById('quick-order').addEventListener('click', function () {
    var name = document.getElementById('order-name').value.trim();
    var ig = document.getElementById('order-ig').value.trim();
    var lines = cart.map(function (line) {
      var it = ITEMS.filter(function (i) { return i.id === line.id; })[0];
      return it ? '• ' + it.name + ' x' + line.qty + ' — ' + it.price : '';
    }).filter(Boolean);
    var total = document.getElementById('cart-total').textContent;
    var body = 'US Pack Service — Quick Order 🏄‍♂️\n' + lines.join('\n') +
      '\nTotal: ' + total + '\nName: ' + name + '\nIG: ' + ig;
    logOrderTap('text', 'Quick Order — ' + cart.map(function (line) {
      var it = ITEMS.filter(function (i) { return i.id === line.id; })[0];
      return it ? it.name + ' x' + line.qty : '';
    }).filter(Boolean).join(', ') + ' · Total: ' + total +
      (name ? ' · Name: ' + name : '') + (ig ? ' · IG: ' + ig : ''));
    window.location.href = smsHref(body);
  });

  // ---------- item cards + modal ----------
  var modalItem = null, modalQty = 1;
  // Item-to-item navigation inside the modal: the sequence is the
  // rendered order of the grid the shopper opened the item from
  // (Fresh Drops, a category, search results, favorites), captured
  // at the tap. The arrows step through it without closing the
  // modal; the ends stop (no wrap) and a one-item grid shows no
  // arrows at all.
  var modalSeq = null, modalSeqIdx = -1;
  function seqFromCard(c) {
    var box = c.closest('.grid');
    if (!box) return null;
    var out = [];
    box.querySelectorAll('[data-item]').forEach(function (el) {
      var m = ITEMS.filter(function (i) { return i.id === el.getAttribute('data-item'); })[0];
      if (m && out.indexOf(m) === -1) out.push(m);
    });
    return out.length ? out : null;
  }
  function goItem(d) {
    if (!modalSeq || modalSeq.length < 2) return;
    var n = modalSeqIdx + d;
    if (n < 0 || n >= modalSeq.length) return; // ends stop - no wrap-around
    openModal(modalSeq[n], modalSeq);
  }
  function mediaOf(item) {
    if (item.media && item.media.length) return item.media;
    var m = [];
    if (item.photo_url) m.push({ t: 'img', u: item.photo_url });
    if (item.video_url) m.push({ t: 'vid', u: item.video_url });
    return m;
  }
  function card(item) {
    var tags = '';
    if (item.sold_out) tags = '<span class="tag sold">SOLD OUT</span>';
    else if (item.is_new) tags = '<span class="tag">NEW DROP</span>';
    var media = mediaOf(item);
    var video = media.some(function (m) { return m.t === 'vid'; }) ? '<span class="tag video">🎬 Video</span>' : '';
    var firstImg = media.filter(function (m) { return m.t === 'img'; })[0];
    var cover = item.photo_url || (firstImg ? firstImg.u : '');
    // A focal set on the item itself in the admin ("X% Y%") tells
    // the card crop where to center; anything unset crops from
    // the middle, as before.
    var focal = item.focal ? String(item.focal).trim() : '';
    var photo = cover ? '<img src="' + esc(cover) + '" alt=""' +
      (focal ? ' style="object-position:' + esc(focal) + '"' : '') + '>' : '<div class="no-photo">📦</div>';
    return '<div class="card" data-item="' + item.id + '">' + tags + video + photo +
      '<div class="card-body"><div class="card-name">' + esc(item.name) + '</div>' +
      (item.price ? '<div class="card-price">' + esc(item.price) + '</div>' : '') + '</div></div>';
  }
  function openModal(item, seq) {
    if (!item || isHidden(item)) return; // a hidden item never opens
    modalSeq = (seq && seq.length) ? seq : [item];
    modalSeqIdx = modalSeq.indexOf(item);
    if (modalSeqIdx === -1) { modalSeq = [item]; modalSeqIdx = 0; }
    modalItem = item; modalQty = 1;
    document.getElementById('qty').textContent = '1';
    document.getElementById('modal-status').textContent = '';
    var media = mediaOf(item);
    var slides = media.map(function (m) {
      return m.t === 'vid'
        ? '<div class="mslide"><video src="' + esc(m.u) + '" controls playsinline preload="metadata"></video></div>'
        : '<div class="mslide"><img src="' + esc(m.u) + '" alt=""></div>';
    }).join('');
    if (!slides) slides = '<div class="mslide"><div class="no-photo big">📦</div></div>';
    var mediaCount = media.length;
    var dots = '';
    for (var di = 0; di < mediaCount; di++) dots += '<span class="mdot' + (di === 0 ? ' on' : '') + '"></span>';
    document.getElementById('modal-media').innerHTML =
      '<div class="mtrack" id="mtrack">' + slides + '</div>' +
      (modalSeq.length > 1 ? '<button class="mitemnav prev" id="mitem-prev" aria-label="Previous item"' +
               (modalSeqIdx <= 0 ? ' disabled' : '') + '>&#8249;</button>' +
               '<button class="mitemnav next" id="mitem-next" aria-label="Next item"' +
               (modalSeqIdx >= modalSeq.length - 1 ? ' disabled' : '') + '>&#8250;</button>' : '') +
      (mediaCount > 1 ? '<div class="mdots" id="mdots">' + dots + '</div><div class="mhint">&#8249; swipe &#8250;</div>' : '');
    var itemPrev = document.getElementById('mitem-prev');
    var itemNext = document.getElementById('mitem-next');
    if (itemPrev) itemPrev.addEventListener('click', function () { goItem(-1); });
    if (itemNext) itemNext.addEventListener('click', function () { goItem(1); });
    if (mediaCount > 1) {
      var track = document.getElementById('mtrack');
      track.addEventListener('scroll', function () {
        var idx = Math.round(track.scrollLeft / track.clientWidth);
        var dots = document.getElementById('mdots').children;
        for (var d = 0; d < dots.length; d++) dots[d].className = 'mdot' + (d === idx ? ' on' : '');
        var vids = track.querySelectorAll('video');
        for (var v = 0; v < vids.length; v++) {
          if (Math.abs(vids[v].parentElement.offsetLeft - track.scrollLeft) > track.clientWidth / 2) vids[v].pause();
        }
      }, { passive: true });
    }
    document.getElementById('modal-name').textContent = item.name;
    document.getElementById('modal-price').textContent = item.price || '';
    document.getElementById('modal-details').textContent = item.details || '';
    document.getElementById('modal-add').textContent = item.sold_out ? 'SOLD OUT' : 'ADD TO CART';
    document.getElementById('modal-add').disabled = !!item.sold_out;
    document.getElementById('modal').classList.remove('hidden');
    // Every open (first tap or an item-to-item step) starts at the
    // top of the card with the first photo showing.
    var mcard = document.querySelector('#modal .modal-card');
    if (mcard) mcard.scrollTop = 0;
    var mbody = document.querySelector('#modal .modal-body');
    if (mbody) mbody.scrollTop = 0;
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-item]');
    if (c) {
      var it = ITEMS.filter(function (i) { return i.id === c.getAttribute('data-item'); })[0];
      if (it) openModal(it, seqFromCard(c));
    }
  });
  // Desktop keyboards: left/right arrows step through the same
  // sequence while the modal is up; typing keeps them.
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (document.getElementById('modal').classList.contains('hidden')) return;
    goItem(e.key === 'ArrowLeft' ? -1 : 1);
  });
  function closeModal() {
    var mv = document.querySelector('#modal-media video');
    if (mv) mv.pause();
    document.getElementById('modal').classList.add('hidden');
  }
  document.getElementById('modal-x').addEventListener('click', closeModal);
  document.getElementById('modal').addEventListener('click', function (e) {
    if (e.target === this) closeModal();
  });
  document.getElementById('qty-minus').addEventListener('click', function () {
    modalQty = Math.max(1, modalQty - 1); document.getElementById('qty').textContent = modalQty;
  });
  document.getElementById('qty-plus').addEventListener('click', function () {
    modalQty++; document.getElementById('qty').textContent = modalQty;
  });
  document.getElementById('modal-add').addEventListener('click', function () {
    if (!modalItem) return;
    addToCart(modalItem.id, modalQty);
    document.getElementById('modal-status').textContent = 'Added to cart ✅';
    setTimeout(function () { document.getElementById('modal').classList.add('hidden'); show('cart'); }, 600);
  });

  // ---------- booking ----------
  document.getElementById('book-submit').addEventListener('click', function () {
    var bName = document.getElementById('book-name').value.trim();
    var bIg = document.getElementById('book-ig').value.trim();
    var bDate = document.getElementById('book-date').value;
    var bTime = document.getElementById('book-time').value;
    var body = 'US Pack Service — Appointment Request 📍\nName: ' +
      bName + '\nIG: ' + bIg + '\nDate: ' + bDate + '\nTime: ' + bTime;
    logOrderTap('appointment', 'Appointment — ' +
      (bName ? 'Name: ' + bName + ' · ' : '') + (bIg ? 'IG: ' + bIg + ' · ' : '') +
      'Date: ' + bDate + ' · Time: ' + bTime);
    window.location.href = smsHref(body);
  });

  // ---------- reviews ----------
  function reviewCard(r) {
    return '<div class="review-card"><div class="review-stars">' + stars(r.stars) + '</div>' +
      '<p>"' + esc(r.text) + '"</p><span class="note">— ' + esc(r.name) + '</span></div>';
  }
  document.getElementById('rev-submit').addEventListener('click', function () {
    var st = document.getElementById('rev-status');
    if (!db) { st.textContent = 'Could not submit \u2014 try again in a moment.'; return; }
    var name = document.getElementById('rev-name').value.trim();
    var text = document.getElementById('rev-text').value.trim();
    if (!name || !text) { st.textContent = 'Add your name and your story first.'; return; }
    db.from('reviews').insert({
      name: name, text: text,
      stars: parseInt(document.getElementById('rev-stars').value, 10)
    }).then(function (r) {
      if (r.error) st.textContent = 'Could not submit: ' + r.error.message;
      else {
        st.textContent = 'Story received ✅ It will appear once it is reviewed.';
        document.getElementById('rev-name').value = '';
        document.getElementById('rev-text').value = '';
      }
    });
  });

  // ---------- drop list ----------
  document.getElementById('drop-submit').addEventListener('click', function () {
    var st = document.getElementById('drop-status');
    if (!db) { st.textContent = 'Could not submit \u2014 try again in a moment.'; return; }
    var phone = document.getElementById('drop-phone').value.trim();
    var name = document.getElementById('drop-name').value.trim();
    if (!phone) { st.textContent = 'Add your phone number first.'; return; }
    db.from('droplist').insert({ name: name, phone: phone }).then(function (r) {
      if (r.error) st.textContent = 'Could not join: ' + r.error.message;
      else {
        st.textContent = 'You are on the list ✅ Big drops get a personal text first.';
        document.getElementById('drop-name').value = '';
        document.getElementById('drop-phone').value = '';
      }
    });
  });

  // ---------- customer accounts (optional) ----------
  var currentUser = null;
  function renderAuth() {
    var out = document.getElementById('auth-out');
    var inn = document.getElementById('auth-in');
    if (!out || !inn) return;
    out.classList.toggle('hidden', !!currentUser);
    inn.classList.toggle('hidden', !currentUser);
    if (currentUser) document.getElementById('auth-email-show').textContent = currentUser.email || '';
  }
  function loadProfile() {
    if (!db || !currentUser) return;
    db.from('profiles').select('*').eq('id', currentUser.id).single().then(function (r) {
      if (r.data) {
        document.getElementById('prof-name').value = r.data.name || '';
        document.getElementById('prof-phone').value = r.data.phone || '';
        document.getElementById('prof-ig').value = r.data.ig || '';
      }
    });
  }
  if (db) {
    db.auth.getSession().then(function (r) {
      currentUser = (r.data && r.data.session) ? r.data.session.user : null;
      renderAuth(); loadProfile();
    });
    db.auth.onAuthStateChange(function (_e, session) {
      currentUser = session ? session.user : null;
      renderAuth(); loadProfile();
    });
    document.getElementById('auth-signin').addEventListener('click', function () {
      var st = document.getElementById('auth-status');
      var email = document.getElementById('auth-email').value.trim();
      var pass = document.getElementById('auth-pass').value;
      if (!email || !pass) { st.textContent = 'Enter your email and password.'; return; }
      st.textContent = 'Signing in…';
      db.auth.signInWithPassword({ email: email, password: pass }).then(function (r) {
        if (r.error) st.textContent = 'Sign in failed: ' + r.error.message;
        else st.textContent = '';
      });
    });
    document.getElementById('auth-signup').addEventListener('click', function () {
      var st = document.getElementById('auth-status');
      var email = document.getElementById('auth-email').value.trim();
      var pass = document.getElementById('auth-pass').value;
      if (!email || !pass) { st.textContent = 'Enter an email and a password to create your account.'; return; }
      if (pass.length < 6) { st.textContent = 'Password needs at least 6 characters.'; return; }
      st.textContent = 'Creating your account…';
      db.auth.signUp({ email: email, password: pass }).then(function (r) {
        if (r.error) st.textContent = 'Could not create it: ' + r.error.message;
        else if (r.data && r.data.session) st.textContent = '';
        else st.textContent = 'Account created ✅ Check your email to confirm it, then sign in.';
      });
    });
    document.getElementById('auth-signout').addEventListener('click', function () {
      db.auth.signOut();
    });
    document.getElementById('prof-save').addEventListener('click', function () {
      var st = document.getElementById('prof-status');
      if (!currentUser) return;
      db.from('profiles').upsert({
        id: currentUser.id,
        name: document.getElementById('prof-name').value.trim(),
        phone: document.getElementById('prof-phone').value.trim(),
        ig: document.getElementById('prof-ig').value.trim()
      }).then(function (r) {
        if (r.error) st.textContent = 'Save failed: ' + r.error.message;
        else st.textContent = 'Details saved ✅ We will have them ready when you order.';
      });
    });
  }

  // ---------- search ----------
  function doSearch() {
    var q = document.getElementById('search').value.trim().toLowerCase();
    if (!q) return;
    var hits = ITEMS.filter(function (i) {
      return (i.name + ' ' + (i.details || '')).toLowerCase().indexOf(q) !== -1;
    });
    document.getElementById('search-title').textContent = 'Results for "' + q + '"';
    document.getElementById('search-items').innerHTML = hits.map(card).join('');
    document.getElementById('search-empty').classList.toggle('hidden', hits.length > 0);
    show('search');
  }
  document.getElementById('search-btn').addEventListener('click', doSearch);
  document.getElementById('search').addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });

  document.getElementById('newdrops-btn').addEventListener('click', function () {
    var cutoff = Date.now() - 72 * 3600 * 1000;
    var fresh = ITEMS.filter(function (i) {
      return !i.sold_out && (i.is_new || new Date(i.created_at).getTime() > cutoff);
    });
    document.getElementById('cat-title').textContent = '🔥 Fresh Drops';
    document.getElementById('cat-items').innerHTML = fresh.map(card).join('');
    document.getElementById('cat-empty').classList.toggle('hidden', fresh.length > 0);
    show('category');
    window.scrollTo(0, 0);
  });
  document.getElementById('fav-btn').addEventListener('click', function () {
    var f = document.getElementById('favorites-wrap');
    f.classList.remove('hidden');
    f.scrollIntoView({ behavior: 'smooth' });
  });

  // ---------- install sheet ("Get the app") ----------
  // CRITICAL: this sheet may only appear once BOTH gates have passed
  // and the shop itself is on screen. flow() calls scheduleInstall()
  // only from its unlocked branch, and tryShowInstall() re-checks
  // that #site is visible before showing - a visitor sitting on the
  // door-code or age screen never sees it. Once per phone: a
  // dismissal is stamped and the sheet stays away for 30 days; once
  // installed (standalone display mode, navigator.standalone, or the
  // appinstalled event) it never shows again.
  var INSTALL_STAMP = 'usps-members-install-dismissed';
  var INSTALL_DONE = 'usps-members-installed';
  var deferredPrompt = null;
  var installShown = false;
  var installTimer = null;
  var installRetries = 0;
  function isInstalled() {
    try {
      if (localStorage.getItem(INSTALL_DONE) === '1') return true;
    } catch (e) {}
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }
  function installDismissedRecently() {
    try {
      var t = parseInt(localStorage.getItem(INSTALL_STAMP) || '0', 10);
      return !!t && (Date.now() - t) < 30 * 24 * 3600 * 1000;
    } catch (e) { return false; }
  }
  function stampInstallDismissed() {
    try { localStorage.setItem(INSTALL_STAMP, String(Date.now())); } catch (e) {}
  }
  function stampInstalled() {
    try { localStorage.setItem(INSTALL_DONE, '1'); } catch (e) {}
  }
  // ---------- in-app browser detection + install guide bar ----------
  // Most traffic arrives from Instagram via Linktree, i.e. inside an
  // in-app WebView - and a WebView can never install a web app, so the
  // install sheet is useless there (its "Add to Home Screen" steps
  // point at a Share menu the WebView does not have). In-app visitors
  // get a slim guide bar instead, telling them to open the page in a
  // real browser. detectInApp() names the host app from the user
  // agent ('' = a real browser).
  function detectInApp(ua) {
    ua = String(ua || '');
    if (/Instagram/i.test(ua)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'facebook';
    if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) return 'tiktok';
    if (/Snapchat/i.test(ua)) return 'snapchat';
    if (/Twitter/i.test(ua)) return 'twitter';
    if (/;\s*wv\)/.test(ua)) return 'webview';
    return '';
  }
  function installGuideText(ua) {
    ua = String(ua || '');
    if (/Android/i.test(ua)) return 'Want the app? Tap \u22EE \u2192 Open in Chrome \u2014 the install button lives there.';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'Want the app? Tap \u22EF \u2192 Open in Safari \u2014 the install button lives there.';
    return 'Want the app? Tap \u22EF (or Share) \u2192 Open in Safari / Chrome \u2014 the install button lives there.';
  }
  var IN_APP = detectInApp(navigator.userAgent);
  // The guide bar obeys the SAME gate rule as the sheet: it is only
  // ever scheduled from scheduleInstall(), which flow() calls only
  // from its unlocked branch, and tryShowGuide() re-checks that #site
  // is visible - a visitor on the door-code or age screen never sees
  // it. Dismissal is remembered for the session only.
  var GUIDE_STAMP = 'usps-members-guide-dismissed';
  var guideShown = false;
  var guideTimer = null;
  var guideRetries = 0;
  function guideDismissed() {
    try { return sessionStorage.getItem(GUIDE_STAMP) === '1'; } catch (e) { return false; }
  }
  function scheduleGuide() {
    if (guideTimer || guideShown) return;
    if (isInstalled() || guideDismissed()) return;
    guideTimer = setTimeout(tryShowGuide, 3000);
  }
  function tryShowGuide() {
    guideTimer = null;
    if (guideShown || isInstalled() || guideDismissed()) return;
    if (site.classList.contains('hidden')) return; // still gated - never show
    if (!document.getElementById('modal').classList.contains('hidden')) {
      if (guideRetries < 2) {
        guideRetries++;
        guideTimer = setTimeout(tryShowGuide, 6000);
      }
      return;
    }
    guideShown = true;
    showGuide();
  }
  function showGuide() {
    document.getElementById('install-guide-text').textContent =
      installGuideText(navigator.userAgent);
    document.getElementById('install-guide').classList.remove('hidden');
    updateTopBubble();
  }
  function closeGuide() {
    try { sessionStorage.setItem(GUIDE_STAMP, '1'); } catch (e) {}
    document.getElementById('install-guide').classList.add('hidden');
    updateTopBubble();
  }
  document.getElementById('install-guide-x').addEventListener('click', closeGuide);

  // ---------- back-to-top bubble ----------
  // House-style bubble, bottom right: fades/slides in once the visitor
  // has scrolled ~600px, hides again near the top, and smooth-scrolls
  // back up on tap. It obeys the SAME gate rule as the install guide:
  // updateTopBubble() refuses to show it while #site is hidden, so it
  // can never appear over the door-code or 21+ screens. Its resting
  // spot clears the bottom tab bar, and while the install guide bar is
  // visible it stacks above the bar (.above-guide) instead of
  // colliding with it.
  var TOP_BUBBLE_AT = 600;
  function topBubbleVisible(scrollY) { return scrollY > TOP_BUBBLE_AT; }
  function updateTopBubble() {
    var bubble = document.getElementById('top-bubble');
    if (!bubble) return;
    var y = window.scrollY || window.pageYOffset || 0;
    var unlocked = !site.classList.contains('hidden');
    bubble.classList.toggle('show', unlocked && topBubbleVisible(y));
    var guide = document.getElementById('install-guide');
    var guideUp = !!guide && !guide.classList.contains('hidden');
    bubble.classList.toggle('above-guide', guideUp);
  }
  document.getElementById('top-bubble').addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  window.addEventListener('scroll', updateTopBubble, { passive: true });
  updateTopBubble();
  // ---------- end back-to-top bubble ----------
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener('appinstalled', function () {
    stampInstalled();
    closeInstall();
  });
  function scheduleInstall() {
    // In-app WebView: the sheet can never work there - guide instead.
    if (IN_APP) { scheduleGuide(); return; }
    if (installTimer || installShown) return;
    if (isInstalled() || installDismissedRecently()) return;
    installTimer = setTimeout(tryShowInstall, 5000);
  }
  function tryShowInstall() {
    installTimer = null;
    if (IN_APP) return; // WebView - guide bar only, never the sheet
    if (installShown || isInstalled() || installDismissedRecently()) return;
    if (site.classList.contains('hidden')) return; // still gated - never show
    if (!document.getElementById('modal').classList.contains('hidden')) {
      if (installRetries < 2) {
        installRetries++;
        installTimer = setTimeout(tryShowInstall, 6000);
      }
      return;
    }
    installShown = true;
    showInstall();
  }
  function showInstall() {
    var sheet = document.getElementById('install-sheet');
    document.getElementById('install-backdrop').classList.remove('hidden');
    sheet.classList.remove('hidden');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { sheet.classList.add('open'); });
    });
  }
  function closeInstall() {
    var sheet = document.getElementById('install-sheet');
    if (!sheet || sheet.classList.contains('hidden')) return;
    sheet.classList.remove('open');
    document.getElementById('install-backdrop').classList.add('hidden');
    setTimeout(function () { sheet.classList.add('hidden'); }, 320);
  }
  document.getElementById('install-go').addEventListener('click', function () {
    if (deferredPrompt) {
      var dp = deferredPrompt;
      deferredPrompt = null;
      dp.prompt();
      dp.userChoice.then(function (choice) {
        if (choice && choice.outcome === 'accepted') stampInstalled();
        else stampInstallDismissed();
        closeInstall();
      });
    } else {
      // iOS (and any browser with no install prompt): two-step how-to.
      document.getElementById('install-main').classList.add('hidden');
      document.getElementById('install-steps').classList.remove('hidden');
    }
  });
  document.getElementById('install-notnow').addEventListener('click', function () {
    stampInstallDismissed();
    closeInstall();
  });
  document.getElementById('install-done').addEventListener('click', function () {
    stampInstallDismissed();
    closeInstall();
  });
  document.getElementById('install-backdrop').addEventListener('click', function () {
    stampInstallDismissed();
    closeInstall();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && installShown &&
        !document.getElementById('install-sheet').classList.contains('hidden')) {
      stampInstallDismissed();
      closeInstall();
    }
  });

  // ---------- mystery pack featured tile ----------
  // A single featured tile staged at the top of the category grid
  // for the owner's MYSTERY PACK line. It renders only while a
  // CATEGORY with that name exists in the live feed; until then the
  // grid is exactly the categories, nothing else. The five tiers
  // are separate items inside that category (one listing could not
  // say which tier a cart order meant), so the tile carries the
  // category's own data-cat id and the ordinary category click path
  // below opens its page, like any other tile.
  function mysteryCat() {
    return CATS.filter(function (c) {
      return String(c.name || '').trim().toUpperCase() === 'MYSTERY PACK';
    })[0] || null;
  }
  function mysteryTileHtml() {
    var mc = mysteryCat();
    if (!mc) return '';
    return '<button class="cat-tile mystery-tile" data-cat="' + mc.id + '">' +
      '<img src="mystery-pack-2x.webp" alt="">' +
      '<strong>MYSTERY PACK</strong></button>';
  }

  // ---------- load data ----------
  if (!db) {
    // No usable config. On a real host the tripwire above has
    // already swapped in the maintenance screen, so this is only
    // the localhost / preview path: show the gate, say nothing.
    gate.classList.remove('hidden');
    wireSmsLinks(); saveCart(); return;
  }
  Promise.all([
    db.from('categories').select('*').order('sort'),
    db.from('items').select('*').order('sort').order('created_at'),
    db.from('settings').select('*').eq('id', 1).single(),
    db.from('faqs').select('*').order('sort'),
    db.from('reviews').select('*').order('created_at', { ascending: false })
  ]).then(function (res) {
    CATS = res[0].data || [];
    // Hidden items are filtered where the rows land (see the note
    // at the top); in preview the admin draft is merged over the
    // live rows first, and the filter applies to the merged list,
    // so a piece staged hidden disappears and one staged back to
    // visible reappears.
    ITEMS = visibleItems(PREVIEW ? mergeDraftItems(res[1].data || []) : (res[1].data || []));
    SETTINGS = res[2].data || {};
    var faqs = res[3].data || [];
    var reviews = res[4].data || [];

    wireSmsLinks();
    checkDoor();

    if (SETTINGS.drops_banner) {
      document.getElementById('newdrops-line').textContent = SETTINGS.drops_banner;
      document.getElementById('newdrops-banner').classList.remove('hidden');
    }
    if (SETTINGS.about_text) document.getElementById('about-text').textContent = SETTINGS.about_text;
    if (SETTINGS.appointment_note) {
      var an = document.getElementById('appt-note');
      an.textContent = '⚠️ ' + SETTINGS.appointment_note; an.classList.remove('hidden');
    }
    var statPairs = [
      [SETTINGS.stat1_value, SETTINGS.stat1_label],
      [SETTINGS.stat2_value, SETTINGS.stat2_label],
      [SETTINGS.stat3_value, SETTINGS.stat3_label]
    ].filter(function (p) { return p[0]; });
    if (statPairs.length) {
      document.getElementById('stats-row').innerHTML = statPairs.map(function (p) {
        return '<div class="stat"><strong>' + esc(p[0]) + '</strong><span>' + esc(p[1] || '') + '</span></div>';
      }).join('');
      document.getElementById('stats-wrap').classList.remove('hidden');
    }

    // category tiles with counts (the mystery tile stages first;
    // the MYSTERY PACK category itself is excluded from the
    // ordinary map so it does not also render as a plain tile)
    var tilesHtml = mysteryTileHtml() + CATS.filter(function (c) {
      return String(c.name || '').trim().toUpperCase() !== 'MYSTERY PACK';
    }).map(function (c) {
      var n = ITEMS.filter(function (i) { return i.category_id === c.id; }).length;
      return '<button class="cat-tile" data-cat="' + c.id + '"><span class="cat-emoji">' +
        esc(c.emoji || '📦') + '</span><strong>' + esc(c.name).toUpperCase() + '</strong>' +
        '<span class="note">' + n + (n === 1 ? ' item' : ' items') + ' →</span></button>';
    }).join('');
    document.getElementById('cat-tiles').innerHTML = tilesHtml ||
      '<p class="empty">Menu is being stocked — check back soon. 🏄‍♂️</p>';
    document.getElementById('cat-tiles').addEventListener('click', function (e) {
      var t = e.target.closest('[data-cat]'); if (!t) return;
      var cat = CATS.filter(function (c) { return c.id === t.getAttribute('data-cat'); })[0];
      var mine = ITEMS.filter(function (i) { return i.category_id === cat.id; });
      document.getElementById('cat-title').textContent = (cat.emoji || '') + ' ' + cat.name;
      document.getElementById('cat-items').innerHTML = mine.map(card).join('');
      document.getElementById('cat-empty').classList.toggle('hidden', mine.length > 0);
      show('category');
    });

    // fresh drops: flagged new OR added in the last 72 hours
    var cutoff = Date.now() - 72 * 3600 * 1000;
    var fresh = ITEMS.filter(function (i) {
      return !i.sold_out && (i.is_new || new Date(i.created_at).getTime() > cutoff);
    });
    if (fresh.length) {
      var newest = fresh.slice().sort(function (x, y) {
        return new Date(y.created_at) - new Date(x.created_at);
      }).slice(0, 10);
      document.getElementById('fresh').innerHTML = newest.map(card).join('');
      document.getElementById('fresh-wrap').classList.remove('hidden');
    }
    var trending = ITEMS.filter(function (i) { return i.is_trending && !i.sold_out; });
    if (trending.length) {
      document.getElementById('trending').innerHTML = trending.map(card).join('');
      document.getElementById('trending-wrap').classList.remove('hidden');
    }
    var favs = ITEMS.filter(function (i) { return i.is_favorite && !i.sold_out; });
    if (favs.length) document.getElementById('favorites').innerHTML = favs.map(card).join('');

    // FAQs
    document.getElementById('faq-list').innerHTML = faqs.map(function (f) {
      return '<details class="faq"><summary>' + esc(f.question) + '</summary><p>' + esc(f.answer) + '</p></details>';
    }).join('');

    // reviews — section always visible so the first story can be submitted
    document.getElementById('reviews-wrap').classList.remove('hidden');
    if (reviews.length) {
      document.getElementById('reviews-home').innerHTML = reviews.slice(0, 3).map(reviewCard).join('');
      document.getElementById('reviews-all').innerHTML = reviews.map(reviewCard).join('');
    } else {
      document.getElementById('reviews-home').innerHTML = '<p class="empty">No stories yet — be the first. 🏄‍♂️</p>';
      document.getElementById('reviews-all').innerHTML = '<p class="empty">No stories yet — be the first below. 🏄‍♂️</p>';
    }

    saveCart();
  });
})();
