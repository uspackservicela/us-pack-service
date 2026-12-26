// US Pack Service — storefront logic (v2). Reads everything from YOUR Supabase project.
(function () {
  var gate = document.getElementById('age-gate');
  var site = document.getElementById('site');
  if (sessionStorage.getItem('usps-age-ok') === '1') {
    gate.classList.add('hidden'); site.classList.remove('hidden');
  }
  document.getElementById('gate-yes').addEventListener('click', function () {
    sessionStorage.setItem('usps-age-ok', '1');
    gate.classList.add('hidden'); site.classList.remove('hidden');
  });
  document.getElementById('gate-no').addEventListener('click', function () {
    document.getElementById('gate-msg').textContent = 'Come back when you are 21. 🏄‍♂️';
  });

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
    window.location.href = smsHref(body);
  });

  // ---------- item cards + modal ----------
  var modalItem = null, modalQty = 1;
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
    var photo = cover ? '<img src="' + esc(cover) + '" alt="">' : '<div class="no-photo">📦</div>';
    return '<div class="card" data-item="' + item.id + '">' + tags + video + photo +
      '<div class="card-body"><div class="card-name">' + esc(item.name) + '</div>' +
      (item.price ? '<div class="card-price">' + esc(item.price) + '</div>' : '') + '</div></div>';
  }
  function openModal(item) {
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
      (mediaCount > 1 ? '<div class="mdots" id="mdots">' + dots + '</div><div class="mhint">&#8249; swipe &#8250;</div>' : '');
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
  }
  document.addEventListener('click', function (e) {
    var c = e.target.closest('[data-item]');
    if (c) {
      var it = ITEMS.filter(function (i) { return i.id === c.getAttribute('data-item'); })[0];
      if (it) openModal(it);
    }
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
    var body = 'US Pack Service — Appointment Request 📍\nName: ' +
      document.getElementById('book-name').value.trim() + '\nIG: ' +
      document.getElementById('book-ig').value.trim() + '\nDate: ' +
      document.getElementById('book-date').value + '\nTime: ' +
      document.getElementById('book-time').value;
    window.location.href = smsHref(body);
  });

  // ---------- reviews ----------
  function reviewCard(r) {
    return '<div class="review-card"><div class="review-stars">' + stars(r.stars) + '</div>' +
      '<p>"' + esc(r.text) + '"</p><span class="note">— ' + esc(r.name) + '</span></div>';
  }
  document.getElementById('rev-submit').addEventListener('click', function () {
    var st = document.getElementById('rev-status');
    if (!db) { st.textContent = 'Store is not connected yet.'; return; }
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
    var f = document.getElementById('fresh-wrap');
    if (!f.classList.contains('hidden')) f.scrollIntoView({ behavior: 'smooth' });
  });
  document.getElementById('fav-btn').addEventListener('click', function () {
    var f = document.getElementById('favorites-wrap');
    f.classList.remove('hidden');
    f.scrollIntoView({ behavior: 'smooth' });
  });

  // ---------- load data ----------
  if (!db) {
    document.getElementById('cat-tiles').innerHTML =
      '<p class="empty">Store is not connected yet — the owner needs to finish setup (see README).</p>';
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
    ITEMS = res[1].data || [];
    SETTINGS = res[2].data || {};
    var faqs = res[3].data || [];
    var reviews = res[4].data || [];

    wireSmsLinks();

    if (SETTINGS.drops_banner) {
      var b = document.getElementById('drops-banner');
      b.textContent = SETTINGS.drops_banner; b.classList.remove('hidden');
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

    // category tiles with counts
    document.getElementById('cat-tiles').innerHTML = CATS.map(function (c) {
      var n = ITEMS.filter(function (i) { return i.category_id === c.id; }).length;
      return '<button class="cat-tile" data-cat="' + c.id + '"><span class="cat-emoji">' +
        esc(c.emoji || '📦') + '</span><strong>' + esc(c.name).toUpperCase() + '</strong>' +
        '<span class="note">' + n + (n === 1 ? ' item' : ' items') + ' →</span></button>';
    }).join('') || '<p class="empty">Menu is being stocked — check back soon. 🏄‍♂️</p>';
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
      document.getElementById('fresh').innerHTML = fresh.map(card).join('');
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
