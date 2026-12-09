import { IEpRepository, ApprovalExportRow } from '../../../Domain/abstracts/IEpRepository';

/*
  Writes every approval to the "OGX Approvals" Google Sheet, so other projects
  can read one central, always-current list. The tab is rewritten in full on
  each run (twice a day): no duplicates to manage, and a correction made in
  the app reaches the sheet on the next run.
*/

export interface SheetWriter {
  replaceTab(spreadsheetId: string, tab: string, rows: (string | number)[][]): Promise<void>;
}

const HEADER = [
  'Member', 'Approval Date', 'EP ID', 'Full Name', 'Email', 'Phone', 'Approval ID',
  'Host MC', 'Host LC', 'Opportunity', 'Product', 'Status', 'University',
  'Field of Study', 'Year of Study', 'Source', 'Realised Date',
];

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');
const PRODUCT: Record<string, string> = { GV: 'GV', GTA: 'GTa', GTE: 'GTe' };
const STATUS = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export class ExportApprovalsUseCase {
  constructor(
    private readonly epRepo: IEpRepository,
    private readonly sheet: SheetWriter,
    private readonly spreadsheetId: string,
    private readonly tab: string,
  ) {}

  async execute(): Promise<{ rows: number; tab: string }> {
    const approvals = await this.epRepo.findApprovalsForExport();
    const rows = [HEADER, ...approvals.map(toRow)];
    await this.sheet.replaceTab(this.spreadsheetId, this.tab, rows);
    console.log(`[ExportApprovalsUseCase] wrote ${approvals.length} approvals to "${this.tab}"`);
    return { rows: approvals.length, tab: this.tab };
  }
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
