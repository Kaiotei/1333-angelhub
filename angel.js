/* angelHUB (public) - angelOS features (bubbles, music, ambient sounds, markets, scripture,
   glass app windows, dock folders, calculator, doodle pad, notepad, ambient mode).
   World clock, moon, sunrise/sunset, to-do and sticky notes live in angelhub.js. */

// ── VOLUME (shared by the music player and ambient sounds) ─────────────────
// iOS ignores media.volume, so both players route through a Web Audio gain node.
// An AudioContext can only start inside a tap, so it is created (or woken after
// iOS suspends it) on the first click / touch / key, and every player is wired then.
var AHUB_AUDIO = { ctx: null, routes: [] };
function ahubWire(route) {
  var ctx = AHUB_AUDIO.ctx;
  if (!ctx || route.gain) return;
  try {
    var g = ctx.createGain();
    ctx.createMediaElementSource(route.audio).connect(g);
    g.connect(ctx.destination);
    g.gain.value = route.level;
    route.audio.volume = 1;
    route.gain = g;
  } catch (e) {}
}
function ahubUnlock() {
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!AHUB_AUDIO.ctx) { try { AHUB_AUDIO.ctx = new AC(); } catch (e) { return; } }
  if (AHUB_AUDIO.ctx.state !== 'running') AHUB_AUDIO.ctx.resume();
  AHUB_AUDIO.routes.forEach(ahubWire);
}
['click', 'touchend', 'keydown'].forEach(function (evt) {
  document.addEventListener(evt, ahubUnlock, true);
});
// Returns a setter for this element's level (0-1). Falls back to media.volume
// until the gain node exists, or for good where Web Audio is missing.
function ahubVolume(audio) {
  var route = { audio: audio, gain: null, level: 1 };
  AHUB_AUDIO.routes.push(route);
  ahubWire(route);
  return function (v) {
    route.level = v;
    if (route.gain) route.gain.gain.value = v; else audio.volume = v;
  };
}

// ── FLOATING BUBBLES ────────────────────────────────────────────────────
(function () {
  var wrap = document.getElementById('bubbles');
  if (!wrap) return;
  for (var i = 0; i < 14; i++) {
    var b = document.createElement('div');
    b.className = 'bubble';
    var size = 10 + Math.random() * 34;
    b.style.width = size + 'px';
    b.style.height = size + 'px';
    b.style.left = (Math.random() * 100) + 'vw';
    var dur = 16 + Math.random() * 18;
    b.style.animationDuration = dur + 's';
    b.style.animationDelay = (-Math.random() * dur) + 's';
    wrap.appendChild(b);
  }
})();

// ── MUSIC PLAYER (with playlist) ────────────────────────────────────────
// Your music. Put audio files next to the page (same origin, so the volume
// slider's Web Audio routing works) and list them here in play order, e.g.
//   { label: 'Artist - Song', src: 'media/songs/song.mp3' },
var PLAYLIST = [
];

// PLAYLIST keeps its authored order on screen; ORDER is the sequence actually played.
var ORDER = [];
var SHUFFLE_ON = true;
var REPEAT_MODE = 0;     // 0 = off, 1 = repeat all, 2 = repeat one

function plInTheLight() {
  for (var k = 0; k < PLAYLIST.length; k++) {
    if (/in the light/i.test(PLAYLIST[k].label)) return k;
  }
  return -1;
}

function buildOrder(pinIndex) {
  var idx = [];
  for (var i = 0; i < PLAYLIST.length; i++) idx.push(i);
  if (SHUFFLE_ON) {
    for (var s = idx.length - 1; s > 0; s--) {
      var j = Math.floor(Math.random() * (s + 1));
      var tmp = idx[s]; idx[s] = idx[j]; idx[j] = tmp;
    }
    if (pinIndex != null && pinIndex >= 0) {
      var at = idx.indexOf(pinIndex);
      if (at > 0) { idx.splice(at, 1); idx.unshift(pinIndex); }
    }
  }
  ORDER = idx;
}
buildOrder(plInTheLight());

(function () {
  var btn = document.getElementById('musicPlayBtn');
  var prevBtn = document.getElementById('musicPrevBtn');
  var nextBtn = document.getElementById('musicNextBtn');
  var shuffleBtn = document.getElementById('musicShuffleBtn');
  var repeatBtn = document.getElementById('musicRepeatBtn');
  var audio = document.getElementById('bgAudio');
  var eq = document.getElementById('musicEq');
  var trackLabel = document.getElementById('musicTrackLabel');
  var expandBtn = document.getElementById('musicExpandBtn');
  var playlistEl = document.getElementById('playlist');
  var widget = document.getElementById('musicWidget');
  var seekEl = document.getElementById('musicSeek');
  var timeNowEl = document.getElementById('musicTimeNow');
  var timeTotalEl = document.getElementById('musicTimeTotal');
  if (!btn || !audio) return;
  if (!PLAYLIST.length) {
    var empty = document.getElementById('musicTrackLabel');
    if (empty) empty.textContent = 'Add songs to PLAYLIST in angel.js';
    return;
  }

  var currentIndex = 0;
  var seeking = false;

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function renderPlaylist() {
    playlistEl.innerHTML = '';
    PLAYLIST.forEach(function (track, i) {
      var row = document.createElement('div');
      row.className = 'playlist-row' + (i === currentIndex ? ' active' : '');
      row.innerHTML = '<span class="pl-glyph">' + (i === currentIndex ? '&#x25B8;' : '&#x266A;') + '</span><span></span>';
      row.lastChild.textContent = track.label;
      row.addEventListener('click', function () { setTrack(i, true); });
      playlistEl.appendChild(row);
    });
  }

  function setTrack(i, autoplay) {
    currentIndex = i;
    var track = PLAYLIST[i];
    audio.src = track.src;
    trackLabel.textContent = track.label;
    trackLabel.title = track.label;
    if (seekEl) seekEl.value = 0;
    if (timeNowEl) timeNowEl.textContent = '0:00';
    if (timeTotalEl) timeTotalEl.textContent = '0:00';
    if (autoplay) audio.play().catch(function () {});
    renderPlaylist();
  }

  function advance(delta, autoplay) {
    var n = ORDER.length;
    if (!n) return;
    var pos = ORDER.indexOf(currentIndex);
    if (pos < 0) pos = 0;
    var next = pos + delta;
    if (next < 0) next = n - 1;
    if (next >= n) next = 0;
    setTrack(ORDER[next], autoplay);
  }
  function step(delta) { advance(delta, !audio.paused); }

  // No `loop` attribute on the audio element: with it, `ended` never fires and the playlist stalls.
  audio.addEventListener('ended', function () {
    if (REPEAT_MODE === 2) { audio.currentTime = 0; audio.play().catch(function () {}); return; }
    var atEnd = ORDER.indexOf(currentIndex) === ORDER.length - 1;
    if (atEnd && REPEAT_MODE === 0) { setTrack(ORDER[0], false); return; }
    advance(1, true);
  });

  btn.addEventListener('click', function () {
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  });
  if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { step(1); });

  audio.addEventListener('play', function () {
    btn.textContent = '\u275A\u275A';
    btn.setAttribute('aria-label', 'Pause');
    if (eq) eq.classList.add('playing');
  });
  audio.addEventListener('pause', function () {
    btn.textContent = '\u25BA';
    btn.setAttribute('aria-label', 'Play');
    if (eq) eq.classList.remove('playing');
  });

  function showDuration() { if (timeTotalEl) timeTotalEl.textContent = fmt(audio.duration); }
  audio.addEventListener('loadedmetadata', showDuration);
  audio.addEventListener('durationchange', showDuration);
  audio.addEventListener('timeupdate', function () {
    if (timeNowEl) timeNowEl.textContent = fmt(audio.currentTime);
    if (seekEl && !seeking && isFinite(audio.duration) && audio.duration > 0) {
      seekEl.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
  });

  if (seekEl) {
    var beginSeek = function () { seeking = true; };
    var endSeek = function () {
      if (!seeking) return;
      seeking = false;
      if (isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (parseFloat(seekEl.value) / 1000) * audio.duration;
      }
    };
    seekEl.addEventListener('mousedown', beginSeek);
    seekEl.addEventListener('touchstart', beginSeek, { passive: true });
    seekEl.addEventListener('input', function () {
      seeking = true;
      if (timeNowEl && isFinite(audio.duration) && audio.duration > 0) {
        timeNowEl.textContent = fmt((parseFloat(seekEl.value) / 1000) * audio.duration);
      }
    });
    seekEl.addEventListener('change', endSeek);
    seekEl.addEventListener('mouseup', endSeek);
    seekEl.addEventListener('touchend', endSeek);
  }

  function paintShuffle() {
    if (!shuffleBtn) return;
    shuffleBtn.classList.toggle('active', SHUFFLE_ON);
    shuffleBtn.setAttribute('aria-pressed', SHUFFLE_ON ? 'true' : 'false');
    shuffleBtn.title = SHUFFLE_ON ? 'Shuffle on' : 'Shuffle off';
  }
  function paintRepeat() {
    if (!repeatBtn) return;
    var labels = ['Repeat off', 'Repeat all', 'Repeat one'];
    repeatBtn.textContent = REPEAT_MODE === 2 ? '\u21BB1' : '\u21BB';
    repeatBtn.classList.toggle('active', REPEAT_MODE > 0);
    repeatBtn.title = labels[REPEAT_MODE];
  }
  if (shuffleBtn) shuffleBtn.addEventListener('click', function () {
    SHUFFLE_ON = !SHUFFLE_ON;
    buildOrder(currentIndex);
    paintShuffle();
  });
  if (repeatBtn) repeatBtn.addEventListener('click', function () {
    REPEAT_MODE = (REPEAT_MODE + 1) % 3;
    paintRepeat();
  });
  paintShuffle();
  paintRepeat();

  function setExpanded(open) {
    playlistEl.classList.toggle('open', open);
    expandBtn.classList.toggle('open', open);
    if (widget) widget.classList.toggle('expanded', open);
  }
  expandBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    setExpanded(!playlistEl.classList.contains('open'));
  });
  document.addEventListener('click', function (e) {
    if (!widget.contains(e.target)) setExpanded(false);
  });

  var volEl = document.getElementById('musicVolume');
  var setVol = ahubVolume(audio);
  var level = volEl ? (parseFloat(volEl.value) || 0) / 100 : 1;
  function applyVol(v) {
    level = Math.max(0, Math.min(1, v));
    setVol(level);
    if (volEl) volEl.value = String(Math.round(level * 100));
  }
  applyVol(level);
  if (volEl) volEl.addEventListener('input', function () { applyVol((parseFloat(volEl.value) || 0) / 100); });

  // Keyboard shortcuts, ignored while typing or while a control has focus
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t) {
      var tag = (t.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || t.isContentEditable) return;
    }
    switch (e.key) {
      case ' ': case 'Spacebar':
        e.preventDefault();
        if (audio.paused) audio.play().catch(function () {}); else audio.pause();
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        audio.currentTime = Math.max(0, audio.currentTime - 5);
        break;
      case 'ArrowUp':
        e.preventDefault();
        applyVol(level + 0.05);
        break;
      case 'ArrowDown':
        e.preventDefault();
        applyVol(level - 0.05);
        break;
      case 'm': case 'M': audio.muted = !audio.muted; break;
      case 'n': case 'N': step(1); break;
      case 'p': case 'P': step(-1); break;
    }
  });

  setTrack(ORDER.length ? ORDER[0] : 0, false);
})();

// ── AMBIENT CHILL SOUNDS (looped audio files) ───────────────────────────
(function () {
  var grid = document.getElementById('ambientGrid');
  var volEl = document.getElementById('ambientVol');
  if (!grid) return;

  var SOUNDS = {
    // looped ambience files you supply (not included in this repo)
    ocean: 'media/ambient/ocean.mp3',
    rain: 'media/ambient/rain.mp3',
    forest: 'media/ambient/forest.mp3',
    skyrim: 'media/ambient/rain-2.mp3'
  };
  var audio = null, activeName = null, setVol = null;

  function vol() { return volEl ? (parseFloat(volEl.value) || 0) / 100 : 0.55; }
  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.loop = true;
    audio.preload = 'none';
    setVol = ahubVolume(audio);
    setVol(vol());
    return audio;
  }

  grid.addEventListener('click', function (e) {
    var chip = e.target.closest('.ambient-chip');
    if (!chip) return;
    var name = chip.dataset.sound;
    var wasActive = (activeName === name);
    Array.prototype.forEach.call(grid.querySelectorAll('.ambient-chip'), function (c) { c.classList.remove('active'); });
    if (wasActive || !SOUNDS[name]) {
      if (audio) audio.pause();
      activeName = null;
      return;
    }
    var a = ensureAudio();
    a.src = SOUNDS[name];
    setVol(vol());
    a.play().catch(function () {});
    activeName = name;
    chip.classList.add('active');
  });
  if (volEl) volEl.addEventListener('input', function () { if (setVol) setVol(vol()); });
})();

// ── MARKETS (Dow / Nasdaq via the site proxy, BTC / ETH / SOL via CoinGecko) ─
// Refreshed every 8 h, the same rate limit angelOS uses.
var MARKETS_REFRESH_MS = 8 * 60 * 60 * 1000;

(function () {
  function money(n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function paint(id, price, pct, detail) {
    var p = document.getElementById(id + 'Price'), c = document.getElementById(id + 'Change');
    if (!p || !c) return;
    p.textContent = money(price);
    c.textContent = (pct >= 0 ? '\u25B2 +' : '\u25BC ') + pct.toFixed(2) + '%';
    c.title = detail || '';
    c.classList.remove('up', 'down');
    c.classList.add(pct >= 0 ? 'up' : 'down');
  }
  function fail(ids) {
    ids.forEach(function (id) {
      var p = document.getElementById(id + 'Price'), c = document.getElementById(id + 'Change');
      if (p) p.textContent = '--';
      if (c) c.textContent = 'unavailable';
    });
  }

  // Dow / Nasdaq need a small server-side proxy (stock APIs block browsers).
  // Point this at one returning { updated, dow: {price, pct, change}, nasdaq: {...} }.
  // Left empty, those two tiles read "unavailable"; the crypto tiles still work.
  var MARKETS_API = '';
  function loadMarkets() {
    if (!MARKETS_API) { fail(['dow', 'nasdaq']); return; }
    fetch(MARKETS_API).then(function (r) {
      if (!r.ok) throw new Error('bad response');
      return r.json();
    }).then(function (data) {
      var when = 'Updated ' + new Date(data.updated).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      paint('dow', data.dow.price, data.dow.pct, (data.dow.change >= 0 ? '+' : '') + data.dow.change.toFixed(2) + ' \u00B7 ' + when);
      paint('nasdaq', data.nasdaq.price, data.nasdaq.pct, (data.nasdaq.change >= 0 ? '+' : '') + data.nasdaq.change.toFixed(2) + ' \u00B7 ' + when);
    }).catch(function () { fail(['dow', 'nasdaq']); });

    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true')
      .then(function (r) {
        if (!r.ok) throw new Error('bad response');
        return r.json();
      }).then(function (data) {
        [['btc', 'bitcoin'], ['eth', 'ethereum'], ['sol', 'solana']].forEach(function (c) {
          var coin = data[c[1]];
          if (coin) paint(c[0], coin.usd, coin.usd_24h_change || 0, '24 h change');
        });
      }).catch(function () { fail(['btc', 'eth', 'sol']); });
  }
  loadMarkets();
  setInterval(loadMarkets, MARKETS_REFRESH_MS);
})();

// ── DAILY SCRIPTURE ─────────────────────────────────────────────────────
// Public-domain KJV set. Four verses per day from a date-seeded rotating window;
// the panel cycles through them every 12 s and on click.
(function () {
  var bodyEl = document.getElementById('verseBody');
  var textEl = document.getElementById('verseText');
  var refEl = document.getElementById('verseRef');
  if (!bodyEl || !textEl) return;

  var VERSES = [
    { t: "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.", r: "John 3:16" },
    { t: "I can do all things through Christ which strengtheneth me.", r: "Philippians 4:13" },
    { t: "Trust in the LORD with all thine heart; and lean not unto thine own understanding.", r: "Proverbs 3:5" },
    { t: "The LORD is my shepherd; I shall not want.", r: "Psalm 23:1" },
    { t: "Fear thou not; for I am with thee: be not dismayed; for I am thy God.", r: "Isaiah 41:10" },
    { t: "Be strong and of a good courage; be not afraid: for the LORD thy God is with thee whithersoever thou goest.", r: "Joshua 1:9" },
    { t: "And we know that all things work together for good to them that love God.", r: "Romans 8:28" },
    { t: "God is our refuge and strength, a very present help in trouble.", r: "Psalm 46:1" },
    { t: "Come unto me, all ye that labour and are heavy laden, and I will give you rest.", r: "Matthew 11:28" },
    { t: "For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.", r: "Jeremiah 29:11" },
    { t: "For we walk by faith, not by sight.", r: "2 Corinthians 5:7" },
    { t: "The LORD is my light and my salvation; whom shall I fear?", r: "Psalm 27:1" },
    { t: "Charity suffereth long, and is kind; charity envieth not.", r: "1 Corinthians 13:4" },
    { t: "But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith.", r: "Galatians 5:22" },
    { t: "This is the day which the LORD hath made; we will rejoice and be glad in it.", r: "Psalm 118:24" },
    { t: "In all thy ways acknowledge him, and he shall direct thy paths.", r: "Proverbs 3:6" },
    { t: "I am the way, the truth, and the life: no man cometh unto the Father, but by me.", r: "John 14:6" },
    { t: "He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty.", r: "Psalm 91:1" },
    { t: "Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.", r: "Matthew 5:16" },
    { t: "We love him, because he first loved us.", r: "1 John 4:19" },
    { t: "Be not conformed to this world: but be ye transformed by the renewing of your mind.", r: "Romans 12:2" },
    { t: "O taste and see that the LORD is good: blessed is the man that trusteth in him.", r: "Psalm 34:8" },
    { t: "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles.", r: "Isaiah 40:31" },
    { t: "Now faith is the substance of things hoped for, the evidence of things not seen.", r: "Hebrews 11:1" },
    { t: "I will lift up mine eyes unto the hills, from whence cometh my help.", r: "Psalm 121:1" },
    { t: "But seek ye first the kingdom of God, and his righteousness; and all these things shall be added unto you.", r: "Matthew 6:33" },
    { t: "For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.", r: "2 Timothy 1:7" },
    { t: "Delight thyself also in the LORD; and he shall give thee the desires of thine heart.", r: "Psalm 37:4" },
    { t: "I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.", r: "John 8:12" },
    { t: "And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.", r: "Philippians 4:7" },
    { t: "The heavens declare the glory of God; and the firmament sheweth his handywork.", r: "Psalm 19:1" },
    { t: "It is of the LORD's mercies that we are not consumed, because his compassions fail not.", r: "Lamentations 3:22" },
    { t: "They are new every morning: great is thy faithfulness.", r: "Lamentations 3:23" },
    { t: "The LORD is good, a strong hold in the day of trouble; and he knoweth them that trust in him.", r: "Nahum 1:7" },
    { t: "Cast thy burden upon the LORD, and he shall sustain thee.", r: "Psalm 55:22" },
    { t: "He hath shewed thee, O man, what is good: to do justly, and to love mercy, and to walk humbly with thy God.", r: "Micah 6:8" },
    { t: "For by grace are ye saved through faith; and that not of yourselves: it is the gift of God.", r: "Ephesians 2:8" },
    { t: "And whatsoever ye do, do it heartily, as to the Lord, and not unto men.", r: "Colossians 3:23" },
    { t: "I will praise thee; for I am fearfully and wonderfully made.", r: "Psalm 139:14" },
    { t: "The LORD thy God in the midst of thee is mighty; he will save, he will rejoice over thee with joy.", r: "Zephaniah 3:17" },
    { t: "In the world ye shall have tribulation: but be of good cheer; I have overcome the world.", r: "John 16:33" }
  ];

  var N = VERSES.length;
  var dayIndex = Math.floor(Date.now() / 86400000);
  var start = ((dayIndex * 4) % N + N) % N;
  var todays = [];
  for (var i = 0; i < 4; i++) todays.push(VERSES[(start + i) % N]);

  var pos = 0;
  function paint() {
    var v = todays[pos];
    textEl.textContent = '\u201C' + v.t + '\u201D';
    refEl.textContent = v.r;
  }
  function next() {
    pos = (pos + 1) % todays.length;
    bodyEl.style.opacity = '0';
    setTimeout(function () { paint(); bodyEl.style.opacity = '1'; }, 450);
  }
  paint();
  setInterval(next, 12000);
  bodyEl.addEventListener('click', next);
})();

// ── GLASS WINDOW MANAGER ────────────────────────────────────────────────
var _winZ = 200;
var _winCount = 0;

function _winFront(el) { el.style.zIndex = ++_winZ; }
function _isDesktopViewport() {
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth > 900 && !coarse;
}

function _winDrag(el, handle) {
  var ex = 0, ey = 0, dragging = false;
  handle.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    if (e.target.closest('.glasswin-btn')) return;
    e.preventDefault();
    _winFront(el);
    dragging = true;
    ex = e.clientX; ey = e.clientY;
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });
  function move(e) {
    if (!dragging) return;
    var dx = e.clientX - ex, dy = e.clientY - ey;
    ex = e.clientX; ey = e.clientY;
    var top = parseFloat(el.style.top) || 0;
    var left = parseFloat(el.style.left) || 0;
    el.style.top = Math.max(4, top + dy) + 'px';
    el.style.left = Math.max(4, Math.min(window.innerWidth - 80, left + dx)) + 'px';
  }
  function up() {
    dragging = false;
    document.removeEventListener('mousemove', move);
    document.removeEventListener('mouseup', up);
  }
}

// opts: { id, title, glyph, url } for an embedded site, or
//       { id, title, glyph, bodyEl, width, height } for a local mini-app
function openWindow(opts) {
  var existing = document.getElementById(opts.id);
  if (existing) { existing.style.display = 'flex'; _winFront(existing); return; }
  var layer = document.getElementById('windows-layer');
  if (!layer) return;

  var desktop = _isDesktopViewport();
  var win = document.createElement('div');
  win.className = 'glasswin glass';
  win.id = opts.id;

  var w, h;
  if (desktop) {
    w = opts.width || Math.min(980, window.innerWidth * 0.86);
    h = opts.height || Math.min(760, window.innerHeight * 0.80);
  } else {
    w = window.innerWidth;
    h = window.innerHeight;
  }
  var cascade = (_winCount % 6) * 26;
  _winCount++;
  win.style.width = w + 'px';
  win.style.height = h + 'px';
  if (desktop) {
    win.style.left = Math.max(4, (window.innerWidth - w) / 2 + cascade) + 'px';
    win.style.top = Math.max(4, (window.innerHeight - h) / 2 + cascade) + 'px';
  } else {
    win.style.left = '0px';
    win.style.top = '0px';
    win.classList.add('fullscreen');
  }

  var caption = (opts.url && /^https?:\/\//.test(opts.url)) ? opts.url.replace(/^https?:\/\//, '').split('/')[0] : '';
  win.innerHTML =
    '<div class="glasswin-titlebar">' +
      '<span class="glasswin-glyph">' + opts.glyph + '</span>' +
      '<span class="glasswin-title">' + opts.title +
        (caption ? ' <span class="glasswin-host">' + caption + '</span>' : '') +
      '</span>' +
      (opts.url ? '<button class="glasswin-btn" data-act="tab" title="Open in new tab" type="button">&#x2197;</button>' : '') +
      '<button class="glasswin-btn" data-act="close" title="Close" type="button">&#x2715;</button>' +
    '</div>' +
    '<div class="glasswin-body"></div>';

  var body = win.querySelector('.glasswin-body');
  if (opts.url) {
    var loading = document.createElement('div');
    loading.className = 'glasswin-loading';
    loading.textContent = 'Loading\u2026';
    body.appendChild(loading);
    var frame = document.createElement('iframe');
    frame.src = opts.url;
    frame.addEventListener('load', function () { loading.style.display = 'none'; });
    body.appendChild(frame);
  } else if (opts.bodyEl) {
    body.appendChild(opts.bodyEl);
  }

  win.querySelector('[data-act="close"]').addEventListener('click', function () { win.style.display = 'none'; });
  var tabBtn = win.querySelector('[data-act="tab"]');
  if (tabBtn) tabBtn.addEventListener('click', function () { window.open(opts.url, '_blank', 'noopener'); });

  win.addEventListener('mousedown', function () { _winFront(win); });
  layer.appendChild(win);
  _winFront(win);
  if (desktop) _winDrag(win, win.querySelector('.glasswin-titlebar'));
}

// ── DOCK: WINDOWED APPS ─────────────────────────────────────────────────
(function () {
  document.querySelectorAll('.dock-icon[data-win-url]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openWindow({ id: btn.dataset.winId, title: btn.dataset.winTitle, glyph: btn.dataset.winGlyph, url: btn.dataset.winUrl });
    });
  });
})();

// ── DOCK FOLDERS (Tools, Links) ─────────────────────────────────────────
(function () {
  var pairs = [];
  document.querySelectorAll('[data-folder]').forEach(function (btn) {
    var folder = document.getElementById(btn.dataset.folder);
    if (!folder) return;
    pairs.push([btn, folder]);
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var opening = !folder.classList.contains('open');
      pairs.forEach(function (p) { p[1].classList.remove('open'); });
      if (opening) folder.classList.add('open');
    });
    folder.addEventListener('click', function (e) {
      if (e.target.closest('.dock-icon')) setTimeout(function () { folder.classList.remove('open'); }, 80);
    });
  });
  document.addEventListener('click', function (e) {
    pairs.forEach(function (p) {
      if (!p[0].contains(e.target) && !p[1].contains(e.target)) p[1].classList.remove('open');
    });
  });
})();

// ── NOTEPAD ─────────────────────────────────────────────────────────────
(function () {
  var trigger = document.getElementById('dockNotepad');
  if (!trigger) return;
  trigger.addEventListener('click', function () {
    var existing = document.getElementById('win-notepad');
    if (existing) { existing.style.display = 'flex'; _winFront(existing); return; }
    var body = document.createElement('div');
    body.className = 'notepad-wrap';
    var ta = document.createElement('textarea');
    ta.className = 'notepad-area';
    ta.placeholder = 'Start typing...';
    try { ta.value = localStorage.getItem('angelos-notepad') || ''; } catch (e) {}
    var saveTimer;
    ta.addEventListener('input', function () {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        try { localStorage.setItem('angelos-notepad', ta.value); } catch (e) {}
      }, 400);
    });
    body.appendChild(ta);
    openWindow({ id: 'win-notepad', title: 'Notepad', glyph: '&#x25A4;', bodyEl: body, width: 420, height: 380 });
  });
})();

// ── CALCULATOR ──────────────────────────────────────────────────────────
var _calc = { cur: '0', prev: null, op: null, waitNext: false };

function _calcExec() {
  var a = _calc.prev, b = parseFloat(_calc.cur), r;
  switch (_calc.op) {
    case '+': r = a + b; break;
    case '-': r = a - b; break;
    case '*': r = a * b; break;
    case '/': r = b === 0 ? 'ERR' : a / b; break;
    default: r = b;
  }
  _calc.cur = typeof r === 'number' ? String(parseFloat(r.toPrecision(10))) : r;
  _calc.waitNext = true;
}
function _calcDisplay() {
  var el = document.getElementById('calc-display');
  if (el) el.textContent = _calc.cur.length > 12 ? _calc.cur.slice(0, 12) : _calc.cur;
}

(function () {
  var trigger = document.getElementById('dockCalculator');
  if (!trigger) return;
  trigger.addEventListener('click', function () {
    var existing = document.getElementById('win-calculator');
    if (existing) { existing.style.display = 'flex'; _winFront(existing); return; }

    var body = document.createElement('div');
    body.className = 'calc-wrap';
    body.innerHTML =
      '<div id="calc-display" class="calc-display">0</div>' +
      '<div class="calc-grid">' +
        '<button class="calc-btn op" data-action="clear">C</button>' +
        '<button class="calc-btn op" data-action="sign">&#xB1;</button>' +
        '<button class="calc-btn op" data-action="pct">%</button>' +
        '<button class="calc-btn op" data-action="op" data-val="/">&#xF7;</button>' +
        '<button class="calc-btn" data-action="digit" data-val="7">7</button>' +
        '<button class="calc-btn" data-action="digit" data-val="8">8</button>' +
        '<button class="calc-btn" data-action="digit" data-val="9">9</button>' +
        '<button class="calc-btn op" data-action="op" data-val="*">&#xD7;</button>' +
        '<button class="calc-btn" data-action="digit" data-val="4">4</button>' +
        '<button class="calc-btn" data-action="digit" data-val="5">5</button>' +
        '<button class="calc-btn" data-action="digit" data-val="6">6</button>' +
        '<button class="calc-btn op" data-action="op" data-val="-">&#x2212;</button>' +
        '<button class="calc-btn" data-action="digit" data-val="1">1</button>' +
        '<button class="calc-btn" data-action="digit" data-val="2">2</button>' +
        '<button class="calc-btn" data-action="digit" data-val="3">3</button>' +
        '<button class="calc-btn op" data-action="op" data-val="+">+</button>' +
        '<button class="calc-btn zero" data-action="digit" data-val="0">0</button>' +
        '<button class="calc-btn" data-action="dot">.</button>' +
        '<button class="calc-btn op" data-action="equals">=</button>' +
      '</div>';

    body.querySelector('.calc-grid').addEventListener('click', function (e) {
      var btn = e.target.closest('.calc-btn');
      if (!btn) return;
      var action = btn.dataset.action, val = btn.dataset.val;
      switch (action) {
        case 'digit':
          if (_calc.waitNext || _calc.cur === '0') { _calc.cur = val; _calc.waitNext = false; }
          else if (_calc.cur.length < 12) { _calc.cur += val; }
          break;
        case 'dot':
          if (_calc.waitNext) { _calc.cur = '0.'; _calc.waitNext = false; }
          else if (_calc.cur.indexOf('.') === -1) { _calc.cur += '.'; }
          break;
        case 'op':
          if (_calc.op && !_calc.waitNext) _calcExec();
          _calc.prev = parseFloat(_calc.cur);
          _calc.op = val; _calc.waitNext = true;
          break;
        case 'equals':
          if (_calc.op && _calc.prev !== null) { _calcExec(); _calc.op = null; _calc.prev = null; }
          break;
        case 'clear':
          _calc = { cur: '0', prev: null, op: null, waitNext: false };
          break;
        case 'sign':
          _calc.cur = String(parseFloat(_calc.cur) * -1);
          break;
        case 'pct':
          _calc.cur = String(parseFloat(_calc.cur) / 100);
          break;
      }
      _calcDisplay();
    });
    _calcDisplay();
    openWindow({ id: 'win-calculator', title: 'Calculator', glyph: '&#x25A6;', bodyEl: body, width: 260, height: 400 });
  });
})();

// ── DOODLE PAD ──────────────────────────────────────────────────────────
(function () {
  var trigger = document.getElementById('dockDoodle');
  if (!trigger) return;
  var COLORS = ['#FFFFFF', '#4DD0C4', '#C9B6F5', '#FFB06B', '#8FE3C0', '#00E5FF', '#FF5FD8'];
  var STORE_KEY = 'angelos-doodle';

  trigger.addEventListener('click', function () {
    var existing = document.getElementById('win-doodle');
    if (existing) { existing.style.display = 'flex'; _winFront(existing); return; }

    var body = document.createElement('div');
    body.className = 'doodle-wrap';
    var toolbar = document.createElement('div');
    toolbar.className = 'doodle-toolbar';
    var swatchBtns = [];
    COLORS.forEach(function (c, i) {
      var sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'doodle-swatch' + (i === 0 ? ' active' : '');
      sw.style.background = c;
      sw.dataset.color = c;
      swatchBtns.push(sw);
      toolbar.appendChild(sw);
    });
    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'doodle-clear-btn';
    clearBtn.textContent = 'Clear';
    toolbar.appendChild(clearBtn);
    var canvas = document.createElement('canvas');
    canvas.className = 'doodle-canvas';
    body.appendChild(toolbar);
    body.appendChild(canvas);

    var currentColor = COLORS[0];
    swatchBtns.forEach(function (sw) {
      sw.addEventListener('click', function () {
        swatchBtns.forEach(function (s) { s.classList.remove('active'); });
        sw.classList.add('active');
        currentColor = sw.dataset.color;
      });
    });

    var ctx, drawing = false, lastX = 0, lastY = 0, saveTimer;
    function persist() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        try { localStorage.setItem(STORE_KEY, canvas.toDataURL()); } catch (e) {}
      }, 500);
    }
    function pos(e) {
      var rect = canvas.getBoundingClientRect();
      var t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }
    function start(e) { e.preventDefault(); drawing = true; var p = pos(e); lastX = p.x; lastY = p.y; }
    function draw(e) {
      if (!drawing) return;
      e.preventDefault();
      var p = pos(e);
      ctx.strokeStyle = currentColor;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      lastX = p.x; lastY = p.y;
    }
    function end() { if (!drawing) return; drawing = false; persist(); }

    clearBtn.addEventListener('click', function () { ctx.clearRect(0, 0, canvas.width, canvas.height); persist(); });
    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', end);

    openWindow({ id: 'win-doodle', title: 'Doodle Pad', glyph: '&#x25A8;', bodyEl: body, width: 420, height: 460 });

    requestAnimationFrame(function () {
      var rect = canvas.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      ctx = canvas.getContext('2d');
      try {
        var saved = localStorage.getItem(STORE_KEY);
        if (saved) {
          var img = new Image();
          img.onload = function () { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); };
          img.src = saved;
        }
      } catch (e) {}
    });
  });
})();

// ── AMBIENT MODE ────────────────────────────────────────────────────────
// After 3 idle minutes the dashboard blurs away and a big clock, the music player
// and the ambient sounds take the centre. Exit is click/tap on the backdrop only.
// Can be switched off in Settings (stored as ahub_ambient).
(function () {
  var IDLE_MS = 3 * 60 * 1000;
  var idleTimer = null;
  var parts = [document.getElementById('musicWidget'), document.getElementById('ambientSeg')]
    .filter(Boolean)
    .map(function (el) { return { el: el, parent: el.parentNode, next: el.nextSibling }; });

  function enabled() { try { return localStorage.getItem('ahub_ambient') !== 'off'; } catch (e) { return true; } }
  function isAmbient() { return document.body.classList.contains('ambient-mode'); }
  function armIdleTimer() { clearTimeout(idleTimer); idleTimer = setTimeout(enterAmbient, IDLE_MS); }

  function enterAmbient() {
    if (isAmbient() || !enabled() || !document.getElementById('settings').hidden || !document.getElementById('loc-modal').hidden) return;
    document.body.classList.add('ambient-mode');

    var overlay = document.createElement('div');
    overlay.id = 'ambient-overlay';
    var stage = document.createElement('div');
    stage.className = 'ambient-stage';
    var clock = document.createElement('div');
    clock.className = 'ambient-clock';
    var date = document.createElement('div');
    date.className = 'ambient-date';
    stage.appendChild(clock);
    stage.appendChild(date);
    parts.forEach(function (p) { stage.appendChild(p.el); });
    overlay.appendChild(stage);
    document.body.appendChild(overlay);

    function tick() {
      var now = new Date(), h = now.getHours();
      clock.textContent = (h % 12 || 12) + ':' + (now.getMinutes() < 10 ? '0' : '') + now.getMinutes();
      date.textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    }
    tick();
    var t = setInterval(tick, 1000);

    function exit(e) {
      if (e && e.target.closest('.music-seg, .ambient-seg')) return;
      overlay.removeEventListener('click', exit);
      clearInterval(t);
      parts.forEach(function (p) { p.parent.insertBefore(p.el, p.next); });
      overlay.remove();
      document.body.classList.remove('ambient-mode');
      armIdleTimer();
    }
    overlay.addEventListener('click', exit);
  }

  function onActivity() { if (!isAmbient()) armIdleTimer(); }
  ['mousemove', 'keydown', 'click', 'touchstart', 'scroll', 'wheel'].forEach(function (evt) {
    document.addEventListener(evt, onActivity, { passive: true });
  });

  var box = document.getElementById('set-ambient');
  if (box) {
    box.checked = enabled();
    box.addEventListener('change', function () {
      try { localStorage.setItem('ahub_ambient', box.checked ? 'on' : 'off'); } catch (e) {}
    });
  }
  armIdleTimer();
})();
