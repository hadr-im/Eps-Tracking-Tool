import jwt from 'jsonwebtoken';

/*
  Minimal Google Sheets client. Read-only unless built with `{ write: true }`
  (the OGX Approvals export), so the lead imports never hold write access.

  Deliberately not the `googleapis` package: it pulls in every Google API and
  weighs tens of megabytes, which is dead weight in a serverless bundle when
  all this needs is one GET. A service-account JWT exchanged for an access
  token is the whole protocol, and jsonwebtoken is already a dependency.

  Tokens last an hour and are cached for the life of the process, so a warm
  function reuses one rather than re-authenticating per request.
*/

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const READ_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const WRITE_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

// Refresh a minute early so a token cannot expire mid-request.
const EXPIRY_MARGIN_MS = 60_000;

interface CachedToken {
  value: string;
  expiresAt: number;
}

export class GoogleSheetsClient {
  private readonly clientEmail: string;
  private readonly privateKey: string;
  private readonly scope: string;
  private cached: CachedToken | null = null;

  constructor(options: { write?: boolean } = {}) {
    this.scope = options.write ? WRITE_SCOPE : READ_SCOPE;
    const clientEmail = process.env['GOOGLE_SHEETS_CLIENT_EMAIL'];
    const privateKey = process.env['GOOGLE_SHEETS_PRIVATE_KEY'];

    if (!clientEmail || !privateKey) {
      throw new Error(
        'Missing GOOGLE_SHEETS_CLIENT_EMAIL or GOOGLE_SHEETS_PRIVATE_KEY',
      );
    }

    this.clientEmail = clientEmail;
    // Env files carry the key as a single line with escaped newlines; PEM
    // parsing needs the real ones back.
    this.privateKey = privateKey.replace(/\\n/g, '\n');
  }

  /*
    Returns the requested range as rows of raw cell strings.

    Trailing empty cells are omitted by the API, so rows are not all the same
    length — callers must index defensively rather than assume a width.
  */
  async getRows(spreadsheetId: string, range: string): Promise<string[][]> {
    const token = await this.accessToken();

    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}` +
      `/values/${encodeURIComponent(range)}` +
      // Formatted values so dates read as they appear in the sheet rather than
      // as serial numbers, and UNFORMATTED would also drop leading zeros from
      // phone numbers.
      `?valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`;

    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });

    if (!res.ok) {
      const body = await res.text();
      if (res.status === 403) {
        throw new Error(
          `Sheets API denied access (403). Is the sheet shared with ${this.clientEmail}? ${body.slice(0, 200)}`,
        );
      }
      if (res.status === 404) {
        throw new Error(`Spreadsheet ${spreadsheetId} not found (404).`);
      }
      throw new Error(`Sheets API ${res.status}: ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as { values?: string[][] };
    return json.values ?? [];
  }

  /*
    Replaces everything on one tab with `rows` (the first row being the
    header), creating the tab if the spreadsheet does not have it yet.
    Values are written RAW, so phone numbers keep their leading + and zeros
    and ids stay text.
  */
  async replaceTab(spreadsheetId: string, tab: string, rows: (string | number)[][]): Promise<void> {
    if (!this.scope.endsWith('/spreadsheets')) throw new Error('This Sheets client is read-only');
    const id = encodeURIComponent(spreadsheetId);
    await this.ensureTab(id, tab);
    const range = encodeURIComponent(`'${tab.replace(/'/g, "''")}'`);
    await this.call(`${API}/${id}/values/${range}:clear`, 'POST', {});
    await this.call(`${API}/${id}/values/${range}?valueInputOption=RAW`, 'PUT', {
      range: `'${tab.replace(/'/g, "''")}'`,
      majorDimension: 'ROWS',
      values: rows,
    });
  }

  /*
    Everything on one tab, header first; empty when the tab does not exist
    yet. Any other failure throws, so a caller about to rewrite the tab never
    mistakes "could not read" for "empty".
  */
  async readTab(spreadsheetId: string, tab: string): Promise<string[][]> {
    if (!(await this.hasTab(encodeURIComponent(spreadsheetId), tab))) return [];
    return this.getRows(spreadsheetId, `'${tab.replace(/'/g, "''")}'`);
  }

  private async hasTab(id: string, tab: string): Promise<boolean> {
    const meta = (await this.call(`${API}/${id}?fields=sheets.properties.title`, 'GET')) as {
      sheets?: { properties: { title: string } }[];
    };
    return !!meta.sheets?.some((s) => s.properties.title === tab);
  }

  private async ensureTab(id: string, tab: string): Promise<void> {
    if (await this.hasTab(id, tab)) return;
    await this.call(`${API}/${id}:batchUpdate`, 'POST', {
      requests: [{ addSheet: { properties: { title: tab, gridProperties: { frozenRowCount: 1 } } } }],
    });
  }

  private async call(url: string, method: string, body?: unknown): Promise<unknown> {
    const token = await this.accessToken();
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      if (res.status === 403) {
        throw new Error(`Sheets API denied access (403). Is the sheet shared with ${this.clientEmail} as Editor? ${text.slice(0, 200)}`);
      }
      if (res.status === 404) throw new Error('Spreadsheet not found (404). Check the sheet id.');
      throw new Error(`Sheets API ${res.status}: ${text.slice(0, 300)}`);
    }
    return res.json();
  }

  private async accessToken(): Promise<string> {
    if (this.cached && Date.now() < this.cached.expiresAt - EXPIRY_MARGIN_MS) {
      return this.cached.value;
    }

    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign(
      {
        iss: this.clientEmail,
        scope: this.scope,
        aud: TOKEN_URL,
        iat: now,
        exp: now + 3600,
      },
      this.privateKey,
      { algorithm: 'RS256' },
    );

    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Google token exchange failed (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.cached = {
      value: json.access_token,
      expiresAt: Date.now() + json.expires_in * 1000,
    };
    return this.cached.value;
  }
}
