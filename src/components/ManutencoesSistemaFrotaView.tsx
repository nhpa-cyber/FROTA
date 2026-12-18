import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ClipboardPaste,
  Clock,
  DollarSign,
  Download,
  Eye,
  FilterX,
  Layers,
  LayoutDashboard,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Truck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { gerarPlanoAcaoComIA } from '../services/ai';
import {
  BASELINE_OS_RECORDS,
  BusinessUnitKind,
  ExecutionKind,
  InteractiveOsRecord,
  PriorityKind,
} from '../data/manutencaoCorretivaBaseline';
import {
  PLANO_AREA_FIXA,
  PLANO_ONDE_FIXO,
  PLANO_REUNIAO_FIXA,
  computeAtrasoAcao,
  computeFarolAcao,
  computePlanoStatus,
  computePrazoAcao,
  deletePlanoAcaoInFirestore,
  formatIsoDateToBr,
  getTodayIsoDate,
  savePlanoAcaoInFirestore,
  updatePlanoAcaoInFirestore,
} from '../services/planosAcaoFirestore';
import {
  PlanoAcaoDraft,
  PlanoAcaoRecord,
  StatusPlanoGeral,
  TipoManutencaoPlano,
  Vehicle,
} from '../types/fleet';
import type { CloudManutencaoCorretivaImport } from '../services/workspaceCloudSync';
import { FormularioPlano } from './planoAcao/FormularioPlano';
import { CardPlano } from './planoAcao/CardPlano';
import { Filtros } from './planoAcao/Filtros';
import { TabelaPlanos } from './planoAcao/TabelaPlanos';

const MONTH_ABBR = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MONTH_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseBrDateToTimestamp(raw: string): number {
  const dt = parseDateValue(raw);
  return dt ? dt.getTime() : 0;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseBrNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (!str) return 0;
  const cleaned = str.replace(/[R$\s]/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (cleaned.includes(',')) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  return Number(cleaned) || 0;
}

function parseDateValue(raw: unknown): Date | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    // Guard against UTC-midnight Dates created by Excel/JSON shifting to previous day in UTC-3
    if (
      raw.getUTCHours() === 0 &&
      raw.getUTCMinutes() === 0 &&
      raw.getUTCSeconds() === 0
    ) {
      return new Date(raw.getUTCFullYear(), raw.getUTCMonth(), raw.getUTCDate());
    }
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
  }
  const numericSerial =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && /^\d{5}(?:[.,]\d+)?$/.test(raw.trim())
        ? Number(raw.trim().replace(',', '.'))
        : NaN;
  if (Number.isFinite(numericSerial) && numericSerial > 25000 && numericSerial < 70000) {
    const parsed = XLSX.SSF.parse_date_code(numericSerial);
    if (parsed) {
      return new Date(parsed.y, parsed.m - 1, parsed.d);
    }
  }
  const str = String(raw ?? '').trim();
  if (!str) return null;
  const br = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (br) {
    const d = Number(br[1]);
    const m = Number(br[2]) - 1;
    const y = Number(br[3].length === 2 ? `20${br[3]}` : br[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) || dt.getMonth() !== m ? null : dt;
  }
  const iso = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]) - 1;
    const d = Number(iso[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) || dt.getMonth() !== m ? null : dt;
  }
  const mmYyyy = str.match(/^(\d{1,2})[/-](\d{4})$/);
  if (mmYyyy) {
    const m = Number(mmYyyy[1]) - 1;
    const y = Number(mmYyyy[2]);
    if (m >= 0 && m <= 11) return new Date(y, m, 1);
  }
  const yyyyMm = str.match(/^(\d{4})[/-](\d{1,2})$/);
  if (yyyyMm) {
    const y = Number(yyyyMm[1]);
    const m = Number(yyyyMm[2]) - 1;
    if (m >= 0 && m <= 11) return new Date(y, m, 1);
  }
  return null;
}

function formatCurrencyFull(val: number): string {
  return val.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCurrencyRounded(val: number): string {
  return `R$ ${Math.round(val).toLocaleString('pt-BR')}`;
}

function formatCompactK(val: number): string {
  if (val <= 0) return '';
  const k = val / 1000;
  return `${k.toFixed(1).replace('.', ',')}k`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const safeEnd = endAngle - startAngle >= 359.99 ? startAngle + 359.99 : endAngle;
  const startOuter = polarToCartesian(cx, cy, outerR, safeEnd);
  const endOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const startInner = polarToCartesian(cx, cy, innerR, safeEnd);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = safeEnd - startAngle <= 180 ? '0' : '1';

  return [
    'M', startOuter.x, startOuter.y,
    'A', outerR, outerR, 0, largeArc, 0, endOuter.x, endOuter.y,
    'L', endInner.x, endInner.y,
    'A', innerR, innerR, 0, largeArc, 1, startInner.x, startInner.y,
    'Z',
  ].join(' ');
}

function classifyOsPurpose(explicitPurpose: string, fallbackText: string): string {
  const cleanExplicit = explicitPurpose.trim();
  if (cleanExplicit && cleanExplicit.length <= 36) {
    return cleanExplicit;
  }
  const source = `${cleanExplicit} ${fallbackText}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (/freio|lona|cuica|pneumat|valvula|abs|pastilha|disco de freio|tambor/.test(source)) {
    return 'Freios e Pneumática';
  }
  if (/eletric|bateria|alternador|chicote|farol|lanterna|arranque|ignicao|modulo|sensor/.test(source)) {
    return 'Sistema Elétrico';
  }
  if (/motor|arrefec|radiador|bomba d|oleo|turbina|injetor|cabecote|correia|filtro/.test(source)) {
    return 'Motor e Arrefecimento';
  }
  if (/suspen|mola|amortecedor|feixe|bucha|estabiliz/.test(source)) {
    return 'Suspensão e Molas';
  }
  if (/embreagem|cambio|transmiss|diferencial|cardan|atuador|marcha|eixo/.test(source)) {
    return 'Transmissão e Embreagem';
  }
  if (/bau|carrocer|porta|trava|assoalho|chassi|solda|funilaria|pintura|vidro|parabrisa|refriger/.test(source)) {
    return 'Carroceria e Baú';
  }
  if (/pneu|borrach|rodagem|roda|cubo|alinhamento|balanceamento|camara/.test(source)) {
    return 'Pneus e Rodagem';
  }
  if (/direcao|hidraulic|mangueira|bomba hidr|terminal|caixa de direcao/.test(source)) {
    return 'Direção e Hidráulica';
  }
  return cleanExplicit ? `${cleanExplicit.slice(0, 32)}...` : 'Outros Serviços';
}

function parseSpreadsheetToOsRecords(rawRows: Record<string, unknown>[]): InteractiveOsRecord[] {
  const osMap = new Map<
    string,
    {
      osNumber: string;
      emissaoOs: string;
      monthIdx: number;
      execution: ExecutionKind;
      supplier: string;
      plate: string;
      companyKey: string;
      businessUnit: BusinessUnitKind;
      priority: PriorityKind;
      purpose: string;
      servicesCount: number;
      cost: number;
      delayDays: number;
      summary: string;
    }
  >();
  const osKeysByNumber = new Map<string, string[]>();
  const serviceDedup = new Set<string>();

  rawRows.forEach((row, idx) => {
    const normMap = new Map<string, unknown>();
    Object.entries(row).forEach(([k, v]) => {
      normMap.set(normalizeKey(k), v);
    });

    const pick = (...candidates: string[]): unknown => {
      for (const key of candidates) {
        const val = normMap.get(normalizeKey(key));
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val;
        }
      }
      return '';
    };

    const pickStr = (...candidates: string[]): string => {
      const val = pick(...candidates);
      if (val instanceof Date) {
        const isUtcMidnight =
          val.getUTCHours() === 0 &&
          val.getUTCMinutes() === 0 &&
          val.getUTCSeconds() === 0;
        const dd = String(isUtcMidnight ? val.getUTCDate() : val.getDate()).padStart(2, '0');
        const mm = String(
          (isUtcMidnight ? val.getUTCMonth() : val.getMonth()) + 1
        ).padStart(2, '0');
        const yyyy = isUtcMidnight ? val.getUTCFullYear() : val.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
      return String(val ?? '').trim();
    };

    const rawOsNumber = pickStr('Número da OS', 'Numero da OS', 'OS', 'numeroOs');
    const rawPrimaryDate = pick('Emissão da OS', 'Emissao OS', 'Data Emissão', 'emissaoOs');
    const rawFallbackDate = pick(
      'Competência',
      'Competencia',
      'Emissão Despesa',
      'Emissao Despesa',
      'Data Encerramento'
    );
    const rawPlate = pickStr('Placa', 'placa');
    const srvName = pickStr('Serviço', 'Servico', 'servico');
    const prodSrv = pickStr('Produto / Serviço', 'Produto/Serviço', 'produtoServico');
    const rawCost = pick('Valor Total', 'valorTotal');

    // Skip trailing/completely empty spreadsheet rows
    if (
      !rawOsNumber &&
      !rawPlate &&
      !String(rawPrimaryDate ?? '').trim() &&
      !srvName &&
      !prodSrv &&
      !String(rawCost ?? '').trim()
    ) {
      return;
    }

    const osNumber = (rawOsNumber ? rawOsNumber.replace(/\.0+$/, '') : '') || `OS-${idx + 1}`;
    const parsedDate = parseDateValue(rawPrimaryDate) ?? parseDateValue(rawFallbackDate);
    const emissaoOs = parsedDate
      ? `${String(parsedDate.getDate()).padStart(2, '0')}/${String(parsedDate.getMonth() + 1).padStart(2, '0')}/${parsedDate.getFullYear()}`
      : String(rawPrimaryDate || rawFallbackDate || '').trim() || '01/01/2026';
    const monthIdx = parsedDate ? parsedDate.getMonth() : 0;

    const plate = (rawPlate || 'SEM PLACA').toUpperCase();
    const companyKey = normalizeKey(
      pickStr('Razão Social', 'Razao Social', 'Nome', 'Empresa')
    );

    const rawExec = pickStr(
      'Tipo de Execução',
      'Tipo Execução',
      'Execução',
      'Execucao',
      'tipoExecucao'
    ).toLowerCase();
    const execution: ExecutionKind = rawExec.includes('intern') ? 'Interna' : 'Externa';

    const rawUnit = pickStr('Unidade de Negócio', 'Unidade Negocio', 'unidadeNegocio').toLowerCase();
    const businessUnit: BusinessUnitKind = rawUnit.includes('puxad')
      ? 'Puxada'
      : rawUnit.includes('vend')
        ? 'Vendas'
        : rawUnit.includes('armaz')
          ? 'Armazém'
          : 'Entrega';

    const rawPrio = pickStr('Prioridade', 'prioridade').toLowerCase();
    const priority: PriorityKind =
      rawPrio.includes('urgen') || rawPrio.includes('emerg') || rawPrio.includes('crit')
        ? 'Urgente'
        : rawPrio.includes('alt')
          ? 'Alta'
          : 'Normal';

    const supplier =
      pickStr('Fornecedor', 'fornecedor') ||
      (execution === 'Interna' ? 'Oficina Interna' : 'Fornecedor não informado');

    const delayDays = Math.max(0, Math.round(parseBrNumber(pick('Dias em Atraso', 'Atraso', 'diasEmAtraso'))));
    const seq = pickStr('Sequência', 'Sequencia', 'sequencia');
    const numSrv = pickStr('Número Serviço', 'numeroServico');
    const explicitPurpose = pickStr(
      'Finalidade',
      'Finalidade da OS',
      'Motivo',
      'Motivo da OS',
      'Sistema',
      'Grupo de Serviço',
      'Tipo de Serviço',
      'Categoria',
      'Componente',
      'componente'
    );
    const purpose = classifyOsPurpose(
      explicitPurpose,
      `${srvName} ${prodSrv} ${pickStr(
        'Detalhamento',
        'Observação Checklist',
        'Observacao Checklist',
        'Detalhamento Conclusão OS',
        'Detalhamento Conclusao OS',
        'Observação',
        'Observacao',
        'Descrição',
        'Descricao'
      )}`
    );
    const cost = Math.max(0, parseBrNumber(rawCost));

    // Avoid collapsing distinct companies or vehicles that happen to reuse the same OS number,
    // while still merging service lines where a secondary row omits company or plate.
    const existingKeys = osKeysByNumber.get(osNumber) ?? [];
    let groupKey = existingKeys.find((k) => {
      const entry = osMap.get(k)!;
      const sameCompany = !companyKey || !entry.companyKey || entry.companyKey === companyKey;
      const samePlate =
        plate === 'SEM PLACA' || entry.plate === 'SEM PLACA' || entry.plate === plate;
      return sameCompany && samePlate;
    });

    if (!groupKey) {
      groupKey =
        existingKeys.length === 0 ? osNumber : `${osNumber}__${companyKey || 'emp'}__${plate}`;
      osKeysByNumber.set(osNumber, [...existingKeys, groupKey]);
      osMap.set(groupKey, {
        osNumber,
        emissaoOs,
        monthIdx,
        execution,
        supplier,
        plate,
        companyKey,
        businessUnit,
        priority,
        purpose,
        servicesCount: 0,
        cost: 0,
        delayDays,
        summary: srvName || prodSrv || explicitPurpose || 'Manutenção corretiva',
      });
    }

    const osEntry = osMap.get(groupKey)!;
    if (osEntry.plate === 'SEM PLACA' && plate !== 'SEM PLACA') osEntry.plate = plate;
    if (!osEntry.companyKey && companyKey) osEntry.companyKey = companyKey;
    if (delayDays > osEntry.delayDays) osEntry.delayDays = delayDays;
    if (osEntry.supplier === 'Fornecedor não informado' && supplier) osEntry.supplier = supplier;
    if (osEntry.purpose === 'Outros Serviços' && purpose !== 'Outros Serviços') {
      osEntry.purpose = purpose;
    }

    const svcKey = `${groupKey}::${seq}::${numSrv}::${srvName}::${prodSrv}::${cost}`;
    if (!serviceDedup.has(svcKey)) {
      serviceDedup.add(svcKey);
      osEntry.servicesCount += 1;
      osEntry.cost = Math.round((osEntry.cost + cost) * 100) / 100;
    }
  });

  return Array.from(osMap.values()).map(({ companyKey: _companyKey, ...entry }, idx) => ({
    id: `imp-os-${idx + 1}`,
    ...entry,
    servicesCount: Math.max(1, entry.servicesCount),
    monthLabel: MONTH_ABBR[entry.monthIdx] || 'Jan',
  }));
}

const GESTRAN_OS_EXPECTED_COLUMNS: ReadonlyArray<string> = [
  'Razão Social',
  'Nome',
  'Número da OS',
  'Emissão da OS',
  'Detalhamento Conclusão OS',
  'Unidade de Negócio',
  'Tipo de Parada',
  'Placa',
  'Número Frota',
  'Fabricante Veículo',
  'Modelo Veículo',
  'Aferição Abertura',
  'Status OS',
  'Data Encerramento',
  'Aferição Encerramento',
  'Tipo Execução',
  'Prazo Conclusão',
  'Dias em Atraso',
  'Fornecedor',
  'Número Serviço',
  'Sequência',
  'Componente',
  'Serviço',
  'Status Serviço',
  'Executor Serviço',
  'Detalhamento',
  'Número Checklist',
  'Observação Checklist',
  'Doc. Despesa',
  'Número Doc. Despesa',
  'Série Doc. Despesa',
  'Emissão Despesa',
  'Competência',
  'Produto/Serviço',
  'Quantidade',
  'Valor Unitário',
  'Valor Total',
  'Status Integração',
  'Prioridade',
];

const HEADER_MATCH_KEYS = new Set(
  GESTRAN_OS_EXPECTED_COLUMNS.map((c) => normalizeKey(c))
);

function parseDelimitedMatrix(rawText: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i += 1) {
    const ch = rawText[i];
    const next = rawText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"' && currentCell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell !== ''));
}

function detectPasteDelimiter(rawText: string): string {
  const sample = rawText.split(/\r?\n/).slice(0, 5).join('\n');
  const tabs = (sample.match(/\t/g) || []).length;
  if (tabs > 0) return '\t';
  const semis = (sample.match(/;/g) || []).length;
  if (semis > 0) return ';';
  return ',';
}

function parsePastedOsText(rawText: string): {
  rawRowCount: number;
  hasHeader: boolean;
  detectedColumns: number;
  records: InteractiveOsRecord[];
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { rawRowCount: 0, hasHeader: false, detectedColumns: 0, records: [] };
  }

  const delimiter = detectPasteDelimiter(trimmed);
  const matrix = parseDelimitedMatrix(trimmed, delimiter);
  if (matrix.length === 0) {
    return { rawRowCount: 0, hasHeader: false, detectedColumns: 0, records: [] };
  }

  const firstRow = matrix[0];
  const headerMatches = firstRow.filter((cell) =>
    HEADER_MATCH_KEYS.has(normalizeKey(cell))
  ).length;
  const hasHeader = headerMatches >= 3;

  let headers: string[];
  let dataRows: string[][];

  if (hasHeader) {
    headers = firstRow;
    dataRows = matrix.slice(1);
  } else {
    dataRows = matrix;
    // Detect optional leading columns before "Razão Social" via Brazilian plate position (default index 7)
    const sampleRow = dataRows[0] ?? [];
    const plateRegex = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/i;
    let offset = 0;
    if (sampleRow.length > GESTRAN_OS_EXPECTED_COLUMNS.length) {
      for (let shift = 0; shift <= Math.min(4, sampleRow.length - GESTRAN_OS_EXPECTED_COLUMNS.length); shift += 1) {
        const candidate = (sampleRow[7 + shift] || '').replace(/\s+/g, '');
        if (plateRegex.test(candidate)) {
          offset = shift;
          break;
        }
      }
    }
    headers = Array.from({ length: Math.max(sampleRow.length, GESTRAN_OS_EXPECTED_COLUMNS.length + offset) }, (_, colIdx) => {
      const mappedIdx = colIdx - offset;
      return mappedIdx >= 0 && mappedIdx < GESTRAN_OS_EXPECTED_COLUMNS.length
        ? GESTRAN_OS_EXPECTED_COLUMNS[mappedIdx]
        : `col_${colIdx}`;
    });
  }

  const rawObjects: Record<string, unknown>[] = dataRows.map((cells) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      const cleanHeader = String(header || `col_${idx}`).trim();
      if (cleanHeader) {
        obj[cleanHeader] = cells[idx] ?? '';
      }
    });
    return obj;
  });

  const records = parseSpreadsheetToOsRecords(rawObjects);
  return {
    rawRowCount: rawObjects.length,
    hasHeader,
    detectedColumns: Math.max(...matrix.slice(0, 10).map((r) => r.length), 0),
    records,
  };
}

interface FilterState {
  monthIdx: number | null;
  execution: ExecutionKind | null;
  supplier: string | null;
  vehicle: string | null;
  businessUnit: BusinessUnitKind | null;
  priority: PriorityKind | null;
  purpose: string | null;
  onlyDelayed: boolean;
  searchQuery: string;
}

type OsSortField = 'date' | 'osNumber' | 'plate' | 'cost' | 'delayDays' | 'servicesCount';

const EMPTY_FILTERS: FilterState = {
  monthIdx: null,
  execution: null,
  supplier: null,
  vehicle: null,
  businessUnit: null,
  priority: null,
  purpose: null,
  onlyDelayed: false,
  searchQuery: '',
};

function matchesOsSearchQuery(record: InteractiveOsRecord, rawQuery: string): boolean {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;
  const tokens = query.split(' ').filter(Boolean);
  const haystack = normalizeSearchText(
    [
      record.osNumber,
      record.emissaoOs,
      record.monthLabel,
      MONTH_FULL[record.monthIdx] ?? '',
      record.plate,
      record.businessUnit,
      record.execution,
      record.priority,
      record.purpose,
      record.supplier,
      record.summary,
    ].join(' ')
  );
  return tokens.every((token) => haystack.includes(token));
}

function applyFilters(
  records: InteractiveOsRecord[],
  filters: FilterState,
  omit?: keyof FilterState
): InteractiveOsRecord[] {
  return records.filter((r) => {
    if (omit !== 'monthIdx' && filters.monthIdx !== null && r.monthIdx !== filters.monthIdx) {
      return false;
    }
    if (omit !== 'execution' && filters.execution !== null && r.execution !== filters.execution) {
      return false;
    }
    if (omit !== 'supplier' && filters.supplier !== null && r.supplier !== filters.supplier) {
      return false;
    }
    if (omit !== 'vehicle' && filters.vehicle !== null && r.plate !== filters.vehicle) {
      return false;
    }
    if (
      omit !== 'businessUnit' &&
      filters.businessUnit !== null &&
      r.businessUnit !== filters.businessUnit
    ) {
      return false;
    }
    if (omit !== 'priority' && filters.priority !== null && r.priority !== filters.priority) {
      return false;
    }
    if (omit !== 'purpose' && filters.purpose !== null && r.purpose !== filters.purpose) {
      return false;
    }
    if (omit !== 'onlyDelayed' && filters.onlyDelayed && r.delayDays <= 0) {
      return false;
    }
    if (omit !== 'searchQuery' && filters.searchQuery.trim() && !matchesOsSearchQuery(r, filters.searchQuery)) {
      return false;
    }
    return true;
  });
}

interface ManutencoesSistemaFrotaViewProps {
  planos?: PlanoAcaoRecord[];
  vehicles?: Vehicle[];
  persistedImport?: CloudManutencaoCorretivaImport | null;
  onSaveImportedSheet?: (fileName: string, records: InteractiveOsRecord[]) => Promise<void>;
  onClearImportedSheet?: () => Promise<void>;
  firestoreError?: string | null;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

export const ManutencoesSistemaFrotaView: React.FC<ManutencoesSistemaFrotaViewProps> = ({
  planos = [],
  vehicles = [],
  persistedImport = null,
  onSaveImportedSheet,
  onClearImportedSheet,
  firestoreError = null,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [importedRecords, setImportedRecords] = useState<InteractiveOsRecord[] | null>(
    () => (persistedImport?.records?.length ? persistedImport.records : null)
  );
  const [importedFileName, setImportedFileName] = useState<string | null>(
    () => (persistedImport?.records?.length ? persistedImport.fileName || 'Planilha importada' : null)
  );
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [pasteMode, setPasteMode] = useState<'replace' | 'merge'>('replace');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [showOsDetailList, setShowOsDetailList] = useState(false);
  const [activeViewTab, setActiveViewTab] = useState<'dashboard' | 'pesquisa' | 'planos'>('dashboard');
  const [selectedOsRecord, setSelectedOsRecord] = useState<InteractiveOsRecord | null>(null);
  const [osSortField, setOsSortField] = useState<OsSortField>('date');
  const [osSortDir, setOsSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (persistedImport && Array.isArray(persistedImport.records) && persistedImport.records.length > 0) {
      setImportedRecords(persistedImport.records);
      setImportedFileName(persistedImport.fileName || 'Planilha importada');
    } else if (persistedImport === null) {
      setImportedRecords(null);
      setImportedFileName(null);
    }
  }, [persistedImport]);

  // Estado da aba Plano de Ações (padrão Gerador de Ações · RPS Frota)
  const [planVeiculo, setPlanVeiculo] = useState('');
  const [planTipoManutencao, setPlanTipoManutencao] =
    useState<TipoManutencaoPlano>('Corretiva');
  const [planDataInicio, setPlanDataInicio] = useState<string>(() => getTodayIsoDate());
  const [planDataTermino, setPlanDataTermino] = useState<string>('');
  const [planDescricao, setPlanDescricao] = useState('');
  const [planFotoEvidencia, setPlanFotoEvidencia] = useState('');
  const [planFotoNome, setPlanFotoNome] = useState('');

  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [aiPlanError, setAiPlanError] = useState<string | null>(null);
  const [draftPlano, setDraftPlano] = useState<PlanoAcaoDraft | null>(null);
  const [rowEvidences, setRowEvidences] = useState<
    Record<number, { dataUrl: string; fileName: string }>
  >({});
  const [savingDraftPlan, setSavingDraftPlan] = useState(false);

  const [planVeiculoSearch, setPlanVeiculoSearch] = useState('');
  const [planTipoFilter, setPlanTipoFilter] = useState<'Todos' | TipoManutencaoPlano>('Todos');
  const [planStatusFilter, setPlanStatusFilter] = useState<'Todos' | StatusPlanoGeral>('Todos');
  const [planViewMode, setPlanViewMode] = useState<'planos' | 'planilha'>('planilha');
  const [selectedPlanoRecord, setSelectedPlanoRecord] = useState<PlanoAcaoRecord | null>(null);
  const [updatingSavedPlan, setUpdatingSavedPlan] = useState(false);
  const [deletingSavedPlan, setDeletingSavedPlan] = useState(false);
  const [printingPlan, setPrintingPlan] = useState<PlanoAcaoDraft | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);
  const planFormSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!planFeedback) return;
    const timer = window.setTimeout(() => setPlanFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [planFeedback]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintingPlan(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const triggerPrintPlan = (plano: PlanoAcaoDraft) => {
    setPrintingPlan(plano);
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const sourceRecords = importedRecords ?? BASELINE_OS_RECORDS;

  const hasActiveFilters =
    filters.monthIdx !== null ||
    filters.execution !== null ||
    filters.supplier !== null ||
    filters.vehicle !== null ||
    filters.businessUnit !== null ||
    filters.priority !== null ||
    filters.purpose !== null ||
    filters.onlyDelayed ||
    filters.searchQuery.trim().length > 0;

  const activeRecords = useMemo(
    () => applyFilters(sourceRecords, filters),
    [sourceRecords, filters]
  );

  const uniqueSuppliers = useMemo(() => {
    const set = new Set<string>();
    sourceRecords.forEach((r) => {
      if (r.supplier) set.add(r.supplier);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [sourceRecords]);

  const uniquePlates = useMemo(() => {
    const set = new Set<string>();
    sourceRecords.forEach((r) => {
      if (r.plate) set.add(r.plate);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [sourceRecords]);

  const sortedActiveRecords = useMemo(() => {
    const list = [...activeRecords];
    const dir = osSortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (osSortField) {
        case 'date': {
          const diff = parseBrDateToTimestamp(a.emissaoOs) - parseBrDateToTimestamp(b.emissaoOs);
          return diff !== 0 ? diff * dir : a.osNumber.localeCompare(b.osNumber, 'pt-BR', { numeric: true }) * dir;
        }
        case 'osNumber':
          return a.osNumber.localeCompare(b.osNumber, 'pt-BR', { numeric: true }) * dir;
        case 'plate':
          return a.plate.localeCompare(b.plate, 'pt-BR') * dir;
        case 'cost':
          return (a.cost - b.cost) * dir;
        case 'delayDays':
          return (a.delayDays - b.delayDays) * dir;
        case 'servicesCount':
          return (a.servicesCount - b.servicesCount) * dir;
        default:
          return 0;
      }
    });
    return list;
  }, [activeRecords, osSortField, osSortDir]);

  const matchedVehicleForModal = useMemo(() => {
    if (!selectedOsRecord) return null;
    const normPlate = normalizeKey(selectedOsRecord.plate);
    return vehicles.find((v) => normalizeKey(v.plate) === normPlate) ?? null;
  }, [selectedOsRecord, vehicles]);

  const handleToggleOsSort = (field: OsSortField) => {
    if (osSortField === field) {
      setOsSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setOsSortField(field);
      setOsSortDir(field === 'osNumber' || field === 'plate' ? 'asc' : 'desc');
    }
  };

  const handleExportFilteredOsCsv = () => {
    const headers = [
      'Nº OS',
      'Emissão',
      'Mês',
      'Placa',
      'Unidade de Negócio',
      'Execução',
      'Prioridade',
      'Finalidade',
      'Fornecedor',
      'Qtd. Serviços',
      'Valor Total (R$)',
      'Dias em Atraso',
      'Resumo / Serviços',
    ];
    const rows = sortedActiveRecords.map((r) => [
      r.osNumber,
      r.emissaoOs,
      MONTH_FULL[r.monthIdx] ?? r.monthLabel,
      r.plate,
      r.businessUnit,
      r.execution,
      r.priority,
      r.purpose,
      r.supplier,
      r.servicesCount,
      r.cost.toFixed(2).replace('.', ','),
      r.delayDays,
      r.summary,
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(';'),
      ...rows.map((row) => row.map(escapeCsvCell).join(';')),
    ].join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pesquisa-os-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const monthSlots = useMemo(() => {
    if (!importedRecords) {
      return [0, 1, 2, 3, 4, 5, 6, 7];
    }
    const indices = sourceRecords.map((r) => r.monthIdx);
    const minM = indices.length > 0 ? Math.min(...indices) : 0;
    const maxM = indices.length > 0 ? Math.max(...indices) : 7;
    const list: number[] = [];
    for (let m = minM; m <= maxM; m += 1) list.push(m);
    return list;
  }, [importedRecords, sourceRecords]);

  // 1. Top KPI strip metrics
  const kpi = useMemo(() => {
    const totalOs = activeRecords.length;
    const executedServices = activeRecords.reduce((s, r) => s + r.servicesCount, 0);
    const totalCost = activeRecords.reduce((s, r) => s + r.cost, 0);
    const vehiclesCount = new Set(activeRecords.map((r) => r.plate)).size;
    const delayed = activeRecords.filter((r) => r.delayDays > 0);
    const delayedOsCount = delayed.length;
    const delayedOsPct = totalOs > 0 ? Math.round((delayedOsCount / totalOs) * 100) : 0;
    const avgDelayDays =
      delayedOsCount > 0
        ? Math.round(delayed.reduce((s, r) => s + r.delayDays, 0) / delayedOsCount)
        : 0;
    return {
      totalOs,
      executedServices,
      totalCost,
      vehiclesCount,
      delayedOsCount,
      delayedOsPct,
      avgDelayDays,
    };
  }, [activeRecords]);

  // 2. Monthly bars
  const monthlyStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'monthIdx');
    const items = monthSlots.map((mIdx) => {
      const subset = base.filter((r) => r.monthIdx === mIdx);
      return {
        monthIdx: mIdx,
        label: MONTH_ABBR[mIdx] || 'Mês',
        osCount: subset.length,
        cost: subset.reduce((s, r) => s + r.cost, 0),
      };
    });
    const maxOs = Math.max(...items.map((x) => x.osCount), 1);
    const maxCost = Math.max(...items.map((x) => x.cost), 1);
    return { items, maxOs, maxCost };
  }, [sourceRecords, filters, monthSlots]);

  // 3. Execution donut
  const executionStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'execution');
    const externalOs = base.filter((r) => r.execution === 'Externa').length;
    const internalOs = base.filter((r) => r.execution === 'Interna').length;
    const total = externalOs + internalOs;
    const safeTotal = Math.max(total, 1);
    const internalPct = total > 0 ? Math.round((internalOs / safeTotal) * 100) : 0;
    const externalPct = total > 0 ? 100 - internalPct : 0;
    const internalAngle = total > 0 ? (internalOs / safeTotal) * 360 : 0;
    const centerCount = filters.execution !== null ? activeRecords.length : total;
    return {
      externalOs,
      internalOs,
      total,
      centerCount,
      internalPct,
      externalPct,
      internalAngle,
    };
  }, [sourceRecords, filters, activeRecords.length]);

  // 4. Top 6 Suppliers
  const supplierStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'supplier');
    const map = new Map<string, number>();
    base.forEach((r) => {
      if (r.cost > 0 || filters.monthIdx !== null || filters.execution !== null) {
        map.set(r.supplier, (map.get(r.supplier) || 0) + r.cost);
      }
    });
    const items = Array.from(map.entries())
      .map(([name, cost]) => ({ name, cost }))
      .filter((x) => x.cost > 0)
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 6);
    const maxCost = Math.max(...items.map((i) => i.cost), 1);
    return { items, maxCost };
  }, [sourceRecords, filters]);

  // 5. Top 6 Vehicles
  const vehicleStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'vehicle');
    const map = new Map<string, number>();
    base.forEach((r) => {
      if (r.cost > 0) {
        map.set(r.plate, (map.get(r.plate) || 0) + r.cost);
      }
    });
    const items = Array.from(map.entries())
      .map(([name, cost]) => ({ name, cost }))
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 6);
    const maxCost = Math.max(...items.map((i) => i.cost), 1);
    return { items, maxCost };
  }, [sourceRecords, filters]);

  // 6. Business Units
  const businessUnitStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'businessUnit');
    const order: BusinessUnitKind[] = ['Entrega', 'Puxada', 'Vendas', 'Armazém'];
    const items = order.map((name) => ({
      name,
      count: base.filter((r) => r.businessUnit === name).length,
    }));
    const maxCount = Math.max(...items.map((i) => i.count), 1);
    return { items, maxCount };
  }, [sourceRecords, filters]);

  // 7. Priority profile
  const priorityStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'priority');
    const normal = base.filter((r) => r.priority === 'Normal').length;
    const alta = base.filter((r) => r.priority === 'Alta').length;
    const urgente = base.filter((r) => r.priority === 'Urgente').length;
    const total = Math.max(normal + alta + urgente, 1);
    const normalPct = (normal / total) * 100;
    const altaPct = (alta / total) * 100;
    const urgentePct = Math.max(0, 100 - normalPct - altaPct);
    return { normal, alta, urgente, total: normal + alta + urgente, normalPct, altaPct, urgentePct };
  }, [sourceRecords, filters]);

  // 8. Purpose (Finalidade da OS)
  const purposeStats = useMemo(() => {
    const base = applyFilters(sourceRecords, filters, 'purpose');
    const map = new Map<string, { count: number; cost: number }>();
    base.forEach((r) => {
      const prev = map.get(r.purpose) ?? { count: 0, cost: 0 };
      prev.count += 1;
      prev.cost += r.cost;
      map.set(r.purpose, prev);
    });
    const totalOs = base.length;
    const items = Array.from(map.entries())
      .map(([name, val]) => ({
        name,
        count: val.count,
        cost: val.cost,
        pct: totalOs > 0 ? Math.round((val.count / totalOs) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || b.cost - a.cost);
    const maxCount = Math.max(...items.map((i) => i.count), 1);
    return { items, maxCount, totalOs };
  }, [sourceRecords, filters]);

  // 9. Reincidências (Mesma Placa + Mesma Finalidade ≥ 2x) para sugestões no Plano de Ações
  const recurringReincidences = useMemo(() => {
    const pairMap = new Map<
      string,
      {
        plate: string;
        businessUnit: BusinessUnitKind;
        purpose: string;
        count: number;
        cost: number;
        months: Set<number>;
      }
    >();
    activeRecords.forEach((r) => {
      const key = `${r.plate}||${r.purpose}`;
      const entry = pairMap.get(key) ?? {
        plate: r.plate,
        businessUnit: r.businessUnit,
        purpose: r.purpose,
        count: 0,
        cost: 0,
        months: new Set<number>(),
      };
      entry.count += 1;
      entry.cost += r.cost;
      entry.months.add(r.monthIdx);
      pairMap.set(key, entry);
    });

    return Array.from(pairMap.values())
      .filter((item) => item.count >= 2)
      .map((item) => ({
        plate: item.plate,
        businessUnit: item.businessUnit,
        purpose: item.purpose,
        count: item.count,
        cost: item.cost,
        months: Array.from(item.months)
          .sort((a, b) => a - b)
          .map((m) => MONTH_ABBR[m] || 'Mês'),
      }))
      .sort((a, b) => b.count - a.count || b.cost - a.cost);
  }, [activeRecords]);

  // 10. Planos de Ação sincronizados com Firestore planos_acao (compartilhados com o Gerador de Ações)
  const scopedPlanos = useMemo(
    () =>
      planTipoFilter === 'Todos'
        ? planos
        : planos.filter((p) => p.tipoManutencao === planTipoFilter),
    [planos, planTipoFilter]
  );

  // 11. IC (Item de Controle) e IV (Item de Verificação) analisando as OS filtradas em tempo real
  const icIvAnalysis = useMemo(() => {
    const totalOs = activeRecords.length;
    const totalCost = activeRecords.reduce((s, r) => s + r.cost, 0);
    const executedServices = activeRecords.reduce((s, r) => s + r.servicesCount, 0);
    const onTimeOs = activeRecords.filter((r) => r.delayDays === 0).length;
    const delayedOsList = activeRecords.filter((r) => r.delayDays > 0);
    const delayedOs = delayedOsList.length;
    const avgDelayDays =
      delayedOs > 0
        ? Math.round(delayedOsList.reduce((s, r) => s + r.delayDays, 0) / delayedOs)
        : 0;
    const onTimePct = totalOs > 0 ? Math.round((onTimeOs / totalOs) * 100) : 0;

    const avgCostPerOs = totalOs > 0 ? totalCost / totalOs : 0;
    const avgServicesPerOs = totalOs > 0 ? executedServices / totalOs : 0;

    const distinctVehicles = new Set(activeRecords.map((r) => r.plate)).size;
    const avgCostPerVehicle = distinctVehicles > 0 ? totalCost / distinctVehicles : 0;
    const avgOsPerVehicle = distinctVehicles > 0 ? totalOs / distinctVehicles : 0;

    const reincidentOsCount = recurringReincidences.reduce((s, r) => s + r.count, 0);
    const reincidentCost = recurringReincidences.reduce((s, r) => s + r.cost, 0);
    const nonReincidentPct =
      totalOs > 0 ? Math.max(0, Math.round(((totalOs - reincidentOsCount) / totalOs) * 100)) : 0;

    // IV (Itens de Verificação — análise operacional das OS)
    const billedOsCount = activeRecords.filter((r) => r.cost > 0).length;
    const zeroCostOsCount = totalOs - billedOsCount;
    const billedOsPct = totalOs > 0 ? Math.round((billedOsCount / totalOs) * 100) : 0;

    const delayedExternalCount = delayedOsList.filter((r) => r.execution === 'Externa').length;
    const delayedInternalCount = delayedOs - delayedExternalCount;
    const delayedExternalPct =
      delayedOs > 0 ? Math.round((delayedExternalCount / delayedOs) * 100) : 0;
    const maxDelayDays =
      delayedOs > 0 ? Math.max(...delayedOsList.map((r) => r.delayDays)) : 0;

    const supplierMap = new Map<string, { count: number; cost: number }>();
    const vehicleMap = new Map<string, { count: number; cost: number }>();
    activeRecords.forEach((r) => {
      const sEntry = supplierMap.get(r.supplier) ?? { count: 0, cost: 0 };
      sEntry.count += 1;
      sEntry.cost += r.cost;
      supplierMap.set(r.supplier, sEntry);

      const vEntry = vehicleMap.get(r.plate) ?? { count: 0, cost: 0 };
      vEntry.count += 1;
      vEntry.cost += r.cost;
      vehicleMap.set(r.plate, vEntry);
    });

    const sortedSuppliers = Array.from(supplierMap.entries()).sort(
      (a, b) => b[1].cost - a[1].cost || b[1].count - a[1].count
    );
    const topSupplierEntry = sortedSuppliers[0];
    const distinctSuppliers = supplierMap.size;
    const topSupplierName = topSupplierEntry ? topSupplierEntry[0] : null;
    const topSupplierOs = topSupplierEntry ? topSupplierEntry[1].count : 0;
    const topSupplierCost = topSupplierEntry ? topSupplierEntry[1].cost : 0;
    const topSupplierCostPct =
      totalCost > 0 && topSupplierEntry
        ? Math.round((topSupplierEntry[1].cost / totalCost) * 100)
        : 0;
    const midSuppliersCost = sortedSuppliers
      .slice(1, 4)
      .reduce((s, [, v]) => s + v.cost, 0);
    const otherSuppliersCost = Math.max(0, totalCost - topSupplierCost - midSuppliersCost);

    const multiServiceList = activeRecords.filter((r) => r.servicesCount >= 2);
    const singleServiceList = activeRecords.filter((r) => r.servicesCount < 2);
    const multiServiceCount = multiServiceList.length;
    const multiServicePct = totalOs > 0 ? Math.round((multiServiceCount / totalOs) * 100) : 0;
    const multiServiceAvgCost =
      multiServiceCount > 0
        ? multiServiceList.reduce((s, r) => s + r.cost, 0) / multiServiceCount
        : 0;
    const singleServiceAvgCost =
      singleServiceList.length > 0
        ? singleServiceList.reduce((s, r) => s + r.cost, 0) / singleServiceList.length
        : 0;

    // Chart datasets for IC & IV
    const monthlyAvgCost = monthSlots.map((mIdx) => {
      const subset = activeRecords.filter((r) => r.monthIdx === mIdx);
      const count = subset.length;
      const cost = subset.reduce((s, r) => s + r.cost, 0);
      const billed = subset.filter((r) => r.cost > 0).length;
      const unbilled = count - billed;
      return {
        monthIdx: mIdx,
        label: MONTH_ABBR[mIdx] || 'Mês',
        count,
        cost,
        avgCost: count > 0 ? cost / count : 0,
        billed,
        unbilled,
      };
    });
    const maxMonthlyAvgCost = Math.max(...monthlyAvgCost.map((m) => m.avgCost), 1);
    const maxMonthlyOs = Math.max(...monthlyAvgCost.map((m) => m.count), 1);

    const topVehiclesIc = Array.from(vehicleMap.entries())
      .map(([plate, v]) => ({ plate, count: v.count, cost: v.cost }))
      .sort((a, b) => b.cost - a.cost || b.count - a.count)
      .slice(0, 4);
    const maxTopVehicleCost = Math.max(...topVehiclesIc.map((v) => v.cost), 1);

    const delayBuckets = [
      { key: '1-7d', label: '1–7d', min: 1, max: 7 },
      { key: '8-15d', label: '8–15d', min: 8, max: 15 },
      { key: '16-30d', label: '16–30d', min: 16, max: 30 },
      { key: '30d+', label: '>30d', min: 31, max: Infinity },
    ].map((b) => {
      const subset = delayedOsList.filter((r) => r.delayDays >= b.min && r.delayDays <= b.max);
      const ext = subset.filter((r) => r.execution === 'Externa').length;
      const int = subset.length - ext;
      return { key: b.key, label: b.label, ext, int, total: subset.length };
    });
    const maxDelayBucket = Math.max(...delayBuckets.map((b) => b.total), 1);

    const complexityBuckets = [
      {
        label: '1 serv.',
        subset: activeRecords.filter((r) => r.servicesCount <= 1),
      },
      {
        label: '2 serv.',
        subset: activeRecords.filter((r) => r.servicesCount === 2),
      },
      {
        label: '3+ serv.',
        subset: activeRecords.filter((r) => r.servicesCount >= 3),
      },
    ].map((b) => {
      const count = b.subset.length;
      const cost = b.subset.reduce((s, r) => s + r.cost, 0);
      return {
        label: b.label,
        count,
        avgCost: count > 0 ? cost / count : 0,
        pct: totalOs > 0 ? Math.round((count / totalOs) * 100) : 0,
      };
    });
    const maxComplexityCount = Math.max(...complexityBuckets.map((b) => b.count), 1);

    return {
      totalOs,
      totalCost,
      executedServices,
      distinctVehicles,
      onTimeOs,
      delayedOs,
      avgDelayDays,
      onTimePct,
      avgCostPerOs,
      avgServicesPerOs,
      avgCostPerVehicle,
      avgOsPerVehicle,
      reincidentOsCount,
      reincidentPairsCount: recurringReincidences.length,
      reincidentCost,
      nonReincidentPct,
      billedOsCount,
      zeroCostOsCount,
      billedOsPct,
      delayedExternalCount,
      delayedInternalCount,
      delayedExternalPct,
      maxDelayDays,
      distinctSuppliers,
      topSupplierName,
      topSupplierOs,
      topSupplierCost,
      topSupplierCostPct,
      midSuppliersCost,
      otherSuppliersCost,
      multiServiceCount,
      multiServicePct,
      multiServiceAvgCost,
      singleServiceAvgCost,
      monthlyAvgCost,
      maxMonthlyAvgCost,
      maxMonthlyOs,
      topVehiclesIc,
      maxTopVehicleCost,
      delayBuckets,
      maxDelayBucket,
      complexityBuckets,
      maxComplexityCount,
    };
  }, [activeRecords, recurringReincidences, monthSlots]);

  const planMetrics = useMemo(() => {
    let emAndamento = 0;
    let concluidos = 0;
    let atrasados = 0;
    let totalAcoes = 0;

    planos.forEach((p) => {
      totalAcoes += p.acoes.length;
      const st = computePlanoStatus(p);
      if (st === 'Atrasado') atrasados += 1;
      else if (st === 'Concluído') concluidos += 1;
      else emAndamento += 1;
    });

    const platesWithPlan = new Set(
      planos.map((p) => p.veiculo.trim().toUpperCase()).filter(Boolean)
    );
    const pendingReincidences = recurringReincidences
      .filter((r) => !platesWithPlan.has(r.plate.trim().toUpperCase()))
      .slice(0, 6);

    const searchLower = planVeiculoSearch.trim().toLowerCase();
    const filteredPlanos = scopedPlanos.filter((p) => {
      const st = computePlanoStatus(p);
      if (planStatusFilter !== 'Todos' && st !== planStatusFilter) return false;
      if (!searchLower) return true;
      return (
        p.veiculo.toLowerCase().includes(searchLower) ||
        p.titulo.toLowerCase().includes(searchLower)
      );
    });

    return {
      total: planos.length,
      totalAcoes,
      emAndamento,
      concluidos,
      atrasados,
      concluidosPct:
        planos.length > 0 ? Math.round((concluidos / planos.length) * 100) : 0,
      pendingReincidences,
      platesWithPlanCount: platesWithPlan.size,
      filteredPlanos,
    };
  }, [planos, scopedPlanos, recurringReincidences, planVeiculoSearch, planStatusFilter]);

  const prefillPlanFromReincidence = (prefill: {
    plate: string;
    purpose: string;
    count: number;
    cost: number;
    months: string[];
  }) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setActiveViewTab('planos');
    setPlanVeiculo(prefill.plate);
    setPlanTipoManutencao('Corretiva');
    setPlanDataInicio(getTodayIsoDate());
    setPlanDataTermino('');
    setPlanDescricao(
      `Reincidência de ${prefill.count} OS em "${prefill.purpose}" (${prefill.months.join(', ')}), custo acumulado de ${formatCurrencyFull(prefill.cost)} no veículo ${prefill.plate}. Diagnosticar causa raiz e executar reparo definitivo.`
    );
    setAiPlanError(null);
    setPlanError(null);
    setPlanFeedback(
      `Dados da reincidência de ${prefill.plate} preenchidos no gerador abaixo. Anexe a foto de evidência e gere o plano.`
    );
    window.setTimeout(() => {
      planFormSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleGeneratePlanWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setAiPlanError(null);
    setPlanError(null);
    setPlanFeedback(null);

    if (!planVeiculo.trim()) {
      setAiPlanError('Informe o veículo ou equipamento antes de gerar o plano.');
      return;
    }
    if (!planDataInicio) {
      setAiPlanError('Informe a data de início do serviço.');
      return;
    }
    if (planDataTermino && planDataTermino < planDataInicio) {
      setAiPlanError('A data de término não pode ser anterior à data de início.');
      return;
    }
    if (planDescricao.trim().length < 5) {
      setAiPlanError('Descreva o serviço realizado com um pouco mais de detalhe.');
      return;
    }
    if (!planFotoEvidencia || !planFotoEvidencia.trim().startsWith('data:image/')) {
      setAiPlanError('Anexe uma foto de evidência obrigatória para gerar o plano de ação.');
      return;
    }

    if (draftPlano && draftPlano.acoes.length >= 25) {
      setAiPlanError(
        'Limite de 25 ações na lista atual atingido. Salve este plano antes de adicionar novas ações.'
      );
      return;
    }

    setGeneratingPlan(true);
    try {
      const generated = await gerarPlanoAcaoComIA({
        veiculo: planVeiculo.trim(),
        tipoManutencao: planTipoManutencao,
        dataInicio: planDataInicio,
        dataTermino: planDataTermino,
        descricao: planDescricao.trim(),
      });

      const novaAcao = generated.acoes[0];
      if (draftPlano && novaAcao) {
        const nextIdx = draftPlano.acoes.length;
        setDraftPlano({
          ...draftPlano,
          acoes: [...draftPlano.acoes, novaAcao],
          fotoEvidencia: planFotoEvidencia,
          fotoNome: planFotoNome,
        });
        setRowEvidences((prev) => ({
          ...prev,
          [nextIdx]: { dataUrl: planFotoEvidencia, fileName: planFotoNome },
        }));
        setPlanFeedback(
          `Nova ação adicionada abaixo da lista (${nextIdx + 1} ações no total).`
        );
      } else {
        setDraftPlano({
          ...generated,
          veiculo: planVeiculo.trim(),
          tipoManutencao: planTipoManutencao,
          dataInicio: planDataInicio,
          dataTermino: planDataTermino,
          descricaoServico: planDescricao.trim(),
          fotoEvidencia: planFotoEvidencia,
          fotoNome: planFotoNome,
        });
        setRowEvidences({ 0: { dataUrl: planFotoEvidencia, fileName: planFotoNome } });
        setPlanFeedback('Ação gerada na planilha RPS Frota.');
      }
      setPlanDescricao('');
    } catch (err) {
      setAiPlanError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o plano de ação com a IA.'
      );
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleStartManualPlan = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setAiPlanError(null);
    setPlanError(null);
    setPlanFeedback(null);

    if (!planVeiculo.trim()) {
      setAiPlanError('Informe o veículo ou equipamento antes de iniciar o plano.');
      return;
    }
    if (!planDataInicio) {
      setAiPlanError('Informe a data de início do serviço.');
      return;
    }
    if (planDataTermino && planDataTermino < planDataInicio) {
      setAiPlanError('A data de término não pode ser anterior à data de início.');
      return;
    }
    if (planDescricao.trim().length < 5) {
      setAiPlanError('Descreva o serviço realizado com um pouco mais de detalhe.');
      return;
    }
    if (!planFotoEvidencia || !planFotoEvidencia.trim().startsWith('data:image/')) {
      setAiPlanError('Anexe uma foto de evidência obrigatória para iniciar o plano de ação.');
      return;
    }

    if (draftPlano && draftPlano.acoes.length >= 25) {
      setAiPlanError(
        'Limite de 25 ações na lista atual atingido. Salve este plano antes de adicionar novas ações.'
      );
      return;
    }

    const novaAcao = {
      o_que: `${planDescricao.trim()} (${planVeiculo.trim()})`,
      por_que: 'Disponibilidade de Frota / MTTR',
      como: 'Execução registrada na RPS FROTA em Guarabira.',
      responsavel: 'Mecânico de Frota',
      onde: PLANO_ONDE_FIXO,
      inicio: planDataInicio,
      termino: planDataTermino,
      custo: 'a definir',
      status: (planDataTermino ? 'Concluída' : 'Em andamento') as 'Concluída' | 'Em andamento',
    };

    if (draftPlano) {
      const nextIdx = draftPlano.acoes.length;
      setDraftPlano({
        ...draftPlano,
        acoes: [...draftPlano.acoes, novaAcao],
        fotoEvidencia: planFotoEvidencia,
        fotoNome: planFotoNome,
      });
      setRowEvidences((prev) => ({
        ...prev,
        [nextIdx]: { dataUrl: planFotoEvidencia, fileName: planFotoNome },
      }));
      setPlanFeedback(
        `Nova ação adicionada abaixo da lista (${nextIdx + 1} ações no total).`
      );
    } else {
      setDraftPlano({
        veiculo: planVeiculo.trim(),
        tipoManutencao: planTipoManutencao,
        dataInicio: planDataInicio,
        dataTermino: planDataTermino,
        descricaoServico: planDescricao.trim(),
        titulo: `Plano de Ação (${planTipoManutencao}) - ${planVeiculo.trim()}`,
        problema: planDescricao.trim(),
        causa_raiz: 'A preencher',
        acoes: [novaAcao],
        acao_preventiva: 'A preencher',
        indicador_acompanhamento: 'Disponibilidade de Frota / MTTR',
        resultado_esperado: 'Garantir disponibilidade e confiabilidade do ativo.',
        fotoEvidencia: planFotoEvidencia,
        fotoNome: planFotoNome,
      });
      setRowEvidences({ 0: { dataUrl: planFotoEvidencia, fileName: planFotoNome } });
      setPlanFeedback('Ação adicionada à planilha RPS Frota.');
    }
    setPlanDescricao('');
  };

  const handleSaveDraftPlan = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draftPlano) return;
    if (
      !draftPlano.fotoEvidencia ||
      !draftPlano.fotoEvidencia.trim().startsWith('data:image/')
    ) {
      setPlanError('A foto de evidência é obrigatória para salvar o plano de ação.');
      return;
    }
    setPlanError(null);
    setSavingDraftPlan(true);
    try {
      await savePlanoAcaoInFirestore(draftPlano);
      setDraftPlano(null);
      setRowEvidences({});
      setPlanVeiculo('');
      setPlanDataTermino('');
      setPlanDescricao('');
      setPlanFotoEvidencia('');
      setPlanFotoNome('');
      setPlanFeedback(
        'Plano de ação salvo e sincronizado com o Gerador de Ações (Plano de Ação).'
      );
    } catch (err) {
      setPlanError(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar o plano de ação no Firestore.'
      );
    } finally {
      setSavingDraftPlan(false);
    }
  };

  const handleUpdateSavedPlan = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!selectedPlanoRecord) return;
    setUpdatingSavedPlan(true);
    setPlanError(null);
    try {
      await updatePlanoAcaoInFirestore(selectedPlanoRecord.id, selectedPlanoRecord);
      setSelectedPlanoRecord(null);
      setPlanFeedback('Plano de ação atualizado com sucesso.');
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : 'Erro ao atualizar plano de ação.'
      );
    } finally {
      setUpdatingSavedPlan(false);
    }
  };

  const handleDeleteSavedPlan = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!selectedPlanoRecord) return;
    setDeletingSavedPlan(true);
    setPlanError(null);
    try {
      await deletePlanoAcaoInFirestore(selectedPlanoRecord.id);
      setSelectedPlanoRecord(null);
      setPlanFeedback('Plano de ação excluído com sucesso.');
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : 'Erro ao excluir plano de ação.'
      );
    } finally {
      setDeletingSavedPlan(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) {
      e.target.value = '';
      onReadOnlyBlocked?.();
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportError(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) {
        throw new Error('Planilha vazia.');
      }

      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
        raw: true,
      });

      if (rawRows.length === 0) {
        throw new Error('Nenhum registro encontrado na planilha.');
      }

      const parsedOs = parseSpreadsheetToOsRecords(rawRows);
      if (onSaveImportedSheet) {
        await onSaveImportedSheet(file.name, parsedOs);
      }
      setImportedRecords(parsedOs);
      setImportedFileName(file.name);
      setFilters(EMPTY_FILTERS);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler ou gravar a planilha no banco de dados. Verifique o formato (.xlsx, .xls ou .csv).'
      );
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const pastePreview = useMemo(
    () => parsePastedOsText(pasteRawText),
    [pasteRawText]
  );

  const handleConfirmPasteImport = async () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (pastePreview.records.length === 0) {
      setPasteError(
        'Cole ao menos uma linha válida copiada da planilha (Ctrl+C / Ctrl+V) para importar.'
      );
      return;
    }

    setImporting(true);
    setPasteError(null);
    setImportError(null);

    try {
      let nextRecords: InteractiveOsRecord[];
      if (pasteMode === 'merge') {
        const base = importedRecords ?? BASELINE_OS_RECORDS;
        const byOs = new Map<string, InteractiveOsRecord>();
        const mergeKey = (r: InteractiveOsRecord) =>
          `${r.osNumber}::${r.plate && r.plate !== 'SEM PLACA' ? r.plate : ''}`;
        base.forEach((r) => byOs.set(mergeKey(r), r));
        pastePreview.records.forEach((r) => byOs.set(mergeKey(r), r));
        nextRecords = Array.from(byOs.values()).map((r, idx) => ({
          ...r,
          id: `imp-os-${idx + 1}`,
        }));
      } else {
        nextRecords = pastePreview.records;
      }

      const todayLabel = new Date().toLocaleDateString('pt-BR');
      const label =
        pasteMode === 'merge'
          ? `Colagem Ctrl+V (mesclada em ${todayLabel})`
          : `Colagem Ctrl+V (${todayLabel})`;

      if (onSaveImportedSheet) {
        await onSaveImportedSheet(label, nextRecords);
      }
      setImportedRecords(nextRecords);
      setImportedFileName(label);
      setFilters(EMPTY_FILTERS);
      setPasteModalOpen(false);
      setPasteRawText('');
    } catch (err) {
      setPasteError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar os dados colados no banco de dados.'
      );
    } finally {
      setImporting(false);
    }
  };

  const toggleMonth = (mIdx: number) =>
    setFilters((prev) => ({
      ...prev,
      monthIdx: prev.monthIdx === mIdx ? null : mIdx,
    }));

  const toggleExecution = (exec: ExecutionKind) =>
    setFilters((prev) => ({
      ...prev,
      execution: prev.execution === exec ? null : exec,
    }));

  const toggleSupplier = (name: string) =>
    setFilters((prev) => ({
      ...prev,
      supplier: prev.supplier === name ? null : name,
    }));

  const toggleVehicle = (plate: string) =>
    setFilters((prev) => ({
      ...prev,
      vehicle: prev.vehicle === plate ? null : plate,
    }));

  const toggleBusinessUnit = (unit: BusinessUnitKind) =>
    setFilters((prev) => ({
      ...prev,
      businessUnit: prev.businessUnit === unit ? null : unit,
    }));

  const togglePriority = (prio: PriorityKind) =>
    setFilters((prev) => ({
      ...prev,
      priority: prev.priority === prio ? null : prio,
    }));

  const togglePurpose = (purpose: string) =>
    setFilters((prev) => ({
      ...prev,
      purpose: prev.purpose === purpose ? null : purpose,
    }));

  const internalMidPos = polarToCartesian(110, 110, 68, executionStats.internalAngle / 2);
  const externalMidPos = polarToCartesian(
    110,
    110,
    68,
    executionStats.internalAngle + (360 - executionStats.internalAngle) / 2
  );

  const subtitle = importedFileName
    ? `Distribuidora de Bebidas Pau Brasil Brejo · ${importedFileName}`
    : filters.monthIdx !== null
      ? `Distribuidora de Bebidas Pau Brasil Brejo · ${MONTH_FULL[filters.monthIdx]} de 2026`
      : 'Distribuidora de Bebidas Pau Brasil Brejo · Janeiro a Agosto de 2026';

  const sourceNote = importedFileName
    ? `Fonte: ${importedFileName} · OS e serviços deduplicados; custo = soma de "Valor Total" dos serviços.`
    : 'Fonte: Manutenção_corretiva_Janeiro_a_Agosto.xlsx · OS e serviços deduplicados; custo = soma de "Valor Total" dos serviços (ago/26 sem despesas lançadas).';

  return (
    <>
      <div className="space-y-4 pb-4 no-print">
      {/* Platform Header Card */}
      <section className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#012499]">
              2.1.2.3 — Manutenção Corretiva da Frota e ações tomadas
            </h2>
            <p className="text-xs text-black mt-0.5">
              {subtitle} · Clique em qualquer gráfico ou cartão para filtrar dinamicamente
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => setFilters(EMPTY_FILTERS)}
                className="h-9 px-3 rounded-xl border border-blue-200 bg-blue-50 text-[#0231cc] hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                <span>Limpar</span>
              </button>
            )}

            {importedRecords && (
              <button
                type="button"
                disabled={importing}
                onClick={async () => {
                  if (readOnly) {
                    onReadOnlyBlocked?.();
                    return;
                  }
                  setImporting(true);
                  setImportError(null);
                  try {
                    if (onClearImportedSheet) {
                      await onClearImportedSheet();
                    }
                    setImportedRecords(null);
                    setImportedFileName(null);
                    setFilters(EMPTY_FILTERS);
                  } catch (err) {
                    setImportError(
                      err instanceof Error
                        ? err.message
                        : 'Não foi possível restaurar os dados padrão no banco de dados.'
                    );
                  } finally {
                    setImporting(false);
                  }
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#2455F5]" />
                <span>Jan–Ago/2026</span>
              </button>
            )}

            {!readOnly && (
              <>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => {
                    setPasteError(null);
                    setPasteModalOpen(true);
                  }}
                  className="h-9 px-3.5 rounded-xl border border-[#0231cc]/30 bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[#012499] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Colar Dados (Ctrl+V)</span>
                </button>

                <label className="h-9 px-4 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{importing ? 'Importando...' : 'Importar Planilha (.xlsx)'}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {/* Sub-Tab Switcher: Dashboard Principal, Pesquisa de OS & Plano de Ações */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <nav
            aria-label="Abas de Manutenção Corretiva"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EAF1FA] border border-[#D6E2F2]"
          >
            <button
              type="button"
              onClick={() => setActiveViewTab('dashboard')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeViewTab === 'dashboard'
                  ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white shadow-sm'
                  : 'text-[#012499] hover:bg-white/80'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>DASHBOARD PRINCIPAL</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveViewTab('pesquisa')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeViewTab === 'pesquisa'
                  ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white shadow-sm'
                  : 'text-[#012499] hover:bg-white/80'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>PESQUISA DE OS</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular ${
                  activeViewTab === 'pesquisa'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#0231cc] border border-blue-200/80'
                }`}
              >
                {hasActiveFilters ? activeRecords.length : sourceRecords.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveViewTab('planos')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeViewTab === 'planos'
                  ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white shadow-sm'
                  : 'text-[#012499] hover:bg-white/80'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>PLANO DE AÇÕES</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular ${
                  activeViewTab === 'planos'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-[#0231cc] border border-blue-200/80'
                }`}
              >
                {planMetrics.total}
              </span>
            </button>
          </nav>

          {activeViewTab === 'dashboard' && (
            <div className="relative w-full sm:w-80 lg:w-96">
              <Search className="w-3.5 h-3.5 text-[#0231cc]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => {
                  const next = e.target.value;
                  setFilters((p) => ({ ...p, searchQuery: next }));
                  if (next.trim()) setShowOsDetailList(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filters.searchQuery.trim()) {
                    setActiveViewTab('pesquisa');
                  }
                }}
                placeholder="Pesquisar OS (nº, placa, fornecedor, serviço)..."
                aria-label="Pesquisar Ordem de Serviço"
                className="w-full h-9 pl-8 pr-20 rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] text-xs font-medium text-[#0b1f3b] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25 focus:border-[#0231cc] focus:bg-white transition-colors"
              />
              {filters.searchQuery && (
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveViewTab('pesquisa')}
                    title="Abrir resultados na aba Pesquisa de OS"
                    className="px-2 py-1 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Ver ({activeRecords.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, searchQuery: '' }))}
                    aria-label="Limpar pesquisa de OS"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {activeViewTab === 'planos' && (
            <span className="text-xs font-medium text-black">
              Tratativas corretivas conectadas às reincidências de frota
            </span>
          )}
        </div>

        {/* Active Cross-Filter Chips */}
        {hasActiveFilters && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">
              Filtros ativos ({activeRecords.length} de {sourceRecords.length} OS):
            </span>

            {filters.monthIdx !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, monthIdx: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Mês: {MONTH_FULL[filters.monthIdx]} ×
              </button>
            )}

            {filters.execution !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, execution: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Execução: {filters.execution} ×
              </button>
            )}

            {filters.supplier !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, supplier: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Fornecedor: {filters.supplier} ×
              </button>
            )}

            {filters.vehicle !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, vehicle: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Veículo: {filters.vehicle} ×
              </button>
            )}

            {filters.businessUnit !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, businessUnit: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Unidade: {filters.businessUnit} ×
              </button>
            )}

            {filters.priority !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, priority: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Prioridade: {filters.priority} ×
              </button>
            )}

            {filters.purpose !== null && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, purpose: null }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Finalidade: {filters.purpose} ×
              </button>
            )}

            {filters.onlyDelayed && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, onlyDelayed: false }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Apenas OS com atraso ×
              </button>
            )}

            {filters.searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setFilters((p) => ({ ...p, searchQuery: '' }))}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Pesquisa: "{filters.searchQuery.trim()}" ×
              </button>
            )}
          </div>
        )}

        {importError && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-xs font-semibold text-[#012499] flex items-center justify-between gap-2">
            <span>{importError}</span>
            <button
              type="button"
              onClick={() => setImportError(null)}
              className="text-[#2455F5] hover:text-[#012499] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {activeViewTab === 'planos' ? (
        <>
          {/* PLANO DE AÇÕES: 4 Executive Blue Gradient KPIs */}
          <section
            aria-label="Indicadores do plano de ações"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <button
              type="button"
              onClick={() => setPlanStatusFilter('Todos')}
              className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                planStatusFilter === 'Todos'
                  ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]'
                  : 'border-[#2956E0]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Total de Planos
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <ClipboardList className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {planMetrics.total}
              </div>
              <div className="text-[11px] font-medium text-blue-100/85">
                {planMetrics.totalAcoes} {planMetrics.totalAcoes === 1 ? 'ação registrada' : 'ações registradas'}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setPlanStatusFilter((prev) => (prev === 'Em andamento' ? 'Todos' : 'Em andamento'))
              }
              className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                planStatusFilter === 'Em andamento'
                  ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]'
                  : 'border-[#2956E0]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Em Andamento
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <Wrench className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {planMetrics.emAndamento}
              </div>
              <div className="text-[11px] font-medium text-blue-100/85">
                tratativas em execução
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setPlanStatusFilter((prev) => (prev === 'Concluído' ? 'Todos' : 'Concluído'))
              }
              className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                planStatusFilter === 'Concluído'
                  ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]'
                  : 'border-[#2956E0]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Concluídos
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {planMetrics.concluidos}{' '}
                <span className="text-sm font-bold text-sky-200">({planMetrics.concluidosPct}%)</span>
              </div>
              <div className="text-[11px] font-medium text-blue-100/85">
                planos encerrados com sucesso
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setPlanStatusFilter((prev) => (prev === 'Atrasado' ? 'Todos' : 'Atrasado'))
              }
              className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                planStatusFilter === 'Atrasado'
                  ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]'
                  : 'border-[#2956E0]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Em Atraso
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {planMetrics.atrasados}
              </div>
              <div className="text-[11px] font-medium text-blue-100/85">
                {planMetrics.pendingReincidences.length > 0
                  ? `${planMetrics.pendingReincidences.length}+ reincidências sem plano`
                  : 'prazo vencido na tratativa'}
              </div>
            </button>
          </section>

          {(firestoreError || planError) && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{planError || firestoreError}</span>
            </div>
          )}

          {planFeedback && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{planFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setPlanFeedback(null)}
                className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Recurring Vehicles/Purposes Suggested for Action Plan */}
          {planMetrics.pendingReincidences.length > 0 && (
            <section
              aria-label="Reincidências recorrentes sem plano de ação"
              className="bg-white rounded-2xl border border-blue-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    REINCIDÊNCIAS RECORRENTES SEM PLANO DE AÇÃO
                  </h3>
                  <p className="text-[11px] font-medium text-black mt-0.5">
                    Placas e finalidades recorrentes identificadas no dashboard que ainda não possuem tratativa registrada
                  </p>
                </div>
                <span className="text-[11px] font-bold font-mono-tabular text-[#0231cc] bg-[#EEF4FC] px-2.5 py-1 rounded-lg">
                  {planMetrics.pendingReincidences.length} sugestões prioritárias
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {planMetrics.pendingReincidences.map((item) => (
                  <div
                    key={`${item.plate}-${item.purpose}`}
                    className="rounded-xl border border-slate-200 bg-[#F8FAFD] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-xs font-extrabold text-[#012499]">
                          {item.plate}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#0231cc] text-white font-mono-tabular text-[10px] font-bold">
                          {item.count}x
                        </span>
                        <span className="text-[11px] font-medium text-black truncate">
                          {item.businessUnit}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#0231cc] truncate mt-0.5">
                        {item.purpose}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-black">
                        {formatCurrencyRounded(item.cost)} · {item.months.join(', ')}
                      </div>
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          prefillPlanFromReincidence({
                            plate: item.plate,
                            purpose: item.purpose,
                            count: item.count,
                            cost: item.cost,
                            months: item.months,
                          })
                        }
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Criar Plano</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Formulário padrão Gerador de Ações · RPS Frota */}
          <div ref={planFormSectionRef}>
            <FormularioPlano
              veiculo={planVeiculo}
              tipoManutencao={planTipoManutencao}
              dataInicio={planDataInicio}
              dataTermino={planDataTermino}
              descricao={planDescricao}
              fotoEvidencia={planFotoEvidencia}
              fotoNome={planFotoNome}
              vehicles={vehicles}
              generating={generatingPlan}
              errorMessage={aiPlanError}
              onChangeVeiculo={setPlanVeiculo}
              onChangeTipo={setPlanTipoManutencao}
              onChangeDataInicio={setPlanDataInicio}
              onChangeDataTermino={setPlanDataTermino}
              onChangeDescricao={setPlanDescricao}
              onChangeFoto={(dataUrl, name) => {
                setPlanFotoEvidencia(dataUrl);
                setPlanFotoNome(name);
                if (dataUrl) setAiPlanError(null);
              }}
              onSubmit={handleGeneratePlanWithAi}
              onManualCreate={handleStartManualPlan}
              readOnly={readOnly}
            />
          </div>

          {/* Prévia Editável do Rascunho antes de salvar */}
          {draftPlano && (
            <CardPlano
              plano={draftPlano}
              mode="draft"
              saving={savingDraftPlan}
              readOnly={readOnly}
              rowEvidences={rowEvidences}
              onRowEvidenceChange={(idx, dataUrl, fileName) =>
                setRowEvidences((prev) => ({
                  ...prev,
                  [idx]: { dataUrl, fileName },
                }))
              }
              onRemoveActionRow={(removedIdx) => {
                setRowEvidences((prev) => {
                  const next: Record<number, { dataUrl: string; fileName: string }> = {};
                  Object.entries(prev).forEach(([key, val]) => {
                    const num = Number(key);
                    if (num < removedIdx) next[num] = val;
                    else if (num > removedIdx) next[num - 1] = val;
                  });
                  return next;
                });
              }}
              onChange={(next) => {
                setDraftPlano(next);
                if (next.fotoEvidencia) setPlanError(null);
              }}
              onSave={handleSaveDraftPlan}
              onPrint={() => triggerPrintPlan(draftPlano)}
              onDiscardOrClose={() => {
                setDraftPlano(null);
                setRowEvidences({});
                setPlanError(null);
              }}
            />
          )}

          {/* Planos de Ação Salvos — Modelo exato do Gerador de Ações */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                  Planos de Ação Salvos ({planMetrics.filteredPlanos.length} de {planos.length})
                </h2>
                <p className="text-xs text-black">
                  Sincronizado em tempo real com o Gerador de Ações (Plano de Ação). Clique em qualquer linha para visualizar, editar, concluir ações ou imprimir em PDF.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPlanViewMode('planilha')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    planViewMode === 'planilha'
                      ? 'bg-white text-[#0231cc] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Visão Planilha
                </button>
                <button
                  type="button"
                  onClick={() => setPlanViewMode('planos')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    planViewMode === 'planos'
                      ? 'bg-white text-[#0231cc] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Por Plano
                </button>
              </div>
            </div>

            <Filtros
              veiculoSearch={planVeiculoSearch}
              tipoFilter={planTipoFilter}
              statusFilter={planStatusFilter}
              totalFiltered={planMetrics.filteredPlanos.length}
              hasAnyPlans={planos.length > 0}
              onChangeVeiculoSearch={setPlanVeiculoSearch}
              onChangeTipoFilter={setPlanTipoFilter}
              onChangeStatusFilter={setPlanStatusFilter}
              onClearFilters={() => {
                setPlanVeiculoSearch('');
                setPlanTipoFilter('Todos');
                setPlanStatusFilter('Todos');
              }}
              onExportExcel={() => {
                const header = [
                  'Área',
                  'Reunião',
                  'Responsável',
                  'Indicador',
                  'O que fazer',
                  'Onde',
                  'Início',
                  'Final',
                  'Prazo',
                  'Atraso',
                  'Status',
                  'Farol',
                  'Obs do Responsável:',
                ].join('\t');
                const rows = planMetrics.filteredPlanos.flatMap((p) =>
                  p.acoes.map((a) =>
                    [
                      PLANO_AREA_FIXA,
                      PLANO_REUNIAO_FIXA,
                      a.responsavel,
                      a.por_que,
                      a.o_que,
                      PLANO_ONDE_FIXO,
                      formatIsoDateToBr(a.inicio),
                      a.termino ? formatIsoDateToBr(a.termino) : 'Em aberto',
                      computePrazoAcao(a),
                      computeAtrasoAcao(a).label,
                      a.status,
                      computeFarolAcao(a).label,
                      a.como,
                    ].join('\t')
                  )
                );
                void navigator.clipboard.writeText([header, ...rows].join('\n'));
                setPlanFeedback('Tabela completa copiada para a área de transferência.');
              }}
            />

            <TabelaPlanos
              planos={planMetrics.filteredPlanos}
              selectedPlanoId={selectedPlanoRecord?.id}
              viewMode={planViewMode}
              onSelectPlano={(plano) => {
                setSelectedPlanoRecord(plano);
              }}
            />
          </div>

          {/* Modal de Detalhes / Edição de Plano Salvo */}
          {selectedPlanoRecord && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto"
              onClick={() => setSelectedPlanoRecord(null)}
            >
              <div
                className="w-full max-w-5xl bg-white rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto p-2"
                onClick={(e) => e.stopPropagation()}
              >
                <CardPlano
                  plano={selectedPlanoRecord}
                  mode="detail"
                  saving={updatingSavedPlan}
                  deleting={deletingSavedPlan}
                  readOnly={readOnly}
                  onChange={(next) => {
                    if (readOnly) return;
                    setSelectedPlanoRecord({
                      ...selectedPlanoRecord,
                      ...next,
                    });
                  }}
                  onSave={handleUpdateSavedPlan}
                  onPrint={() => triggerPrintPlan(selectedPlanoRecord)}
                  onDiscardOrClose={() => setSelectedPlanoRecord(null)}
                  onDelete={handleDeleteSavedPlan}
                />
              </div>
            </div>
          )}

          {/* Source Footer */}
          <footer className="text-[11px] text-slate-500 px-1">
            {sourceNote}
          </footer>
        </>
      ) : activeViewTab === 'pesquisa' ? (
        <>
          {/* PESQUISA DE OS: 4 KPI Summary Cards */}
          <section
            aria-label="Resumo da pesquisa de Ordens de Serviço"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  OS encontradas
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <Search className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {kpi.totalOs.toLocaleString('pt-BR')}
              </div>
              <div className="text-[11px] font-medium text-blue-100/80">
                de {sourceRecords.length.toLocaleString('pt-BR')} OS na base
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Custo total filtrado
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <DollarSign className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-xl sm:text-2xl font-black text-white font-mono-tabular leading-none truncate">
                {formatCurrencyFull(kpi.totalCost)}
              </div>
              <div className="text-[11px] font-medium text-blue-100/80">
                ticket médio {formatCurrencyFull(kpi.totalOs > 0 ? kpi.totalCost / kpi.totalOs : 0)}
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  Serviços / Veículos
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <Truck className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                {kpi.executedServices.toLocaleString('pt-BR')}
              </div>
              <div className="text-[11px] font-medium text-blue-100/80">
                {kpi.vehiclesCount} {kpi.vehiclesCount === 1 ? 'placa distinta' : 'placas distintas'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
              className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                filters.onlyDelayed ? 'border-[#38BDF8] ring-2 ring-[#38BDF8]' : 'border-[#2956E0]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
                  OS com atraso
                </span>
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
                  {kpi.delayedOsCount}
                </span>
                <span className="text-xs font-bold text-blue-100/90 font-mono-tabular">
                  ({kpi.delayedOsPct}%)
                </span>
              </div>
              <div className="text-[11px] font-medium text-blue-100/80">
                {filters.onlyDelayed
                  ? 'Mostrando só atrasadas · clique p/ limpar'
                  : kpi.delayedOsCount > 0
                    ? `média ${kpi.avgDelayDays} dias · clique p/ filtrar`
                    : 'nenhuma OS atrasada'}
              </div>
            </button>
          </section>

          {/* PESQUISA DE OS: Filtros completos */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#0231cc] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={filters.searchQuery}
                  onChange={(e) => setFilters((p) => ({ ...p, searchQuery: e.target.value }))}
                  placeholder="Digite nº da OS, placa, fornecedor, serviço, finalidade, unidade, data ou resumo..."
                  aria-label="Pesquisar Ordens de Serviço"
                  className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] text-sm font-medium text-[#0b1f3b] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25 focus:border-[#0231cc] focus:bg-white transition-colors"
                />
                {filters.searchQuery && (
                  <button
                    type="button"
                    onClick={() => setFilters((p) => ({ ...p, searchQuery: '' }))}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
                  className={`h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    filters.onlyDelayed
                      ? 'bg-[#0231cc] border-[#0231cc] text-white'
                      : 'bg-white border-slate-200 text-[#012499] hover:bg-slate-50'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" />
                  <span>Só atrasadas</span>
                </button>

                <button
                  type="button"
                  disabled={sortedActiveRecords.length === 0}
                  onClick={handleExportFilteredOsCsv}
                  className="h-10 px-3.5 rounded-xl border border-[#0231cc]/30 bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[#012499] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
                    className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FilterX className="w-3.5 h-3.5" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Mês
                </label>
                <select
                  value={filters.monthIdx === null ? '' : String(filters.monthIdx)}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      monthIdx: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todos os meses</option>
                  {monthSlots.map((mIdx) => (
                    <option key={mIdx} value={String(mIdx)}>
                      {MONTH_FULL[mIdx]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Placa
                </label>
                <select
                  value={filters.vehicle ?? ''}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      vehicle: e.target.value === '' ? null : e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todas as placas</option>
                  {uniquePlates.map((plate) => (
                    <option key={plate} value={plate}>
                      {plate}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Unidade
                </label>
                <select
                  value={filters.businessUnit ?? ''}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      businessUnit:
                        e.target.value === '' ? null : (e.target.value as BusinessUnitKind),
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todas</option>
                  <option value="Entrega">Entrega</option>
                  <option value="Puxada">Puxada</option>
                  <option value="Vendas">Vendas</option>
                  <option value="Armazém">Armazém</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Execução
                </label>
                <select
                  value={filters.execution ?? ''}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      execution: e.target.value === '' ? null : (e.target.value as ExecutionKind),
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todas</option>
                  <option value="Externa">Externa</option>
                  <option value="Interna">Interna</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Prioridade
                </label>
                <select
                  value={filters.priority ?? ''}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      priority: e.target.value === '' ? null : (e.target.value as PriorityKind),
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todas</option>
                  <option value="Normal">Normal</option>
                  <option value="Alta">Alta</option>
                  <option value="Urgente">Urgente</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Fornecedor
                </label>
                <select
                  value={filters.supplier ?? ''}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      supplier: e.target.value === '' ? null : e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-[#0b1f3b] focus:outline-none focus:border-[#0231cc]"
                >
                  <option value="">Todos os fornecedores</option>
                  {uniqueSuppliers.map((sup) => (
                    <option key={sup} value={sup}>
                      {sup}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* PESQUISA DE OS: Tabela completa e ordenável */}
          <section className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#012499] uppercase tracking-wide">
                Resultados da Pesquisa ({sortedActiveRecords.length}{' '}
                {sortedActiveRecords.length === 1 ? 'OS' : 'OS'})
              </div>
              <div className="text-[11px] text-slate-500">
                Clique em qualquer linha para abrir os detalhes completos da OS · clique nos cabeçalhos para ordenar
              </div>
            </div>

            <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#F4F8FD] border-b border-slate-200 text-[#012499] font-bold">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('osNumber')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Nº OS</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('date')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Emissão</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('plate')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Placa</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Unidade</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Execução</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Prioridade</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Finalidade</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Fornecedor</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('servicesCount')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Serviços</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('cost')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Valor Total</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleOsSort('delayDays')}
                        className="inline-flex items-center gap-1 hover:text-[#2455F5] cursor-pointer"
                      >
                        <span>Atraso</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedActiveRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedOsRecord(rec)}
                      className="hover:bg-[#EEF4FC]/60 transition-colors cursor-pointer"
                    >
                      <td className="py-2 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                        {rec.osNumber}
                      </td>
                      <td className="py-2 px-3 font-mono-tabular whitespace-nowrap text-slate-700">
                        {rec.emissaoOs}
                      </td>
                      <td className="py-2 px-3 font-mono-tabular font-bold whitespace-nowrap text-[#0b1f3b]">
                        {rec.plate}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                        {rec.businessUnit}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                        {rec.execution}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-semibold">
                        <span
                          className={
                            rec.priority === 'Urgente'
                              ? 'text-rose-700'
                              : rec.priority === 'Alta'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {rec.priority}
                        </span>
                      </td>
                      <td className="py-2 px-3 max-w-[180px] truncate text-slate-700" title={rec.purpose}>
                        {rec.purpose}
                      </td>
                      <td className="py-2 px-3 max-w-[200px] truncate text-slate-700" title={rec.supplier}>
                        {rec.supplier}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                        {rec.servicesCount}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-[#012499] whitespace-nowrap">
                        {formatCurrencyFull(rec.cost)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                        {rec.delayDays > 0 ? (
                          <span className="font-bold text-rose-700">{rec.delayDays} d</span>
                        ) : (
                          <span className="text-slate-400">No prazo</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOsRecord(rec);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[#012499] text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Detalhes</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {sortedActiveRecords.length === 0 && (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-500">
                        <div className="font-semibold text-[#012499] mb-1">
                          Nenhuma Ordem de Serviço encontrada
                        </div>
                        <p className="text-xs text-slate-500 mb-3">
                          Ajuste os termos da busca ou limpe os filtros para visualizar todas as {sourceRecords.length} OS.
                        </p>
                        <button
                          type="button"
                          onClick={() => setFilters(EMPTY_FILTERS)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold cursor-pointer"
                        >
                          <FilterX className="w-3.5 h-3.5" />
                          <span>Limpar filtros</span>
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Source Footer */}
          <footer className="text-[11px] text-slate-500 px-1">
            {sourceNote}
          </footer>
        </>
      ) : (
        <>
          {/* 6 Executive KPIs — Corporate Blue Gradient Cards */}
      <section
        aria-label="Indicadores principais de manutenção corretiva"
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3"
      >
        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              Ordens de serviço
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <Wrench className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
            {kpi.totalOs.toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            de {sourceRecords.length} OS no período
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              Serviços executados
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
            {kpi.executedServices.toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            itens deduplicados
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              Custo total
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-xl sm:text-[1.28rem] font-black text-white font-mono-tabular leading-none whitespace-nowrap">
            {formatCurrencyFull(kpi.totalCost)}
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            soma de Valor Total
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white border border-[#2956E0]/60 p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              Veículos atendidos
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <Truck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none">
            {kpi.vehiclesCount.toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            placas distintas
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
          title="Clique para filtrar apenas OS com atraso"
          className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
            filters.onlyDelayed
              ? 'border-[#38BDF8] ring-2 ring-[#38BDF8] brightness-110'
              : 'border-[#2956E0]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              OS com atraso
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none whitespace-nowrap">
            {kpi.delayedOsCount}{' '}
            <span className="text-sm font-bold text-sky-200">({kpi.delayedOsPct}%)</span>
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            {filters.onlyDelayed ? 'Filtro ativo (clique p/ sair)' : 'Clique para filtrar'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
          title="Clique para filtrar apenas OS com atraso"
          className={`rounded-2xl bg-gradient-to-br from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white text-left border p-4 shadow-[0_6px_20px_rgba(2,49,204,0.22)] hover:brightness-110 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
            filters.onlyDelayed
              ? 'border-[#38BDF8] ring-2 ring-[#38BDF8] brightness-110'
              : 'border-[#2956E0]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100 truncate">
              Atraso médio
            </span>
            <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/20 flex items-center justify-center text-sky-200 shrink-0">
              <Timer className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="font-display text-2xl font-black text-white font-mono-tabular leading-none whitespace-nowrap">
            {kpi.avgDelayDays} dias
          </div>
          <div className="text-[11px] font-medium text-blue-100/80">
            entre OS atrasadas
          </div>
        </button>
      </section>

      {/* Middle Row: 3 Interactive Blue Chart Cards */}
      <section
        aria-label="Evolução mensal e execução das ordens de serviço"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {/* Chart 1: OS abertas por mês */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                OS ABERTAS POR MÊS
              </h3>
              {filters.monthIdx !== null && (
                <span className="text-[11px] font-bold text-[#2455F5]">
                  {MONTH_FULL[filters.monthIdx]}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Clique na barra para filtrar o mês
            </span>
          </div>

          <div className="mt-4 flex-1 flex items-end justify-between gap-2 h-52 pt-7 px-1">
            {monthlyStats.items.map((item) => {
              const isSelected = filters.monthIdx === item.monthIdx;
              const isDimmed = filters.monthIdx !== null && !isSelected;
              const barHeightPx =
                item.osCount > 0
                  ? Math.max(10, Math.round((item.osCount / monthlyStats.maxOs) * 140))
                  : 0;
              return (
                <button
                  key={item.monthIdx}
                  type="button"
                  onClick={() => toggleMonth(item.monthIdx)}
                  title={`Filtrar ${MONTH_FULL[item.monthIdx]}: ${item.osCount} OS`}
                  className={`flex-1 flex flex-col items-center justify-end h-full min-w-0 group cursor-pointer transition-opacity duration-150 focus-visible:outline-none ${
                    isDimmed ? 'opacity-30 hover:opacity-80' : 'opacity-100'
                  }`}
                >
                  {item.osCount > 0 && (
                    <span className="font-mono-tabular text-[11px] font-bold text-[#012499] mb-1 leading-none">
                      {item.osCount}
                    </span>
                  )}
                  <div
                    className={`w-full max-w-[30px] rounded-t-lg transition-all duration-150 ${
                      isSelected
                        ? 'ring-2 ring-blue-300 ring-offset-1'
                        : 'group-hover:brightness-110'
                    }`}
                    style={{
                      height: `${barHeightPx}px`,
                      background: 'linear-gradient(180deg, #2455F5 0%, #012499 100%)',
                    }}
                  />
                  <span
                    className={`text-[11px] font-semibold mt-2 leading-none px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-[#0231cc] text-white'
                        : 'text-slate-500 group-hover:text-[#012499]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chart 2: Custo por mês de emissão (R$) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                CUSTO POR MÊS DE EMISSÃO (R$)
              </h3>
              {filters.monthIdx !== null && (
                <span className="text-[11px] font-bold text-[#2455F5]">
                  {MONTH_FULL[filters.monthIdx]}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Soma de Valor Total · Clique na barra para filtrar
            </span>
          </div>

          <div className="mt-4 flex-1 flex items-end justify-between gap-2 h-52 pt-7 px-1">
            {monthlyStats.items.map((item) => {
              const isSelected = filters.monthIdx === item.monthIdx;
              const isDimmed = filters.monthIdx !== null && !isSelected;
              const barHeightPx =
                item.cost > 0
                  ? Math.max(6, Math.round((item.cost / monthlyStats.maxCost) * 140))
                  : 0;
              const labelText = formatCompactK(item.cost);
              return (
                <button
                  key={item.monthIdx}
                  type="button"
                  onClick={() => toggleMonth(item.monthIdx)}
                  title={`Filtrar ${MONTH_FULL[item.monthIdx]}: ${formatCurrencyFull(item.cost)}`}
                  className={`flex-1 flex flex-col items-center justify-end h-full min-w-0 group cursor-pointer transition-opacity duration-150 focus-visible:outline-none ${
                    isDimmed ? 'opacity-30 hover:opacity-80' : 'opacity-100'
                  }`}
                >
                  {labelText && (
                    <span className="font-mono-tabular text-[10.5px] font-bold text-[#012499] mb-1 leading-none whitespace-nowrap">
                      {labelText}
                    </span>
                  )}
                  <div
                    className={`w-full max-w-[30px] rounded-t-lg transition-all duration-150 ${
                      isSelected
                        ? 'ring-2 ring-sky-300 ring-offset-1'
                        : 'group-hover:brightness-110'
                    }`}
                    style={{
                      height: `${barHeightPx}px`,
                      background: 'linear-gradient(180deg, #60A5FA 0%, #2455F5 100%)',
                    }}
                  />
                  <span
                    className={`text-[11px] font-semibold mt-2 leading-none px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-[#2455F5] text-white'
                        : 'text-slate-500 group-hover:text-[#012499]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chart 3: Execução das OS (All-Blue Donut) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                EXECUÇÃO DAS OS
              </h3>
              <span className="text-[11px] font-medium text-slate-500">
                Clique em Externa ou Interna para filtrar
              </span>
            </div>
            {filters.execution !== null && (
              <span className="text-[11px] font-bold text-[#2455F5]">
                {filters.execution}
              </span>
            )}
          </div>

          <div className="flex-1 flex flex-col items-center justify-center pt-2">
            <div className="w-44 h-44 sm:w-48 sm:h-48">
              <svg viewBox="0 0 220 220" className="w-full h-full">
                {executionStats.total === 0 ? (
                  <circle
                    cx="110"
                    cy="110"
                    r="68"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="34"
                  />
                ) : (
                  <>
                    {executionStats.internalAngle > 0 && (
                      <path
                        d={describeDonutArc(
                          110,
                          110,
                          filters.execution === 'Interna' ? 89 : 86,
                          51,
                          0,
                          executionStats.internalAngle
                        )}
                        fill="#3B82F6"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        opacity={
                          filters.execution === null || filters.execution === 'Interna'
                            ? 1
                            : 0.28
                        }
                        className="cursor-pointer transition-all duration-150 hover:brightness-110"
                        onClick={() => toggleExecution('Interna')}
                      >
                        <title>{`Interna: ${executionStats.internalOs} OS (${executionStats.internalPct}%)`}</title>
                      </path>
                    )}

                    {360 - executionStats.internalAngle > 0 && (
                      <path
                        d={describeDonutArc(
                          110,
                          110,
                          filters.execution === 'Externa' ? 89 : 86,
                          51,
                          executionStats.internalAngle,
                          360
                        )}
                        fill="#0231cc"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        opacity={
                          filters.execution === null || filters.execution === 'Externa'
                            ? 1
                            : 0.28
                        }
                        className="cursor-pointer transition-all duration-150 hover:brightness-110"
                        onClick={() => toggleExecution('Externa')}
                      >
                        <title>{`Externa: ${executionStats.externalOs} OS (${executionStats.externalPct}%)`}</title>
                      </path>
                    )}

                    {executionStats.internalPct >= 8 && (
                      <text
                        x={internalMidPos.x}
                        y={internalMidPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-white text-[13px] font-bold font-mono-tabular pointer-events-none"
                        opacity={
                          filters.execution === null || filters.execution === 'Interna'
                            ? 1
                            : 0.35
                        }
                      >
                        {executionStats.internalPct}%
                      </text>
                    )}

                    {executionStats.externalPct >= 8 && (
                      <text
                        x={externalMidPos.x}
                        y={externalMidPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-white text-[13px] font-bold font-mono-tabular pointer-events-none"
                        opacity={
                          filters.execution === null || filters.execution === 'Externa'
                            ? 1
                            : 0.35
                        }
                      >
                        {executionStats.externalPct}%
                      </text>
                    )}
                  </>
                )}

                <text
                  x="110"
                  y="104"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-[#012499] text-[22px] font-extrabold font-mono-tabular"
                >
                  {executionStats.centerCount}
                </text>
                <text
                  x="110"
                  y="124"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-black text-[12px] font-medium"
                >
                  OS
                </text>
              </svg>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-700">
              <button
                type="button"
                onClick={() => toggleExecution('Externa')}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filters.execution === 'Externa'
                    ? 'bg-blue-50 text-[#012499] font-bold ring-1 ring-blue-300'
                    : filters.execution === 'Interna'
                      ? 'opacity-45 hover:opacity-100'
                      : 'hover:bg-slate-100'
                }`}
              >
                <span className="w-3.5 h-2 rounded-[2px] bg-[#0231cc] inline-block" />
                <span>Externa ({executionStats.externalOs})</span>
              </button>

              <button
                type="button"
                onClick={() => toggleExecution('Interna')}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  filters.execution === 'Interna'
                    ? 'bg-blue-50 text-[#2455F5] font-bold ring-1 ring-blue-300'
                    : filters.execution === 'Externa'
                      ? 'opacity-45 hover:opacity-100'
                      : 'hover:bg-slate-100'
                }`}
              >
                <span className="w-3.5 h-2 rounded-[2px] bg-[#3B82F6] inline-block" />
                <span>Interna ({executionStats.internalOs})</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Top Suppliers, Top Vehicles & Order Profile (All Blue & Interactive) */}
      <section
        aria-label="Ranking de custos e perfil das ordens de serviço"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {/* Card 1: Top 6 fornecedores por custo */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="mb-3">
            <h3 className="font-display text-sm font-bold text-[#012499]">
              TOP 6 FORNECEDORES POR CUSTO
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              Clique em um fornecedor para filtrar
            </span>
          </div>

          {supplierStats.items.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
              Sem despesas lançadas para o filtro selecionado
            </div>
          ) : (
            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {supplierStats.items.map((sup) => {
                const isSelected = filters.supplier === sup.name;
                const isDimmed = filters.supplier !== null && !isSelected;
                const widthPct = Math.max(
                  6,
                  Math.round((sup.cost / supplierStats.maxCost) * 68)
                );
                return (
                  <button
                    key={sup.name}
                    type="button"
                    onClick={() => toggleSupplier(sup.name)}
                    title={`Filtrar fornecedor ${sup.name}: ${formatCurrencyFull(sup.cost)}`}
                    className={`w-full flex items-center gap-2.5 px-1.5 py-1 rounded-lg transition-all cursor-pointer text-left ${
                      isSelected
                        ? 'bg-blue-50/90 ring-1 ring-blue-300'
                        : isDimmed
                          ? 'opacity-30 hover:opacity-80'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-28 sm:w-32 text-right text-xs text-slate-600 font-medium truncate shrink-0"
                      title={sup.name}
                    >
                      {sup.name}
                    </span>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <div
                        className="h-5 rounded-r-md transition-all duration-150"
                        style={{
                          width: `${widthPct}%`,
                          background: 'linear-gradient(90deg, #0231cc 0%, #2455F5 100%)',
                        }}
                      />
                      <span className="font-mono-tabular text-xs font-bold text-[#012499] whitespace-nowrap shrink-0">
                        {formatCurrencyRounded(sup.cost)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 2: Top 6 veículos por custo */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="mb-3">
            <h3 className="font-display text-sm font-bold text-[#012499]">
              TOP 6 VEÍCULOS POR CUSTO
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              Clique em uma placa para filtrar
            </span>
          </div>

          {vehicleStats.items.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
              Sem despesas lançadas para o filtro selecionado
            </div>
          ) : (
            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {vehicleStats.items.map((veh) => {
                const isSelected = filters.vehicle === veh.name;
                const isDimmed = filters.vehicle !== null && !isSelected;
                const widthPct = Math.max(
                  6,
                  Math.round((veh.cost / vehicleStats.maxCost) * 68)
                );
                return (
                  <button
                    key={veh.name}
                    type="button"
                    onClick={() => toggleVehicle(veh.name)}
                    title={`Filtrar veículo ${veh.name}: ${formatCurrencyFull(veh.cost)}`}
                    className={`w-full flex items-center gap-2.5 px-1.5 py-1 rounded-lg transition-all cursor-pointer text-left ${
                      isSelected
                        ? 'bg-blue-50/90 ring-1 ring-blue-300'
                        : isDimmed
                          ? 'opacity-30 hover:opacity-80'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-20 sm:w-24 text-right font-mono-tabular text-xs text-slate-700 font-semibold shrink-0">
                      {veh.name}
                    </span>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <div
                        className="h-5 rounded-r-md transition-all duration-150"
                        style={{
                          width: `${widthPct}%`,
                          background: 'linear-gradient(90deg, #2455F5 0%, #60A5FA 100%)',
                        }}
                      />
                      <span className="font-mono-tabular text-xs font-bold text-[#012499] whitespace-nowrap shrink-0">
                        {formatCurrencyRounded(veh.cost)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 3: Perfil das ordens */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#012499]">
              PERFIL DAS ORDENS
            </h3>
            <div className="text-[11px] font-medium text-slate-500 mt-0.5 mb-2.5">
              Por unidade de negócio (OS) · Clique para filtrar
            </div>

            <div className="space-y-2">
              {businessUnitStats.items.map((bu) => {
                const isSelected = filters.businessUnit === bu.name;
                const isDimmed = filters.businessUnit !== null && !isSelected;
                const widthPct =
                  bu.count > 0
                    ? Math.max(3, Math.round((bu.count / businessUnitStats.maxCount) * 82))
                    : 0;
                return (
                  <button
                    key={bu.name}
                    type="button"
                    onClick={() => toggleBusinessUnit(bu.name)}
                    title={`Filtrar ${bu.name}: ${bu.count} OS`}
                    className={`w-full flex items-center gap-2.5 px-1.5 py-1 rounded-lg transition-all cursor-pointer text-left ${
                      isSelected
                        ? 'bg-blue-50/90 ring-1 ring-blue-300'
                        : isDimmed
                          ? 'opacity-30 hover:opacity-80'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-16 text-right text-xs text-slate-600 font-medium shrink-0">
                      {bu.name}
                    </span>
                    <div className="flex-1 flex items-center gap-2 min-w-0">
                      <div
                        className="h-4 rounded-r-md transition-all duration-150"
                        style={{
                          width: `${widthPct}%`,
                          background: 'linear-gradient(90deg, #0231cc 0%, #3B82F6 100%)',
                        }}
                      />
                      <span className="font-mono-tabular text-xs font-bold text-[#012499] whitespace-nowrap shrink-0">
                        {bu.count}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5">
            <div className="text-[11px] font-medium text-slate-500 mb-2">
              Por prioridade (OS) · Clique para filtrar
            </div>

            <div className="w-full h-12 rounded-lg overflow-hidden flex bg-slate-100">
              {priorityStats.normal > 0 && (
                <button
                  type="button"
                  onClick={() => togglePriority('Normal')}
                  className={`bg-[#012499] flex flex-col items-center justify-center text-white leading-tight px-1 overflow-hidden transition-opacity cursor-pointer ${
                    filters.priority !== null && filters.priority !== 'Normal'
                      ? 'opacity-30 hover:opacity-80'
                      : 'hover:brightness-110'
                  }`}
                  style={{ width: `${priorityStats.normalPct}%` }}
                  title={`Filtrar Normal: ${priorityStats.normal} OS`}
                >
                  {priorityStats.normalPct >= 14 && (
                    <>
                      <span className="text-[11px] font-bold">Normal</span>
                      <span className="font-mono-tabular text-[11px] font-bold">
                        {priorityStats.normal}
                      </span>
                    </>
                  )}
                </button>
              )}

              {priorityStats.alta > 0 && (
                <button
                  type="button"
                  onClick={() => togglePriority('Alta')}
                  className={`bg-[#2455F5] flex flex-col items-center justify-center text-white leading-tight px-1 overflow-hidden transition-opacity cursor-pointer ${
                    filters.priority !== null && filters.priority !== 'Alta'
                      ? 'opacity-30 hover:opacity-80'
                      : 'hover:brightness-110'
                  }`}
                  style={{ width: `${priorityStats.altaPct}%` }}
                  title={`Filtrar Alta: ${priorityStats.alta} OS`}
                >
                  {priorityStats.altaPct >= 14 && (
                    <>
                      <span className="text-[11px] font-bold">Alta</span>
                      <span className="font-mono-tabular text-[11px] font-bold">
                        {priorityStats.alta}
                      </span>
                    </>
                  )}
                </button>
              )}

              {priorityStats.urgente > 0 && (
                <button
                  type="button"
                  onClick={() => togglePriority('Urgente')}
                  className={`bg-[#60A5FA] transition-opacity cursor-pointer ${
                    filters.priority !== null && filters.priority !== 'Urgente'
                      ? 'opacity-30 hover:opacity-80'
                      : 'hover:brightness-105'
                  }`}
                  style={{ width: `${priorityStats.urgentePct}%` }}
                  title={`Filtrar Urgente: ${priorityStats.urgente} OS`}
                />
              )}
            </div>

            <div className="mt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => togglePriority('Urgente')}
                className={`font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                  filters.priority === 'Urgente'
                    ? 'bg-blue-100 text-[#012499] ring-1 ring-blue-300'
                    : 'text-[#2455F5] hover:bg-blue-50'
                }`}
              >
                Urgente: {priorityStats.urgente}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Final Interactive Card: Finalidade da OS */}
      <section aria-label="Finalidade das ordens de serviço">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                FINALIDADE DA OS
              </h3>
              <span className="text-[11px] font-medium text-slate-500">
                Para qual finalidade / sistema a ordem de serviço foi aberta · Clique em uma finalidade para filtrar
              </span>
            </div>

            <div className="flex items-center gap-2">
              {filters.purpose !== null && (
                <button
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, purpose: null }))}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-bold text-[#0231cc] hover:bg-blue-100 cursor-pointer"
                >
                  {filters.purpose} ×
                </button>
              )}
              <span className="text-[11px] font-semibold text-[#0231cc] bg-[#EEF4FC] px-2.5 py-1 rounded-lg font-mono-tabular">
                {purposeStats.items.length} finalidades · {purposeStats.totalOs} OS
              </span>
            </div>
          </div>

          {purposeStats.items.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhuma finalidade registrada para o filtro selecionado
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2.5">
              {purposeStats.items.map((item) => {
                const isSelected = filters.purpose === item.name;
                const isDimmed = filters.purpose !== null && !isSelected;
                const widthPct = Math.max(
                  4,
                  Math.round((item.count / purposeStats.maxCount) * 100)
                );
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => togglePurpose(item.name)}
                    title={`Filtrar finalidade ${item.name}: ${item.count} OS (${item.pct}%) · ${formatCurrencyFull(item.cost)}`}
                    className={`w-full flex flex-col gap-1.5 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/90 border-blue-300 ring-1 ring-blue-300'
                        : isDimmed
                          ? 'border-slate-100 opacity-35 hover:opacity-85 hover:border-slate-200'
                          : 'border-slate-100 hover:bg-slate-50/90 hover:border-blue-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs font-bold text-[#012499] truncate">
                        {item.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0 font-mono-tabular">
                        <span className="text-xs font-bold text-[#0231cc]">
                          {item.count} OS ({item.pct}%)
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          · {formatCurrencyRounded(item.cost)}
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${widthPct}%`,
                          background: 'linear-gradient(90deg, #022BB0 0%, #2455F5 100%)',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* IC & IV Analysis of the OS */}
      <section aria-label="IC e IV — Análise das OS" className="space-y-4">
        {/* Card 1: IC — Item de Controle */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-md bg-[#012499] text-white text-xs font-bold tracking-wider">
                  IC
                </span>
                <h3 className="font-display text-base font-bold text-[#012499]">
                  ITEM DE CONTROLE · RESULTADO DAS OS
                </h3>
              </div>
              <p className="text-xs font-medium text-black mt-1">
                Indicadores finais de desempenho sobre as {icIvAnalysis.totalOs} OS filtradas
              </p>
            </div>

            <span className="text-xs font-semibold text-[#0231cc] bg-[#EEF4FC] px-3 py-1.5 rounded-lg font-mono-tabular">
              Efeito / Meta
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1">
            {/* IC-1: Gráfico Rosca — OS no Prazo (SLA) */}
            <button
              type="button"
              onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
              title="Clique para filtrar/alternar apenas OS em atraso"
              className={`text-left rounded-2xl border p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                filters.onlyDelayed
                  ? 'bg-blue-50/90 border-blue-300 ring-1 ring-blue-300'
                  : 'border-slate-200/90 bg-slate-50/50 hover:bg-blue-50/40 hover:border-blue-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  1. OS no Prazo (SLA)
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                    icIvAnalysis.totalOs === 0
                      ? 'bg-slate-100 text-slate-500'
                      : icIvAnalysis.onTimePct >= 85
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : icIvAnalysis.onTimePct >= 65
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {icIvAnalysis.totalOs === 0
                    ? 'Sem OS'
                    : icIvAnalysis.onTimePct >= 85
                      ? 'Na Meta'
                      : icIvAnalysis.onTimePct >= 65
                        ? 'Atenção'
                        : 'Crítico'}
                </span>
              </div>

              <div className="flex items-center gap-5 sm:gap-6">
                <div className="w-36 h-36 sm:w-40 sm:h-40 shrink-0">
                  <svg viewBox="0 0 120 120" className="w-full h-full">
                    {icIvAnalysis.totalOs === 0 ? (
                      <circle cx="60" cy="60" r="42" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                    ) : (
                      <>
                        {icIvAnalysis.onTimeOs > 0 && (
                          <path
                            d={describeDonutArc(
                              60,
                              60,
                              52,
                              33,
                              0,
                              (icIvAnalysis.onTimeOs / icIvAnalysis.totalOs) * 360
                            )}
                            fill="#0231cc"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        )}
                        {icIvAnalysis.delayedOs > 0 && (
                          <path
                            d={describeDonutArc(
                              60,
                              60,
                              52,
                              33,
                              (icIvAnalysis.onTimeOs / icIvAnalysis.totalOs) * 360,
                              360
                            )}
                            fill="#93C5FD"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        )}
                      </>
                    )}
                    <text
                      x="60"
                      y="61"
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-[#012499] text-[22px] font-extrabold font-mono-tabular"
                    >
                      {icIvAnalysis.onTimePct}%
                    </text>
                  </svg>
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="text-xs sm:text-[13px] font-bold text-[#0231cc] font-mono-tabular">
                    Meta ≥ 85% no prazo
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#0231cc] shrink-0" />
                    <span>No prazo: {icIvAnalysis.onTimeOs} OS</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#93C5FD] shrink-0" />
                    <span>
                      Em atraso: {icIvAnalysis.delayedOs} OS (média {icIvAnalysis.avgDelayDays}d)
                    </span>
                  </div>
                  <div className="text-[11px] text-[#2455F5] font-semibold pt-1">
                    Clique para filtrar OS em atraso
                  </div>
                </div>
              </div>
            </button>

            {/* IC-2: Gráfico Rosca — Não-Reincidência das OS */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  2. Não-Reincidência (OS)
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                    icIvAnalysis.totalOs === 0
                      ? 'bg-slate-100 text-slate-500'
                      : icIvAnalysis.nonReincidentPct >= 70
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : icIvAnalysis.nonReincidentPct >= 45
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {icIvAnalysis.totalOs === 0
                    ? 'Sem OS'
                    : icIvAnalysis.nonReincidentPct >= 70
                      ? 'Na Meta'
                      : icIvAnalysis.nonReincidentPct >= 45
                        ? 'Atenção'
                        : 'Crítico'}
                </span>
              </div>

              <div className="flex items-center gap-5 sm:gap-6">
                <div className="w-36 h-36 sm:w-40 sm:h-40 shrink-0">
                  <svg viewBox="0 0 120 120" className="w-full h-full">
                    {icIvAnalysis.totalOs === 0 ? (
                      <circle cx="60" cy="60" r="42" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                    ) : (
                      <>
                        {icIvAnalysis.nonReincidentPct > 0 && (
                          <path
                            d={describeDonutArc(
                              60,
                              60,
                              52,
                              33,
                              0,
                              (icIvAnalysis.nonReincidentPct / 100) * 360
                            )}
                            fill="#2455F5"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        )}
                        {icIvAnalysis.nonReincidentPct < 100 && (
                          <path
                            d={describeDonutArc(
                              60,
                              60,
                              52,
                              33,
                              (icIvAnalysis.nonReincidentPct / 100) * 360,
                              360
                            )}
                            fill="#CBD5E1"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                        )}
                      </>
                    )}
                    <text
                      x="60"
                      y="61"
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-[#012499] text-[22px] font-extrabold font-mono-tabular"
                    >
                      {icIvAnalysis.nonReincidentPct}%
                    </text>
                  </svg>
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="text-xs sm:text-[13px] font-bold text-[#0231cc] font-mono-tabular">
                    Meta ≥ 70% sem reincidência
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#2455F5] shrink-0" />
                    <span>
                      Únicas: {Math.max(0, icIvAnalysis.totalOs - icIvAnalysis.reincidentOsCount)} OS
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-slate-300 shrink-0" />
                    <span>
                      Reincidentes: {icIvAnalysis.reincidentOsCount} OS ({icIvAnalysis.reincidentPairsCount}{' '}
                      pares)
                    </span>
                  </div>
                  <div className="text-[11px] text-black font-semibold font-mono-tabular pt-1">
                    Custo reincidente: {formatCurrencyRounded(icIvAnalysis.reincidentCost)}
                  </div>
                </div>
              </div>
            </div>

            {/* IC-3: Gráfico de Colunas — Evolução do Custo Médio por OS */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  3. Evolução do Custo Médio por OS (Mês)
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#EEF4FC] text-[#0231cc] text-xs font-bold font-mono-tabular">
                  Média: {formatCurrencyRounded(icIvAnalysis.avgCostPerOs)} ·{' '}
                  {icIvAnalysis.avgServicesPerOs.toFixed(1)} serv/OS
                </span>
              </div>

              <div className="h-48 sm:h-52 flex items-end justify-between gap-2 sm:gap-3 pt-7 px-1">
                {icIvAnalysis.monthlyAvgCost.map((m) => {
                  const isSelected = filters.monthIdx === m.monthIdx;
                  const barPx =
                    m.avgCost > 0
                      ? Math.max(8, Math.round((m.avgCost / icIvAnalysis.maxMonthlyAvgCost) * 132))
                      : 0;
                  return (
                    <button
                      key={m.monthIdx}
                      type="button"
                      onClick={() => toggleMonth(m.monthIdx)}
                      title={`${MONTH_FULL[m.monthIdx]}: Ticket médio ${formatCurrencyRounded(m.avgCost)} (${m.count} OS)`}
                      className={`flex-1 flex flex-col items-center justify-end h-full min-w-0 cursor-pointer group ${
                        filters.monthIdx !== null && !isSelected ? 'opacity-35 hover:opacity-80' : ''
                      }`}
                    >
                      {m.avgCost > 0 && (
                        <span className="font-mono-tabular text-[11px] font-bold text-[#012499] mb-1 leading-none whitespace-nowrap">
                          {formatCurrencyRounded(m.avgCost)}
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[34px] rounded-t-lg transition-all ${
                          isSelected ? 'ring-2 ring-[#012499]' : 'group-hover:brightness-110'
                        }`}
                        style={{
                          height: `${barPx}px`,
                          background: 'linear-gradient(180deg, #3B82F6 0%, #022BB0 100%)',
                        }}
                      />
                      <span
                        className={`text-xs font-semibold mt-2 leading-none px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-[#0231cc] text-white' : 'text-black'
                        }`}
                      >
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="text-[11px] text-black font-medium">
                Total {formatCurrencyRounded(icIvAnalysis.totalCost)} em{' '}
                {icIvAnalysis.executedServices} serviços executados · Clique na barra para filtrar o
                mês
              </div>
            </div>

            {/* IC-4: Gráfico de Barras — Custo Médio & Top Placas Ofensoras */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  4. Custo Médio por Veículo & Principais Placas
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#EEF4FC] text-[#0231cc] text-xs font-bold font-mono-tabular">
                  {formatCurrencyRounded(icIvAnalysis.avgCostPerVehicle)} / placa (
                  {icIvAnalysis.distinctVehicles} veículos)
                </span>
              </div>

              {icIvAnalysis.topVehiclesIc.length === 0 ? (
                <div className="h-48 sm:h-52 flex items-center justify-center text-xs text-slate-400">
                  Sem veículos no filtro
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-center gap-3.5 py-2">
                  {icIvAnalysis.topVehiclesIc.map((v) => {
                    const isSelected = filters.vehicle === v.plate;
                    const widthPct = Math.max(
                      10,
                      Math.round((v.cost / icIvAnalysis.maxTopVehicleCost) * 100)
                    );
                    return (
                      <button
                        key={v.plate}
                        type="button"
                        onClick={() => toggleVehicle(v.plate)}
                        title={`Filtrar ${v.plate}: ${v.count} OS · ${formatCurrencyFull(v.cost)}`}
                        className={`w-full flex items-center gap-3 px-2 py-1.5 rounded-xl text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-blue-100/80 ring-1 ring-blue-300'
                            : 'hover:bg-blue-50/70'
                        }`}
                      >
                        <span className="font-mono-tabular text-xs font-bold text-[#012499] w-20 shrink-0 truncate">
                          {v.plate}
                        </span>
                        <div className="flex-1 h-4 rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${widthPct}%`,
                              background: 'linear-gradient(90deg, #022BB0 0%, #2455F5 100%)',
                            }}
                          />
                        </div>
                        <span className="font-mono-tabular text-xs font-bold text-black w-28 text-right shrink-0">
                          {v.count} OS · {formatCurrencyRounded(v.cost)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="text-[11px] text-black font-medium">
                Média de {icIvAnalysis.avgOsPerVehicle.toFixed(1)} OS por veículo atendido · Clique
                em uma placa para filtrar
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: IV — Item de Verificação */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-md bg-[#2455F5] text-white text-xs font-bold tracking-wider">
                  IV
                </span>
                <h3 className="font-display text-base font-bold text-[#012499]">
                  ITEM DE VERIFICAÇÃO · CAUSAS E PROCESSO DAS OS
                </h3>
              </div>
              <p className="text-xs font-medium text-black mt-1">
                Gráficos operacionais que explicam os resultados · Clique nos elementos para filtrar
              </p>
            </div>

            <span className="text-xs font-semibold text-[#0231cc] bg-[#EEF4FC] px-3 py-1.5 rounded-lg font-mono-tabular">
              Causa / Processo
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1">
            {/* IV-1: Gráfico de Colunas Empilhadas — Apontamento de Custos por Mês */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  1. Apontamento de Custos nas OS por Mês
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                    icIvAnalysis.totalOs === 0
                      ? 'bg-slate-100 text-slate-500'
                      : icIvAnalysis.billedOsPct >= 95
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {icIvAnalysis.billedOsPct}% com valor ({icIvAnalysis.zeroCostOsCount} sem R$)
                </span>
              </div>

              <div className="h-48 sm:h-52 flex items-end justify-between gap-2 sm:gap-3 pt-7 px-1">
                {icIvAnalysis.monthlyAvgCost.map((m) => {
                  const isSelected = filters.monthIdx === m.monthIdx;
                  const billedPx =
                    m.billed > 0
                      ? Math.max(6, Math.round((m.billed / icIvAnalysis.maxMonthlyOs) * 132))
                      : 0;
                  const unbilledPx =
                    m.unbilled > 0
                      ? Math.max(6, Math.round((m.unbilled / icIvAnalysis.maxMonthlyOs) * 132))
                      : 0;
                  return (
                    <button
                      key={m.monthIdx}
                      type="button"
                      onClick={() => toggleMonth(m.monthIdx)}
                      title={`${MONTH_FULL[m.monthIdx]}: ${m.billed} com valor · ${m.unbilled} sem valor lançado`}
                      className={`flex-1 flex flex-col items-center justify-end h-full min-w-0 cursor-pointer group ${
                        filters.monthIdx !== null && !isSelected ? 'opacity-35 hover:opacity-80' : ''
                      }`}
                    >
                      {m.count > 0 && (
                        <span className="font-mono-tabular text-[11px] font-bold text-[#012499] mb-1 leading-none">
                          {m.count}
                        </span>
                      )}
                      <div className="w-full max-w-[34px] flex flex-col justify-end overflow-hidden rounded-t-lg">
                        {unbilledPx > 0 && (
                          <div
                            className="w-full bg-amber-400"
                            style={{ height: `${unbilledPx}px` }}
                          />
                        )}
                        {billedPx > 0 && (
                          <div
                            className="w-full bg-[#0231cc]"
                            style={{ height: `${billedPx}px` }}
                          />
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold mt-2 leading-none px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-[#0231cc] text-white' : 'text-black'
                        }`}
                      >
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-black font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-[2px] bg-[#0231cc]" />
                  Com despesa lançada ({icIvAnalysis.billedOsCount} OS)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-[2px] bg-amber-400" />
                  Sem valor lançado ({icIvAnalysis.zeroCostOsCount} OS)
                </span>
              </div>
            </div>

            {/* IV-2: Gráfico de Colunas — Faixas de Atraso (Externa vs Interna) */}
            <button
              type="button"
              onClick={() => setFilters((p) => ({ ...p, onlyDelayed: !p.onlyDelayed }))}
              title="Clique para filtrar OS em atraso"
              className={`text-left rounded-2xl border p-5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                filters.onlyDelayed
                  ? 'bg-blue-50/90 border-blue-300 ring-1 ring-blue-300'
                  : 'border-slate-200/90 bg-slate-50/50 hover:bg-blue-50/40 hover:border-blue-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  2. Atrasos por Faixa de Dias e Origem
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#EEF4FC] text-[#0231cc] text-xs font-bold font-mono-tabular">
                  {icIvAnalysis.delayedExternalPct}% Externa · Pico {icIvAnalysis.maxDelayDays}d
                </span>
              </div>

              <div className="h-48 sm:h-52 flex items-end justify-around gap-4 sm:gap-6 pt-7 px-3">
                {icIvAnalysis.delayBuckets.map((b) => {
                  const extPx =
                    b.ext > 0
                      ? Math.max(8, Math.round((b.ext / icIvAnalysis.maxDelayBucket) * 128))
                      : 0;
                  const intPx =
                    b.int > 0
                      ? Math.max(8, Math.round((b.int / icIvAnalysis.maxDelayBucket) * 128))
                      : 0;
                  return (
                    <div
                      key={b.key}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                    >
                      <span className="font-mono-tabular text-xs font-bold text-[#012499] mb-1 leading-none">
                        {b.total}
                      </span>
                      <div className="w-full max-w-[46px] flex flex-col justify-end overflow-hidden rounded-t-lg">
                        {intPx > 0 && (
                          <div
                            className="w-full bg-[#60A5FA]"
                            style={{ height: `${intPx}px` }}
                          />
                        )}
                        {extPx > 0 && (
                          <div
                            className="w-full bg-[#0231cc]"
                            style={{ height: `${extPx}px` }}
                          />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-black mt-2 leading-none">
                        {b.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-black font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-[2px] bg-[#0231cc]" />
                  Externa ({icIvAnalysis.delayedExternalCount} OS)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-[2px] bg-[#60A5FA]" />
                  Interna ({icIvAnalysis.delayedInternalCount} OS)
                </span>
              </div>
            </button>

            {/* IV-3: Gráfico Rosca — Concentração por Fornecedor */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  3. Concentração de Custo por Fornecedor
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#EEF4FC] text-[#0231cc] text-[11px] font-bold font-mono-tabular">
                  {icIvAnalysis.distinctSuppliers} fornecedores
                </span>
              </div>

              <div className="flex items-center gap-5 sm:gap-6">
                <div className="w-36 h-36 sm:w-40 sm:h-40 shrink-0">
                  <svg viewBox="0 0 120 120" className="w-full h-full">
                    {icIvAnalysis.totalCost <= 0 ? (
                      <circle cx="60" cy="60" r="42" fill="none" stroke="#E2E8F0" strokeWidth="18" />
                    ) : (
                      (() => {
                        const a1 = (icIvAnalysis.topSupplierCost / icIvAnalysis.totalCost) * 360;
                        const a2 =
                          a1 + (icIvAnalysis.midSuppliersCost / icIvAnalysis.totalCost) * 360;
                        return (
                          <>
                            {a1 > 0 && (
                              <path
                                d={describeDonutArc(60, 60, 52, 33, 0, a1)}
                                fill="#012499"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                                className="cursor-pointer hover:brightness-110"
                                onClick={() =>
                                  icIvAnalysis.topSupplierName &&
                                  toggleSupplier(icIvAnalysis.topSupplierName)
                                }
                              >
                                <title>{`${icIvAnalysis.topSupplierName}: ${formatCurrencyRounded(icIvAnalysis.topSupplierCost)}`}</title>
                              </path>
                            )}
                            {a2 - a1 > 0 && (
                              <path
                                d={describeDonutArc(60, 60, 52, 33, a1, a2)}
                                fill="#2455F5"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                            )}
                            {360 - a2 > 0 && (
                              <path
                                d={describeDonutArc(60, 60, 52, 33, a2, 360)}
                                fill="#93C5FD"
                                stroke="#FFFFFF"
                                strokeWidth="2"
                              />
                            )}
                          </>
                        );
                      })()
                    )}
                    <text
                      x="60"
                      y="61"
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-[#012499] text-[22px] font-extrabold font-mono-tabular pointer-events-none"
                    >
                      {icIvAnalysis.topSupplierCostPct}%
                    </text>
                  </svg>
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <button
                    type="button"
                    disabled={!icIvAnalysis.topSupplierName}
                    onClick={() =>
                      icIvAnalysis.topSupplierName &&
                      toggleSupplier(icIvAnalysis.topSupplierName)
                    }
                    className="flex items-center gap-2 text-xs sm:text-[13px] font-bold text-[#012499] hover:underline cursor-pointer truncate max-w-full text-left"
                  >
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#012499] shrink-0" />
                    <span className="truncate">
                      1º {icIvAnalysis.topSupplierName || '—'} (
                      {formatCurrencyRounded(icIvAnalysis.topSupplierCost)})
                    </span>
                  </button>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#2455F5] shrink-0" />
                    <span>2º–4º lugares: {formatCurrencyRounded(icIvAnalysis.midSuppliersCost)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-black font-medium">
                    <span className="w-3.5 h-2.5 rounded-[2px] bg-[#93C5FD] shrink-0" />
                    <span>Demais: {formatCurrencyRounded(icIvAnalysis.otherSuppliersCost)}</span>
                  </div>
                  <div className="text-[11px] text-[#2455F5] font-semibold pt-1">
                    {icIvAnalysis.topSupplierOs} OS no fornecedor líder · Clique para filtrar
                  </div>
                </div>
              </div>
            </div>

            {/* IV-4: Gráfico de Colunas — Complexidade das OS (Qtd. de Serviços) */}
            <div className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-[13px] font-bold text-[#012499]">
                  4. Complexidade das OS (Serviços por Ordem)
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#EEF4FC] text-[#0231cc] text-xs font-bold font-mono-tabular">
                  {icIvAnalysis.multiServicePct}% multi-serviço
                </span>
              </div>

              <div className="h-48 sm:h-52 flex items-end justify-around gap-6 sm:gap-10 pt-7 px-4">
                {icIvAnalysis.complexityBuckets.map((b, idx) => {
                  const barPx =
                    b.count > 0
                      ? Math.max(8, Math.round((b.count / icIvAnalysis.maxComplexityCount) * 124))
                      : 0;
                  const colors = ['#93C5FD', '#3B82F6', '#012499'];
                  return (
                    <div
                      key={b.label}
                      title={`${b.label}: ${b.count} OS (${b.pct}%) · Ticket médio ${formatCurrencyRounded(b.avgCost)}`}
                      className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                    >
                      <span className="font-mono-tabular text-xs font-bold text-[#012499] mb-1 leading-none whitespace-nowrap">
                        {b.count} OS ({b.pct}%)
                      </span>
                      <div
                        className="w-full max-w-[54px] rounded-t-lg"
                        style={{
                          height: `${barPx}px`,
                          backgroundColor: colors[idx] || '#2455F5',
                        }}
                      />
                      <span className="text-xs font-semibold text-black mt-2 leading-none">
                        {b.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-black font-medium">
                Ticket multi-serviço: {formatCurrencyRounded(icIvAnalysis.multiServiceAvgCost)} ·
                Serviço simples: {formatCurrencyRounded(icIvAnalysis.singleServiceAvgCost)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lista auditável de Ordens de Serviço (auto-exibida com filtro ativo ou sob demanda) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setShowOsDetailList((prev) => !prev)}
            className="flex flex-wrap items-center gap-2 text-left hover:opacity-80 transition-opacity cursor-pointer"
          >
            <span className="text-xs sm:text-[13px] font-bold text-[#012499] uppercase tracking-wide">
              Detalhamento das Ordens de Serviço ({activeRecords.length})
            </span>
            {filters.monthIdx !== null && (
              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FC] text-[#0231cc] text-[11px] font-semibold">
                {MONTH_FULL[filters.monthIdx]}
              </span>
            )}
            <span className="text-[11px] text-slate-500">
              {importedFileName ? `Planilha salva: ${importedFileName}` : 'Base padrão Jan–Ago/2026'}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.searchQuery}
                onChange={(e) => {
                  const next = e.target.value;
                  setFilters((p) => ({ ...p, searchQuery: next }));
                  if (next.trim()) setShowOsDetailList(true);
                }}
                placeholder="Buscar nº OS, placa, serviço..."
                aria-label="Filtrar detalhamento das Ordens de Serviço"
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-[#F4F8FD] border border-[#CFE0F5] text-xs text-[#0b1f3b] placeholder:text-slate-400 focus:outline-none focus:border-[#0231cc] focus:bg-white"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, searchQuery: '' }))}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveViewTab('pesquisa')}
              className="h-8 px-2.5 rounded-lg bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[11px] font-semibold text-[#012499] whitespace-nowrap cursor-pointer"
            >
              Abrir pesquisa completa
            </button>

            <button
              type="button"
              onClick={() => setShowOsDetailList((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0231cc] cursor-pointer px-1"
            >
              {showOsDetailList || hasActiveFilters ? 'Ocultar lista' : 'Ver OS'}
              {showOsDetailList || hasActiveFilters ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {(showOsDetailList || hasActiveFilters) && (
          <div className="border-t border-slate-200 overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#F4F8FD] border-b border-slate-200 text-[#012499] font-bold">
                <tr>
                  <th className="py-2 px-3 whitespace-nowrap">Nº OS</th>
                  <th className="py-2 px-3 whitespace-nowrap">Emissão</th>
                  <th className="py-2 px-3 whitespace-nowrap">Placa</th>
                  <th className="py-2 px-3 whitespace-nowrap">Unidade</th>
                  <th className="py-2 px-3 whitespace-nowrap">Execução</th>
                  <th className="py-2 px-3 whitespace-nowrap">Fornecedor</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Serviços</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Valor Total</th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">Atraso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedActiveRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => setSelectedOsRecord(rec)}
                    className="hover:bg-[#EEF4FC]/60 transition-colors cursor-pointer"
                  >
                    <td className="py-1.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                      {rec.osNumber}
                    </td>
                    <td className="py-1.5 px-3 font-mono-tabular whitespace-nowrap">
                      {rec.emissaoOs}
                    </td>
                    <td className="py-1.5 px-3 font-mono-tabular font-semibold whitespace-nowrap">
                      {rec.plate}
                    </td>
                    <td className="py-1.5 px-3 whitespace-nowrap">{rec.businessUnit}</td>
                    <td className="py-1.5 px-3 whitespace-nowrap">{rec.execution}</td>
                    <td className="py-1.5 px-3 max-w-[220px] truncate" title={rec.supplier}>
                      {rec.supplier}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                      {rec.servicesCount}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                      {formatCurrencyFull(rec.cost)}
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                      {rec.delayDays > 0 ? `${rec.delayDays} d` : '—'}
                    </td>
                  </tr>
                ))}
                {sortedActiveRecords.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-500">
                      Nenhuma OS encontrada para os filtros selecionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Source Footer */}
      <footer className="text-[11px] text-slate-500 px-1">
        {sourceNote}
      </footer>
        </>
      )}

      </div>

      {/* Área dedicada para Impressão / PDF do plano individual */}
      {printingPlan && (
        <div className="hidden print:block p-6 bg-white text-slate-900">
          <div className="border-b-2 border-[#012499] pb-3 mb-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0231cc]">
                Pau Brasil Distribuidora Ambev · DPO Pilar Frota
              </div>
              <h1 className="text-xl font-bold text-[#012499] mt-1">
                {printingPlan.titulo}
              </h1>
            </div>
            <div className="text-right text-xs text-slate-600 font-mono-tabular">
              <div>Emissão: {formatIsoDateToBr(getTodayIsoDate())}</div>
              <div>Status: {computePlanoStatus(printingPlan)}</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-xs border border-slate-300 rounded-lg p-3 mb-4">
            <div>
              <span className="font-bold text-slate-500 block">Veículo / Equipamento</span>
              <span className="font-semibold text-slate-900">{printingPlan.veiculo}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Tipo de Manutenção</span>
              <span className="font-semibold text-slate-900">{printingPlan.tipoManutencao}</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Data de Início</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatIsoDateToBr(printingPlan.dataInicio)}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block">Data de Término</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {printingPlan.dataTermino
                  ? formatIsoDateToBr(printingPlan.dataTermino)
                  : 'Em andamento'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Problema</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.problema}</p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Causa Raiz</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.causa_raiz}</p>
            </div>
          </div>

          <div className="mb-4">
            <div className="text-xs font-bold text-[#012499] mb-1.5 uppercase tracking-wider">
              Plano de Ação · Padrão RPS Frota
            </div>
            <table className="w-full border-collapse border border-slate-400 text-[9px]">
              <thead>
                <tr className="bg-[#595959] text-white">
                  <th className="border border-slate-400 p-1 text-center">Área</th>
                  <th className="border border-slate-400 p-1 text-center">Reunião</th>
                  <th className="border border-slate-400 p-1 text-center">Responsável</th>
                  <th className="border border-slate-400 p-1 text-center">Indicador</th>
                  <th className="border border-slate-400 p-1 text-center">O que fazer</th>
                  <th className="border border-slate-400 p-1 text-center">Onde</th>
                  <th className="border border-slate-400 p-1 text-center">Início</th>
                  <th className="border border-slate-400 p-1 text-center">Final</th>
                  <th className="border border-slate-400 p-1 text-center">Prazo</th>
                  <th className="border border-slate-400 p-1 text-center">Atraso</th>
                  <th className="border border-slate-400 p-1 text-center">Status</th>
                  <th className="border border-slate-400 p-1 text-center">Farol</th>
                  <th className="border border-slate-400 p-1 text-center">Obs do Responsável:</th>
                </tr>
              </thead>
              <tbody>
                {printingPlan.acoes.map((a, idx) => {
                  const prazo = computePrazoAcao(a);
                  const atraso = computeAtrasoAcao(a);
                  const farol = computeFarolAcao(a);
                  return (
                    <tr key={idx}>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_AREA_FIXA}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_REUNIAO_FIXA}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center">{a.responsavel}</td>
                      <td className="border border-slate-300 p-1 align-middle text-center">{a.por_que}</td>
                      <td className="border border-slate-300 p-1 align-middle">{a.o_que}</td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {PLANO_ONDE_FIXO}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular whitespace-nowrap">
                        {formatIsoDateToBr(a.inicio)}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular whitespace-nowrap">
                        {a.termino ? formatIsoDateToBr(a.termino) : 'Em aberto'}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular font-bold whitespace-nowrap">
                        {prazo}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-mono-tabular font-bold whitespace-nowrap">
                        {atraso.label}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {a.status}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle text-center font-semibold">
                        {farol.label}
                      </td>
                      <td className="border border-slate-300 p-1 align-middle bg-[#FEF9C3]">{a.como}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Ação Preventiva</div>
              <p className="text-slate-800 whitespace-pre-wrap">{printingPlan.acao_preventiva}</p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Indicador</div>
              <p className="text-slate-800 whitespace-pre-wrap">
                {printingPlan.indicador_acompanhamento}
              </p>
            </div>
            <div className="border border-slate-300 rounded-lg p-3">
              <div className="font-bold text-[#012499] mb-1">Resultado Esperado</div>
              <p className="text-slate-800 whitespace-pre-wrap">
                {printingPlan.resultado_esperado}
              </p>
            </div>
          </div>

          {printingPlan.fotoEvidencia && (
            <div className="mt-4 border border-slate-300 rounded-lg p-3 break-inside-avoid">
              <div className="text-xs font-bold text-[#012499] mb-2 uppercase tracking-wider">
                Evidência Fotográfica {printingPlan.fotoNome ? `· ${printingPlan.fotoNome}` : ''}
              </div>
              <img
                src={printingPlan.fotoEvidencia}
                alt={printingPlan.fotoNome || 'Evidência fotográfica'}
                className="max-h-72 w-auto object-contain rounded border border-slate-200"
              />
            </div>
          )}
        </div>
      )}
      {/* Modal: Importação por Ctrl+C / Ctrl+V */}
      {pasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="paste-os-modal-title"
          onClick={() => {
            if (!importing) setPasteModalOpen(false);
          }}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardPaste className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <h3
                    id="paste-os-modal-title"
                    className="font-display text-sm sm:text-base font-bold text-white truncate"
                  >
                    Importar Ordens de Serviço via Ctrl+C / Ctrl+V
                  </h3>
                  <p className="text-xs text-blue-100/90">
                    Copie as linhas da planilha (com ou sem cabeçalho) e cole abaixo
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setPasteModalOpen(false)}
                aria-label="Fechar janela de importação"
                className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Expected columns reference strip */}
              <div className="rounded-xl bg-[#F4F8FD] border border-[#D6E2F2] p-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-bold text-[#012499] uppercase tracking-wider">
                    Colunas compatíveis ({GESTRAN_OS_EXPECTED_COLUMNS.length})
                  </span>
                  <span className="text-[11px] text-[#475569]">
                    Ordem padrão ou detecção automática pelo cabeçalho
                  </span>
                </div>
                <div className="overflow-x-auto pb-1">
                  <div className="flex items-center gap-1.5 min-w-max">
                    {GESTRAN_OS_EXPECTED_COLUMNS.map((colName, idx) => (
                      <span
                        key={colName}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10.5px] font-medium text-[#0b1f3b] whitespace-nowrap"
                      >
                        <span className="font-mono-tabular text-[#64748b] mr-1">
                          {idx + 1}.
                        </span>
                        {colName}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Paste mode selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPasteMode('replace')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      pasteMode === 'replace'
                        ? 'bg-white text-[#012499] shadow-xs'
                        : 'text-[#475569] hover:text-[#0b1f3b]'
                    }`}
                  >
                    Substituir base atual
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteMode('merge')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      pasteMode === 'merge'
                        ? 'bg-white text-[#012499] shadow-xs'
                        : 'text-[#475569] hover:text-[#0b1f3b]'
                    }`}
                  >
                    Mesclar por Número da OS
                  </button>
                </div>

                {pasteRawText && (
                  <button
                    type="button"
                    onClick={() => {
                      setPasteRawText('');
                      setPasteError(null);
                    }}
                    className="text-xs font-semibold text-[#475569] hover:text-rose-700 cursor-pointer"
                  >
                    Limpar texto
                  </button>
                )}
              </div>

              {/* Textarea */}
              <div>
                <label
                  htmlFor="paste-os-textarea"
                  className="block text-xs font-bold text-[#012499] mb-1.5"
                >
                  Cole aqui os dados copiados do Excel ou Planilhas Google (Ctrl+V)
                </label>
                <textarea
                  id="paste-os-textarea"
                  rows={7}
                  value={pasteRawText}
                  onChange={(e) => {
                    setPasteRawText(e.target.value);
                    if (pasteError) setPasteError(null);
                  }}
                  placeholder={
                    'Razão Social\tNome\tNúmero da OS\tEmissão da OS\t...\tValor Total\tStatus Integração\tPrioridade\n...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-mono-tabular text-[#0b1f3b] placeholder:text-[#64748b] focus:border-[#0231cc] focus:ring-2 focus:ring-[#0231cc]/15 focus:outline-none resize-y"
                />
              </div>

              {pasteError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pasteError}</span>
                </div>
              )}

              {/* Live preview */}
              {pastePreview.rawRowCount > 0 && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      <span>
                        {pastePreview.rawRowCount} linha(s) lida(s) ·{' '}
                        {pastePreview.records.length} OS agrupada(s) ·{' '}
                        {pastePreview.detectedColumns} coluna(s)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-[#0b1f3b]">
                      <span>
                        {pastePreview.hasHeader
                          ? 'Cabeçalho detectado'
                          : 'Ordem padrão aplicada'}
                      </span>
                      <span className="font-bold text-[#012499]">
                        {formatCurrencyFull(
                          pastePreview.records.reduce((acc, r) => acc + r.cost, 0)
                        )}
                      </span>
                    </div>
                  </div>

                  {pastePreview.records.length > 0 && (
                    <div className="px-4 py-2 bg-[#F4F8FD] border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-[#012499] mr-1">OS por mês:</span>
                      {MONTH_ABBR.map((label, mIdx) => {
                        const count = pastePreview.records.filter(
                          (r) => r.monthIdx === mIdx
                        ).length;
                        if (count === 0) return null;
                        return (
                          <span
                            key={label}
                            className="px-2 py-0.5 rounded bg-white border border-blue-200/80 font-mono-tabular font-semibold text-[#012499]"
                          >
                            {label}: {count}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[11.5px]">
                      <thead>
                        <tr className="bg-[#F4F8FD] border-b border-slate-200 text-[#012499] font-bold">
                          <th className="py-2 px-3 whitespace-nowrap">Nº OS</th>
                          <th className="py-2 px-3 whitespace-nowrap">Emissão</th>
                          <th className="py-2 px-3 whitespace-nowrap">Placa</th>
                          <th className="py-2 px-3 whitespace-nowrap">Unidade</th>
                          <th className="py-2 px-3 whitespace-nowrap">Execução</th>
                          <th className="py-2 px-3 whitespace-nowrap">Fornecedor</th>
                          <th className="py-2 px-3 text-right whitespace-nowrap">Valor Total</th>
                          <th className="py-2 px-3 whitespace-nowrap">Prioridade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pastePreview.records.slice(0, 6).map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="py-1.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                              {rec.osNumber}
                            </td>
                            <td className="py-1.5 px-3 font-mono-tabular whitespace-nowrap">
                              {rec.emissaoOs}
                            </td>
                            <td className="py-1.5 px-3 font-mono-tabular font-semibold whitespace-nowrap">
                              {rec.plate}
                            </td>
                            <td className="py-1.5 px-3 whitespace-nowrap">
                              {rec.businessUnit}
                            </td>
                            <td className="py-1.5 px-3 whitespace-nowrap">
                              {rec.execution}
                            </td>
                            <td className="py-1.5 px-3 max-w-[180px] truncate" title={rec.supplier}>
                              {rec.supplier}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono-tabular whitespace-nowrap">
                              {formatCurrencyFull(rec.cost)}
                            </td>
                            <td className="py-1.5 px-3 whitespace-nowrap">
                              {rec.priority}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {pastePreview.records.length > 6 && (
                    <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px] text-[#475569]">
                      Mostrando 6 de {pastePreview.records.length} OS detectadas.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={importing}
                onClick={() => setPasteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0b1f3b] cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing || pastePreview.records.length === 0}
                onClick={handleConfirmPasteImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? 'Importando...'
                    : `Importar ${pastePreview.records.length > 0 ? `${pastePreview.records.length} OS` : 'dados'}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Detalhes da Ordem de Serviço */}
      {selectedOsRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="os-detail-modal-title"
          onClick={() => setSelectedOsRecord(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-100/90">
                  Ordem de Serviço · Manutenção Corretiva
                </div>
                <h3
                  id="os-detail-modal-title"
                  className="font-display text-lg font-extrabold text-white mt-0.5 font-mono-tabular"
                >
                  OS {selectedOsRecord.osNumber}
                </h3>
                <div className="text-xs text-blue-100/90 mt-0.5">
                  Placa {selectedOsRecord.plate}
                  {matchedVehicleForModal ? ` · ${matchedVehicleForModal.model} (${matchedVehicleForModal.category})` : ''}
                  {' · '}Emitida em {selectedOsRecord.emissaoOs}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOsRecord(null)}
                aria-label="Fechar detalhes da OS"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Valor Total
                  </div>
                  <div className="font-mono-tabular text-sm font-extrabold text-[#012499] mt-0.5">
                    {formatCurrencyFull(selectedOsRecord.cost)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Serviços
                  </div>
                  <div className="font-mono-tabular text-sm font-extrabold text-[#012499] mt-0.5">
                    {selectedOsRecord.servicesCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Atraso
                  </div>
                  <div
                    className={`font-mono-tabular text-sm font-extrabold mt-0.5 ${
                      selectedOsRecord.delayDays > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {selectedOsRecord.delayDays > 0
                      ? `${selectedOsRecord.delayDays} ${selectedOsRecord.delayDays === 1 ? 'dia' : 'dias'}`
                      : 'No prazo'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F4F8FD] border border-[#CFE0F5] p-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Prioridade
                  </div>
                  <div
                    className={`text-sm font-extrabold mt-0.5 ${
                      selectedOsRecord.priority === 'Urgente'
                        ? 'text-rose-700'
                        : selectedOsRecord.priority === 'Alta'
                          ? 'text-amber-700'
                          : 'text-[#012499]'
                    }`}
                  >
                    {selectedOsRecord.priority}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 pt-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Fornecedor / Oficina
                  </span>
                  <span className="text-sm font-semibold text-[#0b1f3b]">
                    {selectedOsRecord.supplier}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Finalidade / Sistema
                  </span>
                  <span className="text-sm font-semibold text-[#0b1f3b]">
                    {selectedOsRecord.purpose}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Unidade de Negócio
                  </span>
                  <span className="text-sm font-semibold text-[#0b1f3b]">
                    {selectedOsRecord.businessUnit}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Tipo de Execução
                  </span>
                  <span className="text-sm font-semibold text-[#0b1f3b]">
                    {selectedOsRecord.execution}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Mês de Referência
                  </span>
                  <span className="text-sm font-semibold text-[#0b1f3b]">
                    {MONTH_FULL[selectedOsRecord.monthIdx] ?? selectedOsRecord.monthLabel}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Placa do Veículo
                  </span>
                  <span className="font-mono-tabular text-sm font-bold text-[#012499]">
                    {selectedOsRecord.plate}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                  Resumo / Serviços Registrados
                </span>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {selectedOsRecord.summary || 'Nenhum detalhamento adicional registrado para esta OS.'}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const plate = selectedOsRecord.plate;
                    setSelectedOsRecord(null);
                    setFilters((p) => ({ ...p, vehicle: plate, searchQuery: '' }));
                    setActiveViewTab('dashboard');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-xs font-semibold text-[#012499] cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Filtrar painel por {selectedOsRecord.plate}</span>
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = selectedOsRecord;
                      setSelectedOsRecord(null);
                      setPlanVeiculo(rec.plate);
                      setPlanTipoManutencao('Corretiva');
                      setPlanDescricao(
                        `OS ${rec.osNumber} (${rec.emissaoOs}) - ${rec.purpose}: ${rec.summary || rec.supplier}`
                      );
                      setActiveViewTab('planos');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0b1f3b] cursor-pointer"
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-[#0231cc]" />
                    <span>Criar Plano de Ação</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedOsRecord(null)}
                className="px-4 py-1.5 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
