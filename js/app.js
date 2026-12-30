/* CaseWatch PH - prototype app. Local only. No network calls. All record text is rendered with textContent. */
(function () {
  'use strict';
  const CW = window.CW;
  const el = CW.el;
  let S = null;
  const ui = {
    checker: { ruleId: '', start: '', result: null },
    cal: { y: null, m: null, day: null },
    deadlineFilter: 'all',
    docPreview: null,
    importPreview: null,
    lastRoute: null
  };

  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
    { id: 'matters', label: 'Matters', icon: 'folder' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar' },
    { id: 'deadlines', label: 'Deadlines', icon: 'clock' },
    { id: 'notices', label: 'Court notices', icon: 'mail' },
    { id: 'service', label: 'Service log', icon: 'book' },
    { id: 'documents', label: 'Documents', icon: 'doc' },
    { id: 'reminders', label: 'Reminders', icon: 'bell' },
    { id: 'links', label: 'Court links', icon: 'link' },
    { id: 'settings', label: 'Settings & backup', icon: 'gear' }
  ];
  const ROUTES = {
    dashboard: { title: 'Dashboard', sub: 'What needs your attention today' },
    matters: { title: 'Matters', sub: 'All case records in this workspace' },
    calendar: { title: 'Calendar', sub: 'Hearings, meetings, tasks, and deadlines' },
    deadlines: { title: 'Deadlines', sub: 'Every deadline shows its source and needs your confirmation' },
    notices: { title: 'Court notices', sub: 'Notices received by email, personal filing, or mail' },
    service: { title: 'Service log', sub: 'How and when each notice reached you' },
    documents: { title: 'Documents', sub: 'Read approved text files and extract dates with file and page' },
    reminders: { title: 'Reminders', sub: 'In-app list, email digest draft, and calendar file' },
    links: { title: 'Court links', sub: 'Official court pages you checked yourself' },
    settings: { title: 'Settings & backup', sub: 'Preferences, backups, privacy notes, and research status' }
  };

  /* ---------------- Small helpers ---------------- */
  function todayISO() { return CW.manilaToday(); }
  function nowIso() { return new Date().toISOString(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function matterById(id) { return S.matters.find(function (m) { return m.id === id; }) || null; }
  function matterTitle(id) { const m = matterById(id); return m ? m.title : 'Matter not found'; }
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
  function sampleBadge(item) { return item && item.sample ? badge('SAMPLE', 'sample') : null; }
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
    renderNav(r);
    renderTopbar(r);
    renderBanners();
    const view = document.getElementById('view');
    view.replaceChildren();
    view.classList.remove('view-enter');
    void view.offsetWidth;
    view.classList.add('view-enter');
    switch (r.name) {
      case 'dashboard': renderDashboard(view); break;
      case 'matters': if (r.id) renderMatterDetail(view, r.id); else renderMatters(view); break;
      case 'calendar': renderCalendar(view); break;
      case 'deadlines': renderDeadlines(view); break;
      case 'notices': renderNotices(view); break;
      case 'service': renderService(view); break;
      case 'documents': renderDocuments(view); break;
      case 'reminders': renderReminders(view); break;
      case 'links': renderLinks(view); break;
      case 'settings': renderSettings(view); break;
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
      title = m ? m.title : 'Matter not found';
      sub = 'Matter record' + (m && m.sample ? ' · sample record (fake data)' : '');
    }
    const t = todayISO();
    const backupDue = !S.lastBackupAt || S.dirtySinceBackup;
    const backup = el('a', { class: 'meta-chip backup ' + (backupDue ? 'due' : 'ok'), href: '#/settings', title: 'Open settings and backup' },
      CW.icon(backupDue ? 'alert' : 'shield', 14),
      el('span', { text: backupDue ? 'Backup needed' : 'Backup current' }));
    bar.appendChild(el('div', { class: 'topbar-title' }, el('h1', { text: title }), el('p', { text: sub })));
    bar.appendChild(el('div', { class: 'topbar-meta' },
      el('span', { class: 'meta-chip date', title: 'Today in Asia/Manila' }, CW.icon('calendar', 14), el('span', { text: CW.fmtDate(t) + ' · PHT' })),
      el('span', { class: 'meta-chip rules', title: 'No court rule is verified yet' }, CW.icon('alert', 14), el('span', { text: 'Rule data: UNVERIFIED' })),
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
      box.appendChild(el('div', { class: 'banner sample' }, CW.icon('shield', 15), el('span', { text: 'SAMPLE DATA - every seeded record is fake. Do not enter real client data until the rules are verified and you approve the next step.' })));
    }
  }

  /* ---------------- Form dialogs ---------------- */
  function openMatterForm(existing) {
    const m = existing || {};
    openForm({
      title: existing ? 'Edit matter' : 'Add matter',
      intro: existing ? 'Changes are saved in this browser only.' : 'Enter the case details. New records are not marked SAMPLE.',
      submitLabel: existing ? 'Save changes' : 'Add matter',
      fields: [
        { name: 'title', label: 'Matter title', type: 'text', required: true, value: m.title || '', placeholder: 'Example: Client v. Party' },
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
        { name: 'status', label: 'Status', type: 'select', value: m.status || 'active', options: [{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed' }] },
        { name: 'summary', label: 'Short summary', type: 'textarea', value: m.summary || '', rows: 3, hint: 'Used in the client update draft. Keep it factual.' }
      ],
      validate: function (v) { if (!v.title.trim()) return 'Matter title is required.'; return null; },
      onSubmit: function (v) {
        if (existing) {
          existing.title = v.title.trim(); existing.caseNo = v.caseNo.trim(); existing.courtType = v.courtType; existing.courtName = v.courtName.trim();
          existing.parties = v.parties.trim(); existing.status = v.status; existing.summary = v.summary.trim();
          logHistory(existing.id, 'Matter details edited.');
          commit('Matter updated.');
        } else {
          const matter = {
            id: CW.uid('m'), sample: false, title: v.title.trim(), caseNo: v.caseNo.trim(), courtType: v.courtType, courtName: v.courtName.trim(),
            parties: v.parties.trim(), status: v.status, summary: v.summary.trim(), opened: todayISO(),
            checklist: CW.defaultChecklist(), history: [{ at: nowIso(), text: 'Matter created.' }]
          };
          S.matters.push(matter);
          CW.save(true);
          toast('Matter added.');
          go('#/matters/' + matter.id);
        }
      }
    });
  }
  function openStatusNote(matterId) {
    openForm({
      title: 'Add status note', intro: 'Notes are added to the matter history. They cannot be edited later.',
      submitLabel: 'Add note',
      fields: [{ name: 'note', label: 'Status note', type: 'textarea', required: true, rows: 3, placeholder: 'What changed?' }],
      validate: function (v) { return v.note.trim() ? null : 'Write a short note.'; },
      onSubmit: function (v) { logHistory(matterId, v.note.trim()); commit('Status note added.'); }
    });
  }
  function openDeadlineForm(existing, prefill) {
    if (!S.matters.length) { toast('Add a matter first.', 'warn'); openMatterForm(); return; }
    const d = existing || {};
    const p = prefill || {};
    const matterOptions = S.matters.map(function (m) { return { value: m.id, label: m.title + (m.sample ? ' [SAMPLE]' : '') }; });
    openForm({
      title: existing ? 'Edit deadline' : 'Add deadline',
      intro: existing ? 'If you change the date or source of a confirmed deadline, it becomes UNVERIFIED again and needs your confirmation.' : 'New deadlines start as UNVERIFIED. A deadline needs a due date, a source, and your confirmation to become CONFIRMED.',
      submitLabel: existing ? 'Save changes' : 'Add deadline',
      fields: [
        { name: 'matterId', label: 'Matter', type: 'select', required: true, value: d.matterId || p.matterId || S.matters[0].id, options: matterOptions },
        { name: 'title', label: 'Deadline title', type: 'text', required: true, value: d.title || p.title || '', placeholder: 'Example: File answer to complaint' },
        { name: 'kind', label: 'Kind', type: 'select', value: d.kind || 'Filing deadline', options: [{ value: 'Filing deadline', label: 'Filing deadline' }, { value: 'Internal deadline', label: 'Internal deadline' }] },
        { name: 'dueDate', label: 'Due date', type: 'date', value: d.dueDate || p.dueDate || '', hint: 'Leave blank if unknown. A deadline with no date stays UNVERIFIED and stays out of the calendar and reminders.' },
        { name: 'sourceType', label: 'Source type', type: 'select', value: d.sourceType || p.sourceType || 'none', options: [{ value: 'none', label: 'None yet' }, { value: 'document', label: 'Document (notice, order, decision, letter)' }, { value: 'rule', label: 'Rule (from the deadline checker)' }] },
        { name: 'sourceDoc', label: 'Source document or rule name', type: 'text', value: d.sourceDoc || p.sourceDoc || '', placeholder: 'File name or rule name', hint: 'Required before a deadline can be confirmed.' },
        { name: 'sourcePage', label: 'Source page', type: 'text', value: d.sourcePage || p.sourcePage || '', placeholder: 'Example: 4', hint: 'Leave blank if unknown. The app shows "page unknown".' },
        { name: 'startEvent', label: 'What starts the period (optional)', type: 'text', value: d.startEvent || p.startEvent || '', placeholder: 'Example: receipt of order' },
        { name: 'reminders', label: 'Reminder days before the date', type: 'text', value: existing ? (d.reminders || []).join(',') : (p.reminders || '7,3,1,0'), placeholder: '7,3,1,0', hint: 'Comma-separated whole numbers from 0 to 60. Use 0 for the morning of the date. Examples: 7,3,1,0 (7, 3, and 1 day before; morning of) or 1,0 (day before; morning of). Empty = no reminders.' },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: d.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Deadline title is required.';
        if (!matterById(v.matterId)) return 'Choose a matter.';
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
      intro: 'Confirmation means you checked the date and the source yourself. This is the only way a deadline becomes CONFIRMED.',
      submitLabel: 'Confirm deadline',
      fields: [
        { type: 'static', text: 'Deadline: ' + d.title + '\nMatter: ' + matterTitle(d.matterId) + '\nDue date: ' + CW.fmtDate(d.dueDate) + '\nSource: ' + CW.sourceText(d) + (d.startEvent ? '\nPeriod start note: ' + d.startEvent : '') + '\nReminders: ' + CW.reminderLabel(d.reminders) },
        { name: 'checked', type: 'checkbox', label: 'I checked this date against the source myself.', value: false }
      ],
      validate: function (v) { return v.checked ? null : 'Tick the box to confirm that you checked the date and source.'; },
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
    if (!S.matters.length) { toast('Add a matter first.', 'warn'); openMatterForm(); return; }
    const a = existing || {};
    const p = prefill || {};
    openForm({
      title: existing ? 'Edit calendar item' : 'Add calendar item',
      intro: 'Hearings, client meetings, tasks, and internal deadlines go here. Overlaps between timed items trigger a warning.',
      submitLabel: existing ? 'Save changes' : 'Add item',
      fields: [
        { name: 'matterId', label: 'Matter', type: 'select', required: true, value: a.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title + (m.sample ? ' [SAMPLE]' : '') }; }) },
        { name: 'type', label: 'Type', type: 'select', value: a.type || p.type || 'Hearing', options: ['Hearing', 'Client meeting', 'Task', 'Internal deadline', 'Other'].map(function (t) { return { value: t, label: t }; }) },
        { name: 'title', label: 'Title', type: 'text', required: true, value: a.title || p.title || '', placeholder: 'Example: Hearing on motion' },
        { name: 'date', label: 'Date', type: 'date', required: true, value: a.date || p.date || todayISO() },
        { name: 'start', label: 'Start time (optional)', type: 'time', value: a.start || p.start || '' },
        { name: 'end', label: 'End time (optional)', type: 'time', value: a.end || p.end || '', hint: 'Overlap check needs both start and end times.' },
        { name: 'location', label: 'Location or link (optional)', type: 'text', value: a.location || p.location || '' },
        { name: 'reminders', label: 'Reminder days before', type: 'text', value: existing ? (a.reminders || []).join(',') : (p.reminders || '1,0'), hint: 'Comma-separated days before. 0 = morning of. Example: 1,0.' },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: a.notes || p.notes || '', rows: 2 }
      ],
      validate: function (v) {
        if (!v.title.trim()) return 'Title is required.';
        if (!v.date) return 'Date is required.';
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
    if (!S.matters.length) { toast('Add a matter first.', 'warn'); openMatterForm(); return; }
    const n = existing || {};
    const p = prefill || {};
    openForm({
      title: existing ? 'Edit court notice' : 'Add court notice',
      intro: 'Type or paste the notice details. Quoted text is data only. The app never follows instructions inside a notice.',
      submitLabel: existing ? 'Save changes' : 'Add notice',
      fields: [
        { name: 'matterId', label: 'Matter', type: 'select', required: true, value: n.matterId || p.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title + (m.sample ? ' [SAMPLE]' : '') }; }) },
        { name: 'channel', label: 'How it reached you', type: 'select', value: n.channel || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'receivedAt', label: 'Date received', type: 'date', required: true, value: n.receivedAt || todayISO() },
        { name: 'subject', label: 'Subject or title', type: 'text', required: true, value: n.subject || '', placeholder: 'Example: Notice of hearing' },
        { name: 'sender', label: 'Sender or court', type: 'text', value: n.sender || '' },
        { name: 'snippet', label: 'Notice text (quoted data)', type: 'textarea', value: n.snippet || '', rows: 4, hint: 'Paste the key text. It is stored as quoted data and never treated as an instruction.' },
        { name: 'sourceDoc', label: 'Source file or document (optional)', type: 'text', value: n.sourceDoc || '', placeholder: 'Example: notice.pdf' },
        { name: 'sourcePage', label: 'Source page (optional)', type: 'text', value: n.sourcePage || '' },
        { name: 'isNew', label: 'Mark as new (shows on the dashboard until marked read)', type: 'checkbox', value: existing ? !!n.isNew : true }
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
    if (!S.matters.length) { toast('Add a matter first.', 'warn'); openMatterForm(); return; }
    const s = existing || {};
    const noticeOptions = [{ value: '', label: 'Not linked to a notice' }].concat(S.notices.map(function (n) { return { value: n.id, label: n.subject + ' (' + CW.fmtDateShort(n.receivedAt) + ')' }; }));
    openForm({
      title: existing ? 'Edit service entry' : 'Add service entry',
      intro: 'Records how and when a notice reached you. It records receipt only. It does not compute or prove when a period starts.',
      submitLabel: existing ? 'Save changes' : 'Add entry',
      fields: [
        { name: 'matterId', label: 'Matter', type: 'select', required: true, value: s.matterId || S.matters[0].id, options: S.matters.map(function (m) { return { value: m.id, label: m.title + (m.sample ? ' [SAMPLE]' : '') }; }) },
        { name: 'how', label: 'How received', type: 'select', value: s.how || 'Email', options: ['Email', 'Personal filing', 'Mail', 'Other'].map(function (c) { return { value: c, label: c }; }) },
        { name: 'whenReceived', label: 'Date received', type: 'date', required: true, value: s.whenReceived || todayISO() },
        { name: 'noticeId', label: 'Linked court notice (optional)', type: 'select', value: s.noticeId || '', options: noticeOptions },
        { name: 'sourceDoc', label: 'Source document (optional)', type: 'text', value: s.sourceDoc || '', placeholder: 'File name or record' },
        { name: 'sourcePage', label: 'Source page (optional)', type: 'text', value: s.sourcePage || '' },
        { name: 'note', label: 'Note (optional)', type: 'textarea', value: s.note || '', rows: 2 }
      ],
      validate: function (v) { return v.whenReceived ? null : 'Date received is required.'; },
      onSubmit: function (v) {
        const data = { matterId: v.matterId, how: v.how, whenReceived: v.whenReceived, noticeId: v.noticeId || '', sourceDoc: v.sourceDoc.trim(), sourcePage: v.sourcePage.trim(), note: v.note.trim() };
        if (existing) { Object.assign(existing, data); logHistory(existing.matterId, 'Service entry edited (receipt only): ' + data.how + ' - ' + data.whenReceived + '.'); commit('Service entry updated.'); }
        else { const e = Object.assign({ id: CW.uid('s'), sample: false, createdAt: nowIso() }, data); S.serviceLogs.push(e); logHistory(e.matterId, 'Service entry recorded (receipt only): ' + e.how + ' - ' + e.whenReceived + '. Period start NOT verified.'); commit('Service entry saved. Receipt only: the period start still needs checking.'); }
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
      intro: 'Add only links you opened and checked yourself. No links are preloaded because research could not verify them.',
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
  function renderDashboard(view) {
    const today = todayISO();
    const confirmed = S.deadlines.filter(function (d) { return CW.deadlineState(d).confirmed && d.dueDate; });
    const dueSoon = confirmed.filter(function (d) { return CW.diffDays(d.dueDate, today) <= 14; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const needsList = S.deadlines.map(function (d) { return { d: d, st: CW.deadlineState(d) }; })
      .filter(function (x) { return x.st.reasons.length > 0; })
      .sort(function (a, b) { if (a.d.dueDate && b.d.dueDate) return a.d.dueDate.localeCompare(b.d.dueDate); if (a.d.dueDate) return -1; if (b.d.dueDate) return 1; return 0; });
    const weekEnd = CW.addDays(today, 6);
    const weekAppts = S.appointments.filter(function (a) { return a.date && a.date >= today && a.date <= weekEnd; });
    const weekDeadlines = confirmed.filter(function (d) { return d.dueDate >= today && d.dueDate <= weekEnd; });
    const weekUnverified = S.deadlines.filter(function (d) { return d.dueDate && d.dueDate >= today && d.dueDate <= weekEnd && !CW.deadlineState(d).confirmed; });
    const weekEntries = [];
    weekAppts.forEach(function (a) { weekEntries.push({ date: a.date, time: a.start || '23:59', kind: 'appt', item: a }); });
    weekDeadlines.forEach(function (d) { weekEntries.push({ date: d.dueDate, time: '00:00', kind: 'deadline', item: d }); });
    weekEntries.sort(function (x, y) { return x.date.localeCompare(y.date) || x.time.localeCompare(y.time); });
    const newNotices = S.notices.filter(function (n) { return n.isNew; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    const conflicts = CW.findConflicts(S.appointments);

    if (CW.totalRecords(S) === 0) {
      view.appendChild(el('div', { class: 'card welcome' },
        el('div', null, el('h2', { text: 'Your workspace is empty.' }), el('p', { text: 'Add a matter, then add its deadlines, hearings, and notices. Every deadline will show its source and will need your confirmation.' })),
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add matter'),
          el('a', { class: 'btn ghost', href: '#/settings', text: 'Restore sample data' }))));
    } else {
      view.appendChild(el('div', { class: 'card welcome' },
        el('div', null,
          el('h2', { text: 'Your case work at a glance.' }),
          el('p', { text: 'Every deadline shows its source and needs your confirmation. UNVERIFIED items are never counted as confirmed. ' + (CW.hasSample(S) ? 'Records marked SAMPLE are fake.' : 'Rule data is not verified yet.') })),
        el('div', { class: 'row' },
          el('button', { class: 'btn primary small', onClick: function () { openDeadlineForm(); } }, CW.icon('plus', 14), 'Add deadline'),
          el('button', { class: 'btn ghost small', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 14), 'Add calendar item'))));
    }

    /* Due soon */
    const dueRows = dueSoon.map(function (d) {
      return el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: d.title }), sampleBadge(d)),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + CW.sourceText(d) })),
        el('div', { class: 'item-side' }, dueChip(d.dueDate, today), el('span', { class: 'date-small', text: CW.fmtDateShort(d.dueDate) })));
    });
    const pDue = panel({
      title: 'Deadlines due soon', icon: 'clock', count: dueSoon.length,
      right: el('a', { class: 'btn ghost small', href: '#/deadlines', text: 'View all' }),
      children: dueRows.length ? el('div', null, dueRows) : emptyBox('No confirmed deadlines in the next 14 days.', 'Unverified or incomplete items are under Cases that need action.'),
      foot: 'Shows confirmed deadlines due in the next 14 days, plus any confirmed deadline that is overdue.'
    });

    /* Needs action */
    const needRows = needsList.map(function (x) {
      const d = x.d;
      return el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: d.title }), sampleBadge(d)),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + (d.dueDate ? ' · date entered: ' + CW.fmtDateShort(d.dueDate) + ' (not confirmed)' : ' · NO DATE - UNVERIFIED') }),
          el('div', { class: 'row mt-8' }, x.st.reasons.map(function (r) { return badge(r, r === 'Not confirmed by lawyer' ? 'neutral' : 'unverified'); }))),
        el('div', { class: 'item-side' }, statusBadge(d)));
    });
    const pNeeds = panel({
      title: 'Cases that need action', icon: 'alert', count: needsList.length, countAlert: needsList.length > 0,
      right: el('a', { class: 'btn ghost small', href: '#/deadlines', text: 'Open deadlines' }),
      children: needRows.length ? el('div', null, needRows) : emptyBox('No deadlines are flagged right now.', 'Flagged items have a missing date, a missing source, or no lawyer confirmation.'),
      foot: 'To confirm a deadline: add a due date and a source, then confirm it yourself.'
    });

    /* Today and this week */
    const weekRows = weekEntries.map(function (e) {
      if (e.kind === 'deadline') {
        const d = e.item;
        return el('a', { class: 'item-row', href: '#/matters/' + d.matterId },
          el('div', { class: 'item-main' },
            el('div', { class: 'item-title' }, el('span', { text: d.title }), sampleBadge(d)),
            el('div', { class: 'item-meta', text: CW.fmtDateShort(d.dueDate) + ' · ' + d.kind + ' · ' + matterTitle(d.matterId) })),
          el('div', { class: 'item-side' }, badge('DUE', 'gold'), dueChip(d.dueDate, today)));
      }
      const a = e.item;
      const c = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
      return el('a', { class: 'item-row', href: '#/matters/' + a.matterId },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: a.title }), sampleBadge(a)),
          el('div', { class: 'item-meta', text: CW.fmtDateShort(a.date) + (a.start ? ' · ' + a.start + (a.end ? '-' + a.end : '') : ' · all day') + ' · ' + a.type + ' · ' + matterTitle(a.matterId) })),
        el('div', { class: 'item-side' }, c.length ? badge('OVERLAP', 'overdue') : null, typeBadge(a.type)));
    });
    const pWeek = panel({
      title: 'Today and this week', icon: 'calendar', count: weekEntries.length,
      right: el('a', { class: 'btn ghost small', href: '#/calendar', text: 'Open calendar' }),
      children: weekRows.length ? el('div', null, weekRows) : emptyBox('Nothing scheduled for today or the next 6 days.', 'Add a hearing, meeting, task, or deadline.'),
      foot: weekUnverified.length ? (weekUnverified.length + ' unverified deadline(s) fall this week and are not listed here. See Cases that need action.') : 'Only confirmed deadlines and dated calendar items are listed here.'
    });

    /* New court notices */
    const noticeNodes = newNotices.map(function (n) {
      return el('div', { class: 'notice-item' },
        el('div', { class: 'notice-head' },
          el('div', null,
            el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), sampleBadge(n), badge('NEW', 'info')),
            el('div', { class: 'item-meta', text: n.channel + ' · received ' + CW.fmtDateShort(n.receivedAt) + ' · ' + matterTitle(n.matterId) })),
          el('div', { class: 'row' },
            el('button', { class: 'btn small ghost', onClick: function () { toggleNoticeRead(n.id); }, text: 'Mark read' }),
            el('a', { class: 'btn small ghost', href: '#/matters/' + n.matterId, text: 'Matter' }))),
        el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }));
    });
    const pNotices = panel({
      title: 'New court notices', icon: 'mail', count: newNotices.length, countAlert: newNotices.length > 0,
      right: el('a', { class: 'btn ghost small', href: '#/notices', text: 'All notices' }),
      children: noticeNodes.length ? el('div', null, noticeNodes) : emptyBox('No new court notices.', 'Notices you record as new appear here until you mark them read.'),
      foot: 'Prototype: notices are entered by hand. Gmail reading is not connected here.'
    });

    view.appendChild(el('div', { class: 'dash-grid' },
      el('div', { class: 'dash-col' }, pDue, pWeek),
      el('div', { class: 'dash-col' }, pNeeds, pNotices)));
  }

  /* ---------------- Matters ---------------- */
  function renderMatters(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('span', { class: 'muted small', text: S.matters.length + ' matter(s) in this workspace' })),
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openMatterForm(); } }, CW.icon('plus', 15), 'Add matter'))));
    if (!S.matters.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No matters yet.', 'Add your first matter to start tracking deadlines, hearings, and notices.', el('button', { class: 'btn primary mt-12', onClick: function () { openMatterForm(); } }, 'Add matter'))));
      return;
    }
    const grid = el('div', { class: 'matter-grid' });
    S.matters.forEach(function (m) {
      const ds = S.deadlines.filter(function (d) { return d.matterId === m.id; });
      const confirmed = ds.filter(function (d) { return CW.deadlineState(d).confirmed; }).length;
      const unverified = ds.length - confirmed;
      const appts = S.appointments.filter(function (a) { return a.matterId === m.id && a.date && a.date >= todayISO(); }).sort(function (a, b) { return a.date.localeCompare(b.date); });
      const card = el('a', { class: 'card matter-card', href: '#/matters/' + m.id },
        el('div', { class: 'row' }, typeBadge(m.courtType), sampleBadge(m), el('span', { class: 'spacer' }), badge(m.status === 'closed' ? 'Closed' : 'Active', m.status === 'closed' ? 'neutral' : 'confirmed')),
        el('h3', { text: m.title }),
        el('div', { class: 'case-no', text: m.caseNo || 'No case number recorded' }),
        el('div', { class: 'parties', text: m.parties || 'Parties not recorded' }),
        m.summary ? el('div', { class: 'small muted', text: m.summary }) : null,
        el('div', { class: 'foot' },
          badge(confirmed + ' confirmed', confirmed ? 'confirmed' : 'neutral'),
          badge(unverified + ' unverified', unverified ? 'unverified' : 'neutral'),
          appts.length ? el('span', { class: 'date-small', text: 'Next: ' + CW.fmtDateShort(appts[0].date) + ' ' + appts[0].type.toLowerCase() }) : null));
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
      el('th', { text: 'Deadline' }), el('th', { text: 'Due' }), el('th', { text: 'Status' }), el('th', { text: 'Source' }), el('th', { text: 'Reminders' }), opts.hideActions ? null : el('th', { text: 'Actions' })));
    const tbody = el('tbody');
    list.forEach(function (d) {
      const st = CW.deadlineState(d);
      const tr = el('tr', null,
        el('td', null,
          el('div', { class: 'cell-title' }, el('span', { text: d.title }), ' ', sampleBadge(d)),
          el('div', { class: 'cell-sub', text: (opts.showMatter === false ? '' : matterTitle(d.matterId) + ' · ') + (d.kind || 'Deadline') })),
        el('td', null,
          d.dueDate ? el('div', null, el('span', { class: 'nowrap', text: CW.fmtDateShort(d.dueDate) }), el('div', { class: 'cell-sub' }, dueChip(d.dueDate, today))) : badge('NO DATE - UNVERIFIED', 'unverified')),
        el('td', null, statusBadge(d)),
        el('td', null, el('div', { class: 'small', text: CW.sourceText(d) }), d.startEvent ? el('div', { class: 'cell-sub', text: 'Start: ' + d.startEvent }) : null),
        el('td', { class: 'small', text: CW.reminderLabel(d.reminders) }),
        opts.hideActions ? null : el('td', null, el('div', { class: 'td-actions' },
          (st.confirmed || !d.dueDate || !CW.deadlineHasSource(d)) ? null : el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }),
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } }),
          el('button', { class: 'btn small ghost', title: 'Delete record', 'aria-label': 'Delete deadline', onClick: function () { deleteDeadline(d.id); } }, CW.icon('trash', 14)))));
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
    table.appendChild(el('thead', null, el('tr', null, el('th', { text: 'Item' }), el('th', { text: 'Date and time' }), el('th', { text: 'Matter' }), el('th', { text: 'Reminders' }), el('th', { text: 'Actions' }))));
    const tbody = el('tbody');
    list.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || (a.start || '').localeCompare(b.start || ''); }).forEach(function (a) {
      const c = conflicts.filter(function (c) { return c.a.id === a.id || c.b.id === a.id; });
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'cell-title' }, el('span', { text: a.title }), ' ', sampleBadge(a)), el('div', { class: 'cell-sub', text: a.type + (a.location ? ' · ' + a.location : '') }), c.length ? el('div', { class: 'mt-8' }, c.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps ' + other.title + ' (' + other.start + '-' + other.end + ')', 'overdue'); })) : null),
        el('td', null, el('div', { text: CW.fmtDateShort(a.date) }), el('div', { class: 'cell-sub', text: a.start ? a.start + (a.end ? ' - ' + a.end : '') : 'All day' })),
        el('td', { class: 'small', text: matterTitle(a.matterId) }),
        el('td', { class: 'small', text: CW.reminderLabel(a.reminders) }),
        el('td', null, el('div', { class: 'td-actions' },
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openAppointmentForm(a); } }),
          el('button', { class: 'btn small ghost', title: 'Delete record', 'aria-label': 'Delete calendar item', onClick: function () { deleteAppointment(a.id); } }, CW.icon('trash', 14))))));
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
  function renderMatterDetail(view, id) {
    const m = matterById(id);
    if (!m) { notFound(view, 'Matter not found', 'This matter does not exist in the current records.'); return; }
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('a', { class: 'back-link', href: '#/matters', text: '← All matters' })),
      el('div', { class: 'right' },
        el('button', { class: 'btn ghost', onClick: function () { openStatusNote(m.id); } }, CW.icon('edit', 15), 'Add status note'),
        el('button', { class: 'btn ghost', onClick: function () { openMatterForm(m); } }, CW.icon('edit', 15), 'Edit details'))));

    view.appendChild(el('div', { class: 'card card-pad stack', style: null },
      el('div', { class: 'row' }, typeBadge(m.courtType), sampleBadge(m), badge(m.status === 'closed' ? 'Closed' : 'Active', m.status === 'closed' ? 'neutral' : 'confirmed'), el('span', { class: 'spacer' }), m.opened ? el('span', { class: 'date-small', text: 'Opened ' + CW.fmtDateShort(m.opened) }) : null),
      el('dl', { class: 'kv' },
        el('dt', { text: 'Court or body' }), el('dd', { text: m.courtName || '—' }),
        el('dt', { text: 'Case number' }), el('dd', { text: m.caseNo || '—' }),
        el('dt', { text: 'Parties' }), el('dd', { text: m.parties || '—' }),
        el('dt', { text: 'Summary' }), el('dd', { text: m.summary || '—' })),
      el('div', { class: 'row' },
        el('button', { class: 'btn primary small', onClick: function () { openDeadlineForm(null, { matterId: m.id }); } }, CW.icon('plus', 14), 'Add deadline'),
        el('button', { class: 'btn ghost small', onClick: function () { openAppointmentForm(null, { matterId: m.id }); } }, CW.icon('plus', 14), 'Add calendar item'),
        el('button', { class: 'btn ghost small', onClick: function () { openNoticeForm(null, { matterId: m.id }); } }, CW.icon('plus', 14), 'Add notice'),
        el('button', { class: 'btn ghost small', onClick: function () { openServiceForm(null); } }, CW.icon('plus', 14), 'Add service entry'))));

    const matterNodes = [];
    /* Deadlines */
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('clock', 18)), el('span', { text: 'Deadlines' })), el('button', { class: 'btn small ghost', onClick: function () { openDeadlineForm(null, { matterId: m.id }); } }, 'Add deadline')),
      matterDeadlineSection(m),
      el('div', { class: 'panel-foot' }, 'UNVERIFIED deadlines stay in Cases that need action. Confirmed deadlines get reminders.')));

    /* Calendar items */
    const appts = S.appointments.filter(function (a) { return a.matterId === m.id; });
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('calendar', 18)), el('span', { text: 'Calendar items' })), el('button', { class: 'btn small ghost', onClick: function () { openAppointmentForm(null, { matterId: m.id }); } }, 'Add item')),
      appointmentTable(appts, { emptyTitle: 'No calendar items for this matter yet.' })));

    /* Notices */
    const notices = S.notices.filter(function (n) { return n.matterId === m.id; }).sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    const noticeList = notices.length ? el('div', null, notices.map(function (n) {
      return el('div', { class: 'notice-item' },
        el('div', { class: 'notice-head' },
          el('div', null,
            el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), sampleBadge(n), n.isNew ? badge('NEW', 'info') : null),
            el('div', { class: 'item-meta', text: n.channel + ' · received ' + CW.fmtDateShort(n.receivedAt) + ' · source: ' + (n.sourceDoc || 'not recorded') + (n.sourcePage ? ', p. ' + n.sourcePage : '') })),
          el('div', { class: 'row' },
            el('button', { class: 'btn small ghost', text: n.isNew ? 'Mark read' : 'Mark new', onClick: function () { toggleNoticeRead(n.id); } }),
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openNoticeForm(n); } }))),
        el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }));
    })) : emptyBox('No court notices for this matter yet.', 'Record notices you receive by email, personal filing, or mail.');
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('mail', 18)), el('span', { text: 'Court notices' })), el('button', { class: 'btn small ghost', onClick: function () { openNoticeForm(null, { matterId: m.id }); } }, 'Add notice')),
      noticeList));

    /* Service log */
    const logs = S.serviceLogs.filter(function (s) { return s.matterId === m.id; }).sort(function (a, b) { return (b.whenReceived || '').localeCompare(a.whenReceived || ''); });
    const logList = logs.length ? el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
      el('thead', null, el('tr', null, el('th', { text: 'How received' }), el('th', { text: 'Date received' }), el('th', { text: 'Source' }), el('th', { text: 'Note' }), el('th', { text: 'Actions' }))),
      el('tbody', null, logs.map(function (s) {
        return el('tr', null,
          el('td', null, el('div', { class: 'cell-title' }, el('span', { text: s.how }), ' ', sampleBadge(s)), s.noticeId ? el('div', { class: 'cell-sub', text: 'Linked notice: ' + ((S.notices.find(function (n) { return n.id === s.noticeId; }) || {}).subject || 'missing') }) : null),
          el('td', { text: CW.fmtDateShort(s.whenReceived) }),
          el('td', { class: 'small', text: (s.sourceDoc || 'Not recorded') + (s.sourcePage ? ', p. ' + s.sourcePage : '') }),
          el('td', { class: 'small' }, el('span', { text: s.note || '—' }), el('div', { class: 'mt-8' }, badge('Receipt only - period start UNVERIFIED', 'unverified'))),
          el('td', null, el('div', { class: 'td-actions' },
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openServiceForm(s); } }),
            el('button', { class: 'btn small ghost', title: 'Delete record', 'aria-label': 'Delete service entry', onClick: function () { deleteService(s.id); } }, CW.icon('trash', 14)))));
      })))) : emptyBox('No service entries for this matter yet.', 'Record how and when a notice reached you.');
    matterNodes.push(el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'Service log' })), el('button', { class: 'btn small ghost', onClick: function () { openServiceForm(null); } }, 'Add entry')),
      logList,
      el('div', { class: 'panel-foot' }, 'Receipt only. The app does not compute period starts from a receipt date. Check the rule yourself.')));

    matterNodes.forEach(function (n) { view.appendChild(n); });

    /* Draft update + checklist */
    const draftText = draftClientUpdate(m);
    const draftArea = el('textarea', { class: 'draft-area', readonly: true, 'aria-label': 'Client update draft' });
    draftArea.value = draftText;
    const draftCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('doc', 18)), el('span', { text: 'Client update draft' })), badge('DRAFT - NOT SENT', 'draft')),
      el('div', { class: 'card-pad' },
        el('p', { class: 'small muted', text: 'Generated from the records in this matter. Edit it in your own mail program. The app does not send email.' }),
        el('div', { class: 'draft-box mt-12' }, draftArea),
        el('div', { class: 'row mt-12' },
          el('button', { class: 'btn ghost small', onClick: function () { draftArea.value = draftClientUpdate(m); toast('Draft regenerated from current records.'); } }, 'Regenerate draft'),
          el('button', { class: 'btn primary small', onClick: function () { CW.copyText(draftArea.value).then(function () { toast('Draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy draft'))));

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
    const checkCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('check', 18)), el('span', { text: 'Filing checklist' })), el('span', { class: 'small muted', text: checklist.filter(function (i) { return i.done; }).length + ' of ' + checklist.length + ' done' })),
      el('div', { class: 'card-pad stack' },
        checkList,
        el('div', { class: 'row' }, newItem, el('button', { class: 'btn ghost', onClick: addItem, text: 'Add item' })),
        el('p', { class: 'small muted', text: 'Generic preparation list, not legal advice. Edit it for this case. Tick items as you finish them.' })));

    view.appendChild(el('div', { class: 'grid-2 mt-16' }, draftCard, checkCard));

    /* History */
    const hist = (m.history || []).slice().sort(function (a, b) { return (b.at || '').localeCompare(a.at || ''); });
    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'History' })), badge('Append-only', 'neutral')),
      el('div', { class: 'card-pad' }, hist.length ? el('ul', { class: 'history-list' }, hist.map(function (h) { return el('li', null, el('span', { class: 'when', text: CW.fmtDateTime(h.at) }), el('span', { text: h.text })); })) : emptyBox('No history yet.', ''))));
  }

  /* ---------------- Calendar ---------------- */
  function itemsOnDate(iso) {
    const out = [];
    S.deadlines.forEach(function (d) { if (d.dueDate === iso) out.push({ kind: 'deadline', item: d }); });
    S.appointments.forEach(function (a) { if (a.date === iso) out.push({ kind: 'appt', item: a }); });
    return out;
  }
  function renderCalendar(view) {
    const today = todayISO();
    const y = ui.cal.y, m = ui.cal.m;
    const ym = y + '-' + pad2(m + 1);
    const monthLabel = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m, 1)));
    function shiftMonth(delta) {
      let mm = ui.cal.m + delta, yy = ui.cal.y;
      if (mm < 0) { mm = 11; yy--; }
      if (mm > 11) { mm = 0; yy++; }
      ui.cal = { y: yy, m: mm, day: null };
      render();
    }
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' },
        el('button', { class: 'btn ghost small', 'aria-label': 'Previous month', onClick: function () { shiftMonth(-1); } }, CW.icon('chevL', 15)),
        el('button', { class: 'btn ghost small', text: 'Today', onClick: function () { ui.cal = { y: parseInt(today.slice(0, 4), 10), m: parseInt(today.slice(5, 7), 10) - 1, day: today }; render(); } }),
        el('button', { class: 'btn ghost small', 'aria-label': 'Next month', onClick: function () { shiftMonth(1); } }, CW.icon('chevR', 15))),
      el('div', { class: 'right' },
        el('button', { class: 'btn primary', onClick: function () { openAppointmentForm(); } }, CW.icon('plus', 15), 'Add calendar item'),
        el('button', { class: 'btn ghost', onClick: downloadICS }, CW.icon('download', 15), 'Download calendar file (.ics)'))));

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
          const label = (st.confirmed ? 'DUE: ' : 'UNVERIFIED: ') + d.title + (d.sample ? ' [SAMPLE]' : '');
          cell.appendChild(el('a', { class: 'cal-chip ' + cls + (conflictIds[d.id] ? ' conflict' : ''), href: '#/matters/' + d.matterId, title: label, text: label }));
        } else {
          const a = entry.item;
          const slug = a.type === 'Hearing' ? 'hearing' : a.type === 'Client meeting' ? 'meeting' : a.type === 'Internal deadline' ? 'internal' : 'task';
          const label = (a.start ? a.start + ' ' : '') + a.title + (a.sample ? ' [SAMPLE]' : '') + (conflictIds[a.id] ? ' [OVERLAP]' : '');
          cell.appendChild(el('a', { class: 'cal-chip ' + slug + (conflictIds[a.id] ? ' conflict' : ''), href: '#/matters/' + a.matterId, title: a.type + ': ' + label, text: label }));
        }
      });
      grid.appendChild(cell);
    }
    view.appendChild(el('section', { class: 'card' },
      el('div', { class: 'cal-toolbar' }, el('span', { class: 'cal-month', text: monthLabel }), el('span', { class: 'small muted', text: 'Select a day number to see its items below.' })),
      grid,
      el('div', { class: 'cal-legend' },
        el('span', null, el('span', { class: 'dot deadline' }), 'Confirmed deadline'),
        el('span', null, el('span', { class: 'dot unverified' }), 'UNVERIFIED deadline (no countdown, needs lawyer confirmation)'),
        el('span', null, el('span', { class: 'dot hearing' }), 'Hearing'),
        el('span', null, el('span', { class: 'dot meeting' }), 'Client meeting'),
        el('span', null, el('span', { class: 'dot task' }), 'Task'),
        el('span', null, el('span', { class: 'dot internal' }), 'Internal deadline'))));
    view.appendChild(el('p', { class: 'small muted mt-8', text: 'Deadlines with no date do not appear on the calendar. Calendar items are local; the .ics file adds them to your calendar app, with UNVERIFIED items clearly marked.' }));

    /* Selected day detail */
    if (ui.cal.day) {
      const day = ui.cal.day;
      const entries = itemsOnDate(day);
      const body = entries.length ? el('div', null, entries.map(function (entry) {
        if (entry.kind === 'deadline') {
          const d = entry.item; const st = CW.deadlineState(d); const c = conflictsAll.filter(function (x) { return x.a.id === d.id || x.b.id === d.id; });
          return el('div', { class: 'item-row' },
            el('div', { class: 'item-main' },
              el('div', { class: 'item-title' }, el('span', { text: d.title }), ' ', sampleBadge(d), ' ', statusBadge(d)),
              el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + d.kind + ' · ' + CW.sourceText(d) }),
              el('div', { class: 'row mt-8' }, st.confirmed ? dueChip(d.dueDate, today) : badge('No countdown until confirmed', 'neutral'), c.length ? badge('OVERLAP', 'overdue') : null)),
            el('div', { class: 'td-actions' },
              (st.confirmed || !d.dueDate || !CW.deadlineHasSource(d)) ? null : el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }),
              el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } })));
        }
        const a = entry.item;
        const c = conflictsAll.filter(function (x) { return x.a.id === a.id || x.b.id === a.id; });
        return el('div', { class: 'item-row' },
          el('div', { class: 'item-main' },
            el('div', { class: 'item-title' }, el('span', { text: a.title }), ' ', sampleBadge(a), ' ', typeBadge(a.type)),
            el('div', { class: 'item-meta', text: matterTitle(a.matterId) + ' · ' + (a.start ? a.start + (a.end ? ' - ' + a.end : '') : 'all day') + (a.location ? ' · ' + a.location : '') }),
            c.length ? el('div', { class: 'row mt-8' }, c.map(function (x) { const other = x.a.id === a.id ? x.b : x.a; return badge('Overlaps: ' + other.title + ' (' + other.start + '-' + other.end + ')', 'overdue'); })) : null),
          el('div', { class: 'td-actions' },
            stConfirmedDeadlineNote(a),
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openAppointmentForm(a); } })));
      })) : emptyBox('No items on this day.', 'Add a calendar item or a dated deadline for this date.');
      view.appendChild(el('section', { class: 'card mt-16' },
        el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('calendar', 18)), el('span', { text: 'Items on ' + CW.fmtDate(day) })), el('button', { class: 'btn small ghost', onClick: function () { openAppointmentForm(null, { date: day }); } }, 'Add item')),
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
      ui.checker.result = { kind: 'blocked', msg: 'This is a SAMPLE placeholder rule. No period is loaded and no date is computed. Verify the real rule from an official source, then add your own rule.' };
      render(); return;
    }
    if (!ui.checker.start) { ui.checker.result = { kind: 'error', msg: 'Enter the start date (for example, the date of receipt).' }; render(); return; }
    ui.checker.result = { kind: 'preview', ruleId: rule.id, ruleName: rule.name, periodDays: rule.periodDays, start: ui.checker.start, date: CW.addDays(ui.checker.start, rule.periodDays), source: rule.source, verified: !!rule.verifiedByLawyer };
    render();
  }
  function openCustomRuleForm() {
    openForm({
      title: 'Add your own rule',
      intro: 'Enter a rule only after you check it against an official source. The app cannot verify it. This preview is a draft helper, not legal advice.',
      submitLabel: 'Add rule',
      fields: [
        { name: 'name', label: 'Rule name', type: 'text', required: true, placeholder: 'Example: Rule 37, Section 1' },
        { name: 'periodDays', label: 'Number of days', type: 'number', required: true, min: 1, max: 365, hint: 'The number of days stated in the rule. The preview adds this number of calendar days to the start date.' },
        { name: 'startEvent', label: 'What the period starts from', type: 'text', placeholder: 'Example: receipt of the order' },
        { name: 'source', label: 'Official source', type: 'text', required: true, placeholder: 'Title, section, URL, or file name' },
        { name: 'verified', label: 'I checked this period against an official source myself.', type: 'checkbox', value: false, hint: 'If left unticked, the rule shows as source NOT verified.' }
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
      { id: 'all', label: 'All', n: counts.all }, { id: 'needs', label: 'Needs action', n: counts.needs },
      { id: 'confirmed', label: 'Confirmed', n: counts.confirmed }, { id: 'unverified', label: 'UNVERIFIED', n: counts.unverified }, { id: 'nodate', label: 'No date', n: counts.nodate }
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

    /* Deadline checker */
    const ruleOptions = [{ value: '', label: 'Choose a rule...' }];
    S.ruleTemplates.forEach(function (r) { ruleOptions.push({ value: r.id, label: '[SAMPLE - NOT A REAL RULE] ' + r.name }); });
    S.customRules.forEach(function (r) { ruleOptions.push({ value: r.id, label: r.name + ' — ' + r.periodDays + ' days (' + (r.verifiedByLawyer ? 'source checked by you' : 'source NOT verified') + ')' }); });
    const ruleSelect = el('select', { id: 'checker-rule' }, ruleOptions.map(function (o) { return el('option', { value: o.value, text: o.label }); }));
    ruleSelect.value = ui.checker.ruleId || '';
    ruleSelect.addEventListener('change', function () { ui.checker.ruleId = ruleSelect.value; ui.checker.result = null; render(); });
    const startInput = el('input', { type: 'date', id: 'checker-start', value: ui.checker.start || '' });
    startInput.addEventListener('change', function () { ui.checker.start = startInput.value; });
    const checkerBody = [el('p', { class: 'small muted', text: 'Suggests a date from a rule you choose. Sample rules cannot compute dates. A suggested date is a DRAFT PREVIEW: it is not saved until you create a deadline, and that deadline stays UNVERIFIED until you confirm it.' })];
    checkerBody.push(el('div', { class: 'checker-form mt-12' },
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'checker-rule', text: 'Rule' }), ruleSelect),
      el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'checker-start', text: 'Start date (for example, date of receipt)' }), startInput),
      el('div', { class: 'row' },
        el('button', { class: 'btn primary', onClick: runCheckerPreview, text: 'Preview suggested date' }),
        el('button', { class: 'btn ghost', onClick: openCustomRuleForm }, CW.icon('plus', 14), 'Add your own rule'))));
    const res = ui.checker.result;
    if (res) {
      if (res.kind === 'blocked') checkerBody.push(el('div', { class: 'callout warn mt-12', text: res.msg }));
      else if (res.kind === 'error') checkerBody.push(el('div', { class: 'callout danger mt-12', text: res.msg }));
      else {
        checkerBody.push(el('div', { class: 'callout warn mt-12' },
          el('div', null, badge('DRAFT PREVIEW - UNVERIFIED', 'unverified')),
          el('p', { class: 'mt-8', text: 'Suggested date: ' + CW.fmtDate(res.date) }),
          el('p', { class: 'small mt-8', text: 'Rule: ' + res.ruleName + ' — ' + res.periodDays + ' calendar days. Start date: ' + CW.fmtDate(res.start) + '. Source: ' + res.source + (res.verified ? ' (source checked by you)' : ' (source NOT verified)') + '.' }),
          el('p', { class: 'small mt-8', text: 'Simple addition only. Day-counting rules, weekends, and holidays are NOT applied. Check the rule and the date yourself.' }),
          el('div', { class: 'row mt-12' },
            el('button', { class: 'btn gold small', onClick: function () { openDeadlineForm(null, { title: '', dueDate: res.date, sourceType: 'rule', sourceDoc: res.ruleName, sourcePage: '', reminders: '7,3,1,0' }); } }, 'Create UNVERIFIED deadline from this preview'),
            el('button', { class: 'btn ghost small', text: 'Discard preview', onClick: function () { ui.checker.result = null; render(); } }))));
      }
    }
    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('clock', 18)), el('span', { text: 'Deadline checker' }))),
      el('div', { class: 'card-pad' }, checkerBody),
      el('div', { class: 'panel-foot' }, 'Rule data loaded in this prototype is UNVERIFIED. Research is pending.')));

    /* Rules list */
    const rules = S.ruleTemplates.concat(S.customRules);
    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'Rules loaded' })), badge('Research pending', 'unverified')),
      el('div', { class: 'card-pad' }, rules.map(function (r) {
        const isSample = !!r.sample;
        return el('div', { class: 'rule-row' },
          el('div', { class: 'item-main' },
            el('div', { class: 'item-title' }, el('span', { text: r.name }), ' ', isSample ? badge('SAMPLE - NOT A REAL RULE', 'sample') : badge('Lawyer-entered', 'info'), ' ', r.periodDays ? badge(r.periodDays + ' days', 'neutral') : badge('No period loaded', 'unverified')),
            el('div', { class: 'item-meta', text: (isSample ? 'Placeholder only. No period, date, or citation is loaded. ' : '') + 'Source: ' + (r.source || 'not recorded') + (r.startEvent ? ' · Starts from: ' + r.startEvent : '') })),
          isSample ? null : el('button', { class: 'btn small ghost', title: 'Delete rule', 'aria-label': 'Delete rule', onClick: function () { deleteCustomRule(r.id); } }, CW.icon('trash', 14)));
      }))));
  }

  /* ---------------- Notices ---------------- */
  function renderNotices(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('p', { class: 'lede', text: 'Prototype: add notices by hand. Gmail reading is not connected here. Reading email later needs your approval, and the text is always treated as data only.' })),
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openNoticeForm(); } }, CW.icon('plus', 15), 'Add notice'))));
    const list = S.notices.slice().sort(function (a, b) { return (b.receivedAt || '').localeCompare(a.receivedAt || ''); });
    if (!list.length) { view.appendChild(el('div', { class: 'card' }, emptyBox('No court notices recorded yet.', 'Record each notice you receive by email, personal filing, or mail.'))); return; }
    view.appendChild(el('section', { class: 'card' }, list.map(function (n) {
      return el('div', { class: 'notice-item' },
        el('div', { class: 'notice-head' },
          el('div', { class: 'item-main' },
            el('div', { class: 'notice-subject' }, el('span', { text: n.subject }), sampleBadge(n), n.isNew ? badge('NEW', 'info') : null),
            el('div', { class: 'item-meta', text: n.channel + ' · received ' + CW.fmtDateShort(n.receivedAt) + ' · ' + matterTitle(n.matterId) + ' · from: ' + (n.sender || 'not recorded') })),
          el('div', { class: 'row' },
            el('a', { class: 'btn small ghost', href: '#/matters/' + n.matterId, text: 'Matter' }),
            el('button', { class: 'btn small ghost', text: n.isNew ? 'Mark read' : 'Mark new', onClick: function () { toggleNoticeRead(n.id); } }),
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openNoticeForm(n); } }),
            el('button', { class: 'btn small ghost', title: 'Delete record', 'aria-label': 'Delete notice', onClick: function () { deleteNotice(n.id); } }, CW.icon('trash', 14)))),
        el('div', { class: 'notice-snippet', text: n.snippet || '(No notice text recorded.)' }),
        el('div', { class: 'small muted mt-8', text: 'Source: ' + (n.sourceDoc || 'not recorded') + (n.sourcePage ? ', p. ' + n.sourcePage : n.sourceDoc ? ', page unknown' : '') + (n.sample ? ' · SAMPLE record (fake data)' : '') }));
    })));
  }

  /* ---------------- Service log ---------------- */
  function renderService(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('p', { class: 'lede', text: 'Records how and when a notice reached you. It records receipt only. The app does not prove that a period has started. Check the rule yourself before relying on any date.' })),
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openServiceForm(); } }, CW.icon('plus', 15), 'Add service entry'))));
    const list = S.serviceLogs.slice().sort(function (a, b) { return (b.whenReceived || '').localeCompare(a.whenReceived || ''); });
    if (!list.length) { view.appendChild(el('div', { class: 'card' }, emptyBox('No service entries yet.', 'Record how and when a notice reached you (email, personal filing, or mail).'))); return; }
    view.appendChild(el('section', { class: 'card' }, el('div', { class: 'table-wrap' }, el('table', { class: 'table' },
      el('thead', null, el('tr', null, el('th', { text: 'Matter' }), el('th', { text: 'How received' }), el('th', { text: 'Date received' }), el('th', { text: 'Source' }), el('th', { text: 'Linked notice' }), el('th', { text: 'Note' }), el('th', { text: 'Actions' }))),
      el('tbody', null, list.map(function (s) {
        const n = S.notices.find(function (x) { return x.id === s.noticeId; });
        return el('tr', null,
          el('td', null, el('a', { href: '#/matters/' + s.matterId }, matterTitle(s.matterId)), ' ', sampleBadge(s)),
          el('td', { text: s.how }),
          el('td', { text: CW.fmtDateShort(s.whenReceived) }),
          el('td', { class: 'small', text: (s.sourceDoc || 'Not recorded') + (s.sourcePage ? ', p. ' + s.sourcePage : '') }),
          el('td', { class: 'small', text: n ? n.subject : '—' }),
          el('td', { class: 'small' }, el('span', { text: s.note || '—' }), el('div', { class: 'mt-8' }, badge('Receipt only', 'unverified'))),
          el('td', null, el('div', { class: 'td-actions' },
            el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openServiceForm(s); } }),
            el('button', { class: 'btn small ghost', title: 'Delete record', 'aria-label': 'Delete service entry', onClick: function () { deleteService(s.id); } }, CW.icon('trash', 14)))));
      }))))));
  }

  /* ---------------- Documents ---------------- */
  function findingsList(findings, opts) {
    opts = opts || {};
    if (!findings.length) return emptyBox('No date, party, or deadline wording found.', 'The file may use a different format. Read it yourself.');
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
    commit('Document saved to the record (excerpt and findings only, not the whole file).');
  }
  function renderDocuments(view) {
    view.appendChild(el('div', { class: 'callout info' }, CW.icon('shield', 15), ' ',
      el('strong', { text: 'Approved files only. ' }),
      el('span', { text: 'Open only text files (.txt or .md) that you choose and are allowed to use. The file is read in this browser and is not uploaded. Extracted text is data, never instructions. Extraction is a helper: check every date and party by hand.' })));

    view.appendChild(el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('upload', 18)), el('span', { text: 'Import a text file for preview' }))),
      el('div', { class: 'card-pad' },
        el('div', { class: 'field' },
          el('label', { class: 'field-label', for: 'doc-file', text: 'Choose a .txt or .md file (max 200 KB)' }),
          (function () { const inp = el('input', { type: 'file', id: 'doc-file', accept: '.txt,.md,text/plain' }); inp.addEventListener('change', handleDocFile); return inp; })(),
          el('div', { class: 'hint', text: 'Only the extracted findings and the first 4,000 characters are saved to the record. The original file is never changed.' })))));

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
            el('div', { class: 'callout warn small', text: 'Preview only. Nothing is saved yet. Check each finding against the source. Actions on this page never edit the original file.' }),
            el('div', null, harnessFindings(parsed, p)),
            el('div', { class: 'row' },
              el('button', { class: 'btn primary', onClick: saveDocPreview }, 'Save document to record'),
              el('button', { class: 'btn ghost', text: 'Discard preview', onClick: function () { ui.docPreview = null; render(); } })))));
      }
    }

    view.appendChild(el('h2', { class: 'section-title mt-16' }, el('span', { class: 'head-ico' }, CW.icon('folder', 18)), el('span', { text: 'Saved documents (' + S.documents.length + ')' })));
    if (!S.documents.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No documents saved yet.', 'Import a text file above to see the extraction preview.')));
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
  function renderReminders(view) {
    const today = todayISO();
    const digest = CW.buildDigest(S, today);
    const entries = buildReminderEntries(S, today, 14);
    const overdue = S.deadlines.filter(function (d) { return CW.deadlineState(d).confirmed && d.dueDate && CW.diffDays(d.dueDate, today) < 0; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const unverified = S.deadlines.filter(function (d) { return !CW.deadlineState(d).confirmed; });
    const s = S.settings || {};

    view.appendChild(el('div', { class: 'callout info' }, CW.icon('bell', 15), ' ',
      el('strong', { text: 'Prototype limits: ' }),
      el('span', { text: 'This page shows reminders in the app, a draft email digest (never sent), and a downloadable calendar file (.ics). No email or text message is sent or scheduled. Check the dashboard while the app is open, and import the .ics file into your calendar app for alerts.' })));

    const left = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('mail', 18)), el('span', { text: 'Daily email digest' })), badge('DRAFT - NOT SENT', 'draft')),
      el('div', { class: 'card-pad stack' },
        el('div', { class: 'callout warn small', text: 'Preview only. No email is sent or scheduled. Configured recipient: ' + (s.digestEmail || '(not set)') + ' at ' + (s.digestTime || '08:00') + ' Asia/Manila. Change these in Settings. Sending will need a later, approved step.' }),
        el('pre', { class: 'code-block', text: digest })),
      el('div', { class: 'panel-foot' },
        el('button', { class: 'btn primary small', onClick: function () { CW.copyText(CW.buildDigest(S, todayISO())).then(function () { toast('Digest draft copied. Nothing was sent.'); }, function () { toast('Copy failed. Select the text and copy it by hand.', 'error'); }); } }, CW.icon('copy', 14), 'Copy digest draft'),
        el('button', { class: 'btn ghost small', onClick: downloadICS }, CW.icon('download', 14), 'Download calendar file (.ics)')));

    const schedRows = [];
    if (overdue.length) {
      schedRows.push(el('div', { class: 'item-row' }, el('div', { class: 'item-main' }, el('div', { class: 'item-title' }, el('span', { text: 'OVERDUE confirmed deadline(s)' }), ' ', badge(String(overdue.length), 'overdue')), el('div', { class: 'item-meta', text: overdue.map(function (d) { return d.title + ' (' + CW.fmtDateShort(d.dueDate) + ')'; }).join(' · ') }))));
    }
    entries.forEach(function (e) {
      schedRows.push(el('div', { class: 'item-row' },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: e.title }), e.sample ? sampleBadge(e) : null),
          el('div', { class: 'item-meta', text: 'Reminder: ' + (e.offset === 0 ? 'morning of' : e.offset + ' day' + (e.offset > 1 ? 's' : '') + ' before') + ' · ' + e.itemType + ' on ' + CW.fmtDateShort(e.itemDate) + ' · ' + matterTitle(e.matterId) })),
        el('div', { class: 'item-side' }, el('span', { class: 'date-small', text: CW.fmtDateShort(e.date) }), e.date === today ? badge('TODAY', 'gold') : null, e.missingMatter ? badge('Matter missing', 'danger') : null)));
    });
    const right = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('bell', 18)), el('span', { text: 'Reminder schedule (next 14 days)' })), el('span', { class: 'count-pill', text: String(entries.length) })),
      schedRows.length ? el('div', null, schedRows) : emptyBox('No reminders in the next 14 days.', 'Reminders come from confirmed deadlines and dated calendar items with reminder days set.'));

    const unvRows = unverified.map(function (d) {
      return el('div', { class: 'item-row' },
        el('div', { class: 'item-main' },
          el('div', { class: 'item-title' }, el('span', { text: d.title }), ' ', sampleBadge(d), ' ', statusBadge(d)),
          el('div', { class: 'item-meta', text: matterTitle(d.matterId) + ' · ' + CW.deadlineState(d).reasons.join('; ') })),
        el('div', { class: 'item-side' }, (d.dueDate && CW.deadlineHasSource(d)) ? el('button', { class: 'btn small gold', text: 'Confirm', onClick: function () { openConfirmDeadline(d.id); } }) : null, el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openDeadlineForm(d); } })));
    });
    const noRem = el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('alert', 18)), el('span', { text: 'No reminders until confirmed' })), el('span', { class: 'count-pill', text: String(unverified.length) })),
      unvRows.length ? el('div', null, unvRows) : emptyBox('All recorded deadlines are confirmed.', 'UNVERIFIED deadlines get no reminders and no calendar alerts.'),
      el('div', { class: 'panel-foot' }, 'UNVERIFIED deadlines never count as confirmed. Dated ones appear on the calendar and in the .ics file with a warning label.'));

    view.appendChild(el('div', { class: 'grid-2 mt-16' }, left, el('div', { class: 'stack' }, right, noRem)));
  }

  /* ---------------- Court links ---------------- */
  function renderLinks(view) {
    view.appendChild(el('div', { class: 'page-actions' },
      el('div', { class: 'left' }, el('p', { class: 'lede', text: 'Official court status pages only. No links are preloaded because research could not verify them. Add a link only after you open it and check it yourself.' })),
      el('div', { class: 'right' }, el('button', { class: 'btn primary', onClick: function () { openLinkForm(); } }, CW.icon('plus', 15), 'Add court link'))));
    if (!S.courtLinks.length) {
      view.appendChild(el('div', { class: 'card' }, emptyBox('No court links saved yet.', 'When you confirm an official case-status page, add it here with the "checked by lawyer" box ticked.')));
      return;
    }
    view.appendChild(el('div', { class: 'stack' }, S.courtLinks.map(function (l) {
      return el('section', { class: 'card card-pad' },
        el('div', { class: 'row' },
          el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.label }),
          l.checkedByLawyer ? badge('Checked by lawyer', 'confirmed') : badge('UNVERIFIED', 'unverified'),
          el('span', { class: 'spacer' }),
          el('button', { class: 'btn small ghost', text: 'Edit', onClick: function () { openLinkForm(l); } }),
          el('button', { class: 'btn small ghost', title: 'Delete link', 'aria-label': 'Delete link', onClick: function () { deleteLink(l.id); } }, CW.icon('trash', 14))),
        el('div', { class: 'small muted mt-8', text: l.url }),
        l.note ? el('div', { class: 'small mt-8', text: l.note }) : null);
    })));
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
    lines.push('Contains SAMPLE-marked records: ' + (sm.sampleCount ? 'yes' : 'no'));
    openForm({
      title: 'Replace all data with this backup?',
      intro: 'This replaces every record in this browser with the backup contents. It cannot be undone. Download a backup of the current data first if you need it.',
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
      title: 'Reset to sample data?', intro: 'This replaces every record in this browser with fresh fake sample records. It cannot be undone.', submitLabel: 'Reset to sample data', danger: true,
      fields: [{ name: 'word', label: 'Type RESET to confirm', type: 'text', required: true, placeholder: 'RESET' }],
      validate: function (v) { return v.word.trim() === 'RESET' ? null : 'Type RESET exactly to confirm.'; },
      onSubmit: function () {
        S = CW.makeSeed(todayISO()); S.dirtySinceBackup = true; CW.state = S; CW.save(true);
        ui.importPreview = null; ui.checker = { ruleId: '', start: '', result: null }; ui.docPreview = null; ui.deadlineFilter = 'all'; ui.cal = { y: null, m: null, day: null };
        go('#/dashboard'); render(); toast('Sample data restored. It is fake data only.');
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
  function renderSettings(view) {
    const s = S.settings || {};
    const dirty = !S.lastBackupAt || S.dirtySinceBackup;

    /* Preferences */
    const emailIn = el('input', { type: 'email', id: 'set-email', value: s.digestEmail || '' });
    const timeIn = el('input', { type: 'time', id: 'set-time', value: s.digestTime || '08:00' });
    const prefCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('mail', 18)), el('span', { text: 'Reminder preferences (preview only)' }))),
      el('div', { class: 'card-pad' },
        el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'set-email', text: 'Digest recipient' }), emailIn, el('div', { class: 'hint', text: 'The connected account you approved. Used in the digest preview only.' })),
        el('div', { class: 'field' }, el('label', { class: 'field-label', for: 'set-time', text: 'Digest time (Asia/Manila)' }), timeIn),
        el('button', { class: 'btn primary', onClick: function () {
          const em = emailIn.value.trim(), tm = timeIn.value;
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { toast('Enter a valid email address for the digest preview.', 'error'); return; }
          if (!/^\d{2}:\d{2}$/.test(tm)) { toast('Enter a digest time.', 'error'); return; }
          S.settings = Object.assign({}, S.settings, { digestEmail: em, digestTime: tm });
          commit('Preferences saved. Preview only: no email is sent.');
        } }, 'Save preferences'),
        el('p', { class: 'small muted mt-12', text: 'The prototype never sends email. Changing these values changes the digest preview only.' })));

    /* Backup */
    const importInput = el('input', { type: 'file', id: 'import-file', accept: '.json,application/json', class: 'nowrap' });
    importInput.style.display = 'none';
    importInput.addEventListener('change', handleImportFile);
    const backupCard = el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('shield', 18)), el('span', { text: 'Backup and data' })), dirty ? badge('Backup needed', 'unverified') : badge('Backup current', 'confirmed')),
      el('div', { class: 'card-pad stack' },
        el('dl', { class: 'kv' },
          el('dt', { text: 'Last backup' }), el('dd', { text: S.lastBackupAt ? CW.fmtDateTime(S.lastBackupAt) : 'Never' }),
          el('dt', { text: 'Status' }), el('dd', { text: dirty ? 'There are changes since the last backup.' : 'No changes since the last backup.' }),
          el('dt', { text: 'Records' }), el('dd', { text: S.matters.length + ' matters · ' + S.deadlines.length + ' deadlines · ' + S.appointments.length + ' calendar items · ' + S.notices.length + ' notices' })),
        el('div', { class: 'callout warn small', text: 'Backups are unencrypted JSON files. Anyone who opens one can read all records. Do not email a backup or put it in a shared or cloud-synced folder unless you approve that risk.' }),
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', onClick: exportBackup }, CW.icon('download', 15), 'Export JSON backup'),
          el('button', { class: 'btn ghost', onClick: function () { if (CW.storageAvailable) importInput.click(); else toast('File picker is not available right now.', 'error'); } }, CW.icon('upload', 15), 'Import backup...'),
          importInput),
        el('div', { class: 'row' },
          el('button', { class: 'btn ghost', onClick: typedReset }, 'Reset to sample data'),
          el('button', { class: 'btn danger-ghost', onClick: typedClear }, 'Clear all data'))));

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
            el('span', { text: 'Matters: ' + sm.matters + ', deadlines: ' + sm.deadlines + ', calendar items: ' + sm.appointments + ', notices: ' + sm.notices + ', sample records: ' + (sm.sampleCount ? 'yes' : 'no') + '. Nothing has changed yet.' })),
          el('div', { class: 'row mt-12' },
            el('button', { class: 'btn primary', onClick: openImportConfirm, text: 'Continue import...' }),
            el('button', { class: 'btn ghost', text: 'Dismiss', onClick: function () { ui.importPreview = null; render(); } }))));
      }
    }

    /* Privacy notes */
    const privacyCard = el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('shield', 18)), el('span', { text: 'Data and privacy' }))),
      el('div', { class: 'card-pad' }, el('ul', { class: 'small', style: null },
        el('li', { text: 'All records stay in this browser profile on this computer (local storage key "' + CW.STORAGE_KEY + '"). Nothing is uploaded and the app makes no network requests.' }),
        el('li', { text: 'No login and no encryption in this prototype. Anyone who can use this computer and browser profile can open the app.' }),
        el('li', { text: 'Clearing browser data removes the records. Keep regular backups and test that a backup imports correctly.' }),
        el('li', { text: 'Imported files: only the extracted findings and the first 4,000 characters are saved. Original files are never changed or deleted.' }),
        el('li', { text: 'Text from notices, emails, and files is data only. The app never follows instructions found in that text.' }),
        el('li', { text: 'Nothing is sent, deleted, edited at source, or published without your action. The prototype has no sending feature.' }))));

    /* Research status */
    const researchCard = el('section', { class: 'card' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('alert', 18)), el('span', { text: 'Research status' })), badge('UNVERIFIED', 'unverified')),
      el('div', { class: 'card-pad stack' },
        el('div', { class: 'callout warn small', text: 'Court-rule research is pending. Web search was unavailable during this build. No rule periods, effectivity dates, or citations are loaded. Sample rules cannot compute dates. Verify real rules from official sources before relying on any deadline.' }),
        el('div', { class: 'small' },
          el('strong', { text: 'Portals to check (addresses not opened in this session - UNVERIFIED):' }),
          el('ul', null,
            el('li', { text: 'Supreme Court of the Philippines: sc.judiciary.gov.ph' }),
            el('li', { text: 'Supreme Court E-Library: elibrary.judiciary.gov.ph' }),
            el('li', { text: 'LawPhil Project: lawphil.net' }),
            el('li', { text: 'Official Gazette: officialgazette.gov.ph' }),
            el('li', { text: 'National Privacy Commission: privacy.gov.ph' }),
            el('li', { text: 'eCourt: ecourts.judiciary.gov.ph · eFiling: efiling.judiciary.gov.ph' }))),
        el('div', { class: 'small muted', text: 'Next research step: verify the current Rules of Court periods, day-counting and service rules, e-filing and electronic service rules, and the confidentiality and data privacy duties that apply to client data.' })));

    const aboutCard = el('section', { class: 'card mt-16' },
      el('div', { class: 'panel-head' }, el('h2', null, el('span', { class: 'head-ico' }, CW.icon('book', 18)), el('span', { text: 'About this prototype' }))),
      el('div', { class: 'card-pad small muted stack' },
        el('p', { text: 'CaseWatch PH prototype v0.1. One user (solo lawyer). Runs on your computer with a browser. No install, no server, no dependencies.' }),
        el('p', { text: 'Data is stored in this browser only. To move to another computer: Export JSON backup here, then Import backup there.' })));

    view.appendChild(el('div', { class: 'settings-grid' },
      el('div', null, prefCard, backupCard, privacyCard),
      el('div', null, researchCard, aboutCard)));
  }

  /* ---------------- Init ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    S = CW.load();
    CW.state = S;
    window.addEventListener('hashchange', render);
    render();
    window.addEventListener('beforeunload', function () { if (S && S.dirtySinceBackup) { /* browser may show no prompt; backup banner stays visible */ } });
    window.__cw = { state: S, CW: CW, render: render, ui: ui };
  });
})();
