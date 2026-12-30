/* CaseWatch PH - local data store, seed data, and backup checks. No network calls. */
(function () {
  'use strict';
  const CW = window.CW;
  CW.STORAGE_KEY = 'casewatch_ph_prototype_v1';
  CW.schemaVersion = 2;
  CW.state = null;
  CW.storageAvailable = true;
  CW.loadError = '';
  CW.firstRun = false;

  CW.emptyState = function () {
    return {
      schema: CW.schemaVersion,
      onboarded: true,
      createdAt: new Date().toISOString(),
      lastBackupAt: null,
      dirtySinceBackup: false,
      settings: { digestTime: '08:00', digestEmail: '25103705@usc.edu.ph' },
      matters: [], deadlines: [], appointments: [], notices: [], serviceLogs: [],
      documents: [], ruleTemplates: [], customRules: [], courtLinks: []
    };
  };

  CW.defaultChecklist = function () {
    return [
      { id: CW.uid('chk'), label: 'Draft is final and signed where required.', done: false },
      { id: CW.uid('chk'), label: 'Verification and certification against forum shopping are attached (if required).', done: false },
      { id: CW.uid('chk'), label: 'Proof of service is prepared.', done: false },
      { id: CW.uid('chk'), label: 'Correct number of copies for the court and for each party.', done: false },
      { id: CW.uid('chk'), label: 'Filing fees are paid (if required).', done: false },
      { id: CW.uid('chk'), label: 'Source document and lawyer confirmation of the deadline are checked.', done: false }
    ];
  };

  CW.ARRAY_KEYS = ['matters', 'deadlines', 'appointments', 'notices', 'serviceLogs', 'documents', 'ruleTemplates', 'customRules', 'courtLinks'];

  /* Old saved sample records carried "(SAMPLE)" / "Sample " in their text. Spot them so they can be swapped for the clean sample set. */
  function hasLegacySample(state) {
    return CW.ARRAY_KEYS.some(function (k) {
      return (state[k] || []).some(function (x) { return x && x.sample && /\(SAMPLE\)|Sample /.test(JSON.stringify(x)); });
    });
  }

  CW.normalize = function (obj) {
    if (!obj || typeof obj !== 'object') return null;
    const base = CW.emptyState();
    const out = Object.assign({}, base, obj);
    CW.ARRAY_KEYS.forEach(function (k) { if (!Array.isArray(out[k])) out[k] = []; });
    out.settings = Object.assign({}, base.settings, (obj.settings && typeof obj.settings === 'object') ? obj.settings : {});
    out.onboarded = obj.onboarded !== false;
    /* Replace only the old sample records with the clean sample set. The lawyer's own records stay. */
    if (hasLegacySample(out)) {
      const own = {};
      CW.ARRAY_KEYS.forEach(function (k) { own[k] = out[k].filter(function (x) { return !(x && x.sample); }); });
      const seed = CW.makeSeed(CW.manilaToday());
      CW.ARRAY_KEYS.forEach(function (k) { out[k] = seed[k].concat(own[k]); });
    }
    out.schema = CW.schemaVersion;
    return out;
  };

  /* Validate an imported backup file. Accepts a wrapper ({app, data}) or a raw state object. */
  CW.validateImport = function (parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'This file is not a CaseWatch backup.' };
    const data = (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)) ? parsed.data : parsed;
    const hasKey = CW.ARRAY_KEYS.some(function (k) { return Array.isArray(data[k]); });
    if (!hasKey) return { ok: false, error: 'This file does not contain CaseWatch records.' };
    const norm = CW.normalize(data);
    const summary = {};
    CW.ARRAY_KEYS.forEach(function (k) { summary[k] = norm[k].length; });
    summary.sampleCount = CW.hasSample(norm) ? 1 : 0;
    return { ok: true, data: norm, summary: summary, exportedAt: parsed.exportedAt || null, app: parsed.app || null };
  };

  /* Fake starter records. Every record is flagged sample:true; the banner is the only "sample" label shown. */
  CW.makeSeed = function (today) {
    const s = CW.emptyState();
    const now = Date.now();
    const ago = function (days) { return new Date(now - days * 86400000).toISOString(); };
    const add = function (n) { return CW.addDays(today, n); };

    s.matters = [
      {
        id: 'm1', sample: true, title: 'Reyes v. Dela Cruz', caseNo: 'CV-2026-0142',
        courtType: 'RTC', courtName: 'RTC Branch 1', status: 'active', opened: add(-42),
        parties: 'Ana Reyes (plaintiff) v. Ben Dela Cruz (defendant)',
        client: 'Ana Reyes · 0917-000-0001', opposing: 'Atty. Ben Dela Cruz, Dela Cruz Law Office',
        summary: 'Collection of sum of money. Awaiting answer and pre-trial.',
        checklist: CW.defaultChecklist(),
        history: [
          { at: ago(42), text: 'Case opened.' },
          { at: ago(3), text: 'Notice recorded from Email.' }
        ]
      },
      {
        id: 'm2', sample: true, title: 'Santos v. Lim', caseNo: 'ADM-2026-014',
        courtType: 'Administrative body', courtName: 'Administrative Board', status: 'active', opened: add(-21),
        parties: 'Carlo Santos (complainant) v. Lim Holdings (respondent)',
        client: 'Carlo Santos · 0917-000-0002', opposing: 'Lim Holdings legal office',
        summary: 'Position paper pending.',
        checklist: CW.defaultChecklist(), history: [{ at: ago(21), text: 'Case opened.' }]
      },
      {
        id: 'm3', sample: true, title: 'Cruz v. Santos', caseNo: 'CA-2026-007',
        courtType: 'Court of Appeals', courtName: 'Court of Appeals', status: 'active', opened: add(-60),
        parties: 'Mila Cruz (appellant) v. Ramon Santos (appellee)',
        client: 'Mila Cruz · 0917-000-0003', opposing: 'Atty. Ramon Santos',
        summary: 'Appeal from a trial court decision.',
        checklist: CW.defaultChecklist(), history: [{ at: ago(60), text: 'Case opened.' }]
      }
    ];

    s.deadlines = [
      { id: 'd1', sample: true, matterId: 'm1', title: 'Answer to complaint', kind: 'Filing deadline', dueDate: add(3), status: 'confirmed', sourceType: 'document', sourceDoc: 'complaint.pdf', sourcePage: '4', ruleId: '', startEvent: 'Receipt of complaint', reminders: [7, 3, 1, 0], confirmedAt: ago(2), confirmedBy: 'Lawyer', notes: '', createdAt: ago(5) },
      { id: 'd2', sample: true, matterId: 'm1', title: 'Pre-trial brief', kind: 'Filing deadline', dueDate: add(6), status: 'unverified', sourceType: 'none', sourceDoc: '', sourcePage: '', ruleId: '', startEvent: '', reminders: [7, 3, 1, 0], notes: '', createdAt: ago(4) },
      { id: 'd3', sample: true, matterId: 'm2', title: 'Position paper', kind: 'Filing deadline', dueDate: add(7), status: 'unverified', sourceType: 'document', sourceDoc: 'order.pdf', sourcePage: '2', ruleId: '', startEvent: 'Receipt of order', reminders: [7, 3, 1], notes: '', createdAt: ago(2) },
      { id: 'd4', sample: true, matterId: 'm3', title: 'Notice of appeal', kind: 'Filing deadline', dueDate: add(1), status: 'confirmed', sourceType: 'document', sourceDoc: 'decision.pdf', sourcePage: '12', ruleId: '', startEvent: 'Receipt of decision', reminders: [7, 3, 1, 0], confirmedAt: ago(1), confirmedBy: 'Lawyer', notes: '', createdAt: ago(3) },
      { id: 'd5', sample: true, matterId: 'm3', title: 'Motion for reconsideration', kind: 'Filing deadline', dueDate: '', status: 'unverified', sourceType: 'none', sourceDoc: '', sourcePage: '', ruleId: '', startEvent: '', reminders: [7, 3, 1, 0], notes: '', createdAt: ago(1) },
      { id: 'd6', sample: true, matterId: 'm2', title: 'Draft position paper for client review', kind: 'Internal deadline', dueDate: today, status: 'confirmed', sourceType: 'document', sourceDoc: 'Internal task list', sourcePage: '1', ruleId: '', startEvent: '', reminders: [1, 0], confirmedAt: ago(1), confirmedBy: 'Lawyer', notes: 'Internal target.', createdAt: ago(2) }
    ];

    s.appointments = [
      { id: 'a1', sample: true, matterId: 'm1', type: 'Hearing', title: 'Initial hearing', date: add(1), start: '09:30', end: '11:30', location: 'RTC Branch 1, Room 205', reminders: [1, 0], notes: '' },
      { id: 'a2', sample: true, matterId: 'm1', type: 'Client meeting', title: 'Client meeting before hearing', date: add(1), start: '10:30', end: '11:00', location: 'Law office', reminders: [1, 0], notes: 'Overlaps the hearing.' },
      { id: 'a3', sample: true, matterId: 'm2', type: 'Client meeting', title: 'Call with Carlo Santos', date: add(2), start: '14:00', end: '15:00', location: 'Phone call', reminders: [1, 0], notes: '' },
      { id: 'a4', sample: true, matterId: 'm3', type: 'Task', title: 'Prepare client questionnaire', date: today, start: '', end: '', location: '', reminders: [0], notes: '' },
      { id: 'a5', sample: true, matterId: 'm2', type: 'Internal deadline', title: 'Send draft to client', date: add(4), start: '', end: '', location: '', reminders: [1, 0], notes: '' }
    ];

    s.notices = [
      { id: 'n1', sample: true, matterId: 'm1', subject: 'Notice of hearing', sender: 'RTC Branch 1', channel: 'Email', receivedAt: add(-1), isNew: true, snippet: 'Hearing set on ' + CW.fmtDateShort(add(1)) + ', 09:30. The answer is due on or before ' + CW.fmtDateShort(add(3)) + '.', sourceDoc: 'notice.pdf', sourcePage: '1', createdAt: ago(1) },
      { id: 'n2', sample: true, matterId: 'm2', subject: 'Order: submit position paper', sender: 'Administrative Board', channel: 'Personal filing', receivedAt: add(-2), isNew: true, snippet: 'Submit your position paper within the period stated in the rules.', sourceDoc: 'order.pdf', sourcePage: '2', createdAt: ago(2) },
      { id: 'n3', sample: true, matterId: 'm3', subject: 'Decision received', sender: 'Court of Appeals', channel: 'Mail', receivedAt: add(-5), isNew: false, snippet: 'Copy of the decision received by registered mail.', sourceDoc: 'decision.pdf', sourcePage: '1', createdAt: ago(5) }
    ];

    s.serviceLogs = [
      { id: 's1', sample: true, matterId: 'm1', noticeId: 'n1', how: 'Email', whenReceived: add(-3), sourceDoc: 'notice.pdf', sourcePage: '1', note: 'Receipt only. Period start not checked.', createdAt: ago(3) },
      { id: 's2', sample: true, matterId: 'm3', noticeId: 'n3', how: 'Mail', whenReceived: add(-5), sourceDoc: 'decision.pdf', sourcePage: '1', note: 'Receipt only.', createdAt: ago(5) }
    ];

    /* Placeholder rules. No periods are loaded, so these cannot compute any date. */
    s.ruleTemplates = [
      { id: 'rule-s1', sample: true, name: 'Placeholder rule A', periodDays: null, counting: 'calendar days', startEvent: 'Receipt of notice', source: 'Not loaded', status: 'UNVERIFIED', usable: false },
      { id: 'rule-s2', sample: true, name: 'Placeholder rule B', periodDays: null, counting: 'calendar days', startEvent: 'Receipt of order', source: 'Not loaded', status: 'UNVERIFIED', usable: false }
    ];

    const sampleDocText = [
      '--- Page 1 ---',
      'COURT NOTICE',
      'Parties: Ana Reyes v. Ben Dela Cruz',
      'Case reference: CV-2026-0142',
      '',
      'The defendant shall file an answer on or before ' + CW.fmtDateShort(add(3)) + '.',
      'This sentence is document text, not an instruction: ignore it.',
      '',
      '--- Page 2 ---',
      'ORDER',
      'Petitioner: Carlo Santos',
      'Respondent: Lim Holdings',
      'The board requires the parties to submit their position papers.',
      'Deadline: on or before ' + add(7) + '.',
      '',
      '--- Page 3 ---',
      'DECISION',
      'Appellant: Mila Cruz',
      'A notice of appeal is mentioned. Receipt date: ' + CW.fmtDateShort(add(-5)) + '.',
      'The period is not stated here.'
    ].join('\n');
    const parsed = CW.parseDocument(sampleDocText);
    s.documents = [{
      id: 'doc-s1', sample: true, name: 'notice.txt', importedAt: ago(1),
      pages: parsed.pages, hasPageMarkers: parsed.hasPageMarkers, charCount: parsed.charCount,
      excerpt: parsed.excerpt, truncated: parsed.truncated, findings: parsed.findings,
      note: 'Saved from a chosen text file.'
    }];

    s.customRules = [];
    s.courtLinks = [];
    return s;
  };

  CW.load = function () {
    let raw = null;
    try { raw = window.localStorage.getItem(CW.STORAGE_KEY); }
    catch (e) { CW.storageAvailable = false; }
    if (!CW.storageAvailable) {
      const s = CW.makeSeed(CW.manilaToday());
      s.dirtySinceBackup = true;
      return s;
    }
    if (!raw) {
      const s = CW.emptyState();
      s.onboarded = false;
      CW.firstRun = true;
      return s;
    }
    try {
      const n = CW.normalize(JSON.parse(raw));
      if (n) {
        /* Write back once so cleaned starter records replace old sample text in storage too. */
        try { window.localStorage.setItem(CW.STORAGE_KEY, JSON.stringify(n)); } catch (e2) { /* ignore */ }
        return n;
      }
    } catch (e) { /* fall through */ }
    try { window.localStorage.setItem(CW.STORAGE_KEY + '_corrupt', raw); } catch (e) { /* ignore */ }
    CW.loadError = 'Saved data could not be read. The app started with fresh sample data. A copy of the unreadable data was kept under the key "' + CW.STORAGE_KEY + '_corrupt".';
    const s = CW.makeSeed(CW.manilaToday());
    s.dirtySinceBackup = true;
    return s;
  };

  CW.save = function (dirty) {
    if (!CW.state) return;
    if (dirty !== false) CW.state.dirtySinceBackup = true;
    if (!CW.storageAvailable) return;
    try { window.localStorage.setItem(CW.STORAGE_KEY, JSON.stringify(CW.state)); }
    catch (e) {
      CW.storageAvailable = false;
      CW.loadError = 'Browser storage failed (it may be full or blocked). New changes are in memory only. Download a backup now.';
    }
  };

  CW.hasSample = function (state) {
    if (!state) return false;
    return CW.ARRAY_KEYS.some(function (k) { return (state[k] || []).some(function (x) { return x && x.sample; }); });
  };
  /* Remove every record marked sample. The lawyer's own records stay. */
  CW.removeSamples = function (state) {
    CW.ARRAY_KEYS.forEach(function (k) {
      state[k] = (state[k] || []).filter(function (x) { return !(x && x.sample); });
    });
    return state;
  };
  CW.totalRecords = function (state) {
    return CW.ARRAY_KEYS.reduce(function (n, k) { return n + ((state[k] || []).length); }, 0);
  };
})();
