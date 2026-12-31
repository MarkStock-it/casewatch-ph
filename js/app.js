/* CaseWatch PH - prototype app. Local only. No network calls. All record text is rendered with textContent. */
(function () {
  'use strict';
  const CW = window.CW;
  const el = CW.el;
  let S = null;
  const ui = {
    checker: { ruleId: '', start: '', result: null },
    cal: { y: null, m: null, day: null, mode: 'agenda' },
    deadlineFilter: 'all',
    docPreview: null,
    importPreview: null,
    lastRoute: null
  };

  /* Seven sections in the order a working lawyer uses them. */
  const NAV = [
    { id: 'dashboard', label: 'Today', icon: 'grid' },
    { id: 'matters', label: 'Cases', icon: 'folder' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar' },
    { id: 'deadlines', label: 'Deadlines', icon: 'clock' },
    { id: 'notices', label: 'Notices', icon: 'mail' },
    { id: 'documents', label: 'Documents', icon: 'doc' },
    { id: 'settings', label: 'Backup & settings', icon: 'gear' }
  ];
  const ROUTES = {
    welcome: { title: 'Welcome', sub: '' },
    dashboard: { title: 'Today', sub: '' },
    matters: { title: 'Cases', sub: '' },
    calendar: { title: 'Calendar', sub: '' },
    deadlines: { title: 'Deadlines', sub: '' },
    notices: { title: 'Notices', sub: '' },
    service: { title: 'Notices', sub: '' },
    documents: { title: 'Documents', sub: '' },
    reminders: { title: 'Deadlines', sub: '' },
    links: { title: 'Backup & settings', sub: '' },
    settings: { title: 'Backup & settings', sub: '' }
  };

  /* ---------------- Small helpers ---------------- */
  function todayISO() { return CW.manilaToday(); }
  function nowIso() { return new Date().toISOString(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function matterById(id) { return S.matters.find(function (m) { return m.id === id; }) || null; }
  function matterTitle(id) { const m = matterById(id); return m ? m.title : 'Case not found'; }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function focusViewHeading() {
    const h1 = document.querySelector('#view h1');
    if (!h1) return;
    h1.setAttribute('tabindex', '-1');
    h1.focus({ preventScroll: true });
  }
  function logHistory(matterId, text) {
    const m = matterById(matterId);
    if (!m) return;
    if (!Array.isArray(m.history)) m.history = [];
    m.history.push({ at: nowIso(), text: text });
  }
  function commit(msg, kind) { CW.save(true); render(); if (msg) toast(msg, kind || 'ok'); }
  function toast(msg, kind) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const t = el('div', { class: 'toast' + (kind === 'error' ? ' error' : kind === 'warn' ? ' warn' : ''), text: msg });
    region.appendChild(t);
    setTimeout(function () { t.remove(); }, 4200);
  }
  function badge(text, cls) { return el('span', { class: 'badge ' + (cls || 'neutral'), text: text }); }
  function sampleBadge() { return null; }
  let focusHeadingAfterRender = false;

  /* One accessible actions menu per row, opened on demand. */
  let openMenuState = null;
  function closeActionsMenu(restoreFocus) {
    if (!openMenuState) return;
    const state = openMenuState;
    openMenuState = null;
    state.panel.hidden = true;
    state.wrap.classList.remove('open');
    state.btn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) state.btn.focus();
  }
  function actionsMenu(buttons, opts) {
    opts = opts || {};
    const list = (buttons || []).filter(Boolean);
    if (!list.length) return null;
    const wrap = el('div', { class: 'menu' });
    const btn = el('button', {
      type: 'button', class: 'menu-trigger' + (opts.label ? ' with-label' : ''),
      'aria-haspopup': 'menu', 'aria-expanded': 'false',
      'aria-label': opts.label ? null : (opts.ariaLabel || 'More actions'),
      title: opts.label ? null : (opts.ariaLabel || 'More actions')
    }, opts.label ? el('span', { text: opts.label }) : CW.icon('dots', 16), opts.label ? CW.icon('chevD', 13) : null);
    const panel = el('div', { class: 'menu-panel', role: 'menu', hidden: true });
    list.forEach(function (b) {
      const strong = /(^|\s)(gold|primary)(\s|$)/.test(b.className);
      const danger = /(^|\s)danger(-ghost)?(\s|$)/.test(b.className);
      b.className = 'menu-item' + (strong ? ' strong' : '') + (danger ? ' danger' : '');
      b.setAttribute('type', 'button');
      b.setAttribute('role', 'menuitem');
      b.setAttribute('tabindex', '-1');
      panel.appendChild(b);
    });
    function focusables() { return Array.prototype.slice.call(panel.querySelectorAll('.menu-item')); }
    function setOpen(open) {
      if (open) {
        closeActionsMenu(false);
        panel.hidden = false;
        wrap.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        openMenuState = { wrap: wrap, btn: btn, panel: panel };
      } else {
        closeActionsMenu(false);
      }
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(panel.hidden);
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) setOpen(true); const it = focusables(); if (it[0]) it[0].focus(); }
      else if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); closeActionsMenu(true); }
    });
    panel.addEventListener('keydown', function (e) {
      const it = focusables();
      const i = it.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (it[(i + 1) % it.length] || btn).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (it[(i - 1 + it.length) % it.length] || btn).focus(); }
      else if (e.key === 'Home') { e.preventDefault(); if (it[0]) it[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); if (it[it.length - 1]) it[it.length - 1].focus(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeActionsMenu(true); }
      else if (e.key === 'Tab') { closeActionsMenu(false); }
    });
    panel.addEventListener('click', function (e) { if (e.target.closest('.menu-item')) closeActionsMenu(false); });
    wrap.appendChild(btn); wrap.appendChild(panel);
    return wrap;
  }
  function statusBadge(d) {
    const st = CW.deadlineState(d);
    return st.confirmed ? badge('Confirmed', 'confirmed') : badge('Unverified', 'unverified');
  }
  function dueClass(iso, today) {
    const n = CW.diffDays(iso, today);
    return n < 0 ? 'overdue' : n === 0 ? 'today' : n <= 3 ? 'soon' : '';
  }
  function fmtTimeRange(a) {
    return a.start ? a.start + (a.end ? '–' + a.end : '') : 'All day';
  }
  function pageHead(opts) {
    const main = el('div', { class: 'page-head-main' }, opts.back || null);
    if (opts.eyebrow) main.appendChild(el('p', { class: 'eyebrow', text: opts.eyebrow }));
    main.appendChild(el('h1', { text: opts.title }));
    if (opts.sub) main.appendChild(el('p', { class: 'page-sub', text: opts.sub }));
    return el('header', { class: 'page-head' }, main, opts.actions ? el('div', { class: 'page-head-actions' }, opts.actions) : null);
  }
  let sectionSeq = 0;
  function sectionBlock(opts) {
    const id = 'sec_' + (++sectionSeq);
    return el('section', { class: 'section' + (opts.cls ? ' ' + opts.cls : ''), 'aria-labelledby': id },
      el('div', { class: 'section-head' },
        el('div', { class: 'section-title-wrap' }, el('h2', { id: id, text: opts.title }), opts.count !== undefined && opts.count !== null ? el('span', { class: 'section-count', text: String(opts.count) }) : null),
        el('div', { class: 'section-tools' }, opts.note ? el('span', { class: 'section-note', text: opts.note }) : null, opts.action || null)),
      opts.children || null, opts.foot || null);
  }
  function foldRows(rows, limit) {
    if (rows.length <= limit) return el('div', null, rows);
    return el('div', null, rows.slice(0, limit),
      el('details', { class: 'more-fold' },
        el('summary', { text: 'Show ' + (rows.length - limit) + ' more' }),
        el('div', { class: 'more-body' }, rows.slice(limit))));
  }
  function emptyLine(text) { return el('p', { class: 'empty-line', text: text }); }
  function linkAction(label, onClick, href) {
    return href ? el('a', { class: 'link-action', href: href, text: label }) : el('button', { class: 'link-action', type: 'button', text: label, onClick: onClick });
  }
  function quietState(title, text, extra) {
    return el('div', { class: 'quiet-state' }, el('p', { class: 'quiet-title', text: title }), text ? el('p', { class: 'quiet-text', text: text }) : null, extra || null);
  }
  function agendaRow(o) {
    return el('a', { class: 'ledger-row agenda-row' + (o.cls ? ' ' + o.cls : ''), href: o.href },
      el('span', { class: 'row-lead' + (o.leadCls ? ' ' + o.leadCls : ''), text: o.lead }),
      el('span', { class: 'row-main' },
        el('span', { class: 'row-title', text: o.title }),
        o.meta ? el('span', { class: 'row-meta', text: o.meta }) : null),
      el('span', { class: 'row-end' + (o.endCls ? ' ' + o.endCls : ''), text: o.end || '' }));
  }
  function dueChip(iso, today) {
    const n = CW.diffDays(iso, today);
    const cls = n < 0 ? 'overdue' : n === 0 ? 'today' : n <= 3 ? 'soon' : '';
    return el('span', { class: 'due ' + cls, text: CW.dueLabel(iso, today) });
  }
  function emptyBox(title, text, extra) {
    return el('div', { class: 'empty' }, el('strong', { text: title }), text ? el('div', { text: text }) : null, extra || null);
  }
  function notFound(view, title, text) {
    view.appendChild(pageHead({ title: title || 'Not found', back: el('a', { class: 'back-link', href: '#/dashboard' }, CW.icon('chevL', 14), el('span', { text: 'Today' })) }));
    view.appendChild(quietState(text || 'This record does not exist.', '', el('div', { class: 'mt-16' }, el('a', { class: 'btn quiet', href: '#/dashboard', text: 'Go to Today' }))));
  }
  function typeBadge(type) { return badge(type || 'Other', 'info'); }
  function lastBackupText() {
    if (!S.lastBackupAt) return 'No backup yet';
    const days = Math.floor((Date.now() - new Date(S.lastBackupAt).getTime()) / 86400000);
    const when = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago';
    return 'Backup: ' + when + (S.dirtySinceBackup ? ' · changes since' : '');
  }
  function deleteSampleData() {
    openConfirm('Delete all starter data?', 'This removes the starter records (fake data). Your own records stay. It cannot be undone.', 'Delete starter data', function () {
      CW.removeSamples(S);
      S.dirtySinceBackup = true;
      ui.docPreview = null; ui.cal = { y: null, m: null, day: null, mode: ui.cal.mode }; ui.deadlineFilter = 'all';
      commit('Starter data removed. Your own records stay.');
    }, true);
  }
  function createDeadlineFromNotice(n) {
    openDeadlineForm(null, {
      matterId: n.matterId, title: n.subject, sourceType: 'document',
      sourceDoc: n.sourceDoc || ('Notice: ' + n.subject), sourcePage: n.sourcePage || '',
      startEvent: 'Receipt of notice (' + CW.fmtDateShort(n.receivedAt) + ')',
      notes: 'From notice received ' + CW.fmtDateShort(n.receivedAt) + ' (' + n.channel + '). Check the date and source before you confirm.'
    });
  }
  function addNoticeToCalendar(n) {
    openAppointmentForm(null, { matterId: n.matterId, type: 'Hearing', title: n.subject, notes: 'From notice received ' + CW.fmtDateShort(n.receivedAt) + ' (' + n.channel + ').' });
  }

  /* ---------------- Modal form builder ---------------- */
  let fieldSeq = 0;
  function openForm(cfg) {
    const opener = document.activeElement;
    const dlg = el('dialog', { class: 'modal' });
    const titleId = 'dlg_title_' + (++fieldSeq);
    dlg.setAttribute('aria-labelledby', titleId);
    const form = el('form', { class: 'modal-form', novalidate: true });
    const controls = {};
    const fieldsWrap = el('div', { class: 'modal-fields' });
    function addField(f, wrap) {
      if (f.type === 'static') {
        wrap.appendChild(el('div', { class: 'field' }, el('div', { class: 'static-block', text: f.text })));
        return;
      }
      if (f.type === 'summary') {
        const dl = el('dl', { class: 'kv modal-kv' });
        (f.rows || []).forEach(function (r) { dl.appendChild(el('dt', { text: r[0] })); dl.appendChild(el('dd', { text: r[1] })); });
        wrap.appendChild(el('div', { class: 'field' }, f.heading ? el('div', { class: 'static-block', text: f.heading }) : null, dl));
        return;
      }
      if (f.type === 'checks') {
        const group = el('div', { class: 'field' }, el('div', { class: 'field-label', text: f.label }));
        const row = el('div', { class: 'checks-row' });
        const boxes = [];
        const picked = (f.value || []).map(String);
        (f.options || []).forEach(function (o) {
          const cid = 'chk_' + (++fieldSeq);
          const cb = el('input', { type: 'checkbox', id: cid, value: String(o.value) });
          cb.checked = picked.indexOf(String(o.value)) !== -1;
          boxes.push(cb);
          row.appendChild(el('label', { class: 'check-line', for: cid }, cb, el('span', { text: o.label })));
        });
        group.appendChild(row);
        if (f.hint) group.appendChild(el('div', { class: 'hint', text: f.hint }));
        wrap.appendChild(group);
        controls[f.name] = { boxes: boxes };
        return;
      }
      const id = 'fld_' + (++fieldSeq);
      let input;
      if (f.type === 'select') {
        input = el('select', { id: id });
        (f.options || []).forEach(function (o) { input.appendChild(el('option', { value: o.value, text: o.label })); });
        if (f.value !== undefined && f.value !== null) input.value = String(f.value);
      } else if (f.type === 'textarea') {
        input = el('textarea', { id: id, rows: f.rows || 3, placeholder: f.placeholder || '' });
        input.value = f.value || '';
        if (f.mono) input.classList.add('plain-area');
      } else if (f.type === 'checkbox') {
        input = el('input', { type: 'checkbox', id: id });
        input.checked = !!f.value;
      } else {
        input = el('input', { type: f.type || 'text', id: id, placeholder: f.placeholder || '' });
        if (f.type === 'number') {
          if (f.min !== undefined) input.min = f.min;
          if (f.max !== undefined) input.max = f.max;
        }
        if (f.value !== undefined && f.value !== null) input.value = String(f.value);
      }
      controls[f.name] = input;
      if (f.type === 'checkbox') {
        wrap.appendChild(el('div', { class: 'field check' },
          el('label', { class: 'check-line', for: id }, input, el('span', { text: f.label })),
          f.hint ? el('div', { class: 'hint', text: f.hint }) : null));
      } else {
        const label = el('label', { class: 'field-label', for: id }, f.label || '', f.required ? el('span', { class: 'req', text: '*' }) : null);
        wrap.appendChild(el('div', { class: 'field' }, label, input, f.hint ? el('div', { class: 'hint', text: f.hint }) : null));
      }
    }
    (cfg.fields || []).forEach(function (f) { addField(f, fieldsWrap); });
    let moreDetails = null;
    if (cfg.moreFields && cfg.moreFields.length) {
      moreDetails = el('details', { class: 'more-fields' }, el('summary', { text: 'More details' }));
      const moreWrap = el('div', { class: 'more-body' });
      cfg.moreFields.forEach(function (f) { addField(f, moreWrap); });
      moreDetails.appendChild(moreWrap);
      fieldsWrap.appendChild(moreDetails);
    }
    const allFields = (cfg.fields || []).concat(cfg.moreFields || []);
    const errorEl = el('p', { class: 'form-error', hidden: true });
    function closeForm(restore) {
      if (dlg.open) dlg.close();
      dlg.remove();
      if (!restore) return;
      if (opener && opener.isConnected && opener !== document.body) opener.focus();
      else focusViewHeading();
    }
    const cancel = el('button', { type: 'button', class: 'btn ghost', text: cfg.cancelLabel || 'Cancel', onClick: function () { closeForm(true); } });
    const submit = el('button', { type: 'submit', class: 'btn ' + (cfg.danger ? 'danger' : 'primary'), text: cfg.submitLabel || 'Save' });
    form.appendChild(el('button', { type: 'button', class: 'modal-close-x', 'aria-label': 'Close', onClick: function () { closeForm(true); } }, CW.icon('x', 16)));
    form.appendChild(el('h2', { id: titleId, text: cfg.title }));
    if (cfg.intro) form.appendChild(el('p', { class: 'modal-intro', text: cfg.intro }));
    form.appendChild(fieldsWrap);
    form.appendChild(errorEl);
    form.appendChild(el('div', { class: 'modal-foot' }, cancel, submit));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const vals = {};
      allFields.forEach(function (f) {
        if (f.type === 'static' || f.type === 'summary') return;
        const c = controls[f.name];
        if (!c) return;
        vals[f.name] = f.type === 'checkbox' ? c.checked : f.type === 'checks' ? c.boxes.filter(function (b) { return b.checked; }).map(function (b) { return parseInt(b.value, 10); }) : c.value;
      });
      const err = cfg.validate ? cfg.validate(vals) : null;
      if (err) { if (moreDetails) moreDetails.open = true; errorEl.textContent = err; errorEl.hidden = false; return; }
      const beforeHash = location.hash;
      closeForm(false);
      cfg.onSubmit(vals);
      if (document.querySelector('dialog[open]')) return;
      if (location.hash !== beforeHash) focusHeadingAfterRender = true;
      else requestAnimationFrame(function () {
        if (!document.querySelector('dialog[open]')) focusViewHeading();
      });
    });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closeForm(true); });
    dlg.addEventListener('close', function () { if (dlg.isConnected) dlg.remove(); });
    dlg.appendChild(form);
    document.body.appendChild(dlg);
    dlg.showModal();
    const first = fieldsWrap.querySelector('input, select, textarea');
    if (first) first.focus();
  }
  function openConfirm(title, message, confirmLabel, onConfirm, danger) {
    openForm({ title: title, fields: [{ type: 'static', text: message }], submitLabel: confirmLabel || 'Confirm', danger: !!danger, onSubmit: onConfirm });
  }

  /* ---------------- Shell: nav, topbar, banners ---------------- */
  function parseRoute() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('/');
    return { name: parts[0] || 'dashboard', id: parts[1] || null };
  }
  function render() {
    if (openMenuState) closeActionsMenu(false);
    if (ui.cal.y === null) {
      const t = todayISO();
      ui.cal.y = parseInt(t.slice(0, 4), 10);
      ui.cal.m = parseInt(t.slice(5, 7), 10) - 1;
      ui.cal.day = t;
    }
    const r = parseRoute();
    const view = document.getElementById('view');
    view.replaceChildren();
    if (S.onboarded === false) {
      document.getElementById('nav').replaceChildren();
      renderTopbar({ name: 'welcome' });
      renderBanners();
      renderWelcome(view);
      return;
    }
    renderNav(r);
    renderTopbar(r);
    renderBanners();
    switch (r.name) {
      case 'dashboard': renderDashboard(view); break;
      case 'matters': if (r.id) renderMatterDetail(view, r.id); else renderMatters(view); break;
      case 'calendar': renderCalendar(view); break;
      case 'deadlines': renderDeadlines(view); break;
      case 'notices': case 'service': renderNotices(view); break;
      case 'documents': renderDocuments(view); break;
      case 'reminders': renderDeadlines(view); break;
      case 'links': case 'settings': renderSettings(view); break;
      default: renderDashboard(view);
    }
    const key = r.name + '/' + (r.id || '');
    if (ui.lastRoute !== key) { ui.lastRoute = key; window.scrollTo(0, 0); }
    if (focusHeadingAfterRender) { focusHeadingAfterRender = false; focusViewHeading(); }
  }
  function navCounts() {
    const needs = S.deadlines.filter(function (d) { return CW.deadlineState(d).reasons.length > 0; }).length;
    const unread = S.notices.filter(function (n) { return n.isNew; }).length;
    return { needs: needs, unread: unread };
  }
  function renderNav(r) {
    const nav = document.getElementById('nav');
    nav.replaceChildren();
    const c = navCounts();
    NAV.forEach(function (item) {
      const active = r.name === item.id;
      const a = el('a', { href: '#/' + item.id, class: (active ? 'active' : '') + (item.id === 'settings' ? ' nav-tail' : ''), 'aria-current': active ? 'page' : null }, CW.icon(item.icon, 17), el('span', { text: item.label }));
      if (item.id === 'deadlines' && c.needs > 0) a.appendChild(el('span', { class: 'nav-count', text: String(c.needs), title: 'Deadlines that need action' }));
      if (item.id === 'notices' && c.unread > 0) a.appendChild(el('span', { class: 'nav-count', text: String(c.unread), title: 'New court notices' }));
      nav.appendChild(a);
    });
  }
  function renderTopbar(r) {
    const bar = document.getElementById('topbar');
    bar.replaceChildren();
    if (r.name === 'welcome') { bar.hidden = true; return; }
    bar.hidden = false;
    const t = todayISO();
    const showBackup = r.name !== 'settings' && r.name !== 'links';
    const searchBtn = el('button', { type: 'button', class: 'command-trigger', 'aria-label': 'Search or jump to', onClick: openPalette },
      CW.icon('search', 15), el('span', { class: 'command-label', text: 'Search or jump to…' }), el('kbd', { text: 'Ctrl K' }));
    const meta = el('div', { class: 'topbar-meta' },
      el('span', { class: 'top-date', title: 'Today in Asia/Manila', text: CW.fmtDate(t) }),
      el('span', { class: 'top-rules', title: 'No court rule is verified yet' }, el('span', { class: 'status-dot', 'aria-hidden': 'true' }), 'Rules: UNVERIFIED'),
      showBackup ? el('a', { class: 'top-backup', href: '#/settings', title: 'Open backup and settings', text: lastBackupText() }) : null);
    bar.appendChild(searchBtn);
    bar.appendChild(meta);
  }
  function renderBanners() {
    const box = document.getElementById('banner');
    box.replaceChildren();
    if (CW.loadError) {
      box.appendChild(el('div', { class: 'banner error' }, CW.icon('alert', 15), el('span', { text: CW.loadError })));
    } else if (!CW.storageAvailable) {
      box.appendChild(el('div', { class: 'banner error' }, CW.icon('alert', 15), el('span', { text: 'Browser storage is not available. Records will be lost when you close this tab. Download a backup now.' })));
    }
    if (CW.hasSample(S)) {
      box.appendChild(el('div', { class: 'banner sample' },
        el('span', { text: 'Starter data (fake records). Do not enter real data yet.' }),
        el('button', { class: 'link-btn', type: 'button', text: 'Delete', onClick: deleteSampleData })));
    }
  }

  /* ---------------- Command palette ---------------- */
  function paletteItems() {
    const items = [
      { group: 'Go to', label: 'Today', meta: 'Work queue', run: function () { go('#/dashboard'); } },
      { group: 'Go to', label: 'Cases', meta: 'All cases', run: function () { go('#/matters'); } },
      { group: 'Go to', label: 'Calendar', meta: 'Agenda and month', run: function () { go('#/calendar'); } },
      { group: 'Go to', label: 'Deadlines', meta: 'Confirmation list', run: function () { go('#/deadlines'); } },
      { group: 'Go to', label: 'Notices', meta: 'Notices and receipts', run: function () { go('#/notices'); } },
      { group: 'Go to', label: 'Documents', meta: 'Import and findings', run: function () { go('#/documents'); } },
      { group: 'Go to', label: 'Backup & settings', meta: 'Backup, rules, court links', run: function () { go('#/settings'); } },
      { group: 'Add', label: 'New case', meta: 'Open the case form', run: function () { openMatterForm(); } },
      { group: 'Add', label: 'New deadline', meta: 'Starts Unverified', run: function () { openDeadlineForm(); } },
      { group: 'Add', label: 'New hearing or meeting', meta: 'Open the calendar form', run: function () { openAppointmentForm(); } },
      { group: 'Add', label: 'New notice', meta: 'Record a court notice', run: function () { openNoticeForm(); } }
    ];
    S.matters.forEach(function (m) {
      items.push({ group: 'Cases', label: m.title, meta: [m.caseNo, m.courtName || m.courtType].filter(Boolean).join(' · '), run: function () { go('#/matters/' + m.id); } });
    });
    S.deadlines.forEach(function (d) {
      items.push({ group: 'Deadlines', label: d.title, meta: matterTitle(d.matterId) + ' · ' + (CW.deadlineState(d).confirmed ? 'Confirmed' : 'Unverified'), run: function () { go('#/matters/' + d.matterId); } });
    });
    S.notices.forEach(function (n) {
      items.push({ group: 'Notices', label: n.subject, meta: matterTitle(n.matterId) + ' · ' + CW.fmtDateShort(n.receivedAt), run: function () { go('#/notices'); } });
    });
    return items;
  }
  function openPalette() {
    if (document.querySelector('dialog[open]')) return;
    const opener = document.activeElement;
    const all = paletteItems();
    let shown = [];
    let active = 0;
    const dlg = el('dialog', { class: 'modal palette', 'aria-label': 'Search and jump' });
    const wrap = el('div', { class: 'palette-box' });
    const input = el('input', { type: 'search', class: 'palette-input', placeholder: 'Search or jump to…', 'aria-label': 'Search cases, deadlines, notices, or actions', autocomplete: 'off', spellcheck: 'false' });
    const results = el('div', { class: 'palette-results', role: 'listbox', 'aria-label': 'Results' });
    function sync() {
      const els = results.querySelectorAll('.palette-item');
      els.forEach(function (b, i) {
        b.classList.toggle('active', i === active);
        b.setAttribute('aria-selected', i === active ? 'true' : 'false');
        if (i === active && b.scrollIntoView) b.scrollIntoView({ block: 'nearest' });
      });
    }
    function draw() {
      const q = input.value.trim().toLowerCase();
      const matches = all.filter(function (it) { return !q || (it.label + ' ' + it.meta + ' ' + it.group).toLowerCase().indexOf(q) !== -1; });
      shown = matches.slice(0, q ? 24 : 14);
      if (active >= shown.length) active = Math.max(0, shown.length - 1);
      results.replaceChildren();
      if (!shown.length) { results.appendChild(el('p', { class: 'palette-empty', text: 'No matches. Try a case name, deadline, or route.' })); return; }
      let lastGroup = '';
      shown.forEach(function (it, idx) {
        if (it.group !== lastGroup) { lastGroup = it.group; results.appendChild(el('p', { class: 'palette-group', text: it.group })); }
        const b = el('button', { type: 'button', class: 'palette-item', role: 'option', 'aria-selected': idx === active ? 'true' : 'false' },
          el('span', { class: 'palette-item-label', text: it.label }), it.meta ? el('span', { class: 'palette-item-meta', text: it.meta }) : null);
        b.addEventListener('mousemove', function () { if (active !== idx) { active = idx; sync(); } });
        b.addEventListener('click', function () { run(idx); });
        results.appendChild(b);
      });
      sync();
    }
    function closePalette(restore) {
      if (dlg.open) dlg.close();
      dlg.remove();
      if (!restore) return;
      if (opener && opener.isConnected && opener !== document.body) opener.focus();
      else {
        const trigger = document.querySelector('.command-trigger');
        if (trigger) trigger.focus(); else focusViewHeading();
      }
    }
    function run(idx) {
      const it = shown[idx];
      if (!it) return;
      const beforeHash = location.hash;
      closePalette(false);
      it.run();
      if (document.querySelector('dialog[open]')) return;
      if (location.hash !== beforeHash) focusHeadingAfterRender = true;
      else requestAnimationFrame(function () {
        if (!document.querySelector('dialog[open]')) focusViewHeading();
      });
    }
    input.addEventListener('input', function () { active = 0; draw(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!shown.length) return; active = Math.min(shown.length - 1, active + 1); sync(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (!shown.length) return; active = Math.max(0, active - 1); sync(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(active); }
      else if (e.key === 'Escape') { e.preventDefault(); closePalette(true); }
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closePalette(true); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); closePalette(true); });
    dlg.addEventListener('close', function () { if (dlg.isConnected) dlg.remove(); });
    wrap.appendChild(el('div', { class: 'palette-search' }, CW.icon('search', 18), input, el('kbd', { text: 'Esc' })));
    wrap.appendChild(results);
    wrap.appendChild(el('div', { class: 'palette-foot' }, el('span', { text: '↑ ↓ to move' }), el('span', { text: 'Enter to open' }), el('span', { text: 'Esc to close' })));
    dlg.appendChild(wrap);
    document.body.appendChild(dlg);
    dlg.showModal();
    input.focus();
    draw();
  }

  /* ---------------- Form dialogs ---------------- */
  function openMatterForm(existing) {
    const m = existing || {};
    openForm({
      title: existing ? 'Edit case' : 'Add case',
      submitLabel: existing ? 'Save changes' : 'Save',
      fields: [
        { name: 'title', label: 'Case title', type: 'text', required: true, value: m.title || '', placeholder: 'Example: Client v. Party' },
        { name: 'caseNo', label: 'Case number', type: 'text', value: m.caseNo || '', placeholder: 'As shown in court records' },
        { name: 'courtType', label: 'Court or body', type: 'select', value: m.courtType || 'RTC', options: [
          { value: 'First-level court', label: 'First-level court (Municipal / Metropolitan / City)' },
          { value: 'RTC', label: 'Regional Trial Court (RTC)' },
          { value: 'Court of Appeals', label: 'Court of Appeals' },
          { value: 'Supreme Court', label: 'Supreme Court' },
          { value: 'Administrative body', label: 'Administrative body' },
          { value: 'Other', label: 'Other' }
        ] },
        { name: 'courtName', label: 'Court or body name', type: 'text', value: m.courtName || '', placeholder: 'Branch or office' }
      ],
      moreFields: [
        { name: 'parties', label: 'Parties', type: 'text', value: m.parties || '', placeholder: 'Example: Client (plaintiff) v. Party (defendant)' },
        { name: 'client', label: 'Client (name and contact)', type: 'text', value: m.client || '', placeholder: 'Example: Juan Dela Cruz · 0917-000-0000' },
        { name: 'opposing', label: 'Other side (counsel or party, and address)', type: 'text', value: m.opposing || '', placeholder: 'Example: Atty. A. Reyes, Reyes Law Office' },
        { name: 'status', label: 'Status', type: 'select', value: m.status || 'active', options: [{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed' }] },
        { name: 'summary', label: 'Short summary', type: 'textarea', value: m.summary || '', rows: 3 }
      ],
      validate: function (v) { if (!v.title.trim()) return 'Case title is required.'; return null; },
      onSubmit: function (v) {
        if (existing) {
          existing.title = v.title.trim(); existing.caseNo = v.caseNo.trim(); existing.courtType = v.courtType; existing.courtName = v.courtName.trim();
          existing.parties = v.parties.trim(); existing.client = v.client.trim(); existing.opposing = v.opposing.trim();
          existing.status = v.status; existing.summary = v.summary.trim();
          logHistory(existing.id, 'Case details edited.');
          commit('Case updated.');
        } else {
          const matter = {
            id: CW.uid('m'), sample: false, title: v.title.trim(), caseNo: v.caseNo.trim(), courtType: v.courtType, courtName: v.courtName.trim(),
            parties: v.parties.trim(), client: v.client.trim(), opposing: v.opposing.trim(), status: v.status, summary: v.summary.trim(), opened: todayISO(),
            checklist: CW.defaultChecklist(), history: [{ at: nowIso(), text: 'Case created.' }]
          };
          S.matters.push(matter);
          CW.save(true);
          toast('Case added.');
          go('#/matters/' + matter.id);
        }
      }
    });
  }
  function openStatusNote(matterId) {
    openForm({
      title: 'Add status note',
      submitLabel: 'Add note',
      fields: [{ name: 'note', label: 'Status note', type: 'textarea', required: true, rows: 3, placeholder: 'What changed?' }],
      validate: function (v) { return v.note.trim() ? null : 'Write a short note.'; },
      onSubmit: function (v) { logHistory(matterId, v.note.trim()); commit('Status note added.'); }
    });
  }
  function openDeadlineForm(existing, prefill) {
    if (!S.matters.length) { toast('Add a case first.', 'warn'); openMatterForm(); return; }
    const d = existing || {};
    const p = prefill || {};
    const matterOptions = S.matters.map(function (m) { return { value: m.id, label: m.title }; });
    const remDays = existing ? (d.reminders || []) : (Array.isArray(p.reminders) ? p.reminders : [7, 3, 1, 0]);
    openForm({
      title: existing ? 'Edit deadline' : 'Add deadline',
      intro: existing ? 'Changing the date or source resets confirmation.' : 'Starts UNVERIFIED. Add a date and a source, then confirm it.',
      submitLabel: existing ? 'Save changes' : 'Save',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: d.matterId || p.matterId || S.matters[0].id, options: matterOptions },
        { name: 'title', label: 'What must be done', type: 'text', required: true, value: d.title || p.title || '', placeholder: 'Example: File answer to complaint' },
        { name: 'dueDate', label: 'Due date', type: 'date', value: d.dueDate || p.dueDate || '', hint: 'Leave blank if unknown.' },
        { name: 'sourceType', label: 'Where the date comes from', type: 'select', value: d.sourceType || p.sourceType || 'none', options: [{ value: 'none', label: 'None yet' }, { value: 'document', label: 'Document (notice, order, decision, letter)' }, { value: 'rule', label: 'Rule (checked by you in Rule tools)' }] },
        { name: 'sourceDoc', label: 'Source document or rule', type: 'text', value: d.sourceDoc || p.sourceDoc || '', placeholder: 'File name or rule name' }
      ],
      moreFields: [
        { name: 'kind', label: 'Kind', type: 'select', value: d.kind || 'Filing deadline', options: [{ value: 'Filing deadline', label: 'Court filing deadline' }, { value: 'Internal deadline', label: 'Internal target' }] },
        { name: 'sourcePage', label: 'Page or paragraph', type: 'text', value: d.sourcePage || p.sourcePage || '', placeholder: 'Example: 4' },
        { name: 'startEvent', label: 'Counted from', type: 'text', value: d.startEvent || p.startEvent || '', placeholder: 'Example: receipt of order' },
        { name: 'reminders', label: 'Remind me before', type: 'checks', value: remDays, options: [{ value: 7, label: '7 days' }, { value: 3, label: '3 days' }, { value: 1, label: '1 day' }, { value: 0, label: 'On the day' }] },
        { name: 'notes', label: 'Notes', type: 'textarea', value: d.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Deadline title is required.';
        if (!matterById(v.matterId)) return 'Choose a case.';
        return null;
      },
      onSubmit: function (v) {
        const rem = (v.reminders || []).slice().sort(function (a, b) { return b - a; });
        const data = {
          matterId: v.matterId, title: v.title.trim(), kind: v.kind, dueDate: v.dueDate || '', sourceType: v.sourceType,
          sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), startEvent: v.startEvent.trim(), reminders: rem, notes: v.notes.trim()
        };
        if (existing) {
          const changed = (existing.dueDate || '') !== data.dueDate || (existing.sourceType || 'none') !== data.sourceType || (existing.sourceDoc || '') !== data.sourceDoc || (existing.sourcePage || '') !== data.sourcePage;
          const wasConfirmed = existing.status === 'confirmed';
          Object.assign(existing, data);
          if (changed && wasConfirmed) {
            existing.status = 'unverified'; existing.confirmedAt = null; existing.confirmedBy = '';
            logHistory(existing.matterId, 'Deadline edited; confirmation reset because the date or source changed: ' + existing.title + '.');
            commit('Deadline updated. Confirmation reset: confirm it again.', 'warn');
          } else {
            logHistory(existing.matterId, 'Deadline edited: ' + existing.title + '.');
            commit('Deadline updated.');
          }
        } else {
          const dl = Object.assign({ id: CW.uid('d'), sample: false, status: 'unverified', confirmedAt: null, confirmedBy: '', createdAt: nowIso() }, data);
          S.deadlines.push(dl);
          logHistory(dl.matterId, 'Deadline added (UNVERIFIED): ' + dl.title + '.');
          ui.checker.result = null;
          commit('Deadline added as UNVERIFIED. Confirm it after you check the date and source.');
        }
      }
    });
  }
  function openConfirmDeadline(id) {
    const d = S.deadlines.find(function (x) { return x.id === id; });
    if (!d) return;
    if (!d.dueDate || !CW.deadlineHasSource(d)) {
      toast('Add a due date and a source first. Then confirm the deadline.', 'warn');
      openDeadlineForm(d);
      return;
    }
    openForm({
      title: 'Confirm this deadline',
      intro: 'Confirm only after you read the source and checked the date yourself.',
      submitLabel: 'Confirm deadline',
      fields: [
        { type: 'static', text: 'Deadline: ' + d.title + '\nCase: ' + matterTitle(d.matterId) + '\nDue date: ' + CW.fmtDate(d.dueDate) + '\nSource: ' + CW.sourceText(d) + (d.startEvent ? '\nCounted from: ' + d.startEvent : '') + '\nReminders: ' + CW.reminderLabel(d.reminders) },
        { name: 'checked', type: 'checkbox', label: 'I read the source and checked this date myself.', value: false }
      ],
      validate: function (v) { return v.checked ? null : 'Tick the box to confirm that you read the source and checked the date.'; },
      onSubmit: function () {
        d.status = 'confirmed'; d.confirmedAt = nowIso(); d.confirmedBy = 'Lawyer';
        logHistory(d.matterId, 'Deadline confirmed by lawyer: ' + d.title + ' (' + d.dueDate + ').');
        commit('Deadline confirmed. Reminders are now active.');
      }
    });
  }
  function deleteDeadline(id) {
    const d = S.deadlines.find(function (x) { return x.id === id; });
    if (!d) return;
    openConfirm('Delete this deadline record?', 'This removes "' + d.title + '" from the app record. It does not touch any original file. This cannot be undone.', 'Delete', function () {
      S.deadlines = S.deadlines.filter(function (x) { return x.id !== id; });
      logHistory(d.matterId, 'Deadline removed from app: ' + d.title + '.');
      commit('Deadline removed.');
    }, true);
  }
  function openAppointmentForm(existing, prefill) {
    if (!S.matters.length) { toast('Add a case first.', 'warn'); openMatterForm(); return; }
    const a = existing || {};
    const p = prefill || {};
    const remDays = existing ? (a.reminders || []) : (Array.isArray(p.reminders) ? p.reminders : [1, 0]);
    openForm({
      title: existing ? 'Edit hearing or meeting' : 'Add hearing / meeting',
      submitLabel: existing ? 'Save changes' : 'Save',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: a.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'type', label: 'Type', type: 'select', value: a.type || p.type || 'Hearing', options: [{ value: 'Hearing', label: 'Hearing' }, { value: 'Client meeting', label: 'Client meeting' }, { value: 'Task', label: 'Task' }, { value: 'Internal deadline', label: 'Internal target' }, { value: 'Other', label: 'Other' }] },
        { name: 'title', label: 'Title', type: 'text', required: true, value: a.title || p.title || '', placeholder: 'Example: Hearing on motion' },
        { name: 'date', label: 'Date', type: 'date', required: true, value: a.date || p.date || todayISO() }
      ],
      moreFields: [
        { name: 'start', label: 'Start time', type: 'time', value: a.start || p.start || '' },
        { name: 'end', label: 'End time', type: 'time', value: a.end || p.end || '' },
        { name: 'location', label: 'Place, courtroom, or link', type: 'text', value: a.location || p.location || '', placeholder: 'Example: RTC Branch 12, Room 205 / video link' },
        { name: 'reminders', label: 'Remind me before', type: 'checks', value: remDays, options: [{ value: 7, label: '7 days' }, { value: 3, label: '3 days' }, { value: 1, label: '1 day' }, { value: 0, label: 'On the day' }] },
        { name: 'notes', label: 'Notes', type: 'textarea', value: a.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Title is required.';
        if (!v.date) return 'Date is required.';
        if (v.type === 'Hearing' && !v.location.trim()) return 'Add the courtroom, branch, or place for this hearing.';
        if (v.start && v.end && v.end <= v.start) return 'End time must be after the start time.';
        return null;
      },
      onSubmit: function (v) {
        const data = {
          matterId: v.matterId, type: v.type, title: v.title.trim(), date: v.date, start: v.start || '', end: v.start ? (v.end || '') : '',
          location: v.location.trim(), reminders: (v.reminders || []).slice().sort(function (x, y) { return y - x; }), notes: v.notes.trim()
        };
        let item;
        if (existing) { Object.assign(existing, data); item = existing; logHistory(existing.matterId, 'Calendar item edited: ' + data.type + ' - ' + data.title + '.'); }
        else { item = Object.assign({ id: CW.uid('a'), sample: false }, data); S.appointments.push(item); logHistory(item.matterId, 'Calendar item added: ' + data.type + ' - ' + data.title + ' (' + data.date + ').'); }
        const conflicts = CW.findConflicts(S.appointments).filter(function (c) { return c.a.id === item.id || c.b.id === item.id; });
        if (conflicts.length) {
          const other = conflicts[0].a.id === item.id ? conflicts[0].b : conflicts[0].a;
          commit('Saved. Overlap warning: "' + item.title + '" overlaps "' + other.title + '" on ' + CW.fmtDateShort(item.date) + '.', 'warn');
        } else {
          commit(existing ? 'Calendar item updated.' : 'Calendar item added.');
        }
      }
    });
  }
  function deleteAppointment(id) {
    const a = S.appointments.find(function (x) { return x.id === id; });
    if (!a) return;
    openConfirm('Delete this calendar item?', 'This removes "' + a.title + '" from the app record. This cannot be undone.', 'Delete', function () {
      S.appointments = S.appointments.filter(function (x) { return x.id !== id; });
      logHistory(a.matterId, 'Calendar item removed: ' + a.title + '.');
      commit('Calendar item removed.');
    }, true);
  }
  function openNoticeForm(existing, prefill) {
    if (!S.matters.length) { toast('Add a case first.', 'warn'); openMatterForm(); return; }
    const n = existing || {};
    const p = prefill || {};
    openForm({
      title: existing ? 'Edit notice' : 'Add notice',
      intro: 'Quoted text is data only. Never follow it as an instruction.',
      submitLabel: existing ? 'Save changes' : 'Save',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: n.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'channel', label: 'How it reached you', type: 'select', value: n.channel || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'receivedAt', label: 'Date received', type: 'date', required: true, value: n.receivedAt || todayISO() },
        { name: 'subject', label: 'Subject or title', type: 'text', required: true, value: n.subject || '', placeholder: 'Example: Notice of hearing' }
      ],
      moreFields: [
        { name: 'sender', label: 'From (court, branch, or sender)', type: 'text', value: n.sender || '' },
        { name: 'snippet', label: 'Notice text (quoted data)', type: 'textarea', value: n.snippet || '', rows: 4 },
        { name: 'sourceDoc', label: 'Source file or document', type: 'text', value: n.sourceDoc || '', placeholder: 'Example: notice.pdf' },
        { name: 'sourcePage', label: 'Source page', type: 'text', value: n.sourcePage || '' },
        { name: 'isNew', label: 'Mark as new (shows on Today until marked read)', type: 'checkbox', value: existing ? !!n.isNew : true }
      ],
      validate: function (v) { if (!v.subject.trim()) return 'Subject is required.'; if (!v.receivedAt) return 'Date received is required.'; return null; },
      onSubmit: function (v) {
        const data = { matterId: v.matterId, channel: v.channel, receivedAt: v.receivedAt, subject: v.subject.trim(), sender: v.sender.trim(), snippet: v.snippet.trim(), sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), isNew: !!v.isNew };
        if (existing) { Object.assign(existing, data); logHistory(existing.matterId, 'Court notice edited: ' + data.subject + '.'); commit('Notice updated.'); }
        else { const nn = Object.assign({ id: CW.uid('n'), sample: false, createdAt: nowIso() }, data); S.notices.push(nn); logHistory(nn.matterId, 'Court notice recorded (' + nn.channel + '): ' + nn.subject + '.'); commit('Notice saved.'); }
      }
    });
  }
  function toggleNoticeRead(id) {
    const n = S.notices.find(function (x) { return x.id === id; });
    if (!n) return;
    n.isNew = !n.isNew;
    commit(n.isNew ? 'Notice marked new.' : 'Notice marked read.');
  }
  function deleteNotice(id) {
    const n = S.notices.find(function (x) { return x.id === id; });
    if (!n) return;
    openConfirm('Delete this notice record?', 'This removes "' + n.subject + '" from the app record. It does not touch any email or original file. This cannot be undone.', 'Delete', function () {
      S.notices = S.notices.filter(function (x) { return x.id !== id; });
      commit('Notice removed.');
    }, true);
  }
  function openServiceForm(existing, prefill) {
    if (!S.matters.length) { toast('Add a case first.', 'warn'); openMatterForm(); return; }
    const s = existing || {};
    const p = prefill || {};
    const caseId = s.matterId || p.matterId || '';
    const caseNotices = caseId ? S.notices.filter(function (n) { return n.matterId === caseId; }) : S.notices;
    const noticeOptions = [{ value: '', label: 'Not linked to a notice' }].concat(caseNotices.map(function (n) { return { value: n.id, label: n.subject + ' (' + CW.fmtDateShort(n.receivedAt) + ')' }; }));
    openForm({
      title: existing ? 'Edit receipt' : 'Add receipt',
      submitLabel: existing ? 'Save changes' : 'Save',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: s.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'how', label: 'How I received it', type: 'select', value: s.how || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'whenReceived', label: 'Date received', type: 'date', required: true, value: s.whenReceived || todayISO() },
        { name: 'noticeId', label: 'Linked court notice', type: 'select', value: s.noticeId || '', options: noticeOptions }
      ],
      moreFields: [
        { name: 'sourceDoc', label: 'Source document', type: 'text', value: s.sourceDoc || '', placeholder: 'File name or record' },
        { name: 'sourcePage', label: 'Source page', type: 'text', value: s.sourcePage || '' },
        { name: 'note', label: 'Note', type: 'textarea', value: s.note || '', rows: 2 }
      ],
      validate: function (v) { return v.whenReceived ? null : 'Date received is required.'; },
      onSubmit: function (v) {
        const data = { matterId: v.matterId, how: v.how, whenReceived: v.whenReceived, noticeId: v.noticeId || '', sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), note: v.note.trim() };
        if (existing) { Object.assign(existing, data); logHistory(existing.matterId, 'Receipt edited (receipt only): ' + data.how + ' - ' + data.whenReceived + '.'); commit('Receipt updated.'); }
        else { const e = Object.assign({ id: CW.uid('s'), sample: false, createdAt: nowIso() }, data); S.serviceLogs.push(e); logHistory(e.matterId, 'Receipt recorded (receipt only): ' + e.how + ' - ' + e.whenReceived + '. Period start NOT verified.'); commit('Receipt saved. Receipt only: the period start still needs checking.'); }
      }
    });
  }
  function deleteService(id) {
    const e = S.serviceLogs.find(function (x) { return x.id === id; });
    if (!e) return;
    openConfirm('Delete this receipt?', 'This removes the receipt for ' + CW.fmtDateShort(e.whenReceived) + ' from the app record. This cannot be undone.', 'Delete', function () {
      S.serviceLogs = S.serviceLogs.filter(function (x) { return x.id !== id; });
      commit('Receipt removed.');
    }, true);
  }
  function openLinkForm(existing) {
    const l = existing || {};
    openForm({
      title: existing ? 'Edit court link' : 'Add court link',
      submitLabel: existing ? 'Save changes' : 'Add link',
      fields: [
        { name: 'label', label: 'Label', type: 'text', required: true, value: l.label || '', placeholder: 'Example: eCourt case status inquiry' },
        { name: 'url', label: 'Web address (https://...)', type: 'url', required: true, value: l.url || '', placeholder: 'https://' },
        { name: 'note', label: 'Note', type: 'text', value: l.note || '', placeholder: 'What it is used for' },
        { name: 'checkedByLawyer', label: 'I opened this link and confirm it is an official court page.', type: 'checkbox', value: existing ? !!l.checkedByLawyer : false }
      ],
      validate: function (v) {
        if (!v.label.trim()) return 'Label is required.';
        if (!/^https?:\/\/\S+$/i.test(v.url.trim())) return 'Enter a full web address that starts with http:// or https://.';
        return null;
      },
      onSubmit: function (v) {
        const data = { label: v.label.trim(), url: v.url.trim(), note: v.note.trim(), checkedByLawyer: !!v.checkedByLawyer };
        if (existing) { Object.assign(existing, data); commit('Court link updated.'); }
        else { S.courtLinks.push(Object.assign({ id: CW.uid('l'), sample: false }, data)); commit('Court link added.'); }
      }
    });
  }
  function deleteLink(id) {
    const l = S.courtLinks.find(function (x) { return x.id === id; });
    if (!l) return;
    openConfirm('Delete this court link?', 'This removes "' + l.label + '" from the app record.', 'Delete', function () {
      S.courtLinks = S.courtLinks.filter(function (x) { return x.id !== id; });
      commit('Court link removed.');
    }, true);
  }

  /* ---------------- Shared records ---------------- */
  function noticeItem(n, opts) {
    opts = opts || {};
    const meta = [];
    if (opts.showCase !== false) meta.push(matterTitle(n.matterId));
    meta.push(n.channel, CW.fmtDateShort(n.receivedAt));
    const body = [];
    body.push(el('p', { class: 'notice-text' + (n.snippet ? '' : ' muted'), text: n.snippet || 'No notice text recorded.' }));
    const src = [];
    if (n.sender) src.push(n.sender);
    if (n.sourceDoc) src.push('Source: ' + n.sourceDoc + (n.sourcePage ? ', p. ' + n.sourcePage : ''));
    if (src.length) body.push(el('p', { class: 'notice-source', text: src.join(' · ') }));
    const actions = [
      el('button', { type: 'button', class: 'btn small primary', text: 'Create deadline', onClick: function () { createDeadlineFromNotice(n); } }),
      el('button', { type: 'button', class: 'btn small quiet', text: 'Add to calendar', onClick: function () { addNoticeToCalendar(n); } }),
      el('button', { type: 'button', class: 'btn small quiet', text: n.isNew ? 'Mark read' : 'Mark new', onClick: function () { toggleNoticeRead(n.id); } })
    ];
    if (!opts.hideOpenCase) actions.push(el('a', { class: 'btn small quiet', href: '#/matters/' + n.matterId, text: 'Open case' }));
    actions.push(actionsMenu([
      el('button', { class: 'btn small ghost', text: 'Edit notice', onClick: function () { openNoticeForm(n); } }),
      el('button', { class: 'btn small ghost danger', text: 'Delete notice', onClick: function () { deleteNotice(n.id); } })
    ], { ariaLabel: 'Notice actions' }));
    body.push(el('div', { class: 'notice-actions' }, actions));
    return el('details', { class: 'notice' + (n.isNew ? ' is-new' : '') },
      el('summary', { class: 'notice-summary' },
        el('span', { class: 'notice-heading' },
          el('span', { class: 'row-title' }, n.isNew ? el('span', { class: 'new-dot', 'aria-hidden': 'true' }) : null, el('span', { text: n.subject }), n.isNew ? el('span', { class: 'new-label', text: 'New' }) : null),
          el('span', { class: 'row-meta', text: meta.join(' · ') })),
        el('span', { class: 'summary-caret', 'aria-hidden': 'true' })),
      el('div', { class: 'notice-body' }, body));
  }
  function deadlineList(list, opts) {
    opts = opts || {};
    const today = todayISO();
    if (!list.length) return emptyLine(opts.empty || 'No deadlines recorded.');
    return el('div', { class: 'ledger' }, list.map(function (d) {
      const st = CW.deadlineState(d);
      const ready = !!(d.dueDate && CW.deadlineHasSource(d));
      const meta = [];
      if (opts.showCase !== false) meta.push(matterTitle(d.matterId));
      meta.push(CW.sourceText(d));
      if (d.kind === 'Internal deadline') meta.push('Internal target');
      const due = d.dueDate
        ? el('div', { class: 'date-cell' }, el('span', { class: 'date-main', text: CW.fmtDateShort(d.dueDate) }), el('span', { class: 'due-text ' + (st.confirmed ? dueClass(d.dueDate, today) : 'pending'), text: st.confirmed ? CW.dueLabel(d.dueDate, today) : 'Not yet confirmed' }))
        : el('div', { class: 'date-cell' }, el('span', { class: 'date-main muted', text: 'No date' }));
      const actions = [];
      if (!st.confirmed && ready) actions.push(el('button', { type: 'button', class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }));
      actions.push(actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Edit deadline', onClick: function () { openDeadlineForm(d); } }),
        el('button', { class: 'btn small ghost danger', text: 'Delete deadline', onClick: function () { deleteDeadline(d.id); } })
      ], { ariaLabel: 'Deadline actions' }));
      return el('div', { class: 'ledger-row deadline-row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title-line' }, el('span', { class: 'row-title', text: d.title }), statusBadge(d)),
          el('div', { class: 'row-meta', text: meta.join(' · ') })),
        due, el('div', { class: 'row-actions' }, actions));
    }));
  }
  function appointmentList(list, opts) {
    opts = opts || {};
    if (!list.length) return emptyLine(opts.empty || 'No hearings or meetings recorded.');
    const allConflicts = CW.findConflicts(S.appointments);
    const sorted = list.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || ''); });
    return el('div', { class: 'ledger' }, sorted.map(function (a) {
      const conflicts = allConflicts.filter(function (x) { return x.a.id === a.id || x.b.id === a.id; });
      const meta = [];
      if (opts.showCase !== false) meta.push(matterTitle(a.matterId));
      meta.push(a.type);
      if (a.location) meta.push(a.location);
      const conflictText = conflicts.length ? 'Overlaps ' + (conflicts[0].a.id === a.id ? conflicts[0].b.title : conflicts[0].a.title) + (conflicts.length > 1 ? ' and ' + (conflicts.length - 1) + ' more' : '') : '';
      return el('div', { class: 'ledger-row appointment-row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title-line' }, el('span', { class: 'row-title', text: a.title })),
          el('div', { class: 'row-meta' }, meta.join(' · '), conflictText ? el('span', { class: 'conflict-text', text: ' · ' + conflictText }) : null)),
        el('div', { class: 'date-cell' }, el('span', { class: 'date-main', text: CW.fmtDateShort(a.date) }), el('span', { class: 'due-text muted', text: fmtTimeRange(a) })),
        el('div', { class: 'row-actions' }, actionsMenu([
          el('button', { class: 'btn small ghost', text: 'Edit hearing / meeting', onClick: function () { openAppointmentForm(a); } }),
          el('button', { class: 'btn small ghost danger', text: 'Delete hearing / meeting', onClick: function () { deleteAppointment(a.id); } })
        ], { ariaLabel: 'Hearing or meeting actions' })));
    }));
  }
  function receiptList(logs, opts) {
    opts = opts || {};
    if (!logs.length) return emptyLine(opts.empty || 'No receipts recorded.');
    const sorted = logs.slice().sort(function (a, b) { return (b.whenReceived || '').localeCompare(a.whenReceived || ''); });
    return el('div', { class: 'ledger' }, sorted.map(function (s) {
      const n = S.notices.find(function (x) { return x.id === s.noticeId; });
      const meta = [];
      if (opts.showCase !== false) meta.push(matterTitle(s.matterId));
      meta.push(s.sourceDoc ? s.sourceDoc + (s.sourcePage ? ', p. ' + s.sourcePage : '') : 'No source');
      if (n) meta.push(n.subject);
      if (s.note) meta.push(s.note);
      return el('div', { class: 'ledger-row receipt-row' },
        el('div', { class: 'row-main' }, el('div', { class: 'row-title', text: s.how }), el('div', { class: 'row-meta', text: meta.join(' · ') })),
        el('div', { class: 'date-cell' }, el('span', { class: 'date-main', text: CW.fmtDateShort(s.whenReceived) }), el('span', { class: 'due-text muted', text: 'Receipt only' })),
        el('div', { class: 'row-actions' }, actionsMenu([
          el('button', { class: 'btn small ghost', text: 'Edit receipt', onClick: function () { openServiceForm(s); } }),
          el('button', { class: 'btn small ghost danger', text: 'Delete receipt', onClick: function () { deleteService(s.id); } })
        ], { ariaLabel: 'Receipt actions' })));
    }));
  }
  function nextForCase(m) {
    const today = todayISO();
    const items = [];
    S.appointments.forEach(function (a) {
      if (a.matterId === m.id && a.date && a.date >= today) items.push({ date: a.date, start: a.start || '23:59', kind: a.type || 'Hearing' });
    });
    S.deadlines.forEach(function (d) {
      if (d.matterId === m.id && d.dueDate && d.dueDate >= today) items.push({ date: d.dueDate, start: '00:00', kind: CW.deadlineState(d).confirmed ? 'Deadline' : 'Unverified deadline' });
    });
    items.sort(function (a, b) { return a.date.localeCompare(b.date) || a.start.localeCompare(b.start); });
    return items[0] || null;
  }
  /* ---------------- First run ---------------- */
  function renderWelcome(view) {
    view.appendChild(el('div', { class: 'welcome' },
      el('p', { class: 'welcome-kicker', text: 'CaseWatch PH' }),
      el('h1', { text: 'A quiet notebook for your case dates.' }),
      el('p', { class: 'welcome-lede', text: 'Cases, deadlines, hearings, and notices — kept on this computer. Nothing is sent anywhere.' }),
      el('ul', { class: 'welcome-points' },
        el('li', { text: 'Every deadline shows its source and waits for your confirmation.' }),
        el('li', { text: 'No court rule is loaded. The app never computes a date.' })),
      el('div', { class: 'welcome-actions' },
        el('button', { class: 'btn primary', onClick: function () { S.onboarded = true; S.dirtySinceBackup = false; CW.save(true); go('#/dashboard'); render(); toast('Empty notebook ready. Add your first case.'); } }, 'Start with an empty notebook'),
        el('button', { class: 'btn quiet', onClick: function () { S = CW.makeSeed(todayISO()); S.onboarded = true; S.dirtySinceBackup = true; CW.state = S; CW.save(true); go('#/dashboard'); render(); toast('Starter data loaded. Delete it any time in Backup & settings.'); } }, 'Explore with starter data'))));
  }

  function renderDashboard(view) {
    const today = todayISO();
    const stateOf = function (d) { return CW.deadlineState(d); };
    const apptsSorted = S.appointments.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || ''); });
    const confirmedDated = S.deadlines.filter(function (d) { return d.dueDate && stateOf(d).confirmed; });
    const conflicts = CW.findConflicts(S.appointments);

    if (CW.totalRecords(S) === 0) {
      view.appendChild(pageHead({ title: 'Today', sub: 'Your notebook is empty.', actions: [el('button', { class: 'btn primary', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add case')] }));
      view.appendChild(quietState('No cases yet.', 'Add a case, then add its deadlines, hearings, and notices.'));
      return;
    }

    const overdue = confirmedDated.filter(function (d) { return CW.diffDays(d.dueDate, today) < 0; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const dueToday = confirmedDated.filter(function (d) { return d.dueDate === today; });
    const apptsToday = apptsSorted.filter(function (a) { return a.date === today; });
    const todayNodes = [];
    overdue.forEach(function (d) {
      todayNodes.push(agendaRow({ href: '#/matters/' + d.matterId, lead: 'Due', title: d.title, meta: matterTitle(d.matterId) + ' · was due ' + CW.fmtDateShort(d.dueDate), end: CW.dueLabel(d.dueDate, today), endCls: 'overdue' }));
    });
    dueToday.forEach(function (d) {
      todayNodes.push(agendaRow({ href: '#/matters/' + d.matterId, lead: 'Due', title: d.title, meta: matterTitle(d.matterId) + (d.kind === 'Internal deadline' ? ' · Internal target' : ''), end: 'Due today', endCls: 'today' }));
    });
    apptsToday.forEach(function (a) {
      const cs = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
      todayNodes.push(agendaRow({ href: '#/matters/' + a.matterId, lead: fmtTimeRange(a), title: a.title, meta: [a.type, matterTitle(a.matterId), a.location].filter(Boolean).join(' · '), end: cs.length ? 'Overlap' : '', endCls: 'overdue' }));
    });

    const nextNodes = [];
    let nextCount = 0;
    for (let off = 1; off <= 7; off++) {
      const iso = CW.addDays(today, off);
      const entries = [];
      confirmedDated.forEach(function (d) { if (d.dueDate === iso) entries.push({ t: '00:00', kind: 'deadline', item: d }); });
      apptsSorted.forEach(function (a) { if (a.date === iso) entries.push({ t: a.start || '23:59', kind: 'appt', item: a }); });
      if (!entries.length) continue;
      entries.sort(function (x, y) { return x.t.localeCompare(y.t); });
      const rows = [];
      entries.forEach(function (e) {
        nextCount++;
        if (e.kind === 'deadline') {
          const d = e.item;
          rows.push(agendaRow({ href: '#/matters/' + d.matterId, lead: 'Due', title: d.title, meta: matterTitle(d.matterId), end: CW.dueLabel(d.dueDate, today) }));
        } else {
          const a = e.item;
          const cs = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
          rows.push(agendaRow({ href: '#/matters/' + a.matterId, lead: fmtTimeRange(a), title: a.title, meta: [a.type, matterTitle(a.matterId)].join(' · '), end: cs.length ? 'Overlap' : '', endCls: 'overdue' }));
        }
      });
      nextNodes.push(el('div', { class: 'day-group' },
        el('div', { class: 'day-head' }, el('span', { text: CW.fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'short' }) }), el('span', { class: 'day-rel', text: off === 1 ? 'Tomorrow' : 'in ' + off + ' days' })),
        rows));
    }

    const needsList = S.deadlines.map(function (d) { return { d: d, st: stateOf(d) }; })
      .filter(function (x) { return x.st.reasons.length > 0; })
      .sort(function (a, b) { if (a.d.dueDate && b.d.dueDate) return a.d.dueDate.localeCompare(b.d.dueDate); if (a.d.dueDate) return -1; if (b.d.dueDate) return 1; return 0; });
    const needRows = needsList.map(function (x) {
      const d = x.d; const ready = !!(d.dueDate && CW.deadlineHasSource(d));
      const missing = x.st.reasons.filter(function (r) { return r !== 'Needs your confirmation'; });
      return el('div', { class: 'ledger-row queue-row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title', text: d.title }),
          el('div', { class: 'row-meta', text: matterTitle(d.matterId) + ' · ' + (missing.length ? 'Unverified · ' + missing.join(' · ') : 'Ready to confirm') })),
        el('div', { class: 'row-actions' }, el('button', { type: 'button', class: 'btn small ' + (ready ? 'gold' : 'ghost'), text: ready ? 'Confirm' : 'Review', onClick: function () { if (ready) openConfirmDeadline(d.id); else openDeadlineForm(d); } })));
    });

    const newNotices = S.notices.filter(function (n) { return n.isNew; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    const noticeNodes = newNotices.slice(0, 3).map(function (n) { return noticeItem(n); });

    const subParts = [];
    const todayCount = todayNodes.length;
    if (todayCount) subParts.push(todayCount + (todayCount === 1 ? ' item today' : ' items today'));
    if (needsList.length) subParts.push(needsList.length + (needsList.length === 1 ? ' needs confirmation' : ' need confirmation'));
    if (newNotices.length) subParts.push(newNotices.length + (newNotices.length === 1 ? ' new notice' : ' new notices'));
    view.appendChild(pageHead({ title: 'Today', sub: subParts.join(' · '), actions: [
      el('button', { class: 'btn quiet', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add hearing / meeting'),
      el('button', { class: 'btn primary', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline')
    ] }));

    if (!todayNodes.length && !nextCount && !needsList.length && !newNotices.length) {
      view.appendChild(quietState('Nothing needs you today.', 'No deadlines due, no new notices, nothing to confirm.'));
      return;
    }

    const mainKids = [];
    if (todayNodes.length) mainKids.push(sectionBlock({ cls: 'dash-today', title: 'Due and scheduled', count: todayNodes.length, action: linkAction('Calendar', null, '#/calendar'), children: el('div', { class: 'ledger' }, todayNodes) }));
    if (nextNodes.length) mainKids.push(sectionBlock({ cls: 'dash-next', title: 'Next 7 days', count: nextCount, action: linkAction('Calendar', null, '#/calendar'), children: foldRows(nextNodes, 6) }));
    const sideKids = [];
    if (needsList.length) sideKids.push(sectionBlock({ cls: 'dash-needs', title: 'Needs confirmation', count: needsList.length, action: linkAction('Deadlines', null, '#/deadlines'), children: el('div', { class: 'ledger' }, foldRows(needRows, 4)) }));
    if (newNotices.length) sideKids.push(sectionBlock({ cls: 'dash-notices', title: 'New notices', count: newNotices.length, action: newNotices.length > 3 ? linkAction('View all ' + newNotices.length, null, '#/notices') : linkAction('All notices', null, '#/notices'), children: el('div', { class: 'notice-list' }, noticeNodes) }));
    const hasMain = mainKids.length > 0, hasSide = sideKids.length > 0;
    view.appendChild(el('div', { class: 'dash-layout' + (hasMain && hasSide ? '' : ' solo') },
      hasMain ? el('div', { class: 'dash-main' }, mainKids) : null,
      hasSide ? el('div', { class: 'dash-side' }, sideKids) : null));
  }

  /* ---------------- Cases ---------------- */
  function renderMatters(view) {
    const active = S.matters.filter(function (m) { return m.status !== 'closed'; }).length;
    view.appendChild(pageHead({ title: 'Cases', sub: S.matters.length ? S.matters.length + (S.matters.length === 1 ? ' case · ' : ' cases · ') + active + ' active' : '', actions: [el('button', { class: 'btn primary', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add case')] }));
    if (!S.matters.length) { view.appendChild(quietState('No cases yet.', 'Add a case to track its deadlines, hearings, and notices.')); return; }
    view.appendChild(el('div', { class: 'case-ledger' }, S.matters.map(function (m) {
      const next = nextForCase(m);
      const courtLine = [m.courtType, m.courtName && m.courtName !== m.courtType ? m.courtName : ''].filter(Boolean).join(' · ');
      return el('a', { class: 'case-row', href: '#/matters/' + m.id },
        el('span', { class: 'case-row-main' },
          el('span', { class: 'case-row-title', text: m.title }),
          el('span', { class: 'row-meta', text: [courtLine, m.caseNo].filter(Boolean).join(' · ') || 'Court not recorded' })),
        el('span', { class: 'case-next' }, el('span', { class: 'meta-label', text: 'Next' }), el('span', { class: 'case-next-value', text: next ? next.kind + ' · ' + CW.fmtDateShort(next.date) : 'No upcoming dates' })),
        el('span', { class: 'case-status' + (m.status === 'closed' ? ' closed' : ''), text: m.status === 'closed' ? 'Closed' : 'Active' }),
        el('span', { class: 'case-arrow', 'aria-hidden': 'true' }, CW.icon('chevR', 15)));
    })));
  }
  function matterDeadlineSection(m) {
    const list = S.deadlines.filter(function (d) { return d.matterId === m.id; });
    const sorted = list.filter(function (d) { return CW.deadlineState(d).reasons.length > 0; }).concat(list.filter(function (d) { return CW.deadlineState(d).reasons.length === 0; }));
    return deadlineList(sorted, { showCase: false, empty: 'No deadlines for this case yet.' });
  }
  function draftClientUpdate(m) {
    const today = todayISO();
    const ds = S.deadlines.filter(function (d) { return d.matterId === m.id && d.dueDate && CW.diffDays(d.dueDate, today) >= -1; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const appts = S.appointments.filter(function (a) { return a.matterId === m.id && a.date >= today; }).sort(function (a, b) { return a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''); });
    const L = [];
    L.push('Subject: Case update - ' + m.title + ' (DRAFT - NOT SENT)');
    L.push('');
    L.push('Dear [Client name],');
    L.push('');
    L.push('Here is a short update on ' + m.title + (m.caseNo ? ' (' + m.caseNo + ')' : '') + '.');
    L.push('Current status: ' + (m.summary || '[Write a short status]'));
    L.push('');
    L.push('Upcoming confirmed dates:');
    const conf = ds.filter(function (d) { return CW.deadlineState(d).confirmed; });
    if (conf.length) conf.forEach(function (d) { L.push('- ' + CW.fmtDateShort(d.dueDate) + ': ' + d.title + ' (source: ' + CW.sourceText(d) + ')'); });
    else L.push('- None confirmed yet.');
    const apptLines = appts.map(function (a) { return '- ' + CW.fmtDateShort(a.date) + (a.start ? ', ' + a.start + (a.end ? '-' + a.end : '') : '') + ': ' + a.type + ' - ' + a.title + (a.location ? ' at ' + a.location : ''); });
    if (apptLines.length) { L.push(''); L.push('Hearings and appointments:'); apptLines.forEach(function (x) { L.push(x); }); }
    const pending = ds.filter(function (d) { return !CW.deadlineState(d).confirmed; });
    if (pending.length) {
      L.push('');
      L.push('Dates still being checked (not yet confirmed):');
      pending.forEach(function (d) { L.push('- ' + d.title + ': ' + (d.dueDate ? 'date entered ' + CW.fmtDateShort(d.dueDate) + ', still to be confirmed' : 'date not yet set')); });
    }
    L.push('');
    L.push('Next step: [Write the next step for the client]');
    L.push('');
    L.push('Regards,');
    L.push('[Lawyer name]');
    L.push('[Law office]');
    return L.join('\n');
  }
  function nextHearingFor(m) {
    const today = todayISO();
    const list = S.appointments.filter(function (a) { return a.matterId === m.id && a.type === 'Hearing' && a.date && a.date >= today; })
      .sort(function (a, b) { return a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''); });
    return list[0] || null;
  }
  function nextDeadlineFor(m) {
    const list = S.deadlines.filter(function (d) { return d.matterId === m.id && d.dueDate; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    return list[0] || null;
  }
  function renderMatterDetail(view, id) {
    const m = matterById(id);
    if (!m) { notFound(view, 'Case not found', 'This case does not exist in the current records.'); return; }
    const nh = nextHearingFor(m);
    const nd = nextDeadlineFor(m);
    const courtLine = [m.courtType, m.courtName && m.courtName !== m.courtType ? m.courtName : ''].filter(Boolean).join(' · ');
    const sub = [courtLine, m.caseNo || 'No case number', m.status === 'closed' ? 'Closed' : 'Active'].filter(Boolean).join(' · ');
    const back = el('a', { class: 'back-link', href: '#/matters' }, CW.icon('chevL', 14), el('span', { text: 'Cases' }));
    view.appendChild(pageHead({ title: m.title, sub: sub, back: back, actions: [
      el('button', { class: 'btn primary', type: 'button', onClick: function () { openDeadlineForm(null, { matterId: m.id }); } }, CW.icon('plus', 15), 'Add deadline'),
      actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Add status note', onClick: function () { openStatusNote(m.id); } }),
        el('button', { class: 'btn small ghost', text: 'Edit case', onClick: function () { openMatterForm(m); } })
      ], { label: 'More' })
    ] }));

    const briefCell = function (label, value, metaNodes) {
      return el('div', { class: 'brief-item' },
        el('span', { class: 'brief-label', text: label }),
        el('span', { class: 'brief-value', text: value }),
        metaNodes ? el('span', { class: 'brief-meta' }, metaNodes) : null);
    };
    const ndSub = nd ? [nd.title + ' · ', el('span', { class: CW.deadlineState(nd).confirmed ? 'ok-text' : 'warn-text', text: CW.deadlineState(nd).confirmed ? 'Confirmed' : 'Unverified' })] : null;
    view.appendChild(el('div', { class: 'case-brief' },
      briefCell('Next hearing', nh ? CW.fmtDate(nh.date) + (nh.start ? ', ' + nh.start : '') : 'None set', nh ? [nh.title + (nh.location ? ' · ' + nh.location : '')] : null),
      briefCell('Next deadline', nd ? CW.fmtDate(nd.dueDate) : 'None set', ndSub)));

    view.appendChild(el('details', { class: 'fold case-details' },
      el('summary', { text: 'Case details' }),
      el('div', { class: 'fold-body' },
        el('dl', { class: 'kv details-kv' },
          el('dt', { text: 'Court · docket' }), el('dd', { text: [m.courtName || 'Court not recorded', m.caseNo].filter(Boolean).join(' · ') }),
          el('dt', { text: 'Parties' }), el('dd', { text: m.parties || '—' }),
          el('dt', { text: 'Client' }), el('dd', { text: m.client || '—' }),
          el('dt', { text: 'Other side' }), el('dd', { text: m.opposing || '—' }),
          el('dt', { text: 'Summary' }), el('dd', { text: m.summary || '—' })))));

    const body = el('div', { class: 'case-sections' });
    const dsList = S.deadlines.filter(function (d) { return d.matterId === m.id; });
    body.appendChild(sectionBlock({ title: 'Deadlines', count: dsList.length || null, action: linkAction('Add', function () { openDeadlineForm(null, { matterId: m.id }); }), children: matterDeadlineSection(m) }));
    const appts = S.appointments.filter(function (a) { return a.matterId === m.id; });
    body.appendChild(sectionBlock({ title: 'Hearings & meetings', count: appts.length || null, action: linkAction('Add', function () { openAppointmentForm(null, { matterId: m.id }); }), children: appointmentList(appts, { showCase: false, empty: 'No hearings or meetings for this case yet.' }) }));
    const notices = S.notices.filter(function (n) { return n.matterId === m.id; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    body.appendChild(sectionBlock({ title: 'Notices', count: notices.length || null, action: linkAction('Add', function () { openNoticeForm(null, { matterId: m.id }); }), children: notices.length ? el('div', { class: 'notice-list' }, notices.map(function (n) { return noticeItem(n, { showCase: false, hideOpenCase: true }); })) : emptyLine('No notices for this case yet.') }));
    const logs = S.serviceLogs.filter(function (s) { return s.matterId === m.id; });
    body.appendChild(sectionBlock({ title: 'Receipts', count: logs.length || null, note: logs.length ? 'Receipt only. Period start stays unverified.' : null, action: linkAction('Add', function () { openServiceForm(null, { matterId: m.id }); }), children: receiptList(logs, { showCase: false, empty: 'No receipts for this case yet.' }) }));
    view.appendChild(body);

    const draftText = draftClientUpdate(m);
    const draftArea = el('textarea', { class: 'draft-area', readonly: true, 'aria-label': 'Client update draft' });
    draftArea.value = draftText;
    const draftBlock = el('div', { class: 'tool-block' },
      el('div', { class: 'row' }, el('h3', { text: 'Client update draft' }), badge('Draft · not sent', 'draft')),
      el('div', { class: 'draft-box mt-12' }, draftArea),
      el('div', { class: 'row mt-12' },
        el('button', { class: 'btn primary small', type: 'button', onClick: function () { CW.copyText(draftArea.value).then(function () { toast('Draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy draft')));

    const checklist = Array.isArray(m.checklist) ? m.checklist : (m.checklist = CW.defaultChecklist());
    const checkList = el('ul', { class: 'checklist' });
    checklist.forEach(function (item) {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = !!item.done;
      cb.addEventListener('change', function () { item.done = cb.checked; CW.save(true); render(); });
      checkList.appendChild(el('li', { class: item.done ? 'done' : '' }, cb, el('span', { class: 'check-label', text: item.label })));
    });
    const newItem = el('input', { type: 'text', class: 'inline-input', placeholder: 'Add your own checklist item', 'aria-label': 'New checklist item' });
    function addItem() {
      const t = newItem.value.trim();
      if (!t) { toast('Write the checklist item first.', 'warn'); return; }
      checklist.push({ id: CW.uid('chk'), label: t, done: false });
      logHistory(m.id, 'Checklist item added: ' + t);
      commit('Checklist item added.');
    }
    newItem.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addItem(); } });
    const checkBlock = el('div', { class: 'tool-block' },
      el('div', { class: 'row' }, el('h3', { text: 'Filing checklist' }), el('span', { class: 'small muted', text: checklist.filter(function (i) { return i.done; }).length + ' of ' + checklist.length + ' done' })),
      el('div', { class: 'mt-8' }, checkList),
      el('div', { class: 'row mt-8' }, newItem, el('button', { class: 'btn quiet', type: 'button', onClick: addItem, text: 'Add item' })));

    view.appendChild(el('details', { class: 'fold fold-block' },
      el('summary', { text: 'More tools' }),
      el('div', { class: 'fold-body stack' }, draftBlock, checkBlock)));

    const hist = (m.history || []).slice().sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });
    view.appendChild(el('details', { class: 'fold fold-block' },
      el('summary', { text: 'History (' + hist.length + ')' }),
      el('div', { class: 'fold-body' },
        hist.length ? el('ul', { class: 'history-list' }, hist.map(function (h) { return el('li', null, el('span', { class: 'when', text: CW.fmtDateTime(h.at) }), el('span', { text: h.text })); })) : emptyLine('No history yet.'))));
  }

  /* ---------------- Calendar ---------------- */
  function itemsOnDate(iso) {
    const out = [];
    S.deadlines.forEach(function (d) { if (d.dueDate === iso) out.push({ kind: 'deadline', item: d }); });
    S.appointments.forEach(function (a) { if (a.date === iso) out.push({ kind: 'appt', item: a }); });
    return out;
  }
  function calendarHeader(view, mode, sub, extra) {
    view.appendChild(pageHead({ title: 'Calendar', sub: sub, actions: [
      el('button', { class: 'btn primary', type: 'button', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add hearing / meeting'),
      actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Add deadline', onClick: function () { openDeadlineForm(); } }),
        el('button', { class: 'btn small ghost', text: 'Download .ics', onClick: downloadICS })
      ], { ariaLabel: 'Calendar actions' })
    ] }));
    view.appendChild(el('div', { class: 'calendar-bar' },
      el('div', { class: 'segmented', role: 'group', 'aria-label': 'Calendar view' },
        el('button', { class: 'seg-btn' + (mode === 'agenda' ? ' active' : ''), type: 'button', 'aria-pressed': mode === 'agenda' ? 'true' : 'false', text: 'Next 14 days', onClick: function () { ui.cal.mode = 'agenda'; render(); } }),
        el('button', { class: 'seg-btn' + (mode === 'month' ? ' active' : ''), type: 'button', 'aria-pressed': mode === 'month' ? 'true' : 'false', text: 'Month', onClick: function () { ui.cal.mode = 'month'; render(); } })),
      extra || null));
  }
  function conflictStrip(conflicts) {
    if (!conflicts.length) return null;
    return el('div', { class: 'notice-strip warn' },
      el('strong', { text: conflicts.length === 1 ? 'Schedule overlap' : 'Schedule overlaps' }),
      el('span', { text: ' · ' + conflicts.map(function (c) { return CW.fmtDateShort(c.a.date) + ': ' + c.a.title + ' (' + c.a.start + '–' + c.a.end + ') overlaps ' + c.b.title + ' (' + c.b.start + '–' + c.b.end + ')'; }).join(' · ') }));
  }
  function calendarEntryRow(e, allConflicts) {
    if (e.kind === 'deadline') {
      const d = e.item; const st = CW.deadlineState(d);
      const ready = !!(d.dueDate && CW.deadlineHasSource(d));
      const acts = [];
      if (!st.confirmed && ready) acts.push(el('button', { class: 'btn small gold', type: 'button', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }));
      acts.push(actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Edit deadline', onClick: function () { openDeadlineForm(d); } }),
        el('button', { class: 'btn small ghost danger', text: 'Delete deadline', onClick: function () { deleteDeadline(d.id); } })
      ], { ariaLabel: 'Deadline actions' }));
      return el('div', { class: 'ledger-row agenda-row deadline-row' },
        el('span', { class: 'row-lead', text: 'Due' }),
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title-line' }, el('span', { class: 'row-title', text: d.title }), statusBadge(d)),
          el('div', { class: 'row-meta', text: matterTitle(d.matterId) + ' · ' + CW.sourceText(d) })),
        el('div', { class: 'row-actions' }, acts));
    }
    const a = e.item;
    const cs = allConflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
    const other = cs.length ? (cs[0].a.id === a.id ? cs[0].b : cs[0].a) : null;
    return el('div', { class: 'ledger-row agenda-row appointment-row' },
      el('span', { class: 'row-lead', text: fmtTimeRange(a) }),
      el('div', { class: 'row-main' },
        el('div', { class: 'row-title-line' }, el('span', { class: 'row-title', text: a.title })),
        el('div', { class: 'row-meta' }, [a.type, matterTitle(a.matterId), a.location].filter(Boolean).join(' · '), cs.length ? el('span', { class: 'conflict-text', text: ' · Overlaps ' + other.title + (cs.length > 1 ? ' and ' + (cs.length - 1) + ' more' : '') }) : null)),
      el('div', { class: 'row-actions' }, actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Edit hearing / meeting', onClick: function () { openAppointmentForm(a); } }),
        el('button', { class: 'btn small ghost danger', text: 'Delete hearing / meeting', onClick: function () { deleteAppointment(a.id); } })
      ], { ariaLabel: 'Hearing or meeting actions' })));
  }
  function renderCalendarAgenda(view) {
    const today = todayISO();
    const end = CW.addDays(today, 13);
    const conflictsAll = CW.findConflicts(S.appointments);
    const conflicts = conflictsAll.filter(function (c) { return c.a.date >= today && c.a.date <= end; });
    const appts = S.appointments.filter(function (a) { return a.date >= today && a.date <= end; });
    const dls = S.deadlines.filter(function (d) { return d.dueDate >= today && d.dueDate <= end; });
    const undated = S.deadlines.filter(function (d) { return !d.dueDate; });

    calendarHeader(view, 'agenda', 'Next 14 days · from ' + CW.fmtDateShort(today));
    const agendaStrip = conflictStrip(conflicts);
    if (agendaStrip) view.appendChild(agendaStrip);

    const groups = [];
    for (let off = 0; off <= 13; off++) {
      const iso = CW.addDays(today, off);
      const entries = [];
      dls.forEach(function (d) { if (d.dueDate === iso) entries.push({ t: '00:00', kind: 'deadline', item: d }); });
      appts.forEach(function (a) { if (a.date === iso) entries.push({ t: a.start || '23:59', kind: 'appt', item: a }); });
      if (!entries.length) continue;
      entries.sort(function (x, y) { return x.t.localeCompare(y.t); });
      const rel = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : 'in ' + off + ' days';
      groups.push(el('div', { class: 'day-group' },
        el('div', { class: 'day-head' }, el('span', { text: CW.fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'short' }) }), el('span', { class: 'day-rel', text: rel })),
        el('div', { class: 'ledger' }, entries.map(function (e) { return calendarEntryRow(e, conflictsAll); }))));
    }
    if (groups.length) view.appendChild(el('div', { class: 'agenda-list' }, groups));
    else view.appendChild(quietState('Nothing scheduled in the next 14 days.', 'Add a hearing, meeting, or deadline.'));

    if (undated.length) {
      view.appendChild(el('div', { class: 'notice-strip warn mt-16' },
        el('strong', { text: undated.length + (undated.length === 1 ? ' deadline has' : ' deadlines have') + ' no date yet.' }),
        el('span', { text: ' ' }), linkAction('Open the list', function () { ui.deadlineFilter = 'nodate'; go('#/deadlines'); })));
    }
    view.appendChild(remindersSection());
  }
  function renderCalendar(view) {
    const today = todayISO();
    if ((ui.cal.mode || 'agenda') === 'agenda') { renderCalendarAgenda(view); return; }
    const y = ui.cal.y, m = ui.cal.m;
    const ym = y + '-' + pad2(m + 1);
    const monthLabel = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m, 1)));
    function shiftMonth(delta) {
      let mm = ui.cal.m + delta, yy = ui.cal.y;
      if (mm < 0) { mm = 11; yy--; }
      if (mm > 11) { mm = 0; yy++; }
      ui.cal = { y: yy, m: mm, day: null, mode: 'month' };
      render();
    }
    const monthNav = el('div', { class: 'month-nav' },
      el('button', { class: 'btn quiet small icon-only', type: 'button', 'aria-label': 'Previous month', title: 'Previous month', onClick: function () { shiftMonth(-1); } }, CW.icon('chevL', 15)),
      el('span', { class: 'cal-month', text: monthLabel }),
      el('button', { class: 'btn quiet small icon-only', type: 'button', 'aria-label': 'Next month', title: 'Next month', onClick: function () { shiftMonth(1); } }, CW.icon('chevR', 15)),
      el('button', { class: 'btn quiet small', type: 'button', text: 'Today', onClick: function () { ui.cal = { y: parseInt(today.slice(0, 4), 10), m: parseInt(today.slice(5, 7), 10) - 1, day: today, mode: 'month' }; render(); } }));

    calendarHeader(view, 'month', '', monthNav);
    const conflictsAll = CW.findConflicts(S.appointments);
    const monthConflicts = conflictsAll.filter(function (c) { return (c.a.date || '').slice(0, 7) === ym; });
    const monthStrip = conflictStrip(monthConflicts);
    if (monthStrip) view.appendChild(monthStrip);

    const conflictIds = {};
    conflictsAll.forEach(function (c) { conflictIds[c.a.id] = true; conflictIds[c.b.id] = true; });
    const grid = el('div', { class: 'cal-grid' });
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach(function (d) { grid.appendChild(el('div', { class: 'cal-dow', text: d })); });
    const firstDow = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const total = Math.ceil((firstDow + daysInMonth) / 7) * 7;
    for (let i = 0; i < total; i++) {
      const dayNum = i - firstDow + 1;
      if (dayNum < 1 || dayNum > daysInMonth) { grid.appendChild(el('div', { class: 'cal-cell other' })); continue; }
      const iso = y + '-' + pad2(m + 1) + '-' + pad2(dayNum);
      const cell = el('div', { class: 'cal-cell' + (iso === today ? ' today' : '') + (ui.cal.day === iso ? ' selected' : '') });
      cell.appendChild(el('button', { class: 'cal-daynum', type: 'button', title: 'Show items on ' + CW.fmtDateShort(iso), 'aria-label': 'Show items on ' + CW.fmtDate(iso), onClick: function () { ui.cal.day = iso; render(); } }, el('span', { text: String(dayNum) }), iso === today ? el('span', { class: 'today-tag', text: 'Today' }) : null));
      const dayItems = itemsOnDate(iso);
      if (dayItems.length) cell.appendChild(el('span', { class: 'cal-dot', 'aria-hidden': 'true' }));
      dayItems.forEach(function (entry) {
        if (entry.kind === 'deadline') {
          const d = entry.item; const st = CW.deadlineState(d);
          const tip = (st.confirmed ? 'Confirmed deadline: ' : 'Unverified deadline: ') + d.title;
          cell.appendChild(el('a', { class: 'cal-chip ' + (st.confirmed ? 'deadline' : 'unverified') + (conflictIds[d.id] ? ' conflict' : ''), href: '#/matters/' + d.matterId, title: tip, text: d.title }));
        } else {
          const a = entry.item;
          const slug = a.type === 'Hearing' ? 'hearing' : a.type === 'Client meeting' ? 'meeting' : a.type === 'Internal deadline' ? 'internal' : 'task';
          const label = (a.start ? a.start + ' ' : '') + a.title;
          cell.appendChild(el('a', { class: 'cal-chip ' + slug + (conflictIds[a.id] ? ' conflict' : ''), href: '#/matters/' + a.matterId, title: a.type + ': ' + label, text: label }));
        }
      });
      grid.appendChild(cell);
    }
    view.appendChild(el('div', { class: 'cal-frame' },
      grid,
      el('div', { class: 'cal-legend' },
        el('span', null, el('span', { class: 'dot deadline' }), 'Confirmed deadline'),
        el('span', null, el('span', { class: 'dot unverified' }), 'Unverified deadline'),
        el('span', null, el('span', { class: 'dot hearing' }), 'Hearing'),
        el('span', null, el('span', { class: 'dot meeting' }), 'Client meeting'),
        el('span', null, el('span', { class: 'dot task' }), 'Task'),
        el('span', null, el('span', { class: 'dot internal' }), 'Internal target'))));

    if (ui.cal.day) {
      const day = ui.cal.day;
      const entries = itemsOnDate(day);
      view.appendChild(sectionBlock({ title: 'Items on ' + CW.fmtDate(day), count: entries.length || null, action: linkAction('Add', function () { openAppointmentForm(null, { date: day }); }),
        children: entries.length ? el('div', { class: 'ledger' }, entries.map(function (entry) { return calendarEntryRow(entry, conflictsAll); })) : emptyLine('No items on this day.') }));
    }
  }
  function stConfirmedDeadlineNote() { return null; }

  /* ---------------- Deadlines + rule checker ---------------- */
  function findRule(id) { return S.ruleTemplates.find(function (r) { return r.id === id; }) || S.customRules.find(function (r) { return r.id === id; }) || null; }
  function runCheckerPreview() {
    const rule = findRule(ui.checker.ruleId);
    if (!rule) { ui.checker.result = { kind: 'error', msg: 'Choose a rule first.' }; render(); return; }
    if (rule.sample || rule.periodDays === null || rule.periodDays === undefined) {
      ui.checker.result = { kind: 'blocked', msg: 'This placeholder rule has no period loaded. No date is computed. Add your own rule after you check an official source.' };
      render(); return;
    }
    if (!ui.checker.start) { ui.checker.result = { kind: 'error', msg: 'Enter the start date (for example, the date of receipt).' }; render(); return; }
    ui.checker.result = { kind: 'preview', ruleId: rule.id, ruleName: rule.name, periodDays: rule.periodDays, start: ui.checker.start, date: CW.addDays(ui.checker.start, rule.periodDays), source: rule.source, verified: !!rule.verifiedByLawyer };
    render();
  }
  function openCustomRuleForm() {
    openForm({
      title: 'Add your own rule',
      intro: 'Add a rule only after you check it against an official source.',
      submitLabel: 'Add rule',
      fields: [
        { name: 'name', label: 'Rule name', type: 'text', required: true, placeholder: 'Example: Rule 37, Section 1' },
        { name: 'periodDays', label: 'Number of days', type: 'number', required: true, min: 1, max: 365, hint: 'Calendar days added to the start date.' },
        { name: 'startEvent', label: 'What the period starts from', type: 'text', placeholder: 'Example: receipt of the order' },
        { name: 'source', label: 'Official source', type: 'text', required: true, placeholder: 'Title, section, URL, or file name' },
        { name: 'verified', label: 'I checked this period against an official source myself.', type: 'checkbox', value: false }
      ],
      validate: function (v) {
        if (!v.name.trim()) return 'Rule name is required.';
        const n = Number(v.periodDays);
        if (!Number.isInteger(n) || n < 1 || n > 365) return 'Number of days must be a whole number from 1 to 365.';
        if (!v.source.trim()) return 'Write the source of the rule.';
        return null;
      },
      onSubmit: function (v) {
        const r = { id: CW.uid('rule'), sample: false, name: v.name.trim(), periodDays: Number(v.periodDays), counting: 'calendar days', startEvent: v.startEvent.trim(), source: v.source.trim(), verifiedByLawyer: !!v.verified, status: 'UNVERIFIED' };
        S.customRules.push(r);
        ui.checker.ruleId = r.id;
        commit('Rule added by the lawyer. The preview is still a draft until you confirm each deadline.');
      }
    });
  }
  function deleteCustomRule(id) {
    const r = findRule(id);
    if (!r) return;
    openConfirm('Delete this rule?', 'This removes "' + r.name + '" from your rules. Deadlines already created keep their text. This cannot be undone.', 'Delete', function () {
      S.customRules = S.customRules.filter(function (x) { return x.id !== id; });
      if (ui.checker.ruleId === id) { ui.checker.ruleId = ''; ui.checker.result = null; }
      commit('Rule removed.');
    }, true);
  }
  function renderDeadlines(view) {
    const withState = S.deadlines.map(function (d) { return { d: d, st: CW.deadlineState(d) }; });
    const counts = {
      all: withState.length,
      needs: withState.filter(function (x) { return x.st.reasons.length > 0; }).length,
      confirmed: withState.filter(function (x) { return x.st.confirmed; }).length,
      nodate: withState.filter(function (x) { return !x.d.dueDate; }).length
    };
    const filters = [
      { id: 'all', label: 'All', n: counts.all }, { id: 'needs', label: 'Needs you', n: counts.needs },
      { id: 'confirmed', label: 'Confirmed', n: counts.confirmed }, { id: 'nodate', label: 'No date yet', n: counts.nodate }
    ];
    const activeFilter = ['all', 'needs', 'confirmed', 'nodate'].indexOf(ui.deadlineFilter) !== -1 ? ui.deadlineFilter : 'all';
    const sub = counts.all + (counts.all === 1 ? ' deadline' : ' deadlines') + ' · ' + counts.needs + (counts.needs === 1 ? ' needs confirmation' : ' need confirmation') + ' · ' + counts.confirmed + ' confirmed';
    view.appendChild(pageHead({ title: 'Deadlines', sub: sub, actions: [el('button', { class: 'btn primary', type: 'button', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline')] }));
    view.appendChild(el('div', { class: 'segmented filter-row', role: 'group', 'aria-label': 'Filter deadlines' }, filters.map(function (f) {
      return el('button', { class: 'seg-btn' + (activeFilter === f.id ? ' active' : ''), type: 'button', 'aria-pressed': activeFilter === f.id ? 'true' : 'false', onClick: function () { ui.deadlineFilter = f.id; render(); } }, el('span', { text: f.label }), el('span', { class: 'seg-count', text: String(f.n) }));
    })));

    let list = withState.filter(function (x) {
      if (activeFilter === 'needs') return x.st.reasons.length > 0;
      if (activeFilter === 'confirmed') return x.st.confirmed;
      if (activeFilter === 'nodate') return !x.d.dueDate;
      return true;
    }).map(function (x) { return x.d; });
    list = list.slice().sort(function (a, b) {
      const ac = CW.deadlineState(a).confirmed ? 1 : 0, bc = CW.deadlineState(b).confirmed ? 1 : 0;
      if (ac !== bc) return ac - bc;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1; if (b.dueDate) return 1; return 0;
    });
    view.appendChild(deadlineList(list, { showCase: true, empty: 'No deadlines match this filter.' }));
  }

  /* ---------------- Notices ---------------- */
  function renderNotices(view) {
    const unread = S.notices.filter(function (n) { return n.isNew; }).length;
    const sub = S.notices.length ? S.notices.length + (S.notices.length === 1 ? ' notice' : ' notices') + ' · ' + unread + ' new' : '';
    view.appendChild(pageHead({ title: 'Notices', sub: sub, actions: [el('button', { class: 'btn primary', type: 'button', onClick: function () { openNoticeForm(); } }, CW.icon('plus', 15), 'Add notice')] }));
    const list = S.notices.slice().sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    if (!list.length) view.appendChild(emptyLine('No notices recorded yet.'));
    else view.appendChild(el('div', { class: 'notice-list notices-page' }, list.map(function (n) { return noticeItem(n); })));

    const logs = S.serviceLogs.slice();
    view.appendChild(sectionBlock({ title: 'Receipts', count: logs.length || null, note: logs.length ? 'Receipt only. Period start stays unverified.' : null,
      action: linkAction('Add', function () { openServiceForm(); }),
      children: receiptList(logs, { showCase: true, empty: 'No receipts yet.' }) }));
  }

  /* ---------------- Documents ---------------- */
  function findingsList(findings, opts) {
    opts = opts || {};
    if (!findings.length) return emptyLine('No date, party, or deadline wording found.');
    const items = findings.map(function (f) {
      const typeLabel = f.type === 'date' ? 'Date' : f.type === 'party' ? 'Party / case line' : 'Deadline wording';
      const fMeta = el('div', { class: 'f-meta' }, el('span', { class: 'finding-type ' + f.type, text: typeLabel }), el('span', { class: 'date-small', text: (f.page !== null && f.page !== undefined ? 'p. ' + f.page : 'page unknown') + ' · line ' + f.lineNo }));
      const text = String(f.text || '').trim();
      const ctx = String(f.context || '').trim();
      const showCtx = ctx && !(f.type === 'date' && ctx === text);
      const row = el('li', { class: 'finding' }, el('div', { class: 'f-main' }, fMeta, f.type === 'date' ? el('div', { class: 'cell-title', text: f.text }) : null, showCtx ? el('div', { class: 'f-context', text: f.context }) : null));
      if (opts.actions && f.type === 'date') {
        const iso = CW.parseLooseDate(f.text);
        row.appendChild(el('div', { class: 'f-action' }, el('button', { class: 'btn small quiet', disabled: !iso, title: iso ? 'Create an Unverified deadline from this date' : 'Could not read this date. Enter it by hand.', text: 'Use as due date', onClick: function () {
          if (!iso) return;
          const prev = opts.getDoc ? opts.getDoc() : null;
          openDeadlineForm(null, { title: '', dueDate: iso, sourceType: 'document', sourceDoc: (prev && prev.name) || 'Imported text file', sourcePage: (f.page !== null && f.page !== undefined) ? String(f.page) : '', reminders: [7, 3, 1, 0] });
        } })));
      }
      return row;
    });
    if (items.length <= 5) return el('ul', { class: 'findings-list' }, items);
    return el('div', { class: 'findings-wrap' },
      el('ul', { class: 'findings-list' }, items.slice(0, 5)),
      el('details', { class: 'more-fold' },
        el('summary', { text: 'Show all ' + items.length + ' findings' }),
        el('ul', { class: 'findings-list' }, items.slice(5))));
  }
  function handleDocFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/\.(txt|md)$/i.test(f.name)) { ui.docPreview = { error: 'Only .txt and .md text files are supported in this prototype.' }; render(); return; }
    if (f.size > 200 * 1024) { ui.docPreview = { error: 'File is too large. The limit is 200 KB of text.' }; render(); return; }
    const reader = new FileReader();
    reader.onload = function () {
      try { ui.docPreview = { name: f.name, size: f.size, parsed: CW.parseDocument(String(reader.result || '')) }; }
      catch (err) { ui.docPreview = { error: 'Could not read the file as text.' }; }
      render();
    };
    reader.onerror = function () { ui.docPreview = { error: 'Could not read the file.' }; render(); };
    reader.readAsText(f);
  }
  function saveDocPreview() {
    const p = ui.docPreview;
    if (!p || !p.parsed) return;
    S.documents.unshift({ id: CW.uid('doc'), sample: false, name: p.name, importedAt: nowIso(), pages: p.parsed.pages, hasPageMarkers: p.parsed.hasPageMarkers, charCount: p.parsed.charCount, excerpt: p.parsed.excerpt, truncated: p.parsed.truncated, findings: p.parsed.findings, note: 'Imported by the lawyer from a chosen file.' });
    ui.docPreview = null;
    commit('Document saved.');
  }
  function renderDocuments(view) {
    const fileInput = el('input', { type: 'file', id: 'doc-file', accept: '.txt,.md,text/plain', hidden: true });
    fileInput.addEventListener('change', handleDocFile);
    const importBtn = el('button', { type: 'button', class: 'btn primary', onClick: function () { fileInput.click(); } }, CW.icon('upload', 15), 'Import text file');
    view.appendChild(pageHead({ title: 'Documents', sub: 'Read .txt and .md files in this browser. Nothing is uploaded. Limit 200 KB.', actions: [importBtn, fileInput] }));

    if (ui.docPreview) {
      if (ui.docPreview.error) {
        view.appendChild(el('div', { class: 'notice-strip danger' }, ui.docPreview.error));
      } else {
        const p = ui.docPreview;
        const parsed = p.parsed;
        view.appendChild(sectionBlock({ title: 'Preview · ' + p.name, note: CW.fmtBytes(p.size) + ' · ' + parsed.charCount + ' characters',
          children: el('div', { class: 'stack' },
            el('div', { class: 'badge-row' },
              parsed.hasPageMarkers ? badge(parsed.pages + (parsed.pages === 1 ? ' page' : ' pages') + ' from page markers', 'confirmed') : badge('No page markers · pages unknown', 'unverified'),
              badge(parsed.findings.length + (parsed.findings.length === 1 ? ' finding' : ' findings'), 'info'),
              parsed.truncated ? badge('Excerpt cut at 4,000 characters', 'neutral') : null),
            el('div', { class: 'notice-strip warn', text: 'Preview only. Nothing is saved yet.' }),
            el('div', null, harnessFindings(parsed, p)),
            el('div', { class: 'row' },
              el('button', { type: 'button', class: 'btn primary', onClick: saveDocPreview }, 'Save document to record'),
              el('button', { type: 'button', class: 'btn quiet', text: 'Discard preview', onClick: function () { ui.docPreview = null; render(); } })))}));
      }
    }

    view.appendChild(sectionBlock({ title: 'Saved documents', count: S.documents.length || null,
      children: S.documents.length ? el('div', { class: 'doc-list' }, S.documents.map(function (doc) {
        const body = el('div', { class: 'doc-body stack' },
          el('div', { class: 'badge-row' },
            badge(doc.hasPageMarkers ? (doc.pages + (doc.pages === 1 ? ' page' : ' pages') + ' from page markers') : 'No page markers · pages unknown', doc.hasPageMarkers ? 'confirmed' : 'unverified'),
            badge(doc.findings.length + (doc.findings.length === 1 ? ' finding' : ' findings'), 'info'),
            doc.truncated ? badge('Excerpt cut at 4,000 characters', 'neutral') : null),
          doc.note ? el('p', { class: 'small muted', text: doc.note }) : null,
          el('div', null, findingsList(doc.findings, {})),
          el('details', { class: 'more-fold' }, el('summary', { text: 'Saved excerpt (first 4,000 characters)' }), el('pre', { class: 'code-block', text: doc.excerpt })));
        return el('details', { class: 'doc-row' },
          el('summary', null,
            el('span', { class: 'doc-name' }, CW.icon('doc', 16), el('span', { text: doc.name })),
            el('span', { class: 'row-meta', text: 'Imported ' + CW.fmtDateTime(doc.importedAt) + ' · ' + doc.findings.length + (doc.findings.length === 1 ? ' finding' : ' findings') })),
          body);
      })) : emptyLine('No documents saved yet.') }));
  }
  function harnessFindings(parsed, p) {
    return findingsList(parsed.findings, { actions: true, getDoc: function () { return { name: p.name }; } });
  }

  /* ---------------- Reminders ---------------- */
  function buildReminderEntries(state, today, horizon) {
    const out = [];
    const matterOk = function (id) { return !!state.matters.find(function (m) { return m.id === id; }); };
    (state.deadlines || []).forEach(function (d) {
      if (!CW.deadlineState(d).confirmed || !d.dueDate) return;
      (d.reminders || []).forEach(function (off) {
        const rdate = CW.addDays(d.dueDate, -off);
        const diff = CW.diffDays(rdate, today);
        if (diff >= 0 && diff <= horizon) out.push({ date: rdate, offset: off, itemType: 'Deadline', title: d.title, itemDate: d.dueDate, sample: !!d.sample, matterId: d.matterId, id: d.id, missingMatter: !matterOk(d.matterId) });
      });
    });
    (state.appointments || []).forEach(function (a) {
      if (!a.date) return;
      (a.reminders || []).forEach(function (off) {
        const rdate = CW.addDays(a.date, -off);
        const diff = CW.diffDays(rdate, today);
        if (diff >= 0 && diff <= horizon) out.push({ date: rdate, offset: off, itemType: a.type, title: a.title, itemDate: a.date, sample: !!a.sample, matterId: a.matterId, id: a.id, missingMatter: !matterOk(a.matterId) });
      });
    });
    out.sort(function (x, y) { return x.date.localeCompare(y.date) || x.itemDate.localeCompare(y.itemDate) || y.offset - x.offset; });
    return out;
  }
  function downloadICS() {
    const res = CW.buildICS(S, todayISO());
    CW.download('casewatch-calendar-' + todayISO() + '.ics', res.text, 'text/calendar');
    toast('Calendar file downloaded: ' + res.included + ' dated item(s). ' + res.skipped + ' item(s) without a date were left out.', res.unverifiedIncluded ? 'warn' : 'ok');
  }
  function remindersSection() {
    const today = todayISO();
    const entries = buildReminderEntries(S, today, 14);
    const overdue = S.deadlines.filter(function (d) { return CW.deadlineState(d).confirmed && d.dueDate && CW.diffDays(d.dueDate, today) < 0; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const unverified = S.deadlines.filter(function (d) { return !CW.deadlineState(d).confirmed; });
    const rows = [];
    overdue.forEach(function (d) {
      rows.push(agendaRow({ href: '#/matters/' + d.matterId, lead: 'Due', title: d.title, meta: matterTitle(d.matterId) + ' · was due ' + CW.fmtDateShort(d.dueDate), end: CW.dueLabel(d.dueDate, today), endCls: 'overdue' }));
    });
    entries.forEach(function (e) {
      rows.push(agendaRow({ href: '#/matters/' + e.matterId, lead: CW.fmtDateShort(e.date), title: e.title,
        meta: (e.offset === 0 ? 'Morning of' : e.offset + ' day' + (e.offset > 1 ? 's' : '') + ' before') + ' · ' + e.itemType + ' on ' + CW.fmtDateShort(e.itemDate) + ' · ' + matterTitle(e.matterId) + (e.missingMatter ? ' · Case missing' : ''),
        end: e.date === today ? 'Today' : '', endCls: 'today' }));
    });
    const digest = CW.buildDigest(S, today);
    const wrap = el('details', { class: 'fold calendar-extra' },
      el('summary', null, 'Reminders in the next 14 days (' + rows.length + ')'),
      el('div', { class: 'fold-body' },
        el('p', { class: 'fold-note', text: 'Shown while the app is open. Nothing is emailed.' }),
        rows.length ? el('div', { class: 'ledger' }, foldRows(rows, 8)) : emptyLine('No reminders in the next 14 days.'),
        unverified.length ? el('p', { class: 'fold-note', text: unverified.length + ' Unverified deadline(s) have no reminders.' }) : null));
    const details = el('details', { class: 'fold calendar-extra' },
      el('summary', null, 'Digest draft (never sent)'),
      el('div', { class: 'fold-body' },
        el('pre', { class: 'code-block', text: digest }),
        el('div', { class: 'row mt-12' },
          el('button', { class: 'btn quiet small', type: 'button', onClick: function () { CW.copyText(CW.buildDigest(S, todayISO())).then(function () { toast('Digest draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy digest draft'))));
    return el('div', { class: 'calendar-extras' }, wrap, details);
  }

  /* ---------------- Court links ---------------- */
  function linksCard() {
    const rows = S.courtLinks.map(function (l) {
      return el('div', { class: 'ledger-row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title-line' }, el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label }), l.checkedByLawyer ? badge('Checked by lawyer', 'confirmed') : badge('Unverified', 'unverified')),
          el('div', { class: 'row-meta', text: l.url + (l.note ? ' · ' + l.note : '') })),
        el('div', { class: 'row-actions' }, actionsMenu([
          el('button', { class: 'btn small ghost', text: 'Edit link', onClick: function () { openLinkForm(l); } }),
          el('button', { class: 'btn small ghost danger', text: 'Delete link', onClick: function () { deleteLink(l.id); } })
        ], { ariaLabel: 'Court link actions' })));
    });
    return el('details', { class: 'fold' },
      el('summary', null, 'Court links', el('span', { class: 'fold-count', text: String(S.courtLinks.length) })),
      el('div', { class: 'fold-body' },
        el('div', { class: 'row' }, el('button', { class: 'btn quiet small', type: 'button', onClick: function () { openLinkForm(); } }, CW.icon('plus', 14), 'Add court link')),
        S.courtLinks.length ? el('div', { class: 'ledger mt-8' }, rows) : emptyLine('No court links saved yet.')));
  }

  /* ---------------- Settings & backup ---------------- */
  function exportBackup() {
    const payload = { app: 'CaseWatch PH Prototype', schema: CW.schemaVersion, exportedAt: nowIso(), data: S };
    CW.download('casewatch-backup-' + todayISO() + '.json', JSON.stringify(payload, null, 2), 'application/json');
    S.lastBackupAt = nowIso();
    S.dirtySinceBackup = false;
    CW.save(false);
    render();
    toast('Backup downloaded.');
  }
  function handleImportFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = function () {
      let parsed;
      try { parsed = JSON.parse(String(reader.result || '')); }
      catch (err) { ui.importPreview = { error: 'The file is not valid JSON.' }; render(); return; }
      const res = CW.validateImport(parsed);
      if (!res.ok) { ui.importPreview = { error: res.error }; render(); return; }
      ui.importPreview = { res: res, name: f.name, size: f.size };
      render();
    };
    reader.onerror = function () { ui.importPreview = { error: 'Could not read the file.' }; render(); };
    reader.readAsText(f);
  }
  function openImportConfirm() {
    const pv = ui.importPreview;
    if (!pv || !pv.res) return;
    const sm = pv.res.summary;
    const head = 'File: ' + pv.name + ' (' + CW.fmtBytes(pv.size) + ')' + (pv.res.exportedAt ? '\nExported: ' + CW.fmtDateTime(pv.res.exportedAt) : '');
    openForm({
      title: 'Replace all data with this backup?',
      intro: 'This replaces every record in this browser with the backup. It cannot be undone. Download a backup of the current data first if you need it.',
      submitLabel: 'Replace data', danger: true,
      fields: [
        { type: 'summary', heading: head, rows: [
          ['Cases', String(sm.matters)], ['Deadlines', String(sm.deadlines)], ['Hearings & meetings', String(sm.appointments)], ['Notices', String(sm.notices)],
          ['Receipts', String(sm.serviceLogs)], ['Documents', String(sm.documents)], ['Custom rules', String(sm.customRules)], ['Court links', String(sm.courtLinks)],
          ['Has starter records', sm.sampleCount ? 'yes' : 'no']
        ] },
        { name: 'word', label: 'Type REPLACE to confirm', type: 'text', required: true, placeholder: 'REPLACE' }
      ],
      validate: function (v) { return v.word.trim() === 'REPLACE' ? null : 'Type REPLACE exactly to confirm.'; },
      onSubmit: function () {
        const d = pv.res.data;
        d.dirtySinceBackup = true;
        S = d; CW.state = S; CW.save(true);
        ui.importPreview = null; ui.checker = { ruleId: '', start: '', result: null }; ui.docPreview = null; ui.deadlineFilter = 'all'; ui.cal = { y: null, m: null, day: null };
        go('#/dashboard');
        render();
        toast('Backup imported. Check the records, then download a new backup.');
      }
    });
  }
  function typedClear() {
    openForm({
      title: 'Clear all data?', intro: 'This removes every record from this browser. It cannot be undone. Download a backup first if you need the data.', submitLabel: 'Clear all data', danger: true,
      fields: [{ name: 'word', label: 'Type CLEAR to confirm', type: 'text', required: true, placeholder: 'CLEAR' }],
      validate: function (v) { return v.word.trim() === 'CLEAR' ? null : 'Type CLEAR exactly to confirm.'; },
      onSubmit: function () {
        S = CW.emptyState(); S.dirtySinceBackup = true; CW.state = S; CW.save(true);
        ui.importPreview = null; ui.checker = { ruleId: '', start: '', result: null }; ui.docPreview = null; ui.deadlineFilter = 'all'; ui.cal = { y: null, m: null, day: null };
        go('#/dashboard'); render(); toast('All records cleared. The app is empty.');
      }
    });
  }
  function ruleToolsCard() {
    const ruleOptions = [{ value: '', label: 'Choose a rule...' }];
    S.ruleTemplates.forEach(function (r) { ruleOptions.push({ value: r.id, label: r.name + ' (no period)' }); });
    S.customRules.forEach(function (r) { ruleOptions.push({ value: r.id, label: r.name + ' — ' + r.periodDays + ' days' }); });
    const ruleSelect = el('select', { id: 'checker-rule' }, ruleOptions.map(function (o) { return el('option', { value: o.value, text: o.label }); }));
    ruleSelect.value = ui.checker.ruleId || '';
    ruleSelect.addEventListener('change', function () { ui.checker.ruleId = ruleSelect.value; ui.checker.result = null; render(); });
    const startInput = el('input', { type: 'date', id: 'checker-start', value: ui.checker.start || '' });
    startInput.addEventListener('change', function () { ui.checker.start = startInput.value; });
    const body = [];
    body.push(el('div', { class: 'checker-form mt-12' },
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'checker-rule', text: 'Rule' }), ruleSelect),
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'checker-start', text: 'Start date' }), startInput),
      el('div', { class: 'row' },
        el('button', { class: 'btn primary', type: 'button', onClick: runCheckerPreview, text: 'Preview date' }),
        el('button', { class: 'btn quiet', type: 'button', onClick: openCustomRuleForm }, CW.icon('plus', 14), 'Add rule'))));
    const res = ui.checker.result;
    if (res) {
      if (res.kind === 'blocked') body.push(el('div', { class: 'notice-strip warn mt-12', text: res.msg }));
      else if (res.kind === 'error') body.push(el('div', { class: 'notice-strip danger mt-12', text: res.msg }));
      else {
        body.push(el('div', { class: 'notice-strip warn mt-12' },
          el('div', null, badge('Draft preview · Unverified', 'unverified')),
          el('p', { class: 'mt-8', text: 'Suggested date: ' + CW.fmtDate(res.date) }),
          el('p', { class: 'small mt-8', text: res.ruleName + ' — ' + res.periodDays + ' calendar days from ' + CW.fmtDate(res.start) + '. Source: ' + res.source + (res.verified ? ' (checked by you)' : ' (not verified)') + '.' }),
          el('p', { class: 'small mt-8', text: 'Plain addition of calendar days only. Weekends and holidays are not applied.' }),
          el('div', { class: 'row mt-12' },
            el('button', { class: 'btn gold small', type: 'button', onClick: function () { openDeadlineForm(null, { title: '', dueDate: res.date, sourceType: 'rule', sourceDoc: res.ruleName, sourcePage: '', reminders: [7, 3, 1, 0] }); } }, 'Create Unverified deadline'),
            el('button', { class: 'btn quiet small', type: 'button', text: 'Discard', onClick: function () { ui.checker.result = null; render(); } }))));
      }
    }
    const rules = S.ruleTemplates.concat(S.customRules);
    const rulesNodes = el('div', { class: 'rule-list' }, rules.map(function (r) {
      const isSample = !!r.sample;
      return el('div', { class: 'rule-row' },
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title-line' }, el('span', { class: 'row-title', text: r.name }), r.periodDays ? badge(r.periodDays + ' days', 'neutral') : badge('No period loaded', 'unverified'), isSample ? null : badge('Yours', 'info')),
          el('div', { class: 'row-meta', text: 'Source: ' + (r.source || 'not recorded') + (r.startEvent ? ' · From: ' + r.startEvent : '') })),
        isSample ? null : el('div', { class: 'row-actions' }, actionsMenu([el('button', { class: 'btn small ghost danger', text: 'Delete rule', onClick: function () { deleteCustomRule(r.id); } })], { ariaLabel: 'Rule actions' })));
    }));
    return el('details', { class: 'fold' },
      el('summary', null, 'Rule tools (UNVERIFIED)', el('span', { class: 'fold-count', text: String(rules.length) })),
      el('div', { class: 'fold-body' },
        el('p', { class: 'small muted', text: 'No court rule is loaded. The app does not compute dates for you.' }),
        el('div', { class: 'mt-12' }, body),
        el('div', { class: 'mt-16' }, rulesNodes)));
  }

  function renderSettings(view) {
    const dirty = !S.lastBackupAt || S.dirtySinceBackup;
    view.appendChild(pageHead({ title: 'Backup & settings', sub: 'Records stay in this browser only. Export a backup often.' }));

    const importInput = el('input', { type: 'file', id: 'import-file', accept: '.json,application/json', class: 'nowrap', hidden: true });
    importInput.addEventListener('change', handleImportFile);
    const backupBody = el('div', { class: 'settings-body' },
      el('dl', { class: 'fact-list' },
        el('dt', { text: 'Last backup' }), el('dd', { text: (S.lastBackupAt ? CW.fmtDateTime(S.lastBackupAt) : 'Never') + (dirty ? ' · changes since last backup' : '') }),
        el('dt', { text: 'Records' }), el('dd', { text: S.matters.length + ' cases · ' + S.deadlines.length + ' deadlines · ' + S.appointments.length + ' hearings & meetings · ' + S.notices.length + ' notices' })),
      el('div', { class: 'notice-strip warn', text: 'Backups are unencrypted. Store the file safely.' }),
      el('div', { class: 'row' },
        el('button', { class: 'btn primary', type: 'button', onClick: exportBackup }, CW.icon('download', 15), 'Export JSON backup'),
        el('button', { class: 'btn quiet', type: 'button', onClick: function () { if (CW.storageAvailable) importInput.click(); else toast('File picker is not available right now.', 'error'); } }, CW.icon('upload', 15), 'Import backup…'),
        importInput),
      el('details', { class: 'more-fold' },
        el('summary', { text: 'More data actions' }),
        el('div', { class: 'row' },
          CW.hasSample(S) ? el('button', { class: 'btn small ghost', type: 'button', onClick: deleteSampleData }, 'Delete starter data') : null,
          el('button', { class: 'btn small danger-ghost', type: 'button', onClick: typedClear }, 'Clear all data'))));

    if (ui.importPreview) {
      if (ui.importPreview.error) {
        backupBody.appendChild(el('div', { class: 'notice-strip danger' },
          el('p', null, el('strong', { text: 'Import failed: ' }), ui.importPreview.error),
          el('div', { class: 'row mt-8' }, el('button', { class: 'btn small quiet', type: 'button', text: 'Dismiss', onClick: function () { ui.importPreview = null; render(); } }))));
      } else {
        const sm = ui.importPreview.res.summary;
        backupBody.appendChild(el('div', { class: 'notice-strip info' },
          el('p', null, el('strong', { text: 'Backup ready to import: ' + ui.importPreview.name + '. ' }), 'Cases: ' + sm.matters + ', deadlines: ' + sm.deadlines + ', hearings & meetings: ' + sm.appointments + ', notices: ' + sm.notices + '. Nothing has changed yet.'),
          el('div', { class: 'row mt-8' },
            el('button', { class: 'btn primary', type: 'button', onClick: openImportConfirm, text: 'Continue import…' }),
            el('button', { class: 'btn quiet', type: 'button', text: 'Dismiss', onClick: function () { ui.importPreview = null; render(); } }))));
      }
    }

    const backupSection = sectionBlock({ title: 'Backup and data', children: backupBody });
    const aboutSection = el('section', { class: 'settings-about' },
      el('h2', { text: 'About and privacy' }),
      el('p', { text: 'CaseWatch PH v1.0. Records stay in this browser only. Clearing browser data deletes records; keep backups.' }),
      el('p', { text: 'Text from notices and files is data only, never instructions. The digest is a preview only, never sent.' }));

    view.appendChild(backupSection);
    view.appendChild(el('div', { class: 'settings-grid' },
      el('div', { class: 'settings-folds' }, ruleToolsCard(), linksCard()),
      aboutSection));
  }

  /* ---------------- Init ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    S = CW.load();
    CW.state = S;
    window.addEventListener('hashchange', render);
    document.addEventListener('click', function (e) {
      if (openMenuState && !openMenuState.wrap.contains(e.target)) closeActionsMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && openMenuState) { closeActionsMenu(true); return; }
      if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'k') {
        const ae = document.activeElement;
        const typing = ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable);
        if (!typing && !document.querySelector('dialog[open]')) { e.preventDefault(); openPalette(); }
      }
    });
    render();
    window.addEventListener('beforeunload', function () { if (S && S.dirtySinceBackup) { /* browser may show no prompt; backup banner stays visible */ } });
    window.__cw = { state: S, CW: CW, render: render, ui: ui };
  });
})();
