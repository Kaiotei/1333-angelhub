/* Hub - dashboard logic: weather, moon, holidays, lists, layout.
   Everything personal (profile, location, lists, notes, layout) is kept in this
   browser's localStorage under hub_* keys. Nothing about the user is in these files.
   Settings come from window.HUB.cfg (config.defaults.js merged with the saved profile, setup.js). */
(function () {
  'use strict';

  var M = window.HubMoon;
  var LOC = load('hub_location', null); // { lat, lon, name } chosen by the visitor
  var LAT = LOC ? LOC.lat : null, LON = LOC ? LOC.lon : null, PLACE = LOC ? LOC.name : '';
  var DAY = 86400000;

  // World clocks the visitor ticked in setup (full list in config.defaults.js)
  var ZONES = window.HUB_ZONES.filter(function (z) { return HUB.cfg.clocks.indexOf(z[0]) !== -1; });

  var WX_CODES = {
    0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
    56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
    66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
    80: 'Rain showers', 81: 'Showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Storm + hail', 99: 'Storm + hail'
  };

  // ---- Helpers ----------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function today0() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function daysUntil(d) { return Math.round((d.getTime() - today0().getTime()) / DAY); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function load(key, def) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
  }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k === 'value' || k === 'checked') n[k] = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function fmtDay(d) { return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
  function fmtTime(d) { return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function hourLabel(iso) {
    var h = +iso.slice(11, 13);
    return (h % 12 || 12) + (h < 12 ? 'a' : 'p');
  }

  // ---- Local clock ------------------------------------------------------
  var lastDateKey = '';
  function tickClock() {
    var now = new Date();
    var h = now.getHours();
    $('tb-time').innerHTML = (h % 12 || 12) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()) +
      '<small>' + (h < 12 ? 'AM' : 'PM') + '</small>';
    var key = ymd(now);
    if (key !== lastDateKey) {
      lastDateKey = key;
      $('tb-date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      renderHolidays();
      renderMoon();
      renderBills();
    }
    $('tb-greet').textContent = (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') +
      (HUB.cfg.name ? ', ' + HUB.cfg.name : '');
    tickZones(now);
  }

  // ---- World clocks -----------------------------------------------------
  var zoneEls = [];
  function buildZones() {
    var wrap = $('clocks');
    ZONES.forEach(function (z) {
      var sun = el('span', { class: 'sun' });
      var time = el('div', { class: 'zone-time' });
      var dayText = el('span'), wx = el('span', { class: 'zone-wx' });
      var day = el('div', { class: 'zone-day' }, [dayText, wx]);
      var box = el('div', { class: 'zone' }, [
        el('div', { class: 'zone-city' }, [el('span', { text: z[0] }), sun]), time, day
      ]);
      wrap.appendChild(box);
      zoneEls.push({
        box: box, sun: sun, time: time, day: dayText, wx: wx, ll: z[2],
        fTime: new Intl.DateTimeFormat('en-US', { timeZone: z[1], hour: 'numeric', minute: '2-digit' }),
        fHour: new Intl.DateTimeFormat('en-US', { timeZone: z[1], hour: 'numeric', hour12: false }),
        fDate: new Intl.DateTimeFormat('en-CA', { timeZone: z[1], year: 'numeric', month: '2-digit', day: '2-digit' }),
        fDow: new Intl.DateTimeFormat('en-US', { timeZone: z[1], weekday: 'short' })
      });
    });
  }
  function tickZones(now) {
    var local = ymd(now);
    zoneEls.forEach(function (z) {
      var hr = parseInt(z.fHour.format(now), 10) % 24;
      var night = hr < 6 || hr >= 18;
      z.box.classList.toggle('night', night);
      z.sun.textContent = night ? '☾' : '☀';
      z.time.textContent = z.fTime.format(now);
      var diff = Math.round((fromYmd(z.fDate.format(now)) - fromYmd(local)) / DAY);
      z.day.textContent = z.fDow.format(now) + (diff > 0 ? ' \u00B7 tomorrow' : diff < 0 ? ' \u00B7 yesterday' : '');
    });
  }

  // ---- Holidays (church year + feast days ported from moon.html) --------
  function easterSunday(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }
  function nthSundayBefore(date, n) {
    var d = addDays(new Date(date.getFullYear(), date.getMonth(), date.getDate()), -1);
    while (d.getDay() !== 0) d = addDays(d, -1);
    return addDays(d, -7 * (n - 1));
  }
  function nisan1Utc(year) {
    var start = new Date(Date.UTC(year, 2, 20, 0, 0, 0));
    var k = M.lastNewK(start);
    if (M.jdeOfPhase(k) < M.dateToJD(start) - 0.0001) k += 1;
    return { k: k, date: M.jdToDate(M.jdeOfPhase(k)) };
  }
  function utcDay(d) { return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  // n-th weekday of a month; n = -1 for the last one
  function nthDow(year, month, dow, n) {
    if (n < 0) {
      var last = new Date(year, month + 1, 0);
      return addDays(last, -((last.getDay() - dow + 7) % 7));
    }
    var first = new Date(year, month, 1);
    return addDays(first, ((dow - first.getDay() + 7) % 7) + 7 * (n - 1));
  }

  function holidaysForYear(year) {
    var out = [];
    function add(date, name, major) { out.push({ date: date, name: name, major: !!major }); }
    var xmas = new Date(year, 11, 25);
    var advent = nthSundayBefore(xmas, 4);
    var easter = easterSunday(year);
    var H = HUB.cfg.holidays;

    if (H.us) {
    add(new Date(year, 0, 1), "New Year's Day", true);
    add(nthDow(year, 0, 1, 3), 'MLK Day', true);
    add(new Date(year, 1, 14), "Valentine's Day", true);
    add(nthDow(year, 1, 1, 3), "Presidents' Day", true);
    add(new Date(year, 2, 17), "St. Patrick's Day", true);
    add(nthDow(year, 4, 0, 2), "Mother's Day", true);
    add(nthDow(year, 4, 1, -1), 'Memorial Day', true);
    add(new Date(year, 5, 19), 'Juneteenth', true);
    add(nthDow(year, 5, 0, 3), "Father's Day", true);
    add(new Date(year, 6, 4), 'Independence Day', true);
    add(nthDow(year, 8, 1, 1), 'Labor Day', true);
    add(nthDow(year, 9, 1, 2), 'Columbus Day', true);
    add(new Date(year, 9, 31), 'Halloween', true);
    add(new Date(year, 10, 11), 'Veterans Day', true);
    add(nthDow(year, 10, 4, 4), 'Thanksgiving', true);
    add(new Date(year, 11, 24), 'Christmas Eve', true);
    add(xmas, 'Christmas', true);
    add(new Date(year, 11, 31), "New Year's Eve", true);
    }

    if (H.church) {
    add(new Date(year, 0, 6), 'Epiphany');
    add(addDays(easter, -46), 'Ash Wednesday');
    add(addDays(easter, -7), 'Palm Sunday');
    add(addDays(easter, -2), 'Good Friday', true);
    add(easter, 'Easter', true);
    add(addDays(easter, 39), 'Ascension');
    add(addDays(easter, 49), 'Pentecost');
    add(addDays(easter, 56), 'Trinity Sunday');
    add(new Date(year, 10, 1), 'All Saints');
    add(addDays(advent, -7), 'Christ the King');
    add(advent, 'Advent begins');
    }

    if (!H.biblical) return out;
    var nisan = nisan1Utc(year);
    var n1 = utcDay(nisan.date);
    add(n1, 'Nisan 1');
    add(addDays(n1, 13), 'Passover');
    add(addDays(n1, 14), 'Unleavened Bread begins');
    add(addDays(n1, 15), 'Firstfruits');
    add(addDays(n1, 20), 'Unleavened Bread ends');
    var s1 = utcDay(M.jdToDate(M.jdeOfPhase(nisan.k + 2)));
    add(addDays(s1, 5), 'Shavuot');
    var t1 = utcDay(M.jdToDate(M.jdeOfPhase(nisan.k + 6)));
    add(t1, 'Trumpets');
    add(addDays(t1, 9), 'Atonement');
    add(addDays(t1, 14), 'Tabernacles begins');
    add(addDays(t1, 20), 'Tabernacles ends');
    return out;
  }

  function upcomingHolidays() {
    var y = new Date().getFullYear();
    var t0 = today0().getTime();
    return holidaysForYear(y).concat(holidaysForYear(y + 1))
      .filter(function (h) { return h.date.getTime() >= t0; })
      .sort(function (a, b) { return a.date - b.date; });
  }
  function inDays(n) { return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n + ' days'; }

  function renderHolidays() {
    var list = upcomingHolidays();
    var chip = $('hol-chip');
    var next = list.filter(function (h) { return h.major; })[0];
    if (next) {
      var n = daysUntil(next.date);
      chip.textContent = n === 0 ? 'Today is ' + next.name + '!' : n + (n === 1 ? ' day' : ' days') + ' til ' + next.name + '!';
      chip.hidden = false;
    }
    var ul = clear($('hol-list'));
    list.slice(0, 12).forEach(function (h) {
      var n = daysUntil(h.date);
      var name = el('span', { text: h.name });
      name.appendChild(el('small', { text: fmtDay(h.date) }));
      ul.appendChild(el('li', { class: (h.major ? '' : 'minor') + (n <= 7 ? ' soon' : '') }, [
        name, el('span', { text: inDays(n) })
      ]));
    });
  }

  // ---- Moon -------------------------------------------------------------
  function moonsOfYear(year) {
    var k = Math.round(M.approxK(new Date(year, 0, 15)));
    var list = [];
    for (var i = k - 3; i <= k + 16; i++) {
      if (M.jdToDate(M.jdeOfPhase(i)).getFullYear() === year) list.push(i);
    }
    return list;
  }

  // Lit region = outer limb semicircle + elliptical terminator.
  function moonPath(phase) {
    var R = 90, cx = 100, top = 10, bot = 190;
    var c = Math.cos(2 * Math.PI * phase);
    var rx = Math.max(0.01, R * Math.abs(c));
    var waxing = phase < 0.5;
    var limb = waxing ? 1 : 0;
    var term = waxing ? (c > 0 ? 0 : 1) : (c > 0 ? 1 : 0);
    return 'M' + cx + ' ' + top +
      ' A' + R + ' ' + R + ' 0 0 ' + limb + ' ' + cx + ' ' + bot +
      ' A' + rx.toFixed(2) + ' ' + R + ' 0 0 ' + term + ' ' + cx + ' ' + top + ' Z';
  }

  function renderMoon() {
    var now = new Date();
    var p = M.phaseAt(now);
    $('moon-lit').setAttribute('d', moonPath(p.phase));
    $('moon-name').textContent = M.phaseName(p.phase);
    $('moon-meta').textContent = Math.round(p.illumination * 100) + '% illuminated · ' +
      (p.phase < 0.5 ? 'waxing' : 'waning');

    var next = M.nextPhases(now, 4);
    function until(type) {
      var x = next.filter(function (n) { return n.type === type; })[0];
      return x ? ((x.date - now) / DAY).toFixed(1) + ' d' : '--';
    }
    var moons = moonsOfYear(M.jdToDate(p.jdNew).getFullYear());
    var idx = moons.indexOf(p.k);
    var stats = clear($('moon-stats'));
    [
      ['Age', p.age.toFixed(1) + ' d'],
      ['To full', until('Full Moon')],
      ['To new', until('New Moon')],
      ['Cycle', p.span.toFixed(2) + ' d'],
      ['Moon of year', idx >= 0 ? (idx + 1) + ' / ' + moons.length : '--'],
      ['Progress', Math.round(p.phase * 100) + '%']
    ].forEach(function (s) {
      stats.appendChild(el('div', { class: 'kv' }, [el('span', { text: s[0] }), el('b', { text: s[1] })]));
    });

    var ul = clear($('moon-next'));
    next.forEach(function (x) {
      ul.appendChild(el('li', { title: fmtTime(x.date) }, [
        el('span', { text: x.type }),
        el('span', { text: fmtDay(x.date) + ' · ' + ((x.date - now) / DAY).toFixed(1) + ' d' })
      ]));
    });
  }

  // ---- Weather ----------------------------------------------------------
  function wxGlyph(code, isDay) {
    if (code === 0) return isDay ? '\u2606' : '\u263E';
    if (code === 1 || code === 2) return '\u25D0';
    if (code === 3) return '\u25CF';
    if (code === 45 || code === 48) return '\u2592';
    if (code >= 51 && code <= 57) return '\u25C7';
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return '\u25BC';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '\u2726';
    if (code >= 95) return '\u25B2';
    return '\u25CB';
  }

  // Current conditions for every banner city, one multi-location request
  function loadZoneWeather() {
    var zs = zoneEls.filter(function (z) { return z.ll; });
    if (!zs.length) return;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + zs.map(function (z) { return z.ll[0]; }).join(',') +
      '&longitude=' + zs.map(function (z) { return z.ll[1]; }).join(',') +
      '&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit';
    fetch(url).then(function (r) { return r.json(); }).then(function (data) {
      [].concat(data).forEach(function (d, i) {
        if (!d || !d.current || !zs[i]) return;
        zs[i].wx.textContent = ' \u00B7 ' + wxGlyph(d.current.weather_code, d.current.is_day) + ' ' + Math.round(d.current.temperature_2m) + '\u00B0';
        zs[i].wx.title = WX_CODES[d.current.weather_code] || '';
      });
    }).catch(function () {});
  }
  function compass(deg) {
    return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(deg / 22.5) % 16];
  }
  function uvLevel(v) {
    if (v < 3) return ['Low', 'low'];
    if (v < 6) return ['Moderate', 'mod'];
    if (v < 8) return ['High', 'high'];
    if (v < 11) return ['Very high', 'vhigh'];
    return ['Extreme', 'ext'];
  }
  function aqiLabel(v) {
    if (v <= 50) return 'Good';
    if (v <= 100) return 'Moderate';
    if (v <= 150) return 'Unhealthy (sensitive)';
    if (v <= 200) return 'Unhealthy';
    if (v <= 300) return 'Very unhealthy';
    return 'Hazardous';
  }
  function pressureBand(hpa) {
    if (hpa >= 1022) return 'High';
    if (hpa >= 1008) return 'Average';
    return 'Low';
  }

  function drawBars(node, items) {
    clear(node);
    items.forEach(function (it) {
      node.appendChild(el('div', { class: 'bcol' + (it.now ? ' now' : '') + (it.peak ? ' peak' : '') + (it.win ? ' win' : ''), title: it.title }, [
        el('div', { class: 'bwrap' }, [el('div', { class: 'bar ' + (it.cls || ''), style: 'height:' + Math.max(0, Math.min(100, it.pct)) + '%' })]),
        el('div', { class: 'blab', text: it.label || '' })
      ]));
    });
  }

  function drawSpark(node, vals, nowI) {
    var W = 200, H = 54, lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var span = Math.max(hi - lo, 2);
    function pt(v, i) {
      return (i / (vals.length - 1) * W).toFixed(1) + ',' + (H - 4 - (v - lo) / span * (H - 8)).toFixed(1);
    }
    var past = vals.slice(0, nowI + 1).map(pt).join(' ');
    var fut = vals.slice(nowI).map(function (v, i) { return pt(v, i + nowI); }).join(' ');
    var x = (nowI / (vals.length - 1) * W).toFixed(1);
    node.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<polyline class="ln" points="' + past + '"/><polyline class="fc" points="' + fut + '"/>' +
      '<line class="now" x1="' + x + '" x2="' + x + '" y1="0" y2="' + H + '"/></svg>';
  }

  var minor = { aqi: '--' };
  function renderMinor() {
    var wrap = clear($('wx-minor'));
    ['wind', 'gust', 'vis', 'cloud', 'rise', 'set', 'aqi'].forEach(function (k) {
      var labels = { wind: 'Wind', gust: 'Gusts', vis: 'Visibility', cloud: 'Cloud cover', rise: 'Sunrise', set: 'Sunset', aqi: 'Air quality' };
      wrap.appendChild(el('div', { class: 'kv' }, [el('span', { text: labels[k] }), el('b', { text: minor[k] || '--' })]));
    });
  }

  function applyWeather(data) {
    var cur = data.current, hr = data.hourly, dy = data.daily;
    var nowI = hr.time.indexOf(cur.time.slice(0, 13) + ':00');
    if (nowI < 0) nowI = 24;
    var todayKey = cur.time.slice(0, 10);
    var dI = Math.max(0, dy.time.indexOf(todayKey));

    $('wx-updated').textContent = 'updated ' + fmtTime(new Date());
    $('wx-temp').textContent = Math.round(cur.temperature_2m) + '°';
    $('wx-sky').textContent = WX_CODES[cur.weather_code] || ('Code ' + cur.weather_code);
    $('wx-feels').textContent = 'Feels like ' + Math.round(cur.apparent_temperature) + '°F';
    $('wx-hilo').textContent = 'High ' + Math.round(dy.temperature_2m_max[dI]) + '° · Low ' + Math.round(dy.temperature_2m_min[dI]) + '°';

    minor.wind = Math.round(cur.wind_speed_10m) + ' mph ' + compass(cur.wind_direction_10m);
    minor.gust = Math.round(cur.wind_gusts_10m) + ' mph';
    minor.vis = (cur.visibility / 1609.34).toFixed(1) + ' mi';
    minor.cloud = cur.cloud_cover + '%';
    minor.rise = fmtTime(new Date(dy.sunrise[dI]));
    minor.set = fmtTime(new Date(dy.sunset[dI]));
    renderMinor();

    // Pressure: 3 h trend, same thresholds as moon.html
    var hpa = cur.pressure_msl;
    var trend = 'Steady', arrow = '→';
    if (nowI >= 3) {
      var delta = hr.pressure_msl[nowI] - hr.pressure_msl[nowI - 3];
      if (delta > 0.6) { trend = 'Rising'; arrow = '↑'; }
      else if (delta < -0.6) { trend = 'Falling'; arrow = '↓'; }
    }
    $('press-val').textContent = (hpa * 0.02953).toFixed(2);
    $('press-meta').textContent = arrow + ' ' + trend + ' · ' + pressureBand(hpa) + ' · ' + Math.round(hpa) + ' hPa';
    var from = Math.max(0, nowI - 24);
    drawSpark($('press-spark'), hr.pressure_msl.slice(from, nowI + 13), nowI - from);

    // Today's hours
    var dayIdx = [];
    hr.time.forEach(function (t, i) { if (t.slice(0, 10) === todayKey) dayIdx.push(i); });

    // UV: whole day, daylight hours only
    var uv = cur.uv_index, lvl = uvLevel(uv);
    var uvMax = dy.uv_index_max[dI], maxLvl = uvLevel(uvMax);
    var uvHours = dayIdx.filter(function (i) { return hr.uv_index[i] > 0 || i === nowI; });
    var peakI = uvHours.reduce(function (b, i) { return hr.uv_index[i] > hr.uv_index[b] ? i : b; }, uvHours[0]);
    $('uv-val').textContent = uv.toFixed(1);
    $('uv-cat').textContent = lvl[0];
    $('uv-cat').className = 'tunit lvl-' + lvl[1];
    $('uv-meta').innerHTML = 'Peak <b class="lvl-' + maxLvl[1] + '">' + uvMax.toFixed(1) + ' ' + maxLvl[0] + '</b>' +
      (peakI != null ? ' at ' + hourLabel(hr.time[peakI]) : '');
    drawBars($('uv-bars'), uvHours.map(function (i) {
      var v = hr.uv_index[i];
      return {
        pct: v / 11 * 100, cls: 'bg-' + uvLevel(v)[1], now: i === nowI, peak: i === peakI,
        label: (i === peakI || i === uvHours[0] || i === uvHours[uvHours.length - 1]) ? hourLabel(hr.time[i]) : '',
        title: hourLabel(hr.time[i]) + ': UV ' + v.toFixed(1)
      };
    }));

    // Precipitation chance: whole day
    var popMax = dy.precipitation_probability_max[dI];
    var rest = dayIdx.filter(function (i) { return i >= nowI; });
    var wet = rest.filter(function (i) { return hr.precipitation_probability[i] >= 40; })[0];
    $('pop-val').textContent = popMax == null ? '--' : popMax;
    $('pop-meta').textContent = 'Now ' + (hr.precipitation_probability[nowI] || 0) + '%' +
      (wet != null ? ' · likely from ' + hourLabel(hr.time[wet]) : ' · no rain likely rest of day');
    drawBars($('pop-bars'), dayIdx.map(function (i, n) {
      var v = hr.precipitation_probability[i] || 0;
      return {
        pct: v, cls: v >= 60 ? 'bg-ext' : v >= 30 ? 'bg-high' : '', now: i === nowI,
        label: n % 6 === 0 ? hourLabel(hr.time[i]) : '', title: hourLabel(hr.time[i]) + ': ' + v + '%'
      };
    }));

    // Humidity
    var rh = cur.relative_humidity_2m, dew = cur.dew_point_2m;
    $('hum-val').textContent = rh;
    $('hum-meta').textContent = 'Dew point ' + Math.round(dew) + '°F · ' +
      (dew >= 70 ? 'oppressive' : dew >= 65 ? 'muggy' : dew >= 55 ? 'comfortable' : 'dry');
    drawBars($('hum-bars'), dayIdx.map(function (i, n) {
      var v = hr.relative_humidity_2m[i];
      return { pct: v, now: i === nowI, label: n % 6 === 0 ? hourLabel(hr.time[i]) : '', title: hourLabel(hr.time[i]) + ': ' + v + '%' };
    }));

    renderOutside(hr, nowI, todayKey);

    pollenWx = {
      rain: dy.precipitation_probability_max[dI] || 0, hi: dy.temperature_2m_max[dI],
      lo: dy.temperature_2m_min[dI], wind: dy.wind_speed_10m_max ? dy.wind_speed_10m_max[dI] : 0
    };
    showPollen();

    // Next 24 hours
    var hourly = clear($('hourly'));
    for (var i = nowI; i < Math.min(nowI + 24, hr.time.length); i++) {
      hourly.appendChild(el('div', { class: 'hr', title: WX_CODES[hr.weather_code[i]] || '' }, [
        el('div', { class: 'h', text: i === nowI ? 'now' : hourLabel(hr.time[i]) }),
        el('div', { class: 'g', text: wxGlyph(hr.weather_code[i], hr.is_day[i]) }),
        el('div', { class: 't', text: Math.round(hr.temperature_2m[i]) + '°' }),
        el('div', { class: 'p', text: (hr.precipitation_probability[i] || 0) + '%' })
      ]));
    }

    // 7 day
    var daily = clear($('daily'));
    for (var d = dI; d < dy.time.length; d++) {
      var date = fromYmd(dy.time[d]);
      var t = el('div', { class: 't', text: Math.round(dy.temperature_2m_max[d]) + '° ' });
      t.appendChild(el('i', { text: Math.round(dy.temperature_2m_min[d]) + '°' }));
      daily.appendChild(el('div', { class: 'dy' + (d === dI ? ' today' : '') }, [
        el('div', { class: 'd', text: d === dI ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }) }),
        el('div', { class: 's', text: WX_CODES[dy.weather_code[d]] || '' }),
        t,
        el('div', { class: 'x', text: 'rain ' + (dy.precipitation_probability_max[d] || 0) + '% · UV ' + Math.round(dy.uv_index_max[d]) })
      ]));
    }
  }

  // ---- Best time outside ------------------------------------------------
  // Each hour gets a 0-100 comfort score from temperature, wind chill, humidity and
  // barometric pressure; the best 2-4 hour run is the recommendation.
  // Weights and ranges below are first-pass values, not yet confirmed by use.
  var OUT_W = { temp: 40, chill: 20, hum: 25, press: 15 };
  var OUT_FROM = 6, OUT_TO = 22; // only hours from 6a up to 10p are considered

  // 0 at `zero`, 1 at `one`, linear between (works in either direction)
  function ramp(v, zero, one) { return Math.max(0, Math.min(1, (v - zero) / (one - zero))); }

  // NWS wind chill (deg F, mph). Only defined at 50F or below with 3 mph or more of wind.
  function windChill(t, v) {
    if (t > 50 || v < 3) return t;
    var p = Math.pow(v, 0.16);
    return 35.74 + 0.6215 * t - 35.75 * p + 0.4275 * t * p;
  }

  function outsideScore(hr, i) {
    var t = hr.temperature_2m[i], rh = hr.relative_humidity_2m[i], hpa = hr.pressure_msl[i];
    // temperature: ideal 65-75F, nothing left by 35F or 95F
    var sTemp = t < 65 ? ramp(t, 35, 65) : t > 75 ? ramp(t, 95, 75) : 1;
    // wind chill: how many degrees colder the wind makes it feel, nothing left at 15F colder
    var sChill = ramp(t - windChill(t, hr.wind_speed_10m[i]), 15, 0);
    // humidity: ideal 35-60%, sticky above, mildly dry below
    var sHum = rh < 35 ? 0.6 + 0.4 * ramp(rh, 0, 35) : rh > 60 ? ramp(rh, 100, 60) : 1;
    // pressure: higher is steadier and clearer; a falling barometer (same 3 h test as the tile) costs extra
    var sPress = ramp(hpa, 1000, 1022);
    if (i >= 3 && hpa - hr.pressure_msl[i - 3] < -0.6) sPress = Math.max(0, sPress - 0.3);
    return OUT_W.temp * sTemp + OUT_W.chill * sChill + OUT_W.hum * sHum + OUT_W.press * sPress;
  }

  // Best adjacent pair, then grown to at most 4 hours while the next hour is within 5 points of the run's average.
  function bestWindow(scores) {
    var n = scores.length, best = 0, i;
    for (i = 1; i + 1 < n; i++) {
      if (scores[i] + scores[i + 1] > scores[best] + scores[best + 1]) best = i;
    }
    var a = best, b = best + 1;
    while (b - a + 1 < 4) {
      var avg = 0;
      for (i = a; i <= b; i++) avg += scores[i];
      avg /= (b - a + 1);
      var left = a > 0 ? scores[a - 1] : -1, right = b < n - 1 ? scores[b + 1] : -1;
      if (Math.max(left, right) < avg - 5) break;
      if (left >= right) a--; else b++;
    }
    return { a: a, b: b };
  }

  function clockLabel(h) { h = h % 24; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
  function outsideLevel(s) {
    if (s >= 80) return ['Excellent', 'low', 'bg-low'];
    if (s >= 65) return ['Good', 'low', ''];
    if (s >= 50) return ['Fair', 'mod', 'bg-mod'];
    if (s >= 35) return ['Poor', 'high', 'bg-high'];
    return ['Harsh', 'vhigh', 'bg-vhigh'];
  }

  function renderOutside(hr, nowI, todayKey) {
    function hoursFor(dayKey, fromI) {
      var out = [];
      hr.time.forEach(function (t, i) {
        var h = +t.slice(11, 13);
        if (i >= fromI && t.slice(0, 10) === dayKey && h >= OUT_FROM && h < OUT_TO) out.push(i);
      });
      return out;
    }
    // rest of today; once fewer than two usable hours remain, look at tomorrow
    var day = 'Today', idx = hoursFor(todayKey, nowI);
    if (idx.length < 2) {
      day = 'Tomorrow';
      idx = hoursFor(ymd(addDays(fromYmd(todayKey), 1)), 0);
    }
    if (idx.length < 2) return;

    var scores = idx.map(function (i) { return outsideScore(hr, i); });
    var w = bestWindow(scores);
    var win = idx.slice(w.a, w.b + 1);
    var a = win[0], b = win[win.length - 1];
    function vals(key) { return win.map(function (i) { return hr[key][i]; }); }
    function mean(list) { return list.reduce(function (x, y) { return x + y; }, 0) / list.length; }

    var avg = mean(scores.slice(w.a, w.b + 1));
    var lvl = outsideLevel(avg);
    var temps = vals('temperature_2m');
    var tLo = Math.round(Math.min.apply(null, temps)), tHi = Math.round(Math.max.apply(null, temps));
    var chill = Math.min.apply(null, win.map(function (i) { return windChill(hr.temperature_2m[i], hr.wind_speed_10m[i]); }));
    var dP = hr.pressure_msl[b] - hr.pressure_msl[a];
    var rain = Math.max.apply(null, vals('precipitation_probability').map(function (v) { return v || 0; }));

    $('out-day').textContent = day + ' \u00B7 ' + win.length + ' h window';
    $('out-win').textContent = clockLabel(+hr.time[a].slice(11, 13)) + ' \u2013 ' + clockLabel(+hr.time[b].slice(11, 13) + 1);
    $('out-score').textContent = Math.round(avg);
    $('out-word').textContent = lvl[0];
    $('out-word').className = 'lvl-' + lvl[1];
    $('out-meta').textContent = (tLo === tHi ? tLo : tLo + '\u2013' + tHi) + '\u00B0F' +
      (chill < Math.min.apply(null, temps) - 1 ? ' \u00B7 wind chill ' + Math.round(chill) + '\u00B0' : '') +
      ' \u00B7 humidity ' + Math.round(mean(vals('relative_humidity_2m'))) + '%' +
      ' \u00B7 ' + (mean(vals('pressure_msl')) * 0.02953).toFixed(2) + ' inHg ' + (dP > 0.6 ? 'rising' : dP < -0.6 ? 'falling' : 'steady') +
      ' \u00B7 rain ' + rain + '%';
    drawBars($('out-bars'), idx.map(function (i, n) {
      return {
        pct: scores[n], cls: outsideLevel(scores[n])[2], now: i === nowI, win: n >= w.a && n <= w.b,
        label: hourLabel(hr.time[i]), title: hourLabel(hr.time[i]) + ': ' + Math.round(scores[n]) + ' / 100'
      };
    }));
  }

  function loadWeather() {
    if (LAT == null) { noLocation(); return; }
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,pressure_msl,weather_code,' +
      'wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,visibility,uv_index,is_day' +
      '&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,uv_index,pressure_msl,wind_speed_10m,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset,wind_speed_10m_max' +
      '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&past_days=1&forecast_days=7';
    fetch(url).then(function (r) { return r.json(); }).then(applyWeather).catch(function () {
      $('wx-sky').textContent = 'Weather unavailable';
      $('wx-updated').textContent = 'Open-Meteo did not respond';
    });

    fetch('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + LAT + '&longitude=' + LON +
      '&current=us_aqi,pm2_5,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen&timezone=auto')
      .then(function (r) { return r.json(); }).then(function (d) {
        minor.aqi = d.current.us_aqi + ' ' + aqiLabel(d.current.us_aqi);
        renderMinor();
        pollenMeasured = measuredPollen(d.current);
        showPollen();
      }).catch(function () { minor.aqi = 'unavailable'; renderMinor(); });

    fetch('https://api.weather.gov/alerts/active?point=' + LAT + ',' + LON)
      .then(function (r) { return r.json(); }).then(function (d) {
        var box = clear($('alerts'));
        var feats = d.features || [];
        feats.forEach(function (f) {
          box.appendChild(el('div', { class: 'alert' }, [
            el('b', { text: f.properties.event }), document.createTextNode(f.properties.headline || '')
          ]));
        });
        box.hidden = !feats.length;
      }).catch(function () {});
  }

  // ---- Pollen (no key) ---------------------------------------------------
  // Real data where Open-Meteo has it (Europe, CAMS model); everywhere else a
  // labeled estimate from season calendars shifted by latitude and adjusted by
  // today's weather. All levels use a 0-5 scale.
  var POLLEN_CAT = ['None', 'Very low', 'Low', 'Moderate', 'High', 'Very high'];
  var POLLEN_CLS = ['low', 'low', 'mod', 'high', 'vhigh', 'ext'];
  var pollenWx = null, pollenMeasured = null;

  // grains/m3 -> 0-5, thresholds per pollen group
  function grainLevel(v, cuts) {
    if (v == null || v <= 0) return 0;
    for (var i = 0; i < cuts.length; i++) if (v < cuts[i]) return i + 1;
    return 5;
  }
  function measuredPollen(c) {
    function mx(keys) {
      var vals = keys.map(function (k) { return c[k]; }).filter(function (v) { return v != null; });
      return vals.length ? Math.max.apply(null, vals) : null;
    }
    var tree = mx(['alder_pollen', 'birch_pollen', 'olive_pollen']);
    var grass = mx(['grass_pollen']);
    var weed = mx(['mugwort_pollen', 'ragweed_pollen']);
    if (tree == null && grass == null && weed == null) return null;
    return {
      tree: grainLevel(tree, [10, 50, 100, 500]),
      grass: grainLevel(grass, [5, 20, 50, 150]),
      weed: grainLevel(weed, [5, 10, 30, 100])
    };
  }

  // Season windows at 40N as day-of-year [start, peak, end], with peak level.
  var SEASONS = {
    tree: { s: 60, p: 110, e: 152, max: 4 },   // Mar 1, Apr 20, Jun 1
    grass: { s: 121, p: 156, e: 213, max: 3 }, // May 1, Jun 5, Aug 1
    weed: { s: 222, p: 248, e: 293, max: 4 }   // Aug 10, Sep 5, Oct 20
  };
  function seasonCurve(d, s, p, e) {
    if (d < s || d > e) return 0;
    var x = d <= p ? (d - s) / Math.max(1, p - s) : 1 - (d - p) / Math.max(1, e - p);
    return Math.pow(Math.sin(x * Math.PI / 2), 2);
  }
  // wx: { rain: today's max rain chance %, hi, lo: deg F, wind: max mph }
  function estimatePollen(lat, date, wx) {
    var a = Math.abs(lat);
    var out;
    if (a < 20) {
      out = { tree: 1, grass: 2, weed: 1 };
    } else {
      var doy = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / DAY);
      if (lat < 0) doy = (doy + 182) % 365;
      // south of 40 degrees spring comes earlier and weeds last longer; north is the reverse
      var shift = Math.max(-45, Math.min(45, (40 - a) * 3));
      out = {};
      ['tree', 'grass', 'weed'].forEach(function (k) {
        var w = SEASONS[k];
        var s = w.s, p = w.p, e = w.e;
        if (k === 'weed') { e += shift; } // ragweed starts on day length, ends with the cold
        else { s -= shift; p -= shift; e -= shift; }
        // a window shifted past Jan 1 wraps around the year
        var c = Math.max(seasonCurve(doy, s, p, e), seasonCurve(doy + 365, s, p, e), seasonCurve(doy - 365, s, p, e));
        out[k] = w.max * c;
      });
    }
    if (wx) {
      var f = 1;
      if (wx.rain >= 60) f *= 0.5; else if (wx.rain >= 30) f *= 0.8;
      if (wx.hi < 50) f *= 0.5;
      if (wx.wind >= 15 && wx.rain < 30) f *= 1.2;
      ['tree', 'grass', 'weed'].forEach(function (k) { out[k] *= f; });
      if (wx.lo <= 28) out.weed = 0;
    }
    ['tree', 'grass', 'weed'].forEach(function (k) { out[k] = Math.max(0, Math.min(5, Math.round(out[k]))); });
    return out;
  }

  function renderPollen(levels, measured) {
    var names = { tree: 'Tree', grass: 'Grass', weed: 'Weed' };
    var top = 'tree';
    var rows = clear($('pollen-rows'));
    ['tree', 'grass', 'weed'].forEach(function (k) {
      var v = levels[k];
      if (v > levels[top]) top = k;
      rows.appendChild(el('div', { class: 'prow' }, [
        el('span', { text: names[k] }),
        el('span', { class: 'lvl-' + POLLEN_CLS[v], text: v ? v + ' · ' + POLLEN_CAT[v] : (measured ? 'none' : 'out of season') })
      ]));
    });
    var max = levels[top];
    $('pollen-val').textContent = max;
    $('pollen-cat').textContent = '/ 5 ' + POLLEN_CAT[max];
    $('pollen-cat').className = 'tunit lvl-' + POLLEN_CLS[max];
    var meta = $('pollen-meta');
    meta.textContent = (measured ? 'Measured · Open-Meteo' : 'Estimate · season calendar + today\'s weather') +
      (max > 0 ? ' · mostly ' + names[top].toLowerCase() : '');
    meta.title = measured
      ? 'Modelled pollen counts from the Copernicus atmosphere service via Open-Meteo.'
      : 'Not a measurement. Free pollen counts are not available for this area, so this estimates typical tree, grass and weed seasons for your latitude and adjusts for today\'s rain, wind and temperature.';
  }
  function showPollen() {
    if (pollenMeasured) renderPollen(pollenMeasured, true);
    else if (pollenWx && LAT != null) renderPollen(estimatePollen(LAT, new Date(), pollenWx), false);
  }

  // ---- To do ------------------------------------------------------------
  var todos = load('hub_todos', []);
  function saveTodos() { save('hub_todos', todos); }
  function renderTodos() {
    var ul = clear($('todo-list'));
    var open = todos.filter(function (t) { return !t.done; }).length;
    $('todo-count').textContent = open + ' open';
    if (!todos.length) ul.appendChild(el('li', { class: 'empty', text: 'Nothing yet.' }));
    todos.forEach(function (t) {
      ul.appendChild(el('li', { class: t.done ? 'done' : '' }, [
        el('input', { type: 'checkbox', checked: !!t.done, onchange: function (e) { t.done = e.target.checked; saveTodos(); renderTodos(); } }),
        el('input', { type: 'text', value: t.text, oninput: function (e) { t.text = e.target.value; saveTodos(); } }),
        el('button', { type: 'button', class: 'x-btn', title: 'Delete', text: '✕', onclick: function () {
          todos = todos.filter(function (x) { return x !== t; }); saveTodos(); renderTodos();
        } })
      ]));
    });
  }
  $('todo-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('todo-new').value.trim();
    if (!v) return;
    todos.push({ id: uid(), text: v, done: false });
    $('todo-new').value = '';
    saveTodos(); renderTodos();
  });
  $('todo-clear').onclick = function () {
    todos = todos.filter(function (t) { return !t.done; });
    saveTodos(); renderTodos();
  };

  // ---- Bills ------------------------------------------------------------
  var bills = load('hub_bills', []);
  function saveBills() { save('hub_bills', bills); }
  function nextMonth(s) {
    var d = fromYmd(s);
    var target = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    var last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(d.getDate(), last));
    return ymd(target);
  }
  function renderBills() {
    var ul = clear($('bill-list'));
    bills.sort(function (a, b) {
      if (!!a.paid !== !!b.paid) return a.paid ? 1 : -1;
      return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0;
    });
    var total = 0;
    if (!bills.length) ul.appendChild(el('li', { class: 'empty', text: 'No bills yet.' }));
    bills.forEach(function (b) {
      var cls = '', tag = '';
      if (b.paid) { cls = 'done'; tag = 'paid'; }
      else {
        total += +b.amount || 0;
        if (b.due) {
          var n = daysUntil(fromYmd(b.due));
          if (n < 0) { cls = 'overdue'; tag = 'overdue ' + (-n) + 'd'; }
          else { if (n <= 3) cls = 'soon'; tag = n === 0 ? 'due today' : 'in ' + n + 'd'; }
        }
      }
      ul.appendChild(el('li', { class: cls }, [
        el('input', { type: 'checkbox', title: 'Paid', checked: !!b.paid, onchange: function (e) { b.paid = e.target.checked; saveBills(); renderBills(); } }),
        el('input', { type: 'text', value: b.name, oninput: function (e) { b.name = e.target.value; saveBills(); } }),
        el('input', { type: 'number', class: 'amt', step: '0.01', min: '0', value: b.amount, onchange: function (e) { b.amount = e.target.value; saveBills(); renderBills(); } }),
        el('input', { type: 'date', class: 'due', value: b.due || '', onchange: function (e) { b.due = e.target.value; saveBills(); renderBills(); } }),
        el('span', { class: 'tag', text: tag }),
        el('button', { type: 'button', class: 'mo-btn', title: 'Move to next month and mark unpaid', text: '+1mo', onclick: function () {
          if (!b.due) return;
          b.due = nextMonth(b.due); b.paid = false; saveBills(); renderBills();
        } }),
        el('button', { type: 'button', class: 'x-btn', title: 'Delete', text: '✕', onclick: function () {
          bills = bills.filter(function (x) { return x !== b; }); saveBills(); renderBills();
        } })
      ]));
    });
    $('bill-total').textContent = '$' + total.toFixed(2) + ' unpaid';
  }
  $('bill-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('bill-name').value.trim();
    if (!name) return;
    bills.push({ id: uid(), name: name, amount: $('bill-amt').value, due: $('bill-due').value, paid: false });
    $('bill-name').value = ''; $('bill-amt').value = ''; $('bill-due').value = '';
    saveBills(); renderBills();
  });

  // ---- Quick notes ------------------------------------------------------
  var NOTE_COLORS = 5;
  var notes = load('hub_notes', []);
  function saveNotes() { save('hub_notes', notes); }
  function renderNotes() {
    var grid = clear($('note-grid'));
    if (!notes.length) grid.appendChild(el('div', { class: 'empty', text: 'No notes. Use + Note.' }));
    notes.forEach(function (n) {
      var card = el('div', { class: 'note c' + (n.color || 0) });
      card.appendChild(el('div', { class: 'note-bar' }, [
        el('button', { type: 'button', class: 'note-dot', title: 'Change colour', onclick: function () {
          n.color = ((n.color || 0) + 1) % NOTE_COLORS; saveNotes(); card.className = 'note c' + n.color;
        } }),
        el('button', { type: 'button', class: 'x-btn', title: 'Delete', text: '✕', onclick: function () {
          notes = notes.filter(function (x) { return x !== n; }); saveNotes(); renderNotes();
        } })
      ]));
      var ta = el('textarea', { placeholder: 'Type a note', oninput: function (e) { n.text = e.target.value; saveNotes(); } });
      ta.value = n.text || '';
      card.appendChild(ta);
      grid.appendChild(card);
    });
  }
  $('note-add').onclick = function () {
    notes.push({ id: uid(), text: '', color: notes.length % NOTE_COLORS });
    saveNotes(); renderNotes();
    var tas = $('note-grid').querySelectorAll('textarea');
    if (tas.length) tas[tas.length - 1].focus();
  };

  // ---- Layout (Gridstack: drag by title bar, resize from any edge) ------
  var COLS = 24, ROWS = 12;
  var grid = null;
  // rows share whatever height is left above the world-clock banner and the taskbar
  function cellH() {
    var top = document.querySelector('.grid-stack').getBoundingClientRect().top + window.scrollY;
    var tb = document.querySelector('.taskbar');
    var foot = tb && getComputedStyle(tb).position === 'fixed' ? tb.offsetHeight + 14 : 0;
    var banner = document.querySelector('.banner');
    var bh = banner && banner.offsetParent ? banner.offsetHeight + 10 : 0;
    return Math.max(40, Math.floor((window.innerHeight - top - 8 - foot - bh) / ROWS));
  }
  function initLayout() {
    var saved = load('hub_layout3', null);
    if (Array.isArray(saved)) {
      saved.forEach(function (n) {
        var item = document.querySelector('.grid-stack-item[gs-id="' + n.id + '"]');
        if (!item) return;
        ['x', 'y', 'w', 'h'].forEach(function (k) { if (n[k] != null) item.setAttribute('gs-' + k, n[k]); });
      });
      // a panel added after the layout was saved takes the first free spot instead of pushing the others
      var known = saved.map(function (n) { return n.id; });
      Array.prototype.forEach.call(document.querySelectorAll('.grid-stack-item'), function (item) {
        if (known.indexOf(item.getAttribute('gs-id')) < 0) { item.removeAttribute('gs-x'); item.removeAttribute('gs-y'); }
      });
    }
    grid = GridStack.init({
      column: COLS, cellHeight: cellH(), margin: 5, float: true,
      handle: '.ptitle',
      resizable: { handles: 'all' },
      columnOpts: { columnMax: COLS, breakpoints: [{ w: 900, c: 1 }] }
    });
    grid.on('change', function () {
      // the one-column fallback on narrow windows must not overwrite the saved desktop layout
      if (grid.getColumn() !== COLS) return;
      save('hub_layout3', grid.save(false).filter(function (n) { return n.id !== 'clocks'; })
        .map(function (n) { return { id: n.id, x: n.x, y: n.y, w: n.w, h: n.h }; }));
    });
    window.addEventListener('resize', function () { grid.cellHeight(cellH()); });
    // Phones: the one-column stack is never saved, so dragging and edge-resizing
    // there only stole touches from scrolling, sliders and buttons. Lock it.
    var phone = window.matchMedia('(max-width: 900px)');
    function lockOnPhone() { grid.setStatic(phone.matches); }
    lockOnPhone();
    if (phone.addEventListener) phone.addEventListener('change', lockOnPhone); else phone.addListener(lockOnPhone);
    initPhoneClocks();
    // banner height can shift once the web fonts arrive
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { grid.cellHeight(cellH()); });
  }

  // Phones: the world-clock banner folds into one compact "World Clocks" panel
  // at the bottom of the stack. Desktop keeps the banner (below the grid).
  // The panel is never saved into the desktop layout (filtered above).
  function initPhoneClocks() {
    var mq = window.matchMedia('(max-width: 900px)');
    var clocks = $('clocks'), banner = document.querySelector('.banner'), item = null;
    function place() {
      if (!ZONES.length) return; // no clocks chosen in setup: nothing to dock on phones
      if (mq.matches && !item) {
        item = document.createElement('div');
        item.className = 'grid-stack-item';
        item.setAttribute('gs-id', 'clocks');
        item.setAttribute('gs-x', '0'); item.setAttribute('gs-y', String(grid.getRow()));
        item.setAttribute('gs-w', String(COLS)); item.setAttribute('gs-h', '4');
        item.setAttribute('gs-min-h', '2');
        var body = el('div', { class: 'pbody' });
        item.appendChild(el('section', { class: 'grid-stack-item-content panel p-clocks' }, [
          el('h2', { class: 'ptitle' }, [el('span', { class: 'glyph', text: '◷' }), el('span', { text: 'World Clocks' })]),
          body
        ]));
        body.appendChild(clocks);
        document.body.classList.add('clocks-docked');
        grid.el.appendChild(item);
        grid.makeWidget(item);
        grid.cellHeight(cellH());
        // fit the panel to the clocks once they have laid out
        requestAnimationFrame(function () {
          if (!item) return;
          var need = clocks.offsetHeight + 56;
          grid.update(item, { h: Math.max(2, Math.ceil(need / grid.getCellHeight())) });
        });
      } else if (!mq.matches && item) {
        banner.appendChild(clocks);
        grid.removeWidget(item, true, false);
        item = null;
        document.body.classList.remove('clocks-docked');
        grid.cellHeight(cellH());
      }
    }
    place();
    if (mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place);
  }

  // ---- Settings + backup ------------------------------------------------
  function openSettings() {
    $('set-msg').textContent = '';
    $('settings').hidden = false;
  }
  $('settings-open').onclick = openSettings;
  $('settings-close').onclick = function () { $('settings').hidden = true; };
  $('settings').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
  $('set-reset').onclick = function () {
    try { localStorage.removeItem('hub_layout3'); } catch (e) {}
    location.reload();
  };
  $('set-export').onclick = function () {
    var blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), profile: load('hub_profile', null), location: LOC, todos: todos, bills: bills, notes: notes, layout: load('hub_layout3', null) }, null, 2)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'hub-backup-' + ymd(new Date()) + '.json' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };
  $('set-import').onclick = function () { $('set-file').click(); };
  $('set-file').addEventListener('change', function () {
    var f = this.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(reader.result);
        if (!Array.isArray(d.todos) || !Array.isArray(d.bills) || !Array.isArray(d.notes)) throw new Error('bad file');
        todos = d.todos; bills = d.bills; notes = d.notes;
        saveTodos(); saveBills(); saveNotes();
        if (d.profile && typeof d.profile === 'object') save('hub_profile', d.profile);
        if (d.location && typeof d.location.lat === 'number' && typeof d.location.lon === 'number') save('hub_location', d.location);
        if (d.profile || d.location) { location.reload(); return; }
        renderTodos(); renderBills(); renderNotes();
        if (Array.isArray(d.layout)) { save('hub_layout3', d.layout); location.reload(); return; }
        $('set-msg').textContent = 'Backup imported.';
      } catch (e) {
        $('set-msg').textContent = 'That file is not a Hub backup.';
      }
    };
    reader.readAsText(f);
    this.value = '';
  });

  // ---- Location (ZIP code, city, or browser location) --------------------
  function renderPlace() {
    $('wx-place').textContent = PLACE ? PLACE + ' \u270E' : 'Set location \u270E';
    $('set-place').textContent = PLACE || 'Not set';
  }
  function noLocation() {
    $('wx-sky').textContent = 'Set your location';
    $('wx-updated').textContent = '';
    $('wx-feels').textContent = 'Enter a ZIP code or city to load weather.';
  }
  function geocode(q) {
    if (/^\d{5}$/.test(q)) {
      return fetch('https://api.zippopotam.us/us/' + q).then(function (r) {
        if (!r.ok) throw new Error('No US ZIP code ' + q + ' found.');
        return r.json();
      }).then(function (d) {
        var p = d.places[0];
        return { lat: +p.latitude, lon: +p.longitude, name: p['place name'] + ', ' + p['state abbreviation'] + ' ' + q };
      });
    }
    return fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=1&language=en&format=json')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var c = d.results && d.results[0];
        if (!c) throw new Error('No place called "' + q + '" found.');
        return { lat: c.latitude, lon: c.longitude, name: c.name + (c.admin1 ? ', ' + c.admin1 : '') + (c.country_code && c.country_code !== 'US' ? ', ' + c.country_code : '') };
      });
  }
  window.hubGeocode = geocode; // the setup wizard looks places up the same way
  function setLocation(l) {
    LOC = l; LAT = l.lat; LON = l.lon; PLACE = l.name;
    save('hub_location', l);
    $('alerts').hidden = true;
    renderPlace();
    loadWeather();
    $('loc-modal').hidden = true;
  }
  function openLocation() {
    $('loc-input').value = '';
    $('loc-msg').textContent = PLACE ? 'Currently: ' + PLACE : 'Weather, pollen and the best-time-outside window all use this.';
    $('loc-modal').hidden = false;
    $('loc-input').focus();
  }
  $('wx-place').addEventListener('click', openLocation);
  $('set-loc').addEventListener('click', function () { $('settings').hidden = true; openLocation(); });
  $('loc-close').addEventListener('click', function () { $('loc-modal').hidden = true; });
  $('loc-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('loc-input').value.trim();
    if (!q) return;
    $('loc-msg').textContent = 'Looking up ' + q + '\u2026';
    geocode(q).then(setLocation).catch(function (err) {
      $('loc-msg').textContent = err && err.message && err.message.indexOf('No ') === 0 ? err.message : 'Lookup failed. Check your connection and try again.';
    });
  });
  $('loc-geo').addEventListener('click', function () {
    if (!navigator.geolocation) { $('loc-msg').textContent = 'This browser cannot share its location. Enter a ZIP code instead.'; return; }
    $('loc-msg').textContent = 'Asking the browser for your location\u2026';
    navigator.geolocation.getCurrentPosition(function (pos) {
      setLocation({ lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), name: 'My location' });
    }, function () {
      $('loc-msg').textContent = 'Location was blocked. Enter a ZIP code instead.';
    });
  });

  // ---- Boot -------------------------------------------------------------
  buildZones();
  renderMinor();
  renderTodos();
  renderNotes();
  tickClock();
  initLayout();
  renderPlace();
  if (!LOC && !HUB.firstRun) openLocation(); // first run: the setup wizard asks instead
  setInterval(tickClock, 1000);
  loadWeather();
  loadZoneWeather();
  setInterval(function () { loadWeather(); loadZoneWeather(); }, 15 * 60000);
  setInterval(renderMoon, 60 * 60000);
})();
