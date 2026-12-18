import * as XLSX from 'xlsx';
import { SHARED_WORKSPACE_ID } from '../firebase';
import {
  AbastecimentoRecord,
  CombustivelAnomaliaTipo,
  CombustivelTipo,
  Vehicle,
} from '../types/fleet';

export const COMBUSTIVEL_REPORT_HEADERS = [
  'Status',
  'Fornecedor',
  'Data',
  'Número',
  'Tipo de veículo',
  'Fabricante',
  'Modelo',
  'Ano',
  'Placa',
  'Combustível',
  'Litros',
  'Motorista',
  'Unidade de Negócio',
  'Hodômetro',
  'Total Horas / KM Rodado',
  'Valor Unitário Bruto',
  'Total Bruto',
  'Valor Unitário Líquido',
  'Total Líquido',
  'Tanque Cheio',
  'Média Ideal',
  'Média',
  'Custo Horas / Km Rodado',
  'Valor de Prejuizo',
  'Valor de Economia',
  'Centro de Resultado Nível 1',
  'Centro de Resultado Nível 2',
] as const;

type FuelMappedField =
  | 'status'
  | 'fornecedor'
  | 'data'
  | 'numero'
  | 'tipoVeiculo'
  | 'fabricante'
  | 'modelo'
  | 'ano'
  | 'placa'
  | 'combustivel'
  | 'litros'
  | 'motorista'
  | 'unidadeNegocio'
  | 'hodometro'
  | 'kmRodado'
  | 'valorUnitarioBruto'
  | 'totalBruto'
  | 'valorUnitarioLiquido'
  | 'totalLiquido'
  | 'tanqueCheio'
  | 'mediaIdeal'
  | 'media'
  | 'custoKm'
  | 'prejuizo'
  | 'economia'
  | 'centroResultado1'
  | 'centroResultado2';

interface CellData {
  raw: unknown;
  text: string;
}

export interface ParsedCombustivelImport {
  records: AbastecimentoRecord[];
  matchedColumns: string[];
  unrecognizedColumns: string[];
  skippedRows: number;
  canceledSkippedRows: number;
  sheetName: string;
  availableSheets: string[];
  monthsDetected: { key: string; label: string; count: number }[];
  totals: {
    litros: number;
    valorBruto: number;
    valorLiquido: number;
    prejuizo: number;
    economia: number;
  };
}

export interface ParseCombustivelOptions {
  vehicles: Vehicle[];
  skipCanceled?: boolean;
  preferredSheetName?: string;
}

function normalizeHeader(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[º°]/g, 'O')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function normalizeText(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cleanStr(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
}

function cellText(cell: CellData | undefined): string {
  if (!cell) return '';
  return cell.text || cleanStr(cell.raw);
}

function mapFuelHeaderToField(norm: string): FuelMappedField | null {
  if (!norm) return null;

  if (norm === 'STATUS' || norm === 'SITUACAO') return 'status';
  if (
    norm === 'FORNECEDOR' ||
    norm === 'POSTO' ||
    norm === 'ESTABELECIMENTO' ||
    norm === 'RAZAO SOCIAL' ||
    norm === 'NOME FANTASIA'
  ) {
    return 'fornecedor';
  }
  if (
    norm === 'DATA' ||
    norm === 'DT' ||
    norm === 'DATA ABASTECIMENTO' ||
    norm === 'DATA DO ABASTECIMENTO' ||
    norm === 'DT ABASTECIMENTO' ||
    norm === 'DATA HORA' ||
    norm === 'DATA E HORA' ||
    norm === 'DATA HORA ABASTECIMENTO' ||
    norm === 'DATA TRANSACAO' ||
    norm === 'DATA DA TRANSACAO' ||
    norm === 'DATA OPERACAO' ||
    norm === 'DATA DA OPERACAO' ||
    norm === 'DATA LANCAMENTO' ||
    norm === 'DATA REGISTRO' ||
    norm === 'DATA CUPOM' ||
    norm === 'DATA NOTA' ||
    norm === 'DATA NF' ||
    norm === 'DATA EMISSAO' ||
    norm === 'EMISSAO'
  ) {
    return 'data';
  }
  if (
    norm === 'NUMERO' ||
    norm === 'NR' ||
    norm === 'NO' ||
    norm === 'N' ||
    norm === 'NUMERO CUPOM' ||
    norm === 'NUMERO NOTA' ||
    norm === 'DOCUMENTO' ||
    norm === 'CUPOM'
  ) {
    return 'numero';
  }
  if (norm === 'TIPO DE VEICULO' || norm === 'TIPO VEICULO') return 'tipoVeiculo';
  if (norm === 'FABRICANTE' || norm === 'MARCA') return 'fabricante';
  if (norm === 'MODELO' || norm === 'MODELO VEICULO') return 'modelo';
  if (norm === 'ANO' || norm === 'ANO VEICULO' || norm === 'ANO MODELO') return 'ano';
  if (norm === 'PLACA' || norm === 'PLACA VEICULO' || norm === 'PLACA DO VEICULO') {
    return 'placa';
  }
  if (
    norm === 'COMBUSTIVEL' ||
    norm === 'TIPO COMBUSTIVEL' ||
    norm === 'TIPO DE COMBUSTIVEL' ||
    norm === 'PRODUTO'
  ) {
    return 'combustivel';
  }
  if (
    norm === 'LITROS' ||
    norm === 'LITRAGEM' ||
    norm === 'QTD LITROS' ||
    norm === 'QTDE LITROS' ||
    norm === 'QUANTIDADE LITROS' ||
    norm === 'QUANTIDADE' ||
    norm === 'QTD'
  ) {
    return 'litros';
  }
  if (norm === 'MOTORISTA' || norm === 'CONDUTOR' || norm === 'NOME MOTORISTA') {
    return 'motorista';
  }
  if (
    norm === 'UNIDADE DE NEGOCIO' ||
    norm === 'UNIDADE NEGOCIO' ||
    norm === 'UNIDADE'
  ) {
    return 'unidadeNegocio';
  }
  if (
    norm === 'HODOMETRO' ||
    norm === 'ODOMETRO' ||
    norm === 'KM ATUAL' ||
    norm === 'KM ODOMETRO' ||
    norm === 'KM HODOMETRO'
  ) {
    return 'hodometro';
  }
  if (
    norm === 'TOTAL HORAS KM RODADO' ||
    norm === 'TOTAL HORAS KM' ||
    norm === 'HORAS KM RODADO' ||
    norm === 'KM RODADO' ||
    norm === 'KM PERCORRIDO' ||
    norm === 'KM PERCORRIDOS' ||
    norm === 'DISTANCIA PERCORRIDA'
  ) {
    return 'kmRodado';
  }
  if (
    norm === 'VALOR UNITARIO BRUTO' ||
    norm === 'VLR UNITARIO BRUTO' ||
    norm === 'VLR UNIT BRUTO' ||
    norm === 'VALOR UNIT BRUTO' ||
    norm === 'PRECO UNITARIO BRUTO'
  ) {
    return 'valorUnitarioBruto';
  }
  if (
    norm === 'TOTAL BRUTO' ||
    norm === 'VALOR TOTAL BRUTO' ||
    norm === 'VALOR BRUTO' ||
    norm === 'VLR BRUTO'
  ) {
    return 'totalBruto';
  }
  if (
    norm === 'VALOR UNITARIO LIQUIDO' ||
    norm === 'VLR UNITARIO LIQUIDO' ||
    norm === 'VLR UNIT LIQUIDO' ||
    norm === 'VALOR UNIT LIQUIDO' ||
    norm === 'PRECO UNITARIO LIQUIDO' ||
    norm === 'VALOR UNITARIO' ||
    norm === 'PRECO POR LITRO'
  ) {
    return 'valorUnitarioLiquido';
  }
  if (
    norm === 'TOTAL LIQUIDO' ||
    norm === 'VALOR TOTAL LIQUIDO' ||
    norm === 'VALOR LIQUIDO' ||
    norm === 'VLR LIQUIDO' ||
    norm === 'VALOR TOTAL'
  ) {
    return 'totalLiquido';
  }
  if (norm === 'TANQUE CHEIO' || norm === 'TANQUE COMPLETO') return 'tanqueCheio';
  if (
    norm === 'MEDIA IDEAL' ||
    norm === 'CONSUMO IDEAL' ||
    norm === 'META IDEAL' ||
    norm === 'META KM L'
  ) {
    return 'mediaIdeal';
  }
  if (
    norm === 'MEDIA' ||
    norm === 'MEDIA KM L' ||
    norm === 'MEDIA REAL' ||
    norm === 'CONSUMO REAL' ||
    norm === 'KM L'
  ) {
    return 'media';
  }
  if (
    norm === 'CUSTO HORAS KM RODADO' ||
    norm === 'CUSTO HORAS KM' ||
    norm === 'CUSTO KM RODADO' ||
    norm === 'CUSTO POR KM' ||
    norm === 'CUSTO KM'
  ) {
    return 'custoKm';
  }
  if (
    norm === 'VALOR DE PREJUIZO' ||
    norm === 'VALOR PREJUIZO' ||
    norm === 'PREJUIZO'
  ) {
    return 'prejuizo';
  }
  if (
    norm === 'VALOR DE ECONOMIA' ||
    norm === 'VALOR ECONOMIA' ||
    norm === 'ECONOMIA' ||
    norm === 'DESCONTO'
  ) {
    return 'economia';
  }
  if (
    norm === 'CENTRO DE RESULTADO NIVEL 1' ||
    norm === 'CENTRO RESULTADO NIVEL 1' ||
    norm === 'CENTRO DE CUSTO NIVEL 1' ||
    norm === 'CENTRO CUSTO 1' ||
    norm === 'CR NIVEL 1'
  ) {
    return 'centroResultado1';
  }
  if (
    norm === 'CENTRO DE RESULTADO NIVEL 2' ||
    norm === 'CENTRO RESULTADO NIVEL 2' ||
    norm === 'CENTRO DE CUSTO NIVEL 2' ||
    norm === 'CENTRO CUSTO 2' ||
    norm === 'CR NIVEL 2'
  ) {
    return 'centroResultado2';
  }

  return null;
}

function parseNumberCell(cell: CellData | undefined): number {
  if (!cell) return 0;
  if (typeof cell.raw === 'number' && Number.isFinite(cell.raw)) {
    return Math.round(cell.raw * 10000) / 10000;
  }
  const str = cellText(cell);
  if (!str) return 0;
  const isNegative = /^\s*-/.test(str) || /\(.+\)/.test(str);
  let cleaned = str
    .replace(/R\$/gi, '')
    .replace(/km\/l|km\/h|litros?|hrs?|km|l/gi, '')
    .replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return 0;
  return isNegative ? -Math.abs(num) : num;
}

function parseTanqueCheio(cell: CellData | undefined): boolean {
  if (!cell) return true;
  if (typeof cell.raw === 'boolean') return cell.raw;
  if (typeof cell.raw === 'number') return cell.raw !== 0;
  const norm = normalizeText(cellText(cell));
  if (!norm) return true;
  if (
    norm === 'NAO' ||
    norm === 'N' ||
    norm === '0' ||
    norm === 'FALSE' ||
    norm === 'FALSO' ||
    norm === 'PARCIAL'
  ) {
    return false;
  }
  return true;
}

const PT_MONTH_ABBR: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  FEB: 2,
  MAR: 3,
  ABR: 4,
  APR: 4,
  MAI: 5,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  AUG: 8,
  SET: 9,
  SEP: 9,
  OUT: 10,
  OCT: 10,
  NOV: 11,
  DEZ: 12,
  DEC: 12,
};

function parseIsoDateCell(cell: CellData | undefined): string | null {
  if (!cell) return null;
  if (typeof cell.raw === 'number' && Number.isFinite(cell.raw) && cell.raw > 18000 && cell.raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(cell.raw);
    if (parsed && parsed.y >= 1990 && parsed.y <= 2100 && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  if (cell.raw instanceof Date && !Number.isNaN(cell.raw.getTime())) {
    const y = cell.raw.getUTCFullYear();
    const m = String(cell.raw.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cell.raw.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const text = cellText(cell);
  if (!text || text === '-' || text === '--') return null;

  const datePart = text.split(/[T\s]/)[0]?.trim() || text.trim();

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(datePart);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(datePart);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    const day = Number(br[1]);
    const month = Number(br[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const textMonth = /^(\d{1,2})[/.-]([A-Za-z]{3})[/.-](\d{2,4})$/.exec(datePart);
  if (textMonth) {
    const day = Number(textMonth[1]);
    const month = PT_MONTH_ABBR[textMonth[2].toUpperCase()];
    const year = textMonth[3].length === 2 ? `20${textMonth[3]}` : textMonth[3];
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const serialNum = Number(datePart);
  if (/^\d{5}(\.\d+)?$/.test(datePart) && serialNum > 18000 && serialNum < 90000) {
    const parsed = XLSX.SSF.parse_date_code(serialNum);
    if (parsed && parsed.y >= 1990 && parsed.y <= 2100 && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  return null;
}

function normalizeCombustivelTipo(raw: string): CombustivelTipo {
  const norm = normalizeText(raw);
  if (norm.includes('ARLA')) return 'Arla 32';
  if (norm.includes('ETANOL') || norm.includes('ALCOOL')) return 'Etanol';
  if (norm.includes('GASOLINA') || norm === 'GAS' || norm.includes('ADITIVADA')) return 'Gasolina';
  if (norm.includes('500') || norm.includes('COMUM')) return 'Diesel S500';
  return 'Diesel S10';
}

function parseTankCapacityLiters(raw: string | undefined): number | null {
  if (!raw) return null;
  const m = /(\d+(?:[.,]\d+)?)/.exec(raw);
  if (!m) return null;
  const val = Number(m[1].replace(',', '.'));
  return Number.isFinite(val) && val > 10 ? val : null;
}

function parseRowsMatrix(
  matrix: CellData[][],
  sheetName: string,
  availableSheets: string[],
  options: ParseCombustivelOptions
): ParsedCombustivelImport {
  if (matrix.length === 0) {
    return {
      records: [],
      matchedColumns: [],
      unrecognizedColumns: [],
      skippedRows: 0,
      canceledSkippedRows: 0,
      sheetName,
      availableSheets,
      monthsDetected: [],
      totals: { litros: 0, valorBruto: 0, valorLiquido: 0, prejuizo: 0, economia: 0 },
    };
  }

  // Auto-detect header row in the first 15 rows by finding the row with most matched fuel headers
  let headerRowIdx = 0;
  let bestScore = -1;
  const searchLimit = Math.min(matrix.length, 15);
  for (let r = 0; r < searchLimit; r++) {
    const row = matrix[r] ?? [];
    let score = 0;
    const seenFields = new Set<FuelMappedField>();
    for (const cell of row) {
      const f = mapFuelHeaderToField(normalizeHeader(cellText(cell)));
      if (f && !seenFields.has(f)) {
        seenFields.add(f);
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  const headerRow = matrix[headerRowIdx] ?? [];
  const columnMap = new Map<number, FuelMappedField>();
  const matchedColumns: string[] = [];
  const unrecognizedColumns: string[] = [];

  headerRow.forEach((cell, colIdx) => {
    const rawTitle = cellText(cell);
    if (!rawTitle) return;
    const field = mapFuelHeaderToField(normalizeHeader(rawTitle));
    if (field) {
      columnMap.set(colIdx, field);
      matchedColumns.push(rawTitle);
    } else {
      unrecognizedColumns.push(rawTitle);
    }
  });

  if (columnMap.size === 0) {
    return {
      records: [],
      matchedColumns: [],
      unrecognizedColumns,
      skippedRows: 0,
      canceledSkippedRows: 0,
      sheetName,
      availableSheets,
      monthsDetected: [],
      totals: { litros: 0, valorBruto: 0, valorLiquido: 0, prejuizo: 0, economia: 0 },
    };
  }

  const hasDataColumn = Array.from(columnMap.values()).includes('data');

  const vehByPlate = new Map<string, Vehicle>();
  for (const v of options.vehicles) {
    const clean = v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (clean) vehByPlate.set(clean, v);
  }

  const skipCanceled = options.skipCanceled ?? true;
  const nowIso = new Date().toISOString();
  const batchStamp = Date.now();
  const draftRows: AbastecimentoRecord[] = [];
  let skippedRows = 0;
  let canceledSkippedRows = 0;

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.every((c) => !cellText(c))) continue;

    const getCell = (targetField: FuelMappedField): CellData | undefined => {
      for (const [colIdx, field] of columnMap.entries()) {
        if (field === targetField) return row[colIdx];
      }
      return undefined;
    };

    const statusText = cellText(getCell('status'));
    const statusNorm = normalizeText(statusText);
    const fornecedorText = cellText(getCell('fornecedor'));
    const fornecedorNorm = normalizeText(fornecedorText);
    const motoristaNorm = normalizeText(cellText(getCell('motorista')));

    const rawPlate = cellText(getCell('placa'));
    const cleanPlate = rawPlate.replace(/[^A-Z0-9]/gi, '').toUpperCase();

    // Skip footer summary rows
    if (
      fornecedorNorm === 'TOTAL' ||
      fornecedorNorm === 'TOTAL GERAL' ||
      fornecedorNorm === 'SUBTOTAL' ||
      statusNorm === 'TOTAL' ||
      statusNorm === 'SUBTOTAL' ||
      (!cleanPlate &&
        (fornecedorNorm.includes('TOTAL') ||
          statusNorm.includes('TOTAL') ||
          motoristaNorm.includes('TOTAL') ||
          fornecedorNorm === 'RESUMO' ||
          fornecedorNorm === 'MEDIA'))
    ) {
      skippedRows += 1;
      continue;
    }

    if (
      skipCanceled &&
      (statusNorm.includes('CANCELAD') ||
        statusNorm.includes('ESTORNAD') ||
        statusNorm.includes('EXCLUID'))
    ) {
      canceledSkippedRows += 1;
      continue;
    }

    const parsedDate = parseIsoDateCell(getCell('data'));
    if (hasDataColumn && !parsedDate) {
      // Never invent a fallback date (which used to stamp today's month on blank/total rows)
      skippedRows += 1;
      continue;
    }

    const litrosRaw = Math.max(0, parseNumberCell(getCell('litros')));
    const totalLiquidoCell = parseNumberCell(getCell('totalLiquido'));
    const totalBrutoCell = parseNumberCell(getCell('totalBruto'));

    if (!cleanPlate && litrosRaw <= 0 && totalLiquidoCell <= 0 && totalBrutoCell <= 0) {
      skippedRows += 1;
      continue;
    }
    if (litrosRaw <= 0 && totalLiquidoCell <= 0 && totalBrutoCell <= 0) {
      skippedRows += 1;
      continue;
    }

    const occurredDate = parsedDate ?? new Date().toISOString().slice(0, 10);
    const matchedVehicle = cleanPlate ? vehByPlate.get(cleanPlate) : undefined;

    const tipoVeiculo = cellText(getCell('tipoVeiculo'));
    const fabricante = cellText(getCell('fabricante'));
    const modelo = cellText(getCell('modelo'));
    const anoVeiculo = cellText(getCell('ano'));
    const vehicleModelFromCols = [fabricante, modelo, anoVeiculo].filter(Boolean).join(' ').trim();
    const vehicleModel =
      matchedVehicle?.manufacturerModel || vehicleModelFromCols || tipoVeiculo || 'Veículo Frota';

    const unidadeRaw =
      cellText(getCell('unidadeNegocio')) ||
      cellText(getCell('centroResultado1')) ||
      cellText(getCell('centroResultado2'));
    const unidadeNegocio = unidadeRaw || 'Distribuição';

    const motorista = cellText(getCell('motorista')) || 'Não informado';
    const combustivel = normalizeCombustivelTipo(cellText(getCell('combustivel')));

    const valUnitBruto = Math.max(0, parseNumberCell(getCell('valorUnitarioBruto')));
    const valUnitLiquido = Math.max(0, parseNumberCell(getCell('valorUnitarioLiquido')));

    const valorBruto =
      totalBrutoCell > 0
        ? Math.round(totalBrutoCell * 100) / 100
        : valUnitBruto > 0 && litrosRaw > 0
          ? Math.round(valUnitBruto * litrosRaw * 100) / 100
          : Math.round(totalLiquidoCell * 100) / 100;

    const valorLiquido =
      totalLiquidoCell > 0
        ? Math.round(totalLiquidoCell * 100) / 100
        : valUnitLiquido > 0 && litrosRaw > 0
          ? Math.round(valUnitLiquido * litrosRaw * 100) / 100
          : valorBruto;

    const hodometro = Math.max(0, Math.round(parseNumberCell(getCell('hodometro'))));
    const mediaIdealRaw = Math.max(0, parseNumberCell(getCell('mediaIdeal')));
    const consumoIdealKmL = mediaIdealRaw > 0 ? Math.round(mediaIdealRaw * 100) / 100 : 10;
    const mediaInformadaRaw = Math.max(0, parseNumberCell(getCell('media')));
    const kmRodadoRaw = Math.max(0, parseNumberCell(getCell('kmRodado')));
    const kmPercorridos =
      kmRodadoRaw > 0
        ? Math.round(kmRodadoRaw * 100) / 100
        : mediaInformadaRaw > 0 && litrosRaw > 0
          ? Math.round(mediaInformadaRaw * litrosRaw * 100) / 100
          : 0;

    const tanqueCheio = parseTanqueCheio(getCell('tanqueCheio'));
    const custoPorKm = Math.max(0, parseNumberCell(getCell('custoKm')));
    const prejuizoEstimado = Math.max(0, Math.round(parseNumberCell(getCell('prejuizo')) * 100) / 100);
    const economiaRaw = Math.max(0, parseNumberCell(getCell('economia')));
    const economiaEstimada =
      economiaRaw > 0
        ? Math.round(economiaRaw * 100) / 100
        : Math.max(0, Math.round((valorBruto - valorLiquido) * 100) / 100);

    const numeroDocumento = cellText(getCell('numero'));
    const cr1 = cellText(getCell('centroResultado1'));
    const cr2 = cellText(getCell('centroResultado2'));

    draftRows.push({
      id: `cmb-imp-${batchStamp}-${r}`,
      ownerId: SHARED_WORKSPACE_ID,
      vehicleId: matchedVehicle?.id ?? cleanPlate,
      plate: cleanPlate || 'SEM-PLACA',
      fleetNumber: matchedVehicle?.fleetNumber ?? '',
      vehicleModel,
      unidadeNegocio,
      driverName: motorista,
      occurredDate,
      tipoCombustivel: combustivel,
      litros: Math.round(litrosRaw * 100) / 100,
      valorBruto: Math.max(valorBruto, valorLiquido),
      valorLiquido,
      kmAtual: hodometro,
      kmPercorridos,
      consumoIdealKmL,
      tanqueCheio,
      prejuizoEstimado,
      economiaEstimada,
      anomalias: [],
      posto: fornecedorText || 'Posto Conveniado',
      observacoes: [
        statusText ? `Status: ${statusText}` : '',
        numeroDocumento ? `Doc Nº: ${numeroDocumento}` : '',
        cr1 ? `CR1: ${cr1}` : '',
        cr2 ? `CR2: ${cr2}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      status: statusText || undefined,
      numeroDocumento: numeroDocumento || undefined,
      tipoVeiculo: tipoVeiculo || undefined,
      fabricante: fabricante || undefined,
      modelo: modelo || undefined,
      anoVeiculo: anoVeiculo || undefined,
      valorUnitarioBruto:
        valUnitBruto > 0
          ? Math.round(valUnitBruto * 1000) / 1000
          : litrosRaw > 0
            ? Math.round((valorBruto / litrosRaw) * 1000) / 1000
            : 0,
      valorUnitarioLiquido:
        valUnitLiquido > 0
          ? Math.round(valUnitLiquido * 1000) / 1000
          : litrosRaw > 0
            ? Math.round((valorLiquido / litrosRaw) * 1000) / 1000
            : 0,
      mediaInformadaKmL:
        mediaInformadaRaw > 0
          ? Math.round(mediaInformadaRaw * 100) / 100
          : litrosRaw > 0 && kmPercorridos > 0
            ? Math.round((kmPercorridos / litrosRaw) * 100) / 100
            : undefined,
      custoPorKm: custoPorKm > 0 ? Math.round(custoPorKm * 1000) / 1000 : undefined,
      centroResultadoNivel1: cr1 || undefined,
      centroResultadoNivel2: cr2 || undefined,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  // Compute average unit price per fuel type to automatically detect high-price anomalies
  const priceAccum = new Map<CombustivelTipo, { sum: number; liters: number; count: number }>();
  for (const r of draftRows) {
    if (r.litros <= 0 || r.valorLiquido <= 0) continue;
    const prev = priceAccum.get(r.tipoCombustivel) ?? { sum: 0, liters: 0, count: 0 };
    prev.sum += r.valorLiquido;
    prev.liters += r.litros;
    prev.count += 1;
    priceAccum.set(r.tipoCombustivel, prev);
  }

  // Track chronological odometer per plate to catch odometer regressions
  const chronologicalByPlate = new Map<string, number>();
  const ascCopy = [...draftRows].sort((a, b) => a.occurredDate.localeCompare(b.occurredDate));
  const regressedIds = new Set<string>();
  for (const r of ascCopy) {
    if (r.kmAtual <= 0 || !r.plate || r.plate === 'SEM-PLACA') continue;
    const prevKm = chronologicalByPlate.get(r.plate);
    if (prevKm !== undefined && r.kmAtual < prevKm) {
      regressedIds.add(r.id);
    } else {
      chronologicalByPlate.set(r.plate, r.kmAtual);
    }
  }

  const totals = { litros: 0, valorBruto: 0, valorLiquido: 0, prejuizo: 0, economia: 0 };

  for (const rec of draftRows) {
    const detected: CombustivelAnomaliaTipo[] = [];
    const realMedia =
      rec.mediaInformadaKmL ??
      (rec.litros > 0 && rec.kmPercorridos > 0 ? rec.kmPercorridos / rec.litros : 0);

    if (
      (realMedia > 0 && rec.consumoIdealKmL > 0 && realMedia < rec.consumoIdealKmL * 0.85) ||
      rec.prejuizoEstimado > 0
    ) {
      detected.push('Consumo acima do permitido');
    }

    if (!rec.tanqueCheio) {
      detected.push('Abastecimento sem tanque cheio');
    }

    const unitPrice = rec.litros > 0 ? rec.valorLiquido / rec.litros : rec.valorUnitarioLiquido ?? 0;
    const fuelStat = priceAccum.get(rec.tipoCombustivel);
    const avgFuelPrice =
      fuelStat && fuelStat.liters > 0 && fuelStat.count >= 3
        ? fuelStat.sum / fuelStat.liters
        : rec.tipoCombustivel === 'Etanol'
          ? 4.4
          : rec.tipoCombustivel === 'Arla 32'
            ? 4.2
            : 6.1;
    if (unitPrice > avgFuelPrice * 1.07) {
      detected.push('Preço elevado por litro');
    }

    const matchedVeh = vehByPlate.get(rec.plate);
    const tankCap = parseTankCapacityLiters(matchedVeh?.tankCapacity);
    if (tankCap && rec.litros > tankCap * 1.02) {
      detected.push('Litros acima da capacidade');
    }

    const statusLower = (rec.status ?? '').toLowerCase();
    if (
      regressedIds.has(rec.id) ||
      (rec.tipoCombustivel !== 'Arla 32' && rec.kmAtual <= 0) ||
      statusLower.includes('hodomet') ||
      statusLower.includes('inconsist')
    ) {
      detected.push('Hodômetro inconsistente');
    }

    rec.anomalias = detected;

    totals.litros += rec.litros;
    totals.valorBruto += rec.valorBruto;
    totals.valorLiquido += rec.valorLiquido;
    totals.prejuizo += rec.prejuizoEstimado;
    totals.economia += rec.economiaEstimada;
  }

  draftRows.sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));

  const MONTH_SHORT_PT = [
    'Jan',
    'Fev',
    'Mar',
    'Abr',
    'Mai',
    'Jun',
    'Jul',
    'Ago',
    'Set',
    'Out',
    'Nov',
    'Dez',
  ];
  const monthCounts = new Map<string, number>();
  for (const r of draftRows) {
    const key = r.occurredDate.slice(0, 7);
    monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
  }
  const monthsDetected = Array.from(monthCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, count]) => {
      const m = /^(\d{4})-(\d{2})$/.exec(key);
      const label = m
        ? `${MONTH_SHORT_PT[Number(m[2]) - 1] ?? m[2]}/${m[1]}`
        : key;
      return { key, label, count };
    });

  return {
    records: draftRows,
    matchedColumns,
    unrecognizedColumns,
    skippedRows,
    canceledSkippedRows,
    sheetName,
    availableSheets,
    monthsDetected,
    totals,
  };
}

export async function parseCombustivelSpreadsheetFile(
  file: File,
  options: ParseCombustivelOptions
): Promise<ParsedCombustivelImport> {
  const buffer = await file.arrayBuffer();
  const isCsv = file.name.toLowerCase().endsWith('.csv');

  let workbook: XLSX.WorkBook;
  if (isCsv) {
    let text = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('windows-1252').decode(buffer).replace(/^\uFEFF/, '');
    }
    // raw: true prevents SheetJS from converting Brazilian DD/MM/YYYY strings as US MM/DD/YYYY
    workbook = XLSX.read(text, { type: 'string', raw: true });
  } else {
    // cellDates: false preserves true Excel serial numbers (decoded cleanly via SSF.parse_date_code) and Brazilian string dates
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  }

  const availableSheets = workbook.SheetNames;

  const scoreSheet = (name: string): number => {
    const ws = workbook.Sheets[name];
    if (!ws || !ws['!ref']) return -1;
    const rng = XLSX.utils.decode_range(ws['!ref']);
    let best = 0;
    const maxR = Math.min(rng.e.r, rng.s.r + 14);
    for (let r = rng.s.r; r <= maxR; r++) {
      const seen = new Set<FuelMappedField>();
      for (let c = rng.s.c; c <= rng.e.c; c++) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
        if (!cell) continue;
        const f = mapFuelHeaderToField(normalizeHeader(cleanStr(cell.w ?? cell.v)));
        if (f) seen.add(f);
      }
      if (seen.size > best) best = seen.size;
    }
    return best;
  };

  let targetSheetName = availableSheets[0] ?? 'Planilha';
  if (options.preferredSheetName && availableSheets.includes(options.preferredSheetName)) {
    targetSheetName = options.preferredSheetName;
  } else if (availableSheets.length > 1) {
    let bestSheetScore = -1;
    for (const sName of availableSheets) {
      const sScore = scoreSheet(sName);
      if (sScore > bestSheetScore) {
        bestSheetScore = sScore;
        targetSheetName = sName;
      }
    }
  }

  const sheet = workbook.Sheets[targetSheetName];
  if (!sheet || !sheet['!ref']) {
    return parseRowsMatrix([], targetSheetName, availableSheets, options);
  }

  const range = XLSX.utils.decode_range(sheet['!ref']);
  const matrix: CellData[][] = [];

  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: CellData[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (!cell) {
        row.push({ raw: '', text: '' });
      } else {
        row.push({
          raw: cell.v,
          text: cleanStr(cell.w ?? cell.v),
        });
      }
    }
    matrix.push(row);
  }

  return parseRowsMatrix(matrix, targetSheetName, availableSheets, options);
}

export function parseCombustivelSpreadsheetText(
  rawText: string,
  options: ParseCombustivelOptions
): ParsedCombustivelImport {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return parseRowsMatrix([], 'Texto colado', ['Texto colado'], options);
  }

  const firstLine = lines[0];
  const sep = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';

  const matrix: CellData[][] = lines.map((line) =>
    line.split(sep).map((val) => {
      const clean = val.trim().replace(/^"|"$/g, '');
      return { raw: clean, text: clean };
    })
  );

  return parseRowsMatrix(matrix, 'Texto colado', ['Texto colado'], options);
}

export function downloadCombustivelTemplateXlsx(): void {
  const sampleRows = [
    [
      'Aprovado',
      'Posto São Cristóvão - Guarabira',
      '26/11/2026',
      '0048291',
      'Caminhão',
      'VOLKSWAGEN',
      'VW/13.160 DRC 6X2',
      '2022',
      'OXO-0532',
      'Diesel S10',
      185.5,
      'João Silva',
      'Distribuição',
      239450,
      1520,
      6.19,
      1148.25,
      5.95,
      1103.73,
      'Sim',
      8.5,
      8.19,
      0.73,
      38.5,
      44.52,
      'Distribuição Brejo',
      'Rota Guarabira',
    ],
    [
      'Aprovado',
      'Posto Express Brejo',
      '27/11/2026',
      '0048315',
      'Frota Leve',
      'FIAT',
      'STRADA FREEDOM CD13',
      '2025',
      'UST-6E78',
      'Gasolina',
      48.0,
      'Felipe Souza',
      'Vendas',
      2940,
      504,
      6.15,
      295.2,
      5.89,
      282.72,
      'Sim',
      10.0,
      10.5,
      0.56,
      0,
      12.48,
      'Vendas Brejo',
      'Equipe Comercial',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet([[...COMBUSTIVEL_REPORT_HEADERS], ...sampleRows]);
  ws['!cols'] = COMBUSTIVEL_REPORT_HEADERS.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Abastecimentos');
  XLSX.writeFile(wb, 'modelo_relatorio_combustivel_pau_brasil.xlsx');
}
