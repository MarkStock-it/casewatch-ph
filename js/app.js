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
    { id: 'notices', label: 'Notices & proof', icon: 'mail' },
    { id: 'documents', label: 'Documents', icon: 'doc' },
    { id: 'settings', label: 'Backup & settings', icon: 'gear' }
  ];
  const ROUTES = {
    welcome: { title: 'Welcome', sub: '' },
    dashboard: { title: 'Today', sub: '' },
    matters: { title: 'Cases', sub: '' },
    calendar: { title: 'Calendar', sub: '' },
    deadlines: { title: 'Deadlines', sub: '' },
    notices: { title: 'Notices & proof', sub: '' },
    service: { title: 'Notices & proof', sub: '' },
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
  /* One quiet button per row; it opens the row actions (progressive disclosure). */
  function actionsMenu(buttons) {
    const list = (buttons || []).filter(Boolean);
    if (!list.length) return null;
    return el('details', { class: 'menu' },
      el('summary', { class: 'btn small ghost', text: 'Actions' }),
      el('div', { class: 'menu-body' }, list));
  }
  function statusBadge(d) {
    const st = CW.deadlineState(d);
    return st.confirmed ? badge('Confirmed', 'confirmed') : badge('UNVERIFIED', 'unverified');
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
    view.appendChild(el('div', { class: 'card card-pad' },
      el('h2', { class: 'section-title', text: title || 'Not found' }),
      el('p', { class: 'muted', text: text || 'This record does not exist.' }),
      el('div', { class: 'mt-12' }, el('a', { class: 'btn ghost', href: '#/dashboard', text: 'Go to dashboard' }))
    ));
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
    const dlg = el('dialog', { class: 'modal' });
    const form = el('form', { class: 'modal-form', novalidate: true });
    const controls = {};
    const fieldsWrap = el('div', { class: 'modal-fields' });
    (cfg.fields || []).forEach(function (f) {
      if (f.type === 'static') {
        fieldsWrap.appendChild(el('div', { class: 'field' }, el('div', { class: 'static-block', text: f.text })));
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
        fieldsWrap.appendChild(el('div', { class: 'field check' },
          el('label', { class: 'check-line', for: id }, input, el('span', { text: f.label })),
          f.hint ? el('div', { class: 'hint', text: f.hint }) : null));
      } else {
        const label = el('label', { class: 'field-label', for: id }, f.label || '', f.required ? el('span', { class: 'req', text: '*' }) : null);
        fieldsWrap.appendChild(el('div', { class: 'field' }, label, input, f.hint ? el('div', { class: 'hint', text: f.hint }) : null));
      }
    });
    const errorEl = el('p', { class: 'form-error', hidden: true });
    const cancel = el('button', { type: 'button', class: 'btn ghost', text: cfg.cancelLabel || 'Cancel', onClick: function () { dlg.close(); } });
    const submit = el('button', { type: 'submit', class: 'btn ' + (cfg.danger ? 'danger' : 'primary'), text: cfg.submitLabel || 'Save' });
    form.appendChild(el('button', { type: 'button', class: 'modal-close-x', 'aria-label': 'Close', onClick: function () { dlg.close(); } }, CW.icon('x', 16)));
    form.appendChild(el('h2', { text: cfg.title }));
    if (cfg.intro) form.appendChild(el('p', { class: 'modal-intro', text: cfg.intro }));
    form.appendChild(fieldsWrap);
    form.appendChild(errorEl);
    form.appendChild(el('div', { class: 'modal-foot' }, cancel, submit));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const vals = {};
      (cfg.fields || []).forEach(function (f) {
        if (f.type === 'static') return;
        const c = controls[f.name];
        if (!c) return;
        vals[f.name] = f.type === 'checkbox' ? c.checked : c.value;
      });
      const err = cfg.validate ? cfg.validate(vals) : null;
      if (err) { errorEl.textContent = err; errorEl.hidden = false; return; }
      dlg.close();
      cfg.onSubmit(vals);
    });
    dlg.addEventListener('close', function () { dlg.remove(); });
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
      renderNav({ name: 'welcome' });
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
      const a = el('a', { href: '#/' + item.id, class: active ? 'active' : '', 'aria-current': active ? 'page' : null }, CW.icon(item.icon, 17), el('span', { text: item.label }));
      if (item.id === 'deadlines' && c.needs > 0) a.appendChild(el('span', { class: 'nav-count alert', text: String(c.needs), title: 'Deadlines that need action' }));
      if (item.id === 'notices' && c.unread > 0) a.appendChild(el('span', { class: 'nav-count alert', text: String(c.unread), title: 'New court notices' }));
      nav.appendChild(a);
    });
  }
  function renderTopbar(r) {
    const bar = document.getElementById('topbar');
    bar.replaceChildren();
    let title = (ROUTES[r.name] && ROUTES[r.name].title) || 'CaseWatch PH';
    let sub = (ROUTES[r.name] && ROUTES[r.name].sub) || '';
    if (r.name === 'matters' && r.id) {
      const m = matterById(r.id);
      title = m ? m.title : 'Case not found';
      sub = 'Case';
    }
    const t = todayISO();
    const backup = el('a', { class: 'meta-chip backup', href: '#/settings', title: 'Open backup and settings' },
      CW.icon('shield', 14), el('span', { text: lastBackupText() }));
    bar.appendChild(el('div', { class: 'topbar-title' }, el('h1', { text: title }), sub ? el('p', { text: sub }) : null));
    bar.appendChild(el('div', { class: 'topbar-meta' },
      el('span', { class: 'meta-chip date', title: 'Today in Asia/Manila' }, CW.icon('calendar', 14), el('span', { text: CW.fmtDate(t) + ' · PHT' })),
      el('span', { class: 'meta-chip rules', title: 'No court rule is verified yet' }, CW.icon('alert', 14), el('span', { text: 'Rules: UNVERIFIED' })),
      backup));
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
        CW.icon('shield', 15),
        el('span', { text: 'Starter data. Do not enter real client data yet.' }),
        el('button', { class: 'btn small ghost', type: 'button', text: 'Delete starter data', onClick: deleteSampleData })));
    }
  }

  /* ---------------- Form dialogs ---------------- */
  function openMatterForm(existing) {
    const m = existing || {};
    openForm({
      title: existing ? 'Edit case' : 'Add case',
      submitLabel: existing ? 'Save changes' : 'Add case',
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
        { name: 'courtName', label: 'Court or body name', type: 'text', value: m.courtName || '', placeholder: 'Branch or office' },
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
    openForm({
      title: existing ? 'Edit deadline' : 'Add deadline',
      intro: existing ? 'A changed date or source makes it UNVERIFIED again.' : 'New deadlines start as UNVERIFIED. Add a date and a source, then confirm it yourself.',
      submitLabel: existing ? 'Save changes' : 'Save deadline (UNVERIFIED)',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: d.matterId || p.matterId || S.matters[0].id, options: matterOptions },
        { name: 'title', label: 'What must be done', type: 'text', required: true, value: d.title || p.title || '', placeholder: 'Example: File answer to complaint' },
        { name: 'kind', label: 'Kind', type: 'select', value: d.kind || 'Filing deadline', options: [{ value: 'Filing deadline', label: 'Court filing deadline' }, { value: 'Internal deadline', label: 'Internal target' }] },
        { name: 'dueDate', label: 'Due date', type: 'date', value: d.dueDate || p.dueDate || '', hint: 'Leave blank if unknown.' },
        { name: 'sourceType', label: 'Where the date comes from', type: 'select', value: d.sourceType || p.sourceType || 'none', options: [{ value: 'none', label: 'None yet' }, { value: 'document', label: 'Document (notice, order, decision, letter)' }, { value: 'rule', label: 'Rule (checked by you in Rule tools)' }] },
        { name: 'sourceDoc', label: 'Source document or rule', type: 'text', value: d.sourceDoc || p.sourceDoc || '', placeholder: 'File name or rule name', hint: 'Needed before you can confirm.' },
        { name: 'sourcePage', label: 'Page or paragraph', type: 'text', value: d.sourcePage || p.sourcePage || '', placeholder: 'Example: 4' },
        { name: 'startEvent', label: 'Counted from', type: 'text', value: d.startEvent || p.startEvent || '', placeholder: 'Example: receipt of order' },
        { name: 'reminders', label: 'Remind me before', type: 'text', value: existing ? (d.reminders || []).join(',') : (p.reminders || '7,3,1,0'), placeholder: '7,3,1,0', hint: 'Days before, e.g. 7,3,1,0. Empty = none.' },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: d.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Deadline title is required.';
        if (!matterById(v.matterId)) return 'Choose a case.';
        if (CW.parseReminderList(v.reminders) === null) return 'Reminder days must be whole numbers from 0 to 60, separated by commas.';
        return null;
      },
      onSubmit: function (v) {
        const rem = CW.parseReminderList(v.reminders);
        const data = {
          matterId: v.matterId, title: v.title.trim(), kind: v.kind, dueDate: v.dueDate || '', sourceType: v.sourceType,
          sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), startEvent: v.startEvent.trim(), reminders: rem, notes: v.notes.trim()
        };
        if (existing) {
          const changed = (existing.dueDate || '') !== data.dueDate || (existing.sourceType || 'none') !== data.sourceType || (existing.sourceDoc || '') !== data.sourceDoc;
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
    openForm({
      title: existing ? 'Edit hearing or meeting' : 'Add hearing / meeting',
      submitLabel: existing ? 'Save changes' : 'Add entry',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: a.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'type', label: 'Type', type: 'select', value: a.type || p.type || 'Hearing', options: [{ value: 'Hearing', label: 'Hearing' }, { value: 'Client meeting', label: 'Client meeting' }, { value: 'Task', label: 'Task' }, { value: 'Internal deadline', label: 'Internal target' }, { value: 'Other', label: 'Other' }] },
        { name: 'title', label: 'Title', type: 'text', required: true, value: a.title || p.title || '', placeholder: 'Example: Hearing on motion' },
        { name: 'date', label: 'Date', type: 'date', required: true, value: a.date || p.date || todayISO() },
        { name: 'start', label: 'Start time (optional)', type: 'time', value: a.start || p.start || '' },
        { name: 'end', label: 'End time (optional)', type: 'time', value: a.end || p.end || '' },
        { name: 'location', label: 'Place, courtroom, or link', type: 'text', value: a.location || p.location || '', placeholder: 'Example: RTC Branch 12, Room 205 / video link' },
        { name: 'reminders', label: 'Remind me before (days)', type: 'text', value: existing ? (a.reminders || []).join(',') : (p.reminders || '1,0'), placeholder: '1,0', hint: 'Days before, e.g. 1,0.' },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: a.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Title is required.';
        if (!v.date) return 'Date is required.';
        if (v.type === 'Hearing' && !v.location.trim()) return 'Add the courtroom, branch, or place for this hearing.';
        if (v.start && v.end && v.end <= v.start) return 'End time must be after the start time.';
        if (CW.parseReminderList(v.reminders) === null) return 'Reminder days must be whole numbers from 0 to 60, separated by commas.';
        return null;
      },
      onSubmit: function (v) {
        const data = {
          matterId: v.matterId, type: v.type, title: v.title.trim(), date: v.date, start: v.start || '', end: v.start ? (v.end || '') : '',
          location: v.location.trim(), reminders: CW.parseReminderList(v.reminders), notes: v.notes.trim()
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
      intro: 'Quoted text is data only. The app never follows instructions inside a notice.',
      submitLabel: existing ? 'Save changes' : 'Save notice',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: n.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'channel', label: 'How it reached you', type: 'select', value: n.channel || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'receivedAt', label: 'Date received', type: 'date', required: true, value: n.receivedAt || todayISO() },
        { name: 'subject', label: 'Subject or title', type: 'text', required: true, value: n.subject || '', placeholder: 'Example: Notice of hearing' },
        { name: 'sender', label: 'From (court, branch, or sender)', type: 'text', value: n.sender || '' },
        { name: 'snippet', label: 'Notice text (quoted data)', type: 'textarea', value: n.snippet || '', rows: 4 },
        { name: 'sourceDoc', label: 'Source file or document (optional)', type: 'text', value: n.sourceDoc || '', placeholder: 'Example: notice.pdf' },
        { name: 'sourcePage', label: 'Source page (optional)', type: 'text', value: n.sourcePage || '' },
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
  function openServiceForm(existing) {
    if (!S.matters.length) { toast('Add a case first.', 'warn'); openMatterForm(); return; }
    const s = existing || {};
    const noticeOptions = [{ value: '', label: 'Not linked to a notice' }].concat(S.notices.map(function (n) { return { value: n.id, label: n.subject + ' (' + CW.fmtDateShort(n.receivedAt) + ')' }; }));
    openForm({
      title: existing ? 'Edit proof of receipt' : 'Add proof of receipt',
      submitLabel: existing ? 'Save changes' : 'Save receipt',
      fields: [
        { name: 'matterId', label: 'Case', type: 'select', required: true, value: s.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title }; }) },
        { name: 'how', label: 'How I received it', type: 'select', value: s.how || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'whenReceived', label: 'Date received', type: 'date', required: true, value: s.whenReceived || todayISO() },
        { name: 'noticeId', label: 'Linked court notice (optional)', type: 'select', value: s.noticeId || '', options: noticeOptions },
        { name: 'sourceDoc', label: 'Source document (optional)', type: 'text', value: s.sourceDoc || '', placeholder: 'File name or record' },
        { name: 'sourcePage', label: 'Source page (optional)', type: 'text', value: s.sourcePage || '' },
        { name: 'note', label: 'Note (optional)', type: 'textarea', value: s.note || '', rows: 2 }
      ],
      validate: function (v) { return v.whenReceived ? null : 'Date received is required.'; },
      onSubmit: function (v) {
        const data = { matterId: v.matterId, how: v.how, whenReceived: v.whenReceived, noticeId: v.noticeId || '', sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), note: v.note.trim() };
        if (existing) { Object.assign(existing, data); logHistory(existing.matterId, 'Proof of receipt edited (receipt only): ' + data.how + ' - ' + data.whenReceived + '.'); commit('Proof of receipt updated.'); }
        else { const e = Object.assign({ id: CW.uid('s'), sample: false, createdAt: nowIso() }, data); S.serviceLogs.push(e); logHistory(e.matterId, 'Proof of receipt recorded (receipt only): ' + e.how + ' - ' + e.whenReceived + '. Period start NOT verified.'); commit('Proof of receipt saved. Receipt only: the period start still needs checking.'); }
      }
    });
  }
  function deleteService(id) {
    const e = S.serviceLogs.find(function (x) { return x.id === id; });
    if (!e) return;
    openConfirm('Delete this service entry?', 'This removes the entry for ' + CW.fmtDateShort(e.whenReceived) + ' from the app record. This cannot be undone.', 'Delete', function () {
      S.serviceLogs = S.serviceLogs.filter(function (x) { return x.id !== id; });
      commit('Service entry removed.');
    }, true);
  }
  function openLinkForm(existing) {
    const l = existing || {};
    openForm({
      title: existing ? 'Edit court link' : 'Add court link',
      intro: 'Add only links you opened and checked yourself.',
      submitLabel: existing ? 'Save changes' : 'Add link',
      fields: [
        { name: 'label', label: 'Label', type: 'text', required: true, value: l.label || '', placeholder: 'Example: eCourt case status inquiry' },
        { name: 'url', label: 'Web address (https://...)', type: 'url', required: true, value: l.url || '', placeholder: 'https://' },
        { name: 'note', label: 'Note (optional)', type: 'text', value: l.note || '', placeholder: 'What it is used for' },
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

  /* ---------------- Dashboard ---------------- */
  function panel(opts) {
    const head = el('div', { class: 'panel-head' },
      el('h2', null, el('span', { class: 'head-ico' }, CW.icon(opts.icon, 18)), el('span', { text: opts.title })),
      el('div', { class: 'head-right' },
        opts.count !== undefined && opts.count !== null ? el('span', { class: 'count-pill' + (opts.countAlert ? ' alert' : ''), text: String(opts.count) }) : null,
        opts.right || null));
    const body = el('div', { class: 'panel-body' + (opts.pad ? ' pad' : '') }, opts.children || null);
    return el('section', { class: 'card' }, head, body, opts.foot ? el('div', { class: 'panel-foot' }, opts.foot) : null);
  }
  /* ---------------- First run ---------------- */
  function renderWelcome(view) {
    view.appendChild(el('div', { class: 'card card-pad welcome-box' },
      el('h2', { text: 'A notebook for your case dates.' }),
      el('p', { class: 'mt-8', text: 'Cases, deadlines, hearings, and notices on this computer. Nothing is sent anywhere.' }),
      el('ul', { class: 'plain-list mt-12' },
        el('li', { text: 'Every deadline shows its source and needs your confirmation.' }),
        el('li', { text: 'No court rule is loaded, so the app never computes a date.' }),
        el('li', { text: 'Records stay in this browser only. Export a backup to keep them safe.' })),
      el('div', { class: 'row mt-16' },
        el('button', { class: 'btn primary', onClick: function () { S.onboarded = true; S.dirtySinceBackup = false; CW.save(true); go('#/dashboard'); render(); toast('Empty notebook ready. Add your first case.'); } }, 'Start with an empty notebook'),
        el('button', { class: 'btn ghost', onClick: function () { S = CW.makeSeed(todayISO()); S.onboarded = true; S.dirtySinceBackup = true; CW.state = S; CW.save(true); go('#/dashboard'); render(); toast('Starter data loaded. Delete it any time from the top banner.'); } }, 'Explore with starter data'))));
  }

  function renderDashboard(view) {
    const today = todayISO();
    const end14 = CW.addDays(today, 13);
    const stateOf = function (d) { return CW.deadlineState(d); };
    const apptsSorted = S.appointments.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || ''); });
    const confirmedDated = S.deadlines.filter(function (d) { return d.dueDate && stateOf(d).confirmed; });
    const conflicts = CW.findConflicts(S.appointments);

    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline'),
        el('button', { class: 'btn ghost', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add hearing / meeting'))));

    if (CW.totalRecords(S) === 0) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No cases yet.', 'Add a case, then add its deadlines, hearings, and notices.', el('button', { class: 'btn primary mt-12', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add case'))));
      return;
    }

    /* Strip: deadlines with no date */
    const undated = S.deadlines.filter(function (d) { return !d.dueDate; });
    if (undated.length) {
      view.appendChild(el('div', { class: 'callout warn small strip' },
        el('strong', { text: 'No date yet (' + undated.length + '): ' }),
        el('span', { text: undated.slice(0, 3).map(function (d) { return d.title.replace(' (SAMPLE)', ''); }).join(' · ') + (undated.length > 3 ? ' …' : '') + '. ' }),
        el('button', { class: 'link-btn', type: 'button', text: 'Open the list', onClick: function () { ui.deadlineFilter = 'nodate'; go('#/deadlines'); } })));
    }
    /* Strip: overlaps in the next 14 days */
    const rangeConflicts = conflicts.filter(function (c) { return c.a.date >= today && c.a.date <= end14; });
    if (rangeConflicts.length) {
      view.appendChild(el('div', { class: 'callout warn small strip' },
        el('strong', { text: 'Overlap (' + rangeConflicts.length + '): ' }),
        el('span', { text: rangeConflicts.map(function (c) { return CW.fmtDateShort(c.a.date) + ': "' + c.a.title.replace(' (SAMPLE)', '') + '" (' + c.a.start + '–' + c.a.end + ') overlaps "' + c.b.title.replace(' (SAMPLE)', '') + '" (' + c.b.start + '–' + c.b.end + ')'; }).join(' | ') })));
    }

    /* ---- Today: overdue confirmed, due today, appointments today ---- */
    const overdue = confirmedDated.filter(function (d) { return CW.diffDays(d.dueDate, today) < 0; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const dueToday = confirmedDated.filter(function (d) { return d.dueDate === today; });
    const apptsToday = apptsSorted.filter(function (a) { return a.date === today; });
    const todayNodes = [];
    overdue.forEach(function (d) {
      todayNodes.push(el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: 'Due' }), el('span', { text: d.title })),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · was due ' + CW.fmtDateShort(d.dueDate) + ' · ' + CW.sourceText(d) })),
        el('div', { class: 'item-side' }, dueChip(d.dueDate, today))));
    });
    dueToday.forEach(function (d) {
      todayNodes.push(el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: 'Due' }), el('span', { text: d.title })),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + (d.kind === 'Internal deadline' ? 'Internal target' : 'Court filing deadline') + ' · ' + CW.sourceText(d) })),
        el('div', { class: 'item-side' }, badge('Due today', 'gold'))));
    });
    apptsToday.forEach(function (a) {
      const cs = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
      todayNodes.push(el('a', { class: 'item-row', href: '#/matters/' + a.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: a.start ? a.start + (a.end ? '–' + a.end : '') : 'All day' }), el('span', { text: a.title }), sampleBadge(a)),
          el('div', { class: 'item-meta', text: a.type + ' · ' + matterTitle(a.matterId) + (a.location ? ' · ' + a.location : '') }),
          cs.length ? el('div', { class: 'row mt-8' }, cs.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps ' + other.title + ' (' + other.start + '–' + other.end + ')', 'overdue'); })) : null),
        el('div', { class: 'item-side' }, typeBadge(a.type))));
    });
    const pToday = panel({
      title: 'Today · ' + CW.fmtDate(today), icon: 'clock', count: todayNodes.length,
      right: el('a', { class: 'btn ghost small', href: '#/calendar', text: 'Open calendar' }),
      children: todayNodes.length ? el('div', null, todayNodes) : emptyBox('Nothing due or scheduled today.')
    });

    /* ---- Next 7 days: tomorrow through day 7 ---- */
    const nextNodes = [];
    let nextCount = 0;
    for (let off = 1; off <= 7; off++) {
      const iso = CW.addDays(today, off);
      const entries = [];
      confirmedDated.forEach(function (d) { if (d.dueDate === iso) entries.push({ t: '00:00', kind: 'deadline', item: d }); });
      apptsSorted.forEach(function (a) { if (a.date === iso) entries.push({ t: a.start || '23:59', kind: 'appt', item: a }); });
      if (!entries.length) continue;
      entries.sort(function (x, y) { return x.t.localeCompare(y.t); });
      nextNodes.push(el('div', { class: 'agenda-day' },
        el('span', { text: CW.fmtDate(iso, { weekday: 'long' }) }),
        el('span', { class: 'muted', text: off === 1 ? 'Tomorrow' : 'in ' + off + ' days' })));
      entries.forEach(function (e) {
        nextCount++;
        if (e.kind === 'deadline') {
          const d = e.item;
          nextNodes.push(el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: 'Due' }), el('span', { text: d.title })),
              el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + CW.sourceText(d) })),
            el('div', { class: 'item-side' }, dueChip(d.dueDate, today))));
        } else {
          const a = e.item;
          const cs = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
          nextNodes.push(el('a', { class: 'item-row', href: '#/matters/' + a.matterId },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: a.start ? a.start + (a.end ? '–' + a.end : '') : 'All day' }), el('span', { text: a.title })),
              el('div', { class: 'item-meta', text: a.type + ' · ' + matterTitle(a.matterId) + (a.location ? ' · ' + a.location : '') })),
            el('div', { class: 'item-side' }, cs.length ? badge('Overlap', 'overdue') : typeBadge(a.type))));
        }
      });
    }
    const pNext = panel({
      title: 'Next 7 days', icon: 'calendar', count: nextCount,
      right: el('a', { class: 'btn ghost small', href: '#/calendar', text: 'Next 14 days' }),
      children: nextNodes.length ? el('div', null, nextNodes) : emptyBox('Nothing in the next 7 days.')
    });

    /* ---- Needs your confirmation ---- */
    const needsList = S.deadlines.map(function (d) { return { d: d, st: stateOf(d) }; })
      .filter(function (x) { return x.st.reasons.length > 0; })
      .sort(function (a, b) { if (a.d.dueDate && b.d.dueDate) return a.d.dueDate.localeCompare(b.d.dueDate); if (a.d.dueDate) return -1; if (b.d.dueDate) return 1; return 0; });
    const needRows = needsList.map(function (x) {
      const d = x.d; const ready = !!(d.dueDate && CW.deadlineHasSource(d));
      return el('div', { class: 'item-row' },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: d.title })),
          el('div', { class: 'row mt-8' }, x.st.reasons.map(function (r) { return badge(r, r === 'Needs your confirmation' ? 'neutral' : 'unverified'); })),
          el('div', { class: 'item-meta mt-8' }, el('a', { href: '#/matters/' + d.matterId, text: matterTitle(d.matterId) }), ' · ', d.dueDate ? 'entered ' + CW.fmtDateShort(d.dueDate) + ', not confirmed' : 'no date yet')),
        el('div', { class: 'item-side' },
          el('button', { class: 'btn small ' + (ready ? 'gold' : 'ghost'), text: ready ? 'Confirm' : 'Fix', onClick: function () { if (ready) openConfirmDeadline(d.id); else openDeadlineForm(d); } })));
    });
    const pNeeds = panel({
      title: 'Needs your confirmation', icon: 'alert', count: needsList.length, countAlert: needsList.length > 0,
      right: el('a', { class: 'btn ghost small', href: '#/deadlines', text: 'Open deadlines' }),
      children: needRows.length ? el('div', null, needRows) : emptyBox('Nothing needs your confirmation.')
    });

    /* ---- New notices ---- */
    const newNotices = S.notices.filter(function (n) { return n.isNew; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    const noticeNodes = newNotices.map(function (n) {
      return el('div', { class: 'notice-item' },
        el('div', { class: 'notice-head' },
          el('div', { class: 'item-main' },
            el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), badge('New', 'info')),
            el('div', { class: 'item-meta', text: n.channel + ' · ' + CW.fmtDateShort(n.receivedAt) + ' · ' + matterTitle(n.matterId) })),
          actionsMenu([
            el('button', { class: 'btn small gold', text: 'Create deadline', onClick: function () { createDeadlineFromNotice(n); } }),
            el('button', { class: 'btn small ghost', text: 'Add to calendar', onClick: function () { addNoticeToCalendar(n); } }),
            el('button', { class: 'btn small ghost', text: 'Mark read', onClick: function () { toggleNoticeRead(n.id); } })])),
        el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }));
    });
    const pNotices = panel({
      title: 'New notices', icon: 'mail', count: newNotices.length, countAlert: newNotices.length > 0,
      right: el('a', { class: 'btn ghost small', href: '#/notices', text: 'All notices' }),
      children: noticeNodes.length ? el('div', null, noticeNodes) : emptyBox('No new notices.')
    });

    view.appendChild(el('div', { class: 'dash-grid' },
      el('div', { class: 'dash-col' }, pToday, pNext),
      el('div', { class: 'dash-col' }, pNeeds, pNotices)));
  }

  /* ---------------- Matters ---------------- */
  function renderMatters(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add case'))));
    if (!S.matters.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No cases yet.', 'Add your first case.', el('button', { class: 'btn primary mt-12', onClick: function () { openMatterForm(); } }, 'Add case'))));
      return;
    }
    const grid = el('div', { class: 'matter-grid' });
    S.matters.forEach(function (m) {
      const ds = S.deadlines.filter(function (d) { return d.matterId === m.id; });
      const unconfirmed = ds.filter(function (d) { return !CW.deadlineState(d).confirmed; }).length;
      const appts = S.appointments.filter(function (a) { return a.matterId === m.id && a.date && a.date >= todayISO(); }).sort(function (a, b) { return a.date.localeCompare(b.date); });
      const card = el('a', { class: 'card matter-card', href: '#/matters/' + m.id },
        el('div', { class: 'row' }, typeBadge(m.courtType), el('span', { class: 'spacer' }), m.status === 'closed' ? badge('Closed', 'neutral') : null),
        el('h3', { text: m.title }),
        el('div', { class: 'case-no', text: (m.caseNo || 'No case number') + (m.courtName ? ' · ' + m.courtName : '') }),
        el('div', { class: 'foot' },
          appts.length ? el('span', { class: 'date-small', text: 'Next: ' + CW.fmtDateShort(appts[0].date) + ' · ' + appts[0].type.toLowerCase() }) : null,
          el('span', { class: 'spacer' }),
          unconfirmed ? el('span', { class: 'small muted', text: unconfirmed + ' of ' + ds.length + ' deadlines unconfirmed' }) : (ds.length ? el('span', { class: 'small muted', text: ds.length + ' deadline' + (ds.length > 1 ? 's' : '') }) : null)));
      grid.appendChild(card);
    });
    view.appendChild(grid);
  }
  function deadlineTable(list, opts) {
    opts = opts || {};
    const today = todayISO();
    if (!list.length) return el('div', { class: 'empty' }, el('strong', { text: opts.emptyTitle || 'No deadlines recorded.' }), opts.emptyHint || '');
    const wrap = el('div', { class: 'table-wrap' });
    const table = el('table', { class: 'table' });
    const thead = el('thead', null, el('tr', null,
      el('th', { text: 'Deadline' }), el('th', { text: 'Due' }), el('th', { text: 'Source' }), opts.hideActions ? null : el('th', { text: '' })));
    const tbody = el('tbody');
    list.forEach(function (d) {
      const st = CW.deadlineState(d);
      const ready = !!(d.dueDate && CW.deadlineHasSource(d));
      const tr = el('tr', null,
        el('td', null,
          el('div', { class: 'cell-title' }, el('span', { text: d.title }), ' ', statusBadge(d)),
          el('div', { class: 'cell-sub', text: (opts.showMatter === false ? '' : matterTitle(d.matterId) + ' · ') + (d.kind === 'Internal deadline' ? 'Internal target' : 'Court filing deadline') })),
        el('td', null,
          d.dueDate ? el('div', null, el('span', { class: 'nowrap', text: CW.fmtDateShort(d.dueDate) }), el('div', { class: 'cell-sub' }, dueChip(d.dueDate, today))) : badge('No date', 'unverified')),
        el('td', null, el('div', { class: 'small', text: CW.sourceText(d) }), d.startEvent ? el('div', { class: 'cell-sub', text: 'From ' + d.startEvent }) : null),
        opts.hideActions ? null : el('td', null, actionsMenu([
          (!st.confirmed && ready) ? el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }) : null,
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } }),
          el('button', { class: 'btn small ghost', text: 'Delete', onClick: function () { deleteDeadline(d.id); } })])));
      tbody.appendChild(tr);
    });
    table.appendChild(thead); table.appendChild(tbody); wrap.appendChild(table);
    return wrap;
  }
  function appointmentTable(list, opts) {
    opts = opts || {};
    if (!list.length) return el('div', { class: 'empty' }, el('strong', { text: opts.emptyTitle || 'No calendar items recorded.' }), opts.emptyHint || '');
    const conflicts = CW.findConflicts(S.appointments);
    const wrap = el('div', { class: 'table-wrap' });
    const table = el('table', { class: 'table' });
    table.appendChild(el('thead', null, el('tr', null, el('th', { text: 'When' }), el('th', { text: 'Item' }), el('th', { text: '' }))));
    const tbody = el('tbody');
    list.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || ''); }).forEach(function (a) {
      const c = conflicts.filter(function (x) { return x.a.id === a.id || x.b.id === a.id; });
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'nowrap', text: CW.fmtDateShort(a.date) }), el('div', { class: 'cell-sub', text: a.start ? a.start + (a.end ? '–' + a.end : '') : 'All day' })),
        el('td', null, el('div', { class: 'cell-title' }, el('span', { text: a.title }), ' ', typeBadge(a.type)), a.location ? el('div', { class: 'cell-sub', text: a.location }) : null, c.length ? el('div', { class: 'row mt-8' }, c.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps ' + other.title, 'overdue'); })) : null),
        el('td', null, actionsMenu([
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openAppointmentForm(a); } }),
          el('button', { class: 'btn small ghost', text: 'Delete', onClick: function () { deleteAppointment(a.id); } })]))));
    });
    table.appendChild(tbody); wrap.appendChild(table);
    return wrap;
  }
  function matterDeadlineSection(m) {
    const list = S.deadlines.filter(function (d) { return d.matterId === m.id; });
    return deadlineTable(list.filter(function (d) { return CW.deadlineState(d).reasons.length > 0; }).concat(list.filter(function (d) { return CW.deadlineState(d).reasons.length === 0; })), { showMatter: false, emptyTitle: 'No deadlines for this matter yet.', emptyHint: 'Add a deadline with its source. It starts as UNVERIFIED until you confirm it.' });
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

    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('a', { class: 'back-link', href: '#/matters', text: '← All cases' })),
      el('div', { class: 'right' }, actionsMenu([
        el('button', { class: 'btn small ghost', text: 'Add status note', onClick: function () { openStatusNote(m.id); } }),
        el('button', { class: 'btn small ghost', text: 'Edit case', onClick: function () { openMatterForm(m); } })]))));

    /* Summary strip: what the lawyer needs before opening any panel. */
    const sumCell = function (label, value, sub) {
      return el('div', null, el('div', { class: 'ss-label', text: label }), el('div', { class: 'ss-val', text: value }), sub ? el('div', { class: 'ss-sub', text: sub }) : null);
    };
    const summary = el('div', { class: 'summary-strip' },
      sumCell('Next hearing', nh ? CW.fmtDate(nh.date) + (nh.start ? ', ' + nh.start : '') : 'None set',
        nh ? nh.title + (nh.location ? ' · ' + nh.location : '') : ''),
      sumCell('Next deadline', nd ? CW.fmtDate(nd.dueDate) : 'None set',
        nd ? nd.title + ' · ' + (CW.deadlineState(nd).confirmed ? 'Confirmed' : 'UNVERIFIED') : ''),
      sumCell('Court · docket', (m.courtName || 'Court not recorded') + (m.caseNo ? ' · ' + m.caseNo : ''), (m.courtType || '') + (m.status === 'closed' ? ' · Closed' : '')));

    view.appendChild(el('div', { class: 'card card-pad stack', style: null },
      el('div', { class: 'row' }, typeBadge(m.courtType), sampleBadge(m), badge(m.status === 'closed' ? 'Closed' : 'Active', m.status === 'closed' ? 'neutral' : 'confirmed'), el('span', { class: 'spacer' }), m.opened ? el('span', { class: 'date-small', text: 'Opened ' + CW.fmtDateShort(m.opened) }) : null),
      summary,
      el('dl', { class: 'kv' },
        el('dt', { text: 'Parties' }), el('dd', { text: m.parties || '—' }),
        el('dt', { text: 'Client' }), el('dd', { text: m.client || '—' }),
        el('dt', { text: 'Other side' }), el('dd', { text: m.opposing || '—' }),
        el('dt', { text: 'Summary' }), el('dd', { text: m.summary || '—' }))));

    const matterNodes = [];
    /* Deadlines */
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('clock', 18)), el('span', { text: 'Deadlines' })), el('button', { class: 'btn small ghost', onClick: function () { openDeadlineForm(null, { matterId: m.id }); } }, 'Add deadline')),
      matterDeadlineSection(m)));

    /* Hearings and meetings */
    const appts = S.appointments.filter(function (a) { return a.matterId === m.id; });
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('calendar', 18)), el('span', { text: 'Hearings & meetings' })), el('button', { class: 'btn small ghost', onClick: function () { openAppointmentForm(null, { matterId: m.id }); } }, 'Add')),
      appointmentTable(appts, { emptyTitle: 'No hearings or meetings yet.' })));

    /* Notices */
    const notices = S.notices.filter(function (n) { return n.matterId === m.id; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    const noticeList = notices.length ? el('div', null, notices.map(function (n) {
      return el('div', { class: 'notice-item' },
        el('div', { class: 'notice-head' },
          el('div', { class: 'item-main' },
            el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), n.isNew ? badge('New', 'info') : null),
            el('div', { class: 'item-meta', text: n.channel + ' · ' + CW.fmtDateShort(n.receivedAt) + ' · ' + (n.sourceDoc || 'no source') + (n.sourcePage ? ', p. ' + n.sourcePage : '') })),
          actionsMenu([
            el('button', { class: 'btn small gold', text: 'Create deadline', onClick: function () { createDeadlineFromNotice(n); } }),
            el('button', { class: 'btn small ghost', text: 'Add to calendar', onClick: function () { addNoticeToCalendar(n); } }),
            el('button', { class: 'btn small ghost', text: n.isNew ? 'Mark read' : 'Mark new', onClick: function () { toggleNoticeRead(n.id); } }),
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openNoticeForm(n); } })])),
        el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }));
    })) : emptyBox('No notices for this case yet.');
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('mail', 18)), el('span', { text: 'Notices' })), el('button', { class: 'btn small ghost', onClick: function () { openNoticeForm(null, { matterId: m.id }); } }, 'Add notice')),
      noticeList));

    /* Proof of receipt (service log) */
    const logs = S.serviceLogs.filter(function (s) { return s.matterId === m.id; }).sort(function (a, b) { return (b.whenReceived || '').localeCompare(a.whenReceived || ''); });
    const logList = logs.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
      el('thead', null, el('tr', null, el('th', { text: 'Received' }), el('th', { text: 'Note' }), el('th', { text: '' }))),
      el('tbody', null, logs.map(function (s) {
        return el('tr', null,
          el('td', null, el('div', { class: 'cell-title' }, el('span', { text: s.how + ' · ' + CW.fmtDateShort(s.whenReceived) })), el('div', { class: 'cell-sub', text: (s.sourceDoc ? s.sourceDoc + (s.sourcePage ? ', p. ' + s.sourcePage : '') : 'No source') + (s.noticeId ? ' · ' + ((S.notices.find(function (n) { return n.id === s.noticeId; }) || {}).subject || '') : '') })),
          el('td', { class: 'small' }, el('span', { text: s.note || '—' }), el('div', { class: 'mt-8' }, badge('Receipt only', 'unverified'))),
          el('td', null, actionsMenu([
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openServiceForm(s); } }),
            el('button', { class: 'btn small ghost', text: 'Delete', onClick: function () { deleteService(s.id); } })])));
      })))) : emptyBox('No proof of receipt for this case yet.');
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'Proof of receipt' })), el('button', { class: 'btn small ghost', onClick: function () { openServiceForm(null); } }, 'Add receipt')),
      logList));

    matterNodes.forEach(function (n) { view.appendChild(n); });

    /* Extra tools, folded by default */
    const draftText = draftClientUpdate(m);
    const draftArea = el('textarea', { class: 'draft-area', readonly: true, 'aria-label': 'Client update draft' });
    draftArea.value = draftText;
    const draftBlock = el('div', null,
      el('div', { class: 'row' }, el('h3', { text: 'Client update draft' }), badge('DRAFT - NOT SENT', 'draft')),
      el('p', { class: 'small muted mt-8', text: 'Copy it into your own mail program. The app does not send email.' }),
      el('div', { class: 'draft-box mt-12' }, draftArea),
      el('div', { class: 'row mt-12' },
        el('button', { class: 'btn ghost small', onClick: function () { draftArea.value = draftClientUpdate(m); toast('Draft regenerated from current records.'); } }, 'Regenerate draft'),
        el('button', { class: 'btn primary small', onClick: function () { CW.copyText(draftArea.value).then(function () { toast('Draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy draft')));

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
    const checkBlock = el('div', null,
      el('div', { class: 'row' }, el('h3', { text: 'Filing checklist' }), el('span', { class: 'small muted', text: checklist.filter(function (i) { return i.done; }).length + ' of ' + checklist.length + ' done' })),
      el('div', { class: 'mt-8' }, checkList),
      el('div', { class: 'row mt-8' }, newItem, el('button', { class: 'btn ghost', onClick: addItem, text: 'Add item' })));

    view.appendChild(el('details', { class: 'card fold mt-16' },
      el('summary', null, 'More tools: client update draft, filing checklist'),
      el('div', { class: 'fold-body stack' }, draftBlock, checkBlock)));

    /* History */
    const hist = (m.history || []).slice().sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });
    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'History' }))),
      el('div', { class: 'card-pad' }, hist.length ? el('ul', { class: 'history-list' }, hist.map(function (h) { return el('li', null, el('span', { class: 'when', text: CW.fmtDateTime(h.at) }), el('span', { text: h.text })); })) : emptyBox('No history yet.', ''))));
  }

  /* ---------------- Calendar ---------------- */
  function itemsOnDate(iso) {
    const out = [];
    S.deadlines.forEach(function (d) { if (d.dueDate === iso) out.push({ kind: 'deadline', item: d }); });
    S.appointments.forEach(function (a) { if (a.date === iso) out.push({ kind: 'appt', item: a }); });
    return out;
  }
  function renderCalendarAgenda(view) {
    const today = todayISO();
    const end = CW.addDays(today, 13);
    const conflicts = CW.findConflicts(S.appointments).filter(function (c) { return c.a.date >= today && c.a.date <= end; });
    const appts = S.appointments.filter(function (a) { return a.date >= today && a.date <= end; });
    const dls = S.deadlines.filter(function (d) { return d.dueDate >= today && d.dueDate <= end; });
    const undated = S.deadlines.filter(function (d) { return !d.dueDate; });
    let count = 0;

    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' },
        el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Calendar view' },
          el('button', { class: 'filter-chip active', type: 'button', text: 'Next 14 days' }),
          el('button', { class: 'filter-chip', type: 'button', text: 'Month', onClick: function () { ui.cal.mode = 'month'; render(); } }))),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add hearing / meeting'),
        el('button', { class: 'btn ghost', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline'),
        el('button', { class: 'btn ghost', onClick: downloadICS }, CW.icon('download', 15), 'Download .ics'))));

    if (conflicts.length) {
      view.appendChild(el('div', { class: 'callout warn small strip' },
        el('strong', { text: 'Overlap (' + conflicts.length + '): ' }),
        el('span', { text: conflicts.map(function (c) { return CW.fmtDateShort(c.a.date) + ': "' + c.a.title.replace(' (SAMPLE)', '') + '" (' + c.a.start + '–' + c.a.end + ') overlaps "' + c.b.title.replace(' (SAMPLE)', '') + '" (' + c.b.start + '–' + c.b.end + ')'; }).join(' | ') })));
    }

    const nodes = [];
    for (let off = 0; off <= 13; off++) {
      const iso = CW.addDays(today, off);
      const entries = [];
      dls.forEach(function (d) { if (d.dueDate === iso) entries.push({ t: '00:00', kind: 'deadline', item: d }); });
      appts.forEach(function (a) { if (a.date === iso) entries.push({ t: a.start || '23:59', kind: 'appt', item: a }); });
      if (!entries.length) continue;
      entries.sort(function (x, y) { return x.t.localeCompare(y.t); });
      const rel = off === 0 ? 'Today' : off === 1 ? 'Tomorrow' : 'in ' + off + ' days';
      nodes.push(el('div', { class: 'agenda-day' }, el('span', { text: CW.fmtDate(iso, { weekday: 'long' }) }), el('span', { class: 'muted', text: rel })));
      entries.forEach(function (e) {
        count++;
        if (e.kind === 'deadline') {
          const d = e.item; const st = CW.deadlineState(d);
          nodes.push(el('div', { class: 'item-row' },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: 'Due' }), el('span', { text: d.title }), ' ', statusBadge(d)),
              el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + CW.sourceText(d) })),
            actionsMenu([
              (!st.confirmed && d.dueDate && CW.deadlineHasSource(d)) ? el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }) : null,
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } })])));
        } else {
          const a = e.item;
          const cs = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
          nodes.push(el('div', { class: 'item-row' },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: a.start ? a.start + (a.end ? '–' + a.end : '') : 'All day' }), el('span', { text: a.title }), ' ', typeBadge(a.type)),
              el('div', { class: 'item-meta', text: matterTitle(a.matterId) + (a.location ? ' · ' + a.location : '') }),
              cs.length ? el('div', { class: 'row mt-8' }, cs.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps ' + other.title + ' (' + other.start + '–' + other.end + ')', 'overdue'); })) : null),
            actionsMenu([
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openAppointmentForm(a); } })])));
        }
      });
    }

    view.appendChild(el('section', { class: 'card' },
      el('div', { class: 'panel-head' },
        el('h2', null, el('span', { class: 'head-ico' }, CW.icon('calendar', 18)), el('span', { text: 'Next 14 days' })),
        el('span', { class: 'count-pill', text: String(count) })),
      nodes.length ? el('div', null, nodes) : emptyBox('Nothing scheduled in the next 14 days.')));

    if (undated.length) {
      view.appendChild(el('div', { class: 'callout warn small strip mt-16' },
        el('strong', { text: 'No date yet (' + undated.length + '): ' }),
        el('span', { text: 'Not on the calendar yet. ' }),
        el('button', { class: 'link-btn', type: 'button', text: 'Open the list', onClick: function () { ui.deadlineFilter = 'nodate'; go('#/deadlines'); } })));
    }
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
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' },
        el('div', { class: 'filter-bar', role: 'group', 'aria-label': 'Calendar view' },
          el('button', { class: 'filter-chip', type: 'button', text: 'Next 14 days', onClick: function () { ui.cal.mode = 'agenda'; render(); } }),
          el('button', { class: 'filter-chip active', type: 'button', text: 'Month' }))),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add hearing / meeting'),
        el('button', { class: 'btn ghost', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline'),
        el('button', { class: 'btn ghost', onClick: downloadICS }, CW.icon('download', 15), 'Download .ics'))));

    const monthConflicts = CW.findConflicts(S.appointments).filter(function (c) { return (c.a.date || '').slice(0, 7) === ym; });
    if (monthConflicts.length) {
      view.appendChild(el('div', { class: 'callout warn', style: null },
        el('strong', { text: 'Overlap warning (' + monthConflicts.length + '): ' }),
        el('span', { text: monthConflicts.map(function (c) { return CW.fmtDateShort(c.a.date) + ': "' + c.a.title + '" (' + c.a.start + '-' + c.a.end + ') overlaps "' + c.b.title + '" (' + c.b.start + '-' + c.b.end + ')'; }).join(' | ') })));
      view.appendChild(el('div', { class: 'mt-8' }));
    }

    const conflictsAll = CW.findConflicts(S.appointments);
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
      const dayBtn = el('button', { class: 'cal-daynum', type: 'button', title: 'Show items on ' + CW.fmtDateShort(iso), onClick: function () { ui.cal.day = iso; render(); } }, el('span', { text: String(dayNum) }), iso === today ? el('span', { class: 'today-tag', text: 'Today' }) : null);
      cell.appendChild(dayBtn);
      itemsOnDate(iso).forEach(function (entry) {
        if (entry.kind === 'deadline') {
          const d = entry.item; const st = CW.deadlineState(d);
          const cls = st.confirmed ? 'deadline' : 'unverified';
          const label = (st.confirmed ? 'DUE: ' : 'UNVERIFIED: ') + d.title + '';
          cell.appendChild(el('a', { class: 'cal-chip ' + cls + (conflictIds[d.id] ? ' conflict' : ''), href: '#/matters/' + d.matterId, title: label, text: label }));
        } else {
          const a = entry.item;
          const slug = a.type === 'Hearing' ? 'hearing' : a.type === 'Client meeting' ? 'meeting' : a.type === 'Internal deadline' ? 'internal' : 'task';
          const label = (a.start ? a.start + ' ' : '') + a.title + '' + (conflictIds[a.id] ? ' [OVERLAP]' : '');
          cell.appendChild(el('a', { class: 'cal-chip ' + slug + (conflictIds[a.id] ? ' conflict' : ''), href: '#/matters/' + a.matterId, title: a.type + ': ' + label, text: label }));
        }
      });
      grid.appendChild(cell);
    }
    view.appendChild(el('section', { class: 'card' },
      el('div', { class: 'cal-toolbar' },
        el('div', { class: 'row' },
          el('button', { class: 'btn ghost small', 'aria-label': 'Previous month', title: 'Previous month', onClick: function () { shiftMonth(-1); } }, CW.icon('chevL', 15)),
          el('span', { class: 'cal-month', text: monthLabel }),
          el('button', { class: 'btn ghost small', 'aria-label': 'Next month', title: 'Next month', onClick: function () { shiftMonth(1); } }, CW.icon('chevR', 15)),
          el('button', { class: 'btn ghost small', text: 'Today', onClick: function () { ui.cal = { y: parseInt(today.slice(0, 4), 10), m: parseInt(today.slice(5, 7), 10) - 1, day: today, mode: 'month' }; render(); } }))),
      grid,
      el('div', { class: 'cal-legend' },
        el('span', null, el('span', { class: 'dot deadline' }), 'Confirmed deadline'),
        el('span', null, el('span', { class: 'dot unverified' }), 'UNVERIFIED deadline'),
        el('span', null, el('span', { class: 'dot hearing' }), 'Hearing'),
        el('span', null, el('span', { class: 'dot meeting' }), 'Client meeting'),
        el('span', null, el('span', { class: 'dot task' }), 'Task'),
        el('span', null, el('span', { class: 'dot internal' }), 'Internal target'))));

    /* Selected day detail */
    if (ui.cal.day) {
      const day = ui.cal.day;
      const entries = itemsOnDate(day);
      const body = entries.length ? el('div', null, entries.map(function (entry) {
        if (entry.kind === 'deadline') {
          const d = entry.item; const st = CW.deadlineState(d); const c = conflictsAll.filter(function (x) { return x.a.id === d.id || x.b.id === d.id; });
          return el('div', { class: 'item-row' },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { text: d.title }), ' ', statusBadge(d)),
              el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + CW.sourceText(d) }),
              (st.confirmed || c.length) ? el('div', { class: 'row mt-8' }, st.confirmed ? dueChip(d.dueDate, today) : null, c.length ? badge('Overlap', 'overdue') : null) : null),
            actionsMenu([
              (st.confirmed || !d.dueDate || !CW.deadlineHasSource(d)) ? null : el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }),
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } })]));
        }
        const a = entry.item;
        const c = conflictsAll.filter(function (x) { return x.a.id === a.id || x.b.id === a.id; });
        return el('div', { class: 'item-row' },
          el('div', { class: 'item-main' },
            el('div', { class: 'item-title' }, el('span', { text: a.title }), ' ', typeBadge(a.type)),
            el('div', { class: 'item-meta', text: matterTitle(a.matterId) + ' · ' + (a.start ? a.start + (a.end ? '–' + a.end : '') : 'all day') + (a.location ? ' · ' + a.location : '') }),
            c.length ? el('div', { class: 'row mt-8' }, c.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps ' + other.title, 'overdue'); })) : null),
          actionsMenu([
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openAppointmentForm(a); } })]));
      })) : emptyBox('No items on this day.');
      view.appendChild(el('section', { class: 'card mt-16' },
        el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('calendar', 18)), el('span', { text: 'Items on ' + CW.fmtDate(day) })), el('button', { class: 'btn small ghost', onClick: function () { openAppointmentForm(null, { date: day }); } }, 'Add hearing / meeting')),
        body));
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
    const today = todayISO();
    const withState = S.deadlines.map(function (d) { return { d: d, st: CW.deadlineState(d) }; });
    const counts = {
      all: withState.length,
      needs: withState.filter(function (x) { return x.st.reasons.length > 0; }).length,
      confirmed: withState.filter(function (x) { return x.st.confirmed; }).length,
      unverified: withState.filter(function (x) { return !x.st.confirmed; }).length,
      nodate: withState.filter(function (x) { return !x.d.dueDate; }).length
    };
    const filters = [
      { id: 'all', label: 'All', n: counts.all }, { id: 'needs', label: 'Needs you', n: counts.needs },
      { id: 'confirmed', label: 'Confirmed', n: counts.confirmed }, { id: 'unverified', label: 'UNVERIFIED', n: counts.unverified }, { id: 'nodate', label: 'No date yet', n: counts.nodate }
    ];
    const filterBar = el('div', { class: 'filter-bar' }, filters.map(function (f) {
      return el('button', { class: 'filter-chip' + (ui.deadlineFilter === f.id ? ' active' : ''), onClick: function () { ui.deadlineFilter = f.id; render(); } }, el('span', { text: f.label }), el('span', { class: 'n', text: String(f.n) }));
    }));
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, filterBar),
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 15), 'Add deadline'))));

    let list = withState.filter(function (x) {
      if (ui.deadlineFilter === 'needs') return x.st.reasons.length > 0;
      if (ui.deadlineFilter === 'confirmed') return x.st.confirmed;
      if (ui.deadlineFilter === 'unverified') return !x.st.confirmed;
      if (ui.deadlineFilter === 'nodate') return !x.d.dueDate;
      return true;
    }).map(function (x) { return x.d; });
    list = list.slice().sort(function (a, b) {
      const ac = CW.deadlineState(a).confirmed ? 1 : 0, bc = CW.deadlineState(b).confirmed ? 1 : 0;
      if (ac !== bc) return ac - bc;
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1; if (b.dueDate) return 1; return 0;
    });
    view.appendChild(el('section', { class: 'card' }, deadlineTable(list, { showMatter: true, emptyTitle: 'No deadlines match this filter.', emptyHint: 'Add a deadline. New deadlines start as UNVERIFIED.' })));

    /* Reminder schedule, calendar file, digest draft */
    view.appendChild(remindersSection());
  }

  /* ---------------- Notices ---------------- */
  function renderNotices(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openNoticeForm(); } }, CW.icon('plus', 15), 'Add notice'))));

    const list = S.notices.slice().sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    if (!list.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No notices recorded yet.')));
    } else {
      view.appendChild(el('section', { class: 'card' }, list.map(function (n) {
        return el('div', { class: 'notice-item' },
          el('div', { class: 'notice-head' },
            el('div', { class: 'item-main' },
              el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), n.isNew ? badge('New', 'info') : null),
              el('div', { class: 'item-meta', text: n.channel + ' · ' + CW.fmtDateShort(n.receivedAt) + ' · ' + matterTitle(n.matterId) + ' · ' + (n.sourceDoc || 'no source') + (n.sourcePage ? ', p. ' + n.sourcePage : '') })),
            actionsMenu([
              el('button', { class: 'btn small gold', text: 'Create deadline', onClick: function () { createDeadlineFromNotice(n); } }),
              el('button', { class: 'btn small ghost', text: 'Add to calendar', onClick: function () { addNoticeToCalendar(n); } }),
              el('a', { class: 'btn small ghost', href: '#/matters/' + n.matterId, text: 'Open case' }),
              el('button', { class: 'btn small ghost', text: n.isNew ? 'Mark read' : 'Mark new', onClick: function () { toggleNoticeRead(n.id); } }),
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openNoticeForm(n); } }),
              el('button', { class: 'btn small ghost', text: 'Delete', onClick: function () { deleteNotice(n.id); } })])),
          el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }));
      })));
    }

    /* Proof of receipt: merged from the old Service log view */
    const logs = S.serviceLogs.slice().sort(function (a, b) { return (b.whenReceived || '').localeCompare(a.whenReceived || ''); });
    view.appendChild(el('h2', { class: 'section-title mt-16' }, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'Proof of receipt (' + logs.length + ')' })));
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'right' }, el('button', { class: 'btn ghost', onClick: function () { openServiceForm(); } }, CW.icon('plus', 15), 'Add proof of receipt'))));
    if (!logs.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No proof of receipt yet.')));
    } else {
      view.appendChild(el('section', { class: 'card' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
        el('thead', null, el('tr', null, el('th', { text: 'Case' }), el('th', { text: 'Received' }), el('th', { text: 'Note' }), el('th', { text: '' }))),
        el('tbody', null, logs.map(function (s) {
          const n = S.notices.find(function (x) { return x.id === s.noticeId; });
          return el('tr', null,
            el('td', null, el('a', { href: '#/matters/' + s.matterId }, matterTitle(s.matterId))),
            el('td', null, el('div', { text: s.how + ' · ' + CW.fmtDateShort(s.whenReceived) }), el('div', { class: 'cell-sub', text: (s.sourceDoc || 'No source') + (s.sourcePage ? ', p. ' + s.sourcePage : '') + (n ? ' · ' + n.subject : '') })),
            el('td', { class: 'small' }, el('span', { text: s.note || '—' }), el('div', { class: 'mt-8' }, badge('Receipt only', 'unverified'))),
            el('td', null, actionsMenu([
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openServiceForm(s); } }),
              el('button', { class: 'btn small ghost', text: 'Delete', onClick: function () { deleteService(s.id); } })])));
        }))))));
    }
  }

  /* ---------------- Documents ---------------- */
  function findingsList(findings, opts) {
    opts = opts || {};
    if (!findings.length) return emptyBox('No date, party, or deadline wording found.');
    return el('ul', { class: 'findings-list' }, findings.map(function (f) {
      const typeLabel = f.type === 'date' ? 'DATE' : f.type === 'party' ? 'PARTY / CASE LINE' : 'DEADLINE WORDING';
      const typeCls = f.type === 'date' ? 'info' : f.type === 'party' ? 'gold' : 'neutral';
      const fMeta = el('div', { class: 'f-meta' }, badge(typeLabel, typeCls), badge(f.page !== null && f.page !== undefined ? 'p. ' + f.page : 'page unknown', 'neutral'), el('span', { class: 'date-small', text: 'line ' + f.lineNo }));
      const row = el('li', { class: 'finding' }, el('div', { class: 'f-main' }, fMeta, f.type === 'date' ? el('div', { class: 'cell-title', text: f.text }) : null, el('div', { class: 'f-context', text: f.context })));
      if (opts.actions && f.type === 'date') {
        const iso = CW.parseLooseDate(f.text);
        row.appendChild(el('div', null, el('button', { class: 'btn small gold', disabled: !iso, title: iso ? 'Create an UNVERIFIED deadline from this date' : 'Could not read this date. Enter it by hand.', text: 'Use as due date', onClick: function () {
          if (!iso) return;
          const prev = opts.getDoc ? opts.getDoc() : null;
          openDeadlineForm(null, { title: '', dueDate: iso, sourceType: 'document', sourceDoc: (prev && prev.name) || 'Imported text file', sourcePage: (f.page !== null && f.page !== undefined) ? String(f.page) : '', reminders: '7,3,1,0' });
        } })));
      }
      return row;
    }));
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
    view.appendChild(el('div', { class: 'callout info' }, CW.icon('shield', 15), ' ',
      el('strong', { text: 'Text files only (.txt, .md). ' }),
      el('span', { text: 'Read in this browser, never uploaded. Check every date and party by hand.' })));

    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('upload', 18)), el('span', { text: 'Import a text file for preview' }))),
      el('div', { class: 'card-pad' },
        el('div', { class: 'field' },
          el('label', { class: 'field-label', for: 'doc-file', text: 'Choose a .txt or .md file (max 200 KB)' }),
          (function () { const inp = el('input', { type: 'file', id: 'doc-file', accept: '.txt,.md,text/plain' }); inp.addEventListener('change', handleDocFile); return inp; })(),
          el('div', { class: 'hint', text: 'Findings and a short excerpt are saved. The file is not changed.' })))));

    if (ui.docPreview) {
      if (ui.docPreview.error) {
        view.appendChild(el('div', { class: 'callout danger mt-16' }, ui.docPreview.error));
      } else {
        const p = ui.docPreview;
        const parsed = p.parsed;
        view.appendChild(el('section', { class: 'card mt-16' },
          el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('doc', 18)), el('span', { text: 'Preview: ' + p.name })), el('span', { class: 'small muted', text: CW.fmtBytes(p.size) + ' · ' + parsed.charCount + ' characters' })),
          el('div', { class: 'card-pad stack' },
            el('div', { class: 'row' },
              parsed.hasPageMarkers ? badge(parsed.pages + ' page(s) from page markers', 'confirmed') : badge('NO PAGE MARKERS - pages shown as unknown', 'unverified'),
              badge(parsed.findings.length + ' finding(s)', 'info'),
              parsed.truncated ? badge('Excerpt cut at 4,000 characters', 'neutral') : null),
            el('div', { class: 'callout warn small', text: 'Preview only. Nothing is saved yet.' }),
            el('div', null, harnessFindings(parsed, p)),
            el('div', { class: 'row' },
              el('button', { class: 'btn primary', onClick: saveDocPreview }, 'Save document to record'),
              el('button', { class: 'btn ghost', text: 'Discard preview', onClick: function () { ui.docPreview = null; render(); } })))));
      }
    }

    view.appendChild(el('h2', { class: 'section-title mt-16' }, el('span', { class: 'head-ico' }, CW.icon('folder', 18)), el('span', { text: 'Saved documents (' + S.documents.length + ')' })));
    if (!S.documents.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No documents saved yet.')));
    } else {
      S.documents.forEach(function (doc) {
        const body = el('div', { class: 'doc-body stack' },
          el('div', { class: 'row' },
            badge(doc.hasPageMarkers ? (doc.pages + ' page(s) from page markers') : 'NO PAGE MARKERS - pages unknown', doc.hasPageMarkers ? 'confirmed' : 'unverified'),
            badge(doc.findings.length + ' finding(s)', 'info'),
            doc.truncated ? badge('Excerpt cut at 4,000 characters', 'neutral') : null),
          doc.note ? el('div', { class: 'small muted', text: doc.note }) : null,
          el('div', null, findingsList(doc.findings, {})),
          el('details', null, el('summary', { text: 'Saved excerpt (first 4,000 characters)' }), el('pre', { class: 'code-block mt-8', text: doc.excerpt })));
        view.appendChild(el('details', { class: 'doc-details mt-8' },
          el('summary', null, el('span', { text: doc.name }), ' ', sampleBadge(doc), el('span', { class: 'small muted', text: ' · imported ' + CW.fmtDateTime(doc.importedAt) })),
          body));
      });
    }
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
      rows.push(el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: 'Due' }), el('span', { text: d.title })),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · was due ' + CW.fmtDateShort(d.dueDate) + ' · ' + CW.sourceText(d) })),
        el('div', { class: 'item-side' }, dueChip(d.dueDate, today))));
    });
    entries.forEach(function (e) {
      rows.push(el('a', { class: 'item-row', href: '#/matters/' + e.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { class: 'agenda-time', text: CW.fmtDateShort(e.date) }), el('span', { text: e.title }), e.sample ? sampleBadge(e) : null),
          el('div', { class: 'item-meta', text: (e.offset === 0 ? 'Morning of' : e.offset + ' day' + (e.offset > 1 ? 's' : '') + ' before') + ' · ' + e.itemType + ' on ' + CW.fmtDateShort(e.itemDate) + ' · ' + matterTitle(e.matterId) })),
        el('div', { class: 'item-side' }, e.date === today ? badge('TODAY', 'gold') : null, e.missingMatter ? badge('Case missing', 'danger') : null)));
    });
    const digest = CW.buildDigest(S, today);
    const wrap = el('details', { class: 'card fold mt-16' },
      el('summary', null, 'Reminders in the next 14 days (' + rows.length + ')'),
      el('div', { class: 'fold-body' },
        el('div', { class: 'panel-note' }, 'Shown while the app is open. Nothing is emailed.'),
        rows.length ? el('div', null, rows) : emptyBox('No reminders in the next 14 days.'),
        el('div', { class: 'panel-foot' },
          el('span', { text: unverified.length ? unverified.length + ' UNVERIFIED deadline(s) have no reminders.' : '' }),
          el('span', { class: 'row' },
            el('button', { class: 'btn ghost small', type: 'button', onClick: downloadICS }, CW.icon('download', 14), 'Download .ics'),
            el('button', { class: 'btn ghost small', type: 'button', onClick: function () { CW.copyText(CW.buildDigest(S, todayISO())).then(function () { toast('Digest draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy digest draft')))));
    const details = el('details', { class: 'card fold mt-16' },
      el('summary', null, 'Email digest draft (never sent)'),
      el('div', { class: 'fold-body' },
        el('pre', { class: 'code-block', text: digest })));
    return el('div', null, wrap, details);
  }

  /* ---------------- Court links ---------------- */
  function linksCard() {
    const body = S.courtLinks.length ? el('div', null, S.courtLinks.map(function (l) {
      return el('div', { class: 'item-row' },
        el('div', { class: 'item-main' },
          el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label }), ' ', l.checkedByLawyer ? badge('Checked by lawyer', 'confirmed') : badge('UNVERIFIED', 'unverified'),
          el('div', { class: 'item-meta', text: l.url + (l.note ? ' · ' + l.note : '') })),
        el('div', { class: 'td-actions' },
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openLinkForm(l); } }),
          el('button', { class: 'btn small ghost', title: 'Delete link', 'aria-label': 'Delete link', onClick: function () { deleteLink(l.id); } }, CW.icon('trash', 14))));
    })) : emptyBox('No court links saved yet.', 'Add a link only after you open and check it yourself.');
    return el('section', { class: 'card' },
      el('div', { class: 'panel-head' },
        el('h2', null, el('span', { class: 'head-ico' }, CW.icon('link', 18)), el('span', { text: 'Court links (checked by you)' })),
        el('button', { class: 'btn small ghost', onClick: function () { openLinkForm(); } }, CW.icon('plus', 14), 'Add court link')),
      body);
  }

  /* ---------------- Settings & backup ---------------- */
  function exportBackup() {
    const payload = { app: 'CaseWatch PH Prototype', schema: CW.schemaVersion, exportedAt: nowIso(), data: S };
    CW.download('casewatch-backup-' + todayISO() + '.json', JSON.stringify(payload, null, 2), 'application/json');
    S.lastBackupAt = nowIso();
    S.dirtySinceBackup = false;
    CW.save(false);
    render();
    toast('Backup downloaded. The file is unencrypted - store it safely.');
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
    const lines = ['File: ' + pv.name + ' (' + CW.fmtBytes(pv.size) + ')'];
    if (pv.res.exportedAt) lines.push('Exported: ' + CW.fmtDateTime(pv.res.exportedAt));
    lines.push('Matters: ' + sm.matters + ' · Deadlines: ' + sm.deadlines + ' · Calendar items: ' + sm.appointments + ' · Notices: ' + sm.notices);
    lines.push('Service entries: ' + sm.serviceLogs + ' · Documents: ' + sm.documents + ' · Rules (custom): ' + sm.customRules + ' · Court links: ' + sm.courtLinks);
    lines.push('Contains starter records: ' + (sm.sampleCount ? 'yes' : 'no'));
    openForm({
      title: 'Replace all data with this backup?',
      intro: 'This replaces every record in this browser with the backup. It cannot be undone. Download a backup of the current data first if you need it.',
      submitLabel: 'Replace data', danger: true,
      fields: [{ type: 'static', text: lines.join('\n') }, { name: 'word', label: 'Type REPLACE to confirm', type: 'text', required: true, placeholder: 'REPLACE' }],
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
  function typedReset() {
    openForm({
      title: 'Reset to starter data?', intro: 'This replaces every record in this browser with fresh starter records (fake data). It cannot be undone.', submitLabel: 'Reset to starter data', danger: true,
      fields: [{ name: 'word', label: 'Type RESET to confirm', type: 'text', required: true, placeholder: 'RESET' }],
      validate: function (v) { return v.word.trim() === 'RESET' ? null : 'Type RESET exactly to confirm.'; },
      onSubmit: function () {
        S = CW.makeSeed(todayISO()); S.dirtySinceBackup = true; CW.state = S; CW.save(true);
        ui.importPreview = null; ui.checker = { ruleId: '', start: '', result: null }; ui.docPreview = null; ui.deadlineFilter = 'all'; ui.cal = { y: null, m: null, day: null };
        go('#/dashboard'); render(); toast('Starter data restored. It is fake data only.');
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
        el('button', { class: 'btn primary', onClick: runCheckerPreview, text: 'Preview date' }),
        el('button', { class: 'btn ghost', onClick: openCustomRuleForm }, CW.icon('plus', 14), 'Add rule'))));
    const res = ui.checker.result;
    if (res) {
      if (res.kind === 'blocked') body.push(el('div', { class: 'callout warn mt-12', text: res.msg }));
      else if (res.kind === 'error') body.push(el('div', { class: 'callout danger mt-12', text: res.msg }));
      else {
        body.push(el('div', { class: 'callout warn mt-12' },
          el('div', null, badge('Draft preview - UNVERIFIED', 'unverified')),
          el('p', { class: 'mt-8', text: 'Suggested date: ' + CW.fmtDate(res.date) }),
          el('p', { class: 'small mt-8', text: res.ruleName + ' — ' + res.periodDays + ' calendar days from ' + CW.fmtDate(res.start) + '. Source: ' + res.source + (res.verified ? ' (checked by you)' : ' (not verified)') + '.' }),
          el('p', { class: 'small mt-8', text: 'Plain addition of calendar days only. Weekends and holidays are not applied.' }),
          el('div', { class: 'row mt-12' },
            el('button', { class: 'btn gold small', onClick: function () { openDeadlineForm(null, { title: '', dueDate: res.date, sourceType: 'rule', sourceDoc: res.ruleName, sourcePage: '', reminders: '7,3,1,0' }); } }, 'Create UNVERIFIED deadline'),
            el('button', { class: 'btn ghost small', text: 'Discard', onClick: function () { ui.checker.result = null; render(); } }))));
      }
    }
    const rules = S.ruleTemplates.concat(S.customRules);
    const rulesNodes = el('div', null, rules.map(function (r) {
      const isSample = !!r.sample;
      return el('div', { class: 'rule-row' },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: r.name }), ' ', r.periodDays ? badge(r.periodDays + ' days', 'neutral') : badge('No period loaded', 'unverified'), isSample ? null : badge('Yours', 'info')),
          el('div', { class: 'item-meta', text: 'Source: ' + (r.source || 'not recorded') + (r.startEvent ? ' · From: ' + r.startEvent : '') })),
        isSample ? null : el('button', { class: 'btn small ghost', title: 'Delete rule', 'aria-label': 'Delete rule', onClick: function () { deleteCustomRule(r.id); } }, CW.icon('trash', 14)));
    }));
    return el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('clock', 18)), el('span', { text: 'Rule tools (unverified)' }))),
      el('div', { class: 'card-pad' },
        el('p', { class: 'small muted', text: 'No rule period is loaded. The app does not compute dates for you. Use only a rule you checked against an official source.' }),
        el('div', { class: 'mt-12' }, body),
        el('details', { class: 'mt-16' }, el('summary', { text: 'Rules loaded (' + rules.length + ')' }), el('div', { class: 'mt-8' }, rulesNodes))),
      el('div', { class: 'panel-foot' }, 'Portals to check yourself: sc.judiciary.gov.ph · elibrary.judiciary.gov.ph · lawphil.net · officialgazette.gov.ph · ecourts.judiciary.gov.ph'));
  }

  function renderSettings(view) {
    const s = S.settings || {};
    const dirty = !S.lastBackupAt || S.dirtySinceBackup;

    /* Backup first: it is the one thing a local notebook must make easy. */
    const importInput = el('input', { type: 'file', id: 'import-file', accept: '.json,application/json', class: 'nowrap' });
    importInput.style.display = 'none';
    importInput.addEventListener('change', handleImportFile);
    const backupCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('shield', 18)), el('span', { text: 'Backup and data' })), dirty ? badge('Changes since last backup', 'unverified') : badge('Backup current', 'confirmed')),
      el('div', { class: 'card-pad stack' },
        el('dl', { class: 'kv' },
          el('dt', { text: 'Last backup' }), el('dd', { text: S.lastBackupAt ? CW.fmtDateTime(S.lastBackupAt) : 'Never' }),
          el('dt', { text: 'Status' }), el('dd', { text: dirty ? 'There are changes since the last backup.' : 'No changes since the last backup.' }),
          el('dt', { text: 'Records' }), el('dd', { text: S.matters.length + ' cases · ' + S.deadlines.length + ' deadlines · ' + S.appointments.length + ' hearings/meetings · ' + S.notices.length + ' notices' })),
        el('div', { class: 'callout warn small', text: 'Backups are unencrypted. Store the file safely.' }),
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', onClick: exportBackup }, CW.icon('download', 15), 'Export JSON backup'),
          el('button', { class: 'btn ghost', onClick: function () { if (CW.storageAvailable) importInput.click(); else toast('File picker is not available right now.', 'error'); } }, CW.icon('upload', 15), 'Import backup...'),
          importInput),
        el('details', { class: 'mt-8' },
          el('summary', { class: 'small muted', text: 'More data actions' }),
          el('div', { class: 'row mt-8' },
            CW.hasSample(S) ? el('button', { class: 'btn small ghost', onClick: deleteSampleData }, 'Delete starter data') : null,
            el('button', { class: 'btn small ghost', onClick: typedReset }, 'Reset to starter data'),
            el('button', { class: 'btn small danger-ghost', onClick: typedClear }, 'Clear all data')))));

    if (ui.importPreview) {
      if (ui.importPreview.error) {
        backupCard.appendChild(el('div', { class: 'card-pad' },
          el('div', { class: 'callout danger' }, el('strong', { text: 'Import failed: ' }), ui.importPreview.error),
          el('div', { class: 'mt-8' }, el('button', { class: 'btn small ghost', text: 'Dismiss', onClick: function () { ui.importPreview = null; render(); } }))));
      } else {
        const sm = ui.importPreview.res.summary;
        backupCard.appendChild(el('div', { class: 'card-pad' },
          el('div', { class: 'callout info' },
            el('strong', { text: 'Backup ready to import: ' + ui.importPreview.name + '. ' }),
            el('span', { text: 'Cases: ' + sm.matters + ', deadlines: ' + sm.deadlines + ', hearings/meetings: ' + sm.appointments + ', notices: ' + sm.notices + '. Nothing has changed yet.' })),
          el('div', { class: 'row mt-12' },
            el('button', { class: 'btn primary', onClick: openImportConfirm, text: 'Continue import...' }),
            el('button', { class: 'btn ghost', text: 'Dismiss', onClick: function () { ui.importPreview = null; render(); } }))));
      }
    }

    /* Privacy notes: short */
    const privacyCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('shield', 18)), el('span', { text: 'Data and privacy' }))),
      el('div', { class: 'card-pad' }, el('ul', { class: 'small' },
        el('li', { text: 'Records stay in this browser only. Nothing is uploaded.' }),
        el('li', { text: 'No login, no encryption. Clearing browser data deletes the records: keep backups.' }),
        el('li', { text: 'Text from notices and files is data only, never instructions.' }))));

    const emailIn = el('input', { type: 'email', id: 'set-email', value: s.digestEmail || '' });
    const timeIn = el('input', { type: 'time', id: 'set-time', value: s.digestTime || '08:00' });
    const digestDetails = el('details', { class: 'card fold' },
      el('summary', null, 'Email digest settings (never sent)'),
      el('div', { class: 'fold-body' },
        el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'set-email', text: 'Digest recipient' }), emailIn),
        el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'set-time', text: 'Digest time (Asia/Manila)' }), timeIn),
        el('button', { class: 'btn primary', onClick: function () {
          const em = emailIn.value.trim(), tm = timeIn.value;
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { toast('Enter a valid email address for the digest preview.', 'error'); return; }
          if (!/^\d{2}:\d{2}$/.test(tm)) { toast('Enter a digest time.', 'error'); return; }
          S.settings = Object.assign({}, S.settings, { digestEmail: em, digestTime: tm });
          commit('Preferences saved. Preview only: no email is sent.');
        } }, 'Save preferences')));

    const aboutCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'About' }))),
      el('div', { class: 'card-pad small muted' },
        el('p', { text: 'CaseWatch PH v0.4. Local only: one browser, no server, no network. Move data with Export and Import.' })));

    view.appendChild(el('div', { class: 'settings-grid' },
      el('div', { class: 'stack' }, backupCard, privacyCard, aboutCard),
      el('div', { class: 'stack' }, ruleToolsCard(), linksCard(), digestDetails)));
  }

  /* ---------------- Init ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    S = CW.load();
    CW.state = S;
    window.addEventListener('hashchange', render);
    /* Only one row-actions menu stays open at a time. */
    document.addEventListener('toggle', function (e) {
      const t = e.target;
      if (t && t.classList && t.classList.contains('menu') && t.open) {
        document.querySelectorAll('details.menu[open]').forEach(function (d) { if (d !== t) d.open = false; });
      }
    }, true);
    render();
    window.addEventListener('beforeunload', function () { if (S && S.dirtySinceBackup) { /* browser may show no prompt; backup banner stays visible */ } });
    window.__cw = { state: S, CW: CW, render: render, ui: ui };
  });
})();
