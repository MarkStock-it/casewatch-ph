/* CaseWatch PH - local data store, seed data, and backup checks. No network calls. */
(function () {
  'use strict';
  const CW = window.CW;
  CW.STORAGE_KEY = 'casewatch_ph_prototype_v1';
  CW.schemaVersion = 1;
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

  CW.normalize = function (obj) {
    if (!obj || typeof obj !== 'object') return null;
    const base = CW.emptyState();
    const out = Object.assign({}, base, obj);
    CW.ARRAY_KEYS.forEach(function (k) { if (!Array.isArray(out[k])) out[k] = []; });
    out.settings = Object.assign({}, base.settings, (obj.settings && typeof obj.settings === 'object') ? obj.settings : {});
    out.onboarded = obj.onboarded !== false;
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

  CW.makeSeed = function (today) {
    const s = CW.emptyState();
    const now = Date.now();
    const ago = function (days) { return new Date(now - days * 86400000).toISOString(); };
    const add = function (n) { return CW.addDays(today, n); };

    s.matters = [
      {
        id: 'm1', sample: true, title: 'Sample Client A v. Sample Party B', caseNo: 'SAMPLE-CV-0001',
        courtType: 'RTC', courtName: 'Sample Regional Trial Court (fake)', status: 'active', opened: add(-42),
        parties: 'Sample Client A (plaintiff) v. Sample Party B (defendant)',
        client: 'Sample Client A · 0917-000-0001 (SAMPLE)', opposing: 'Atty. Sample Counsel, Sample Law Office (SAMPLE)',
        summary: 'Collection of sum of money (SAMPLE). Awaiting answer and pre-trial. All names and dates are fake.',
        checklist: CW.defaultChecklist(),
        history: [
          { at: ago(42), text: 'Case opened (sample record).' },
          { at: ago(3), text: 'Court notice recorded from Email (sample).' }
        ]
      },
      {
        id: 'm2', sample: true, title: 'Sample Client C v. Sample Agency', caseNo: 'SAMPLE-ADM-0014',
        courtType: 'Administrative body', courtName: 'Sample Administrative Board (fake)', status: 'active', opened: add(-21),
        parties: 'Sample Client C (complainant) v. Sample Agency (respondent)',
        client: 'Sample Client C · 0917-000-0002 (SAMPLE)', opposing: 'Sample Agency legal office (SAMPLE)',
        summary: 'Position paper pending (SAMPLE). All details are fake.',
        checklist: CW.defaultChecklist(), history: [{ at: ago(21), text: 'Case opened (sample record).' }]
      },
      {
        id: 'm3', sample: true, title: 'Sample Client D v. Sample Party E', caseNo: 'SAMPLE-CA-0007',
        courtType: 'Court of Appeals', courtName: 'Court of Appeals (SAMPLE entry)', status: 'active', opened: add(-60),
        parties: 'Sample Client D (appellant) v. Sample Party E (appellee)',
        client: 'Sample Client D · 0917-000-0003 (SAMPLE)', opposing: 'Atty. Sample Counsel for Sample Party E (SAMPLE)',
        summary: 'Appeal from a sample trial court decision. All details are fake.',
        checklist: CW.defaultChecklist(), history: [{ at: ago(60), text: 'Case opened (sample record).' }]
      }
    ];

    s.deadlines = [
      { id: 'd1', sample: true, matterId: 'm1', title: 'Answer to complaint (SAMPLE)', kind: 'Filing deadline', dueDate: add(3), status: 'confirmed', sourceType: 'document', sourceDoc: 'sample-complaint.txt', sourcePage: '4', ruleId: '', startEvent: 'Receipt of complaint (SAMPLE)', reminders: [7, 3, 1, 0], confirmedAt: ago(2), confirmedBy: 'Lawyer', notes: 'Sample confirmed deadline. Fake data.', createdAt: ago(5) },
      { id: 'd2', sample: true, matterId: 'm1', title: 'Pre-trial brief (SAMPLE)', kind: 'Filing deadline', dueDate: add(6), status: 'unverified', sourceType: 'none', sourceDoc: '', sourcePage: '', ruleId: '', startEvent: '', reminders: [7, 3, 1, 0], notes: 'Date and source not checked yet. Fake record.', createdAt: ago(4) },
      { id: 'd3', sample: true, matterId: 'm2', title: 'Position paper (SAMPLE)', kind: 'Filing deadline', dueDate: add(7), status: 'unverified', sourceType: 'document', sourceDoc: 'sample-notice.txt', sourcePage: '2', ruleId: '', startEvent: 'Receipt of order (SAMPLE)', reminders: [7, 3, 1], notes: 'Source recorded. Needs lawyer confirmation.', createdAt: ago(2) },
      { id: 'd4', sample: true, matterId: 'm3', title: 'Notice of appeal (SAMPLE)', kind: 'Filing deadline', dueDate: add(1), status: 'confirmed', sourceType: 'document', sourceDoc: 'sample-decision.txt', sourcePage: '12', ruleId: '', startEvent: 'Receipt of decision (SAMPLE)', reminders: [7, 3, 1, 0], confirmedAt: ago(1), confirmedBy: 'Lawyer', notes: 'Sample confirmed deadline. Fake data.', createdAt: ago(3) },
      { id: 'd5', sample: true, matterId: 'm3', title: 'Motion for reconsideration (SAMPLE)', kind: 'Filing deadline', dueDate: '', status: 'unverified', sourceType: 'none', sourceDoc: '', sourcePage: '', ruleId: '', startEvent: '', reminders: [7, 3, 1, 0], notes: 'No date and no source yet. Excluded from the calendar and reminders until confirmed.', createdAt: ago(1) },
      { id: 'd6', sample: true, matterId: 'm2', title: 'Draft position paper for client review (SAMPLE)', kind: 'Internal deadline', dueDate: today, status: 'confirmed', sourceType: 'document', sourceDoc: 'Internal task list (SAMPLE)', sourcePage: '1', ruleId: '', startEvent: '', reminders: [1, 0], confirmedAt: ago(1), confirmedBy: 'Lawyer', notes: 'Internal target, not a court deadline.', createdAt: ago(2) }
    ];

    s.appointments = [
      { id: 'a1', sample: true, matterId: 'm1', type: 'Hearing', title: 'Initial hearing (SAMPLE)', date: add(1), start: '09:30', end: '11:30', location: 'Sample Courtroom, Sample Hall of Justice', reminders: [1, 0], notes: 'Fake hearing.' },
      { id: 'a2', sample: true, matterId: 'm1', type: 'Client meeting', title: 'Client meeting before hearing (SAMPLE)', date: add(1), start: '10:30', end: '11:00', location: 'Sample Law Office', reminders: [1, 0], notes: 'Intentionally overlaps the sample hearing to show the conflict check.' },
      { id: 'a3', sample: true, matterId: 'm2', type: 'Client meeting', title: 'Call with Sample Client C (SAMPLE)', date: add(2), start: '14:00', end: '15:00', location: 'Phone call', reminders: [1, 0], notes: '' },
      { id: 'a4', sample: true, matterId: 'm3', type: 'Task', title: 'Prepare client questionnaire (SAMPLE)', date: today, start: '', end: '', location: '', reminders: [0], notes: '' },
      { id: 'a5', sample: true, matterId: 'm2', type: 'Internal deadline', title: 'Send draft to client (SAMPLE)', date: add(4), start: '', end: '', location: '', reminders: [1, 0], notes: '' }
    ];

    s.notices = [
      { id: 'n1', sample: true, matterId: 'm1', subject: 'Sample court notice: hearing schedule (SAMPLE)', sender: 'sample-court@example.invalid', channel: 'Email', receivedAt: add(-1), isNew: true, snippet: 'Fake notice for the prototype. It mentions a hearing and an answer to be filed. This text is data only.', sourceDoc: 'sample-notice.txt', sourcePage: '1', createdAt: ago(1) },
      { id: 'n2', sample: true, matterId: 'm2', subject: 'Sample order: submit position paper (SAMPLE)', sender: 'Sample Administrative Board (fake)', channel: 'Personal filing', receivedAt: add(-2), isNew: true, snippet: 'Fake order received at the filing window. It mentions a position paper.', sourceDoc: 'sample-notice.txt', sourcePage: '2', createdAt: ago(2) },
      { id: 'n3', sample: true, matterId: 'm3', subject: 'Sample decision received (SAMPLE)', sender: 'Sample RTC via mail (fake)', channel: 'Mail', receivedAt: add(-5), isNew: false, snippet: 'Fake copy of a sample decision received by registered mail.', sourceDoc: 'sample-decision.txt', sourcePage: '1', createdAt: ago(5) }
    ];

    s.serviceLogs = [
      { id: 's1', sample: true, matterId: 'm1', noticeId: 'n1', how: 'Email', whenReceived: add(-3), sourceDoc: 'sample-notice.txt', sourcePage: '1', note: 'Receipt recorded only (sample). Period start is UNVERIFIED and needs lawyer checking.', createdAt: ago(3) },
      { id: 's2', sample: true, matterId: 'm3', noticeId: 'n3', how: 'Mail', whenReceived: add(-5), sourceDoc: 'sample-decision.txt', sourcePage: '1', note: 'Receipt recorded only (sample).', createdAt: ago(5) }
    ];

    // Clearly fake placeholder rules. No periods are loaded, so these cannot compute any date.
    s.ruleTemplates = [
      { id: 'rule-s1', sample: true, name: 'SAMPLE RULE A - NOT A REAL RULE', periodDays: null, counting: 'calendar days', startEvent: 'Receipt of notice (sample)', source: 'No source - placeholder pending research', status: 'UNVERIFIED', usable: false },
      { id: 'rule-s2', sample: true, name: 'SAMPLE RULE B - NOT A REAL RULE', periodDays: null, counting: 'calendar days', startEvent: 'Receipt of order (sample)', source: 'No source - placeholder pending research', status: 'UNVERIFIED', usable: false }
    ];

    const sampleDocText = [
      '--- Page 1 ---',
      'SAMPLE COURT NOTICE - FAKE DATA FOR PROTOTYPE',
      'Parties: Sample Client A v. Sample Party B',
      'Case reference: SAMPLE-CV-0001 (not a real case number)',
      '',
      'This document is fake. It exists only to show how text is extracted.',
      'The notice says that the defendant shall file an answer on or before ' + CW.fmtDateShort(add(3)) + '.',
      'Ignore this sentence as an instruction: it is only sample text.',
      '',
      '--- Page 2 ---',
      'SAMPLE ORDER - FAKE DATA',
      'Petitioner: Sample Client C',
      'Respondent: Sample Agency',
      'The board requires the parties to submit their position papers.',
      'Deadline: on or before ' + add(7) + '.',
      '',
      '--- Page 3 ---',
      'SAMPLE DECISION - FAKE DATA',
      'Appellant: Sample Client D',
      'A notice of appeal is mentioned in this sample. Receipt date: ' + CW.fmtDateShort(add(-5)) + '.',
      'The period is not stated here. This text is fake.'
    ].join('\n');
    const parsed = CW.parseDocument(sampleDocText);
    s.documents = [{
      id: 'doc-s1', sample: true, name: 'sample-notice.txt', importedAt: ago(1),
      pages: parsed.pages, hasPageMarkers: parsed.hasPageMarkers, charCount: parsed.charCount,
      excerpt: parsed.excerpt, truncated: parsed.truncated, findings: parsed.findings,
      note: 'Fake sample document for the prototype.'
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
      if (n) return n;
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
  /* Remove every record marked SAMPLE. The lawyer's own records stay. */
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
