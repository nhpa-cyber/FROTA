import * as XLSX from 'xlsx';
import {
  MotoManutencaoDraft,
  MotoManutencaoRecord,
  MotoMotoristaItem,
  MotoServiceType,
  MotosWorkspaceData,
} from '../types/fleet';

export const MOTOS_STORAGE_KEY = 'pb_motos_gestao_v1';

export const MOTO_SERVICE_TYPES: MotoServiceType[] = [
  'Troca de Óleo',
  'Revisão',
  'Pneu Traseiro',
  'Kit Tração',
  'Caixa de Direção',
  'Pneu Dianteiro',
  'Pastilhas de Freio',
  'Bateria',
  'Outros Serviços',
];

const VALID_MOTO_SERVICES = new Set<MotoServiceType>(MOTO_SERVICE_TYPES);

export function normalizeMotoServiceType(raw: unknown): MotoServiceType {
  const original = String(raw ?? '').trim();
  if (VALID_MOTO_SERVICES.has(original as MotoServiceType)) {
    return original as MotoServiceType;
  }
  const normalized = original
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!normalized) return 'Outros Serviços';
  if (normalized.includes('oleo') || normalized.includes('lubrific')) return 'Troca de Óleo';
  if (normalized.includes('revis') || normalized.includes('prevent')) return 'Revisão';
  if (normalized.includes('pneu') && normalized.includes('traseir')) return 'Pneu Traseiro';
  if (normalized.includes('pneu') && normalized.includes('dianteir')) return 'Pneu Dianteiro';
  if (normalized.includes('kit') && (normalized.includes('trac') || normalized.includes('relac'))) {
    return 'Kit Tração';
  }
  if (normalized.includes('caixa') && normalized.includes('direc')) return 'Caixa de Direção';
  if (normalized.includes('pastilha') || normalized.includes('freio')) return 'Pastilhas de Freio';
  if (normalized.includes('bateria')) return 'Bateria';
  return 'Outros Serviços';
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : null;
  }
  const str = String(val)
    .trim()
    .replace(/km/gi, '')
    .replace(/\s+/g, '');
  if (!str || str === '-' || str === '--' || str === '---') return null;

  const cleaned = str.includes(',') && str.includes('.')
    ? str.replace(/\./g, '').replace(',', '.')
    : str.includes(',')
      ? str.replace(',', '.')
      : str.replace(/\.(?=\d{3}(?:\D|$))/g, '');

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
}

function normalizeIsoDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && raw > 25000 && raw < 70000) {
    // Excel serial date
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str);
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  return '';
}

export function sanitizeMotoManutencaoRecord(raw: unknown): MotoManutencaoRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  const motorista = String(obj.motorista ?? '').trim();
  if (!id || !motorista) return null;

  const nowIso = new Date().toISOString();
  return {
    id,
    motorista,
    placa: String(obj.placa ?? '').trim().toUpperCase(),
    tipoServico: normalizeMotoServiceType(obj.tipoServico),
    dataServico: normalizeIsoDate(obj.dataServico),
    kmTroca: parseOptionalNumber(obj.kmTroca),
    kmProximaRevisao: parseOptionalNumber(obj.kmProximaRevisao),
    kmAtual: parseOptionalNumber(obj.kmAtual),
    observacoes: String(obj.observacoes ?? '').trim(),
    createdAtIso: typeof obj.createdAtIso === 'string' && obj.createdAtIso ? obj.createdAtIso : nowIso,
    updatedAtIso: typeof obj.updatedAtIso === 'string' && obj.updatedAtIso ? obj.updatedAtIso : nowIso,
  };
}

export function sanitizeMotoMotoristaItem(raw: unknown): MotoMotoristaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  const motorista = String(obj.motorista ?? '').trim();
  if (!id || !motorista) return null;
  return {
    id,
    motorista,
    placa: String(obj.placa ?? '').trim().toUpperCase(),
    modelo: String(obj.modelo ?? '').trim(),
    ativo: obj.ativo === undefined ? true : Boolean(obj.ativo),
  };
}

export function sanitizeMotosWorkspaceData(raw: unknown): MotosWorkspaceData {
  if (!raw || typeof raw !== 'object') {
    return { records: [], motoristas: [], updatedAtIso: '' };
  }
  const obj = raw as Record<string, unknown>;
  const rawRecords = Array.isArray(obj.records) ? obj.records : [];
  const rawMotoristas = Array.isArray(obj.motoristas) ? obj.motoristas : [];

  const records = rawRecords
    .map(sanitizeMotoManutencaoRecord)
    .filter((r): r is MotoManutencaoRecord => Boolean(r));
  const motoristas = rawMotoristas
    .map(sanitizeMotoMotoristaItem)
    .filter((m): m is MotoMotoristaItem => Boolean(m));

  return {
    records,
    motoristas,
    updatedAtIso: typeof obj.updatedAtIso === 'string' ? obj.updatedAtIso : '',
  };
}

export function loadLocalMotosData(): MotosWorkspaceData {
  try {
    const raw = window.localStorage.getItem(MOTOS_STORAGE_KEY);
    if (!raw) return { records: [], motoristas: [], updatedAtIso: '' };
    return sanitizeMotosWorkspaceData(JSON.parse(raw));
  } catch {
    return { records: [], motoristas: [], updatedAtIso: '' };
  }
}

export function saveLocalMotosData(data: MotosWorkspaceData): void {
  try {
    window.localStorage.setItem(MOTOS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function createMotoManutencaoRecord(
  draft: MotoManutencaoDraft
): MotoManutencaoRecord {
  const nowIso = new Date().toISOString();
  const id = `mot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    motorista: draft.motorista.trim(),
    placa: draft.placa.trim().toUpperCase(),
    tipoServico: normalizeMotoServiceType(draft.tipoServico),
    dataServico: normalizeIsoDate(draft.dataServico),
    kmTroca: parseOptionalNumber(draft.kmTroca),
    kmProximaRevisao: parseOptionalNumber(draft.kmProximaRevisao),
    kmAtual: parseOptionalNumber(draft.kmAtual),
    observacoes: draft.observacoes.trim(),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function computeKmRestante(record: Pick<MotoManutencaoRecord, 'kmProximaRevisao' | 'kmAtual'>): number | null {
  if (record.kmProximaRevisao === null || record.kmAtual === null) return null;
  return record.kmProximaRevisao - record.kmAtual;
}

export function computeMotoOverdueAlertCount(records: MotoManutencaoRecord[]): number {
  let overdue = 0;
  for (const r of records) {
    const rem = computeKmRestante(r);
    if (rem !== null && rem <= 0) overdue += 1;
  }
  return overdue;
}

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export const MOTOS_IMPORT_HEADERS = [
  'TIPO DE SERVIÇO',
  'KM DA TROCA',
  'KM DA PRÓXIMA REVISÃO',
  'KM ATUAL',
  'KM RESTANTE',
] as const;

export const MOTOS_TEXT_TEMPLATE = [
  MOTOS_IMPORT_HEADERS.join('\t'),
  ['Troca de Óleo', '14000', '15000', '14500', '500'].join('\t'),
].join('\n');

const KNOWN_MOTO_HEADER_KEYS = new Set<string>([
  'nome_do_rn',
  'nome_rn',
  'rn',
  'motorista',
  'condutor',
  'entregador',
  'nome',
  'colaborador',
  'placa_da_moto',
  'placa_moto',
  'placa',
  'moto',
  'veiculo',
  'tipo_de_servico',
  'tipo_servico',
  'servico',
  'manutencao',
  'tipo',
  'km_da_troca',
  'km_troca',
  'km_servico',
  'km_realizacao',
  'km_da_proxima_revisao',
  'km_proxima_revisao',
  'proxima_revisao',
  'km_revisao',
  'km_atual',
  'hodometro',
  'odometro',
  'km_hoje',
  'km_restante',
  'restante',
]);

function extractMotosFromNormalizedRows(
  normalizedRows: Record<string, unknown>[],
  nowIso: string,
  records: MotoManutencaoRecord[],
  motoristaMap: Map<string, MotoMotoristaItem>,
  defaultMotorista?: string
): number {
  let skippedRows = 0;
  const fallbackRn = (defaultMotorista ?? '').trim();

  normalizedRows.forEach((normalizedRow, idx) => {
    const pick = (...candidates: string[]): unknown => {
      for (const c of candidates) {
        if (normalizedRow[c] !== undefined && String(normalizedRow[c]).trim() !== '') {
          return normalizedRow[c];
        }
      }
      return '';
    };

    const rowMotorista = String(
      pick(
        'nome_do_rn',
        'nome_rn',
        'rn',
        'motorista',
        'condutor',
        'entregador',
        'nome',
        'colaborador'
      )
    ).trim();
    const motorista = rowMotorista || fallbackRn;
    const placa = String(
      pick('placa_da_moto', 'placa_moto', 'placa', 'moto', 'veiculo')
    )
      .trim()
      .toUpperCase();
    const rawServico = String(
      pick('tipo_de_servico', 'tipo_servico', 'servico', 'manutencao', 'tipo')
    ).trim();

    if (!motorista) {
      const hasAnyValue = Object.values(normalizedRow).some(
        (v) => v !== undefined && String(v).trim() !== ''
      );
      if (hasAnyValue) skippedRows += 1;
      return;
    }

    const modelo = String(pick('modelo', 'moto_modelo')).trim();
    const mapKey = `${motorista.toLowerCase()}__${placa}`;
    if (!motoristaMap.has(mapKey)) {
      motoristaMap.set(mapKey, {
        id: `motdrv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        motorista,
        placa: placa === '---' ? '' : placa,
        modelo,
        ativo: true,
      });
    }

    const kmTroca = parseOptionalNumber(
      pick('km_da_troca', 'km_troca', 'km_servico', 'km_realizacao')
    );
    const kmProximaRevisao = parseOptionalNumber(
      pick('km_da_proxima_revisao', 'km_proxima_revisao', 'proxima_revisao', 'km_revisao')
    );
    const kmAtual = parseOptionalNumber(
      pick('km_atual', 'hodometro', 'odometro', 'km_hoje')
    );
    const dataServico = normalizeIsoDate(
      pick('data', 'data_servico', 'data_da_troca', 'data_manutencao')
    );
    const observacoes = String(pick('observacoes', 'obs', 'detalhes', 'descricao')).trim();

    if (
      rawServico ||
      placa ||
      kmTroca !== null ||
      kmProximaRevisao !== null ||
      kmAtual !== null ||
      dataServico
    ) {
      records.push({
        id: `mot-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        motorista,
        placa: placa === '---' ? '' : placa,
        tipoServico: normalizeMotoServiceType(rawServico),
        dataServico,
        kmTroca,
        kmProximaRevisao,
        kmAtual,
        observacoes,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
  });

  return skippedRows;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectTextDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 10).join('\n');
  if (sample.includes('\t')) return '\t';
  if (sample.includes(';')) return ';';
  if (sample.includes('|')) return '|';
  return ',';
}

function looksLikePlate(value: string): boolean {
  const clean = value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(clean);
}

export function parseMotosSpreadsheetText(
  rawText: string,
  options?: { defaultMotorista?: string }
): {
  records: MotoManutencaoRecord[];
  motoristas: MotoMotoristaItem[];
  skippedRows: number;
  usedHeaderRow: boolean;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { records: [], motoristas: [], skippedRows: 0, usedHeaderRow: false };
  }

  const delimiter = detectTextDelimiter(lines);
  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));
  const firstRowNormalized = matrix[0].map((cell) => normalizeHeaderKey(cell));
  const recognizedHeaderCount = firstRowNormalized.filter((key) =>
    KNOWN_MOTO_HEADER_KEYS.has(key)
  ).length;
  const usedHeaderRow = recognizedHeaderCount >= 2;

  const fiveColumnKeys = [
    'tipo_de_servico',
    'km_da_troca',
    'km_da_proxima_revisao',
    'km_atual',
    'km_restante',
  ];

  const firstCellLooksLikePlate = looksLikePlate(matrix[0][0] ?? '');
  const colCount = matrix[0].length;
  const fallbackKeys =
    colCount >= 7
      ? ['nome_do_rn', 'placa_da_moto', ...fiveColumnKeys]
      : colCount === 6
        ? [firstCellLooksLikePlate ? 'placa_da_moto' : 'nome_do_rn', ...fiveColumnKeys]
        : fiveColumnKeys;

  const headerKeys = usedHeaderRow
    ? firstRowNormalized.map((k, idx) => k || fallbackKeys[idx] || `col_${idx}`)
    : fallbackKeys;

  const dataRows = usedHeaderRow ? matrix.slice(1) : matrix;
  const normalizedRows: Record<string, unknown>[] = dataRows.map((cells) => {
    const rowObj: Record<string, unknown> = {};
    headerKeys.forEach((key, idx) => {
      if (idx < cells.length) {
        rowObj[key] = cells[idx];
      }
    });
    return rowObj;
  });

  const nowIso = new Date().toISOString();
  const records: MotoManutencaoRecord[] = [];
  const motoristaMap = new Map<string, MotoMotoristaItem>();
  const skippedRows = extractMotosFromNormalizedRows(
    normalizedRows,
    nowIso,
    records,
    motoristaMap,
    options?.defaultMotorista
  );

  return {
    records,
    motoristas: Array.from(motoristaMap.values()),
    skippedRows,
    usedHeaderRow,
  };
}

export function downloadMotosTemplateXlsx(): void {
  const wsData = [
    ['NOME DO RN', ...MOTOS_IMPORT_HEADERS],
    ['Jean Regis', 'Troca de Óleo', 14000, 15000, 14500, 500],
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 20 },
    { wch: 14 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Motos_RN');
  XLSX.writeFile(wb, 'modelo_manutencao_motos_rn.xlsx');
}

export async function parseMotosSpreadsheetFile(
  file: File,
  options?: { defaultMotorista?: string }
): Promise<{ records: MotoManutencaoRecord[]; motoristas: MotoMotoristaItem[]; skippedRows: number }> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const nowIso = new Date().toISOString();
  const records: MotoManutencaoRecord[] = [];
  const motoristaMap = new Map<string, MotoMotoristaItem>();
  let skippedRows = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    if (rows.length === 0) continue;

    const normalizedRows = rows.map((rawRow) => {
      const normalizedRow: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(rawRow)) {
        normalizedRow[normalizeHeaderKey(key)] = value;
      }
      return normalizedRow;
    });

    skippedRows += extractMotosFromNormalizedRows(
      normalizedRows,
      nowIso,
      records,
      motoristaMap,
      options?.defaultMotorista
    );
  }

  return {
    records,
    motoristas: Array.from(motoristaMap.values()),
    skippedRows,
  };
}
