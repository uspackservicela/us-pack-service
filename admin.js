// US Pack Service — owner admin (v3). Item changes stage into a
// draft on this phone and publish together; everything else
// (categories, reviews, FAQs, drop list, site details, and the
// apparel panel) still saves live, exactly as before.
(function () {
  // ---------- wrong-repo tripwire ----------
  // If these admin files ever get uploaded into the OTHER site's
  // repo, the admin still opens (both shops share one database),
  // but nothing lines up with the shop a visitor sees. Shout about
  // it at the very top. On the right host - and on localhost /
  // file:// previews - nothing shows and nothing changes.
  var SITE_ID = 'menu';
  var SITE_LABEL = 'MENU';
  var OTHER_LABEL = 'APPAREL';
  var OTHER_HOST = 'us-pack-service-apparel.uspackservicela.workers.dev';
  (function () {
    var h = location.hostname || '';
    if (!h || h === 'localhost' || h === '127.0.0.1' || location.protocol === 'file:') return;
    if (h !== OTHER_HOST) return;
    var bar = document.createElement('div');
    bar.id = 'tripwire-banner';
    bar.textContent = '⚠ These are the ' + SITE_LABEL + ' admin files on the ' + OTHER_LABEL +
      ' address — wrong repo. Nothing here will work right until the correct files are uploaded.';
    bar.style.cssText = 'background:#ff4d00;color:#fff;font:800 15px/1.45 Inter,system-ui,sans-serif;' +
      'text-align:center;padding:12px 16px;position:sticky;top:0;z-index:99999;';
    if (document.body) document.body.insertBefore(bar, document.body.firstChild);
  })();

  // Pull-to-refresh for the installed (standalone) app: iOS gives no
  // swipe-down reload there, and the page's overscroll handling
  // suppresses the browser's own — so the gesture lives here. At the
  // very top of the page, a firm, mostly-vertical pull drags the
  // pill in; letting go past the threshold refreshes the DATA
  // (loadAll - the same loaders the page boots with) instead of
  // reloading the page, so an open draft is never at risk: the
  // draft lives in localStorage and the loaders re-apply it over
  // the fresh rows. If the data refresh ever throws, it falls back
  // to the old cache-busting reload. The gesture's direction is
  // decided from its first real movement: a sideways swipe is never
  // a pull, and pulls that start inside a fixed overlay (the
  // editor sheet, the draft bar) or a scrollable sub-area are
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
        el = el.parentElement;
      }
      return false;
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
        try {
          loadAll();
          say('Refreshed — pulled the latest from the site.');
        } catch (err) {
          location.replace(location.pathname + '?r=' + Date.now() + location.hash);
          return;
        }
        setTimeout(function () { hidePill(); refreshing = false; }, 700);
      }, 180);
    }
    document.addEventListener('touchstart', function (e) {
      if (refreshing) return;
      tracking = false; decided = false; vertical = false; pull = 0;
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      if (window.__uspsDragActive) return;
      if (inOverlay(e.target)) return;
      var ap = document.getElementById('admin-panel');
      if (!ap || ap.classList.contains('hidden')) return;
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
      if (window.__uspsDragActive) { pull = 0; hidePill(); return; }
      if (pull >= THRESHOLD) doRefresh();
      else hidePill();
      pull = 0;
    });
    document.addEventListener('touchcancel', function () {
      tracking = false; pull = 0; hidePill();
    });
  })();

  var cfg = window.USPS_CONFIG || {};
  var status = document.getElementById('status');
  function say(msg) { status.textContent = msg; }
  // The #status line sits at the very top of the panel - far above
  // the Save button inside the editor sheet on a phone, so a "Save
  // failed" there is easy to miss. Item-save messages ALSO land in
  // #item-save-msg, right under the button.
  var itemSaveMsg = document.getElementById('item-save-msg');
  function sayItem(msg, isErr) {
    say(msg);
    if (itemSaveMsg) {
      itemSaveMsg.textContent = msg;
      itemSaveMsg.className = 'save-msg ' + (isErr ? 'err' : 'ok');
    }
  }
  // ---------- session guard ----------
  // The database only lets a LOGGED-IN admin write; everyone else
  // can read but every save/upload is refused with "new row
  // violates row-level security policy". If this page sits open
  // until the login session dies, saves start failing exactly like
  // that while the items still load. So before publishing, confirm
  // the session is alive (refreshing it if we can), and translate
  // any auth/RLS refusal into plain words.
  var SESSION_MSG = 'Your login session expired - log out and back in, then try again.';
  function isAuthError(err) {
    var m = (err && err.message) || '';
    return /row-level security|jwt|not authenticated|permission denied/i.test(m);
  }
  function ensureSession() {
    if (!db || !db.auth) return Promise.resolve(false);
    return db.auth.getSession().then(function (r) {
      if (r && r.data && r.data.session) return true;
      return db.auth.refreshSession().then(function (r2) {
        return !!(r2 && r2.data && r2.data.session);
      });
    }).catch(function () { return false; });
  }
  function setDash(id, n) {
    var el = document.getElementById(id);
    if (el) el.textContent = (n == null ? '-' : String(n));
  }

  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.indexOf('PASTE') === 0) {
    document.getElementById('login-status').textContent =
      'Setup not finished: fill in config.js with your Supabase URL and anon key first (see README).';
    return;
  }
  var db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  var cats = [];
  var editMedia = [];
  var editFocal = ''; // '' = automatic center; else "X% Y%" set in the editor

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function stars(n) { var s = ''; for (var i = 0; i < 5; i++) s += i < n ? '⭐' : '☆'; return s; }
  function catOf(it) {
    return cats.filter(function (c) { return c.id === (it && it.category_id); })[0] || null;
  }
  function mediaOf(it) {
    if (it && it.media && it.media.length) return it.media.slice();
    var m = [];
    if (it && it.photo_url) m.push({ t: 'img', u: it.photo_url });
    if (it && it.video_url) m.push({ t: 'vid', u: it.video_url });
    return m;
  }

  // ---------- drag to reorder ----------
  // Pointer-based dragging, so it works with a finger on the phone
  // as well as a mouse: press the drag handle (or the thumbnail
  // itself), drag, let go. The list re-sorts live under the
  // pointer; onDone fires once on release with the container
  // already in its new order. While a drag runs it sets
  // window.__uspsDragActive so the pull-to-refresh stands down.
  function makeDraggable(container, itemSel, handleSel, axis, onDone) {
    if (!container) return;
    container.addEventListener('pointerdown', function (e) {
      if (e.isPrimary === false) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!e.target.closest) return;
      var el = e.target.closest(itemSel);
      if (!el || el.parentElement !== container) return;
      if (handleSel) {
        if (!e.target.closest(handleSel)) return;
      } else if (e.target.closest('button')) {
        return; // buttons inside a draggable (the photo x) keep their tap
      }
      e.preventDefault();
      var pid = e.pointerId;
      var startX = e.clientX, startY = e.clientY;
      var startLX = el.offsetLeft, startLY = el.offsetTop;
      var moved = false;
      window.__uspsDragActive = true;
      var capEl = handleSel ? e.target.closest(handleSel) : el;
      if (capEl && capEl.setPointerCapture) {
        try { capEl.setPointerCapture(pid); } catch (err) { /* no capture: the document listeners below still carry the drag */ }
      }
      el.classList.add('dragging');
      el.style.position = 'relative';
      el.style.zIndex = '6';
      el.style.pointerEvents = 'none';
      function paint(ev) {
        el.style.transform = 'translate(' +
          ((ev.clientX - startX) - (el.offsetLeft - startLX)) + 'px,' +
          ((ev.clientY - startY) - (el.offsetTop - startLY)) + 'px)';
      }
      function onMove(ev) {
        if (ev.pointerId !== pid) return;
        if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 4) moved = true;
        paint(ev);
        if (ev.clientY < 80) window.scrollBy(0, -12);
        else if (ev.clientY > window.innerHeight - 80) window.scrollBy(0, 12);
        var t = document.elementFromPoint(ev.clientX, ev.clientY);
        var over = (t && t.closest) ? t.closest(itemSel) : null;
        if (!over || over === el || over.parentElement !== container) return;
        var r = over.getBoundingClientRect();
        var before;
        if (axis === 'y') before = ev.clientY < r.top + r.height / 2;
        else if (ev.clientY < r.top) before = true;
        else if (ev.clientY > r.bottom) before = false;
        else before = ev.clientX < r.left + r.width / 2;
        if (before) container.insertBefore(el, over);
        else container.insertBefore(el, over.nextSibling);
        paint(ev);
      }
      function onUp(ev) {
        if (ev.pointerId !== pid) return;
        if (capEl && capEl.releasePointerCapture) {
          try { capEl.releasePointerCapture(pid); } catch (err) { /* capture already released on pointerup */ }
        }
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        window.__uspsDragActive = false;
        el.classList.remove('dragging');
        el.style.transform = '';
        el.style.position = '';
        el.style.zIndex = '';
        el.style.pointerEvents = '';
        if (moved && typeof onDone === 'function') onDone(container);
      }
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });
  }
  // ---------- two-tap delete confirm ----------
  // First tap arms a delete button for 3 seconds; only a second
  // tap while it is armed actually deletes. No browser confirm
  // dialogs, so a stray tap mid-scroll can never delete anything.
  var armTimers = {};
  function armDelete(btn, key, armText) {
    if (!btn) return true;
    if (btn.getAttribute('data-armed') === '1') {
      btn.removeAttribute('data-armed');
      btn.classList.remove('armed');
      if (armTimers[key]) { clearTimeout(armTimers[key]); delete armTimers[key]; }
      return true;
    }
    btn.setAttribute('data-armed', '1');
    if (!btn.getAttribute('data-orig-text')) btn.setAttribute('data-orig-text', btn.textContent);
    btn.textContent = armText || 'TAP AGAIN TO CONFIRM DELETE';
    btn.classList.add('armed');
    if (armTimers[key]) clearTimeout(armTimers[key]);
    armTimers[key] = setTimeout(function () {
      delete armTimers[key];
      if (!btn.isConnected) return;
      btn.removeAttribute('data-armed');
      btn.classList.remove('armed');
      var orig = btn.getAttribute('data-orig-text');
      if (orig) btn.textContent = orig;
    }, 3000);
    return false;
  }

  // ---------- draft: preview before publish ----------
  // Item changes (add / edit / delete / reorder, photos and videos
  // included) no longer write to the live menu the moment they are
  // saved. They stage into a draft kept in localStorage on this
  // phone - the same phone runs the admin and the menu, and the
  // menu has a preview mode that reads this same draft (and skips
  // the door code + 21+ gates for the owner). Publish pushes the
  // staged changes through the exact save paths this file always
  // used (storage uploads to item-photos + items writes); Discard
  // throws the draft away and the menu never changed. Categories,
  // reviews, FAQs, drop list, site details and the apparel panel
  // are NOT part of the draft - they still save live, as before.
  // Draft shape: { upserts: {id: row}, inserts: [row...],
  // deletes: [id...], order: [id...] | null, uploads: [path...] }.
  // New items carry a temporary "draft-..." id until publish
  // gives them a real one. New photos AND videos upload to
  // storage the moment they are added in the editor
  // (upload-on-stage), under the same layout the old save used
  // (photos at the bucket root, videos in videos/): the draft
  // stores only the resulting links, never the file itself - a
  // few full-size phone photos as data URLs used to blow the
  // localStorage quota and the save died with "draft too big".
  // An uploaded file is invisible on the menu until Publish
  // writes a row pointing at it. uploads[] tracks the storage
  // paths created while staging: Publish untracks them (the
  // rows reference them now); Discard deletes them best-effort
  // so orphans do not pile up. Drafts saved by the old code may
  // still carry data URLs in their rows - publish still uploads
  // those, exactly as before.
  var DRAFT_KEY = 'usps-menu-draft-v1';
  function emptyDraft() { return { upserts: {}, inserts: [], deletes: [], order: null, uploads: [] }; }
  var draft = (function () {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (d && d.upserts && d.inserts && d.deletes) {
        if (!Array.isArray(d.uploads)) d.uploads = [];
        return d;
      }
    } catch (e) {}
    return emptyDraft();
  })();
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); return true; }
    catch (e) { return false; } // quota: the draft is links + text only now, so this is a metadata edge case
  }
  function draftCount() {
    return draft.inserts.length + draft.deletes.length +
      Object.keys(draft.upserts).length + (draft.order ? 1 : 0);
  }
  function isDraftInsert(id) {
    return draft.inserts.some(function (r) { return String(r.id) === String(id); });
  }
  function findMerged(id) {
    return (window._items || []).filter(function (i) { return String(i.id) === String(id); })[0] || null;
  }
  // The list the admin works on: live rows with the draft laid
  // over them - upserts replace, deletes vanish, inserts append,
  // and a staged order rearranges the whole list.
  function mergedItems() {
    var del = {};
    draft.deletes.forEach(function (id) { del[String(id)] = true; });
    var out = [];
    (window._liveItems || []).forEach(function (it) {
      if (del[String(it.id)]) return;
      out.push(draft.upserts[String(it.id)] || it);
    });
    draft.inserts.forEach(function (r) { out.push(r); });
    if (draft.order) {
      var pos = {}, fb = {};
      draft.order.forEach(function (id, i) { pos[String(id)] = i; });
      out.forEach(function (it, i) { fb[String(it.id)] = i; });
      out.sort(function (a, b) {
        var pa = String(a.id) in pos ? pos[String(a.id)] : 100000 + fb[String(a.id)];
        var pb = String(b.id) in pos ? pos[String(b.id)] : 100000 + fb[String(b.id)];
        return pa - pb;
      });
    }
    return out;
  }
  function applyDraftToView() { window._items = mergedItems(); }
  function renderDraftBar() {
    var bar = document.getElementById('draft-bar');
    if (!bar) return;
    var n = draftCount();
    bar.classList.toggle('hidden', !n);
    if (n) document.getElementById('draft-status').textContent =
      'Draft: ' + n + (n === 1 ? ' change' : ' changes') + ' not live';
  }
  // True once the focal column exists on items (the
  // add-focal-menu paste). Detected from the rows themselves:
  // select * only returns the key when the column is there. Until
  // then an item simply carries no focal key on publish, so
  // nothing breaks.
  function focalSupported() {
    return (window._liveItems || []).some(function (i) { return i && ('focal' in i); });
  }
  // ---------- column probes (conditional paste notes) ----------
  // The editor's focal/hidden paste notes only earn their place
  // while a column is genuinely missing. At load, probe each one
  // with a limit-1 select of just that column: PostgREST answers
  // with an error when the column is not there, and only then
  // does the matching note show. A probe that fails outright
  // (offline) proves nothing, so the note keeps its state.
  // Publish keeps its own row-based gating either way.
  function probeColumn(col, noteId) {
    var note = document.getElementById(noteId);
    if (!note || !db) return;
    try {
      var q = db.from('items').select(col);
      if (q && typeof q.limit === 'function') q = q.limit(1);
      q.then(function (r) {
        note.classList.toggle('hidden', !r.error);
      }, function () { /* probe failed: leave the note as it is */ });
    } catch (e) { /* same */ }
  }
  function probeColumns() {
    probeColumn('focal', 'focal-paste-note');
    probeColumn('hidden', 'hidden-paste-note');
  }
  // Same idea for the hidden flag (the add-hidden-menu paste).
  function hiddenSupported() {
    return (window._liveItems || []).some(function (i) { return i && ('hidden' in i); });
  }
  function fileToDataURL(f) {
    return new Promise(function (res) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { res(null); };
      r.readAsDataURL(f);
    });
  }
  function dataUrlToBlob(u) {
    var parts = String(u).split(',');
    var mime = (parts[0].match(/:(.*?);/) || [])[1] || 'application/octet-stream';
    var bin = atob(parts[1] || '');
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }
  function extForMime(mime) {
    return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
      'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov',
      'video/webm': 'webm' }[mime] || 'bin';
  }

  // ---------- upload-on-stage ----------
  // A photo or video picked in the editor uploads to storage
  // right away, under the same layout publish always used
  // (photos at the item-photos bucket root, videos under
  // videos/); only its link rides in the draft. Before the
  // upload, images are lightly prepared: capped at 2048px on
  // the long edge so a full-size phone photo does not crawl up
  // on mobile data. Re-encoding only happens when a resize is
  // needed - JPEG at quality 0.87, PNG stays PNG (transparency
  // survives), GIF and anything the browser cannot decode
  // (e.g. HEIC in some browsers) uploads exactly as picked.
  // Videos upload as-is.
  function prepMediaFile(f) {
    var isImg = !!(f && f.type && f.type.indexOf('image/') === 0);
    if (!isImg || f.type === 'image/gif') return Promise.resolve(f);
    return new Promise(function (resolve) {
      var settled = false;
      function fin(b) { if (!settled) { settled = true; resolve(b || f); } }
      var url = null;
      try {
        if (typeof Image === 'undefined' || !URL.createObjectURL) return fin(f);
        url = URL.createObjectURL(f);
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width || 0;
            var h = img.naturalHeight || img.height || 0;
            if (url) URL.revokeObjectURL(url);
            if (!w || !h) return fin(f);
            var scale = Math.min(1, 2048 / Math.max(w, h));
            if (scale >= 1) return fin(f); // small enough: upload untouched
            var cv = document.createElement('canvas');
            cv.width = Math.round(w * scale);
            cv.height = Math.round(h * scale);
            var cx = cv.getContext && cv.getContext('2d');
            if (!cx || !cv.toBlob) return fin(f);
            cx.drawImage(img, 0, 0, cv.width, cv.height);
            var type = f.type === 'image/png' ? 'image/png' : 'image/jpeg';
            cv.toBlob(function (b) { fin(b); }, type, type === 'image/jpeg' ? 0.87 : undefined);
          } catch (e) { fin(f); }
        };
        img.onerror = function () {
          if (url) { try { URL.revokeObjectURL(url); } catch (e) {} }
          fin(f);
        };
        img.src = url;
      } catch (e) { fin(f); }
    });
  }
  // Uploads one picked file to storage NOW and resolves with
  // { t, u, path } - the media entry plus its storage path.
  // Rejects on any failure; nothing falls back to a data URL.
  function uploadStagedFile(f) {
    return ensureSession().then(function (ok) {
      if (!ok) throw new Error(SESSION_MSG);
      return prepMediaFile(f).then(function (blob) {
        var mime = (blob && blob.type) || f.type || '';
        var isVid = f.type.indexOf('video') === 0;
        var path = (isVid ? 'videos/' : '') + Date.now() + '-' +
          Math.floor(Math.random() * 1e6) + '.' + extForMime(mime);
        return db.storage.from('item-photos').upload(path, blob).then(function (r) {
          if (r.error) throw r.error;
          return {
            t: isVid ? 'vid' : 'img',
            u: db.storage.from('item-photos').getPublicUrl(path).data.publicUrl,
            path: path
          };
        });
      });
    });
  }
  function trackStagedUpload(path) {
    if (!path || draft.uploads.indexOf(path) !== -1) return;
    draft.uploads.push(path);
    saveDraft();
  }
  function untrackStagedUploads(paths) {
    if (!paths || !paths.length) return;
    draft.uploads = draft.uploads.filter(function (p) { return paths.indexOf(p) === -1; });
  }
  // Best-effort storage cleanup for files a draft staged but
  // never published. A failed delete never blocks anything -
  // the file just stays in the bucket, unreferenced.
  function deleteStagedUploads(paths) {
    if (!paths || !paths.length || !db || !db.storage) return;
    try {
      var sb = db.storage.from('item-photos');
      if (sb && typeof sb.remove === 'function') {
        Promise.resolve(sb.remove(paths.slice())).catch(function () {});
      }
    } catch (e) { /* best effort */ }
  }
  function uploadErrorText(err) {
    if (err && err.message === SESSION_MSG) return SESSION_MSG;
    if (isAuthError(err)) return SESSION_MSG;
    return 'That file could not be uploaded — check your connection, then pick it again. Nothing was added.';
  }

  // ---------- publish / discard / preview ----------
  var publishing = false;
  function publishDraft() {
    if (publishing || !draftCount()) return;
    publishing = true;
    say('Checking your login...');
    ensureSession().then(function (ok) {
      if (!ok) { publishing = false; say(SESSION_MSG); return; }
      say('Publishing your draft...');
      var idMap = {};       // temporary draft id -> real id, for the order pass
      var uploadCache = {}; // the same data URL can sit in media twice - upload it once
      function uploadDataUrl(u, isVid) {
        if (!uploadCache[u]) {
          uploadCache[u] = Promise.resolve().then(function () {
            var blob = dataUrlToBlob(u);
            var path = (isVid ? 'videos/' : '') + Date.now() + '-' +
              Math.floor(Math.random() * 1e6) + '.' + extForMime(blob.type);
            return db.storage.from('item-photos').upload(path, blob).then(function (r) {
              if (r.error) throw r.error;
              return db.storage.from('item-photos').getPublicUrl(path).data.publicUrl;
            });
          });
        }
        return uploadCache[u];
      }
      // A staged row with every data: photo/video swapped for its
      // uploaded storage link, and photo_url / video_url rebuilt
      // from the resolved media - the same fields the old save
      // always wrote.
      function resolveMedia(row) {
        var out = JSON.parse(JSON.stringify(row));
        var jobs = [];
        (out.media || []).forEach(function (m) {
          if (m.u && m.u.indexOf('data:') === 0) {
            jobs.push(uploadDataUrl(m.u, m.t === 'vid').then(function (url) { m.u = url; }));
          }
        });
        return Promise.all(jobs).then(function () {
          var firstImg = (out.media || []).filter(function (m) { return m.t === 'img'; })[0];
          var firstVid = (out.media || []).filter(function (m) { return m.t === 'vid'; })[0];
          out.photo_url = firstImg ? firstImg.u : '';
          out.video_url = firstVid ? firstVid.u : '';
          return out;
        });
      }
      function prepRow(row, keepSort) {
        var r = {};
        Object.keys(row).forEach(function (k) { if (k !== 'id' && k !== 'created_at') r[k] = row[k]; });
        if (!keepSort) delete r.sort;
        // No focal column yet and nothing to set: leave the key
        // off entirely so the write cannot fail on it. A focal
        // that IS set goes in - and if the column is missing the
        // write errors and the message below names the paste.
        if (r.focal == null && !focalSupported()) delete r.focal;
        // Same pattern for hidden: an unset flag is left off the
        // write entirely until the column exists, so nothing
        // breaks; a flag that IS set goes in, and if the column
        // is missing the write errors and the message below
        // names the add-hidden-menu paste.
        if (!hiddenSupported() && !r.hidden) delete r.hidden;
        return r;
      }
      // Each staged change is struck off the draft the moment it
      // lands, so if a later step fails, Publish again only
      // retries what is left - nothing is ever written twice.
      var chain = Promise.resolve();
      draft.inserts.slice().forEach(function (row) {
        chain = chain.then(function () {
          return resolveMedia(row).then(function (resolved) {
            return db.from('items').insert(prepRow(resolved, true)).select('id').then(function (res) {
              if (res.error) throw res.error;
              if (res.data && res.data[0]) idMap[String(row.id)] = res.data[0].id;
              draft.inserts = draft.inserts.filter(function (r) { return r !== row; });
              saveDraft();
            });
          });
        });
      });
      Object.keys(draft.upserts).forEach(function (key) {
        var row = draft.upserts[key];
        chain = chain.then(function () {
          return resolveMedia(row).then(function (resolved) {
            return db.from('items').update(prepRow(resolved, false)).eq('id', row.id).then(function (res) {
              if (res.error) throw res.error;
              delete draft.upserts[key];
              saveDraft();
            });
          });
        });
      });
      draft.deletes.slice().forEach(function (id) {
        chain = chain.then(function () {
          return db.from('items').delete().eq('id', id).then(function (res) {
            if (res.error) throw res.error;
            draft.deletes = draft.deletes.filter(function (x) { return String(x) !== String(id); });
            saveDraft();
          });
        });
      });
      chain = chain.then(function () {
        if (!draft.order) return;
        var gone = {};
        draft.deletes.forEach(function (id) { gone[String(id)] = true; });
        var finalIds = draft.order
          .map(function (id) { return idMap[String(id)] || id; })
          .filter(function (id) { return !gone[String(id)]; });
        return Promise.all(finalIds.map(function (id, idx) {
          return db.from('items').update({ sort: (idx + 1) * 10 }).eq('id', id)
            .then(function (res) { if (res.error) throw res.error; });
        })).then(function () { draft.order = null; saveDraft(); });
      });
      chain.then(function () {
        publishing = false;
        // The staged uploads are referenced by the live rows
        // now - resetting the draft untracks them, nothing is
        // deleted.
        draft = emptyDraft();
        try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
        renderDraftBar();
        say('Published — your changes are live on the menu now.');
        loadItems();
      }, function (err) {
        publishing = false;
        var msg = (err && err.message) || 'unknown error';
        if (/focal/i.test(msg)) msg += ' — run the add-focal-menu paste once (SQL Editor, paste add-focal-menu.txt, Run), then tap Publish again.';
        if (/hidden/i.test(msg)) msg += ' — run the add-hidden-menu paste once (SQL Editor, paste add-hidden-menu.txt, Run), then tap Publish again.';
        if (isAuthError(err)) msg = SESSION_MSG;
        say('Publish hit a problem: ' + msg + ' — your draft is still saved, nothing was discarded.');
        renderDraftBar();
      });
    });
  }
  document.getElementById('draft-publish').addEventListener('click', publishDraft);
  document.getElementById('draft-preview').addEventListener('click', function () {
    window.open('index.html?preview=1', '_blank');
  });
  document.getElementById('draft-discard').addEventListener('click', function () {
    if (!armDelete(this, 'draft-discard', 'Tap again to throw the draft away')) return;
    // Files this draft uploaded while staging are referenced by
    // nothing once the draft is gone - delete them best-effort
    // so the bucket does not fill with orphans. Never blocks.
    var staged = (draft.uploads || []).slice();
    draft = emptyDraft();
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    deleteStagedUploads(staged);
    applyDraftToView();
    renderItems();
    renderDraftBar();
    say('Draft discarded — the live menu never changed.');
  });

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
  // Sections inside the tabs fold shut from their heading. The
  // open/closed layout is kept in sessionStorage, so a reload
  // during this visit keeps his layout.
  var SEC_KEY = 'usps_menu_admin_secs';
  function secState() {
    try { return JSON.parse(sessionStorage.getItem(SEC_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveSecState() {
    try {
      var map = {};
      Array.prototype.forEach.call(document.querySelectorAll('.admin-sec'), function (sec) {
        map[sec.getAttribute('data-sec')] = !sec.classList.contains('closed');
      });
      sessionStorage.setItem(SEC_KEY, JSON.stringify(map));
    } catch (e) { /* storage unavailable: sections still toggle */ }
  }
  function setSecOpen(sec, open) {
    if (!sec) return;
    sec.classList.toggle('closed', !open);
    var head = sec.querySelector('.sec-toggle');
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    saveSecState();
  }
  function openSectionFor(el) {
    if (!el || !el.closest) return;
    var sec = el.closest('.admin-sec');
    if (sec && sec.classList.contains('closed')) setSecOpen(sec, true);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.sec-toggle'), function (head) {
    function toggle() {
      var sec = head.closest('.admin-sec');
      if (sec) setSecOpen(sec, sec.classList.contains('closed'));
    }
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  });
  (function applySecState() {
    var map = secState();
    Array.prototype.forEach.call(document.querySelectorAll('.admin-sec'), function (sec) {
      var key = sec.getAttribute('data-sec');
      var open = (key in map) ? !!map[key] : (key === 'reviews' || key === 'droplist' || key === 'app-pieces');
      setSecOpen(sec, open);
    });
  })();

  // ---------- top-level tabs ----------
  // Items / Reviews / Drop list / Site / Apparel: one tap switches
  // the whole view instead of one endless scroll. The dashboard
  // cells below jump through the same switcher.
  function showTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab-panel]'), function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-tab-panel') !== name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab-btn[data-tab]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === name);
    });
    // Landing on Reviews, the Drop list or Order taps opens its
    // section - there is nothing else on those tabs to look at.
    if (name === 'reviews' || name === 'droplist' || name === 'orders') {
      var sec = document.querySelector('.admin-sec[data-sec="' + name + '"]');
      if (sec) setSecOpen(sec, true);
    }
    if (name === 'apparel') {
      var asec = document.querySelector('.admin-sec[data-sec="app-pieces"]');
      if (asec) setSecOpen(asec, true);
    }
  }
  Array.prototype.forEach.call(document.querySelectorAll('.tab-btn[data-tab]'), function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });
  function flashSection(h) {
    var targets = [h];
    if (h.nextElementSibling) targets.push(h.nextElementSibling);
    targets.forEach(function (t) { t.classList.remove('sec-flash'); });
    void h.offsetWidth; // restart the animation on repeat taps
    targets.forEach(function (t) { t.classList.add('sec-flash'); });
    setTimeout(function () {
      targets.forEach(function (t) { t.classList.remove('sec-flash'); });
    }, 1600);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.dash-cell[data-goto-tab]'), function (cell) {
    function go() { showTab(cell.getAttribute('data-goto-tab')); }
    cell.addEventListener('click', go);
    cell.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
    });
  });

  function loadAll() {
    loadCats().then(loadItems);
    loadSettings(); loadReviews(); loadFaqs(); loadDroplist();
    loadAppCats().then(loadAppItems); loadAppSettings();
    loadOrders(); probeColumns();
    renderDraftBar();
  }

  // ---------- categories (direct-save, as before) ----------
  function loadCats() {
    return db.from('categories').select('*').order('sort').then(function (r) {
      cats = r.data || [];
      setDash('dash-cats', cats.length);
      document.getElementById('item-category').innerHTML =
        '<option value="">No category</option>' + cats.map(function (c) {
          return '<option value="' + c.id + '">' + esc(c.emoji || '') + ' ' + esc(c.name) + '</option>';
        }).join('');
      renderCatChips();
      renderFilterChips();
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

  // ---------- category chips (item editor) ----------
  // Categories are picked by tapping a chip, not from a dropdown.
  // The hidden select underneath stays the single source the save
  // path reads, so nothing about how an item is stored changes.
  function renderCatChips() {
    var box = document.getElementById('item-cat-chips');
    if (!box) return;
    var sel = document.getElementById('item-category');
    var cur = sel ? sel.value : '';
    var all = [{ id: '', name: 'No category', emoji: '' }].concat(cats);
    box.innerHTML = all.map(function (c) {
      return '<button type="button" class="chip' + (String(c.id) === String(cur) ? ' on' : '') +
        '" data-cat="' + esc(c.id) + '">' + esc((c.emoji ? c.emoji + ' ' : '') + c.name) + '</button>';
    }).join('');
  }
  document.getElementById('item-cat-chips').addEventListener('click', function (e) {
    var chip = e.target.closest ? e.target.closest('[data-cat]') : null;
    if (!chip) return;
    document.getElementById('item-category').value = chip.getAttribute('data-cat');
    renderCatChips();
  });

  // ---------- media picker ----------
  function renderThumbs() {
    document.getElementById('media-current').innerHTML = editMedia.map(function (m, i) {
      var inner = m.t === 'vid'
        ? '<span class="thumb-vid">🎬</span>'
        : '<img src="' + esc(m.u) + '" alt="">';
      return '<span class="thumb">' + inner + (i === 0 ? '<span class="thumb-tag">COVER</span>' : '') +
        '<button type="button" data-rm="' + i + '" aria-label="Remove">&times;</button></span>';
    }).join('') || '<p class="note" style="margin:8px 0 2px">No photos or videos on this item yet — pick files above to add.</p>';
    renderFocal();
  }
  document.getElementById('media-current').addEventListener('click', function (e) {
    var rm = e.target.getAttribute('data-rm');
    if (rm === null || rm === undefined) return;
    editMedia.splice(parseInt(rm, 10), 1);
    renderThumbs();
  });
  makeDraggable(document.getElementById('media-current'), '.thumb', null, 'grid', function (container) {
    var order = Array.prototype.map.call(container.querySelectorAll('.thumb'), function (th) {
      var btn = th.querySelector('[data-rm]');
      return btn ? parseInt(btn.getAttribute('data-rm'), 10) : -1;
    });
    var old = editMedia;
    editMedia = order.map(function (n) { return old[n]; }).filter(Boolean);
    renderThumbs();
  });

  // ---------- photo center (focal) ----------
  // The menu crops every cover photo into its card frame. Where
  // the crop centers decides what survives it. The owner taps the
  // cover photo (or drags the two sliders) and the point is stored
  // on the item as focal "X% Y%"; the menu's card() uses it.
  // Empty focal = automatic (dead center).
  function parseFocal(f) {
    var m = String(f || '').match(/(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
    return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : null;
  }
  function renderFocal() {
    var box = document.getElementById('focal-box');
    if (!box) return;
    var note = document.getElementById('focal-nophoto');
    var cover = null;
    editMedia.forEach(function (m) { if (!cover && m.t === 'img') cover = m.u; });
    if (!cover) {
      box.classList.add('hidden');
      if (note) note.classList.remove('hidden');
      return;
    }
    box.classList.remove('hidden');
    if (note) note.classList.add('hidden');
    var img = document.getElementById('focal-img');
    if (img.getAttribute('src') !== cover) img.src = cover;
    img.style.objectPosition = editFocal || '50% 50%';
    var xy = parseFocal(editFocal);
    var dot = document.getElementById('focal-dot');
    dot.style.left = (xy ? xy.x : 50) + '%';
    dot.style.top = (xy ? xy.y : 50) + '%';
    document.getElementById('focal-x').value = xy ? xy.x : 50;
    document.getElementById('focal-y').value = xy ? xy.y : 50;
    document.getElementById('focal-state').textContent = editFocal
      ? 'Center set by you: ' + editFocal + ' — the menu crops the cover photo around this point.'
      : 'Automatic center right now. Tap the photo — or use the sliders — to choose where it centers.';
  }
  function setFocal(x, y) {
    x = Math.max(0, Math.min(100, Math.round(x)));
    y = Math.max(0, Math.min(100, Math.round(y)));
    editFocal = x + '% ' + y + '%';
    renderFocal();
  }
  document.getElementById('focal-frame').addEventListener('click', function (e) {
    var r = this.getBoundingClientRect();
    if (!r.width || !r.height) return;
    setFocal((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100);
  });
  document.getElementById('focal-x').addEventListener('input', function () {
    var xy = parseFocal(editFocal);
    setFocal(parseInt(this.value, 10), xy ? xy.y : 50);
  });
  document.getElementById('focal-y').addEventListener('input', function () {
    var xy = parseFocal(editFocal);
    setFocal(xy ? xy.x : 50, parseInt(this.value, 10));
  });
  document.getElementById('focal-reset').addEventListener('click', function () {
    editFocal = '';
    renderFocal();
  });

  // ---------- items ----------
  function clearItemForm() {
    ['item-id', 'item-name', 'item-price', 'item-details', 'item-media'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    document.getElementById('item-category').value = '';
    renderCatChips();
    ['item-new', 'item-trending', 'item-favorite', 'item-sold', 'item-hidden'].forEach(function (id) {
      document.getElementById(id).checked = false;
    });
    editMedia = [];
    editFocal = '';
    renderThumbs();
  }
  document.getElementById('item-clear').addEventListener('click', clearItemForm);

  // A new item goes at the end of the menu: one step past the
  // highest sort in the whole list, in the same 10, 20, 30...
  // spacing the reorder save uses.
  function nextSort() {
    var max = 0;
    (window._items || []).forEach(function (i) {
      if (typeof i.sort === 'number' && i.sort > max) max = i.sort;
    });
    return max + 10;
  }

  document.getElementById('item-save').addEventListener('click', function () {
    var btn = this;
    var name = document.getElementById('item-name').value.trim();
    if (!name) { sayItem('Give the item a name first.', true); return; }
    btn.disabled = true;
    sayItem('Adding to your draft...');
    stageItemSave(btn, name);
  });

  // Saving an item stages it in the draft - no item row is
  // written until Publish. Picked photos/videos upload to
  // storage first (upload-on-stage) so the draft carries only
  // their links; the menu cannot see an uploaded file until
  // Publish writes the row that points at it. If an upload
  // fails, the files this save already uploaded are taken back
  // down and nothing is staged - never a data URL fallback.
  function stageItemSave(btn, name) {
    var picked = Array.prototype.slice.call(document.getElementById('item-media').files);
    var added = [];
    var batchPaths = [];
    var i = 0;
    function next() {
      if (i >= picked.length) { finishStage(); return; }
      var f = picked[i++];
      sayItem('Uploading file ' + i + ' of ' + picked.length + '...');
      uploadStagedFile(f).then(function (res) {
        added.push({ t: res.t, u: res.u });
        batchPaths.push(res.path);
        trackStagedUpload(res.path);
        next();
      }, function (err) {
        untrackStagedUploads(batchPaths);
        saveDraft();
        deleteStagedUploads(batchPaths);
        btn.disabled = false;
        sayItem(uploadErrorText(err), true);
      });
    }
    function finishStage() {
      var media = editMedia.concat(added);
      var firstImg = media.filter(function (m) { return m.t === 'img'; })[0];
      var firstVid = media.filter(function (m) { return m.t === 'vid'; })[0];
      var row = {
        name: name,
        price: document.getElementById('item-price').value.trim(),
        details: document.getElementById('item-details').value.trim(),
        category_id: document.getElementById('item-category').value || null,
        media: media,
        photo_url: firstImg ? firstImg.u : '',
        video_url: firstVid ? firstVid.u : '',
        is_new: document.getElementById('item-new').checked,
        is_trending: document.getElementById('item-trending').checked,
        is_favorite: document.getElementById('item-favorite').checked,
        sold_out: document.getElementById('item-sold').checked,
        hidden: document.getElementById('item-hidden').checked,
        focal: editFocal || null
      };
      // No sort in the row on purpose: ordering is set ONLY by
      // dragging / the move buttons in Your items. An edit leaves
      // the item's saved sort untouched, and a brand-new item is
      // appended at the end below.
      var id = document.getElementById('item-id').value;
      if (id && isDraftInsert(id)) {
        // Re-saving an item that only exists in the draft yet:
        // replace its staged row, keeping its id and place.
        draft.inserts = draft.inserts.map(function (r) {
          if (String(r.id) !== String(id)) return r;
          row.id = r.id;
          row.sort = r.sort;
          return row;
        });
      } else if (id) {
        var existing = findMerged(id);
        row.id = existing ? existing.id : id;
        draft.upserts[String(row.id)] = row;
      } else {
        row.id = 'draft-' + Date.now();
        row.sort = nextSort();
        draft.inserts.push(row);
        if (draft.order) draft.order.push(row.id);
      }
      btn.disabled = false;
      if (!saveDraft()) {
        sayItem('Your draft is too big to keep on this phone — photos and videos are heavy. Publish what you have, then add the rest.', true);
        return;
      }
      applyDraftToView();
      renderItems();
      renderDraftBar();
      sayItem('In your draft — "' + name + '" is NOT live yet. Preview it above, then Publish.');
      clearItemForm();
      closeEditor();
    }
    next();
  }

  // ---------- your items: filter, drag + button reorder ----------
  // The grid can be narrowed to one category with the chips on
  // top. Reordering (drag the handle, or the up/down buttons)
  // works on what is visible: the visible items trade places
  // among their own slots in the full order, everything else
  // stays put. A new order renumbers the sort field 10, 20, 30...
  // across the whole list and stages itself into the draft.
  var itemFilter = 'all';
  var itemSearch = '';
  function visibleItems() {
    var items = window._items || [];
    return items.filter(function (i) {
      if (itemFilter === 'favorites') { if (!i.is_favorite) return false; }
      else if (itemFilter === 'none') { if (catOf(i)) return false; }
      else if (itemFilter !== 'all' && String(i.category_id || '') !== String(itemFilter)) return false;
      if (itemSearch && String(i.name || '').toLowerCase().indexOf(itemSearch) === -1) return false;
      return true;
    });
  }
  document.getElementById('items-search').addEventListener('input', function () {
    itemSearch = this.value.trim().toLowerCase();
    renderItems();
  });
  function renderFilterChips() {
    var box = document.getElementById('items-filter');
    if (!box) return;
    var items = window._items || [];
    var favN = items.filter(function (i) { return i.is_favorite; }).length;
    var defs = [{ v: 'all', label: 'All', n: items.length },
      { v: 'favorites', label: '★ Favorites', n: favN }].concat(cats.map(function (c) {
      return {
        v: String(c.id), label: (c.emoji ? c.emoji + ' ' : '') + c.name,
        n: items.filter(function (i) { return String(i.category_id || '') === String(c.id); }).length
      };
    }));
    var orphans = items.filter(function (i) { return !catOf(i); }).length;
    if (orphans) defs.push({ v: 'none', label: 'Uncategorized', n: orphans });
    box.innerHTML = defs.map(function (dfn) {
      return '<button type="button" class="chip' + (String(itemFilter) === dfn.v ? ' on' : '') +
        '" data-filter="' + esc(dfn.v) + '">' + esc(dfn.label) + ' <span class="cnt">' + dfn.n + '</span></button>';
    }).join('');
  }
  document.getElementById('items-filter').addEventListener('click', function (e) {
    var chip = e.target.closest ? e.target.closest('[data-filter]') : null;
    if (!chip) return;
    itemFilter = chip.getAttribute('data-filter');
    renderItems();
  });
  function coverOf(i) {
    var media = mediaOf(i);
    var img = media.filter(function (m) { return m.t === 'img'; })[0];
    return img || media[0] || null;
  }
  function isStagedItem(i) {
    return isDraftInsert(i.id) || !!draft.upserts[String(i.id)];
  }
  function renderItems() {
    renderFilterChips();
    var vis = visibleItems();
    var all = window._items || [];
    setDash('dash-items', all.length);
    document.getElementById('items-list').innerHTML = vis.map(function (i, vi) {
      var cov = coverOf(i);
      var photo;
      if (cov && cov.t === 'vid') photo = '<video src="' + esc(cov.u) + '" muted playsinline></video>';
      else if (cov) photo = '<img src="' + esc(cov.u) + '" alt=""' + (i.focal ? ' style="object-position:' + esc(i.focal) + '"' : '') + '>';
      else photo = '<div class="pcard-nophoto">No photo yet</div>';
      var cat = catOf(i);
      var meta = esc(cat ? ((cat.emoji ? cat.emoji + ' ' : '') + cat.name) : 'Uncategorized') +
        (i.is_new ? ' · NEW' : '') + (i.is_trending ? ' · TRENDING' : '') + (i.is_favorite ? ' · FAVORITE' : '');
      return '<div class="admin-item pcard' + (i.sold_out ? ' is-sold' : '') + (i.hidden ? ' is-hidden' : '') + '" data-row-id="' + i.id + '">' +
        '<div class="pcard-photo" data-edit="' + i.id + '" role="button" aria-label="Edit ' + esc(i.name) + '">' + photo +
        '<span class="drag-handle" data-drag-handle aria-label="Drag to reorder" title="Drag to reorder">&#10495;</span>' +
        (isStagedItem(i) ? '<span class="pcard-pill">In draft</span>' : '') +
        (i.sold_out ? '<span class="pcard-tag">Sold out</span>' : '') +
        (i.hidden ? '<span class="pcard-tag tag-hidden">Hidden</span>' : '') +
        '<button type="button" class="pcard-fav' + (i.is_favorite ? ' on' : '') + '" data-fav-toggle="' + i.id + '" aria-pressed="' + (i.is_favorite ? 'true' : 'false') + '" aria-label="' + (i.is_favorite ? 'Remove ' : 'Add ') + esc(i.name) + (i.is_favorite ? ' from' : ' to') + ' Customer Favorites" title="Customer Favorite">' + (i.is_favorite ? '&#9733;' : '&#9734;') + '</button>' +
        '</div>' +
        '<div class="pcard-main">' +
        '<div class="pcard-info"><strong class="pcard-name">' + esc(i.name) + '</strong>' +
        '<span class="pcard-price">' + esc(i.price || '') + '</span>' +
        '<span class="note">' + meta + '</span></div>' +
        '<button type="button" class="pcard-menubtn" data-menu-btn="' + i.id + '" aria-label="More actions for ' + esc(i.name) + '" aria-haspopup="true" aria-expanded="false">&#8226;&#8226;&#8226;</button>' +
        '<div class="pcard-menu" role="menu">' +
        '<button type="button" class="mbtn" data-edit="' + i.id + '">Edit</button>' +
        '<button type="button" class="mbtn" data-sold-toggle="' + i.id + '">Sold out: ' + (i.sold_out ? 'On' : 'Off') + '</button>' +
        '<button type="button" class="mbtn" data-hide-toggle="' + i.id + '">Hidden: ' + (i.hidden ? 'On' : 'Off') + '</button>' +
        '<button type="button" class="mbtn" data-dup="' + i.id + '">Duplicate</button>' +
        '<button type="button" class="mbtn" data-move-up="' + i.id + '"' + (vi === 0 ? ' disabled' : '') + '>Move up</button>' +
        '<button type="button" class="mbtn" data-move-down="' + i.id + '"' + (vi === vis.length - 1 ? ' disabled' : '') + '>Move down</button>' +
        '<button type="button" class="mbtn mbtn-danger" data-del="' + i.id + '">Delete</button>' +
        '</div>' +
        '</div></div>';
    }).join('') || ('<p class="note">' + (all.length
      ? (itemSearch
        ? 'No items match "' + esc(itemSearch) + '".'
        : (itemFilter === 'favorites'
          ? 'No Customer Favorites yet — tap the ☆ on any item to add it here.'
          : 'Nothing in this category yet.'))
      : 'No items yet — add your first one with the Add an item button.') + '</p>');
  }
  function applyVisibleOrder(newVis) {
    var items = window._items || [];
    var inVis = {};
    newVis.forEach(function (i) { inVis[String(i.id)] = true; });
    var merged = [], k = 0;
    items.forEach(function (it) { merged.push(inVis[String(it.id)] ? newVis[k++] : it); });
    window._items = merged;
  }
  // Reordering stages into the draft like every other item
  // change: the full new order is remembered, and Publish writes
  // the sort numbers (10, 20, 30...) through in one pass.
  function persistItemOrder() {
    var items = window._items || [];
    items.forEach(function (it, idx) { it.sort = (idx + 1) * 10; });
    draft.order = items.map(function (it) { return it.id; });
    if (!saveDraft()) {
      say('Your draft is too big to keep on this phone — publish what you have, then reorder.');
      return;
    }
    renderDraftBar();
    renderItems();
    say('New order is in your draft — Publish to make it live.');
  }
  function moveItem(id, dir) {
    var vis = visibleItems();
    var idx = -1;
    vis.forEach(function (i, k) { if (String(i.id) === String(id)) idx = k; });
    var j = idx + dir;
    if (idx < 0 || j < 0 || j >= vis.length) return;
    var tmp = vis[idx]; vis[idx] = vis[j]; vis[j] = tmp;
    applyVisibleOrder(vis);
    renderItems();
    persistItemOrder();
  }
  makeDraggable(document.getElementById('items-list'), '.admin-item', '.drag-handle', 'grid', function (container) {
    var byId = {};
    (window._items || []).forEach(function (i) { byId[String(i.id)] = i; });
    var newVis = Array.prototype.map.call(container.querySelectorAll('.admin-item'), function (row) {
      return byId[row.getAttribute('data-row-id')];
    }).filter(Boolean);
    if (newVis.length !== visibleItems().length) { renderItems(); return; }
    applyVisibleOrder(newVis);
    renderItems();
    persistItemOrder();
  });

  function loadItems() {
    db.from('items').select('*').order('sort').order('created_at').then(function (r) {
      var items = r.data || [];
      window._liveItems = items;
      applyDraftToView();
      renderItems();
      renderDraftBar();
    });
  }

  // ---------- item editor sheet ----------
  // The editor lives in a slide-over sheet: tapping an item's
  // photo (or its Edit button) opens it filled; Add an item
  // opens it cleared. Closing keeps whatever is typed, exactly
  // like the old always-on form did.
  function openEditor(it) {
    document.getElementById('sheet-title').textContent = it ? ('Editing: ' + (it.name || 'item')) : 'Add an item';
    document.getElementById('editor-sheet').classList.remove('sheet-closed');
    document.getElementById('sheet-scrim').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
  function closeEditor() {
    document.getElementById('editor-sheet').classList.add('sheet-closed');
    document.getElementById('sheet-scrim').classList.add('hidden');
    document.body.style.overflow = '';
  }
  document.getElementById('sheet-close').addEventListener('click', closeEditor);
  document.getElementById('sheet-scrim').addEventListener('click', closeEditor);
  document.getElementById('add-item-btn').addEventListener('click', function () {
    clearItemForm();
    openEditor(null);
  });
  function fillAndOpenEditor(id) {
    var it = (window._items || []).filter(function (i) { return String(i.id) === String(id); })[0];
    if (!it) return;
    document.getElementById('item-id').value = it.id;
    document.getElementById('item-name').value = it.name || '';
    document.getElementById('item-price').value = it.price || '';
    document.getElementById('item-details').value = it.details || '';
    document.getElementById('item-category').value = it.category_id || '';
    renderCatChips();
    document.getElementById('item-new').checked = !!it.is_new;
    document.getElementById('item-trending').checked = !!it.is_trending;
    document.getElementById('item-favorite').checked = !!it.is_favorite;
    document.getElementById('item-sold').checked = !!it.sold_out;
    document.getElementById('item-hidden').checked = !!it.hidden;
    document.getElementById('item-media').value = '';
    editMedia = mediaOf(it);
    editFocal = it.focal || '';
    renderThumbs();
    openEditor(it);
    say('Editing "' + it.name + '" — change anything, then Save item to draft.');
  }

  // ---------- quick actions on the grid cards ----------
  // Sold out / Hidden / Customer Favorite flip straight from a
  // card, no editor: the flip stages into the draft like every
  // other item change. The star on each card photo is the
  // favorites manager - the ★ Favorites chip above the grid
  // lists exactly the favorited set.
  function rowFromItem(it) {
    var row = {};
    Object.keys(it).forEach(function (k) {
      if (k !== 'id' && k !== 'sort' && k !== 'created_at') row[k] = it[k];
    });
    if (!('hidden' in row)) row.hidden = false;
    if (!('focal' in row)) row.focal = null;
    row.id = it.id;
    return row;
  }
  function stageFlag(id, key) {
    var it = findMerged(id);
    if (!it) return;
    var val = !it[key];
    if (isDraftInsert(id)) {
      draft.inserts.forEach(function (r) { if (String(r.id) === String(id)) r[key] = val; });
    } else if (draft.upserts[String(it.id)]) {
      draft.upserts[String(it.id)][key] = val;
    } else {
      var row = rowFromItem(it);
      row[key] = val;
      draft.upserts[String(it.id)] = row;
    }
    if (!saveDraft()) {
      say('Your draft is too big to keep on this phone — publish what you have first.');
      return;
    }
    applyDraftToView();
    renderItems();
    renderDraftBar();
    var what = key === 'sold_out'
      ? (val ? 'marked SOLD OUT' : 'back on sale')
      : key === 'is_favorite'
        ? (val ? 'added to Customer Favorites' : 'removed from Customer Favorites')
        : (val ? 'hidden' : 'visible again');
    say('"' + it.name + '" is ' + what + ' in your draft — Publish to make it live.');
  }
  // Duplicate stages a copy as a brand-new draft item at the end
  // of the menu; he renames it in the editor.
  function duplicateItem(id) {
    var it = findMerged(id);
    if (!it) return;
    var row = JSON.parse(JSON.stringify(it));
    delete row.created_at;
    row.id = 'draft-' + Date.now();
    row.sort = nextSort();
    draft.inserts.push(row);
    if (draft.order) draft.order.push(row.id);
    if (!saveDraft()) {
      say('Your draft is too big to keep on this phone — publish what you have first.');
      return;
    }
    applyDraftToView();
    renderItems();
    renderDraftBar();
    say('Copy of "' + it.name + '" is in your draft — tap Edit on it to rename, then Publish.');
  }
  // Deleting stages too: the item leaves the admin grid and the
  // preview right away, but the live row is only deleted when
  // the draft is published. Discarding the draft brings it back.
  function stageDelete(id) {
    var it = findMerged(id);
    var label = it ? it.name : 'Item';
    if (isDraftInsert(id)) {
      draft.inserts = draft.inserts.filter(function (r) { return String(r.id) !== String(id); });
    } else {
      var realId = it ? it.id : id;
      if (!draft.deletes.some(function (x) { return String(x) === String(realId); })) {
        draft.deletes.push(realId);
      }
      delete draft.upserts[String(realId)];
    }
    if (draft.order) {
      draft.order = draft.order.filter(function (x) { return String(x) !== String(id); });
    }
    if (!saveDraft()) {
      say('Your draft is too big to keep on this phone — publish what you have first.');
      return;
    }
    applyDraftToView();
    renderItems();
    renderDraftBar();
    say('"' + label + '" is in your draft to be deleted — Publish to make it final, Discard to keep it.');
  }
  // Card action menus: one open at a time; a tap anywhere else
  // on the page closes them. The actions themselves keep the
  // exact same data-* attributes (and draft staging) as the old
  // on-card buttons - they just live in the popover now.
  function closeCardMenus() {
    Array.prototype.forEach.call(document.querySelectorAll('.pcard-menu.open'), function (m) {
      m.classList.remove('open');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-menu-btn][aria-expanded="true"]'), function (b) {
      b.setAttribute('aria-expanded', 'false');
    });
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-menu-btn]') || e.target.closest('.pcard-menu')) return;
    closeCardMenus();
  });
  document.getElementById('items-list').addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('.drag-handle')) return; // the handle drags; it never edits
    var menuBtn = e.target.closest('[data-menu-btn]');
    if (menuBtn) {
      var mCard = menuBtn.closest('.pcard');
      var mMenu = mCard ? mCard.querySelector('.pcard-menu') : null;
      var willOpen = !!(mMenu && !mMenu.classList.contains('open'));
      closeCardMenus();
      if (mMenu && willOpen) {
        mMenu.classList.add('open');
        menuBtn.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    var mvUp = e.target.closest('[data-move-up]');
    if (mvUp) { moveItem(mvUp.getAttribute('data-move-up'), -1); return; }
    var mvDn = e.target.closest('[data-move-down]');
    if (mvDn) { moveItem(mvDn.getAttribute('data-move-down'), 1); return; }
    var soldT = e.target.closest('[data-sold-toggle]');
    if (soldT) { stageFlag(soldT.getAttribute('data-sold-toggle'), 'sold_out'); return; }
    var hideT = e.target.closest('[data-hide-toggle]');
    if (hideT) { stageFlag(hideT.getAttribute('data-hide-toggle'), 'hidden'); return; }
    var favT = e.target.closest('[data-fav-toggle]');
    if (favT) {
      // The star sits inside the photo's edit target: one tap
      // stages the flag, and the tap must never fall through to
      // the card's edit handler.
      e.stopPropagation();
      stageFlag(favT.getAttribute('data-fav-toggle'), 'is_favorite');
      return;
    }
    var dup = e.target.closest('[data-dup]');
    if (dup) { duplicateItem(dup.getAttribute('data-dup')); return; }
    var del = e.target.closest('[data-del]');
    if (del) {
      if (!armDelete(del, 'item:' + del.getAttribute('data-del'))) return;
      stageDelete(del.getAttribute('data-del'));
      return;
    }
    var edit = e.target.closest('[data-edit]');
    if (edit) fillAndOpenEditor(edit.getAttribute('data-edit'));
  });

  // ---------- reviews (direct-save, as before) ----------
  function loadReviews() {
    db.from('reviews').select('*').order('created_at', { ascending: false }).then(function (r) {
      var revs = r.data || [];
      setDash('dash-reviews', revs.filter(function (rv) { return !rv.approved; }).length);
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

  // ---------- FAQs (direct-save, as before) ----------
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

  // ---------- drop list (direct-save, as before) ----------
  function loadDroplist() {
    db.from('droplist').select('*').order('created_at', { ascending: false }).then(function (r) {
      var rows = r.data || [];
      setDash('dash-drops', rows.length);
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

  // ---------- order taps ----------
  // The menu site logs a row into order_events every time a
  // customer taps Quick Order, one of the prewritten text buttons,
  // or the appointment submit. A tap is not proof the message was
  // sent - it proves the pipe was opened with the order ready.
  // The badge on the Orders tab counts the unseen ones; this list
  // is refreshed by loadAll (and therefore by pull-to-refresh).
  function setOrdersBadge(n) {
    var b = document.getElementById('orders-badge');
    if (!b) return;
    b.textContent = n;
    b.classList.toggle('hidden', !n);
  }
  function channelLabel(c) {
    return { text: 'Text', dm: 'DM', appointment: 'Appointment' }[c] || (c || 'Order');
  }
  function loadOrders() {
    db.from('order_events').select('*').order('created_at', { ascending: false }).then(function (r) {
      var list = document.getElementById('orders-list');
      if (r.error) {
        setOrdersBadge(0);
        if (list) list.innerHTML = '<p class="note">Order taps are not switched on yet: run the order-events paste once (SQL Editor — paste order-events.txt and tap Run), then taps land here on their own.</p>';
        return;
      }
      var rows = r.data || [];
      setOrdersBadge(rows.filter(function (e) { return !e.seen; }).length);
      if (!list) return;
      list.innerHTML = rows.slice(0, 50).map(function (e) {
        return '<div class="row-item order-row' + (e.seen ? '' : ' unseen') + '"><span><strong>' +
          esc(channelLabel(e.channel)) + '</strong> — ' + esc(new Date(e.created_at).toLocaleString()) +
          (e.seen ? '' : ' · <span class="order-new">NEW</span>') +
          '<br>' + esc(e.summary || '').replace(/\n/g, '<br>') + '</span></div>';
      }).join('') || '<p class="note">No order taps yet. When a customer taps Quick Order, a text button or the appointment button on the site, it lands here.</p>';
    });
  }
  document.getElementById('orders-seen-btn').addEventListener('click', function () {
    db.from('order_events').update({ seen: true }).eq('seen', false).then(function (r) {
      if (r.error) { say('Could not mark order taps seen: ' + r.error.message); return; }
      loadOrders();
    });
  });

  // ---------- settings (direct-save, as before) ----------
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

  // ---------- apparel (public store) — legacy panel, direct-save ----------
  // This panel manages the OTHER store (the public apparel site)
  // and still saves live, piece by piece, exactly as it always
  // did. The apparel site's own admin carries the draft + preview
  // flow for those pieces.
  var appCats = [];
  var appEditMedia = [];
  function gotoApparelForm() {
    showTab('apparel');
    var sec = document.querySelector('.admin-sec[data-sec="app-pieces"]');
    if (sec) setSecOpen(sec, true);
    var el = document.getElementById('app-item-name');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function loadAppCats() {
    return db.from('apparel_categories').select('*').order('sort').then(function (r) {
      appCats = r.data || [];
      document.getElementById('app-item-category').innerHTML = appCats.map(function (c) {
        return '<option value="' + esc(c.name) + '">' + esc(c.name) + '</option>';
      }).join('');
    });
  }
  function appMediaOf(it) {
    return (it && it.media) ? it.media.slice() : [];
  }
  function renderAppMedia() {
    var el = document.getElementById('app-media-current');
    if (!appEditMedia.length) {
      el.innerHTML = '<p class="note" style="margin:8px 0 2px">No photos or videos on this piece yet — pick files above to add.</p>';
      return;
    }
    el.innerHTML = '<p class="note" style="margin:8px 0 4px">On this piece now (' + appEditMedia.length + ') — tap ✕ to remove one:</p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' + appEditMedia.map(function (m, i) {
        var thumb = m.t === 'vid'
          ? '<span style="display:flex;align-items:center;justify-content:center;width:64px;height:64px;background:#222;border-radius:10px;font-size:24px">🎬</span>'
          : '<img src="' + esc(m.u) + '" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px;display:block">';
        return '<span style="position:relative;display:inline-block">' + thumb +
          '<button type="button" data-app-rm-media="' + i + '" style="position:absolute;top:-7px;right:-7px;width:22px;height:22px;border-radius:50%;border:none;background:#e5484d;color:#fff;font-weight:700;line-height:1;cursor:pointer">✕</button></span>';
      }).join('') + '</div>';
  }
  document.getElementById('app-media-current').addEventListener('click', function (e) {
    var rm = e.target.getAttribute('data-app-rm-media');
    if (rm === null || rm === undefined) return;
    appEditMedia.splice(parseInt(rm, 10), 1);
    renderAppMedia();
  });
  renderAppMedia();
  function clearAppForm() {
    ['app-item-id', 'app-item-name', 'app-item-price', 'app-item-sizes', 'app-item-details', 'app-item-media'].forEach(function (id) {
      document.getElementById(id).value = '';
    });
    document.getElementById('app-item-sort').value = 0;
    ['app-item-new', 'app-item-sold'].forEach(function (id) {
      document.getElementById(id).checked = false;
    });
    appEditMedia = [];
    renderAppMedia();
  }
  document.getElementById('app-item-clear').addEventListener('click', clearAppForm);
  var appSaving = false;
  function asay(msg) {
    say(msg);
    var el = document.getElementById('app-item-status');
    if (el) el.textContent = msg;
  }
  document.getElementById('app-item-save').addEventListener('click', function () {
    if (appSaving) return; // one save at a time — extra taps are ignored
    var id = document.getElementById('app-item-id').value;
    var row = {
      name: document.getElementById('app-item-name').value.trim(),
      price: document.getElementById('app-item-price').value.trim(),
      category: document.getElementById('app-item-category').value || '',
      sizes: document.getElementById('app-item-sizes').value.trim(),
      details: document.getElementById('app-item-details').value.trim(),
      is_new: document.getElementById('app-item-new').checked,
      sold_out: document.getElementById('app-item-sold').checked,
      sort: parseInt(document.getElementById('app-item-sort').value, 10) || 0
    };
    if (!row.name) { asay('Give the piece a name first.'); return; }
    var picked = Array.prototype.slice.call(document.getElementById('app-item-media').files);
    var btn = document.getElementById('app-item-save');
    appSaving = true;
    btn.disabled = true;
    function stage(label) { btn.textContent = label; asay(label); }
    function finish(ok, msg) {
      appSaving = false;
      btn.disabled = false;
      btn.textContent = 'SAVE PIECE';
      asay(msg);
      if (ok) { clearAppForm(); loadAppItems(); }
    }
    var queue = picked.map(function (f) {
      return { f: f, t: f.type && f.type.indexOf('video') === 0 ? 'vid' : 'img' };
    });
    var added = [];
    function saveAll() {
      row.media = appEditMedia.concat(added);
      stage('Saving "' + row.name + '"…');
      var q = id ? db.from('apparel_items').update(row).eq('id', id) : db.from('apparel_items').insert(row);
      q.then(function (r) {
        if (r.error) finish(false, 'Save failed: ' + r.error.message + ' — your form is still filled, fix and tap SAVE PIECE again.');
        else finish(true, 'Saved ✅ "' + row.name + '" is live on the apparel site with ' + row.media.length + ' photo/video. Form is clear — add the next one.');
      });
    }
    function next(i) {
      if (i >= queue.length) { saveAll(); return; }
      var job = queue[i];
      stage('Uploading ' + (job.t === 'vid' ? 'video' : 'photo') + ' ' + (i + 1) + ' of ' + queue.length + '… keep this page open.');
      var ext = (job.f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^\w]/g, '');
      var path = 'items/' + Date.now() + '-' + i + '.' + (ext || 'bin');
      db.storage.from('apparel-photos').upload(path, job.f).then(function (r) {
        if (r.error) { finish(false, 'Upload failed on file ' + (i + 1) + ' of ' + queue.length + ': ' + r.error.message + ' — nothing was saved.'); return; }
        added.push({ t: job.t, u: db.storage.from('apparel-photos').getPublicUrl(path).data.publicUrl });
        next(i + 1);
      });
    }
    next(0);
  });
  function loadAppItems() {
    db.from('apparel_items').select('*').order('sort').order('created_at').then(function (r) {
      var items = r.data || [];
      window._appItems = items;
      document.getElementById('app-items-list').innerHTML = items.map(function (i) {
        return '<div class="admin-item"><span><strong>' + esc(i.name) + '</strong> ' + esc(i.price || '') +
          '<br><span class="note">' + esc(i.category || '') + (i.sold_out ? ' · SOLD OUT' : '') + (i.is_new ? ' · NEW' : '') + '</span></span>' +
          '<span><button class="btn btn-small" data-app-edit="' + i.id + '">Edit</button> ' +
          '<button class="btn btn-small btn-danger" data-app-del="' + i.id + '">Delete</button></span></div>';
      }).join('') || '<p class="note">No pieces yet — add your first one above.</p>';
    });
  }
  document.getElementById('app-items-list').addEventListener('click', function (e) {
    var del = e.target.getAttribute('data-app-del');
    var edit = e.target.getAttribute('data-app-edit');
    if (del) {
      if (!confirm('Delete this piece for good?')) return;
      db.from('apparel_items').delete().eq('id', del).then(function (r) {
        if (r.error) say('Delete failed: ' + r.error.message);
        else { say('Piece deleted.'); loadAppItems(); }
      });
    }
    if (edit) {
      var it = (window._appItems || []).filter(function (i) { return i.id === edit; })[0];
      if (!it) return;
      gotoApparelForm();
      document.getElementById('app-item-id').value = it.id;
      document.getElementById('app-item-name').value = it.name || '';
      document.getElementById('app-item-price').value = it.price || '';
      document.getElementById('app-item-category').value = it.category || '';
      document.getElementById('app-item-sizes').value = it.sizes || '';
      document.getElementById('app-item-details').value = it.details || '';
      document.getElementById('app-item-new').checked = !!it.is_new;
      document.getElementById('app-item-sold').checked = !!it.sold_out;
      document.getElementById('app-item-sort').value = it.sort || 0;
      document.getElementById('app-item-media').value = '';
      appEditMedia = appMediaOf(it);
      renderAppMedia();
      say('Editing "' + it.name + '" — its photos/videos are shown under the picker; ✕ removes one, picking files adds more. Then hit SAVE PIECE.');
    }
  });

  // ---------- apparel settings (direct-save, as before) ----------
  function loadAppSettings() {
    db.from('apparel_settings').select('*').eq('id', 1).single().then(function (r) {
      if (!r.data) return;
      document.getElementById('app-set-announcement').value = r.data.announcement || '';
      document.getElementById('app-set-about').value = r.data.about_text || '';
      document.getElementById('app-set-instagram').value = r.data.instagram || '';
    });
  }
  document.getElementById('app-set-save').addEventListener('click', function () {
    db.from('apparel_settings').update({
      announcement: document.getElementById('app-set-announcement').value.trim(),
      about_text: document.getElementById('app-set-about').value.trim(),
      instagram: document.getElementById('app-set-instagram').value.trim().replace(/^@/, '')
    }).eq('id', 1).then(function (r) {
      if (r.error) say('Save failed: ' + r.error.message);
      else say('Apparel details saved ✅');
    });
  });
})();
