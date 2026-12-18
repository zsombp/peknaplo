/* Péknapló core: config, data model, local store, backends and the sync queue.
   Classic script (no modules) so the same code also runs from a single file opened from disk (the sketch). */
(function () {
  'use strict';
  var LT = (window.LT = window.LT || {});

  LT.APP_VERSION = '0.2.1';

  /* ---------- Config: fixed for the 90-day trial, changed only by Zsomb ---------- */
  LT.SHOPS = [
    { code: 'buszpalya', name: 'Buszpálya' },
    { code: 'agfalvi', name: 'Ágfalvi út' },
    { code: 'tesco', name: 'Tesco' }
  ];
  // The customer's final data definition (Gergő's mail of 2026-12-15): three groups on the tablet, no plain kifli.
  // Fixed for the 90-day trial; only Zsomb changes it. English names are a proposal, for Gergő to approve.
  LT.GROUPS = [
    { code: 'nosztalgia', hu: 'Nosztalgia kifli', en: 'Nostalgia crescents', tone: 'g1' },
    { code: 'finompek', hu: 'Finompékáru', en: 'Pastries', tone: 'g3' },
    { code: 'kenyerfele', hu: 'Kenyérfélék', en: 'Breads', tone: 'g4' }
  ];
  // The four groups of app 0.1.x. Entries saved under them stay readable and still sync; the screens no longer
  // offer them. 'nosztalgia' kept its code because its meaning did not change.
  LT.LEGACY_GROUPS = [
    { code: 'kifli', hu: 'Kifli (régi)', en: 'Crescent rolls (old)' },
    { code: 'csiga', hu: 'Csigák, croissantok (régi)', en: 'Swirls & croissants (old)' },
    { code: 'kenyer', hu: 'Kenyér, egyéb (régi)', en: 'Bread & other (old)' }
  ];
  LT.isCurrentGroup = function (code) { return LT.GROUPS.some(function (g) { return g.code === code; }); };
  // Hourly rows on the paper sheet run 6:00 to 19:00: slot 6 is 6:00-7:00, slot 18 is 18:00-19:00.
  LT.FIRST_SLOT = 6;
  LT.LAST_SLOT = 18;
  LT.CLOSING_STEPS = [
    { m: 'counter', hu: 'Maradék a pulton', en: 'Left at the counter' },
    { m: 'shelf50', hu: 'Maradék az 50%-os polcon', en: 'Left on the 50% shelf' },
    { m: 'crate', hu: 'Visszaküldő láda', en: 'Return crate' },
    { m: 'waste', hu: 'Selejt', en: 'Waste' }
  ];
  // Needs confirmation (README): yesterday's leftover = last night's counter + 50% shelf (the crate goes back).
  LT.CARRY_MEASURES = ['counter', 'shelf50'];

  /* ---------- Small helpers ---------- */
  LT.uuid = function () {
    if (window.crypto && crypto.randomUUID) {
      try { return crypto.randomUUID(); } catch (e) { /* fall through */ }
    }
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  };
  LT.pad = function (n) { return (n < 10 ? '0' : '') + n; };
  LT.now = function () { return LT._fixedNow ? new Date(LT._fixedNow.getTime()) : new Date(); };
  LT.dayOf = function (d) { return d.getFullYear() + '-' + LT.pad(d.getMonth() + 1) + '-' + LT.pad(d.getDate()); };
  LT.today = function () { return LT.dayOf(LT.now()); };
  LT.addDays = function (day, n) {
    var p = day.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return LT.dayOf(d);
  };
  LT.hhmm = function (iso) { var d = new Date(iso); return LT.pad(d.getHours()) + ':' + LT.pad(d.getMinutes()); };
  LT.slotLabel = function (s) { return s + ':00–' + (s + 1) + ':00'; };
  LT.slotShort = function (s) { return s + '–' + (s + 1); };
  // The hour that is preselected: the slot whose end is nearest. At 13:50 that is 13-14, at 14:10 still 13-14.
  LT.defaultSlot = function (d) {
    d = d || LT.now();
    var h = d.getHours(), m = d.getMinutes();
    var s = m >= 30 ? h : h - 1;
    return Math.max(LT.FIRST_SLOT, Math.min(LT.LAST_SLOT, s));
  };

  /* ---------- Entry model ----------
     One saved screen is one "revision": {rev_id, entry_id, version, shop, kind, day, slot, lines, note, device_time,
     device_id, app_version}. A correction is a new revision of the same entry_id with version + 1, never an
     overwrite. lines: [{g: group code, m: measure, q: integer}], only for fields that were filled (empty is allowed).
     kind 'hourly' uses measure 'sold', 'morning' uses 'baked', 'closing' uses the CLOSING_STEPS measures plus 'carried'. */
  LT.makeRev = function (o) {
    return {
      rev_id: LT.uuid(),
      entry_id: o.entry_id || LT.uuid(),
      version: o.version || 1,
      shop: o.shop,
      kind: o.kind,
      day: o.day,
      slot: o.slot == null ? null : o.slot,
      lines: o.lines || [],
      note: o.note || '',
      device_time: (o.device_time || LT.now()).toISOString(),
      device_id: o.device_id || LT.deviceId || 'unknown',
      app_version: LT.APP_VERSION
    };
  };
  // The latest revision of every entry in a list of revisions.
  LT.currentOf = function (revs) {
    var by = {};
    revs.forEach(function (r) { if (!by[r.entry_id] || by[r.entry_id].version < r.version) by[r.entry_id] = r; });
    return Object.keys(by).map(function (k) { return by[k]; });
  };
  LT.qty = function (rev, g, m) {
    if (!rev) return null;
    for (var i = 0; i < rev.lines.length; i++) if (rev.lines[i].g === g && rev.lines[i].m === m) return rev.lines[i].q;
    return null;
  };

  /* ---------- Local store: IndexedDB, or memory for the sketch ---------- */
  function MemoryStore() { this.revs = {}; this.meta = {}; }
  MemoryStore.prototype = {
    init: function () { return Promise.resolve(this); },
    getMeta: function (k) { return Promise.resolve(this.meta[k]); },
    setMeta: function (k, v) { this.meta[k] = v; return Promise.resolve(); },
    putRev: function (r) { this.revs[r.rev_id] = JSON.parse(JSON.stringify(r)); return Promise.resolve(); },
    allRevs: function () { var s = this; return Promise.resolve(Object.keys(s.revs).map(function (k) { return s.revs[k]; })); },
    markSynced: function (ids, at) { var s = this; ids.forEach(function (id) { if (s.revs[id]) { s.revs[id].synced = 1; s.revs[id].synced_at = at; } }); return Promise.resolve(); },
    clear: function () { this.revs = {}; this.meta = {}; return Promise.resolve(); }
  };

  function IdbStore() { this.db = null; }
  IdbStore.prototype = {
    init: function () {
      var s = this;
      return new Promise(function (res, rej) {
        var q = indexedDB.open('peknaplo', 1);
        q.onupgradeneeded = function () {
          var db = q.result;
          var revs = db.createObjectStore('revs', { keyPath: 'rev_id' });
          revs.createIndex('day', 'day');
          revs.createIndex('synced', 'synced');
          db.createObjectStore('meta');
        };
        q.onsuccess = function () { s.db = q.result; res(s); };
        q.onerror = function () { rej(q.error); };
      });
    },
    _tx: function (store, mode, fn) {
      var s = this;
      return new Promise(function (res, rej) {
        var t = s.db.transaction(store, mode); var out;
        t.oncomplete = function () { res(out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('aborted')); };
        out = fn(t.objectStore(store));
      });
    },
    getMeta: function (k) {
      var s = this;
      return new Promise(function (res, rej) {
        var q = s.db.transaction('meta').objectStore('meta').get(k);
        q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
      });
    },
    setMeta: function (k, v) { return this._tx('meta', 'readwrite', function (st) { st.put(v, k); }); },
    putRev: function (r) {
      var c = JSON.parse(JSON.stringify(r)); c.synced = c.synced ? 1 : 0;
      return this._tx('revs', 'readwrite', function (st) { st.put(c); });
    },
    allRevs: function () {
      var s = this;
      return new Promise(function (res, rej) {
        var q = s.db.transaction('revs').objectStore('revs').getAll();
        q.onsuccess = function () { res(q.result || []); }; q.onerror = function () { rej(q.error); };
      });
    },
    markSynced: function (ids, at) {
      return this._tx('revs', 'readwrite', function (st) {
        ids.forEach(function (id) {
          var g = st.get(id);
          g.onsuccess = function () { var r = g.result; if (r) { r.synced = 1; r.synced_at = at; st.put(r); } };
        });
      });
    },
    clear: function () {
      var s = this;
      return Promise.all([s._tx('revs', 'readwrite', function (st) { st.clear(); }), s._tx('meta', 'readwrite', function (st) { st.clear(); })]);
    }
  };
  LT.MemoryStore = MemoryStore;
  LT.IdbStore = IdbStore;

  /* ---------- Backends: one small interface ----------
     push(revs) -> Promise<{ok: [rev_id, ...]}>   (rev_ids the server now holds; a resend of a known id is a no-op)
     lastClosing(shop, beforeDay) -> Promise<rev|null>   (only needed when this tablet has no closing of its own) */
  LT.backends = {};

  LT.backends.standin = function (base) {
    base = base || '';
    return {
      name: 'standin',
      push: function (revs) {
        return fetch(base + '/api/revs', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revs: revs.map(LT.wireRev) })
        }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
      },
      lastClosing: function (shop, before) {
        return fetch(base + '/api/last-closing?shop=' + encodeURIComponent(shop) + '&before=' + before)
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (j) { return j.rev || null; });
      }
    };
  };

  // Untested until the customer's project exists (docs/SUPABASE-NEEDS.md). Both calls are database functions
  // (security definer), so the public key has no rights on the table itself: push_revs checks every revision,
  // inserts with "on conflict do nothing" (a resend is ignored) and answers like the stand-in, {ok, rejected}.
  LT.backends.supabase = function (url, anonKey) {
    var h = { apikey: anonKey, Authorization: 'Bearer ' + anonKey, 'Content-Type': 'application/json' };
    return {
      name: 'supabase',
      push: function (revs) {
        return fetch(url + '/rest/v1/rpc/push_revs', {
          method: 'POST', headers: h, body: JSON.stringify({ p_revs: revs.map(LT.wireRev) })
        }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (res) { return { ok: res.ok || [], rejected: res.rejected || [] }; });
      },
      lastClosing: function (shop, before) {
        return fetch(url + '/rest/v1/rpc/last_closing', {
          method: 'POST', headers: h, body: JSON.stringify({ p_shop: shop, p_before: before })
        }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (rows) { return (rows && rows[0]) || null; });
      }
    };
  };

  /* Checks js/config.js before the app starts. Returns null when it is fine, else what is wrong (Hungarian / English).
     Both fields empty is fine (the local stand-in). The service_role key or a secret key must never reach a tablet:
     it would bypass every rule in the database, so the app refuses to start with one. */
  LT.checkConfig = function (cfg) {
    cfg = cfg || {};
    var url = String(cfg.supabaseUrl || '').trim(), key = String(cfg.supabaseAnonKey || '').trim();
    if (!url && !key) return null;
    if (!url || !key) return 'A beállításból hiányzik a cím vagy a kulcs. / The settings miss the address or the key.';
    // https, or plain http on this machine only (a local Supabase or the adapter test, tools/test_supabase_http.mjs)
    if (!/^https:\/\/[^\/\s]+$/.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url))
      return 'A cím https://, perjel nélkül a végén. / The address must be https:// with no path.';
    if (/^sb_secret_/.test(key)) return 'Titkos kulcs nem kerülhet a tabletre. / A secret key must never go on a tablet.';
    var parts = key.split('.');
    if (parts.length === 3) {
      try {
        var b = parts[1].replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
        if (JSON.parse(atob(b)).role !== 'anon') return 'Csak a nyilvános (anon) kulcs kerülhet a tabletre. / Only the public (anon) key may go on a tablet.';
      } catch (e) { return 'A kulcs nem olvasható. / The key cannot be read.'; }
    } else if (!/^sb_publishable_/.test(key)) return 'A kulcs nem nyilvános (anon) kulcs. / The key is not a public (anon) key.';
    return null;
  };

  // The sketch: a pretend server in memory, with a Wi-Fi switch.
  LT.backends.demo = function () {
    var held = {};
    var b = {
      name: 'demo', online: true, held: held,
      push: function (revs) {
        return new Promise(function (res, rej) {
          setTimeout(function () {
            if (!b.online) return rej(new Error('offline'));
            revs.forEach(function (r) { held[r.rev_id] = r; });
            res({ ok: revs.map(function (r) { return r.rev_id; }) });
          }, 450);
        });
      },
      lastClosing: function () { return Promise.resolve(null); }
    };
    return b;
  };

  // What goes over the wire: the revision without local bookkeeping.
  LT.wireRev = function (r) {
    return {
      rev_id: r.rev_id, entry_id: r.entry_id, version: r.version, shop: r.shop, kind: r.kind, day: r.day,
      slot: r.slot, lines: r.lines, note: r.note, device_time: r.device_time, device_id: r.device_id,
      app_version: r.app_version
    };
  };

  /* ---------- Sync queue ----------
     Every save goes to the local store first, then kick() sends what is unsent. On failure it retries with a growing
     wait (5 s up to 60 s), and again at once when the browser says it is back online or the app comes to the front. */
  LT.Sync = function (store, backend) {
    this.store = store; this.backend = backend;
    this.state = { waiting: 0, online: true, sending: false, lastSentAt: null, lastError: null };
    this.listeners = [];
    this.delay = 5000; this.timer = null;
    var s = this;
    window.addEventListener('online', function () { s.delay = 5000; s.kick(); });
    window.addEventListener('offline', function () { s.state.online = false; s.emit(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) s.kick(); });
  };
  LT.Sync.prototype = {
    on: function (fn) { this.listeners.push(fn); fn(this.state); },
    emit: function () { var st = this.state; this.listeners.forEach(function (f) { f(st); }); },
    refreshCount: function () {
      var s = this;
      return s.store.allRevs().then(function (all) {
        s.state.waiting = all.filter(function (r) { return !r.synced; }).length; s.emit(); return all;
      });
    },
    kick: function () {
      var s = this;
      if (s.state.sending) { s.again = true; return Promise.resolve(); }
      clearTimeout(s.timer);
      return s.refreshCount().then(function (all) {
        var unsent = all.filter(function (r) { return !r.synced; })
          .sort(function (a, b) { return a.device_time < b.device_time ? -1 : 1; }).slice(0, 50);
        if (!unsent.length) { s.state.lastError = null; s.emit(); return; }
        s.state.sending = true; s.emit();
        return s.backend.push(unsent).then(function (res) {
          var at = new Date().toISOString();
          return s.store.markSynced(res.ok || [], at).then(function () {
            s.state.sending = false; s.state.online = true; s.state.lastSentAt = at; s.state.lastError = null;
            s.delay = 5000;
            if (res.rejected && res.rejected.length) s.state.lastError = res.rejected.length + ' rejected by the server';
            // keep going only while the server takes something, so a rejected entry cannot spin the queue
            return s.refreshCount().then(function () { if (s.state.waiting && (res.ok || []).length) return s.kick(); });
          });
        }, function (err) {
          s.state.sending = false; s.state.online = false; s.state.lastError = String(err && err.message || err);
          s.emit();
          s.timer = setTimeout(function () { s.kick(); }, s.delay);
          s.delay = Math.min(60000, s.delay * 2);
        }).then(function () {
          if (s.again) { s.again = false; return s.kick(); }
        });
      });
    }
  };
})();
