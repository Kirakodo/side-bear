/* Side-Bear – Frontend-Modul
 * Gruppiert die Seitenleiste von Home Assistant, klappt Gruppen pro Gerät auf
 * und zu, blendet Einträge (auch abhängig von Entitäten) aus und hält die
 * Startseite immer ganz oben.
 *
 * Wie es arbeitet (nur offizielle Wege von HA):
 *  - Einstellungen: Websocket side_bear/config, side_bear/save, side_bear/subscribe
 *  - Seitenleiste pro Gerät: HA liest Reihenfolge und ausgeblendete Einträge aus
 *    den Benutzerdaten "sidebar"; fehlen dort panelOrder/hiddenPanels, nimmt HA den
 *    Gerätespeicher (localStorage sidebarPanelOrder/sidebarHiddenPanels). Side-Bear
 *    schreibt den Soll-Zustand in den Gerätespeicher und in die Benutzerdaten nur
 *    einen Zähler, damit alle Geräte neu lesen.
 *  - Gruppen-Überschriften sind Panels der Integration (side-bear-g-<id>[-zu]).
 *    Ein Klick darauf klappt um; greift das Abfangen nicht (z. B. Handy-App),
 *    öffnet HA die Gruppenseite, Side-Bear klappt dann um und springt zurück.
 */
(function () {
  if (window.__sideBear) return;
  var SB = (window.__sideBear = { version: '1.2.1' });

  var HEADER = 'side-bear-g-';
  var CLOSED = '-zu';
  var SETTINGS = 'side-bear';
  var EXCLUDE = ['config', 'profile', 'notfound', '_my_redirect', 'app', 'developer-tools'];
  var ICONS = {
    energy: 'mdi:lightning-bolt', logbook: 'mdi:format-list-bulleted-type', history: 'mdi:chart-box',
    calendar: 'mdi:calendar', todo: 'mdi:clipboard-list', 'media-browser': 'mdi:play-box-multiple',
    maintenance: 'mdi:wrench', lovelace: 'mdi:view-dashboard', map: 'mdi:tooltip-account'
  };
  var data = null;
  var userSidebar;
  var ui = { collapsed: {} };
  var lastWritten = null;
  var writes = [];
  var listeners = [];

  function hass() {
    var h = document.querySelector('home-assistant');
    return h ? h.hass : null;
  }
  function ws(msg) { return hass().connection.sendMessagePromise(msg); }
  SB.onChange = function (fn) { listeners.push(fn); };
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }

  /* ---------- Einstellungen ---------- */
  SB.getData = function () { return data; };
  SB.load = async function () {
    if (!hass()) return null;
    try { data = await ws({ type: 'side_bear/config' }); } catch (e) { data = null; }
    emit();
    return data;
  };
  SB.save = async function (newData) {
    data = await ws({ type: 'side_bear/save', config: newData });
    lastWritten = null;
    await SB.apply();
    emit();
  };

  function slug(id) { return String(id).toLowerCase().replace(/[^a-z0-9]/g, '') || 'gruppe'; }
  SB.groupUrl = function (g, closed) { return HEADER + slug(g.id) + (closed ? CLOSED : ''); };
  SB.groupByUrl = function (url) {
    if (!data) return null;
    return data.groups.filter(function (x) { return SB.groupUrl(x) === url || SB.groupUrl(x, true) === url; })[0] || null;
  };

  SB.panels = function () {
    var h = hass();
    if (!h) return [];
    return Object.keys(h.panels).map(function (k) { return h.panels[k]; }).filter(function (p) {
      return p.title && EXCLUDE.indexOf(p.url_path) < 0 && p.show_in_sidebar !== false && p.url_path.indexOf(HEADER) !== 0;
    }).map(function (p) {
      var name = h.localize('panel.' + p.title) || p.title;
      return { id: p.url_path, name: name, icon: p.icon || ICONS[p.url_path] || 'mdi:view-dashboard', admin: !!p.require_admin };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  };

  SB.condOk = function (cond) {
    if (!cond || !cond.entity) return true;
    var h = hass();
    var s = h && h.states[cond.entity];
    var v = s ? s.state : 'unavailable';
    var want = String(cond.state == null ? 'on' : cond.state);
    return cond.op === '!=' ? v !== want : v === want;
  };

  SB.isCollapsed = function (g) {
    var c = ui && ui.collapsed ? ui.collapsed[g.id] : undefined;
    return c === undefined ? !g.startOpen : !!c;
  };

  SB.home = function (d) { d = d || data; return (d && d.home) || 'lovelace'; };

  // {panelOrder, hiddenPanels, reasons}; zugeklappte Einträge haben keinen "reason"
  SB.compute = function (d) {
    d = d || data;
    var home = SB.home(d);
    var order = [home];
    var groupOf = {};
    var reasons = {};
    var hidden = [];
    (d.groups || []).forEach(function (g) {
      var open = SB.groupUrl(g), zu = SB.groupUrl(g, true);
      order.push(open, zu);
      if (g.hidden || !SB.condOk(g.cond)) hidden.push(open, zu);
      else hidden.push(SB.isCollapsed(g) ? open : zu);
      (g.panels || []).forEach(function (p) {
        if (groupOf[p] || p === home) return;
        groupOf[p] = g;
        order.push(p);
      });
    });
    var ids = {};
    SB.panels().forEach(function (p) { ids[p.id] = 1; });
    Object.keys(d.items || {}).forEach(function (k) { ids[k] = 1; });
    Object.keys(groupOf).forEach(function (k) { ids[k] = 1; });
    Object.keys(ids).forEach(function (id) {
      var it = (d.items || {})[id] || {};
      var g = groupOf[id];
      var why = null;
      if (it.hidden) why = 'ausgeblendet';
      else if (g && g.hidden) why = 'Gruppe ausgeblendet';
      else if (!SB.condOk(it.cond)) why = 'Bedingung nicht erfüllt';
      else if (g && !SB.condOk(g.cond)) why = 'Gruppen-Bedingung nicht erfüllt';
      if (why) { hidden.push(id); reasons[id] = why; }
      else if (g && SB.isCollapsed(g)) hidden.push(id);
    });
    hidden.sort();
    return { panelOrder: order, hiddenPanels: hidden, reasons: reasons };
  };

  function norm(v) {
    if (!v) return null;
    return JSON.stringify({ panelOrder: v.panelOrder || [], hiddenPanels: (v.hiddenPanels || []).slice().sort() });
  }

  // Soll-Zustand. Inaktiv = HA-Standard, nur die Gruppen-Überschriften bleiben ausgeblendet.
  SB.target = function () {
    if (data.enabled) {
      var c = SB.compute();
      return { panelOrder: c.panelOrder, hiddenPanels: c.hiddenPanels };
    }
    var hidden = [];
    var h = hass();
    if (h) Object.keys(h.panels).forEach(function (k) { if (k.indexOf(HEADER) === 0) hidden.push(k); });
    hidden.sort();
    return { panelOrder: [], hiddenPanels: hidden };
  };

  function readLocal() {
    try {
      return {
        panelOrder: JSON.parse(localStorage.getItem('sidebarPanelOrder') || '[]'),
        hiddenPanels: JSON.parse(localStorage.getItem('sidebarHiddenPanels') || '[]')
      };
    } catch (e) { return null; }
  }
  function userDataClean() {
    return !(userSidebar && (userSidebar.panelOrder || userSidebar.hiddenPanels));
  }

  SB.status = function () {
    if (!hass()) return 'warte auf Home Assistant';
    if (!data) return 'Side-Bear ist nicht geladen';
    var ok = userDataClean() && norm(readLocal()) === norm(SB.target());
    if (!data.enabled) return ok ? 'inaktiv – normale HA-Seitenleiste' : 'inaktiv – normale Seitenleiste wird hergestellt …';
    return ok ? 'aktiv – Seitenleiste ist synchron' : 'aktiv – wird abgeglichen …';
  };

  SB.apply = async function () {
    if (!hass() || !data || userSidebar === undefined) return;
    // Nur der sichtbare Tab schreibt; verdeckte gleichen beim Sichtbarwerden ab
    if (document.hidden) return;
    readUi();
    var want = SB.target();
    var key = norm(want);
    if (userDataClean() && key === norm(readLocal())) return;
    if (key === lastWritten) return;
    // Bremse: Schreibt ein anderer Tab (z. B. mit alter Version) ständig dagegen, nicht mitflackern
    var now = Date.now();
    writes = writes.filter(function (t) { return now - t < 30000; });
    if (writes.length >= 4) return;
    writes.push(now);
    lastWritten = key;
    try {
      localStorage.setItem('sidebarPanelOrder', JSON.stringify(want.panelOrder));
      localStorage.setItem('sidebarHiddenPanels', JSON.stringify(want.hiddenPanels));
      if (norm(readLocal()) !== key) throw new Error('Gerätespeicher nicht beschreibbar');
      await ws({ type: 'frontend/set_user_data', key: 'sidebar', value: { sideBearRev: Date.now().toString(36) + Math.floor(Math.random() * 1000) } });
    } catch (e) {
      console.warn('Side-Bear: Seitenleiste konnte nicht gesetzt werden', e);
    }
  };

  /* ---------- Auf-/Zuklappen (pro Gerät) ---------- */
  // Alle Tabs eines Browsers teilen sich den Gerätespeicher, also vor jedem Abgleich neu lesen.
  // Mit einem veralteten Stand überschreiben sich zwei Tabs endlos (Seitenleiste zittert).
  function readUi() {
    try { ui = JSON.parse(localStorage.getItem('sideBearUi') || 'null') || ui; } catch (e) {}
  }
  readUi();
  window.addEventListener('storage', function (e) {
    if (e.key !== 'sideBearUi') return;
    readUi();
    lastWritten = null;
    emit();
    SB.apply();
  });
  function setUi(next) {
    ui = next;
    writes = [];
    try { localStorage.setItem('sideBearUi', JSON.stringify(next)); } catch (e) {}
    lastWritten = null;
    emit();
    return SB.apply();
  }
  SB.toggle = function (gid) {
    if (!data) return;
    readUi();
    var g = data.groups.filter(function (x) { return x.id === gid; })[0];
    if (!g) return;
    var next = { collapsed: Object.assign({}, ui.collapsed || {}) };
    next.collapsed[gid] = !SB.isCollapsed(g);
    return setUi(next);
  };
  SB.setAll = function (collapsed) {
    if (!data) return;
    var next = { collapsed: {} };
    data.groups.forEach(function (g) { next.collapsed[g.id] = collapsed; });
    return setUi(next);
  };
  SB.resetUi = function () { return setUi({ collapsed: {} }); };

  // Klick auf eine Überschrift in der Seitenleiste: umschalten statt öffnen
  window.addEventListener('click', function (e) {
    if (!data || !data.enabled || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var path = e.composedPath ? e.composedPath() : [];
    var inSidebar = false, url = null;
    for (var i = 0; i < path.length; i++) {
      var el = path[i];
      if (!el || !el.tagName) continue;
      if (el.tagName === 'HA-SIDEBAR') inSidebar = true;
      if (!url && el.getAttribute) {
        var href = el.getAttribute('href') || (el.dataset ? el.dataset.panel : null);
        if (href) url = href.replace(/^\//, '').split('/')[0];
      }
    }
    if (!inSidebar || !url || url.indexOf(HEADER) !== 0) return;
    var g = SB.groupByUrl(url);
    if (!g) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    SB.toggle(g.id);
  }, true);

  // Ersatzweg: über die Seitenleiste auf einer Überschrift gelandet → umschalten und zurück.
  // Direkt aufgerufen (ohne vorherige Seite oder mit ?ansehen) bleibt die Gruppenseite stehen.
  var lastPath = null, handling = false;
  function openMenu() {
    try {
      var ha = document.querySelector('home-assistant');
      var main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
      if (main) main.dispatchEvent(new CustomEvent('hass-toggle-menu', { detail: { open: true }, bubbles: true, composed: true }));
    } catch (e) {}
  }
  function checkPath() {
    var p = location.pathname;
    var seg = p.replace(/^\//, '').split('/')[0];
    if (seg.indexOf(HEADER) === 0) {
      if (handling || !lastPath || !data || !data.enabled || /[?&]ansehen/.test(location.search)) return;
      var g = SB.groupByUrl(seg);
      if (!g) return;
      handling = true;
      SB.toggle(g.id);
      history.replaceState(null, '', lastPath);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: true } }));
      setTimeout(openMenu, 300);
      setTimeout(function () { handling = false; }, 800);
      return;
    }
    lastPath = p + location.search;
  }
  setInterval(checkPath, 250);
  window.addEventListener('location-changed', function () { setTimeout(checkPath, 0); });
  window.addEventListener('popstate', function () { setTimeout(checkPath, 0); });

  /* ---------- Aussehen der Seitenleiste ---------- */
  var SHADE_ID = 'side-bear-shade';
  var SHADE_BG = 'rgba(0,0,0,.28)';
  var LOOKS = [['linie', 'Neon-Linie'], ['karten', 'Karten'], ['farben', 'Farbige Gruppen'], ['minimal', 'Minimal'], ['raster', 'App-Raster'], ['block', 'Dunkler Block']];
  var COLORS = ['#22d3ee', '#4be39a', '#ffb547', '#b79bff', '#ff8fb0', '#6ea8ff', '#e6d84f', '#ff8a5c'];
  SB.look = function (d) {
    return LOOKS.some(function (l) { return l[0] === d.look; }) ? d.look : 'linie';
  };
  function sidebarRoot() {
    try {
      var ha = document.querySelector('home-assistant');
      var main = ha && ha.shadowRoot && ha.shadowRoot.querySelector('home-assistant-main');
      var sb = main && main.shadowRoot && main.shadowRoot.querySelector('ha-sidebar');
      return sb ? sb.shadowRoot : null;
    } catch (e) { return null; }
  }
  function sel(p) { return '#sidebar-panel-' + CSS.escape(p); }
  function cssText(s) {
    return '"' + String(s).replace(/["\\<\n\r]/g, function (c) { return '\\' + c.charCodeAt(0).toString(16) + ' '; }) + '"';
  }
  function mix(color, pct) { return 'color-mix(in srgb,' + color + ' ' + pct + '%,transparent)'; }
  // Dunkler Block: Lücken (4px) zwischen den Einträgen per Schatten gefüllt
  function blockCss(P, ids) {
    return ids.map(function (p) { return P + sel(p); }).join(',') + '{background-color:' + SHADE_BG + ';border-radius:0;box-shadow:0 4px 0 ' + SHADE_BG + '}' +
      P + sel(ids[0]) + '{border-top-left-radius:8px;border-top-right-radius:8px}' +
      P + sel(ids[ids.length - 1]) + '{border-bottom-left-radius:8px;border-bottom-right-radius:8px;box-shadow:none}';
  }
  // Gilt immer für auf UND zu: HA tauscht die Einträge erst kurz nach dem Klick, sonst blitzt das alte Aussehen auf.
  // P = Vorsatz für die ausgeklappte Leiste; die Vorschau in den Einstellungen nutzt dasselbe CSS
  SB.shadeCss = function (d, P) {
    d = d || data;
    if (!d || !d.enabled) return '';
    var h = hass();
    var preview = !!P;
    P = P || ':host([expanded]) ';
    var look = SB.look(d);
    var reasons = SB.compute(d).reasons;
    var home = SB.home(d);
    var seen = {};
    var css = '';
    if (look === 'raster') {
      css += P + 'ha-list-nav.before-spacer::part(base){flex-flow:row wrap;align-content:flex-start}' +
        P + 'ha-list-nav.before-spacer ha-list-item-button{width:calc(100% - 8px);transition:none}';
    }
    (d.groups || []).forEach(function (g, gi) {
      var ids = [];
      (g.panels || []).forEach(function (p) {
        if (seen[p] || p === home) return;
        seen[p] = 1;
        if (!reasons[p] && h && h.panels[p]) ids.push(p);
      });
      if (g.hidden || !SB.condOk(g.cond)) return;
      if (look === 'block') { if (ids.length) css += blockCss(preview ? P : '', ids); return; }
      // schmale Leiste (nur Symbole): dort passt nur der dunkle Block
      if (ids.length && !preview) css += blockCss(':host(:not([expanded])) ', ids);

      var first = P + sel(ids[0] || ''), last = P + sel(ids[ids.length - 1] || '');
      var all = function (suffix) { return ids.map(function (p) { return P + sel(p) + (suffix || ''); }).join(','); };
      var accent = look === 'farben' ? COLORS[gi % COLORS.length] : 'var(--primary-color)';

      [false, true].forEach(function (coll) {
        var open = !coll && ids.length > 0;
        var H = P + sel(SB.groupUrl(g, coll));
        // Überschrift: Name wie eingegeben statt „▼ NAME“, Pfeil rechts
        css += H + ' .item-text{font-size:0}' +
          H + ' .item-text::after{content:' + cssText(g.name) + ';font-size:var(--ha-font-size-m,14px)}';
        if (look === 'minimal') {
          css += H + '::part(start){display:none}' +
            H + '::part(content){flex-direction:row;align-items:center;justify-content:flex-start;gap:10px}' +
            H + '::part(content)::after{content:"";flex:1;height:1px;margin-inline-end:24px;background:var(--divider-color)}' +
            H + '::part(headline){color:' + (coll ? 'var(--secondary-text-color)' : accent) + '}' +
            H + ' .item-text::after{font-size:12px;letter-spacing:1.5px;text-transform:uppercase}' +
            H + '::after{content:"' + (coll ? '+' : '\\2212') + '";position:absolute;inset-inline-end:14px;top:0;line-height:40px;font-size:18px;pointer-events:none;color:' + (coll ? 'var(--secondary-text-color)' : accent) + '}';
          return;
        }
        css += H + '::after{content:"";position:absolute;inset-inline-end:18px;top:50%;width:7px;height:7px;margin-top:' + (coll ? '-4px' : '-6px') + ';border:solid var(--secondary-text-color);border-width:0 2px 2px 0;transform:rotate(' + (coll ? '-45deg' : '45deg') + ');pointer-events:none}';
        if (!coll && look !== 'farben') css += H + '::part(headline),' + H + ' ha-icon{color:' + accent + '}';

        if (look === 'linie' && open) {
          css += all() + '{width:auto;margin:0 4px 0 24px;--ha-row-item-min-height:44px;border-inline-start:2px solid ' + accent + ';border-radius:0;background:linear-gradient(90deg,' + mix(accent, 20) + ',transparent 16px)}' +
            all('.selected::before') + '{inset:2px 0 2px 6px}' +
            last + '{margin-bottom:8px}';
        }
        if (look === 'karten') {
          var edge = '1px solid ' + mix(accent, coll ? 25 : 50);
          css += H + '{width:auto;margin:0 4px ' + (open ? '0' : '8px') + ';box-sizing:border-box;background:var(--card-background-color);border:' + edge + ';border-radius:12px' + (open ? ' 12px 0 0;border-bottom:none' : '') + '}';
          if (open) {
            css += all() + '{width:auto;margin:0 4px;box-sizing:border-box;background:var(--card-background-color);border:' + edge + ';border-width:0 1px;border-radius:0}' +
              all('.selected::before') + '{inset:0 4px}' +
              last + '{margin-bottom:8px;padding-bottom:4px;border-bottom-width:1px;border-radius:0 0 12px 12px}' +
              last + '.selected::before{inset:0 4px 4px}';
          }
        }
        if (look === 'farben') {
          css += H + '{--ha-row-item-min-height:46px}' +
            H + ' ha-icon{color:' + accent + ';background:' + mix(accent, 16) + ';padding:6px;margin:0 -6px;border-radius:10px}';
          if (open) {
            css += all() + '{margin-bottom:0;background:' + mix(accent, 9) + ';border-radius:0}' +
              first + '{border-top-left-radius:10px;border-top-right-radius:10px}' +
              last + '{border-bottom-left-radius:10px;border-bottom-right-radius:10px;margin-bottom:6px}';
          }
        }
        if (look === 'raster' && open) {
          css += P + 'ha-list-nav.before-spacer :is(' + ids.map(sel).join(',') + '){width:calc((100% - 16px) / 3);box-sizing:border-box;border:1px solid var(--divider-color);border-radius:12px;background:var(--card-background-color);--ha-row-item-min-height:74px;--ha-row-item-padding-inline:3px}' +
            all('::part(base)') + '{flex-direction:column;justify-content:center;gap:6px}' +
            all('::part(control)') + '{flex:0 0 auto;max-width:100%;text-align:center}' +
            all(' .item-text') + '{font-size:11px}';
        }
      });
    });
    return css;
  };
  SB.shade = function () {
    var root = sidebarRoot();
    if (!root) return;
    var css = SB.shadeCss();
    var st = root.getElementById(SHADE_ID);
    if (!css) { if (st) st.remove(); return; }
    if (!st) {
      st = document.createElement('style');
      st.id = SHADE_ID;
      root.appendChild(st);
    }
    if (st.textContent !== css) st.textContent = css;
  };
  SB.onChange(SB.shade);
  setInterval(function () { SB.shade(); }, 1000);

  SB.navigate = function (path) {
    history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
  };

  /* ---------- Start ---------- */
  async function start() {
    var h = hass();
    if (!h || !h.connection || !h.panels) { setTimeout(start, 1000); return; }
    await SB.load();
    try {
      h.connection.subscribeMessage(function (m) {
        userSidebar = m && m.value ? m.value : null;
        lastWritten = null;
        emit();
        SB.load().then(SB.apply);
      }, { type: 'frontend/subscribe_user_data', key: 'sidebar' });
      h.connection.subscribeMessage(function (m) {
        data = m ? m.config : null;
        lastWritten = null;
        emit();
        SB.apply();
      }, { type: 'side_bear/subscribe' });
    } catch (e) {
      console.warn('Side-Bear: Abo fehlgeschlagen', e);
    }
    setInterval(function () { SB.apply(); }, 3000);
    setInterval(function () { SB.load().then(SB.apply); }, 60000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) SB.load().then(SB.apply);
    });
  }
  start();

  /* ---------- Oberfläche ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1000); }

  var STYLE =
    ':host{display:block}' +
    '*{box-sizing:border-box}' +
    '.top{display:flex;align-items:center;gap:12px;margin-bottom:10px}' +
    '.status{flex:1;font-size:13px;color:var(--secondary-text-color)}' +
    '.status.err{color:var(--error-color)}' +
    '.bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}' +
    '.bar .primary{flex:1 1 140px}' +
    'button{font:inherit;font-size:14px;cursor:pointer;border:1px solid var(--divider-color);background:var(--card-background-color);color:var(--primary-text-color);border-radius:10px;padding:6px 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px}' +
    'button.icon{border:none;background:none;padding:0;color:var(--secondary-text-color);border-radius:50%;width:40px;height:40px;min-height:40px;flex:none}' +
    'button.icon:hover{background:var(--secondary-background-color)}' +
    'button.primary{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:var(--primary-color);font-weight:500}' +
    'button.danger{color:var(--error-color)}' +
    'button.switch{border:none;background:none;padding:0}' +
    'button[disabled]{opacity:.35;cursor:default}' +
    'button.on{color:var(--primary-color)}' +
    '.group{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:14px;margin-bottom:10px;overflow:hidden}' +
    '.ghead{display:flex;align-items:center;gap:8px;min-height:52px;padding:4px 6px 4px 12px}' +
    '.ghead ha-icon.pi,.row ha-icon.pi{color:var(--primary-color)}' +
    '.ghead select{flex:0 1 220px;min-width:0}' +
    '.gname{flex:1;min-width:0;font-weight:500;overflow-wrap:anywhere}' +
    '.gname[data-act],.name{cursor:pointer}' +
    '.gcount{font-size:12px;padding:2px 10px;border-radius:99px;background:var(--secondary-background-color);color:var(--secondary-text-color)}' +
    '.row{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 6px 0 4px;border-top:1px solid var(--divider-color)}' +
    '.off .name,.off .gname,.off ha-icon.pi{opacity:.45}' +
    '.name{flex:1;min-width:0;overflow-wrap:anywhere;padding:6px 0}' +
    '.why{display:block;font-size:12px;color:var(--warning-color,#e69500)}' +
    '.adm{font-size:11px;color:var(--secondary-text-color)}' +
    '.grip{align-self:stretch;width:36px;display:flex;align-items:center;justify-content:center;flex:none;cursor:grab;touch-action:none;color:var(--secondary-text-color);opacity:.6}' +
    '.row.drag{opacity:.35}' +
    '.row.before{box-shadow:inset 0 3px 0 var(--primary-color)}' +
    '.row.after{box-shadow:inset 0 -3px 0 var(--primary-color)}' +
    '.group.into{outline:2px solid var(--primary-color);outline-offset:-2px}' +
    '.more{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding:10px 12px 12px;background:var(--secondary-background-color);border-top:1px solid var(--divider-color)}' +
    '.more label{flex:1 1 180px;min-width:0;font-size:12px;color:var(--secondary-text-color)}' +
    '.more label>*{margin-top:4px;width:100%}' +
    'select,input.txt{font:inherit;font-size:15px;padding:6px 10px;border-radius:10px;border:1px solid var(--divider-color);background:var(--ha-color-form-background,var(--card-background-color));color:var(--primary-text-color);min-height:44px}' +
    '.cond{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:var(--secondary-text-color)}' +
    '.cond input.ent{min-width:0;flex:1 1 220px}' +
    '.cond input.st{width:110px}' +
    '.empty{padding:12px;color:var(--secondary-text-color);font-size:13px;border-top:1px solid var(--divider-color)}' +
    'textarea{width:100%;min-height:160px;font-family:monospace;font-size:12px;background:var(--card-background-color);color:var(--primary-text-color)}' +
    'ha-icon{--mdc-icon-size:22px;flex:none}' +
    '.hint{font-size:12px;color:var(--secondary-text-color);margin-top:12px;line-height:1.5}' +
    '.side{display:none}' +
    '@media (min-width:1000px){' +
    '.bar .primary{max-width:270px}' +
    '.cols{display:grid;grid-template-columns:270px minmax(0,1fr);gap:16px;align-items:start}' +
    '.side{display:block;position:sticky;top:72px;max-height:calc(100vh - 88px);overflow:auto;border:1px solid var(--divider-color);border-radius:14px;background:var(--sidebar-background-color,var(--card-background-color));padding:6px}' +
    '.side .t{font-size:12px;color:var(--secondary-text-color);padding:6px 10px 10px}' +
    // Grundmaße der echten Einträge aus ha-sidebar, den Rest liefert SB.shadeCss
    '.side ha-list-item-button{display:block;position:relative;overflow:clip;flex-shrink:0;margin:0 4px 4px;border-radius:4px;--ha-row-item-min-height:40px;--ha-row-item-padding-block:0;--ha-row-item-padding-inline:12px}' +
    '.side ha-list-item-button::part(headline){color:var(--sidebar-text-color)}' +
    '.side ha-icon{--mdc-icon-size:24px;color:var(--sidebar-icon-color)}' +
    '.side .item-text{display:block;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:500}' +
    '}' +
    '@media (max-width:600px){.cond input.ent,.cond select,.cond input.st{flex:1 1 100%;width:100%}}';

  var PANEL_STYLE =
    ':host{display:block;background:var(--primary-background-color);min-height:100vh}' +
    '.toolbar{display:flex;align-items:center;height:56px;padding:0 12px;gap:8px;background:var(--app-header-background-color,var(--primary-color));color:var(--app-header-text-color,#fff);font-size:20px;position:sticky;top:0;z-index:2}' +
    '.toolbar .t{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.content{max-width:1100px;margin:0 auto;padding:16px}' +
    '@media (max-width:600px){.content{padding:8px}}';

  function addToolbar(host, title) {
    host.attachShadow({ mode: 'open' });
    host.shadowRoot.innerHTML = '<style>' + PANEL_STYLE + '</style><div class="toolbar"><span class="m"></span><span class="t">' + esc(title) + '</span></div><div class="content"></div>';
    var menu = null;
    if (customElements.get('ha-menu-button')) {
      menu = document.createElement('ha-menu-button');
      host.shadowRoot.querySelector('.m').appendChild(menu);
    }
    return { menu: menu, content: host.shadowRoot.querySelector('.content'), title: host.shadowRoot.querySelector('.t') };
  }

  /* ---------- Einstellungen (Inhalt der Seite "Side-Bear") ---------- */
  class SideBearSettings extends HTMLElement {
    set hass(h) {
      this._hass = h;
      if (!this._init) {
        this._init = true;
        this.attachShadow({ mode: 'open' });
        this._open = {};
        var self = this;
        var root = this.shadowRoot;
        SB.onChange(function () { if (!self._dirty && !self._busy()) self._sync(); });
        root.addEventListener('click', function (e) { self._click(e); });
        root.addEventListener('change', function (e) { self._change(e); });
        root.addEventListener('pointerdown', function (e) { self._dragStart(e); });
        root.addEventListener('pointermove', function (e) { self._dragMove(e); });
        root.addEventListener('pointerup', function () { self._dragEnd(true); });
        root.addEventListener('pointercancel', function () { self._dragEnd(false); });
        SB.load().then(function () { self._sync(); });
        setInterval(function () { self._refreshStatus(); }, 3000);
      }
    }
    // Während Ziehen oder Tippen nicht neu zeichnen, sonst geht die Eingabe verloren
    _busy() {
      var a = this.shadowRoot.activeElement;
      return !!this._drag || (!!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'));
    }
    _sync() {
      var d = SB.getData();
      this._d = d ? JSON.parse(JSON.stringify(d)) : null;
      this._render();
    }
    _refreshStatus() {
      var el = this.shadowRoot && this.shadowRoot.querySelector('.status');
      if (el && !this._msg && !this._dirty) el.textContent = 'Status: ' + SB.status();
    }
    _save() {
      var self = this;
      self._dirty = true;
      clearTimeout(self._t);
      self._render();
      self._t = setTimeout(function () {
        SB.save(self._d).then(function () {
          self._dirty = false;
          self._msg = null;
          self._sync();
        }).catch(function (e) {
          self._dirty = false;
          self._msg = 'Fehler beim Speichern: ' + (e.message || e.code || e);
          self._render();
        });
      }, 500);
    }
    _item(id) {
      var it = this._d.items[id];
      if (!it) it = this._d.items[id] = {};
      return it;
    }
    _groupOf(id) {
      var gs = this._d.groups;
      for (var i = 0; i < gs.length; i++) if ((gs[i].panels || []).indexOf(id) >= 0) return gs[i];
      return null;
    }
    // ref = {id, after}: neben diesem Eintrag einsortieren, sonst ans Ende
    _moveToGroup(id, gid, ref) {
      this._d.groups.forEach(function (g) {
        g.panels = (g.panels || []).filter(function (p) { return p !== id; });
      });
      if (gid) {
        var g = this._d.groups.filter(function (x) { return x.id === gid; })[0];
        if (!g) return;
        var i = ref ? g.panels.indexOf(ref.id) : -1;
        if (i < 0) g.panels.push(id); else g.panels.splice(i + (ref.after ? 1 : 0), 0, id);
      }
    }
    /* Ziehen per Zeiger-Ereignissen, damit es auch am Handy geht. Verschoben wird erst beim Loslassen. */
    _dragStart(e) {
      var grip = e.target.closest('.grip');
      if (!grip || e.button !== 0 || !this._d) return;
      e.preventDefault();
      var row = grip.closest('.row');
      grip.setPointerCapture(e.pointerId);
      row.classList.add('drag');
      this._drag = { id: row.dataset.row };
    }
    _dragMove(e) {
      var dr = this._drag;
      if (!dr) return;
      // shortcut: rollt am Bildschirmrand nur, solange sich der Finger bewegt; Timer, falls das stört
      if (e.clientY < 110) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      this.shadowRoot.querySelectorAll('.before,.after,.into').forEach(function (x) { x.classList.remove('before', 'after', 'into'); });
      dr.to = null;
      var el = this.shadowRoot.elementFromPoint(e.clientX, e.clientY);
      var group = el && el.closest('.group[data-gid]');
      if (!group) return;
      var row = el.closest('.row');
      if (row && row.dataset.row === dr.id) return;
      dr.to = { gid: group.dataset.gid };
      if (row && group.dataset.gid) {
        var r = row.getBoundingClientRect();
        dr.to.ref = { id: row.dataset.row, after: e.clientY > r.top + r.height / 2 };
        row.classList.add(dr.to.ref.after ? 'after' : 'before');
      } else group.classList.add('into');
    }
    _dragEnd(drop) {
      var dr = this._drag;
      if (!dr) return;
      this._drag = null;
      if (drop && dr.to) {
        this._moveToGroup(dr.id, dr.to.gid, dr.to.ref);
        this._save();
      } else this._render();
    }
    _click(e) {
      var b = e.target.closest('[data-act]');
      if (!b || b.disabled || !this._d) return;
      var act = b.dataset.act, id = b.dataset.id, d = this._d;
      var gi = d.groups.findIndex(function (g) { return g.id === id; });
      if (act === 'nav') { SB.navigate('/' + id); return; }
      if (act === 'gtoggle') { SB.toggle(id); return; }
      if (act === 'allopen') { SB.setAll(false); return; }
      if (act === 'allclose') { SB.setAll(true); return; }
      if (act === 'uireset') { SB.resetUi(); return; }
      if (act === 'more') { this._open[id] = !this._open[id]; this._render(); return; }
      if (act === 'edit') {
        this._open[id] = true;
        this._render();
        var row = this.shadowRoot.querySelector('[data-row="' + CSS.escape(id) + '"]');
        if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if (act === 'enabled') { d.enabled = !d.enabled; }
      else if (act === 'addgroup') {
        var ng = { id: uid(), name: 'Neue Gruppe', icon: 'mdi:folder', hidden: false, startOpen: false, panels: [] };
        d.groups.push(ng);
        this._open['g:' + ng.id] = true;
      }
      else if (act === 'gup' && gi > 0) { d.groups.splice(gi - 1, 0, d.groups.splice(gi, 1)[0]); }
      else if (act === 'gdown' && gi < d.groups.length - 1) { d.groups.splice(gi + 1, 0, d.groups.splice(gi, 1)[0]); }
      else if (act === 'ghide') { d.groups[gi].hidden = !d.groups[gi].hidden; }
      else if (act === 'gdel') {
        if (!confirm('Gruppe "' + d.groups[gi].name + '" löschen? Die Dashboards landen in "Ohne Gruppe".')) return;
        d.groups.splice(gi, 1);
      }
      else if (act === 'hide') { var it = this._item(id); it.hidden = !it.hidden; }
      else if (act === 'up' || act === 'down') {
        var g = this._groupOf(id);
        if (!g) return;
        var i = g.panels.indexOf(id), j = act === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= g.panels.length) return;
        g.panels.splice(i, 1);
        g.panels.splice(j, 0, id);
      }
      else if (act === 'conddel') { delete this._item(id).cond; }
      else if (act === 'gconddel') { delete d.groups[gi].cond; }
      else if (act === 'import') {
        var ta = this.shadowRoot.querySelector('textarea');
        try {
          var nd = JSON.parse(ta.value);
          if (nd && nd.einstellungen) nd = nd.einstellungen;
          if (!nd || !Array.isArray(nd.groups)) throw new Error('kein gültiges Format');
          nd.items = nd.items || {};
          this._d = nd;
        } catch (err) { alert('Import fehlgeschlagen: ' + err.message); return; }
      }
      else return;
      this._save();
    }
    _change(e) {
      var t = e.target, id = t.dataset.id, d = this._d;
      if (!t.dataset.f || !d) return;
      var f = t.dataset.f;
      if (f === 'group') { this._moveToGroup(id, t.value); }
      else if (f === 'look') { d.look = t.value; }
      else if (f === 'home') { d.home = t.value; this._moveToGroup(t.value, null); }
      else if (f === 'gdefault') {
        var gd = d.groups.filter(function (x) { return x.id === id; })[0];
        gd.startOpen = t.value === 'auf';
      }
      else if (f === 'gname' || f === 'gicon') {
        var g = d.groups.filter(function (x) { return x.id === id; })[0];
        if (f === 'gname') g.name = t.value || 'Gruppe'; else g.icon = t.value;
      }
      else if (f === 'cent' || f === 'cop' || f === 'cst') {
        var target = t.dataset.g ? d.groups.filter(function (x) { return x.id === id; })[0] : this._item(id);
        var c = target.cond || (target.cond = { entity: '', op: '=', state: 'on' });
        if (f === 'cent') c.entity = t.value.trim();
        if (f === 'cop') c.op = t.value;
        if (f === 'cst') c.state = t.value.trim();
        if (!c.entity) delete target.cond;
      }
      else return;
      this._save();
    }
    _condHtml(cond, id, isGroup) {
      cond = cond || { entity: '', op: '=', state: 'on' };
      var g = isGroup ? ' data-g="1"' : '';
      return '<div class="cond">nur zeigen, wenn ' +
        '<input class="txt ent" list="sb-ents" aria-label="Entität der Bedingung" placeholder="Entität, z. B. binary_sensor.xyz" data-f="cent" data-id="' + esc(id) + '"' + g + ' value="' + esc(cond.entity) + '">' +
        '<select aria-label="Vergleich" data-f="cop" data-id="' + esc(id) + '"' + g + '><option value="="' + (cond.op !== '!=' ? ' selected' : '') + '>ist</option><option value="!="' + (cond.op === '!=' ? ' selected' : '') + '>ist nicht</option></select>' +
        '<input class="txt st" aria-label="Zustand" placeholder="on" data-f="cst" data-id="' + esc(id) + '"' + g + ' value="' + esc(cond.state) + '">' +
        (cond.entity ? '<span>(aktuell: ' + esc(this._hass.states[cond.entity] ? this._hass.states[cond.entity].state : 'fehlt') + ')</span>' +
          this._btn(isGroup ? 'gconddel' : 'conddel', id, 'mdi:close', 'Bedingung entfernen') : '') +
        '</div>';
    }
    _btn(act, id, icon, title, opt) {
      opt = opt || {};
      return '<button class="' + (opt.text ? '' : 'icon') + (opt.cls ? ' ' + opt.cls : '') + '" title="' + esc(title) + '" aria-label="' + esc(title) + '" data-act="' + act + '"' + (id ? ' data-id="' + esc(id) + '"' : '') + (opt.disabled ? ' disabled' : '') + '>' +
        '<ha-icon icon="' + icon + '"></ha-icon>' + (opt.text ? esc(opt.text) : '') + '</button>';
    }
    _eye(act, id, hidden) {
      return this._btn(act, id, hidden ? 'mdi:eye-off' : 'mdi:eye', hidden ? 'einblenden' : 'ausblenden');
    }
    _moreBtn(key, cond) {
      return this._btn('more', key, cond ? 'mdi:filter-check' : 'mdi:dots-vertical', cond ? 'Bearbeiten (hat eine Bedingung)' : 'Bearbeiten', { cls: this._open[key] ? 'on' : '' });
    }
    _rowHtml(p, g, idx, len, res, isHome) {
      var it = this._d.items[p.id] || {};
      var why = res.reasons[p.id];
      var html = '<div class="row' + (why ? ' off' : '') + '" data-row="' + esc(p.id) + '">' +
        (isHome ? '<span></span>' : '<span class="grip" title="ziehen zum Sortieren"><ha-icon icon="mdi:drag"></ha-icon></span>') +
        '<ha-icon class="pi" icon="' + esc(p.icon) + '"></ha-icon>' +
        '<div class="name" data-act="more" data-id="' + esc(p.id) + '">' + esc(p.name) +
        (p.admin ? ' <span class="adm">(nur Admin)</span>' : '') +
        (why ? '<span class="why">' + esc(why) + '</span>' : '') + '</div>' +
        this._eye('hide', p.id, it.hidden) + this._moreBtn(p.id, it.cond) + '</div>';
      if (!this._open[p.id]) return html;
      html += '<div class="more">';
      if (!isHome) {
        html += '<label>Gruppe<select data-f="group" data-id="' + esc(p.id) + '"><option value="">Ohne Gruppe</option>' + this._d.groups.map(function (x) {
          return '<option value="' + esc(x.id) + '"' + (g && g.id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
        }).join('') + '</select></label>';
      }
      if (g) {
        html += this._btn('up', p.id, 'mdi:arrow-up', 'nach oben', { text: 'Hoch', disabled: idx === 0 }) +
          this._btn('down', p.id, 'mdi:arrow-down', 'nach unten', { text: 'Runter', disabled: idx === len - 1 });
      }
      return html + this._btn('nav', p.id, 'mdi:open-in-app', 'Öffnen: /' + p.id, { text: 'Öffnen' }) +
        this._condHtml(it.cond, p.id, false) + '</div>';
    }
    _groupMoreHtml(g, gi) {
      var id = esc(g.id);
      return '<div class="more">' +
        '<label>Name<input class="txt" data-f="gname" data-id="' + id + '" value="' + esc(g.name) + '"></label>' +
        '<label>Symbol (mdi:…)<input class="txt" list="sb-icons" placeholder="mdi:folder" data-f="gicon" data-id="' + id + '" value="' + esc(g.icon || '') + '"></label>' +
        '<label>Startet auf jedem Gerät<select data-f="gdefault" data-id="' + id + '">' +
        '<option value="auf"' + (g.startOpen ? ' selected' : '') + '>aufgeklappt</option>' +
        '<option value="zu"' + (!g.startOpen ? ' selected' : '') + '>zugeklappt</option></select></label>' +
        this._btn('gup', g.id, 'mdi:arrow-up', 'Gruppe nach oben', { text: 'Hoch', disabled: gi === 0 }) +
        this._btn('gdown', g.id, 'mdi:arrow-down', 'Gruppe nach unten', { text: 'Runter', disabled: gi === this._d.groups.length - 1 }) +
        this._btn('gdel', g.id, 'mdi:delete-outline', 'Gruppe löschen', { text: 'Löschen', cls: 'danger' }) +
        this._condHtml(g.cond, g.id, true) + '</div>';
    }
    // Vorschau (nur breite Bildschirme): echte Seitenleisten-Einträge mit demselben CSS wie die Leiste
    _previewHtml(d, res, byId) {
      var hidden = {};
      res.hiddenPanels.forEach(function (p) { hidden[p] = 1; });
      function entry(id, icon, name, act, aid) {
        return '<ha-list-item-button id="sidebar-panel-' + esc(id) + '" data-act="' + act + '" data-id="' + esc(aid) + '"><ha-icon slot="start" icon="' + esc(icon) + '"></ha-icon><span class="item-text" slot="headline">' + esc(name) + '</span></ha-list-item-button>';
      }
      var heads = {};
      d.groups.forEach(function (g) {
        var coll = SB.isCollapsed(g), url = SB.groupUrl(g, coll);
        heads[url] = entry(url, g.icon || 'mdi:folder', (coll ? '▶ ' : '▼ ') + String(g.name).toUpperCase(), 'gtoggle', g.id);
      });
      var order = res.panelOrder.concat(Object.keys(byId).filter(function (id) { return res.panelOrder.indexOf(id) < 0; }));
      return '<style>' + SB.shadeCss(d, '.side ') + '</style><div class="side"><div class="t">Vorschau</div><ha-list-nav class="before-spacer">' +
        order.filter(function (id) { return !hidden[id]; }).map(function (id) {
          return heads[id] || (byId[id] ? entry(id, byId[id].icon, byId[id].name, 'edit', id) : '');
        }).join('') + '</ha-list-nav></div>';
    }
    _render() {
      if (!this.shadowRoot) return;
      var self = this, d = this._d;
      if (!d) {
        this.shadowRoot.innerHTML = '<style>' + STYLE + '</style><div class="status err">Side-Bear ist nicht geladen. Ist die Integration eingerichtet?</div>';
        return;
      }
      var panels = SB.panels();
      var byId = {};
      panels.forEach(function (p) { byId[p.id] = p; });
      var res = SB.compute(d);
      var used = {};
      var html = '<style>' + STYLE + '</style>' +
        '<div class="top"><div class="status' + (this._msg ? ' err' : '') + '">' + esc(this._msg || ('Status: ' + (this._dirty ? 'speichere …' : SB.status()))) + '</div>' +
        '<button class="switch" role="switch" aria-checked="' + !!d.enabled + '" data-act="enabled"><ha-icon icon="' + (d.enabled ? 'mdi:toggle-switch' : 'mdi:toggle-switch-off-outline') + '" style="color:' + (d.enabled ? 'var(--primary-color)' : 'var(--secondary-text-color)') + ';--mdc-icon-size:38px"></ha-icon>' + (d.enabled ? 'aktiv' : 'inaktiv') + '</button></div>' +
        '<div class="bar">' +
        this._btn('addgroup', '', 'mdi:folder-plus', 'Neue Gruppe', { text: 'Neue Gruppe', cls: 'primary' }) +
        this._btn('allopen', '', 'mdi:unfold-more-horizontal', 'alle Gruppen auf diesem Gerät aufklappen') +
        this._btn('allclose', '', 'mdi:unfold-less-horizontal', 'alle Gruppen auf diesem Gerät zuklappen') +
        this._btn('more', 'bar', 'mdi:dots-vertical', 'Mehr', { cls: this._open.bar ? 'on' : '' }) + '</div>';
      if (this._open.bar) {
        html += '<div class="bar">' +
          this._btn('uireset', '', 'mdi:restore', 'Auf/Zu auf diesem Gerät verwerfen, es gilt wieder der Standard jeder Gruppe', { text: 'Auf Standard' }) +
          this._btn('more', 'export', 'mdi:swap-vertical', 'Export/Import', { text: 'Export/Import' }) + '</div>';
        if (this._open.export) {
          html += '<textarea aria-label="Einstellungen als Text">' + esc(JSON.stringify(d, null, 2)) + '</textarea><div class="bar"><button class="primary" data-act="import">Import übernehmen</button></div>';
        }
      }
      html += '<div class="cols">' + this._previewHtml(d, res, byId) + '<div>';
      var look = SB.look(d);
      html += '<div class="group"><div class="ghead"><ha-icon class="pi" icon="mdi:palette-outline"></ha-icon><span class="gname">Stil</span>' +
        '<select data-f="look" aria-label="Stil der Seitenleiste">' + LOOKS.map(function (l) {
          return '<option value="' + l[0] + '"' + (l[0] === look ? ' selected' : '') + '>' + l[1] + '</option>';
        }).join('') + '</select></div></div>';
      // Startseite
      var home = SB.home(d);
      used[home] = 1;
      html += '<div class="group"><div class="ghead"><ha-icon class="pi" icon="mdi:home-variant"></ha-icon><span class="gname">Startseite</span>' +
        '<select data-f="home" aria-label="Welches Dashboard ganz oben steht">' + panels.map(function (p) {
          return '<option value="' + esc(p.id) + '"' + (p.id === home ? ' selected' : '') + '>' + esc(p.name) + '</option>';
        }).join('') + '</select></div>' + (byId[home] ? this._rowHtml(byId[home], null, 0, 1, res, true) : '') + '</div>';
      // Gruppen
      d.groups.forEach(function (g, gi) {
        var members = (g.panels || []).filter(function (id) { return byId[id] && !used[id]; });
        members.forEach(function (id) { used[id] = 1; });
        var coll = SB.isCollapsed(g);
        html += '<div class="group" data-gid="' + esc(g.id) + '"><div class="ghead' + (g.hidden ? ' off' : '') + '" style="padding-left:0">' +
          self._btn('gtoggle', g.id, coll ? 'mdi:chevron-right' : 'mdi:chevron-down', coll ? 'auf diesem Gerät aufklappen' : 'auf diesem Gerät zuklappen') +
          '<ha-icon class="pi" icon="' + esc(g.icon || 'mdi:folder') + '"></ha-icon>' +
          '<span class="gname" data-act="gtoggle" data-id="' + esc(g.id) + '">' + esc(g.name) + '</span>' +
          '<span class="gcount">' + members.length + '</span>' +
          self._eye('ghide', g.id, g.hidden) + self._moreBtn('g:' + g.id, g.cond) + '</div>';
        if (self._open['g:' + g.id]) html += self._groupMoreHtml(g, gi);
        if (!coll) {
          if (!members.length) html += '<div class="empty">Noch leer – ein Dashboard hierher ziehen.</div>';
          members.forEach(function (id, i) { html += self._rowHtml(byId[id], g, i, members.length, res); });
        }
        html += '</div>';
      });
      // Ohne Gruppe
      var rest = panels.filter(function (p) { return !used[p.id]; });
      html += '<div class="group" data-gid=""><div class="ghead"><ha-icon icon="mdi:folder-outline"></ha-icon><span class="gname">Ohne Gruppe</span><span class="gcount">' + rest.length + '</span></div>';
      if (!rest.length) html += '<div class="empty">Alle Dashboards sind einer Gruppe zugeordnet.</div>';
      rest.forEach(function (p) { html += self._rowHtml(p, null, 0, 1, res); });
      html += '</div>';
      html += '<datalist id="sb-ents">' + Object.keys(this._hass.states).sort().map(function (e) { return '<option value="' + esc(e) + '">'; }).join('') + '</datalist>';
      html += '<datalist id="sb-icons">' + ['sofa', 'home', 'format-list-checks', 'tools', 'cog-outline', 'view-dashboard-outline', 'lightbulb-outline', 'shield-home', 'heart-pulse', 'flash', 'cctv', 'music', 'car', 'folder'].map(function (i) { return '<option value="mdi:' + i + '">'; }).join('') + '</datalist>';
      html += '<div class="hint">Am Griff links ziehen sortiert, auch in eine andere Gruppe. Über ⋮ geht es auch mit Knöpfen. ' +
        'Auf- und Zuklappen gilt nur auf diesem Gerät, auch in der Seitenleiste; „Auf Standard“ (⋮ oben) verwirft es. ' +
        'Die Startseite steht immer ganz oben; danach folgen die Gruppen, dann „Ohne Gruppe“. ' +
        'Änderungen über „Seitenleiste bearbeiten“ in HA werden von Side-Bear überschrieben – bitte nur hier ändern. ' +
        'Schalter „inaktiv“: normale HA-Seitenleiste, deine Einstellungen bleiben gespeichert.</div></div></div>';
      var focus = this.shadowRoot.activeElement;
      var fkey = focus && focus.dataset ? focus.dataset.f + '|' + focus.dataset.id : null;
      this.shadowRoot.innerHTML = html;
      if (fkey) {
        var el = this.shadowRoot.querySelector('[data-f="' + fkey.split('|')[0] + '"][data-id="' + fkey.split('|')[1] + '"]');
        if (el) el.focus();
      }
    }
  }
  if (!customElements.get('side-bear-settings')) customElements.define('side-bear-settings', SideBearSettings);

  /* ---------- Kacheln einer oder aller Gruppen (Gruppenseite und Lovelace-Karte) ---------- */
  class SideBearCard extends HTMLElement {
    setConfig(config) { this._config = config || {}; if (this._init) this._render(); }
    getCardSize() { return 4; }
    set hass(h) {
      this._hass = h;
      if (!this._init) {
        this._init = true;
        this._config = this._config || {};
        this.attachShadow({ mode: 'open' });
        var self = this;
        SB.onChange(function () { self._render(); });
        this.shadowRoot.addEventListener('click', function (e) {
          var b = e.target.closest('[data-id]');
          if (b) SB.navigate('/' + b.dataset.id);
        });
        SB.load().then(function () { self._render(); });
      }
    }
    _render() {
      var d = SB.getData();
      if (!this.shadowRoot) return;
      if (!d) { this.shadowRoot.innerHTML = '<ha-card style="padding:16px">Side-Bear ist nicht geladen.</ha-card>'; return; }
      var only = this._config.group;
      var showHidden = !!this._config.show_hidden;
      var byId = {};
      SB.panels().forEach(function (p) { byId[p.id] = p; });
      var res = SB.compute(d);
      var home = SB.home(d);
      var html = '<style>ha-card{padding:12px 16px}h3{margin:12px 0 6px;font-size:15px;font-weight:500;display:flex;gap:6px;align-items:center}' +
        '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}' +
        '.b{display:flex;align-items:center;gap:8px;padding:12px;border-radius:10px;background:var(--secondary-background-color);cursor:pointer;font-size:14px}' +
        '.b:hover{filter:brightness(1.1)}.b.off{opacity:.45}</style><ha-card>';
      d.groups.forEach(function (g) {
        if (only && g.name !== only && g.id !== only) return;
        var ms = (g.panels || []).filter(function (id) { return id !== home && byId[id] && (showHidden ? res.reasons[id] !== 'ausgeblendet' : !res.reasons[id]); });
        if (!ms.length) return;
        html += '<h3><ha-icon icon="' + esc(g.icon || 'mdi:folder') + '"></ha-icon>' + esc(g.name) + '</h3><div class="grid">' +
          ms.map(function (id) { return '<div class="b' + (res.reasons[id] ? ' off' : '') + '" data-id="' + esc(id) + '"><ha-icon icon="' + esc(byId[id].icon) + '"></ha-icon>' + esc(byId[id].name) + '</div>'; }).join('') + '</div>';
      });
      this.shadowRoot.innerHTML = html + '</ha-card>';
    }
  }
  if (!customElements.get('side-bear-card')) customElements.define('side-bear-card', SideBearCard);

  /* ---------- Panel "Side-Bear" (Einstellungen) ---------- */
  class SideBearPanel extends HTMLElement {
    set hass(h) {
      this._hass = h;
      if (!this._parts) {
        this._parts = addToolbar(this, 'Side-Bear');
        this._inner = document.createElement('side-bear-settings');
        this._parts.content.appendChild(this._inner);
      }
      this._inner.hass = h;
      if (this._parts.menu) { this._parts.menu.hass = h; this._parts.menu.narrow = this._narrow; }
    }
    set narrow(n) { this._narrow = n; if (this._parts && this._parts.menu) this._parts.menu.narrow = n; }
    set panel(p) { this._panel = p; }
  }
  if (!customElements.get('side-bear-panel')) customElements.define('side-bear-panel', SideBearPanel);

  /* ---------- Panel einer Gruppen-Überschrift (Gruppenseite) ---------- */
  class SideBearGroupPanel extends HTMLElement {
    set panel(p) {
      this._panel = p;
      this._gid = p && p.config ? p.config.group_id : null;
      this._update();
    }
    set narrow(n) { this._narrow = n; if (this._parts && this._parts.menu) this._parts.menu.narrow = n; }
    set hass(h) {
      this._hass = h;
      if (!this._parts) {
        this._parts = addToolbar(this, '');
        this._card = document.createElement('side-bear-card');
        this._parts.content.appendChild(this._card);
        var self = this;
        SB.onChange(function () { self._update(); });
      }
      this._card.hass = h;
      if (this._parts.menu) { this._parts.menu.hass = h; this._parts.menu.narrow = this._narrow; }
      this._update();
    }
    _update() {
      if (!this._parts || !this._card) return;
      var d = SB.getData();
      var gid = this._gid;
      var g = d && d.groups.filter(function (x) { return x.id === gid; })[0];
      this._parts.title.textContent = g ? g.name : 'Side-Bear';
      this._card.setConfig({ group: gid, show_hidden: true });
    }
  }
  if (!customElements.get('side-bear-group')) customElements.define('side-bear-group', SideBearGroupPanel);

  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'side-bear-card', name: 'Side-Bear', description: 'Alle Dashboards nach Side-Bear-Gruppen als Kacheln' });
})();
