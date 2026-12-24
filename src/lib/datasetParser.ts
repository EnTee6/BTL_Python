import type { PlayerRecord } from '../types/dataset';

export const COLUMN_ALIASES: Record<string, string> = {
  team: 'club',
  squad: 'club',
  player: 'player_name',
  name: 'player_name',
  matches_played: 'standard_games',
  standard_matches_played: 'standard_games',
  standard_starts: 'standard_games_starts',
  minutes_played: 'standard_minutes',
  minutes: 'standard_minutes',
  goals: 'standard_goals',
  assists: 'standard_assists',
  goals_assists: 'standard_goals_assists',
  goals_no_penalty: 'standard_goals_pens',
  penalties: 'standard_pens_made',
  penalties_attempted: 'standard_pens_att',
  shots_on_target: 'shooting_shots_on_target',
  shots: 'shooting_shots',
  etv: 'etv_numeric',
  market_value: 'transfer_value',
};

const NON_NUMERIC_FIELDS = new Set([
  'id',
  'player_name',
  'club',
  'position',
  'primary_position',
  'nationality',
  'transfer_value',
  'etv_currency',
  'source_url',
  'valuation_date',
  'standard_matches',
  'shooting_matches',
  'playing_time_matches',
  'misc_matches',
  'keeper_matches',
]);

const MISSING_TOKENS = new Set(['', 'n/a', 'na', 'none', 'null', '--', '-', 'nan']);

export function parseNumericValue(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const text = String(value).trim();
  if (MISSING_TOKENS.has(text.toLowerCase())) return null;

  // Handle currency abbreviations like €48.5M, €500K
  if (/^[€$£]?\s*\d+(\.\d+)?\s*[mkb]$/i.test(text)) {
    const cleaned = text.replace(/[€$£\s]/g, '').toUpperCase();
    const num = parseFloat(cleaned.slice(0, -1));
    if (!Number.isFinite(num)) return null;
    if (cleaned.endsWith('B')) return num * 1_000_000_000;
    if (cleaned.endsWith('M')) return num * 1_000_000;
    if (cleaned.endsWith('K')) return num * 1_000;
  }

  const cleaned = text.replace(/,/g, '').replace(/^\+/, '').replace(/%$/, '').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function cleanNationality(value: unknown): string {
  if (value === null || value === undefined) return 'N/a';
  const text = String(value).trim();
  if (MISSING_TOKENS.has(text.toLowerCase())) return 'N/a';
  const match = text.match(/([A-Z]{3})$/);
  return match ? match[1] : text.toUpperCase();
}

export function parseAgeValue(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  const text = String(value).trim();
  if (MISSING_TOKENS.has(text.toLowerCase())) return null;
  const match = text.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

export function extractPrimaryPosition(pos: unknown): string {
  if (pos === null || pos === undefined) return 'N/a';
  const text = String(pos).trim();
  if (MISSING_TOKENS.has(text.toLowerCase())) return 'N/a';
  return text.split(',')[0].trim().toUpperCase();
}

export function makePlayerId(name: string, club: string): string {
  return `${name.toLowerCase().trim()}::${club.toLowerCase().trim()}`;
}

type InputRow = Record<string, unknown>;

const EURO_ETV_NUMBER = /^(?:\d+(?:[.,]\d+)?\s*[KMB]|(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:e[+-]?\d+)?)$/i;

function parseEuroEtv(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== 'string') return null;
  const amount = value.trim().replace(/^(?:€|EUR)\s*|\s*(?:€|EUR)$/gi, '').replace(/^\+/, '');
  if (!EURO_ETV_NUMBER.test(amount)) return null;
  const parsed = parseNumericValue(/[KMB]$/i.test(amount) ? amount.replace(',', '.') : amount);
  return parsed !== null && Number.isFinite(parsed) ? parsed : null;
}

function invalidEtvColumn(row: InputRow): string | undefined {
  for (const [key, value] of Object.entries(row)) {
    const column = COLUMN_ALIASES[key.trim()] ?? key.trim();
    if (column !== 'etv_numeric' && column !== 'transfer_value' && column !== 'etv_currency') continue;
    const text = String(value ?? '').trim().toLowerCase();
    if (MISSING_TOKENS.has(text)) continue;
    if (column === 'etv_currency' ? text !== 'eur' : parseEuroEtv(value) === null) return key;
  }
}

function validateImportedEtv(row: InputRow, index: number): void {
  const column = invalidEtvColumn(row);
  if (column) throw new Error(`Bản ghi ${index + 1} có giá trị ở cột ${column} không hợp lệ. ETV phải là số tiền bằng EUR.`);
}

function canonicalColumns(raw: InputRow): InputRow {
  const mapped: InputRow = Object.create(null);

  for (const [rawKey, val] of Object.entries(raw)) {
    const cleanKey = rawKey.trim();
    const canonical = COLUMN_ALIASES[cleanKey] ?? cleanKey;
    const isEmpty = val === null || val === undefined || MISSING_TOKENS.has(String(val).trim().toLowerCase());
    if (canonical in mapped && isEmpty) continue;
    mapped[canonical] = val;
  }

  return mapped;
}

export function normalizePlayerRecord(raw: InputRow, fallbackIndex = 0): PlayerRecord {
  const mapped = canonicalColumns(raw);
  const validEtv = !invalidEtvColumn(mapped);
  const playerName = String(mapped.player_name ?? `Player ${fallbackIndex + 1}`).trim();
  const club = String(mapped.club ?? 'Unknown').trim() || 'Unknown';
  const position = String(mapped.position ?? 'N/a').trim() || 'N/a';
  const primaryPosition = extractPrimaryPosition(position);
  const nationality = cleanNationality(mapped.nationality);
  const age = parseAgeValue(mapped.age);

  const record: PlayerRecord = {
    id: makePlayerId(playerName, club),
    player_name: playerName,
    club,
    position,
    primary_position: primaryPosition,
    nationality,
    age,
    transfer_value: null,
    etv_numeric: null,
  };

  for (const [key, val] of Object.entries(mapped)) {
    if (
      key === 'id' ||
      key === 'player_name' ||
      key === 'club' ||
      key === 'position' ||
      key === 'primary_position' ||
      key === 'nationality' ||
      key === 'age'
    ) {
      continue;
    }

    if (key === 'transfer_value') {
      const text = val === null || val === undefined ? '' : String(val).trim();
      record.transfer_value = validEtv && !MISSING_TOKENS.has(text.toLowerCase()) ? text : null;
      continue;
    }

    if (key === 'etv_numeric') {
      record.etv_numeric = validEtv ? parseEuroEtv(val) : null;
      continue;
    }

    if (NON_NUMERIC_FIELDS.has(key)) {
      record[key] = val === null || val === undefined || (key === 'etv_currency' && !validEtv)
        ? null
        : String(val);
      continue;
    }

    record[key] = parseNumericValue(val);
  }

  // Derive etv_numeric from transfer_value if missing
  if (record.etv_numeric === null && record.transfer_value) {
    record.etv_numeric = parseEuroEtv(record.transfer_value);
  }
  // Format transfer_value from etv_numeric if missing
  if (!record.transfer_value && record.etv_numeric !== null && record.etv_numeric > 0) {
    record.transfer_value = formatEuroShort(record.etv_numeric);
  }

  // Derive the total only when the source did not supply it.
  const total = mapped.standard_goals_assists;
  if (
    (total === undefined || (typeof total === 'string' && !total.trim())) &&
    typeof record.standard_goals === 'number' &&
    typeof record.standard_assists === 'number'
  ) {
    record.standard_goals_assists = record.standard_goals + record.standard_assists;
  }

  return record;
}

const PER_90_COLUMNS: readonly [rate: string, totals: readonly string[], minutesKey?: string][] = [
  ['standard_goals_per90', ['standard_goals']],
  ['standard_assists_per90', ['standard_assists']],
  ['standard_goals_assists_per90', ['standard_goals_assists']],
  ['standard_goals_pens_per90', ['standard_goals_pens']],
  ['standard_goals_assists_pens_per90', ['standard_goals_pens', 'standard_assists']],
  ['standard_xg_per90', ['standard_xg']],
  ['standard_xg_assist_per90', ['standard_xg_assist']],
  ['standard_xg_xg_assist_per90', ['standard_xg', 'standard_xg_assist']],
  ['standard_npxg_per90', ['standard_npxg']],
  ['standard_npxg_xg_assist_per90', ['standard_npxg_xg_assist']],
  ['shooting_shots_per90', ['shooting_shots']],
  ['shooting_shots_on_target_per90', ['shooting_shots_on_target']],
  ['playing_time_plus_minus_per90', ['playing_time_plus_minus'], 'playing_time_minutes'],
  ['keeper_gk_goals_against_per90', ['keeper_gk_goals_against'], 'keeper_gk_minutes'],
];

function refreshPer90Stats(merged: PlayerRecord, previous: PlayerRecord, patch: InputRow): void {
  const changed = (key: string) => merged[key] !== previous[key];

  const goals = merged.standard_goals;
  const assists = merged.standard_assists;
  const penalties = merged.standard_pens_made;

  if (!('standard_goals_assists' in patch) && (changed('standard_goals') || changed('standard_assists'))) {
    merged.standard_goals_assists = typeof goals === 'number' && typeof assists === 'number'
      ? goals + assists
      : null;
  }

  if (changed('standard_goals') || changed('standard_pens_made')) {
    if (typeof goals === 'number' && typeof penalties === 'number' && penalties >= 0 && goals >= penalties) {
      merged.standard_goals_pens = goals - penalties;
    } else if ('standard_goals_pens' in merged && !('standard_goals_pens' in patch)) {
      merged.standard_goals_pens = null;
    }
  }

  if (changed('standard_minutes')) {
    const minutes = merged.standard_minutes;
    merged.standard_minutes_90s = typeof minutes === 'number' && minutes >= 0
      ? Number((minutes / 90).toFixed(1))
      : null;
  }

  for (const [rate, totals, minutesKey = 'standard_minutes'] of PER_90_COLUMNS) {
    if (!changed(minutesKey) && !totals.some(changed)) continue;

    const minutes = merged[minutesKey];
    const values = totals.map((key) => merged[key]);
    if (typeof minutes === 'number' && minutes > 0 && values.every((value) => typeof value === 'number')) {
      const per90 = (values.reduce((sum, value) => sum + value, 0) / minutes) * 90;
      merged[rate] = Number.isFinite(per90) ? Number(per90.toFixed(2)) : null;
    } else if (rate in merged) {
      merged[rate] = null;
    }
  }
}

function getReplaceError(players: PlayerRecord[]): string | undefined {
  const seen = new Set<string>();
  for (const player of players) {
    if (seen.has(player.id)) {
      return `Bản ghi trùng tên cầu thủ và CLB: ${player.player_name} (${player.club}). Hãy giữ một dòng cho mỗi cặp trước khi thay thế dữ liệu.`;
    }
    seen.add(player.id);
  }
}

/** Merge only fields present in this upload, never defaults manufactured by normalization. */
export function applyDatasetImport(
  current: PlayerRecord[],
  rows: InputRow[],
  mode: 'merge' | 'replace',
): PlayerRecord[] {
  rows.forEach(validateImportedEtv);
  if (mode === 'replace') {
    const players = rows.map((row, index) => normalizePlayerRecord(row, index));
    const error = getReplaceError(players);
    if (error) throw new Error(error);
    return players;
  }

  const byId = new Map(current.map((p) => [p.id, p]));
  for (const [index, row] of rows.entries()) {
    const patch = canonicalColumns(row);
    const identity = normalizePlayerRecord(patch, index);
    const previous = byId.get(identity.id);
    if (!previous) {
      byId.set(identity.id, identity);
      continue;
    }
    // An empty spreadsheet cell is not an instruction to erase a measurement.
    // An explicit null (JSON) or N/a (CSV) still represents a missing value.
    for (const key of Object.keys(patch)) {
      if (typeof patch[key] === 'string' && !(patch[key] as string).trim()) delete patch[key];
    }
    const combined: InputRow = { ...previous, ...patch };
    // A new ETV in one representation invalidates its old counterpart.
    if ('transfer_value' in patch && !('etv_numeric' in patch)) combined.etv_numeric = null;
    if ('etv_numeric' in patch && !('transfer_value' in patch)) combined.transfer_value = null;
    const merged = normalizePlayerRecord(combined, index);
    refreshPer90Stats(merged, previous, patch);
    if (merged.etv_numeric !== previous.etv_numeric) {
      if (!('source_url' in patch)) merged.source_url = null;
      if (!('valuation_date' in patch)) merged.valuation_date = null;
    }
    byId.set(merged.id, merged);
  }
  return Array.from(byId.values());
}

export function formatEuroShort(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/a';
  if (value >= 1_000_000_000) return `€${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `€${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `€${Math.round(value / 1_000)}K`;
  return `€${Math.round(value)}`;
}

/**
 * Parse CSV with quoted fields, escaped quotes and an optional UTF-8 BOM.
 */
export function parseCsvText(csvText: string): Record<string, string>[] {
  const cleanText = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: { fields: string[]; line: number }[] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let fieldState: 'unquoted' | 'quoted' | 'closed' = 'unquoted';
  let line = 1;
  let rowStart = 1;

  function finishRow() {
    if (currentRow.length > 0 || currentField.trim() || fieldState === 'closed') {
      currentRow.push(currentField);
      rows.push({ fields: currentRow, line: rowStart });
    }
    currentRow = [];
    currentField = '';
    fieldState = 'unquoted';
  }

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];

    if (fieldState === 'quoted') {
      if (ch === '"' && cleanText[i + 1] === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        fieldState = 'closed';
      } else {
        currentField += ch;
        if (ch === '\n') line++;
      }
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
      fieldState = 'unquoted';
    } else if (ch === '\n') {
      finishRow();
      rowStart = ++line;
    } else if (fieldState === 'closed') {
      if (ch.trim()) throw new Error(`Dòng CSV ${line} có ký tự sau dấu nháy đóng của ô.`);
    } else if (ch === '"') {
      if (currentField.trim()) throw new Error(`Dòng CSV ${line} có dấu nháy kép sai vị trí.`);
      currentField = '';
      fieldState = 'quoted';
    } else {
      currentField += ch;
    }
  }

  if (fieldState === 'quoted') throw new Error(`Dòng CSV ${rowStart} có dấu nháy kép chưa đóng.`);
  finishRow();

  if (rows.length === 0) return [];
  const [header, ...data] = rows;
  const headers = header.fields.map((name) => name.trim());
  if (headers.some((name) => !name) || new Set(headers).size !== headers.length) {
    throw new Error(`Dòng tiêu đề CSV ${header.line} có tên cột trống hoặc trùng.`);
  }

  const records: Record<string, string>[] = [];
  for (const { fields, line: recordLine } of data) {
    if (fields.length !== headers.length) {
      throw new Error(`Dòng CSV ${recordLine} có ${fields.length} cột trong khi tiêu đề có ${headers.length} cột.`);
    }
    if (fields.some((field) => field.trim())) {
      records.push(Object.fromEntries(headers.map((name, index) => [name, fields[index].trim()])));
    }
  }
  return records;
}

export interface ParsedImportPreview {
  records: InputRow[];
  rawCount: number;
  validCount: number;
  skippedCount: number;
  mappedAliases: { from: string; to: string }[];
  detectedClubs: string[];
  validEtvCount: number;
  error?: string;
  replaceError?: string;
}

export function parseUploadedDataset(fileName: string, content: string): ParsedImportPreview {
  try {
    let rawObjects: Record<string, unknown>[] = [];
    const trimmed = content.trim();

    if (!trimmed) {
      return {
        records: [],
        rawCount: 0,
        validCount: 0,
        skippedCount: 0,
        mappedAliases: [],
        detectedClubs: [],
        validEtvCount: 0,
        error: 'Tệp tải lên đang rỗng.',
      };
    }

    if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        rawObjects = parsed;
      } else if (parsed && Array.isArray(parsed.data)) {
        rawObjects = parsed.data;
      } else if (parsed && Array.isArray(parsed.players)) {
        rawObjects = parsed.players;
      } else {
        return {
          records: [],
          rawCount: 0,
          validCount: 0,
          skippedCount: 0,
          mappedAliases: [],
          detectedClubs: [],
          validEtvCount: 0,
          error: 'Cấu trúc JSON phải là mảng đối tượng cầu thủ hoặc chứa thuộc tính "data" / "players".',
        };
      }
    } else {
      rawObjects = parseCsvText(content);
    }

    if (rawObjects.length === 0) {
      return {
        records: [],
        rawCount: 0,
        validCount: 0,
        skippedCount: 0,
        mappedAliases: [],
        detectedClubs: [],
        validEtvCount: 0,
        error: 'Không tìm thấy dòng dữ liệu hợp lệ nào trong tệp.',
      };
    }

    // Track aliased columns detected in raw input
    const aliasMap = new Map<string, string>();
    const sampleKeys = Object.keys(rawObjects[0] ?? {});
    for (const key of sampleKeys) {
      const k = key.trim();
      if (COLUMN_ALIASES[k]) {
        aliasMap.set(k, COLUMN_ALIASES[k]);
      }
    }

    const validRows: InputRow[] = [];
    const records: PlayerRecord[] = [];
    let skipped = 0;

    rawObjects.forEach((row, idx) => {
      const hasName = Boolean(row.player_name || row.player || row.name);
      if (!hasName) {
        skipped++;
        return;
      }
      validateImportedEtv(row, idx);
      validRows.push(row);
      records.push(normalizePlayerRecord(row, idx));
    });

    const detectedClubs = Array.from(new Set(records.map((r) => r.club))).sort();
    const validEtvCount = records.filter((r) => typeof r.etv_numeric === 'number' && r.etv_numeric > 0).length;

    return {
      records: validRows,
      rawCount: rawObjects.length,
      validCount: records.length,
      skippedCount: skipped,
      mappedAliases: Array.from(aliasMap.entries()).map(([from, to]) => ({ from, to })),
      detectedClubs,
      validEtvCount,
      replaceError: getReplaceError(records),
    };
  } catch (err) {
    return {
      records: [],
      rawCount: 0,
      validCount: 0,
      skippedCount: 0,
      mappedAliases: [],
      detectedClubs: [],
      validEtvCount: 0,
      error: `Không thể phân tích tệp: ${err instanceof Error ? err.message : 'Định dạng không hợp lệ'}`,
    };
  }
}

export function exportRecordsToCsv(records: Record<string, unknown>[], filename: string): void {
  if (records.length === 0) return;

  const keySet = new Set<string>();
  records.forEach((r) => Object.keys(r).forEach((k) => keySet.add(k)));
  const priority = [
    'player_name',
    'club',
    'position',
    'age',
    'nationality',
    'standard_games',
    'standard_minutes',
    'standard_goals',
    'standard_assists',
    'standard_goals_assists',
    'transfer_value',
    'etv_numeric',
  ];
  const headers = [
    ...priority.filter((k) => keySet.has(k)),
    ...Array.from(keySet)
      .filter((k) => !priority.includes(k) && k !== 'id')
      .sort(),
  ];

  const escapeCell = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...records.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
