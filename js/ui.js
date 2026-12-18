/* Péknapló screens. Hash routes: #setup, #hourly[/slot], #morning, #closing[/step], #today.
   Query flags (sketch and tests): ?demo=1 sample data and a pretend server, &shop=agfalvi, &now=2026-12-09T13:52,
   &wifi=0 start offline, &seed=0 no sample entries. */
(function () {
  'use strict';
  var LT = window.LT;
  var G = LT.GROUPS;

  /* ---------- icons (inline SVG, stroke follows currentColor) ---------- */
  function ic(d, extra) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>';
  }
  var I = {
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: ic('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    list: ic('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>'),
    check: ic('<path d="M4.5 12.5l5 5L19.5 7"/>'),
    up: ic('<path d="M12 19V6M6 11l6-6 6 6"/>'),
    sync: ic('<path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>'),
    nowifi: ic('<path d="M2 8.5a15 15 0 0 1 6-3.2M12 5a15 15 0 0 1 10 3.5M5 12a10 10 0 0 1 4-2.2M15.5 10.2A10 10 0 0 1 19 12M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/><path d="M3 3l18 18"/>'),
    back: ic('<path d="M21 6H9l-6 6 6 6h12z"/><path d="M17 10l-4 4M13 10l4 4"/>'),
    note: ic('<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    shop: ic('<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6z"/><path d="M10 20v-5h4v5"/>'),
    pencil: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    loaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c0-4 4-7 9-7s9 3 9 7v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" fill="#F6BE45"/><path d="M8 9l1.5 3M12 8.5v3.5M16 9l-1.5 3" stroke="#222638" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  LT.ICONS = I;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(hu, en, cls) { return '<span class="bi ' + (cls || '') + '"><span class="hu">' + hu + '</span><span class="en">' + en + '</span></span>'; }
  var HU_DAYS = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
  var EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var HU_MON = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  var EN_MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* ---------- state ---------- */
  var S = LT.state = {
    revs: [], shop: null, form: null, closing: null, route: 'hourly', param: null, demo: false
  };
  var $app, $main;

  function shopName(code) { for (var i = 0; i < LT.SHOPS.length; i++) if (LT.SHOPS[i].code === code) return LT.SHOPS[i].name; return code; }
  function todayCurrent() {
    var t = LT.today();
    return LT.currentOf(S.revs.filter(function (r) { return r.day === t && r.shop === S.shop; }));
  }
  function revsOfEntry(id) { return S.revs.filter(function (r) { return r.entry_id === id; }); }
  function findHourly(slot) { return todayCurrent().filter(function (r) { return r.kind === 'hourly' && r.slot === slot; })[0] || null; }
  function findMorning() { return todayCurrent().filter(function (r) { return r.kind === 'morning'; })[0] || null; }
  function findClosing() { return todayCurrent().filter(function (r) { return r.kind === 'closing'; })[0] || null; }
  function lastClosingBefore(day) {
    var c = LT.currentOf(S.revs.filter(function (r) { return r.kind === 'closing' && r.shop === S.shop && r.day < day; }));
    c.sort(function (a, b) { return a.day < b.day ? 1 : -1; });
    return c[0] || null;
  }
  function firstSaved(entryId) {
    var v = revsOfEntry(entryId).sort(function (a, b) { return a.version - b.version; });
    return v[0];
  }

  /* ---------- the group-tile form (one tile per product group) ---------- */
  var LAST = G.length - 1;
  function blankValues() { return G.map(function () { return ''; }); }
  // Lines of a saved entry in groups the screens no longer show (app 0.1.x had four groups). A correction carries
  // them over unchanged, so nothing typed under the old groups is lost.
  function legacyLines(saved) { return saved ? saved.lines.filter(function (l) { return !LT.isCurrentGroup(l.g); }) : []; }
  function legacyName(code) { for (var i = 0; i < LT.LEGACY_GROUPS.length; i++) if (LT.LEGACY_GROUPS[i].code === code) return LT.LEGACY_GROUPS[i]; return { hu: code, en: code }; }
  function newForm(kind, opts) {
    opts = opts || {};
    var f = { kind: kind, slot: opts.slot == null ? null : opts.slot, measure: opts.measure, values: blankValues(), active: 0, note: '', saved: null, dirty: false };
    if (opts.saved) {
      f.saved = opts.saved;
      f.values = G.map(function (g) { var q = LT.qty(opts.saved, g.code, f.measure); return q == null ? '' : String(q); });
      f.note = opts.saved.note || '';
      f.active = -1;
    }
    return f;
  }
  function formLines(f) {
    var out = [];
    f.values.forEach(function (v, i) { if (v !== '') out.push({ g: G[i].code, m: f.measure, q: parseInt(v, 10) }); });
    return out;
  }

  function tilesHtml(f) {
    return '<div class="tiles" role="group">' + G.map(function (g, i) {
      var v = f.values[i];
      var val = v === '' ? '<span class="val empty">' + (f.active === i ? 'írd be / type' : 'üres / empty') + '</span>' : '<span class="val num">' + esc(v) + '</span>';
      return '<button class="tile ' + g.tone + (f.active === i ? ' active' : '') + '" data-tile="' + i + '" aria-label="' + esc(g.hu + ', ' + g.en + ': ' + (v === '' ? 'üres' : v)) + '">' +
        bi(g.hu, g.en) + val + '</button>';
    }).join('') + '</div>';
  }
  function padHtml(f, nextLabel) {
    var nl = nextLabel;
    if (!nl) {
      if (f.active >= 0 && f.active < LAST) nl = bi('Tovább: ' + G[f.active + 1].hu, 'Next: ' + G[f.active + 1].en);
      else if (f.active === LAST) nl = bi('Kész', 'Done');
      else if (f.saved && !f.dirty) nl = bi('Átírom', 'Change it');
      else nl = f.saved ? bi('Javítás mentése', 'Save correction') : bi('Mentés', 'Save');
    }
    var k = function (d) { return '<button class="key num" data-key="' + d + '">' + d + '</button>'; };
    return '<div class="pad" role="group" aria-label="Számbillentyűk / Number pad">' +
      k(7) + k(8) + k(9) + k(4) + k(5) + k(6) + k(1) + k(2) + k(3) +
      '<button class="key fn" data-key="clear">' + bi('Üres', 'Empty') + '</button>' + k(0) +
      '<button class="key fn" data-key="back" aria-label="Törlés / Backspace">' + I.back + '</button>' +
      '<button class="key next" data-key="next">' + nl + '</button></div>';
  }

  /* ---------- top bar and rail ---------- */
  function topHtml() {
    var d = LT.now();
    var date = bi(d.getFullYear() + '. ' + HU_MON[d.getMonth()] + ' ' + d.getDate() + '., ' + HU_DAYS[d.getDay()], EN_DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + EN_MON[d.getMonth()], 'date');
    return '<header class="top"><div class="brand"><span class="brand-mark">' + I.loaf + '</span><span class="brand-name">Péknapló</span></div>' +
      (S.shop ? '<span class="shop-chip">' + esc(shopName(S.shop)) + '</span>' : '') + date + '<span class="spacer"></span>' +
      (S.demo ? '<div class="sketchbar"><b>Vázlat / Sketch</b><button data-act="wifi" class="' + (LT.backend.online ? 'on' : '') + '">Wi-Fi ' + (LT.backend.online ? 'be / on' : 'ki / off') + '</button><button data-act="restart">Elölről / Restart</button></div>' : '') +
      '<button class="sync" data-act="sync" id="sync"></button></header>';
  }
  function railHtml() {
    var t = [
      ['hourly', I.clock, 'Óránként', 'Hourly'],
      ['morning', I.sun, 'Reggel', 'Morning'],
      ['closing', I.moon, 'Zárás', 'Closing'],
      ['today', I.list, 'Mai lista', "Today's list"]
    ];
    return '<nav class="rail">' + t.map(function (x) {
      return '<button class="tab" data-go="' + x[0] + '"' + (S.route === x[0] ? ' aria-current="page"' : '') + '>' + x[1] + bi(x[2], x[3]) + '</button>';
    }).join('') + '</nav>';
  }
  function renderSync(st) {
    var el = document.getElementById('sync'); if (!el) return;
    el.className = 'sync';
    if (st.waiting === 0) {
      el.classList.add('ok');
      el.innerHTML = '<span class="dot">' + I.check + '</span>' + bi('Minden elküldve', 'All sent');
    } else if (!st.online) {
      el.classList.add('off');
      el.innerHTML = '<span class="dot">' + I.nowifi + '</span>' + bi('Nincs kapcsolat, ' + st.waiting + ' vár', 'Offline, ' + st.waiting + ' waiting');
    } else {
      el.classList.add('wait'); if (st.sending) el.classList.add('sending');
      el.innerHTML = '<span class="dot">' + (st.sending ? I.sync : I.up) + '</span>' + bi(st.waiting + ' küldésre vár', st.waiting + ' waiting to send');
    }
  }

  /* ---------- screens ---------- */
  function hourlyHtml() {
    var f = S.form;
    var def = LT.defaultSlot();
    var hours = '';
    for (var s = LT.FIRST_SLOT; s <= LT.LAST_SLOT; s++) {
      var done = !!findHourly(s);
      hours += '<button class="hour num' + (s === f.slot ? ' sel' : '') + (done ? ' done' : '') + (s > def ? ' later' : '') + '" data-slot="' + s + '" aria-label="' + LT.slotLabel(s) + (done ? ', kész / done' : '') + '">' + LT.slotShort(s) + '</button>';
    }
    return '<div class="head"><h1>' + bi('Fogyás ebben az órában', 'Sold this hour', 'row') + '</h1><div class="aside">' + bi(LT.slotLabel(f.slot), 'darabban / in pieces') + '</div></div>' +
      '<div class="hours" id="hours">' + hours + '</div>' + savedBanner(f) + workHtml(f, 'Mentés', 'Save');
  }
  function morningHtml() {
    var f = S.form;
    return '<div class="head"><h1>' + bi('Reggel: sütve, beérkezett', 'Morning: baked, received', 'row') + '</h1><div class="aside">' + bi('A nap elején, egyszer', 'Once, at the start of the day') + '</div></div>' +
      savedBanner(f) + workHtml(f, 'Mentés', 'Save');
  }
  function savedBanner(f) {
    if (!f.saved) return '';
    var first = firstSaved(f.saved.entry_id);
    var when = LT.hhmm(first.device_time);
    var fixed = f.saved.version > 1 ? ', javítva ' + LT.hhmm(f.saved.device_time) : '';
    var fixedEn = f.saved.version > 1 ? ', corrected ' + LT.hhmm(f.saved.device_time) : '';
    var old = legacyLines(f.saved).length ? bi(' A régi termékcsoportok számai is megmaradnak.', ' The figures under the old product groups are kept too.') : '';
    return '<div class="banner">' + I.check + bi('Elmentve ' + when + fixed + '. Elírás esetén írd át, és mentsd a javítást.', 'Saved at ' + when + fixedEn + '. If something is wrong, change it and save the correction.') + old + '</div>';
  }
  function workHtml(f, saveHu, saveEn) {
    var isFix = !!f.saved;
    var sh = isFix ? 'Javítás mentése' : saveHu, se = isFix ? 'Save correction' : saveEn;
    var can = isFix ? f.dirty : (f.values.some(function (v) { return v !== ''; }) || !!f.note);
    return '<div class="work"><div class="left">' + tilesHtml(f) +
      '<div class="actions"><button class="btn note' + (f.note ? ' has' : '') + '" data-act="note">' + I.note + bi(f.note ? 'Megjegyzés van' : 'Megjegyzés', f.note ? 'Note added' : 'Note') + '</button>' +
      '<button class="btn save' + (f.active === -1 && can && !isFix ? ' ready' : '') + '" data-act="save"' + (can ? '' : ' disabled') + '>' + I.check + bi(sh, se) + '</button></div></div>' +
      padHtml(f) + '</div>';
  }

  function stepsHtml(c) {
    return '<div class="steps">' + LT.CLOSING_STEPS.map(function (st, i) {
      var cls = i === c.step ? ' sel' : (c.forms[i].values.some(function (v) { return v !== ''; }) || c.visited[i] ? ' done' : '');
      return '<button class="step' + cls + '" data-step="' + i + '"><span class="n num">' + (cls === ' done' ? I.check : i + 1) + '</span>' + bi(st.hu, st.en) + '</button>';
    }).join('') + '<button class="step' + (c.step === 4 ? ' sel' : '') + '" data-step="4"><span class="n num">' + 5 + '</span>' + bi('Ellenőrzés, mentés', 'Check and save') + '</button></div>';
  }
  function closingHtml() {
    var c = S.closing;
    var h = '<div class="head"><h1>' + bi('Esti zárás', 'Evening closing', 'row') + '</h1><div class="aside">' + bi('Darabban, ládázás előtt', 'In pieces, before packing the crate') + '</div></div>' + stepsHtml(c);
    if (c.saved && c.step === 4) h += savedBanner({ saved: c.saved });
    if (c.step < 4 || c.step === 'carried') {
      var f = c.step === 'carried' ? c.carriedForm : c.forms[c.step];
      var nextLabel = null;
      if (f.active === LAST || f.active === -1) nextLabel = c.step === 'carried' ? bi('Vissza az ellenőrzéshez', 'Back to the check') : bi('Következő lépés', 'Next step');
      var title = c.step === 'carried' ? bi('Tegnapi maradék, kézzel', "Yesterday's leftover, by hand") : bi(LT.CLOSING_STEPS[c.step].hu, LT.CLOSING_STEPS[c.step].en);
      h += '<div class="work"><div class="left"><div class="head" style="min-height:0"><h1 style="font-size:24px">' + title + '</h1></div>' + tilesHtml(f) +
        '</div>' + padHtml(f, nextLabel) + '</div>';
      return h;
    }
    // review
    var carried = carriedValues();
    var cols = LT.CLOSING_STEPS.map(function (s) { return s; });
    var th = '<tr><th>' + bi('Termékcsoport', 'Product group') + '</th>' + cols.map(function (s) { return '<th>' + bi(s.hu, s.en) + '</th>'; }).join('') +
      '<th class="total">' + bi('Maradék összesen', 'Leftover total') + '</th><th class="carry">' + bi('Tegnapi maradék', "Yesterday's leftover") + '</th></tr>';
    var rows = G.map(function (g, gi) {
      var tot = 0, any = false;
      var cells = LT.CLOSING_STEPS.map(function (s, si) {
        var v = c.forms[si].values[gi];
        if (v !== '' && s.m !== 'waste') { tot += +v; any = true; }
        return '<td><button class="cell" data-step="' + si + '" data-tile-in="' + gi + '">' + (v === '' ? '<span class="dash">–</span>' : '<span class="num">' + v + '</span>') + '</button></td>';
      }).join('');
      var cv = carried.values[gi];
      var carryCell = carried.source === 'none' ? '<button class="cell" data-act="carried" data-tile-in="' + gi + '">' + (cv === '' ? '<span class="dash">–</span>' : '<span class="num">' + cv + '</span>') + '</button>' :
        (cv === '' ? '<span class="dash">–</span>' : '<span class="num">' + cv + '</span>');
      return '<tr><td><span class="sw" style="background:var(--' + g.tone + ')"></span>' + bi(g.hu, g.en, 'row') + '</td>' + cells +
        '<td class="total">' + (any ? '<span class="num">' + tot + '</span>' : '<span class="dash">–</span>') + '</td><td class="carry">' + carryCell + '</td></tr>';
    }).join('');
    var src = carried.source === 'local' ? bi('A tegnapi maradék a tegnapi zárásból jön (' + carried.day + '): pult + 50%-os polc. A láda visszamegy, az nem számít bele.', "Yesterday's leftover comes from last night's closing (" + carried.day + '): counter + 50% shelf. The crate goes back, so it is not counted.') :
      carried.source === 'manual' ? (legacyCarry(c.yesterday) ?
        bi('A tegnapi maradékot kézzel írtad be, mert a tegnapi zárás még a régi termékcsoportokkal készült.', "You typed yesterday's leftover by hand, because yesterday's closing was saved under the old product groups.") :
        bi('A tegnapi maradékot kézzel írtad be, mert ezen a tableten nincs tegnapi zárás.', "You typed yesterday's leftover by hand, because this tablet has no closing from yesterday.")) :
      carried.legacy ? bi('A tegnapi zárás (' + carried.day + ') még a régi termékcsoportokkal készült, ezért nem tudom teljesen áthozni. Ha tudod, koppints a cellára, és írd be kézzel.', "Yesterday's closing (" + carried.day + ') was saved under the old product groups, so it cannot be fully carried over. If you know it, tap the cell and type it in.') :
      bi('Ezen a tableten nincs tegnapi zárás. Ha tudod, koppints a cellára, és írd be kézzel.', 'This tablet has no closing from yesterday. If you know it, tap the cell and type it in.');
    var can = c.saved ? c.dirty : c.forms.some(function (f) { return f.values.some(function (v) { return v !== ''; }); });
    h += '<div class="work" style="grid-template-columns:1fr"><div class="left"><div class="review"><table><thead>' + th + '</thead><tbody>' + rows + '</tbody></table><div class="foot-note">' + src + '</div></div>' +
      '<div class="actions"><button class="btn note' + (c.note ? ' has' : '') + '" data-act="note">' + I.note + bi(c.note ? 'Megjegyzés van' : 'Megjegyzés', c.note ? 'Note added' : 'Note') + '</button>' +
      '<button class="btn save" data-act="save"' + (can ? '' : ' disabled') + '>' + I.check + bi(c.saved ? 'Javítás mentése' : 'Zárás mentése', c.saved ? 'Save correction' : 'Save closing') + '</button></div></div></div>';
    return h;
  }
  function carriedValues() {
    var c = S.closing;
    if (c.carriedManual) return { source: 'manual', values: c.carriedForm.values };
    var y = c.yesterday;
    if (!y) return { source: 'none', values: blankValues() };
    var values = G.map(function (g) {
      var t = 0, any = false;
      LT.CARRY_MEASURES.forEach(function (m) { var q = LT.qty(y, g.code, m); if (q != null) { t += q; any = true; } });
      return any ? String(t) : '';
    });
    // a closing saved (even partly) under the old groups cannot be carried in full: what fits is shown, the rest
    // can be typed by hand
    if (legacyCarry(y)) return { source: 'none', legacy: true, day: y.day, values: values };
    return { source: 'local', day: y.day, values: values };
  }
  // true when a closing holds leftover figures under the old product groups (saved before 0.2.0)
  function legacyCarry(y) {
    return !!y && y.lines.some(function (l) { return !LT.isCurrentGroup(l.g) && LT.CARRY_MEASURES.indexOf(l.m) >= 0; });
  }

  function todayHtml() {
    var list = todayCurrent().slice().sort(function (a, b) {
      var fa = firstSaved(a.entry_id).device_time, fb = firstSaved(b.entry_id).device_time; return fa < fb ? 1 : -1;
    });
    var items = list.map(function (r) {
      var allSynced = revsOfEntry(r.entry_id).every(function (x) { return x.synced; });
      var what, measureVals;
      if (r.kind === 'hourly') { what = '<span class="t num">' + LT.slotShort(r.slot) + '</span>' + bi('Fogyás', 'Sold'); measureVals = G.map(function (g) { return LT.qty(r, g.code, 'sold'); }); }
      else if (r.kind === 'morning') { what = '<span class="t">Reggel</span>' + bi('Sütve, beérkezett', 'Baked, received'); measureVals = G.map(function (g) { return LT.qty(r, g.code, 'baked'); }); }
      else {
        what = '<span class="t">Zárás</span>' + bi('Maradék összesen', 'Leftover total');
        measureVals = G.map(function (g) { var t = null; ['counter', 'shelf50', 'crate'].forEach(function (m) { var q = LT.qty(r, g.code, m); if (q != null) t = (t || 0) + q; }); return t; });
      }
      var chips = G.map(function (g, i) { var v = measureVals[i]; return '<span class="chip num ' + g.tone + (v == null ? ' e' : '') + '" title="' + esc(g.hu) + '">' + (v == null ? '–' : v) + '</span>'; }).join('');
      var old = legacyLines(r).filter(function (l) { return l.m !== 'carried'; });
      if (old.length) {
        var names = {}; old.forEach(function (l) { names[l.g] = 1; });
        chips += '<span class="chip more old" title="' + esc(Object.keys(names).map(function (g) { return legacyName(g).hu; }).join(', ')) + '">' + bi('régi csoport', 'old group') + '</span>';
      }
      if (r.note) chips += '<span class="chip more" title="' + esc(r.note) + '">' + I.note.replace('<svg', '<svg width="22" height="22"') + '</span>';
      var first = firstSaved(r.entry_id);
      var state = '<span class="s ' + (allSynced ? 'ok">' + I.check.replace('<svg', '<svg width="18" height="18"') + 'Elküldve / Sent' : 'w">' + I.up.replace('<svg', '<svg width="18" height="18"') + 'Vár / Waiting') + '</span>' +
        '<span>' + LT.hhmm(first.device_time) + (r.version > 1 ? ' <span class="fixed">javítva / corrected</span>' : '') + '</span>';
      var go = r.kind === 'hourly' ? 'hourly/' + r.slot : r.kind === 'morning' ? 'morning' : 'closing/4';
      return '<button class="item" data-go="' + go + '"><span class="what">' + what + '</span><span class="chips">' + chips + '</span><span class="state">' + state + '</span><span class="edit-hint">' + I.pencil.replace('<svg', '<svg width="22" height="22"') + bi('Javítás', 'Fix') + '</span></button>';
    }).join('');
    if (!list.length) items = '<div class="empty-list">' + bi('Ma még nincs bejegyzés. Kezdd a reggeli sorral, vagy az aktuális órával.', 'No entries yet today. Start with the morning row, or the current hour.') + '</div>';
    return '<div class="head"><h1>' + bi('Mai bejegyzések', "Today's entries", 'row') + '</h1><div class="aside">' + bi('Koppints egy sorra, ha javítani kell', 'Tap a row to fix a typo') + '</div></div>' +
      '<div class="list">' + items + '</div>' +
      '<div class="list-foot">' + I.shop.replace('<svg', '<svg width="22" height="22"') + '<span>' + bi('Ez a tablet: ' + esc(shopName(S.shop)), 'This tablet: ' + esc(shopName(S.shop))) + '</span><span class="spacer"></span>' +
      '<span class="ver">v' + esc(LT.APP_VERSION) + '</span>' +
      '<button class="hold" data-hold="shop"><span class="fill"></span>' + bi('Üzlet váltása (tartsd 2 mp-ig)', 'Change shop (hold for 2 s)') + '</button></div>';
  }

  function setupHtml(stage, pick, changing) {
    if (stage === 'confirm') {
      return '<div class="setup"><span class="shop big">' + I.shop + esc(shopName(pick)) + '</span>' +
        '<h1>' + bi('Ez a tablet ebben az üzletben marad?', 'Will this tablet stay in this shop?') + '</h1>' +
        '<p>' + bi('Minden bejegyzés ezzel az üzletnévvel megy. Később a Mai lista aljáról lehet átállítani.', "Every entry is sent with this shop's name. You can change it later at the bottom of Today's list.") + '</p>' +
        '<div class="confirm"><button class="btn" data-act="setup-back">' + bi('Vissza', 'Back') + '</button><button class="btn save" data-act="setup-ok" data-shop="' + pick + '">' + I.check + bi('Igen, ez az', "Yes, that's it") + '</button></div></div>';
    }
    return '<div class="setup"><h1>' + bi('Melyik üzletben van ez a tablet?', 'Which shop is this tablet in?') + '</h1>' +
      '<p>' + bi('Ezt csak egyszer kell beállítani.', 'You only set this once.') + '</p>' +
      '<div class="shops">' + LT.SHOPS.map(function (s) { return '<button class="shop" data-pick="' + s.code + '">' + I.shop + esc(s.name) + '</button>'; }).join('') + '</div>' +
      (changing ? '<button class="btn" data-act="setup-cancel">' + bi('Mégse', 'Cancel') + '</button>' : '') + '</div>';
  }

  /* ---------- sheets ---------- */
  function openSheet(html, onClick) {
    var sc = document.createElement('div'); sc.className = 'scrim';
    sc.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sc.addEventListener('click', function (e) { if (e.target === sc) sc.remove(); else onClick && onClick(e, sc); });
    document.body.appendChild(sc);
    return sc;
  }
  function noteSheet() {
    var holder = S.route === 'closing' ? S.closing : S.form;
    var sc = openSheet('<h2>' + bi('Megjegyzés', 'Note') + '</h2><textarea id="note-t" maxlength="300" placeholder="Pl. elfogyott a kakaós csiga 11-kor / e.g. cocoa swirls sold out at 11">' + esc(holder.note) + '</textarea>' +
      '<div class="row"><button class="btn" data-x="cancel">' + bi('Mégse', 'Cancel') + '</button><button class="btn save" data-x="ok">' + I.check + bi('Kész', 'Done') + '</button></div>', function (e, sc) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'ok') { var v = document.getElementById('note-t').value.trim(); if (v !== holder.note) { holder.note = v; holder.dirty = true; } }
      sc.remove(); render();
    });
    setTimeout(function () { var t = document.getElementById('note-t'); t && t.focus(); }, 50);
    return sc;
  }
  function syncSheet() {
    var st = LT.sync.state;
    var sc = openSheet('<h2>' + bi('Küldés állapota', 'Sending status') + '</h2>' +
      '<p style="margin:0;font-size:18px">' + bi('Minden bejegyzés először ezen a tableten mentődik el, így Wi-Fi nélkül sem vész el. Amint van kapcsolat, magától elmegy.', 'Every entry is saved on this tablet first, so nothing is lost without Wi-Fi. As soon as there is a connection, it goes by itself.') + '</p>' +
      '<div class="facts"><span>' + bi('Küldésre vár', 'Waiting to send') + '</span><span class="v num" style="font-size:28px">' + st.waiting + '</span>' +
      '<span>' + bi('Kapcsolat', 'Connection') + '</span><span class="v">' + (st.online ? bi('Van', 'Online') : bi('Nincs', 'Offline')) + '</span>' +
      '<span>' + bi('Utoljára elküldve', 'Last sent') + '</span><span class="v">' + (st.lastSentAt ? LT.hhmm(st.lastSentAt) : '–') + '</span></div>' +
      '<div class="row"><button class="btn" data-x="close">' + bi('Bezárás', 'Close') + '</button><button class="btn save" data-x="send">' + I.sync + bi('Küldés most', 'Send now') + '</button></div>', function (e, sc) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'send') LT.sync.kick();
      sc.remove();
    });
    return sc;
  }
  function toast(hu, en) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = I.check + bi(hu, en);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  /* ---------- routing ---------- */
  // Routes live in the address hash. Where the address cannot change (the sketch opened from Android's content://
  // address, an origin of its own), the route is kept in memory instead.
  function curHash() { return S.memHash != null ? S.memHash : location.hash; }
  function go(hash) {
    if (S.memHash == null) {
      if (location.hash === '#' + hash) return route();
      try { location.hash = hash; } catch (e) { /* refused: fall through */ }
      if (location.hash === '#' + hash) return;
    }
    S.memHash = '#' + hash; route();
  }
  function route() {
    var h = (curHash() || '#hourly').slice(1).split('/');
    if (!S.shop) { S.route = 'setup'; return render(); }
    S.route = h[0] || 'hourly'; S.param = h[1];
    if (S.route === 'setup') { S.setupStage = 'pick'; S.changing = true; return render(); }
    if (S.route === 'hourly') {
      var slot = S.param != null && S.param !== '' ? parseInt(S.param, 10) : LT.defaultSlot();
      S.form = newForm('hourly', { slot: slot, measure: 'sold', saved: findHourly(slot) });
    } else if (S.route === 'morning') {
      S.form = newForm('morning', { measure: 'baked', saved: findMorning() });
    } else if (S.route === 'closing') {
      startClosing(S.param);
    } else if (S.route !== 'today') { S.route = 'hourly'; return route(); }
    render();
  }
  function startClosing(param) {
    var saved = findClosing();
    var keep = S.closing && S.closing.day === LT.today() && S.closing.shop === S.shop && (saved ? S.closing.saved && S.closing.saved.rev_id === saved.rev_id : !S.closing.saved);
    if (!keep) {
      S.closing = {
        day: LT.today(), shop: S.shop, saved: saved, step: saved ? 4 : 0, visited: [false, false, false, false], dirty: false,
        note: saved ? saved.note : '', yesterday: lastClosingBefore(LT.today()), carriedManual: false,
        forms: LT.CLOSING_STEPS.map(function (st) { return newForm('closing', { measure: st.m, saved: saved }); }),
        carriedForm: newForm('closing', { measure: 'carried', saved: saved })
      };
      S.closing.forms.forEach(function (f) { f.active = saved ? -1 : 0; f.saved = null; });
      S.closing.carriedForm.saved = null; S.closing.carriedForm.active = 0;
      if (saved && saved.lines.some(function (l) { return l.m === 'carried'; }) && (!S.closing.yesterday || legacyCarry(S.closing.yesterday))) S.closing.carriedManual = true;
      if (!S.closing.yesterday && LT.backend.lastClosing && !S.demo) {
        LT.backend.lastClosing(S.shop, LT.today()).then(function (rev) { if (rev && S.closing && !S.closing.yesterday) { S.closing.yesterday = rev; render(); } }, function () {});
      }
    }
    if (param != null && param !== '') S.closing.step = param === 'carried' ? 'carried' : Math.max(0, Math.min(4, parseInt(param, 10)));
  }

  /* ---------- render ---------- */
  function render() {
    if (S.route === 'setup' || !S.shop) {
      $app.className = 'app-setup'; $app.dataset.shop = '';
      $app.innerHTML = setupHtml(S.setupStage || 'pick', S.setupPick, S.changing);
      return;
    }
    if (!$app.querySelector('.top') || $app.dataset.shop !== S.shop || $app.dataset.demo !== String(LT.backend.online)) {
      $app.className = 'app';
      $app.innerHTML = topHtml() + '<div class="rail-slot"></div><main class="main" id="main"></main>';
      $app.dataset.shop = S.shop; $app.dataset.demo = String(LT.backend.online);
      $main = document.getElementById('main');
      renderSync(LT.sync.state);
    }
    var rs = $app.querySelector('.rail-slot, .rail');
    var tmp = document.createElement('div'); tmp.innerHTML = railHtml(); rs.replaceWith(tmp.firstChild);
    $main.innerHTML = S.route === 'hourly' ? hourlyHtml() : S.route === 'morning' ? morningHtml() : S.route === 'closing' ? closingHtml() : todayHtml();
    var sel = document.querySelector('.hour.sel'), hrs = document.getElementById('hours');
    if (sel && hrs) hrs.scrollLeft = sel.offsetLeft - hrs.offsetLeft - (hrs.clientWidth - sel.offsetWidth) / 2;
  }

  /* ---------- input ---------- */
  function activeForm() {
    if (S.route === 'closing') { var c = S.closing; return c.step === 'carried' ? c.carriedForm : (c.step < 4 ? c.forms[c.step] : null); }
    if (S.route === 'hourly' || S.route === 'morning') return S.form;
    return null;
  }
  function markDirty() { if (S.route === 'closing') S.closing.dirty = true; else S.form.dirty = true; }
  function press(k) {
    var f = activeForm(); if (!f) return;
    if (k === 'next') {
      if (f.active === -1) {
        // on the entry screens the big key turns into Save once the last field is done, so the hand stays on the pad
        if (S.route !== 'closing') { var btn = document.querySelector('.btn.save'); if (btn && !btn.disabled) return save(); }
        f.active = 0; return render();
      }
      if (f.active < LAST) { f.active++; return render(); }
      f.active = -1;
      if (S.route === 'closing') {
        var c = S.closing;
        if (c.step === 'carried') { c.carriedManual = true; c.step = 4; }
        else { c.visited[c.step] = true; c.step = c.step + 1; if (c.step < 4) c.forms[c.step].active = 0; }
        return go('closing/' + c.step);
      }
      return render();
    }
    if (f.active === -1) f.active = 0;
    var v = f.values[f.active];
    if (k === 'back') v = v.slice(0, -1);
    else if (k === 'clear') v = '';
    else if (/^\d$/.test(k)) { if (v === '0') v = k; else if (v.length < 4) v = v + k; }
    if (v !== f.values[f.active]) { f.values[f.active] = v; markDirty(); }
    render();
  }

  function save() {
    var r;
    if (S.route === 'closing') {
      var c = S.closing;
      var lines = [];
      c.forms.forEach(function (f) { lines = lines.concat(formLines(f)); });
      var cv = carriedValues();
      cv.values.forEach(function (v, i) { if (v !== '') lines.push({ g: G[i].code, m: 'carried', q: +v }); });
      lines = lines.concat(legacyLines(c.saved));
      r = LT.makeRev({ entry_id: c.saved && c.saved.entry_id, version: c.saved ? c.saved.version + 1 : 1, shop: S.shop, kind: 'closing', day: c.day, lines: lines, note: c.note });
    } else {
      var f = S.form;
      r = LT.makeRev({ entry_id: f.saved && f.saved.entry_id, version: f.saved ? f.saved.version + 1 : 1, shop: S.shop, kind: f.kind, day: LT.today(), slot: f.slot, lines: formLines(f).concat(legacyLines(f.saved)), note: f.note });
    }
    var isFix = r.version > 1;
    return LT.store.putRev(r).then(function () {
      S.revs.push(r);
      if (isFix) toast('Javítás mentve', 'Correction saved');
      else if (r.kind === 'hourly') toast('Mentve: ' + LT.slotLabel(r.slot), 'Saved: ' + LT.slotLabel(r.slot));
      else if (r.kind === 'morning') toast('Reggeli sor mentve', 'Morning row saved');
      else toast('Zárás mentve', 'Closing saved');
      if (r.kind === 'closing') S.closing = null;
      route();
      LT.sync.kick();
      setTimeout(LT.reloadWhenSafe, 2500);
    }, function (err) {
      alert('Nem sikerült menteni a tabletre. / Could not save on this tablet. ' + err);
    });
  }

  function onClick(e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.dataset.key) return press(t.dataset.key);
    if (t.dataset.tile != null) { var f = activeForm(); if (f) { f.active = +t.dataset.tile; render(); } return; }
    if (t.dataset.slot) return go('hourly/' + t.dataset.slot);
    if (t.dataset.go) return go(t.dataset.go);
    if (t.dataset.step != null) {
      var c = S.closing, st = +t.dataset.step;
      if (typeof c.step === 'number' && c.step < 4) c.visited[c.step] = true;
      if (t.dataset.tileIn != null && st < 4) c.forms[st].active = +t.dataset.tileIn;
      return go('closing/' + st);
    }
    if (t.dataset.pick) { S.setupStage = 'confirm'; S.setupPick = t.dataset.pick; return render(); }
    switch (t.dataset.act) {
      case 'save': return save();
      case 'note': return noteSheet();
      case 'sync': return syncSheet();
      case 'carried':
        // typing by hand starts from what could be carried, so a figure that did carry is not lost
        if (!S.closing.carriedManual && S.closing.carriedForm.values.every(function (v) { return v === ''; })) S.closing.carriedForm.values = carriedValues().values.slice();
        S.closing.carriedForm.active = t.dataset.tileIn != null ? +t.dataset.tileIn : 0; return go('closing/carried');
      case 'setup-back': S.setupStage = 'pick'; return render();
      case 'setup-cancel': S.changing = false; return go('today');
      case 'setup-ok':
        S.shop = t.dataset.shop; S.changing = false; S.setupStage = 'pick'; S.closing = null;
        return LT.store.setMeta('shop', S.shop).then(function () { go('hourly'); });
      case 'wifi':
        LT.backend.online = !LT.backend.online;
        if (LT.backend.online) { LT.sync.delay = 5000; LT.sync.kick(); } else { LT.sync.state.online = false; LT.sync.emit(); }
        $app.dataset.demo = ''; return render();
      case 'restart':
        // the one-file sketch may be opened from an address it cannot reload with new parameters (Android's
        // content:// for a downloaded file), so it starts over in memory instead
        if (LT.SKETCH) return LT.store.clear().then(function () {
          LT.store.setMeta('device_id', LT.deviceId); LT.store.setMeta('shop', S.shop);
          S.revs = []; S.form = null; S.closing = null; S.param = null;
          LT.backend.online = true; LT.sync.state.online = true; LT.sync.delay = 5000;
          seedDemo(); $app.dataset.demo = ''; LT.sync.refreshCount();
          go('hourly');
        });
        location.href = location.pathname + '?demo=1&shop=' + S.shop; return;
    }
  }

  // Hold-to-change for the shop: a two second press, so a stray tap never moves a tablet to another shop.
  function onDown(e) {
    var t = e.target.closest('[data-hold]'); if (!t) return;
    t.classList.add('holding');
    var timer = setTimeout(function () { t.classList.remove('holding'); S.setupStage = 'pick'; go('setup'); }, 2000);
    var stop = function () { clearTimeout(timer); t.classList.remove('holding'); document.removeEventListener('pointerup', stop); document.removeEventListener('pointercancel', stop); };
    document.addEventListener('pointerup', stop); document.addEventListener('pointercancel', stop);
  }
  function onKey(e) {
    if (document.querySelector('.scrim')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('back');
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); press('next'); }
  }

  /* ---------- demo data for the sketch ---------- */
  function seedDemo() {
    var t = LT.today(), y = LT.addDays(t, -1), shop = S.shop;
    var base = function (day, h, m) { var p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], h, m); };
    var push = function (o, synced) { var r = LT.makeRev(o); r.synced = synced ? 1 : 0; if (synced) r.synced_at = r.device_time; LT.store.putRev(r); S.revs.push(r); return r; };
    var L = function (m, arr) { var out = []; arr.forEach(function (q, i) { if (q != null) out.push({ g: G[i].code, m: m, q: q }); }); return out; };
    push({ shop: shop, kind: 'closing', day: y, device_time: base(y, 19, 34), device_id: 'demo', lines: [].concat(L('counter', [5, 7, 4]), L('shelf50', [2, 4, 3]), L('crate', [6, 8, 5]), L('waste', [1, 1, 0])) }, true);
    push({ shop: shop, kind: 'morning', day: t, device_time: base(t, 6, 12), device_id: 'demo', lines: L('baked', [120, 150, 60]) }, true);
    var sold = [[12, 9, 3], [18, 14, 6], [15, 11, null], [9, 10, 4], [13, 8, 5], [21, 16, 8], [16, 12, 5], [8, 7, 3], [7, 6, 2], [11, 9, 4], [14, 12, 6], [17, 10, 5]];
    var last = LT.defaultSlot() - 1;
    for (var s = LT.FIRST_SLOT; s <= last; s++) {
      var row = sold[(s - LT.FIRST_SLOT) % sold.length];
      var synced = s < last - 1 || LT.backend.online;
      var r = push({ shop: shop, kind: 'hourly', day: t, slot: s, device_time: base(t, s + 1, 3), device_id: 'demo', lines: L('sold', row), note: s === 9 ? 'Kakaós csiga 9:40-kor elfogyott' : '' }, synced);
      if (s === 8) {
        var fix = LT.makeRev({ entry_id: r.entry_id, version: 2, shop: shop, kind: 'hourly', day: t, slot: s, device_time: base(t, s + 1, 9), device_id: 'demo', lines: L('sold', [17, 14, 6]) });
        fix.synced = 1; LT.store.putRev(fix); S.revs.push(fix);
      }
    }
  }

  /* ---------- updates ----------
     index.html sets LT.updateReady when a new version's service worker takes over while the app is open (a counter
     tablet may stay open all day). The new screens load at the next quiet moment: nothing typed and unsaved, no
     sheet open, not choosing the shop. Saved entries are in IndexedDB and the queue, so a reload loses nothing. */
  function quiet() {
    if (!S.shop || S.route === 'setup') return !S.shop;
    if (S.form && S.form.dirty) return false;
    if (S.closing && S.closing.dirty) return false;
    return !document.querySelector('.scrim');
  }
  LT.reloadWhenSafe = function () {
    if (!LT.updateReady || S.demo || LT.sync && LT.sync.state.sending) return false;
    if (!quiet()) return false;
    LT.updateReady = false;
    location.reload();
    return true;
  };

  /* ---------- boot ---------- */
  LT.boot = function () {
    // LT.QUERY: the sketch passes its parameters here when the address cannot carry them (an opaque origin)
    var q = new URLSearchParams(LT.QUERY != null ? LT.QUERY : location.search);
    S.demo = !!LT.SKETCH || q.get('demo') === '1' || location.protocol === 'file:';
    if (q.get('now')) LT._fixedNow = new Date(q.get('now'));
    var cfgErr = S.demo ? null : LT.checkConfig(LT.CONFIG);
    if (cfgErr) {
      var box = document.getElementById('app'); box.textContent = '';
      var p = document.createElement('p'); p.className = 'cfg-error'; p.textContent = cfgErr; box.appendChild(p);
      return Promise.resolve();
    }
    LT.store = S.demo ? new LT.MemoryStore() : new LT.IdbStore();
    LT.backend = S.demo ? LT.backends.demo() : (LT.CONFIG && LT.CONFIG.supabaseUrl ? LT.backends.supabase(LT.CONFIG.supabaseUrl, LT.CONFIG.supabaseAnonKey) : LT.backends.standin(''));
    if (S.demo && q.get('wifi') === '0') LT.backend.online = false;
    $app = document.getElementById('app');
    document.addEventListener('click', onClick);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', route);
    return LT.store.init().then(function () {
      return Promise.all([LT.store.getMeta('device_id'), LT.store.getMeta('shop'), LT.store.allRevs()]);
    }).then(function (x) {
      LT.deviceId = x[0] || LT.uuid();
      if (!x[0]) LT.store.setMeta('device_id', LT.deviceId);
      S.shop = x[1] || null;
      S.revs = x[2] || [];
      if (S.demo && q.get('shop')) { S.shop = q.get('shop'); LT.store.setMeta('shop', S.shop); }
      if (S.demo && S.shop && q.get('seed') !== '0') seedDemo();
      LT.sync = new LT.Sync(LT.store, LT.backend);
      if (S.demo) LT.sync.state.online = LT.backend.online;
      LT.sync.on(renderSync);
      // the queue marks revisions sent in the store; reload them so the list shows the right state
      var lastWaiting = -1;
      LT.sync.on(function (st) {
        if (st.sending || st.waiting === lastWaiting) return;
        lastWaiting = st.waiting;
        LT.store.allRevs().then(function (all) { S.revs = all; if (S.route === 'today') render(); });
      });
      if (navigator.storage && navigator.storage.persist && !S.demo) navigator.storage.persist();
      route();
      LT.sync.kick();
      setInterval(function () { if (LT.sync.state.waiting) LT.sync.kick(); }, 30000);
      // a new hour, a new day: refresh the preselected hour when the app has been open for a while
      var lastDay = LT.today(), lastSlot = LT.defaultSlot();
      setInterval(function () {
        if (LT.reloadWhenSafe()) return;
        if (LT.today() !== lastDay) { lastDay = LT.today(); S.closing = null; route(); }
        else if (LT.defaultSlot() !== lastSlot && S.route === 'hourly' && !S.param && !(S.form && S.form.dirty)) { lastSlot = LT.defaultSlot(); route(); }
      }, 60000);
    });
  };
})();
