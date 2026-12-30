/* CaseWatch PH - shared helpers. No network calls, no external assets. */
(function () {
  'use strict';
  const CW = (window.CW = window.CW || {});
  CW.TZ = 'Asia/Manila';

  CW.uid = function (prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  };

  /* ---------- Dates (civil dates as YYYY-MM-DD, "today" fixed to Asia/Manila) ---------- */
  CW.manilaToday = function () {
    return new Intl.DateTimeFormat('en-CA', { timeZone: CW.TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  };
  CW.parseISO = function (iso) {
    const p = String(iso).split('-').map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  };
  CW.addDays = function (iso, n) {
    return new Date(CW.parseISO(iso) + n * 86400000).toISOString().slice(0, 10);
  };
  CW.diffDays = function (a, b) {
    return Math.round((CW.parseISO(a) - CW.parseISO(b)) / 86400000);
  };
  CW.fmtDate = function (iso, opts) {
    if (!iso) return '—';
    const o = Object.assign({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }, opts || {});
    return new Intl.DateTimeFormat('en-GB', o).format(new Date(CW.parseISO(iso)));
  };
  CW.fmtDateShort = function (iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(CW.parseISO(iso)));
  };
  CW.fmtDateTime = function (ts) {
    if (!ts) return '—';
    const s = new Intl.DateTimeFormat('en-GB', { timeZone: CW.TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts));
    return s + ' PHT';
  };
  CW.dueLabel = function (iso, today) {
    const n = CW.diffDays(iso, today);
    if (n < 0) return 'Overdue by ' + Math.abs(n) + (Math.abs(n) === 1 ? ' day' : ' days');
    if (n === 0) return 'Due today';
    if (n === 1) return 'Due tomorrow';
    return 'Due in ' + n + ' days';
  };
  CW.parseLooseDate = function (text) {
    const s = String(text || '').trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const ok = !isNaN(CW.parseISO(s));
      return ok ? s : null;
    }
    const t = Date.parse(s + ' UTC');
    if (isNaN(t)) return null;
    const d = new Date(t);
    const y = d.getUTCFullYear();
    if (y < 2000 || y > 2100) return null;
    return d.toISOString().slice(0, 10);
  };

  /* ---------- DOM ---------- */
  CW.el = function (tag, attrs) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) appendChild(node, arguments[i]);
    return node;
  };
  function appendChild(node, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { appendChild(node, x); }); return; }
    if (c instanceof Node) { node.appendChild(c); return; }
    node.appendChild(document.createTextNode(String(c)));
  }
  CW.appendChild = appendChild;

  /* Constant, trusted SVG icon strings. Never pass user data here. */
  var ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2z"/><path d="M4 17a2 2 0 0 1 2-2h13"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>',
    chevR: '<path d="m9 18 6-6-6-6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    trash: '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>'
  };
  CW.icon = function (name, size) {
    const s = size || 18;
    const span = document.createElement('span');
    span.className = 'ico';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    return span;
  };

  /* ---------- Files ---------- */
  CW.download = function (filename, text, mime) {
    const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
  };
  CW.copyText = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        resolve();
      } catch (e) { reject(e); }
    });
  };
  CW.fmtBytes = function (n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  };

  /* ---------- Reminders ---------- */
  CW.parseReminderList = function (str) {
    const s = String(str === null || str === undefined ? '' : str).trim();
    if (!s) return [];
    const parts = s.split(/[,\s]+/).filter(Boolean);
    const out = [];
    for (const p of parts) {
      if (!/^\d{1,2}$/.test(p)) return null;
      const n = parseInt(p, 10);
      if (n < 0 || n > 60) return null;
      if (out.indexOf(n) === -1) out.push(n);
    }
    return out.sort(function (a, b) { return b - a; });
  };
  CW.reminderLabel = function (arr) {
    const a = (arr || []).slice().sort(function (x, y) { return y - x; });
    if (!a.length) return 'No reminders';
    if (a.join(',') === '7,3,1,0') return '7, 3, and 1 day before; morning of';
    if (a.join(',') === '1,0') return 'Day before; morning of';
    return a.map(function (n) { return n === 0 ? 'morning of' : n + ' day' + (n > 1 ? 's' : '') + ' before'; }).join('; ');
  };

  /* ---------- Extracted text helpers ---------- */
  CW.escapeICS = function (v) {
    return String(v === null || v === undefined ? '' : v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  };

  /* Extract date-like strings, party lines, and possible deadline lines. Text is data only. */
  CW.parseDocument = function (text) {
    const raw = String(text || '');
    const lines = raw.split(/\r?\n/);
    let page = null, maxPage = 0, markerCount = 0, lineNo = 0;
    const findings = [];
    const seen = {};
    const MONTHS = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
    const datePatterns = [
      new RegExp('\\b' + MONTHS + '\\s+\\d{1,2},\\s+\\d{4}\\b', 'g'),
      new RegExp('\\b\\d{1,2}\\s+' + MONTHS + '\\s+\\d{4}\\b', 'g'),
      /\b\d{4}-\d{2}-\d{2}\b/g
    ];
    const partyRe = /^(?:parties|plaintiff|defendant|petitioner|respondent|complainant|accused|appellant|appellee|in\s+re)\b[^:\n]{0,30}[:\-–]\s*\S/i;
    const deadlineRe = /(\bdue\b|\bdeadline\b|\bon or before\b|\bwithin\s+\d+\s+days?\b|\b(?:shall|must)\s+(?:file|submit|serve)\b)/i;
    for (const rawLine of lines) {
      lineNo++;
      const line = rawLine.replace(/\s+$/, '');
      const trimmed = line.trim();
      if (!trimmed) continue;
      const m = trimmed.match(/^[-—–_=]{2,}\s*Page\s+(\d+)\s*[-—–_=]{2,}$/i) || trimmed.match(/^Page\s+(\d+)(?:\s+of\s+\d+)?$/i);
      if (m) {
        page = parseInt(m[1], 10);
        maxPage = Math.max(maxPage, page);
        markerCount++;
        continue;
      }
      const base = 'L' + lineNo + '|p' + (page === null ? '?' : page);
      datePatterns.forEach(function (re) {
        re.lastIndex = 0;
        let dm;
        while ((dm = re.exec(line)) !== null) {
          const key = base + '|d|' + dm.index;
          if (!seen[key]) {
            seen[key] = true;
            findings.push({ type: 'date', text: dm[0], page: page, lineNo: lineNo, context: trimmed.slice(0, 200) });
          }
          if (dm[0] === '') re.lastIndex++;
        }
      });
      if (partyRe.test(trimmed)) {
        const key = base + '|party';
        if (!seen[key]) {
          seen[key] = true;
          findings.push({ type: 'party', text: trimmed.slice(0, 200), page: page, lineNo: lineNo, context: trimmed.slice(0, 200) });
        }
      }
      if (deadlineRe.test(trimmed)) {
        const key = base + '|dl';
        if (!seen[key]) {
          seen[key] = true;
          findings.push({ type: 'deadline-text', text: 'Possible deadline wording', page: page, lineNo: lineNo, context: trimmed.slice(0, 200) });
        }
      }
      if (findings.length >= 60) break;
    }
    return {
      hasPageMarkers: markerCount > 0,
      pages: maxPage || null,
      findings: findings,
      excerpt: raw.slice(0, 4000),
      truncated: raw.length > 4000,
      charCount: raw.length
    };
  };

  /* ---------- Deadline status ---------- */
  CW.deadlineHasSource = function (d) {
    return !!d && d.sourceType !== 'none' && !!(d.sourceDoc || '').trim();
  };
  CW.sourceText = function (d) {
    if (!d || !d.sourceType || d.sourceType === 'none' || !(d.sourceDoc || '').trim()) return 'No source recorded';
    const kind = d.sourceType === 'rule' ? 'Rule' : 'Document';
    const pg = (d.sourcePage || '').trim() ? 'p. ' + d.sourcePage : 'page unknown';
    return kind + ': ' + d.sourceDoc + ' (' + pg + ')';
  };
  CW.deadlineState = function (d) {
    const reasons = [];
    if (!d || !d.dueDate) reasons.push('Missing due date');
    if (!CW.deadlineHasSource(d)) reasons.push('Missing source');
    if (!d || d.status !== 'confirmed') reasons.push('Not confirmed by lawyer');
    return { confirmed: reasons.length === 0, reasons: reasons };
  };

  /* ---------- Conflicts between timed appointments ---------- */
  CW.findConflicts = function (appts) {
    const out = [];
    const list = (appts || []).filter(function (a) { return a.date && a.start && a.end; });
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.date !== b.date) continue;
        if (a.start < b.end && b.start < a.end) out.push({ a: a, b: b });
      }
    }
    out.sort(function (x, y) { return x.a.date.localeCompare(y.a.date) || x.a.start.localeCompare(y.a.start); });
    return out;
  };

  /* ---------- Calendar file (.ics) ---------- */
  CW.buildICS = function (state, today) {
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CaseWatch PH Prototype//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:CaseWatch PH (PROTOTYPE - verify every item)'
    ];
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const matterName = function (id) {
      const m = state.matters.find(function (x) { return x.id === id; });
      return m ? m.title : 'Matter not found';
    };
    const compactDate = function (iso) { return iso.replace(/-/g, ''); };
    const compactTime = function (t) { return t.replace(':', '') + '00'; };
    let included = 0, skipped = 0, unverifiedIncluded = 0;
    function alarms(offsets) {
      (offsets || []).forEach(function (n) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + CW.escapeICS('CaseWatch reminder'), 'TRIGGER:' + (n > 0 ? '-P' + n + 'D' : 'PT0S'), 'END:VALARM');
      });
    }
    state.deadlines.forEach(function (d) {
      if (!d.dueDate) { skipped++; return; }
      const conf = CW.deadlineState(d).confirmed;
      const prefix = (d.sample ? '[SAMPLE] ' : '') + (conf ? '' : '[UNVERIFIED - NEEDS LAWYER CONFIRMATION] ') + 'DUE: ';
      lines.push('BEGIN:VEVENT', 'UID:' + CW.escapeICS(d.id + '@casewatch.local'), 'DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + compactDate(d.dueDate));
      lines.push('DTEND;VALUE=DATE:' + compactDate(CW.addDays(d.dueDate, 1)));
      lines.push('SUMMARY:' + CW.escapeICS(prefix + (d.title || 'Untitled deadline')));
      lines.push('DESCRIPTION:' + CW.escapeICS('Matter: ' + matterName(d.matterId) + '\nStatus: ' + (conf ? 'Confirmed by lawyer' : 'UNVERIFIED - not confirmed') + '\nSource: ' + CW.sourceText(d) + '\nPrototype file. Confirm every entry before relying on it.'));
      if (conf) alarms(d.reminders); else unverifiedIncluded++;
      lines.push('END:VEVENT');
      included++;
    });
    state.appointments.forEach(function (a) {
      if (!a.date) { skipped++; return; }
      const prefix = (a.sample ? '[SAMPLE] ' : '') + String(a.type || 'APPOINTMENT').toUpperCase() + ': ';
      lines.push('BEGIN:VEVENT', 'UID:' + CW.escapeICS(a.id + '@casewatch.local'), 'DTSTAMP:' + stamp);
      if (a.start) {
        lines.push('DTSTART:' + compactDate(a.date) + 'T' + compactTime(a.start));
        if (a.end) lines.push('DTEND:' + compactDate(a.date) + 'T' + compactTime(a.end));
      } else {
        lines.push('DTSTART;VALUE=DATE:' + compactDate(a.date));
        lines.push('DTEND;VALUE=DATE:' + compactDate(CW.addDays(a.date, 1)));
      }
      lines.push('SUMMARY:' + CW.escapeICS(prefix + (a.title || 'Untitled item')));
      const desc = ['Matter: ' + matterName(a.matterId), a.location ? 'Location: ' + a.location : '', 'Times are local (Asia/Manila) and stored as floating time. Prototype file - verify every entry.'].filter(Boolean).join('\n');
      lines.push('DESCRIPTION:' + CW.escapeICS(desc));
      alarms(a.reminders);
      lines.push('END:VEVENT');
      included++;
    });
    lines.push('END:VCALENDAR');
    return { text: lines.join('\r\n') + '\r\n', included: included, skipped: skipped, unverifiedIncluded: unverifiedIncluded };
  };

  /* ---------- Daily email digest (preview text only, never sent) ---------- */
  CW.buildDigest = function (state, today) {
    const L = [];
    const push = function (s) { L.push(s); };
    push('DAILY DIGEST - DRAFT - NOT SENT');
    push('Preview only. No email is sent or scheduled by this prototype.');
    const s = state.settings || {};
    push('Recipient (configured): ' + (s.digestEmail || '(not set)') + ' | Time: ' + (s.digestTime || '08:00') + ' Asia/Manila');
    push('Date: ' + CW.fmtDate(today) + ' (Asia/Manila)');
    if (state.deadlines.some(function (d) { return d.sample; }) || state.matters.some(function (m) { return m.sample; })) push('SAMPLE DATA ONLY - all seeded records are fake.');
    push('');
    const matterName = function (id) {
      const m = state.matters.find(function (x) { return x.id === id; });
      return m ? m.title : '(matter missing)';
    };
    const confirmed = state.deadlines.filter(function (d) { return CW.deadlineState(d).confirmed && d.dueDate; });
    const overdue = confirmed.filter(function (d) { return CW.diffDays(d.dueDate, today) < 0; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const dueToday = confirmed.filter(function (d) { return CW.diffDays(d.dueDate, today) === 0; });
    const dueSoon = confirmed.filter(function (d) { const n = CW.diffDays(d.dueDate, today); return n >= 1 && n <= 7; }).sort(function (a, b) { return a.dueDate.localeCompare(b.dueDate); });
    const apptsToday = state.appointments.filter(function (a) { return a.date === today; }).sort(function (a, b) { return (a.start || '').localeCompare(b.start || ''); });
    const newNotices = state.notices.filter(function (n) { return n.isNew; });
    const needs = state.deadlines.filter(function (d) { return CW.deadlineState(d).reasons.length > 0; });
    function list(title, arr, fmt) {
      if (!arr.length) return;
      push(title);
      arr.forEach(function (x) { push('  - ' + fmt(x)); });
      push('');
    }
    list('OVERDUE (confirmed deadlines)', overdue, function (d) { return d.dueDate + ': ' + d.title + ' [' + matterName(d.matterId) + ']' + (d.sample ? ' [SAMPLE]' : ''); });
    list('DUE TODAY (confirmed deadlines)', dueToday, function (d) { return d.title + ' [' + matterName(d.matterId) + ']' + (d.sample ? ' [SAMPLE]' : ''); });
    list('DUE IN THE NEXT 7 DAYS (confirmed deadlines)', dueSoon, function (d) { return d.dueDate + ' (in ' + CW.diffDays(d.dueDate, today) + ' days): ' + d.title + ' [' + matterName(d.matterId) + ']' + (d.sample ? ' [SAMPLE]' : ''); });
    list("TODAY'S HEARINGS AND APPOINTMENTS", apptsToday, function (a) { return (a.start ? a.start + (a.end ? '-' + a.end : '') + ' ' : 'All day ') + a.type + ': ' + a.title + (a.location ? ' @ ' + a.location : '') + (a.sample ? ' [SAMPLE]' : ''); });
    list('NEW COURT NOTICES (mark read after review)', newNotices, function (n) { return n.subject + ' - ' + n.channel + ', received ' + n.receivedAt + (n.sample ? ' [SAMPLE]' : ''); });
    list('NEEDS ACTION - UNVERIFIED OR INCOMPLETE (no reminders until confirmed)', needs, function (d) { return d.title + ' [' + matterName(d.matterId) + '] - ' + CW.deadlineState(d).reasons.join('; ') + (d.sample ? ' [SAMPLE]' : ''); });
    if (!overdue.length && !dueToday.length && !dueSoon.length && !apptsToday.length && !newNotices.length && !needs.length) {
      push('No confirmed deadlines, appointments, or new notices for today.');
    }
    push('Every deadline needs your confirmation and shows its source in the app.');
    return L.join('\n');
  };
})();
