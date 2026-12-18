import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FilterX,
  LayoutGrid,
  Minus,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  ComplianceCheckRecord,
  ComplianceDocStatus,
  ComplianceMonth,
  ComplianceOperation,
  Vehicle,
} from '../types/fleet';

export const COMPLIANCE_MONTHS: ComplianceMonth[] = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
];

const MONTH_ABBR: Record<ComplianceMonth, string> = {
  JANEIRO: 'JAN',
  FEVEREIRO: 'FEV',
  MARÇO: 'MAR',
  ABRIL: 'ABR',
  MAIO: 'MAI',
  JUNHO: 'JUN',
  JULHO: 'JUL',
  AGOSTO: 'AGO',
  SETEMBRO: 'SET',
  OUTUBRO: 'OUT',
  NOVEMBRO: 'NOV',
  DEZEMBRO: 'DEZ',
};

const FLEET_SEED_ROWS: ReadonlyArray<{
  plate: string;
  operation: ComplianceOperation;
  unit: string;
}> = [
  { plate: 'NPR2601', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'OXO0532', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'OXO0542', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'OXO0552', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'OXO0782', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'QSK7D92', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'RLR8G79', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'RLU4H49', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'RLW0C17', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'SLB3J76', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'SLB4A26', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'SLB4A56', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'TOU7F39', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'TOZ8B20', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'TOZ8B50', operation: 'ENTREGA', unit: 'Guarabira' },
  { plate: 'RLT5J44', operation: 'PUXADA', unit: 'Guarabira' },
  { plate: 'RLT5J54', operation: 'PUXADA', unit: 'Guarabira' },
  { plate: 'RLU3F59', operation: 'PUXADA', unit: 'Guarabira' },
  { plate: 'MOM7962', operation: 'PUXADA', unit: 'Guarabira' },
  { plate: 'NPT1753', operation: 'PUXADA', unit: 'Guarabira' },
  { plate: 'OFH7150', operation: 'PUXADA', unit: 'Guarabira' },
];

const JAN_DATES = [
  '08/01/2026', '08/01/2026', '08/01/2026', '08/01/2026', '08/01/2026',
  '09/01/2026', '08/01/2026', '08/01/2026', '08/01/2026', '05/01/2026',
  '05/01/2026', '05/01/2026', '07/01/2026', '06/01/2026', '05/01/2026',
  '09/01/2026', '09/01/2026', '09/01/2026', '09/01/2026', '09/01/2026',
  '09/01/2026',
] as const;

const REF_DATES_2026 = [
  '30/01/2026', '27/02/2026', '27/02/2026', '27/02/2026', '27/02/2026',
  '27/02/2026', '30/09/2026', '30/09/2026', '31/07/2026', '30/06/2026',
  '30/06/2026', '30/06/2026', '30/09/2026', '30/10/2026', '30/10/2026',
  '30/04/2026', '30/04/2026', '30/09/2026', '27/02/2026', '31/03/2026',
  '30/10/2026',
] as const;

const MONTH_DATES_BY_FLEET: Record<ComplianceMonth, ReadonlyArray<string>> = {
  JANEIRO: JAN_DATES,
  FEVEREIRO: [
    '20/02/2026', '20/02/2026', '19/02/2026', '12/02/2026', '11/02/2026',
    '04/02/2026', '04/02/2026', '04/02/2026', '02/02/2026', '10/02/2026',
    '10/02/2026', '10/02/2026', '10/02/2026', '10/02/2026', '10/02/2026',
    '09/02/2026', '09/02/2026', '09/02/2026', '09/02/2026', '09/02/2026',
    '09/02/2026',
  ],
  MARÇO: [
    '02/03/2026', '06/03/2026', '05/03/2026', '04/03/2026', '03/03/2026',
    '10/03/2026', '09/03/2026', '08/03/2026', '07/03/2026', '15/03/2026',
    '16/03/2026', '17/03/2026', '02/03/2026', '02/03/2026', '02/03/2026',
    '12/03/2026', '13/03/2026', '14/03/2026', '14/03/2026', '12/03/2026',
    '13/03/2026',
  ],
  ABRIL: [
    '20/04/2026', '27/04/2026', '27/04/2026', '20/04/2026', '20/04/2026',
    '06/04/2026', '06/04/2026', '02/04/2026', '02/04/2026', '10/04/2026',
    '10/04/2026', '10/04/2026', '20/04/2026', '13/04/2026', '13/04/2026',
    '09/04/2026', '09/04/2026', '10/04/2026', '10/04/2026', '09/04/2026',
    '09/04/2026',
  ],
  MAIO: [
    '05/05/2026', '06/05/2026', '05/05/2026', '05/05/2026', '13/05/2026',
    '07/05/2026', '07/05/2026', '06/05/2026', '06/05/2026', '15/05/2026',
    '15/05/2026', '27/05/2026', '05/05/2026', '05/05/2026', '05/05/2026',
    '14/05/2026', '14/05/2026', '15/05/2026', '15/05/2026', '14/05/2026',
    '14/05/2026',
  ],
  JUNHO: [
    '22/06/2026', '29/06/2026', '29/06/2026', '23/06/2026', '22/06/2026',
    '09/06/2026', '09/06/2026', '09/06/2026', '03/06/2026', '15/06/2026',
    '15/06/2026', '15/06/2026', '19/06/2026', '18/06/2026', '16/06/2026',
    '12/06/2026', '12/06/2026', '12/06/2026', '12/06/2026', '12/06/2026',
    '12/06/2026',
  ],
  JULHO: REF_DATES_2026,
  AGOSTO: JAN_DATES,
  SETEMBRO: REF_DATES_2026,
  OUTUBRO: REF_DATES_2026,
  NOVEMBRO: REF_DATES_2026,
  DEZEMBRO: REF_DATES_2026,
};

const NOK_OVERRIDES: Partial<
  Record<
    ComplianceMonth,
    Record<string, Partial<Pick<ComplianceCheckRecord, 'crlvAno' | 'cronotacografo' | 'antt' | 'contratoLocacao'>>>
  >
> = {
  SETEMBRO: {
    OXO0552: { cronotacografo: 'NOK' },
    RLR8G79: { crlvAno: 'NOK' },
    TOU7F39: { crlvAno: 'NOK' },
    RLU3F59: { crlvAno: 'NOK' },
  },
};

export const INITIAL_COMPLIANCE_CHECKS: ComplianceCheckRecord[] = COMPLIANCE_MONTHS.flatMap(
  (month) => {
    const abbr = MONTH_ABBR[month].toLowerCase();
    const dates = MONTH_DATES_BY_FLEET[month];
    const monthNoks = NOK_OVERRIDES[month];
    return FLEET_SEED_ROWS.map((row, idx): ComplianceCheckRecord => {
      const overrides = monthNoks?.[row.plate];
      return {
        id: `chk-${abbr}-${row.plate.toLowerCase()}`,
        month,
        operation: row.operation,
        checkDate: dates[idx] ?? '01/01/2026',
        unit: row.unit,
        plate: row.plate,
        crlvAno: overrides?.crlvAno ?? 'OK',
        cronotacografo: overrides?.cronotacografo ?? 'OK',
        antt: overrides?.antt ?? 'OK',
        contratoLocacao: overrides?.contratoLocacao ?? 'OK',
        notes: '',
      };
    });
  }
);

type DocFieldKey = 'crlvAno' | 'cronotacografo' | 'antt' | 'contratoLocacao';
type SortField = 'plate' | 'operation' | 'checkDate' | 'pct';
type SortDir = 'asc' | 'desc';
type ViewMode = 'table' | 'cards';

interface DocColumnDef {
  key: DocFieldKey;
  index: number;
  label: string;
  shortLabel: string;
  cardLabel: string;
}

const BASE_DOC_COLUMNS: DocColumnDef[] = [
  {
    key: 'crlvAno',
    index: 1,
    label: 'CRLV DO ANO',
    shortLabel: 'CRLV do Ano',
    cardLabel: 'CRLV',
  },
  {
    key: 'cronotacografo',
    index: 2,
    label: 'CERTIFICADO CRONOTACÓGRAFO',
    shortLabel: 'Cronotacógrafo',
    cardLabel: 'Crono',
  },
  {
    key: 'antt',
    index: 3,
    label: 'CERTIFICADO DA ANTT',
    shortLabel: 'ANTT',
    cardLabel: 'ANTT',
  },
  {
    key: 'contratoLocacao',
    index: 4,
    label: 'CONTRATO DE LOCAÇÃO',
    shortLabel: 'Contrato Locação',
    cardLabel: 'Contr.',
  },
];

function getDocColumns(month: ComplianceMonth): DocColumnDef[] {
  const usesAet = month === 'NOVEMBRO' || month === 'DEZEMBRO';
  if (!usesAet) return BASE_DOC_COLUMNS;
  return BASE_DOC_COLUMNS.map((col) =>
    col.key === 'contratoLocacao'
      ? {
          ...col,
          label: 'AUTORIZAÇÃO ESPECIAL DE TRÂNSITO',
          shortLabel: 'Autorização Trânsito',
          cardLabel: 'AET',
        }
      : col
  );
}

export function computeRecordCompliancePct(rec: ComplianceCheckRecord): number {
  const statuses: ComplianceDocStatus[] = [
    rec.crlvAno,
    rec.cronotacografo,
    rec.antt,
    rec.contratoLocacao,
  ];
  const applicable = statuses.filter((s) => s !== 'N/A');
  if (applicable.length === 0) return 100;
  const okCount = applicable.filter((s) => s === 'OK').length;
  return (okCount / applicable.length) * 100;
}

function getRecordDocCounts(rec: ComplianceCheckRecord): {
  okCount: number;
  nokCount: number;
  applicableCount: number;
} {
  const statuses: ComplianceDocStatus[] = [
    rec.crlvAno,
    rec.cronotacografo,
    rec.antt,
    rec.contratoLocacao,
  ];
  const okCount = statuses.filter((s) => s === 'OK').length;
  const nokCount = statuses.filter((s) => s === 'NOK').length;
  return { okCount, nokCount, applicableCount: okCount + nokCount };
}

function formatPct(pct: number): string {
  return `${pct.toFixed(1).replace('.', ',')}%`;
}

function nextDocStatus(current: ComplianceDocStatus): ComplianceDocStatus {
  if (current === 'OK') return 'NOK';
  if (current === 'NOK') return 'N/A';
  return 'OK';
}

function inferOperationFromVehicle(v: Vehicle): ComplianceOperation {
  if (
    v.sector === 'Puxada' ||
    v.category === 'Tração Caminhão Trator' ||
    v.category === 'Carga Semi-Reboque'
  ) {
    return 'PUXADA';
  }
  if (v.category === 'Frota Leve' || v.sector === 'Vendas' || v.sector === 'Marketing') {
    return 'FROTA LEVE';
  }
  return 'ENTREGA';
}

function parseBrDateKey(dateStr: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function getPctTone(pct: number): {
  stroke: string;
  barClass: string;
  textClass: string;
  label: string;
  softBgClass: string;
} {
  if (pct >= 100) {
    return {
      stroke: '#059669',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-700',
      label: '100% Conforme',
      softBgClass: 'bg-emerald-50',
    };
  }
  if (pct >= 75) {
    return {
      stroke: '#D97706',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      label: 'Em Atenção',
      softBgClass: 'bg-amber-50',
    };
  }
  return {
    stroke: '#DC2626',
    barClass: 'bg-rose-600',
    textClass: 'text-rose-700',
    label: 'Abaixo da Meta',
    softBgClass: 'bg-rose-50',
  };
}

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR');
}

interface ComplianceCheckViewProps {
  records: ComplianceCheckRecord[];
  vehicles: Vehicle[];
  onAddRecords: (items: ComplianceCheckRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<ComplianceCheckRecord>) => void;
  onDeleteRecord: (id: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

interface ModalFormState {
  operation: ComplianceOperation;
  checkDate: string;
  unit: string;
  plate: string;
  crlvAno: ComplianceDocStatus;
  cronotacografo: ComplianceDocStatus;
  antt: ComplianceDocStatus;
  contratoLocacao: ComplianceDocStatus;
  notes: string;
}

export const ComplianceCheckView: React.FC<ComplianceCheckViewProps> = ({
  records,
  vehicles,
  onAddRecords,
  onUpdateRecord,
  onDeleteRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<ComplianceMonth>('JANEIRO');
  const [search, setSearch] = useState('');
  const [operationFilter, setOperationFilter] = useState<'TODAS' | ComplianceOperation>('TODAS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | 'CONFORMES' | 'NAO_CONFORMES'>('TODOS');
  const [docNokFilter, setDocNokFilter] = useState<DocFieldKey | null>(null);
  const [sortField, setSortField] = useState<SortField>('plate');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<ComplianceCheckRecord | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [form, setForm] = useState<ModalFormState>({
    operation: 'ENTREGA',
    checkDate: todayBr(),
    unit: 'Guarabira',
    plate: '',
    crlvAno: 'OK',
    cronotacografo: 'OK',
    antt: 'OK',
    contratoLocacao: 'OK',
    notes: '',
  });

  const guardWrite = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return false;
    }
    return true;
  };

  const showNotice = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const monthStats = useMemo(() => {
    const counts: Record<
      ComplianceMonth,
      { total: number; nonCompliant: number; avgPct: number }
    > = {
      JANEIRO: { total: 0, nonCompliant: 0, avgPct: 0 },
      FEVEREIRO: { total: 0, nonCompliant: 0, avgPct: 0 },
      MARÇO: { total: 0, nonCompliant: 0, avgPct: 0 },
      ABRIL: { total: 0, nonCompliant: 0, avgPct: 0 },
      MAIO: { total: 0, nonCompliant: 0, avgPct: 0 },
      JUNHO: { total: 0, nonCompliant: 0, avgPct: 0 },
      JULHO: { total: 0, nonCompliant: 0, avgPct: 0 },
      AGOSTO: { total: 0, nonCompliant: 0, avgPct: 0 },
      SETEMBRO: { total: 0, nonCompliant: 0, avgPct: 0 },
      OUTUBRO: { total: 0, nonCompliant: 0, avgPct: 0 },
      NOVEMBRO: { total: 0, nonCompliant: 0, avgPct: 0 },
      DEZEMBRO: { total: 0, nonCompliant: 0, avgPct: 0 },
    };
    const sumByMonth: Record<ComplianceMonth, number> = {
      JANEIRO: 0,
      FEVEREIRO: 0,
      MARÇO: 0,
      ABRIL: 0,
      MAIO: 0,
      JUNHO: 0,
      JULHO: 0,
      AGOSTO: 0,
      SETEMBRO: 0,
      OUTUBRO: 0,
      NOVEMBRO: 0,
      DEZEMBRO: 0,
    };

    for (const r of records) {
      if (!counts[r.month]) continue;
      const pct = computeRecordCompliancePct(r);
      counts[r.month].total += 1;
      sumByMonth[r.month] += pct;
      if (pct < 100) {
        counts[r.month].nonCompliant += 1;
      }
    }

    for (const m of COMPLIANCE_MONTHS) {
      if (counts[m].total > 0) {
        counts[m].avgPct = sumByMonth[m] / counts[m].total;
      }
    }
    return counts;
  }, [records]);

  const monthRecords = useMemo(
    () => records.filter((r) => r.month === selectedMonth),
    [records, selectedMonth]
  );

  const docColumns = useMemo(() => getDocColumns(selectedMonth), [selectedMonth]);

  const missingYearRows = useMemo(() => {
    const existingKeys = new Set(
      records.map(
        (r) => `${r.month}::${r.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`
      )
    );
    return INITIAL_COMPLIANCE_CHECKS.filter(
      (item) =>
        !existingKeys.has(
          `${item.month}::${item.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`
        )
    );
  }, [records]);

  const monthMetrics = useMemo(() => {
    const total = monthRecords.length;
    const perDoc = docColumns.map((col) => {
      let ok = 0;
      let nok = 0;
      let na = 0;
      for (const r of monthRecords) {
        const val = r[col.key];
        if (val === 'OK') ok += 1;
        else if (val === 'NOK') nok += 1;
        else na += 1;
      }
      const applicable = ok + nok;
      const pct = applicable === 0 ? (total > 0 ? 100 : 0) : (ok / applicable) * 100;
      return { ...col, ok, nok, na, applicable, pct };
    });

    if (total === 0) {
      return {
        total: 0,
        avgPct: 0,
        compliant: 0,
        nonCompliant: 0,
        totalNokItems: 0,
        perDoc,
      };
    }

    let sumPct = 0;
    let compliant = 0;
    let nonCompliant = 0;
    let totalNokItems = 0;
    for (const r of monthRecords) {
      const pct = computeRecordCompliancePct(r);
      const { nokCount } = getRecordDocCounts(r);
      sumPct += pct;
      totalNokItems += nokCount;
      if (pct >= 100) compliant += 1;
      else nonCompliant += 1;
    }

    return {
      total,
      avgPct: sumPct / total,
      compliant,
      nonCompliant,
      totalNokItems,
      perDoc,
    };
  }, [monthRecords, docColumns]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = monthRecords.filter((r) => {
      if (operationFilter !== 'TODAS' && r.operation !== operationFilter) {
        return false;
      }
      const pct = computeRecordCompliancePct(r);
      if (statusFilter === 'CONFORMES' && pct < 100) return false;
      if (statusFilter === 'NAO_CONFORMES' && pct >= 100) return false;
      if (docNokFilter && r[docNokFilter] !== 'NOK') return false;
      if (q) {
        const hay = `${r.plate} ${r.operation} ${r.unit} ${r.checkDate} ${r.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'plate') {
        cmp = a.plate.localeCompare(b.plate);
      } else if (sortField === 'operation') {
        cmp = a.operation.localeCompare(b.operation) || a.plate.localeCompare(b.plate);
      } else if (sortField === 'checkDate') {
        cmp = parseBrDateKey(a.checkDate).localeCompare(parseBrDateKey(b.checkDate));
      } else if (sortField === 'pct') {
        cmp =
          computeRecordCompliancePct(a) - computeRecordCompliancePct(b) ||
          a.plate.localeCompare(b.plate);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [monthRecords, operationFilter, statusFilter, docNokFilter, search, sortField, sortDir]);

  const filteredSummary = useMemo(() => {
    const total = filteredRows.length;
    const avgPct =
      total > 0
        ? filteredRows.reduce((acc, r) => acc + computeRecordCompliancePct(r), 0) / total
        : 0;
    const perDocPct = docColumns.map((col) => {
      let ok = 0;
      let applicable = 0;
      for (const r of filteredRows) {
        if (r[col.key] !== 'N/A') {
          applicable += 1;
          if (r[col.key] === 'OK') ok += 1;
        }
      }
      return applicable === 0 ? 100 : (ok / applicable) * 100;
    });
    return { total, avgPct, perDocPct };
  }, [filteredRows, docColumns]);

  const hasActiveFilters =
    search.trim() !== '' ||
    operationFilter !== 'TODAS' ||
    statusFilter !== 'TODOS' ||
    docNokFilter !== null;

  const clearFilters = () => {
    setSearch('');
    setOperationFilter('TODAS');
    setStatusFilter('TODOS');
    setDocNokFilter(null);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'pct' ? 'asc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-[#64748b] shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#0231cc] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#0231cc] shrink-0" />
    );
  };

  const formLivePct = useMemo(
    () =>
      computeRecordCompliancePct({
        id: 'preview',
        month: selectedMonth,
        ...form,
      }),
    [selectedMonth, form]
  );

  const openCreateModal = () => {
    if (!guardWrite()) return;
    setEditingRecord(null);
    setForm({
      operation: 'ENTREGA',
      checkDate: todayBr(),
      unit: 'Guarabira',
      plate: '',
      crlvAno: 'OK',
      cronotacografo: 'OK',
      antt: 'OK',
      contratoLocacao: 'OK',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (rec: ComplianceCheckRecord) => {
    if (!guardWrite()) return;
    setEditingRecord(rec);
    setForm({
      operation: rec.operation,
      checkDate: rec.checkDate,
      unit: rec.unit,
      plate: rec.plate,
      crlvAno: rec.crlvAno,
      cronotacografo: rec.cronotacografo,
      antt: rec.antt,
      contratoLocacao: rec.contratoLocacao,
      notes: rec.notes,
    });
    setModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardWrite()) return;
    const cleanPlate = form.plate.replace(/[^A-Z0-9-]/gi, '').toUpperCase().trim();
    if (!cleanPlate) return;

    if (editingRecord) {
      onUpdateRecord(editingRecord.id, {
        operation: form.operation,
        checkDate: form.checkDate.trim() || todayBr(),
        unit: form.unit.trim() || 'Guarabira',
        plate: cleanPlate,
        crlvAno: form.crlvAno,
        cronotacografo: form.cronotacografo,
        antt: form.antt,
        contratoLocacao: form.contratoLocacao,
        notes: form.notes.trim(),
      });
      showNotice(`Check da placa ${cleanPlate} atualizado em ${selectedMonth}.`);
    } else {
      const newRecord: ComplianceCheckRecord = {
        id: `chk-${selectedMonth.toLowerCase()}-${cleanPlate.toLowerCase()}-${Date.now()}`,
        month: selectedMonth,
        operation: form.operation,
        checkDate: form.checkDate.trim() || todayBr(),
        unit: form.unit.trim() || 'Guarabira',
        plate: cleanPlate,
        crlvAno: form.crlvAno,
        cronotacografo: form.cronotacografo,
        antt: form.antt,
        contratoLocacao: form.contratoLocacao,
        notes: form.notes.trim(),
      };
      onAddRecords([newRecord]);
      showNotice(`Placa ${cleanPlate} adicionada ao check de ${selectedMonth}.`);
    }
    setModalOpen(false);
    setEditingRecord(null);
  };

  const handleQuickRegularizeRow = (rec: ComplianceCheckRecord) => {
    if (!guardWrite()) return;
    const patch: Partial<ComplianceCheckRecord> = {};
    if (rec.crlvAno === 'NOK') patch.crlvAno = 'OK';
    if (rec.cronotacografo === 'NOK') patch.cronotacografo = 'OK';
    if (rec.antt === 'NOK') patch.antt = 'OK';
    if (rec.contratoLocacao === 'NOK') patch.contratoLocacao = 'OK';
    if (Object.keys(patch).length === 0) return;
    onUpdateRecord(rec.id, patch);
    showNotice(`Placa ${rec.plate} regularizada para 100,0%.`);
  };

  const handleCycleDocStatus = (rec: ComplianceCheckRecord, field: DocFieldKey) => {
    if (!guardWrite()) return;
    onUpdateRecord(rec.id, { [field]: nextDocStatus(rec[field]) });
  };

  const handleDeleteRow = (rec: ComplianceCheckRecord) => {
    if (!guardWrite()) return;
    onDeleteRecord(rec.id);
    showNotice(`Registro da placa ${rec.plate} removido de ${selectedMonth}.`);
  };

  const handleCopyPreviousMonth = () => {
    if (!guardWrite()) return;
    const idx = COMPLIANCE_MONTHS.indexOf(selectedMonth);
    const sourceMonth = idx > 0 ? COMPLIANCE_MONTHS[idx - 1] : 'JANEIRO';
    const sourceRows = records.filter((r) => r.month === sourceMonth);
    if (sourceRows.length === 0) {
      showNotice(`Não há registros em ${sourceMonth} para copiar.`);
      return;
    }
    const existingPlates = new Set(
      monthRecords.map((r) => r.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase())
    );
    const dateNow = todayBr();
    const toCreate: ComplianceCheckRecord[] = sourceRows
      .filter((r) => !existingPlates.has(r.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()))
      .map((r, i) => ({
        ...r,
        id: `chk-${selectedMonth.toLowerCase()}-${r.plate.toLowerCase()}-${Date.now()}-${i}`,
        month: selectedMonth,
        checkDate: dateNow,
      }));
    if (toCreate.length === 0) {
      showNotice(`Todas as placas de ${sourceMonth} já estão em ${selectedMonth}.`);
      return;
    }
    onAddRecords(toCreate);
    showNotice(`${toCreate.length} placas copiadas de ${sourceMonth} para ${selectedMonth}.`);
  };

  const handleImportFleetVehicles = () => {
    if (!guardWrite()) return;
    const existingPlates = new Set(
      monthRecords.map((r) => r.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase())
    );
    const dateNow = todayBr();
    const toCreate: ComplianceCheckRecord[] = vehicles
      .filter((v) => !existingPlates.has(v.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()))
      .map((v, i) => {
        const op = inferOperationFromVehicle(v);
        const isLight = op === 'FROTA LEVE';
        return {
          id: `chk-${selectedMonth.toLowerCase()}-${v.plate.toLowerCase()}-${Date.now()}-${i}`,
          month: selectedMonth,
          operation: op,
          checkDate: dateNow,
          unit: 'Guarabira',
          plate: v.plate.toUpperCase(),
          crlvAno: 'OK',
          cronotacografo: isLight ? 'N/A' : 'OK',
          antt: isLight ? 'N/A' : 'OK',
          contratoLocacao: v.ownership === 'Terceiro' ? 'OK' : 'N/A',
          notes: '',
        };
      });
    if (toCreate.length === 0) {
      showNotice(`Todos os veículos cadastrados já constam no check de ${selectedMonth}.`);
      return;
    }
    onAddRecords(toCreate);
    showNotice(`${toCreate.length} veículos da frota carregados em ${selectedMonth}.`);
  };

  const handleFillYear2026 = () => {
    if (!guardWrite()) return;
    if (missingYearRows.length === 0) {
      showNotice('Todos os meses de JANEIRO a DEZEMBRO já estão preenchidos.');
      return;
    }
    onAddRecords(missingYearRows);
    showNotice(
      `${missingYearRows.length} registros adicionados para completar JANEIRO a DEZEMBRO.`
    );
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const monthsWithData = COMPLIANCE_MONTHS.filter(
      (m) => m === selectedMonth || records.some((r) => r.month === m)
    );
    const targetMonths = monthsWithData.length > 0 ? monthsWithData : [selectedMonth];

    for (const month of targetMonths) {
      const col4Label = getDocColumns(month)[3].label;
      const rows = records
        .filter((r) => r.month === month)
        .map((r) => ({
          OPERAÇÃO: r.operation,
          DATA: r.checkDate,
          UNIDADE: r.unit,
          PLACA: r.plate,
          'DOCUMENTOS OBRIGATÓRIOS': formatPct(computeRecordCompliancePct(r)),
          'CRLV DO ANO': r.crlvAno,
          'CERTIFICADO CRONOTACÓGRAFO': r.cronotacografo,
          'CERTIFICADO DA ANTT': r.antt,
          [col4Label]: r.contratoLocacao,
          OBSERVAÇÃO: r.notes || '',
        }));

      const ws = XLSX.utils.json_to_sheet(
        rows.length > 0
          ? rows
          : [
              {
                OPERAÇÃO: '',
                DATA: '',
                UNIDADE: '',
                PLACA: '',
                'DOCUMENTOS OBRIGATÓRIOS': '0,0%',
                'CRLV DO ANO': '',
                'CERTIFICADO CRONOTACÓGRAFO': '',
                'CERTIFICADO DA ANTT': '',
                [col4Label]: '',
                OBSERVAÇÃO: '',
              },
            ]
      );
      ws['!cols'] = [
        { wch: 14 },
        { wch: 13 },
        { wch: 14 },
        { wch: 12 },
        { wch: 24 },
        { wch: 15 },
        { wch: 26 },
        { wch: 22 },
        { wch: 22 },
        { wch: 28 },
      ];
      XLSX.utils.book_append_sheet(wb, ws, month.slice(0, 31));
    }

    XLSX.writeFile(wb, `1.1_Item_5_Check_Documentacao_Fora_Conformidade_${selectedMonth}.xlsx`);
    showNotice('Planilha Excel exportada com sucesso.');
  };

  const renderDocToggle = (
    rec: ComplianceCheckRecord,
    field: DocFieldKey,
    compactLabel?: string
  ) => {
    const val = rec[field];
    const next = nextDocStatus(val);

    const styleClass =
      val === 'OK'
        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200/90'
        : val === 'NOK'
          ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300'
          : 'bg-[#F4F6F9] hover:bg-[#E8ECF2] text-[#475569] border-slate-200';

    return (
      <button
        type="button"
        onClick={() => handleCycleDocStatus(rec, field)}
        title={`Alternar status (${val} → ${next})`}
        className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2455F5] ${styleClass}`}
      >
        {val === 'OK' ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 stroke-[2.5]" />
        ) : val === 'NOK' ? (
          <X className="w-3.5 h-3.5 text-rose-600 shrink-0 stroke-[2.5]" />
        ) : (
          <Minus className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
        )}
        <span className={compactLabel ? 'flex items-center gap-1 min-w-0 truncate' : ''}>
          {compactLabel ? (
            <>
              <span className="font-semibold text-[#475569] truncate">{compactLabel}:</span>
              <span>{val}</span>
            </>
          ) : (
            val
          )}
        </span>
      </button>
    );
  };

  // SVG radial gauge dimensions
  const ringSize = 112;
  const ringStroke = 10;
  const ringRadius = (ringSize - ringStroke) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, monthMetrics.avgPct));
  const ringDashOffset =
    ringCircumference - (ringCircumference * (monthMetrics.total > 0 ? clampedPct : 0)) / 100;
  const overallTone =
    monthMetrics.total > 0
      ? getPctTone(monthMetrics.avgPct)
      : {
          stroke: '#CBD5E1',
          barClass: 'bg-slate-300',
          textClass: 'text-[#475569]',
          label: 'Sem registros',
          softBgClass: 'bg-slate-50',
        };

  return (
    <div className="flex-1 flex flex-col gap-4 py-0.5">
      {/* Executive Compliance Overview Panel (Single-Elevation, Clean Hairline Dividers) */}
      <section
        aria-label="Resumo percentual do Check de Conformidade"
        className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
          {/* Radial Percentage Gauge */}
          <div className="lg:col-span-4 p-5 flex items-center gap-5">
            <div className="relative shrink-0 w-[108px] h-[108px]">
              <svg
                viewBox={`0 0 ${ringSize} ${ringSize}`}
                className="w-full h-full -rotate-90"
                role="img"
                aria-label={`Conformidade documental de ${selectedMonth}: ${formatPct(monthMetrics.avgPct)}`}
              >
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke="#E8EEF6"
                  strokeWidth={ringStroke}
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke={overallTone.stroke}
                  strokeWidth={ringStroke}
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono-tabular text-[1.18rem] font-extrabold text-[#012499] leading-none">
                  {monthMetrics.total > 0 ? `${Math.round(clampedPct)}%` : '—'}
                </span>
                <span className="text-[10px] font-semibold text-[#475569] mt-1 font-mono-tabular">
                  {monthMetrics.total > 0 ? formatPct(clampedPct) : '0,0%'}
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#475569]">
                Índice de {selectedMonth.charAt(0) + selectedMonth.slice(1).toLowerCase()}
              </div>
              <h2 className="font-display text-lg font-bold text-[#012499] leading-tight mt-0.5">
                {monthMetrics.total > 0 ? formatPct(monthMetrics.avgPct) : 'Sem dados'}
              </h2>
              <div className={`mt-1.5 text-xs font-semibold flex items-center gap-1.5 ${overallTone.textClass}`}>
                {monthMetrics.total > 0 && monthMetrics.avgPct >= 100 ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : monthMetrics.total > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{overallTone.label}</span>
              </div>
              <p className="text-xs text-[#475569] mt-1 font-mono-tabular">
                {monthMetrics.total} veículos · {monthMetrics.totalNokItems} item(ns) NOK
              </p>
            </div>
          </div>

          {/* Quick Interactive Counters */}
          <div className="lg:col-span-3 p-4 sm:p-5 grid grid-cols-2 gap-x-4 gap-y-4 content-center">
            <div>
              <div className="text-[11px] font-semibold text-[#475569]">Checados</div>
              <div className="font-mono-tabular text-2xl font-bold text-[#012499] leading-tight mt-0.5">
                {String(monthMetrics.total).padStart(2, '0')}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-[#475569]">Itens NOK</div>
              <div
                className={`font-mono-tabular text-2xl font-bold leading-tight mt-0.5 ${
                  monthMetrics.totalNokItems > 0 ? 'text-rose-700' : 'text-[#0b1f3b]'
                }`}
              >
                {String(monthMetrics.totalNokItems).padStart(2, '0')}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'CONFORMES' ? 'TODOS' : 'CONFORMES'))
              }
              className={`text-left rounded-xl px-2.5 py-2 -mx-2.5 transition-colors cursor-pointer ${
                statusFilter === 'CONFORMES' ? 'bg-emerald-50' : 'hover:bg-slate-50'
              }`}
              title="Filtrar apenas veículos 100% conformes"
            >
              <div className="text-[11px] font-semibold text-emerald-700">
                100% conformes
              </div>
              <div className="font-mono-tabular text-xl font-bold text-emerald-700 leading-tight mt-0.5">
                {String(monthMetrics.compliant).padStart(2, '0')}
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === 'NAO_CONFORMES' ? 'TODOS' : 'NAO_CONFORMES'
                )
              }
              className={`text-left rounded-xl px-2.5 py-2 -mx-2.5 transition-colors cursor-pointer ${
                statusFilter === 'NAO_CONFORMES' ? 'bg-rose-50' : 'hover:bg-slate-50'
              }`}
              title="Filtrar apenas veículos fora de conformidade"
            >
              <div className="text-[11px] font-semibold text-rose-700">
                Pendências
              </div>
              <div className="font-mono-tabular text-xl font-bold text-rose-700 leading-tight mt-0.5">
                {String(monthMetrics.nonCompliant).padStart(2, '0')}
              </div>
            </button>
          </div>

          {/* 4 Mandatory Document Progress Bars */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-center gap-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#475569]">
              <span>Conformidade por documento obrigatório</span>
              <span>Clique para filtrar NOK</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
              {monthMetrics.perDoc.map((docItem) => {
                const tone =
                  monthMetrics.total > 0
                    ? getPctTone(docItem.pct)
                    : {
                        barClass: 'bg-slate-200',
                        textClass: 'text-[#64748b]',
                      };
                const isSelected = docNokFilter === docItem.key;
                return (
                  <button
                    key={docItem.key}
                    type="button"
                    onClick={() =>
                      setDocNokFilter((prev) =>
                        prev === docItem.key ? null : docItem.key
                      )
                    }
                    className={`text-left rounded-lg px-2 py-1.5 -mx-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-rose-50 ring-1 ring-rose-300' : 'hover:bg-[#F7FAFE]'
                    }`}
                    title={`Filtrar veículos com NOK em ${docItem.label}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0b1f3b] truncate">
                        {docItem.index}. {docItem.shortLabel}
                      </span>
                      <span
                        className={`font-mono-tabular font-bold whitespace-nowrap ${
                          docItem.nok > 0 ? 'text-rose-700' : tone.textClass
                        }`}
                      >
                        {monthMetrics.total > 0 ? formatPct(docItem.pct) : '—'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E8EEF6] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ease-out ${tone.barClass}`}
                        style={{
                          width: monthMetrics.total > 0 ? `${Math.max(0, Math.min(100, docItem.pct))}%` : '0%',
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular text-[#475569]">
                      <span>
                        {docItem.ok}/{docItem.applicable} OK
                      </span>
                      <span>
                        {docItem.nok > 0 ? `${docItem.nok} NOK` : docItem.na > 0 ? `${docItem.na} N/A` : 'Regular'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Matrix Workspace */}
      <section className="flex-1 flex flex-col rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
        {/* Navy Action Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.015em] text-white">
              Check de Documentos Obrigatórios — {selectedMonth}
            </h2>
            <p className="text-xs text-blue-100/90 mt-0.5">
              Alterne cada item entre OK, NOK e N/A para recalcular o percentual em tempo real
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {missingYearRows.length > 0 && (
              <button
                type="button"
                onClick={handleFillYear2026}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                title="Preencher registros faltantes de JANEIRO a DEZEMBRO"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Preencher Jan–Dez ({missingYearRows.length})</span>
              </button>
            )}

            {selectedMonth !== 'JANEIRO' && (
              <button
                type="button"
                onClick={handleCopyPreviousMonth}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar mês anterior</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleImportFleetVehicles}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Carregar frota</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-[#012499] text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Novo check</span>
            </button>
          </div>
        </div>

        {/* 12-Month Tabs Strip with Micro Percentage Progress Bars */}
        <div className="px-4 py-2 bg-[#F4F8FD] border-b border-slate-200/90 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max" role="tablist" aria-label="Meses do ano">
            {COMPLIANCE_MONTHS.map((month) => {
              const active = selectedMonth === month;
              const stats = monthStats[month];
              const barColor =
                stats.total === 0
                  ? 'bg-transparent'
                  : stats.avgPct >= 100
                    ? active
                      ? 'bg-emerald-300'
                      : 'bg-emerald-500'
                    : stats.avgPct >= 75
                      ? active
                        ? 'bg-amber-300'
                        : 'bg-amber-500'
                      : active
                        ? 'bg-rose-300'
                        : 'bg-rose-500';
              return (
                <button
                  key={month}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedMonth(month)}
                  className={`relative flex flex-col items-center px-3 pt-1.5 pb-2 rounded-xl text-[11.5px] font-bold transition-all cursor-pointer whitespace-nowrap min-w-[68px] ${
                    active
                      ? 'bg-[#0231cc] text-white shadow-[0_2px_8px_rgba(2,49,204,0.28)]'
                      : 'text-[#0b1f3b] hover:bg-white hover:text-[#012499]'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <span>{MONTH_ABBR[month]}</span>
                    {stats.total > 0 && (
                      <span
                        className={`font-mono-tabular text-[10.5px] font-semibold ${
                          active
                            ? 'text-blue-200'
                            : stats.nonCompliant > 0
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {Math.round(stats.avgPct)}%
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-1 h-[3px] w-full rounded-full ${
                      stats.total > 0
                        ? active
                          ? 'bg-white/25'
                          : 'bg-slate-200'
                        : 'bg-transparent'
                    } overflow-hidden`}
                  >
                    <span
                      className={`block h-full rounded-full ${barColor}`}
                      style={{
                        width: stats.total > 0 ? `${Math.max(8, Math.round(stats.avgPct))}%` : '0%',
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search, Operation Segmented Filter & View Mode Toolbar */}
        <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5 bg-white">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar placa, unidade ou observação..."
                className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 text-xs font-medium text-[#012499] placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0b1f3b] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F1F5F9] border border-slate-200">
              {(['TODAS', 'ENTREGA', 'PUXADA', 'FROTA LEVE'] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setOperationFilter(op)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    operationFilter === op
                      ? 'bg-white text-[#012499] shadow-xs'
                      : 'text-[#475569] hover:text-[#012499]'
                  }`}
                >
                  {op === 'TODAS' ? 'Todas' : op}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-[#0231cc] text-[11px] font-bold hover:bg-blue-100 cursor-pointer whitespace-nowrap"
              >
                <FilterX className="w-3.5 h-3.5" />
                <span>Limpar filtros</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden xl:flex items-center gap-2 text-[11px] font-medium text-[#475569]">
              <span>Legenda:</span>
              <span className="font-semibold text-emerald-700">OK Conforme</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-rose-700">NOK Pendência</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#475569]">N/A Não aplicável</span>
            </div>

            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-[#F1F5F9] border border-slate-200"
              role="group"
              aria-label="Modo de exibição"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white text-[#012499] shadow-xs'
                    : 'text-[#475569] hover:text-[#012499]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Tabela</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#012499] shadow-xs'
                    : 'text-[#475569] hover:text-[#012499]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cartões</span>
              </button>
            </div>
          </div>
        </div>

        {feedbackMsg && (
          <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              aria-label="Fechar aviso"
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Content: Table or Cards */}
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-9 h-9 text-[#64748b] mx-auto mb-2" />
            <p className="text-sm font-bold text-[#012499]">
              Nenhum check registrado para {selectedMonth}
              {hasActiveFilters ? ' com os filtros atuais' : ''}.
            </p>
            <p className="text-xs text-[#475569] mt-1">
              Adicione um novo registro, copie o mês anterior ou carregue todos os veículos cadastrados na frota.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-[#012499] text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  <span>Limpar filtros</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo check</span>
              </button>
              {missingYearRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleFillYear2026}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Preencher Jan–Dez ({missingYearRows.length})</span>
                </button>
              )}
              {selectedMonth !== 'JANEIRO' && monthRecords.length === 0 && (
                <button
                  type="button"
                  onClick={handleCopyPreviousMonth}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EEF4FC] text-[#012499] text-xs font-bold hover:bg-[#DFEBFB] transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar mês anterior</span>
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <div className="flex-1 overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#F4F8FD] border-b border-slate-200 text-[11px] font-bold text-[#012499]">
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('plate')}
                      className="inline-flex items-center gap-1 hover:text-[#1445EB] cursor-pointer"
                    >
                      <span>Placa</span>
                      {renderSortIcon('plate')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('operation')}
                      className="inline-flex items-center gap-1 hover:text-[#1445EB] cursor-pointer"
                    >
                      <span>Operação · Unidade</span>
                      {renderSortIcon('operation')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('checkDate')}
                      className="inline-flex items-center gap-1 hover:text-[#1445EB] cursor-pointer"
                    >
                      <span>Data</span>
                      {renderSortIcon('checkDate')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 min-w-[155px] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('pct')}
                      className="inline-flex items-center gap-1 hover:text-[#1445EB] cursor-pointer"
                    >
                      <span>Conformidade (%)</span>
                      {renderSortIcon('pct')}
                    </button>
                  </th>
                  {docColumns.map((col) => (
                    <th
                      key={col.key}
                      className="py-2.5 px-2 text-center whitespace-nowrap min-w-[104px]"
                      title={col.label}
                    >
                      <span className="font-mono-tabular text-[#475569] mr-1">
                        {col.index}.
                      </span>
                      <span>{col.shortLabel}</span>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 whitespace-nowrap">Obs.</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRows.map((rec) => {
                  const pct = computeRecordCompliancePct(rec);
                  const { okCount, nokCount, applicableCount } = getRecordDocCounts(rec);
                  const tone = getPctTone(pct);
                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        nokCount === 0
                          ? 'hover:bg-[#F7FAFE]'
                          : 'bg-rose-50/35 hover:bg-rose-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono-tabular font-extrabold text-[#012499] whitespace-nowrap text-[13px]">
                        {rec.plate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[#0b1f3b]">{rec.operation}</div>
                        <div className="text-[11px] text-[#475569]">{rec.unit}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular font-medium text-[#0b1f3b] whitespace-nowrap">
                        {rec.checkDate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className={`font-mono-tabular font-extrabold ${tone.textClass}`}>
                            {formatPct(pct)}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#475569]">
                            {okCount}/{applicableCount}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#E8EEF6] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ease-out ${tone.barClass}`}
                            style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                          />
                        </div>
                      </td>
                      {docColumns.map((col) => (
                        <td key={col.key} className="py-2 px-2 text-center">
                          {renderDocToggle(rec, col.key)}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-[#475569] max-w-[180px] truncate" title={rec.notes || ''}>
                        {rec.notes || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {nokCount > 0 && (
                            <button
                              type="button"
                              onClick={() => handleQuickRegularizeRow(rec)}
                              title="Marcar todos os itens NOK como OK (100%)"
                              aria-label={`Regularizar placa ${rec.plate} para 100%`}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                            >
                              <CheckCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            title="Editar check"
                            aria-label={`Editar check da placa ${rec.plate}`}
                            className="p-1.5 rounded-lg text-[#475569] hover:text-[#1445EB] hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(rec)}
                            title="Remover linha"
                            aria-label={`Remover check da placa ${rec.plate}`}
                            className="p-1.5 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#F4F8FD] border-t border-slate-200 text-xs font-bold text-[#012499]">
                  <td colSpan={3} className="py-2.5 px-4 whitespace-nowrap">
                    Média geral ({filteredSummary.total} {filteredSummary.total === 1 ? 'veículo' : 'veículos'})
                  </td>
                  <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                    <span className={getPctTone(filteredSummary.avgPct).textClass}>
                      {formatPct(filteredSummary.avgPct)}
                    </span>
                  </td>
                  {docColumns.map((col, idx) => (
                    <td
                      key={col.key}
                      className={`py-2.5 px-2 text-center font-mono-tabular whitespace-nowrap ${
                        getPctTone(filteredSummary.perDocPct[idx]).textClass
                      }`}
                    >
                      {formatPct(filteredSummary.perDocPct[idx])}
                    </td>
                  ))}
                  <td colSpan={2} className="py-2.5 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredRows.map((rec) => {
              const pct = computeRecordCompliancePct(rec);
              const { okCount, nokCount, applicableCount } = getRecordDocCounts(rec);
              const tone = getPctTone(pct);

              return (
                <article
                  key={rec.id}
                  className={`rounded-xl border p-4 flex flex-col gap-3 transition-colors ${
                    nokCount === 0
                      ? 'bg-white border-slate-200/90 hover:border-[#0231cc]/35'
                      : 'bg-rose-50/25 border-rose-200 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono-tabular text-base font-extrabold text-[#012499] leading-tight">
                        {rec.plate}
                      </div>
                      <div className="text-[11px] text-[#475569] mt-0.5 truncate">
                        {rec.operation} · {rec.unit} · {rec.checkDate}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className={`font-mono-tabular text-base font-extrabold leading-tight ${tone.textClass}`}>
                        {formatPct(pct)}
                      </div>
                      <div className="font-mono-tabular text-[10.5px] text-[#475569]">
                        {okCount}/{applicableCount} OK
                      </div>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[#E8EEF6] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-out ${tone.barClass}`}
                      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {docColumns.map((col) => (
                      <div key={col.key}>
                        {renderDocToggle(rec, col.key, col.cardLabel)}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#475569] truncate" title={rec.notes || ''}>
                      {rec.notes || 'Sem observação'}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      {nokCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleQuickRegularizeRow(rec)}
                          title="Regularizar todos para OK"
                          aria-label={`Regularizar placa ${rec.plate}`}
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        title="Editar"
                        aria-label={`Editar placa ${rec.plate}`}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-[#1445EB] hover:bg-blue-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(rec)}
                        title="Remover"
                        aria-label={`Remover placa ${rec.plate}`}
                        className="p-1.5 rounded-lg text-[#475569] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Check Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-extrabold text-white">
                  {editingRecord ? 'Editar Check Documental' : 'Novo Check Documental'}
                </h3>
                <p className="text-xs text-blue-100/90">
                  Mês de referência: {selectedMonth}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#012499] mb-1">
                    Placa do Veículo *
                  </label>
                  <input
                    type="text"
                    required
                    list="compliance-fleet-plates"
                    value={form.plate}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      const found = vehicles.find(
                        (v) => v.plate.toUpperCase() === val.trim()
                      );
                      setForm((prev) => ({
                        ...prev,
                        plate: val,
                        operation: found ? inferOperationFromVehicle(found) : prev.operation,
                      }));
                    }}
                    placeholder="Ex: SLB4A26"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono-tabular text-xs font-bold text-[#012499] placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                  <datalist id="compliance-fleet-plates">
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.plate}>
                        {v.plate} — {v.manufacturerModel}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#012499] mb-1">
                    Operação
                  </label>
                  <select
                    value={form.operation}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        operation: e.target.value as ComplianceOperation,
                      }))
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-[#012499] bg-white focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  >
                    <option value="ENTREGA">ENTREGA</option>
                    <option value="PUXADA">PUXADA</option>
                    <option value="FROTA LEVE">FROTA LEVE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#012499] mb-1">
                    Data do Check
                  </label>
                  <input
                    type="text"
                    value={form.checkDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, checkDate: e.target.value }))
                    }
                    placeholder="DD/MM/AAAA"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono-tabular text-xs font-semibold text-[#012499] placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#012499] mb-1">
                    Unidade / Base
                  </label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, unit: e.target.value }))
                    }
                    placeholder="Guarabira"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-[#012499] placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-[#012499]">
                    Documentos Obrigatórios
                  </span>
                  <span
                    className={`font-mono-tabular text-xs font-extrabold ${
                      getPctTone(formLivePct).textClass
                    }`}
                  >
                    Resultado: {formatPct(formLivePct)}
                  </span>
                </div>
                <div className="space-y-2">
                  {docColumns.map((col) => (
                    <div
                      key={col.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-[#F8FAFC]"
                    >
                      <span className="text-xs font-semibold text-[#0b1f3b]">
                        <span className="font-mono-tabular text-[#475569] mr-1.5">
                          {col.index}.
                        </span>
                        {col.shortLabel}
                      </span>
                      <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-slate-200">
                        {(['OK', 'NOK', 'N/A'] as const).map((statusOption) => {
                          const selected = form[col.key] === statusOption;
                          const activeClass =
                            statusOption === 'OK'
                              ? 'bg-emerald-600 text-white'
                              : statusOption === 'NOK'
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-600 text-white';
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  [col.key]: statusOption,
                                }))
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                selected
                                  ? activeClass
                                  : 'text-[#475569] hover:text-[#0b1f3b] hover:bg-slate-100'
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#012499] mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Ex: Aguardando renovação do cronotacógrafo..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-[#012499] placeholder:text-[#64748b] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#475569] hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white text-xs font-bold hover:brightness-110 cursor-pointer"
                >
                  {editingRecord ? 'Salvar alterações' : 'Registrar check'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
