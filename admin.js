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

  function loadAll() { loadCats().then(loadItems); loadSettings(); loadReviews(); loadFaqs(); }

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
      document.getElementById('items-list').innerHTML = items.map(function (i) {
        var cat = cats.filter(function (c) { return c.id === i.category_id; })[0];
        return '<div class="admin-item"><span><strong>' + esc(i.name) + '</strong> ' + esc(i.price || '') +
          '<br><span class="note">' + esc(cat ? cat.name : '') + (i.sold_out ? ' · SOLD OUT' : '') + '</span></span>' +
          '<span><button class="btn btn-small" data-edit="' + i.id + '">Edit</button> ' +
          '<button class="btn btn-small btn-danger" data-del="' + i.id + '">Delete</button></span></div>';
      }).join('') || '<p class="note">No items yet — add your first one above.</p>';
    });
  }
  function clearItemForm() {
    ['item-id', 'item-name', 'item-price', 'item-details', 'item-photo', 'item-video', 'item-video-file'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    ['item-new', 'item-trending', 'item-favorite', 'item-sold'].forEach(function (id) {
      document.getElementById(id).checked = false;
    });
    document.getElementById('photo-current').innerHTML = '';
    document.getElementById('video-current').innerHTML = '';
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
      video_url: document.getElementById('item-video').value.trim(),
      category_id: document.getElementById('item-category').value || null,
      is_new: document.getElementById('item-new').checked,
      is_trending: document.getElementById('item-trending').checked,
      is_favorite: document.getElementById('item-favorite').checked,
      sold_out: document.getElementById('item-sold').checked
    };
    if (!row.name) { isay('Give the item a name first.'); return; }
    var file = document.getElementById('item-photo').files[0];
    var vfile = document.getElementById('item-video-file').files[0];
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
    function save(photoUrl, videoUrl) {
      if (photoUrl) row.photo_url = photoUrl;
      if (videoUrl) row.video_url = videoUrl;
      stage('Saving "' + row.name + '"…');
      var q = id ? db.from('items').update(row).eq('id', id) : db.from('items').insert(row);
      q.then(function (r) {
        if (r.error) finish(false, 'Save failed: ' + r.error.message + ' — your form is still filled, fix and tap SAVE ITEM again.');
        else finish(true, 'Saved ✅ "' + row.name + '" is live. Form is clear — add the next one.');
      });
    }
    function afterPhoto(photoUrl) {
      if (vfile) {
        stage('Uploading video… a big file can take a minute — keep this page open.');
        var vpath = 'videos/' + Date.now() + '-' + vfile.name.replace(/[^\w.\-]/g, '_');
        db.storage.from('item-photos').upload(vpath, vfile).then(function (r) {
          if (r.error) { finish(false, 'Video upload failed: ' + r.error.message + ' — nothing was saved. Try a shorter clip.'); return; }
          save(photoUrl, db.storage.from('item-photos').getPublicUrl(vpath).data.publicUrl);
        });
      } else save(photoUrl, null);
    }
    if (file) {
      stage('Uploading photo…');
      var path = Date.now() + '-' + file.name.replace(/[^\w.\-]/g, '_');
      db.storage.from('item-photos').upload(path, file).then(function (r) {
        if (r.error) { finish(false, 'Photo upload failed: ' + r.error.message + ' — nothing was saved.'); return; }
        afterPhoto(db.storage.from('item-photos').getPublicUrl(path).data.publicUrl);
      });
    } else afterPhoto(null);
  });
  document.getElementById('items-list').addEventListener('click', function (e) {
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
      document.getElementById('item-id').value = it.id;
      document.getElementById('item-name').value = it.name || '';
      document.getElementById('item-price').value = it.price || '';
      document.getElementById('item-details').value = it.details || '';
      document.getElementById('item-video').value = it.video_url || '';
      document.getElementById('photo-current').innerHTML = it.photo_url
        ? '<p class="note" style="margin:8px 0 2px">Current photo on this item:</p><img src="' + esc(it.photo_url) + '" alt="" style="max-width:140px;border-radius:10px;display:block"><p class="note">It stays — only pick a new file if you want to replace it.</p>'
        : '<p class="note" style="margin:8px 0 2px">No photo on this item yet.</p>';
      document.getElementById('video-current').innerHTML = it.video_url
        ? '<p class="note" style="margin:8px 0 2px">✅ A video is attached to this item. It stays — only pick a new file to replace it.</p>'
        : '<p class="note" style="margin:8px 0 2px">No video on this item yet.</p>';
      document.getElementById('item-category').value = it.category_id || '';
      document.getElementById('item-new').checked = !!it.is_new;
      document.getElementById('item-trending').checked = !!it.is_trending;
      document.getElementById('item-favorite').checked = !!it.is_favorite;
      document.getElementById('item-sold').checked = !!it.sold_out;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      say('Editing "' + it.name + '" — change what you want and hit SAVE ITEM. (Photo and video stay unless you pick new ones.)');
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

  // ---------- settings ----------
  function loadSettings() {
    db.from('settings').select('*').eq('id', 1).single().then(function (r) {
      if (!r.data) return;
      var d = r.data;
      document.getElementById('set-phone').value = d.phone || '';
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
