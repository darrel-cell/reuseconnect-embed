/**
 * Parse DPA plain text into sectioned legal content, matching the structure used
 * on the public Terms / Privacy pages (heading + paragraphs / lists per section).
 *
 * Numbering/bullets are restored from the Word source (see extract-dpa-text.py).
 */
export type DpaDocListItem = {
  text: string;
  /** Nesting depth: 0 = top clause, 1 = x.y, 2 = x.y.z / lettered sub-point */
  indent: number;
};

export type DpaDocTable = {
  kind: 'table';
  headers: string[];
  rows: string[][];
};

export type DpaDocBlock =
  | { kind: 'p'; text: string }
  | { kind: 'list'; ordered: boolean; items: DpaDocListItem[] }
  | DpaDocTable;

export type DpaDocSection = {
  heading: string | null;
  blocks: DpaDocBlock[];
};

const EXACT_HEADINGS = [
  'APPROVAL AND VERSION CONTROL',
  'DATA PROCESSING CONTRACT',
  'BETWEEN:',
  'WHEREAS:',
  'IT IS HEREBY AGREED:',
  'Definitions and Interpretation',
  'Subject and scope of the commissioned processing of Personal Data',
  'Standards of Performance',
  'The Term',
  'Obligations of the CONTROLLER',
  'Obligations of the PROCESSOR',
  'Assignment & Subcontracting',
  'Transfer of Personal Data',
  'Data Subject Requests',
  'Complaints relating to processing of Personal Data under this Contract',
  'Breach Identification and Notification',
  'Retention and Disposal of Personal Data',
  'Evidence and inspections',
  'Indemnity',
  'Ownership',
  'Confidentiality',
  'Termination',
  'Consequences of Termination',
  'Notices',
  'Severability',
  'Variation',
  'Waiver and Remedies',
  'Entire Contract',
  'Further Assurance',
  'Governing Law',
  'Legal Transfer of Custody',
  'Type of Controller Data',
  'Type of processing',
  'Purposes of processing',
  'Categories of data subjects',
  'Auditing',
  'Length of processing',
  'Document Author',
  'Approved By',
  'Previous Version',
  'Date Active',
  'New Version',
  'Next Review Date',
  'Date',
  'Sub Processor Name',
  'Service being Provided',
  'Location where Service delivered',
  'DPO Details at Sub Processor',
  'Incident Description',
  'Chronology of Events',
  'Root Cause Analysis',
  'Learning Points',
  'Remedial Actions',
  'Incident Response & Resolution Commitment Matrix',
  'Severity Level',
  'Description',
  'Initial Response Time',
  'Containment & Remediation Target',
  'Reporting & Notification',
  'Signed on behalf of the CONTROLLER',
  'Signed on behalf of the PROCESSOR',
  'Data Processing Agreement (Summary)',
  'Purposes and scope of the processing',
  'Notices to the PROCESSOR',
  'Notices to the CONTROLLER',
  'Security of processing (As per Article 32 GDPR)',
  'Incident Response & Resolution Commitment Matrix',
  'Post-Incident Requirements (per ISO/IEC 27001)',
  'Post-Incident Requirements',
].map((h) => h.toLowerCase());

/** Strip leading outline numbers like "4. ", "8.0 ", "5.12. " for heading match. */
function stripOutlineNumber(line: string): string {
  return line.replace(/^\d+(?:\.\d+)*\.?\s+/, '').trim();
}

function isScheduleHeading(line: string): boolean {
  return /^Schedule\s+\d+/i.test(stripOutlineNumber(line)) || /^Schedule\s+\d+/i.test(line);
}

function matchesKnownHeading(line: string): boolean {
  const bare = stripOutlineNumber(line);
  const bareLower = bare.toLowerCase();
  return EXACT_HEADINGS.some((h) => bareLower === h || bareLower.startsWith(h));
}

function isHeading(line: string): boolean {
  const bare = line.replace(/^\t+/, '');
  if (bare.length > 180) return false;
  if (/^V\d+(\.\d+)?$/i.test(bare)) return false;
  if (/^[a-z][).]\s/i.test(bare)) return false;
  if (/^-\s/.test(bare)) return false;
  // Clause bodies like "4.1." / "8.1." are not headings; allow "8.0 Title" section titles.
  if (/^\d+\.[1-9]\d*(?:\.\d+)*\.?\s/.test(bare)) return false;

  if (isScheduleHeading(bare)) return true;
  return matchesKnownHeading(bare);
}

/** Bullet / lettered / multi-level numbered clause body (not a section heading). */
function isListItem(line: string): boolean {
  const bare = line.replace(/^\t+/, '');
  if (isHeading(line)) return false;
  if (/^-\s+\S/.test(bare)) return true;
  if (/^[a-z][).]\s+\S/i.test(bare)) return true;
  // Top-level schedule items: "1. Collection of IT Hardware..."
  if (/^\d+\.\s+\S/.test(bare)) return true;
  // 4.1 / 5.12. / 8.1.1 style clause numbers (not "8.0 Section title")
  if (/^\d+\.[1-9]\d*(?:\.\d+)*\.?\s+\S/.test(bare)) return true;
  // Standalone short credential / enum lines that remain unprefixed
  if (
    bare.length <= 80 &&
    /^(ISO\s*\d+|Cyber Essentials(?:\s+Plus)?|Environment|Data Processor|Standard Company|NONE$|Secret$|Official)/i.test(
      bare
    )
  ) {
    return true;
  }
  return false;
}

function indentFromLine(line: string): number {
  const tabMatch = line.match(/^\t+/);
  if (tabMatch) return tabMatch[0].length;
  const bare = line.replace(/^\t+/, '');
  if (/^[a-z][).]\s/i.test(bare)) return 2;
  if (/^-\s+\S/.test(bare)) return 1;
  const num = bare.match(/^(\d+(?:\.\d+)*)/);
  if (num) {
    const depth = num[1].split('.').length;
    return Math.max(depth - 1, 0);
  }
  return 0;
}

function listItemFromLine(line: string): DpaDocListItem {
  const indent = indentFromLine(line);
  return { text: line.replace(/^\t+/, ''), indent };
}

function isOrderedMarker(line: string): boolean {
  const bare = line.replace(/^\t+/, '');
  return /^\d+\.\d+/.test(bare) || /^[a-z][).]\s/i.test(bare);
}

export type DpaParsedDocument = {
  title: string;
  versionLabel: string | null;
  metaLines: string[];
  sections: DpaDocSection[];
};

function parseTableBlock(raw: string): DpaDocTable | null {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines[0] !== '<<<TABLE>>>' || lines[lines.length - 1] !== '<<<END_TABLE>>>') {
    return null;
  }
  const dataLines = lines.slice(1, -1).filter((l) => l.length > 0);
  if (dataLines.length === 0) return null;
  const grid = dataLines.map((l) => l.split('|').map((c) => c.trim()));
  const headers = grid[0];
  const rows = grid.slice(1);
  return { kind: 'table', headers, rows };
}

export function parseDpaDocument(content: string): DpaParsedDocument {
  const normalised = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Keep leading tabs (indent) — only trim spaces/newlines inside a paragraph.
  // Preserve internal newlines for <<<TABLE>>> blocks.
  const paras = normalised
    .split(/\n\n+/)
    .map((p) => {
      if (p.includes('<<<TABLE>>>')) {
        return p.trim();
      }
      const leadingTabs = p.match(/^\t*/)?.[0] ?? '';
      const body = p.slice(leadingTabs.length).replace(/\n+/g, ' ').replace(/[ \t]+$/g, '');
      return leadingTabs + body.trimStart();
    })
    .filter((p) => p.replace(/\t/g, '').trim().length > 0);

  let title = 'Data Processing Agreement';
  let versionLabel: string | null = null;
  const metaLines: string[] = [];
  const sections: DpaDocSection[] = [];

  let current: DpaDocSection = { heading: null, blocks: [] };
  let listBuffer: DpaDocListItem[] = [];
  let listOrdered = false;
  let pastTitle = false;
  let inVersionControl = false;

  const flushList = () => {
    if (listBuffer.length === 0) return;
    current.blocks.push({ kind: 'list', ordered: listOrdered, items: listBuffer });
    listBuffer = [];
    listOrdered = false;
  };

  const pushSection = () => {
    flushList();
    if (current.heading || current.blocks.length > 0) {
      sections.push(current);
    }
    current = { heading: null, blocks: [] };
  };

  for (let i = 0; i < paras.length; i++) {
    const text = paras[i];

    if (!pastTitle && /data processing agreement/i.test(text) && text.length < 80) {
      title = text;
      pastTitle = true;
      continue;
    }

    if (!versionLabel && /^V\d+(\.\d+)?$/i.test(text)) {
      versionLabel = text;
      continue;
    }

    if (/^APPROVAL AND VERSION CONTROL$/i.test(stripOutlineNumber(text))) {
      // Hidden from client reading copy (internal RTG document control).
      inVersionControl = true;
      continue;
    }

    if (text.includes('<<<TABLE>>>')) {
      if (inVersionControl) {
        continue;
      }
      flushList();
      const table = parseTableBlock(text);
      if (table) {
        current.blocks.push(table);
      }
      continue;
    }

    if (inVersionControl) {
      const bare = stripOutlineNumber(text);
      if (/^DATA PROCESSING CONTRACT$/i.test(bare) || /^BETWEEN:?$/i.test(bare)) {
        inVersionControl = false;
        pushSection();
        current.heading = bare;
        continue;
      }
      continue;
    }

    if (isHeading(text)) {
      pushSection();
      // Prefer "4. Obligations..." form when Word numbering is present
      current.heading = text.replace(/^\t+/, '');
      continue;
    }

    if (isListItem(text)) {
      const ordered = isOrderedMarker(text);
      if (listBuffer.length > 0 && ordered !== listOrdered) {
        flushList();
      }
      listOrdered = ordered;
      listBuffer.push(listItemFromLine(text));
      continue;
    }

    flushList();
    current.blocks.push({ kind: 'p', text });
  }

  pushSection();

  return { title, versionLabel, metaLines: [], sections };
}
