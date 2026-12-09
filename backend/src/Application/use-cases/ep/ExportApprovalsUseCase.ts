import { IEpRepository, ApprovalExportRow, LeadStudyDetails } from '../../../Domain/abstracts/IEpRepository';

/*
  Writes the approvals to the "OGX Approvals" Google Sheet, so other projects
  can read one central, always-current list. The tab is rewritten in full on
  each run (twice a day): no duplicates to manage, and a correction made in
  the app reaches the sheet on the next run.

  Study details: an approval's own EP row holds what the sign-up form and EXPA
  gave it. Where that is empty, the same person's lead rows are used: first
  any row with the same EXPA id, then a lead with the same phone number and
  the same name (someone who signed up under a second EXPA account). Only
  empty cells are filled; nothing is written back to the app.

  Hand-filled cells: the team completes University, Field of Study, Year of
  Study and Source by hand in the sheet. Before rewriting, the tab is read and
  any value in those columns is kept for its approval (matched on Approval
  ID); the app only fills the cells that are still empty. If the tab cannot
  be read, nothing is written, so a failed read never wipes their work.
*/

export interface SheetWriter {
  // The tab's current rows, header first; empty when the tab does not exist yet.
  readTab(spreadsheetId: string, tab: string): Promise<string[][]>;
  replaceTab(spreadsheetId: string, tab: string, rows: (string | number)[][]): Promise<void>;
}

// Columns the team fills in by hand; a value already in the sheet wins.
const HAND_FILLED = ['University', 'Field of Study', 'Year of Study', 'Source'] as const;

const HEADER = [
  'Member', 'Approval Date', 'EP ID', 'Full Name', 'Email', 'Phone', 'Approval ID',
  'Host MC', 'Host LC', 'Opportunity', 'Product', 'Status', 'University',
  'Field of Study', 'Year of Study', 'Source', 'Realised Date',
];

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');
const PRODUCT: Record<string, string> = { GV: 'GV', GTA: 'GTa', GTE: 'GTe' };
const STATUS = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

const blank = (v: string | number | null) => v === null || String(v).trim() === '';

// The last 8 digits: a Tunisian number with or without +216 / 00216 / spaces.
function phoneKey(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-8) : null;
}

// Joining words that say nothing about who someone is ("Ben", "Abdel"...).
const PARTICLES = new Set(['ben', 'bin', 'ibn', 'bent', 'bint', 'abd', 'abdel', 'ould']);

/*
  A name word reduced to its consonants, so transliterations agree
  (Ihssan/ihsen, Sabri/sebri, Mohamed/Mohammed). A final "a" is kept: it is
  often the only difference between two siblings (Amina/Amine, Karima/Karim).
*/
function skeleton(word: string): string {
  const core = word.replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1');
  return word.endsWith('a') ? `${core}a` : core;
}

function nameKeys(name: string): Set<string> {
  return new Set(
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 3 && !PARTICLES.has(w))
      .map(skeleton),
  );
}

/*
  The same person, written two ways: every word of the shorter name appears in
  the longer one, in any order, and the shorter has at least two words. A
  shared phone alone is not enough — siblings and friends sign up with one.
*/
export function samePerson(a: string, b: string): boolean {
  const [short, long] = [nameKeys(a), nameKeys(b)].sort((x, y) => x.size - y.size);
  return short!.size >= 2 && [...short!].every((k) => long!.has(k));
}

export class ExportApprovalsUseCase {
  constructor(
    private readonly epRepo: IEpRepository,
    private readonly sheet: SheetWriter,
    private readonly spreadsheetId: string,
    private readonly tab: string,
    // Approvals before this date are left out; null exports all of them.
    private readonly from: Date | null,
  ) {}

  async execute(): Promise<{ rows: number; tab: string; from: string | null; filledFromLeads: number; keptFromSheet: number }> {
    // Read first: if this throws, the export stops before anything is written.
    const current = await this.sheet.readTab(this.spreadsheetId, this.tab);
    const [approvals, leads] = await Promise.all([
      this.epRepo.findApprovalsForExport(this.from),
      this.epRepo.findLeadStudyDetails(),
    ]);

    const byExpaId = new Map<string, LeadStudyDetails[]>();
    const byPhone = new Map<string, LeadStudyDetails[]>();
    for (const lead of leads) {
      if (lead.expaId) push(byExpaId, lead.expaId, lead);
      const key = phoneKey(lead.phone);
      if (key) push(byPhone, key, lead);
    }

    let filledFromLeads = 0;
    const completed = approvals.map((a) => {
      const sameId = a.epId ? byExpaId.get(a.epId) ?? [] : [];
      const key = phoneKey(a.phone);
      const samePhone = key
        ? (byPhone.get(key) ?? []).filter((l) => l.expaId !== a.epId && samePerson(l.fullName, a.fullName))
        : [];
      const filled = fillGaps(a, [...sameId, ...samePhone]);
      if (filled !== a) filledFromLeads++;
      return filled;
    });

    const handFilled = handFilledValues(current);
    let keptFromSheet = 0;
    const rows = [
      HEADER,
      ...completed.map((a) => {
        const row = toRow(a);
        const kept = handFilled.get(a.approvalId);
        if (kept) {
          for (const [column, value] of kept) {
            const i = HEADER.indexOf(column);
            if (String(row[i] ?? '') !== value) keptFromSheet++;
            row[i] = column === 'Year of Study' && /^\d+$/.test(value) ? Number(value) : value;
          }
        }
        return row;
      }),
    ];
    await this.sheet.replaceTab(this.spreadsheetId, this.tab, rows);
    console.log(
      `[ExportApprovalsUseCase] wrote ${completed.length} approvals to "${this.tab}" ` +
        `(from ${this.from ? day(this.from) : 'the start'}; ${filledFromLeads} completed from leads; ` +
        `${keptFromSheet} hand-filled cells kept)`,
    );
    return { rows: completed.length, tab: this.tab, from: this.from ? day(this.from) : null, filledFromLeads, keptFromSheet };
  }
}

/*
  Approval ID → the non-empty hand-filled cells of that row. Columns are found
  by their header, so the lookup survives the columns being reordered.
*/
function handFilledValues(current: string[][]): Map<string, Map<string, string>> {
  const result = new Map<string, Map<string, string>>();
  const [header, ...body] = current;
  if (!header) return result;
  const idCol = header.indexOf('Approval ID');
  if (idCol < 0) return result;
  const cols = HAND_FILLED.map((name) => [name, header.indexOf(name)] as const).filter(([, i]) => i >= 0);

  for (const row of body) {
    const id = (row[idCol] ?? '').trim();
    if (!id) continue;
    const values = new Map<string, string>();
    for (const [name, i] of cols) {
      const value = (row[i] ?? '').trim();
      if (value) values.set(name, value);
    }
    if (values.size > 0) result.set(id, values);
  }
  return result;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// The row itself when nothing could be filled, otherwise a completed copy.
function fillGaps(a: ApprovalExportRow, candidates: LeadStudyDetails[]): ApprovalExportRow {
  if (candidates.length === 0) return a;
  const first = <K extends 'university' | 'fieldOfStudy' | 'yearOfStudy' | 'source'>(k: K) =>
    candidates.find((c) => !blank(c[k]))?.[k] ?? null;

  const patch: Partial<ApprovalExportRow> = {};
  if (blank(a.university) && first('university')) patch.university = first('university');
  if (blank(a.fieldOfStudy) && first('fieldOfStudy')) patch.fieldOfStudy = first('fieldOfStudy');
  if (a.yearOfStudy === null && first('yearOfStudy') !== null) patch.yearOfStudy = first('yearOfStudy');
  if (blank(a.source) && first('source')) patch.source = first('source');
  return Object.keys(patch).length > 0 ? { ...a, ...patch } : a;
}

function toRow(a: ApprovalExportRow): (string | number)[] {
  return [
    a.member ?? '',
    day(a.approvalDate),
    a.epId ?? '',
    a.fullName,
    a.email ?? '',
    a.phone ?? '',
    a.approvalId,
    a.hostMC ?? '',
    a.hostLC ?? '',
    a.opportunity ?? '',
    PRODUCT[a.product] ?? a.product,
    STATUS(a.status),
    a.university ?? '',
    a.fieldOfStudy ?? '',
    a.yearOfStudy ?? '',
    a.source ?? '',
    day(a.realizedDate),
  ];
}
