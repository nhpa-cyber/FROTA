import {
  ComplianceCheckRecord,
  ComplianceMonth,
  ConformityReviewStatus,
  DocumentConformityConfig,
  DocumentConformityReview,
  DocumentConformitySnapshot,
  LegalizedDocumentRecord,
  ManagementToolType,
  Vehicle,
  VehicleBlockRecord,
  VehicleDocumentRecord,
} from '../types/fleet';
import { getDaysToExpiryInfo } from '../utils/expiryCountdown';

export const CONFORMITY_MONTHS: ComplianceMonth[] = [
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

export const MONTH_SHORT_LABELS: Record<ComplianceMonth, string> = {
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

export const MANAGEMENT_TOOLS: ManagementToolType[] = [
  'PDCA',
  '5W2H',
  'Ishikawa (6M)',
  '5 Porquês',
  'Matriz GUT',
];

export const REVIEW_STATUSES: ConformityReviewStatus[] = [
  'Em andamento',
  'Concluída',
  'Validada DPO',
];

export const CONFORMITY_DOC_TYPES = [
  'CRLV',
  'Cronotacógrafo',
  'ANTT',
  'Contrato de Locação',
  'IPVA',
  'Alvará Sanitário',
  'Extintor',
  'Geral (Todos os Docs)',
] as const;

export const CFD_CONFIG_ID = 'cfd-cfg-main';
const utf8Encoder = new TextEncoder();

function trimStr(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function fitJsonWithinBytes(
  buildObj: (limits: { a: number; b: number; c: number }) => Record<string, unknown>,
  maxBytes = 475
): string {
  let a = 120;
  let b = 120;
  let c = 100;
  let json = JSON.stringify(buildObj({ a, b, c }));
  while (utf8Encoder.encode(json).length > maxBytes && (a > 24 || b > 24 || c > 20)) {
    a = Math.max(24, Math.floor(a * 0.8));
    b = Math.max(24, Math.floor(b * 0.8));
    c = Math.max(20, Math.floor(c * 0.8));
    json = JSON.stringify(buildObj({ a, b, c }));
  }
  return json;
}

export function serializeConformityConfig(config: DocumentConformityConfig): string {
  return JSON.stringify({
    k: 'cfg',
    t: Number.isFinite(config.targetMaxNcPct)
      ? Math.max(0, Math.min(100, Number(config.targetMaxNcPct.toFixed(1))))
      : 5,
    o: trimStr(config.ownerName || 'Gestão de Frota Brejo', 60),
  });
}

export function parseConformityConfig(
  docs: LegalizedDocumentRecord[]
): DocumentConformityConfig {
  const cfgDoc = docs.find((d) => d.id === CFD_CONFIG_ID);
  if (cfgDoc?.notes) {
    try {
      const parsed = JSON.parse(cfgDoc.notes) as {
        k?: string;
        t?: number;
        o?: string;
      };
      if (parsed.k === 'cfg') {
        return {
          id: cfgDoc.id,
          targetMaxNcPct:
            typeof parsed.t === 'number' && Number.isFinite(parsed.t)
              ? Math.max(0, Math.min(100, parsed.t))
              : 5,
          ownerName: parsed.o || 'Gestão de Frota Brejo',
        };
      }
    } catch {
      // ignore parse errors
    }
  }
  return {
    targetMaxNcPct: 5,
    ownerName: 'Gestão de Frota Brejo',
  };
}

export function serializeSnapshotNotes(snap: {
  month: ComplianceMonth;
  totalChecked: number;
  nonCompliantCount: number;
  nonConformityPct: number;
  mainDriverDoc: string;
  notes: string;
}): string {
  return fitJsonWithinBytes(({ a }) => ({
    k: 'snap',
    m: snap.month,
    tot: Math.max(0, Math.round(snap.totalChecked)),
    nok: Math.max(0, Math.round(snap.nonCompliantCount)),
    nc: Number(Math.max(0, Math.min(100, snap.nonConformityPct)).toFixed(1)),
    doc: trimStr(snap.mainDriverDoc, 32),
    obs: trimStr(snap.notes, a + 80),
  }));
}

export function serializeReviewNotes(rev: {
  month: ComplianceMonth;
  tool: ManagementToolType;
  status: ConformityReviewStatus;
  focusDoc: string;
  ncPctAtReview: string;
  responsible: string;
  rootCause: string;
  actionPlan: string;
  verificationResult: string;
}): string {
  return fitJsonWithinBytes(({ a, b, c }) => ({
    k: 'rev',
    m: rev.month,
    t: rev.tool,
    s: rev.status,
    d: trimStr(rev.focusDoc, 30),
    nc: trimStr(rev.ncPctAtReview, 12),
    r: trimStr(rev.responsible, 36),
    c: trimStr(rev.rootCause, a),
    a: trimStr(rev.actionPlan, b),
    v: trimStr(rev.verificationResult, c),
  }));
}

export function parseConformitySnapshots(
  docs: LegalizedDocumentRecord[]
): DocumentConformitySnapshot[] {
  const list: DocumentConformitySnapshot[] = [];
  for (const doc of docs) {
    if (!doc.id.startsWith('cfd-snap-') && !doc.notes.includes('"k":"snap"')) continue;
    try {
      const p = JSON.parse(doc.notes) as {
        k?: string;
        m?: ComplianceMonth;
        tot?: number;
        nok?: number;
        nc?: number;
        doc?: string;
        obs?: string;
      };
      if (p.k !== 'snap') continue;
      const month = CONFORMITY_MONTHS.includes(p.m as ComplianceMonth)
        ? (p.m as ComplianceMonth)
        : 'DEZEMBRO';
      list.push({
        id: doc.id,
        month,
        referenceDate: doc.referenceDate || doc.uploadedAt || '',
        totalChecked: Number(p.tot) || 0,
        nonCompliantCount: Number(p.nok) || 0,
        nonConformityPct: Number(p.nc) || 0,
        mainDriverDoc: p.doc || 'Geral',
        notes: p.obs || '',
        source: 'manual',
      });
    } catch {
      // ignore invalid
    }
  }
  return list;
}

export function parseConformityReviews(
  docs: LegalizedDocumentRecord[]
): DocumentConformityReview[] {
  const list: DocumentConformityReview[] = [];
  for (const doc of docs) {
    if (!doc.id.startsWith('cfd-rev-') && !doc.notes.includes('"k":"rev"')) continue;
    try {
      const p = JSON.parse(doc.notes) as {
        k?: string;
        m?: ComplianceMonth;
        t?: ManagementToolType;
        s?: ConformityReviewStatus;
        d?: string;
        nc?: string;
        r?: string;
        c?: string;
        a?: string;
        v?: string;
      };
      if (p.k !== 'rev') continue;
      const month = CONFORMITY_MONTHS.includes(p.m as ComplianceMonth)
        ? (p.m as ComplianceMonth)
        : 'DEZEMBRO';
      const tool = MANAGEMENT_TOOLS.includes(p.t as ManagementToolType)
        ? (p.t as ManagementToolType)
        : 'PDCA';
      const status = REVIEW_STATUSES.includes(p.s as ConformityReviewStatus)
        ? (p.s as ConformityReviewStatus)
        : 'Em andamento';
      list.push({
        id: doc.id,
        month,
        reviewDate: doc.referenceDate || doc.uploadedAt || '',
        tool,
        focusDoc: p.d || 'Geral',
        ncPctAtReview: p.nc || doc.uploadedAt || '0,0%',
        responsible: p.r || 'Gestão de Frota',
        status,
        rootCause: p.c || '',
        actionPlan: p.a || '',
        verificationResult: p.v || '',
        fileName: doc.fileDataUrl ? doc.fileName : undefined,
        fileType: doc.fileDataUrl ? doc.fileType : undefined,
        fileDataUrl: doc.fileDataUrl,
      });
    } catch {
      // ignore invalid
    }
  }
  return list.sort((a, b) => b.id.localeCompare(a.id));
}

export interface MonthlyConformityPoint {
  month: ComplianceMonth;
  shortLabel: string;
  totalChecked: number;
  compliantCount: number;
  nonCompliantCount: number;
  nonConformityPct: number | null;
  conformityPct: number | null;
  source: 'snapshot' | 'checks' | 'fleet-live' | 'empty';
  snapshotId?: string;
  mainDriverDoc: string;
  notes: string;
  reviewsCount: number;
  deltaFromPrev: number | null;
}

export interface DocTypeBreakdownItem {
  docType: string;
  totalApplicable: number;
  nonCompliantCount: number;
  nonConformityPct: number;
}

export interface NonCompliantItemDetail {
  id: string;
  plate: string;
  model: string;
  sector: string;
  docType: string;
  expiryOrInfo: string;
  origin: 'Cadastro/Vencimento' | 'Check 1.1.5' | 'Bloqueio';
  severity: 'Vencido / NOK' | 'Bloqueado' | 'A vencer';
}

export interface DocumentConformitySummary {
  currentNcPct: number;
  currentConformityPct: number;
  totalEvaluatedItems: number;
  totalNonCompliantItems: number;
  activeBlocksCount: number;
  monthlySeries: MonthlyConformityPoint[];
  docBreakdown: DocTypeBreakdownItem[];
  nonCompliantDetails: NonCompliantItemDetail[];
  reviewsTotal: number;
  reviewsCompleted: number;
}

export function getCurrentComplianceMonth(): ComplianceMonth {
  const idx = new Date().getMonth();
  return CONFORMITY_MONTHS[idx] ?? 'DEZEMBRO';
}

export function computeDocumentConformitySummary(params: {
  vehicles: Vehicle[];
  documents: VehicleDocumentRecord[];
  complianceChecks: ComplianceCheckRecord[];
  blockRecords: VehicleBlockRecord[];
  conformityDocs: LegalizedDocumentRecord[];
}): DocumentConformitySummary {
  const { vehicles, documents, complianceChecks, blockRecords, conformityDocs } = params;

  const snapshots = parseConformitySnapshots(conformityDocs);
  const reviews = parseConformityReviews(conformityDocs);

  const snapshotByMonth = new Map<ComplianceMonth, DocumentConformitySnapshot>();
  for (const s of snapshots) {
    snapshotByMonth.set(s.month, s);
  }

  // 1. Live Fleet Documentary Audit (vehicles.expiryDates + documents + active blocks)
  const nonCompliantDetails: NonCompliantItemDetail[] = [];
  const vehicleByPlate = new Map(vehicles.map((v) => [v.plate.toUpperCase(), v]));

  const fieldMappings: Array<{
    field: keyof Vehicle['expiryDates'];
    label: string;
  }> = [
    { field: 'crlv', label: 'CRLV' },
    { field: 'cronotacografo', label: 'Cronotacógrafo' },
    { field: 'antt', label: 'ANTT' },
    { field: 'ipva', label: 'IPVA' },
    { field: 'alvaraSanitario', label: 'Alvará Sanitário' },
    { field: 'extintor', label: 'Extintor' },
  ];

  const docStats = new Map<string, { applicable: number; nonCompliant: number }>();
  const ensureStat = (label: string) => {
    let entry = docStats.get(label);
    if (!entry) {
      entry = { applicable: 0, nonCompliant: 0 };
      docStats.set(label, entry);
    }
    return entry;
  };

  let fleetCheckedItems = 0;
  let fleetNonCompliantItems = 0;
  const seenFleetPair = new Set<string>();

  for (const v of vehicles) {
    for (const { field, label } of fieldMappings) {
      const raw = (v.expiryDates?.[field] || '').trim();
      if (!raw || raw === 'N/A' || raw === 'Não informado') continue;
      const info = getDaysToExpiryInfo(raw);
      if (!info) continue;

      const stat = ensureStat(label);
      stat.applicable += 1;
      fleetCheckedItems += 1;
      seenFleetPair.add(`${v.plate.toUpperCase()}::${label}`);

      if (info.diffDays <= 0) {
        stat.nonCompliant += 1;
        fleetNonCompliantItems += 1;
        nonCompliantDetails.push({
          id: `veh-${v.id}-${field}`,
          plate: v.plate,
          model: v.manufacturerModel || v.model,
          sector: v.sector,
          docType: label,
          expiryOrInfo: `${raw} (${info.label})`,
          origin: 'Cadastro/Vencimento',
          severity: 'Vencido / NOK',
        });
      }
    }
  }

  for (const d of documents) {
    const label = d.type === 'Alvará Vigilância Sanitária' ? 'Alvará Sanitário' : d.type;
    const pairKey = `${d.plate.toUpperCase()}::${label}`;
    if (!seenFleetPair.has(pairKey)) {
      const stat = ensureStat(label);
      stat.applicable += 1;
      fleetCheckedItems += 1;
      if (d.status === 'Vencido') {
        stat.nonCompliant += 1;
        fleetNonCompliantItems += 1;
        const veh = vehicleByPlate.get(d.plate.toUpperCase());
        nonCompliantDetails.push({
          id: `doc-${d.id}`,
          plate: d.plate,
          model: d.model || veh?.manufacturerModel || '',
          sector: d.sector,
          docType: label,
          expiryOrInfo: d.expiryDate || 'Vencido',
          origin: 'Cadastro/Vencimento',
          severity: 'Vencido / NOK',
        });
      }
    }
  }

  const activeBlocks = blockRecords.filter((b) => b.blockStatus === 'Bloqueado');
  for (const b of activeBlocks) {
    const veh = vehicleByPlate.get(b.plate.toUpperCase());
    nonCompliantDetails.push({
      id: `blk-${b.id}`,
      plate: b.plate,
      model: veh?.manufacturerModel || veh?.model || 'Veículo da Frota',
      sector: veh?.sector || 'Frota',
      docType: b.docType,
      expiryOrInfo: `${b.reason} · Bloq. ${b.blockedAt || ''}`.trim(),
      origin: 'Bloqueio',
      severity: 'Bloqueado',
    });
  }

  // Also add NOK items from complianceChecks into docStats if not already counted
  const currentMonth = getCurrentComplianceMonth();
  const currentMonthChecks = complianceChecks.filter((c) => c.month === currentMonth);
  const checkFieldDefs: Array<{
    key: 'crlvAno' | 'cronotacografo' | 'antt' | 'contratoLocacao';
    label: string;
  }> = [
    { key: 'crlvAno', label: 'CRLV' },
    { key: 'cronotacografo', label: 'Cronotacógrafo' },
    { key: 'antt', label: 'ANTT' },
    { key: 'contratoLocacao', label: 'Contrato de Locação' },
  ];

  for (const chk of currentMonthChecks) {
    for (const { key, label } of checkFieldDefs) {
      const val = chk[key];
      if (val === 'N/A') continue;
      if (val === 'NOK') {
        const veh = vehicleByPlate.get(chk.plate.toUpperCase());
        nonCompliantDetails.push({
          id: `chk-${chk.id}-${key}`,
          plate: chk.plate,
          model: veh?.manufacturerModel || chk.operation,
          sector: veh?.sector || chk.operation,
          docType: label,
          expiryOrInfo: `NOK no check de ${chk.month}`,
          origin: 'Check 1.1.5',
          severity: 'Vencido / NOK',
        });
      }
    }
  }

  // Build 12-month series combining:
  // 1) Manual snapshot (if recorded by user for that month)
  // 2) Live complianceChecks (1.1.5 checks for that month)
  // 3) For current month if neither exists, live fleet expiry audit
  const monthlySeries: MonthlyConformityPoint[] = [];
  let prevPct: number | null = null;

  for (const month of CONFORMITY_MONTHS) {
    const snap = snapshotByMonth.get(month);
    const checks = complianceChecks.filter((c) => c.month === month);
    const monthReviews = reviews.filter((r) => r.month === month);

    let totalChecked = 0;
    let nonCompliantCount = 0;
    let nonConformityPct: number | null = null;
    let source: MonthlyConformityPoint['source'] = 'empty';
    let mainDriverDoc = '—';
    let notes = '';
    let snapshotId: string | undefined;

    if (snap) {
      totalChecked = snap.totalChecked;
      nonCompliantCount = snap.nonCompliantCount;
      nonConformityPct = snap.nonConformityPct;
      source = 'snapshot';
      mainDriverDoc = snap.mainDriverDoc || 'Geral';
      notes = snap.notes;
      snapshotId = snap.id;
    } else if (checks.length > 0) {
      let nok = 0;
      let applicable = 0;
      const docNokCounts = new Map<string, number>();
      for (const c of checks) {
        for (const { key, label } of checkFieldDefs) {
          const st = c[key];
          if (st === 'N/A') continue;
          applicable += 1;
          if (st === 'NOK') {
            nok += 1;
            docNokCounts.set(label, (docNokCounts.get(label) || 0) + 1);
          }
        }
      }
      totalChecked = applicable;
      nonCompliantCount = nok;
      nonConformityPct = applicable > 0 ? Number(((nok / applicable) * 100).toFixed(1)) : 0;
      source = 'checks';
      const topDoc = Array.from(docNokCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      mainDriverDoc = topDoc ? topDoc[0] : 'Todos Conformes';
      notes = `${checks.length} veículo(s) verificados no check mensal`;
    } else if (month === currentMonth && fleetCheckedItems > 0) {
      totalChecked = fleetCheckedItems;
      nonCompliantCount = fleetNonCompliantItems;
      nonConformityPct = Number(((fleetNonCompliantItems / fleetCheckedItems) * 100).toFixed(1));
      source = 'fleet-live';
      const topDoc = Array.from(docStats.entries()).sort(
        (a, b) => b[1].nonCompliant - a[1].nonCompliant
      )[0];
      mainDriverDoc = topDoc && topDoc[1].nonCompliant > 0 ? topDoc[0] : 'Todos Conformes';
      notes = 'Leitura automática dos vencimentos da frota';
    }

    const deltaFromPrev =
      nonConformityPct !== null && prevPct !== null
        ? Number((nonConformityPct - prevPct).toFixed(1))
        : null;
    if (nonConformityPct !== null) {
      prevPct = nonConformityPct;
    }

    monthlySeries.push({
      month,
      shortLabel: MONTH_SHORT_LABELS[month],
      totalChecked,
      compliantCount: Math.max(0, totalChecked - nonCompliantCount),
      nonCompliantCount,
      nonConformityPct,
      conformityPct:
        nonConformityPct !== null ? Number((100 - nonConformityPct).toFixed(1)) : null,
      source,
      snapshotId,
      mainDriverDoc,
      notes,
      reviewsCount: monthReviews.length,
      deltaFromPrev,
    });
  }

  // Also incorporate Contrato de Locação from complianceChecks if any
  for (const c of complianceChecks) {
    if (c.contratoLocacao === 'N/A') continue;
    const stat = ensureStat('Contrato de Locação');
    stat.applicable += 1;
    if (c.contratoLocacao === 'NOK') stat.nonCompliant += 1;
  }

  const docBreakdown: DocTypeBreakdownItem[] = Array.from(docStats.entries())
    .map(([docType, st]) => ({
      docType,
      totalApplicable: st.applicable,
      nonCompliantCount: st.nonCompliant,
      nonConformityPct:
        st.applicable > 0 ? Number(((st.nonCompliant / st.applicable) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.nonConformityPct - a.nonConformityPct || b.nonCompliantCount - a.nonCompliantCount);

  const currentPoint =
    monthlySeries.find((m) => m.month === currentMonth && m.nonConformityPct !== null) ||
    [...monthlySeries].reverse().find((m) => m.nonConformityPct !== null);

  const totalEvaluatedItems =
    currentPoint && currentPoint.totalChecked > 0 ? currentPoint.totalChecked : fleetCheckedItems;
  const totalNonCompliantItems =
    currentPoint && currentPoint.nonConformityPct !== null
      ? currentPoint.nonCompliantCount
      : fleetNonCompliantItems;

  const currentNcPct =
    currentPoint && currentPoint.nonConformityPct !== null
      ? currentPoint.nonConformityPct
      : fleetCheckedItems > 0
        ? Number(((fleetNonCompliantItems / fleetCheckedItems) * 100).toFixed(1))
        : 0;

  return {
    currentNcPct,
    currentConformityPct: Number(Math.max(0, 100 - currentNcPct).toFixed(1)),
    totalEvaluatedItems,
    totalNonCompliantItems,
    activeBlocksCount: activeBlocks.length,
    monthlySeries,
    docBreakdown,
    nonCompliantDetails,
    reviewsTotal: reviews.length,
    reviewsCompleted: reviews.filter(
      (r) => r.status === 'Concluída' || r.status === 'Validada DPO'
    ).length,
  };
}
