/* Hub - setup. Merges config.defaults.js with the visitor's saved profile (hub_profile),
   applies it to the page before hub.js and widgets.js run, and drives the setup wizard.
   The profile only ever lives in this browser's localStorage, or in a backup file the
   visitor exports themselves. */
(function () {
  'use strict';

  var KEY = 'hub_profile';
  var D = window.HUB_DEFAULTS, ZONES = window.HUB_ZONES, ACCENTS = window.HUB_ACCENTS, BGS = window.HUB_BACKGROUNDS;

  function $(id) { return document.getElementById(id); }
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function str(v, d, max) { return typeof v === 'string' ? v.trim().slice(0, max) : d; }
  function bool(v, d) { return typeof v === 'boolean' ? v : d; }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Dock links must be http(s). A bare "example.com" gets https:// added.
  function webUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
    try { var x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch (e) { return ''; }
  }
  // Background, music and sounds: an https link, or a file path inside this app's folder.
  function mediaUrl(u) {
    u = String(u || '').trim();
    if (/^https:\/\//i.test(u)) return webUrl(u);
    return /^[\w\-. %/]+$/.test(u) && u.indexOf('..') === -1 && u.charAt(0) !== '/' ? u : '';
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }

  // Anything read from storage or a backup file is untrusted: keep only known keys and valid values.
  function clean(p) {
    p = p && typeof p === 'object' ? p : {};
    var bg = p.background || {}, pan = p.panels || {}, hol = p.holidays || {};
    var names = ZONES.map(function (z) { return z[0]; });
    function media(list) {
      return (Array.isArray(list) ? list : []).map(function (t) {
        var src = t && mediaUrl(t.src);
        return src ? { label: str(t.label, '', 80) || decodeURIComponent(src.split('/').pop()), src: src } : null;
      }).filter(Boolean);
    }
    return {
      hubName: str(p.hubName, '', 40) || D.hubName,
      name: str(p.name, D.name, 30),
      clocks: (Array.isArray(p.clocks) ? p.clocks : D.clocks).filter(function (n) { return names.indexOf(n) !== -1; }),
      links: (Array.isArray(p.links) ? p.links : D.links).map(function (l) {
        var url = l && webUrl(l.url);
        return url ? { label: str(l.label, '', 24) || hostOf(url).slice(0, 24), url: url } : null;
      }).filter(Boolean).slice(0, 8),
      accent: ACCENTS.hasOwnProperty(p.accent) ? p.accent : D.accent,
      background: { preset: BGS.hasOwnProperty(bg.preset) ? bg.preset : D.background.preset, url: mediaUrl(bg.url) },
      panels: { verse: bool(pan.verse, D.panels.verse), markets: bool(pan.markets, D.panels.markets) },
      holidays: { us: bool(hol.us, D.holidays.us), church: bool(hol.church, D.holidays.church), biblical: bool(hol.biblical, D.holidays.biblical) },
      playlist: media(p.playlist !== undefined ? p.playlist : D.playlist),
      ambient: media(p.ambient !== undefined ? p.ambient : D.ambient)
    };
  }

  var saved = load(KEY, null);
  var cfg = clean(saved);
  var firstRun = !saved;
  window.HUB = { cfg: cfg, firstRun: firstRun };

  // ---- Apply the profile (runs before hub.js and widgets.js) -------------
  document.title = cfg.hubName;
  $('hub-name').textContent = cfg.hubName;
  document.documentElement.style.setProperty('--aqua', ACCENTS[cfg.accent][0]);
  document.documentElement.style.setProperty('--aqua-deep', ACCENTS[cfg.accent][1]);

  document.body.classList.add('bg-' + cfg.background.preset);
  if (cfg.background.preset === 'custom' && cfg.background.url) {
    var media;
    if (/\.(mp4|webm|mov)([?#]|$)/i.test(cfg.background.url)) {
      media = document.createElement('video');
      media.muted = media.autoplay = media.loop = media.playsInline = true;
      media.setAttribute('muted', '');
      media.setAttribute('playsinline', '');
    } else {
      media = document.createElement('img');
      media.alt = '';
    }
    media.src = cfg.background.url;
    $('bg-media').appendChild(media);
  }

  function removePanel(id) {
    var n = document.querySelector('.grid-stack-item[gs-id="' + id + '"]');
    if (n) n.parentNode.removeChild(n);
  }
  if (!cfg.panels.verse) removePanel('verse');
  if (!cfg.panels.markets) removePanel('markets');
  if (!cfg.clocks.length) document.body.classList.add('no-clocks');

  var tools = $('dock-tools');
  cfg.links.forEach(function (l) {
    var a = make('a', 'dock-icon');
    a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = l.label;
    var tile = make('span', 'tile');
    tile.appendChild(make('span', 'glyph', (l.label.charAt(0) || '?').toUpperCase()));
    a.appendChild(tile);
    a.appendChild(make('span', null, l.label));
    tools.parentNode.insertBefore(a, tools);
  });

  var ambientGrid = $('ambientGrid');
  cfg.ambient.forEach(function (s, i) {
    var b = make('button', 'ambient-chip', s.label);
    b.type = 'button';
    b.dataset.sound = 's' + i;
    ambientGrid.appendChild(b);
  });

  // ---- Setup wizard ------------------------------------------------------
  var STEPS = 4, step = 1, pendingLoc = null;
  var wiz = $('wizard'), form = $('wiz-form');

  ZONES.forEach(function (z) {
    var lab = make('label', 'check');
    var cb = make('input');
    cb.type = 'checkbox'; cb.name = 'clock'; cb.value = z[0];
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode(' ' + z[0]));
    $('wiz-clocks').appendChild(lab);
  });
  Object.keys(ACCENTS).forEach(function (k) {
    var lab = make('label');
    lab.title = k.charAt(0).toUpperCase() + k.slice(1);
    var r = make('input');
    r.type = 'radio'; r.name = 'accent'; r.value = k;
    r.setAttribute('aria-label', lab.title);
    var sw = make('span');
    sw.style.background = ACCENTS[k][0];
    lab.appendChild(r);
    lab.appendChild(sw);
    $('wiz-accents').appendChild(lab);
  });
  Object.keys(BGS).forEach(function (k) {
    var lab = make('label', 'check');
    var r = make('input');
    r.type = 'radio'; r.name = 'bg'; r.value = k;
    r.addEventListener('change', syncBgUrl);
    lab.appendChild(r);
    lab.appendChild(document.createTextNode(' ' + BGS[k]));
    $('wiz-bgs').appendChild(lab);
  });

  function syncBgUrl() {
    var c = form.querySelector('input[name=bg]:checked');
    $('wiz-bg-url').hidden = !c || c.value !== 'custom';
  }
  function syncAdd() { $('wiz-link-add').hidden = $('wiz-links').children.length >= 8; }
  function linkRow(l) {
    var row = make('div', 'wiz-link');
    var name = make('input'), addr = make('input'), x = make('button', 'icon-btn', '✕');
    name.type = 'text'; name.maxLength = 24; name.placeholder = 'Name, e.g. News'; name.value = l ? l.label : '';
    name.setAttribute('aria-label', 'Site name');
    addr.type = 'text'; addr.inputMode = 'url'; addr.placeholder = 'Address, e.g. example.com'; addr.value = l ? l.url : '';
    addr.setAttribute('aria-label', 'Site address');
    x.type = 'button'; x.title = 'Remove';
    x.addEventListener('click', function () { row.parentNode.removeChild(row); syncAdd(); });
    row.appendChild(name); row.appendChild(addr); row.appendChild(x);
    $('wiz-links').appendChild(row);
    syncAdd();
  }
  $('wiz-link-add').addEventListener('click', function () {
    linkRow(null);
    $('wiz-links').lastChild.firstChild.focus();
  });

  function parseMusic(text) {
    var list = [], bad = 0;
    text.split('\n').forEach(function (line, i) {
      line = line.trim();
      if (!line) return;
      var cut = line.lastIndexOf('|');
      var label = cut === -1 ? '' : line.slice(0, cut).trim();
      var src = mediaUrl(cut === -1 ? line : line.slice(cut + 1));
      if (!src) { if (!bad) bad = i + 1; return; }
      list.push({ label: label, src: src });
    });
    return { list: list, bad: bad };
  }

  function fill() {
    var loc = load('hub_location', null);
    pendingLoc = null;
    $('wiz-hubname').value = firstRun ? '' : cfg.hubName;
    $('wiz-name').value = cfg.name;
    $('wiz-loc').value = '';
    $('wiz-loc-msg').textContent = loc && loc.name ? 'Currently: ' + loc.name : ' ';
    form.querySelectorAll('input[name=clock]').forEach(function (cb) { cb.checked = cfg.clocks.indexOf(cb.value) !== -1; });
    $('wiz-links').textContent = '';
    cfg.links.forEach(linkRow);
    if (!cfg.links.length) { linkRow(null); linkRow(null); linkRow(null); }
    form.querySelector('input[name=accent][value="' + cfg.accent + '"]').checked = true;
    form.querySelector('input[name=bg][value="' + cfg.background.preset + '"]').checked = true;
    $('wiz-bg-url').value = cfg.background.url;
    syncBgUrl();
    $('wiz-verse').checked = cfg.panels.verse;
    $('wiz-markets').checked = cfg.panels.markets;
    $('wiz-h-us').checked = cfg.holidays.us;
    $('wiz-h-church').checked = cfg.holidays.church;
    $('wiz-h-biblical').checked = cfg.holidays.biblical;
    $('wiz-music').value = cfg.playlist.map(function (t) { return t.label + ' | ' + t.src; }).join('\n');
  }

  function show(n) {
    step = n;
    form.querySelectorAll('.wiz-step').forEach(function (s) { s.hidden = +s.dataset.step !== n; });
    wiz.querySelectorAll('.wiz-dots i').forEach(function (d, i) { d.classList.toggle('on', i < n); });
    $('wiz-count').textContent = 'Step ' + n + ' of ' + STEPS;
    $('wiz-back').hidden = n === 1;
    $('wiz-next').textContent = n === STEPS ? 'Finish' : 'Next';
    $('wiz-err').textContent = ' ';
    var first = form.querySelector('.wiz-step[data-step="' + n + '"]').querySelector('input, textarea');
    if (first) first.focus();
  }

  // Returns an error message for the current step, or '' when it is fine to move on.
  function check(n) {
    if (n === 3) {
      var rows = $('wiz-links').querySelectorAll('.wiz-link');
      for (var i = 0; i < rows.length; i++) {
        var f = rows[i].querySelectorAll('input');
        if ((f[0].value.trim() || f[1].value.trim()) && !webUrl(f[1].value)) {
          f[1].focus();
          return 'Check the address for ' + (f[0].value.trim() || 'that site') + '. It should look like example.com.';
        }
      }
    }
    if (n === 4) {
      var bg = form.querySelector('input[name=bg]:checked');
      if (bg && bg.value === 'custom' && !mediaUrl($('wiz-bg-url').value)) {
        $('wiz-bg-url').focus();
        return 'Paste a link to your image or video that starts with https://, or pick another background.';
      }
      var m = parseMusic($('wiz-music').value);
      if (m.bad) {
        $('wiz-music').focus();
        return 'Music line ' + m.bad + ' needs a link that starts with https://.';
      }
    }
    return '';
  }

  function findPlace() {
    var q = $('wiz-loc').value.trim(), msg = $('wiz-loc-msg');
    if (!q) return Promise.resolve(false);
    if (typeof window.hubGeocode !== 'function') { msg.textContent = 'Lookup is unavailable right now. You can set it later from the weather panel.'; return Promise.resolve(false); }
    msg.textContent = 'Looking up ' + q + '…';
    return window.hubGeocode(q).then(function (l) {
      pendingLoc = l;
      msg.textContent = 'Found: ' + l.name;
      return true;
    }).catch(function (err) {
      pendingLoc = null;
      msg.textContent = err && err.message && err.message.indexOf('No ') === 0 ? err.message : 'Lookup failed. Check your connection and try again.';
      return false;
    });
  }
  $('wiz-loc-find').addEventListener('click', findPlace);
  $('wiz-loc').addEventListener('input', function () { pendingLoc = null; });
  $('wiz-loc').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); findPlace(); } });
  $('wiz-geo').addEventListener('click', function () {
    var msg = $('wiz-loc-msg');
    if (!navigator.geolocation) { msg.textContent = 'This browser cannot share its location. Enter a ZIP code or city instead.'; return; }
    msg.textContent = 'Asking the browser for your location…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      pendingLoc = { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), name: 'My location' };
      $('wiz-loc').value = '';
      msg.textContent = 'Got it. Using your current location.';
    }, function () {
      msg.textContent = 'Location was blocked. Enter a ZIP code or city instead.';
    });
  });

  function collect() {
    var links = [];
    $('wiz-links').querySelectorAll('.wiz-link').forEach(function (r) {
      var f = r.querySelectorAll('input');
      links.push({ label: f[0].value, url: f[1].value });
    });
    var bg = form.querySelector('input[name=bg]:checked'), ac = form.querySelector('input[name=accent]:checked');
    return {
      hubName: $('wiz-hubname').value,
      name: $('wiz-name').value,
      clocks: [].map.call(form.querySelectorAll('input[name=clock]:checked'), function (c) { return c.value; }),
      links: links,
      accent: ac ? ac.value : D.accent,
      background: { preset: bg ? bg.value : D.background.preset, url: $('wiz-bg-url').value },
      panels: { verse: $('wiz-verse').checked, markets: $('wiz-markets').checked },
      holidays: { us: $('wiz-h-us').checked, church: $('wiz-h-church').checked, biblical: $('wiz-h-biblical').checked },
      playlist: parseMusic($('wiz-music').value).list,
      ambient: saved ? saved.ambient : undefined
    };
  }

  function finish() {
    if (!save(KEY, clean(collect()))) {
      $('wiz-err').textContent = 'This browser is blocking storage, so your setup cannot be saved. Allow site data for this page and try again.';
      return;
    }
    if (pendingLoc) save('hub_location', pendingLoc);
    location.reload();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var err = check(step);
    if (err) { $('wiz-err').textContent = err; return; }
    if (step === 2 && $('wiz-loc').value.trim() && !pendingLoc) {
      findPlace().then(function (ok) { if (ok) show(3); });
      return;
    }
    if (step < STEPS) show(step + 1);
    else finish();
  });
  $('wiz-back').addEventListener('click', function () { show(step - 1); });

  function openWizard() {
    fill();
    $('wiz-close').hidden = firstRun;
    $('wiz-skip').textContent = firstRun ? 'Skip for now' : 'Cancel';
    wiz.hidden = false;
    show(1);
  }
  function closeWizard() { wiz.hidden = true; }
  $('wiz-close').addEventListener('click', closeWizard);
  // First run: skipping saves whatever has been entered so far, so the wizard does not return.
  $('wiz-skip').addEventListener('click', function () { if (firstRun) finish(); else closeWizard(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wiz.hidden && !firstRun) closeWizard(); });
  $('set-setup').addEventListener('click', function () { $('settings').hidden = true; openWizard(); });
  if (firstRun) document.addEventListener('DOMContentLoaded', openWizard);

  // Desktop app (Tauri): new windows are blocked there, so outside links open in the default browser.
  var TAURI = window.__TAURI__;
  if (TAURI && TAURI.opener) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[target=_blank]');
      if (!a || !/^https?:/i.test(a.href)) return;
      e.preventDefault();
      TAURI.opener.openUrl(a.href);
    });
  }

  // Installable web app (Android, desktop browsers): offline shell. Only over http(s), never
  // from a file, and not inside the desktop app, which is offline already.
  if (!TAURI && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
