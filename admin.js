// US Pack Service — owner admin (v2). All changes go straight to YOUR Supabase project.
(function () {
  var cfg = window.USPS_CONFIG || {};
  var status = document.getElementById('status');
  function say(msg) { status.textContent = msg; }

  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf('PASTE') === 0) {
    document.getElementById('login-status').textContent =
      'Setup not finished: fill in config.js with your Supabase URL and anon key first (see README).';
    return;
  }
  var db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  var cats = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function stars(n) { var s = ''; for (var i = 0; i < 5; i++) s += i < n ? '⭐' : '☆'; return s; }

  function showAdmin(on) {
    document.getElementById('login-panel').classList.toggle('hidden', on);
    document.getElementById('admin-panel').classList.toggle('hidden', !on);
  }
  document.getElementById('login-btn').addEventListener('click', function () {
    var email = document.getElementById('login-email').value.trim();
    var pw = document.getElementById('login-password').value;
    db.auth.signInWithPassword({ email: email, password: pw }).then(function (r) {
      if (r.error) document.getElementById('login-status').textContent = 'Login failed: ' + r.error.message;
      else { showAdmin(true); loadAll(); }
    });
  });
  document.getElementById('logout-btn').addEventListener('click', function () {
    db.auth.signOut().then(function () { showAdmin(false); });
  });
  db.auth.getSession().then(function (r) {
    if (r.data.session) { showAdmin(true); loadAll(); }
  });

  // ---------- collapsible sections ----------
  function initAccordions() {
    var panel = document.getElementById('admin-panel');
    if (!panel || panel.dataset.acc) return;
    panel.dataset.acc = '1';
    var heads = panel.querySelectorAll('h2');
    heads.forEach(function (h, idx) {
      var body = h.nextElementSibling;
      if (!body || !body.classList || !body.classList.contains('panel')) return;
      var chev = document.createElement('span');
      chev.className = 'adm-chev'; chev.textContent = '\u25B8';
      h.appendChild(chev); h.classList.add('adm-head');
      function set(open) {
        body.classList.toggle('hidden', !open);
        chev.textContent = open ? '\u25BE' : '\u25B8';
      }
      h._setAcc = set;
      set(idx === 0);
      h.addEventListener('click', function () { set(body.classList.contains('hidden')); });
    });
  }
  function openAcc(i) {
    var h = document.querySelectorAll('#admin-panel h2')[i];
    if (h && h._setAcc) h._setAcc(true);
    if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function loadAll() { initAccordions(); loadCats().then(loadItems); loadSettings(); loadReviews(); loadFaqs(); loadDroplist(); }

  // ---------- categories ----------
  function loadCats() {
    return db.from('categories').select('*').order('sort').then(function (r) {
      cats = r.data || [];
      document.getElementById('item-category').innerHTML = cats.map(function (c) {
        return '<option value="' + c.id + '">' + esc(c.emoji || '') + ' ' + esc(c.name) + '</option>';
      }).join('');
      document.getElementById('cats-list').innerHTML = cats.map(function (c) {
        return '<div class="admin-item"><span>' + esc(c.emoji || '') + ' ' + esc(c.name) + '</span>' +
          '<button class="btn btn-small btn-danger" data-del-cat="' + c.id + '">Delete</button></div>';
      }).join('') || '<p class="note">No categories yet.</p>';
    });
  }
  document.getElementById('cat-add').addEventListener('click', function () {
    var name = document.getElementById('cat-name').value.trim();
    if (!name) { say('Give the category a name first.'); return; }
    db.from('categories').insert({
      name: name, emoji: document.getElementById('cat-emoji').value.trim(), sort: cats.length + 1
    }).then(function (r) {
      if (r.error) say('Category failed: ' + r.error.message);
      else { say('Category added ✅'); document.getElementById('cat-name').value = ''; document.getElementById('cat-emoji').value = ''; loadCats(); }
    });
  });
  document.getElementById('cats-list').addEventListener('click', function (e) {
    var del = e.target.getAttribute('data-del-cat');
    if (!del) return;
    db.from('categories').delete().eq('id', del).then(function (r) {
      if (r.error) say('Delete failed: ' + r.error.message);
      else { say('Category deleted (its items stay, uncategorized).'); loadCats(); loadItems(); }
    });
  });

  // ---------- items ----------
  function loadItems() {
    db.from('items').select('*').order('created_at', { ascending: false }).then(function (r) {
      var items = r.data || [];
      window._items = items;
      function rowHtml(i) {
        var cat = cats.filter(function (c) { return c.id === i.category_id; })[0];
        return '<div class="admin-item"><span><strong>' + esc(i.name) + '</strong> ' + esc(i.price || '') +
          '<br><span class="note">' + esc(cat ? cat.name : '') + (i.sold_out ? ' \u00b7 SOLD OUT' : '') + '</span></span>' +
          '<span><button class="btn btn-small" data-edit="' + i.id + '">Edit</button> ' +
          '<button class="btn btn-small btn-danger" data-del="' + i.id + '">Delete</button></span></div>';
      }
      if (!items.length) {
        document.getElementById('items-list').innerHTML = '<p class="note">No items yet \u2014 add your first one above.</p>';
        return;
      }
      var groups = cats.map(function (c) {
        return { key: c.id, label: esc(c.emoji || '') + ' ' + esc(c.name), rows: items.filter(function (i) { return i.category_id === c.id; }) };
      }).filter(function (g) { return g.rows.length; });
      var orphans = items.filter(function (i) { return !cats.some(function (c) { return c.id === i.category_id; }); });
      if (orphans.length) groups.push({ key: 'none', label: 'Uncategorized', rows: orphans });
      document.getElementById('items-list').innerHTML = groups.map(function (g) {
        return '<div class="adm-group"><button class="adm-group-head" data-group="' + g.key + '">' +
          '<span>' + g.label + '</span><span class="adm-count">' + g.rows.length + (g.rows.length === 1 ? ' item' : ' items') + ' \u25B8</span></button>' +
          '<div class="adm-group-body hidden" data-body="' + g.key + '">' + g.rows.map(rowHtml).join('') + '</div></div>';
      }).join('');
    });
  }
  var editMedia = [];
  function mediaOf(it) {
    if (it && it.media && it.media.length) return it.media.slice();
    var m = [];
    if (it && it.photo_url) m.push({ t: 'img', u: it.photo_url });
    if (it && it.video_url) m.push({ t: 'vid', u: it.video_url });
    return m;
  }
  function renderMedia() {
    var el = document.getElementById('media-current');
    if (!editMedia.length) {
      el.innerHTML = '<p class="note" style="margin:8px 0 2px">No photos or videos on this item yet — pick files above to add.</p>';
      return;
    }
    el.innerHTML = '<p class="note" style="margin:8px 0 4px">On this item now (' + editMedia.length + ') — tap ✕ to remove one:</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' + editMedia.map(function (m, i) {
        var thumb = m.t === 'vid'
          ? '<span style="display:flex;align-items:center;justify-content:center;width:64px;height:64px;background:#222;border-radius:10px;font-size:24px">🎬</span>'
          : '<img src="' + esc(m.u) + '" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px;display:block">';
        return '<span style="position:relative;display:inline-block">' + thumb +
          '<button type="button" data-rm-media="' + i + '" style="position:absolute;top:-7px;right:-7px;width:22px;height:22px;border-radius:50%;border:none;background:#e5484d;color:#fff;font-weight:700;line-height:1;cursor:pointer">✕</button></span>';
      }).join('') + '</div>';
  }
  document.getElementById('media-current').addEventListener('click', function (e) {
    var rm = e.target.getAttribute('data-rm-media');
    if (rm === null || rm === undefined) return;
    editMedia.splice(parseInt(rm, 10), 1);
    renderMedia();
  });
  renderMedia();
  function clearItemForm() {
    ['item-id', 'item-name', 'item-price', 'item-details', 'item-media'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    ['item-new', 'item-trending', 'item-favorite', 'item-sold'].forEach(function (id) {
      document.getElementById(id).checked = false;
    });
    editMedia = [];
    renderMedia();
  }
  document.getElementById('item-clear').addEventListener('click', clearItemForm);
  var itemSaving = false;
  function isay(msg) {
    say(msg);
    var el = document.getElementById('item-status');
    if (el) el.textContent = msg;
  }
  document.getElementById('item-save').addEventListener('click', function () {
    if (itemSaving) return; // one save at a time — extra taps are ignored
    var id = document.getElementById('item-id').value;
    var row = {
      name: document.getElementById('item-name').value.trim(),
      price: document.getElementById('item-price').value.trim(),
      details: document.getElementById('item-details').value.trim(),
      category_id: document.getElementById('item-category').value || null,
      is_new: document.getElementById('item-new').checked,
      is_trending: document.getElementById('item-trending').checked,
      is_favorite: document.getElementById('item-favorite').checked,
      sold_out: document.getElementById('item-sold').checked
    };
    if (!row.name) { isay('Give the item a name first.'); return; }
    var picked = Array.prototype.slice.call(document.getElementById('item-media').files);
    var btn = document.getElementById('item-save');
    itemSaving = true;
    btn.disabled = true;
    function stage(label) { btn.textContent = label; isay(label); }
    function finish(ok, msg) {
      itemSaving = false;
      btn.disabled = false;
      btn.textContent = 'SAVE ITEM';
      isay(msg);
      if (ok) { clearItemForm(); loadItems(); }
    }
    var queue = picked.map(function (f) {
      return { f: f, t: f.type && f.type.indexOf('video') === 0 ? 'vid' : 'img' };
    });
    var added = [];
    function saveAll() {
      var media = editMedia.concat(added);
      row.media = media;
      var firstImg = media.filter(function (m) { return m.t === 'img'; })[0];
      var firstVid = media.filter(function (m) { return m.t === 'vid'; })[0];
      row.photo_url = firstImg ? firstImg.u : '';
      row.video_url = firstVid ? firstVid.u : '';
      stage('Saving "' + row.name + '"…');
      var q = id ? db.from('items').update(row).eq('id', id) : db.from('items').insert(row);
      q.then(function (r) {
        if (r.error) finish(false, 'Save failed: ' + r.error.message + ' — your form is still filled, fix and tap SAVE ITEM again.');
        else finish(true, 'Saved ✅ "' + row.name + '" is live with ' + media.length + ' photo/video. Form is clear — add the next one.');
      });
    }
    function next(i) {
      if (i >= queue.length) { saveAll(); return; }
      var job = queue[i];
      stage('Uploading ' + (job.t === 'vid' ? 'video' : 'photo') + ' ' + (i + 1) + ' of ' + queue.length + '… keep this page open.');
      var path = (job.t === 'vid' ? 'videos/' : '') + Date.now() + '-' + i + '-' + job.f.name.replace(/[^\w.\-]/g, '_');
      db.storage.from('item-photos').upload(path, job.f).then(function (r) {
        if (r.error) { finish(false, 'Upload failed on file ' + (i + 1) + ' of ' + queue.length + ': ' + r.error.message + ' — nothing was saved.'); return; }
        added.push({ t: job.t, u: db.storage.from('item-photos').getPublicUrl(path).data.publicUrl });
        next(i + 1);
      });
    }
    next(0);
  });
  document.getElementById('items-list').addEventListener('click', function (e) {
    var gh = e.target.closest ? e.target.closest('[data-group]') : null;
    if (gh) {
      var body = document.querySelector('[data-body="' + gh.getAttribute('data-group') + '"]');
      if (body) {
        var nowHidden = body.classList.toggle('hidden');
        var cnt = gh.querySelector('.adm-count');
        if (cnt) cnt.textContent = cnt.textContent.replace(nowHidden ? '\u25BE' : '\u25B8', nowHidden ? '\u25B8' : '\u25BE');
      }
      return;
    }
    var del = e.target.getAttribute('data-del');
    var edit = e.target.getAttribute('data-edit');
    if (del) {
      db.from('items').delete().eq('id', del).then(function (r) {
        if (r.error) say('Delete failed: ' + r.error.message);
        else { say('Item deleted.'); loadItems(); }
      });
    }
    if (edit) {
      var it = (window._items || []).filter(function (i) { return i.id === edit; })[0];
      if (!it) return;
      openAcc(0);
      document.getElementById('item-id').value = it.id;
      document.getElementById('item-name').value = it.name || '';
      document.getElementById('item-price').value = it.price || '';
      document.getElementById('item-details').value = it.details || '';
      editMedia = mediaOf(it);
      renderMedia();
      document.getElementById('item-category').value = it.category_id || '';
      document.getElementById('item-new').checked = !!it.is_new;
      document.getElementById('item-trending').checked = !!it.is_trending;
      document.getElementById('item-favorite').checked = !!it.is_favorite;
      document.getElementById('item-sold').checked = !!it.sold_out;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      say('Editing "' + it.name + '" — its photos/videos are shown under the pickers; ✕ removes one, picking files adds more. Then hit SAVE ITEM.');
    }
  });

  // ---------- reviews ----------
  function loadReviews() {
    db.from('reviews').select('*').order('created_at', { ascending: false }).then(function (r) {
      var revs = r.data || [];
      document.getElementById('reviews-list').innerHTML = revs.map(function (rv) {
        return '<div class="admin-item"><span>' + stars(rv.stars) + ' <strong>' + esc(rv.name) + '</strong>' +
          (rv.approved ? ' <span class="note">· LIVE</span>' : ' <span class="note">· PENDING</span>') +
          '<br><span class="note">"' + esc(rv.text) + '"</span></span>' +
          '<span>' + (rv.approved ? '' : '<button class="btn btn-small" data-approve="' + rv.id + '">Approve</button> ') +
          '<button class="btn btn-small btn-danger" data-del-rev="' + rv.id + '">Delete</button></span></div>';
      }).join('') || '<p class="note">No stories yet.</p>';
    });
  }
  document.getElementById('reviews-list').addEventListener('click', function (e) {
    var ap = e.target.getAttribute('data-approve');
    var del = e.target.getAttribute('data-del-rev');
    if (ap) db.from('reviews').update({ approved: true }).eq('id', ap).then(function (r) {
      if (r.error) say('Approve failed: ' + r.error.message); else { say('Story is live ✅'); loadReviews(); }
    });
    if (del) db.from('reviews').delete().eq('id', del).then(function (r) {
      if (r.error) say('Delete failed: ' + r.error.message); else { say('Story deleted.'); loadReviews(); }
    });
  });
  document.getElementById('seed-add').addEventListener('click', function () {
    var row = {
      name: document.getElementById('seed-name').value.trim(),
      stars: parseInt(document.getElementById('seed-stars').value, 10) || 5,
      text: document.getElementById('seed-text').value.trim(),
      approved: true
    };
    if (!row.name || !row.text) { say('Give the story a name and some words first.'); return; }
    db.from('reviews').insert(row).then(function (r) {
      if (r.error) say('Add failed: ' + r.error.message);
      else {
        say('Story added — it is live on the site ✅');
        document.getElementById('seed-name').value = '';
        document.getElementById('seed-text').value = '';
        loadReviews();
      }
    });
  });

  // ---------- FAQs ----------
  function loadFaqs() {
    db.from('faqs').select('*').order('sort').then(function (r) {
      var faqs = r.data || [];
      window._faqs = faqs;
      document.getElementById('faq-list-admin').innerHTML = faqs.map(function (f) {
        return '<div class="admin-item"><span><strong>' + esc(f.question) + '</strong>' +
          '<br><span class="note">' + esc(f.answer) + '</span></span>' +
          '<span><button class="btn btn-small" data-edit-faq="' + f.id + '">Edit</button> ' +
          '<button class="btn btn-small btn-danger" data-del-faq="' + f.id + '">Delete</button></span></div>';
      }).join('') || '<p class="note">No FAQs yet.</p>';
    });
  }
  document.getElementById('faq-add').addEventListener('click', function () {
    var q = document.getElementById('faq-q').value.trim();
    var a = document.getElementById('faq-a').value.trim();
    if (!q) { say('Write the question first.'); return; }
    db.from('faqs').insert({ question: q, answer: a, sort: (window._faqs || []).length + 1 }).then(function (r) {
      if (r.error) say('FAQ failed: ' + r.error.message);
      else { say('FAQ added ✅'); document.getElementById('faq-q').value = ''; document.getElementById('faq-a').value = ''; loadFaqs(); }
    });
  });
  document.getElementById('faq-list-admin').addEventListener('click', function (e) {
    var del = e.target.getAttribute('data-del-faq');
    var edit = e.target.getAttribute('data-edit-faq');
    if (del) db.from('faqs').delete().eq('id', del).then(function (r) {
      if (r.error) say('Delete failed: ' + r.error.message); else { say('FAQ deleted.'); loadFaqs(); }
    });
    if (edit) {
      var f = (window._faqs || []).filter(function (x) { return x.id === edit; })[0];
      if (!f) return;
      var nq = prompt('Question:', f.question); if (nq === null) return;
      var na = prompt('Answer:', f.answer); if (na === null) return;
      db.from('faqs').update({ question: nq, answer: na }).eq('id', edit).then(function (r) {
        if (r.error) say('Edit failed: ' + r.error.message); else { say('FAQ updated ✅'); loadFaqs(); }
      });
    }
  });

  // ---------- drop list ----------
  function loadDroplist() {
    db.from('droplist').select('*').order('created_at', { ascending: false }).then(function (r) {
      var rows = r.data || [];
      document.getElementById('droplist-list').innerHTML = rows.map(function (p) {
        return '<div class="row-item"><span><strong>' + esc(p.name || '—') + '</strong> · ' + esc(p.phone) +
          ' <span class="note">' + new Date(p.created_at).toLocaleDateString() + '</span></span>' +
          '<button class="btn btn-small btn-danger" data-drop-del="' + p.id + '">Remove</button></div>';
      }).join('') || '<p class="note">Nobody on the list yet.</p>';
    });
  }
  document.getElementById('droplist-list').addEventListener('click', function (e) {
    var del = e.target.getAttribute('data-drop-del');
    if (!del) return;
    db.from('droplist').delete().eq('id', del).then(function (r) {
      if (r.error) say('Remove failed: ' + r.error.message);
      else { say('Removed from the drop list.'); loadDroplist(); }
    });
  });

  // ---------- settings ----------
  function loadSettings() {
    db.from('settings').select('*').eq('id', 1).single().then(function (r) {
      if (!r.data) return;
      var d = r.data;
      document.getElementById('set-phone').value = d.phone || '';
      document.getElementById('set-door').value = d.door_code || '';
      document.getElementById('set-script').value = d.sms_script || '';
      document.getElementById('set-script-q').value = d.sms_script_question || '';
      document.getElementById('set-banner').value = d.drops_banner || '';
      document.getElementById('set-about').value = d.about_text || '';
      document.getElementById('set-appt').value = d.appointment_note || '';
      document.getElementById('set-s1v').value = d.stat1_value || '';
      document.getElementById('set-s1l').value = d.stat1_label || '';
      document.getElementById('set-s2v').value = d.stat2_value || '';
      document.getElementById('set-s2l').value = d.stat2_label || '';
      document.getElementById('set-s3v').value = d.stat3_value || '';
      document.getElementById('set-s3l').value = d.stat3_label || '';
    });
  }
  document.getElementById('set-save').addEventListener('click', function () {
    db.from('settings').update({
      phone: document.getElementById('set-phone').value.trim(),
      door_code: document.getElementById('set-door').value.trim(),
      sms_script: document.getElementById('set-script').value,
      sms_script_question: document.getElementById('set-script-q').value,
      drops_banner: document.getElementById('set-banner').value.trim(),
      about_text: document.getElementById('set-about').value,
      appointment_note: document.getElementById('set-appt').value.trim(),
      stat1_value: document.getElementById('set-s1v').value.trim(),
      stat1_label: document.getElementById('set-s1l').value.trim(),
      stat2_value: document.getElementById('set-s2v').value.trim(),
      stat2_label: document.getElementById('set-s2l').value.trim(),
      stat3_value: document.getElementById('set-s3v').value.trim(),
      stat3_label: document.getElementById('set-s3l').value.trim()
    }).eq('id', 1).then(function (r) {
      if (r.error) say('Save failed: ' + r.error.message);
      else say('Site details saved ✅');
    });
  });
})();
