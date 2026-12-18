import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileText,
  Layers,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import {
  ComplianceCheckRecord,
  ComplianceMonth,
  ConformityReviewStatus,
  LegalizedDocumentRecord,
  ManagementToolType,
  Vehicle,
  VehicleBlockRecord,
  VehicleDocumentRecord,
} from '../types/fleet';
import {
  CFD_CONFIG_ID,
  CONFORMITY_DOC_TYPES,
  CONFORMITY_MONTHS,
  MANAGEMENT_TOOLS,
  MonthlyConformityPoint,
  REVIEW_STATUSES,
  computeDocumentConformitySummary,
  getCurrentComplianceMonth,
  parseConformityConfig,
  parseConformityReviews,
  serializeConformityConfig,
  serializeReviewNotes,
  serializeSnapshotNotes,
} from '../data/documentConformity';
import { MAX_LEGALIZED_FILE_BYTES } from '../services/fleetFirestore';
import { DocumentPreviewContent } from './DocumentPreviewContent';

interface DocumentConformityViewProps {
  vehicles: Vehicle[];
  documents: VehicleDocumentRecord[];
  complianceChecks: ComplianceCheckRecord[];
  blockRecords: VehicleBlockRecord[];
  conformityDocs: LegalizedDocumentRecord[];
  onAddRecords: (items: LegalizedDocumentRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<LegalizedDocumentRecord>) => void;
  onDeleteRecord: (id: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type ConformitySubTab = 'timeline' | 'tools' | 'items';

const TOOL_BADGE_STYLES: Record<ManagementToolType, string> = {
  PDCA: 'bg-blue-50 text-[#0231cc] border-blue-200',
  '5W2H': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Ishikawa (6M)': 'bg-amber-50 text-amber-900 border-amber-200',
  '5 Porquês': 'bg-purple-50 text-purple-800 border-purple-200',
  'Matriz GUT': 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const STATUS_BADGE_STYLES: Record<ConformityReviewStatus, string> = {
  'Em andamento': 'bg-amber-100 text-amber-900 border-amber-200',
  Concluída: 'bg-blue-100 text-[#0231cc] border-blue-200',
  'Validada DPO': 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

function formatPctBr(val: number): string {
  return `${val.toFixed(1).replace('.', ',')}%`;
}

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Erro ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

export const DocumentConformityView: React.FC<DocumentConformityViewProps> = ({
  vehicles,
  documents,
  complianceChecks,
  blockRecords,
  conformityDocs,
  onAddRecords,
  onUpdateRecord,
  onDeleteRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [subTab, setSubTab] = useState<ConformitySubTab>('timeline');
  const [selectedMonthChart, setSelectedMonthChart] = useState<ComplianceMonth | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters for Tools tab
  const [toolFilter, setToolFilter] = useState<'TODAS' | ManagementToolType>('TODAS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | ConformityReviewStatus>('TODOS');
  const [reviewSearch, setReviewSearch] = useState('');

  // Filters for Non-Compliant items tab
  const [itemSearch, setItemSearch] = useState('');

  // Config Modal
  const config = useMemo(() => parseConformityConfig(conformityDocs), [conformityDocs]);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [draftTargetNc, setDraftTargetNc] = useState<string>(String(config.targetMaxNcPct));
  const [draftOwnerName, setDraftOwnerName] = useState<string>(config.ownerName);

  // Snapshot Modal
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [editingSnapshotId, setEditingSnapshotId] = useState<string | null>(null);
  const [snapMonth, setSnapMonth] = useState<ComplianceMonth>(getCurrentComplianceMonth());
  const [snapRefDate, setSnapRefDate] = useState<string>(todayBr());
  const [snapTotal, setSnapTotal] = useState<string>('0');
  const [snapNok, setSnapNok] = useState<string>('0');
  const [snapMainDoc, setSnapMainDoc] = useState<string>('CRLV');
  const [snapNotes, setSnapNotes] = useState<string>('');

  // Review Modal
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [revMonth, setRevMonth] = useState<ComplianceMonth>(getCurrentComplianceMonth());
  const [revDate, setRevDate] = useState<string>(todayBr());
  const [revTool, setRevTool] = useState<ManagementToolType>('PDCA');
  const [revFocusDoc, setRevFocusDoc] = useState<string>('CRLV');
  const [revNcPct, setRevNcPct] = useState<string>('0,0%');
  const [revResp, setRevResp] = useState<string>('Gestão de Frota Brejo');
  const [revStatus, setRevStatus] = useState<ConformityReviewStatus>('Em andamento');
  const [revRootCause, setRevRootCause] = useState<string>('');
  const [revActionPlan, setRevActionPlan] = useState<string>('');
  const [revVerification, setRevVerification] = useState<string>('');
  const [revFileName, setRevFileName] = useState<string>('');
  const [revFileType, setRevFileType] = useState<string>('');
  const [revFileSize, setRevFileSize] = useState<number>(0);
  const [revFileDataUrl, setRevFileDataUrl] = useState<string>('');
  const reviewFileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<LegalizedDocumentRecord | null>(null);

  const summary = useMemo(
    () =>
      computeDocumentConformitySummary({
        vehicles,
        documents,
        complianceChecks,
        blockRecords,
        conformityDocs,
      }),
    [vehicles, documents, complianceChecks, blockRecords, conformityDocs]
  );

  const reviews = useMemo(() => parseConformityReviews(conformityDocs), [conformityDocs]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const guardWrite = (): boolean => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return false;
    }
    return true;
  };

  // Filtered reviews
  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    return reviews.filter((r) => {
      if (toolFilter !== 'TODAS' && r.tool !== toolFilter) return false;
      if (statusFilter !== 'TODOS' && r.status !== statusFilter) return false;
      if (selectedMonthChart && r.month !== selectedMonthChart) return false;
      if (q) {
        const hay = `${r.tool} ${r.month} ${r.focusDoc} ${r.responsible} ${r.rootCause} ${r.actionPlan} ${r.verificationResult}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reviews, toolFilter, statusFilter, selectedMonthChart, reviewSearch]);

  // Filtered non-compliant items
  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return summary.nonCompliantDetails.filter((item) => {
      if (!q) return true;
      return `${item.plate} ${item.model} ${item.sector} ${item.docType} ${item.expiryOrInfo} ${item.origin}`
        .toLowerCase()
        .includes(q);
    });
  }, [summary.nonCompliantDetails, itemSearch]);

  const openConfigModal = () => {
    if (!guardWrite()) return;
    setDraftTargetNc(String(config.targetMaxNcPct));
    setDraftOwnerName(config.ownerName);
    setConfigModalOpen(true);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardWrite()) return;
    const parsedTarget = Number(draftTargetNc.replace(',', '.'));
    const validTarget = Number.isFinite(parsedTarget)
      ? Math.max(0, Math.min(100, Number(parsedTarget.toFixed(1))))
      : 5;
    const notesJson = serializeConformityConfig({
      targetMaxNcPct: validTarget,
      ownerName: draftOwnerName.trim() || 'Gestão de Frota Brejo',
    });

    const existing = conformityDocs.find((d) => d.id === CFD_CONFIG_ID);
    if (existing) {
      onUpdateRecord(existing.id, {
        notes: notesJson,
        expiryDate: `${validTarget}%`,
        referenceDate: todayBr(),
      });
    } else {
      onAddRecords([
        {
          id: CFD_CONFIG_ID,
          folder: 'CONFORMIDADE DOCUMENTAL',
          subfolder: '',
          fileName: 'config-conformidade-documental.json',
          fileType: 'application/json',
          fileSize: notesJson.length,
          plate: 'META',
          expiryDate: `${validTarget}%`,
          referenceDate: todayBr(),
          notes: notesJson,
          uploadedAt: todayBr(),
        },
      ]);
    }
    setConfigModalOpen(false);
    showToast(`Meta de Não Conformidade atualizada para ≤ ${formatPctBr(validTarget)}.`);
  };

  const openSnapshotModal = (point?: MonthlyConformityPoint) => {
    if (!guardWrite()) return;
    const targetMonth = point?.month || selectedMonthChart || getCurrentComplianceMonth();
    const matchedPoint =
      point || summary.monthlySeries.find((m) => m.month === targetMonth);

    setEditingSnapshotId(matchedPoint?.snapshotId || null);
    setSnapMonth(targetMonth);
    setSnapRefDate(todayBr());
    setSnapTotal(String(matchedPoint?.totalChecked || summary.totalEvaluatedItems || 0));
    setSnapNok(String(matchedPoint?.nonCompliantCount || summary.totalNonCompliantItems || 0));
    setSnapMainDoc(
      matchedPoint?.mainDriverDoc && matchedPoint.mainDriverDoc !== '—'
        ? matchedPoint.mainDriverDoc
        : 'CRLV'
    );
    setSnapNotes(matchedPoint?.notes || '');
    setSnapshotModalOpen(true);
  };

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardWrite()) return;
    const total = Math.max(1, Math.round(Number(snapTotal) || 0));
    const nok = Math.max(0, Math.min(total, Math.round(Number(snapNok) || 0)));
    const ncPct = Number(((nok / total) * 100).toFixed(1));
    const notesJson = serializeSnapshotNotes({
      month: snapMonth,
      totalChecked: total,
      nonCompliantCount: nok,
      nonConformityPct: ncPct,
      mainDriverDoc: snapMainDoc,
      notes: snapNotes.trim(),
    });

    const existingForMonth =
      (editingSnapshotId && conformityDocs.find((d) => d.id === editingSnapshotId)) ||
      conformityDocs.find(
        (d) =>
          (d.id.startsWith('cfd-snap-') || d.notes.includes('"k":"snap"')) &&
          d.plate === snapMonth
      );

    if (existingForMonth) {
      onUpdateRecord(existingForMonth.id, {
        fileName: `Medição ${snapMonth} (${formatPctBr(ncPct)} NC)`,
        plate: snapMonth,
        expiryDate: `${ncPct.toFixed(1)}%`,
        referenceDate: snapRefDate.trim() || todayBr(),
        notes: notesJson,
        uploadedAt: todayBr(),
      });
    } else {
      onAddRecords([
        {
          id: `cfd-snap-${snapMonth.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`,
          folder: 'CONFORMIDADE DOCUMENTAL',
          subfolder: '',
          fileName: `Medição ${snapMonth} (${formatPctBr(ncPct)} NC)`,
          fileType: 'application/x-pb-cfd-snapshot',
          fileSize: notesJson.length,
          plate: snapMonth,
          expiryDate: `${ncPct.toFixed(1)}%`,
          referenceDate: snapRefDate.trim() || todayBr(),
          notes: notesJson,
          uploadedAt: todayBr(),
        },
      ]);
    }
    setSnapshotModalOpen(false);
    showToast(`Medição de ${snapMonth} (${formatPctBr(ncPct)} NC) salva no histórico.`);
  };

  const openNewReviewModal = (preset?: {
    month?: ComplianceMonth;
    focusDoc?: string;
    rootCause?: string;
  }) => {
    if (!guardWrite()) return;
    setEditingReviewId(null);
    const targetMonth = preset?.month || selectedMonthChart || getCurrentComplianceMonth();
    const point = summary.monthlySeries.find((m) => m.month === targetMonth);
    const currentPct =
      point && point.nonConformityPct !== null
        ? formatPctBr(point.nonConformityPct)
        : formatPctBr(summary.currentNcPct);

    setRevMonth(targetMonth);
    setRevDate(todayBr());
    setRevTool('PDCA');
    setRevFocusDoc(preset?.focusDoc || 'CRLV');
    setRevNcPct(currentPct);
    setRevResp(config.ownerName || 'Gestão de Frota Brejo');
    setRevStatus('Em andamento');
    setRevRootCause(preset?.rootCause || '');
    setRevActionPlan('');
    setRevVerification('');
    setRevFileName('');
    setRevFileType('');
    setRevFileSize(0);
    setRevFileDataUrl('');
    setReviewModalOpen(true);
  };

  const openEditReviewModal = (rev: (typeof reviews)[number]) => {
    if (!guardWrite()) return;
    setEditingReviewId(rev.id);
    setRevMonth(rev.month);
    setRevDate(rev.reviewDate || todayBr());
    setRevTool(rev.tool);
    setRevFocusDoc(rev.focusDoc);
    setRevNcPct(rev.ncPctAtReview);
    setRevResp(rev.responsible);
    setRevStatus(rev.status);
    setRevRootCause(rev.rootCause);
    setRevActionPlan(rev.actionPlan);
    setRevVerification(rev.verificationResult);
    setRevFileName(rev.fileName || '');
    setRevFileType(rev.fileType || '');
    setRevFileSize(0);
    setRevFileDataUrl(rev.fileDataUrl || '');
    setReviewModalOpen(true);
  };

  const handleReviewFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_LEGALIZED_FILE_BYTES) {
      showToast('Arquivo excede o limite de 15 MB.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setRevFileName(file.name);
    setRevFileType(file.type || 'application/octet-stream');
    setRevFileSize(file.size);
    setRevFileDataUrl(dataUrl);
  };

  const handleSaveReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guardWrite()) return;
    const notesJson = serializeReviewNotes({
      month: revMonth,
      tool: revTool,
      status: revStatus,
      focusDoc: revFocusDoc,
      ncPctAtReview: revNcPct.trim() || formatPctBr(summary.currentNcPct),
      responsible: revResp.trim() || 'Gestão de Frota',
      rootCause: revRootCause.trim() || 'Análise documental em revisão',
      actionPlan: revActionPlan.trim() || 'Regularização e bloqueio preventivo',
      verificationResult: revVerification.trim() || 'Em acompanhamento DPO',
    });

    const displayName = `${revTool} · ${revFocusDoc} (${revMonth})`.slice(0, 180);

    if (editingReviewId) {
      onUpdateRecord(editingReviewId, {
        fileName: revFileName || displayName,
        fileType: revFileDataUrl ? revFileType : 'application/x-pb-cfd-review',
        fileSize: revFileSize || notesJson.length,
        plate: revMonth,
        expiryDate: `${revTool}|${revStatus}`.slice(0, 40),
        referenceDate: revDate.trim() || todayBr(),
        uploadedAt: revNcPct.trim().slice(0, 40),
        notes: notesJson,
        fileDataUrl: revFileDataUrl || '',
      });
      showToast(`Revisão (${revTool}) atualizada com sucesso.`);
    } else {
      onAddRecords([
        {
          id: `cfd-rev-${Date.now()}`,
          folder: 'CONFORMIDADE DOCUMENTAL',
          subfolder: '',
          fileName: revFileName || displayName,
          fileType: revFileDataUrl ? revFileType : 'application/x-pb-cfd-review',
          fileSize: revFileSize || notesJson.length,
          plate: revMonth,
          expiryDate: `${revTool}|${revStatus}`.slice(0, 40),
          referenceDate: revDate.trim() || todayBr(),
          uploadedAt: revNcPct.trim().slice(0, 40),
          notes: notesJson,
          fileDataUrl: revFileDataUrl || undefined,
        },
      ]);
      showToast(`Revisão (${revTool}) registrada em 1.1.5 Conformidade Documental.`);
    }
    setReviewModalOpen(false);
    setSubTab('tools');
  };

  const handleQuickStatusAdvance = (
    rev: (typeof reviews)[number],
    nextStatus: ConformityReviewStatus
  ) => {
    if (!guardWrite()) return;
    const notesJson = serializeReviewNotes({
      month: rev.month,
      tool: rev.tool,
      status: nextStatus,
      focusDoc: rev.focusDoc,
      ncPctAtReview: rev.ncPctAtReview,
      responsible: rev.responsible,
      rootCause: rev.rootCause,
      actionPlan: rev.actionPlan,
      verificationResult: rev.verificationResult,
    });
    onUpdateRecord(rev.id, {
      expiryDate: `${rev.tool}|${nextStatus}`.slice(0, 40),
      notes: notesJson,
    });
    showToast(`Status da revisão atualizado para "${nextStatus}".`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const monthlyRows = summary.monthlySeries.map((m) => ({
      MÊS: m.month,
      ORIGEM:
        m.source === 'snapshot'
          ? 'Medição Registrada'
          : m.source === 'checks'
            ? 'Checks 1.1.5'
            : m.source === 'fleet-live'
              ? 'Cadastro / Frota Atual'
              : 'Sem medição',
      'ITENS VERIFICADOS': m.totalChecked,
      CONFORMES: m.compliantCount,
      'NÃO CONFORMES': m.nonCompliantCount,
      '% NÃO CONFORMIDADE':
        m.nonConformityPct !== null ? formatPctBr(m.nonConformityPct) : '—',
      'META MÁXIMA (%)': formatPctBr(config.targetMaxNcPct),
      'SITUAÇÃO META':
        m.nonConformityPct === null
          ? 'Pendente'
          : m.nonConformityPct <= config.targetMaxNcPct
            ? 'Dentro da Meta'
            : 'Acima da Meta',
      'PRINCIPAL DESVIO': m.mainDriverDoc,
      'REVISÕES GESTÃO': m.reviewsCount,
      OBSERVAÇÕES: m.notes || '',
    }));

    const reviewRows = reviews.map((r) => ({
      MÊS: r.month,
      DATA: r.reviewDate,
      FERRAMENTA: r.tool,
      'DOCUMENTO / FOCO': r.focusDoc,
      '% NC NA REVISÃO': r.ncPctAtReview,
      RESPONSÁVEL: r.responsible,
      STATUS: r.status,
      'CAUSA RAIZ / ANÁLISE': r.rootCause,
      'PLANO DE AÇÃO': r.actionPlan,
      'RESULTADO / VERIFICAÇÃO': r.verificationResult,
    }));

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(monthlyRows),
      'Evolucao_NC'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        reviewRows.length > 0
          ? reviewRows
          : [{ AVISO: 'Nenhuma revisão com ferramenta de gestão cadastrada ainda.' }]
      ),
      'Ferramentas_Gestao'
    );
    XLSX.writeFile(wb, `1_1_5_Conformidade_Documental_${todayBr().replace(/\//g, '-')}.xlsx`);
  };

  // Chart calculations (SVG max scale)
  const chartMaxPct = useMemo(() => {
    const maxData = Math.max(
      config.targetMaxNcPct * 1.5,
      ...summary.monthlySeries.map((m) => m.nonConformityPct ?? 0),
      15
    );
    return Math.min(100, Math.ceil(maxData / 5) * 5);
  }, [summary.monthlySeries, config.targetMaxNcPct]);

  const currentMonthPoint = useMemo(() => {
    const cur = getCurrentComplianceMonth();
    return (
      summary.monthlySeries.find((m) => m.month === cur && m.nonConformityPct !== null) ||
      [...summary.monthlySeries].reverse().find((m) => m.nonConformityPct !== null)
    );
  }, [summary.monthlySeries]);

  const isWithinGoal = summary.currentNcPct <= config.targetMaxNcPct;

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Hero / Verification Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white p-4 sm:p-5 shadow-[0_8px_22px_rgba(7,43,94,0.18)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-blue-200">
              <span>Bloco 1 · Item 1.1.5 · DPO Pilar Frota</span>
              <span>·</span>
              <span>Meta Máxima de NC: ≤ {formatPctBr(config.targetMaxNcPct)}</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
              1.1.5 CONFORMIDADE DOCUMENTAL
            </h2>
            <p className="text-xs sm:text-[0.82rem] text-blue-100/90 max-w-2xl">
              % de não conformidade rastreado ao longo do tempo e revisado com ferramentas de
              gestão (PDCA, 5W2H, Ishikawa, 5 Porquês e Matriz GUT).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openConfigModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Meta DPO ({formatPctBr(config.targetMaxNcPct)})</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
            <button
              type="button"
              onClick={() => openSnapshotModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-[#022BB0] hover:bg-blue-50 text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Registrar Medição</span>
            </button>
            <button
              type="button"
              onClick={() => openNewReviewModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Revisão Gestão</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              % Não Conformidade Atual
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                isWithinGoal
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {isWithinGoal ? 'Dentro da Meta' : 'Acima da Meta'}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-extrabold font-mono-tabular ${
                isWithinGoal ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatPctBr(summary.currentNcPct)}
            </span>
            {currentMonthPoint?.deltaFromPrev !== null &&
              currentMonthPoint?.deltaFromPrev !== undefined && (
                <span
                  className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-tabular ${
                    currentMonthPoint.deltaFromPrev <= 0
                      ? 'text-emerald-600'
                      : 'text-red-600'
                  }`}
                >
                  {currentMonthPoint.deltaFromPrev <= 0 ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingUp className="w-3.5 h-3.5" />
                  )}
                  {currentMonthPoint.deltaFromPrev > 0 ? '+' : ''}
                  {formatPctBr(currentMonthPoint.deltaFromPrev)} vs mês ant.
                </span>
              )}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Ref.: {currentMonthPoint?.month || getCurrentComplianceMonth()} · Meta ≤{' '}
            {formatPctBr(config.targetMaxNcPct)}
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              % Conformidade Documental
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono-tabular text-[#012499]">
            {formatPctBr(summary.currentConformityPct)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {Math.max(0, summary.totalEvaluatedItems - summary.totalNonCompliantItems)} de{' '}
            {summary.totalEvaluatedItems} itens avaliados em conformidade
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Itens Não Conformes
            </span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold font-mono-tabular text-amber-600">
              {summary.totalNonCompliantItems}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              ({summary.activeBlocksCount} bloqueios ativos)
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.nonCompliantDetails.length} desvios detalhados na frota atual
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ferramentas de Gestão
            </span>
            <Wrench className="w-4 h-4 text-[#2455F5]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold font-mono-tabular text-[#2455F5]">
              {summary.reviewsTotal}
            </span>
            <span className="text-xs font-semibold text-emerald-700">
              {summary.reviewsCompleted} concluídas
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            PDCA, 5W2H, Ishikawa, 5 Porquês e Matriz GUT registrados
          </p>
        </div>
      </section>

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EAF1FA] border border-[#D6E2F2] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('timeline')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
              subTab === 'timeline'
                ? 'bg-[#022BB0] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#012499] hover:bg-white/80'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Evolução % Não Conformidade</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tools')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
              subTab === 'tools'
                ? 'bg-[#022BB0] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#012499] hover:bg-white/80'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Revisões com Ferramentas de Gestão ({reviews.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('items')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
              subTab === 'items'
                ? 'bg-[#022BB0] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#012499] hover:bg-white/80'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Não Conformidades Detectadas ({summary.nonCompliantDetails.length})</span>
          </button>
        </div>

        {selectedMonthChart && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-[#0231cc]">
            <span>Mês selecionado: {selectedMonthChart}</span>
            <button
              type="button"
              onClick={() => setSelectedMonthChart(null)}
              className="p-0.5 hover:bg-blue-100 rounded cursor-pointer"
              title="Limpar filtro de mês"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: TIMELINE & STRATIFICATION */}
      {subTab === 'timeline' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Monthly Bar + Trend Chart */}
            <div className="xl:col-span-8 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    Rastreamento Temporal — % de Não Conformidade Documental
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Clique em qualquer mês para filtrar ou registrar medição/revisão
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                    ≤ {formatPctBr(config.targetMaxNcPct)} (Meta)
                  </span>
                  <span className="inline-flex items-center gap-1 text-red-600">
                    <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
                    Acima da Meta
                  </span>
                </div>
              </div>

              <div className="relative h-56 pt-6 pb-2 px-1">
                {/* Dashed Meta Line */}
                <div
                  className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-amber-500/80 z-10 flex justify-end"
                  style={{
                    bottom: `${Math.min(92, Math.max(8, (config.targetMaxNcPct / chartMaxPct) * 100))}%`,
                  }}
                >
                  <span className=" -mt-5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold font-mono-tabular">
                    Meta {formatPctBr(config.targetMaxNcPct)}
                  </span>
                </div>

                <div className="h-full grid grid-cols-12 gap-1.5 sm:gap-2 items-end">
                  {summary.monthlySeries.map((pt) => {
                    const pct = pt.nonConformityPct;
                    const hasVal = pct !== null;
                    const heightPct = hasVal
                      ? Math.max(6, Math.min(100, (pct / chartMaxPct) * 100))
                      : 0;
                    const isGoalOk = hasVal && pct <= config.targetMaxNcPct;
                    const isSelected = selectedMonthChart === pt.month;

                    return (
                      <button
                        key={pt.month}
                        type="button"
                        onClick={() =>
                          setSelectedMonthChart(isSelected ? null : pt.month)
                        }
                        className={`h-full flex flex-col items-center justify-end group cursor-pointer rounded-lg p-1 transition-colors ${
                          isSelected ? 'bg-blue-50 ring-1 ring-[#2455F5]' : 'hover:bg-slate-50'
                        }`}
                        title={
                          hasVal
                            ? `${pt.month}: ${formatPctBr(pct)} NC (${pt.nonCompliantCount}/${pt.totalChecked})`
                            : `${pt.month}: Sem medição registrada`
                        }
                      >
                        <div className="flex-1 w-full flex flex-col items-center justify-end">
                          {hasVal ? (
                            <>
                              <span
                                className={`text-[10px] font-extrabold font-mono-tabular mb-1 ${
                                  isGoalOk ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {pct.toFixed(1).replace('.', ',')}%
                              </span>
                              <div
                                className={`w-full max-w-[32px] rounded-t-md transition-all ${
                                  isGoalOk
                                    ? 'bg-gradient-to-t from-emerald-600 to-emerald-400'
                                    : 'bg-gradient-to-t from-red-600 to-rose-400'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </>
                          ) : (
                            <div className="w-full max-w-[32px] h-1.5 rounded bg-slate-200/80" />
                          )}
                        </div>
                        <span className="mt-1.5 text-[10px] font-bold text-slate-600">
                          {pt.shortLabel}
                        </span>
                        {pt.reviewsCount > 0 && (
                          <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-[#2455F5]" title={`${pt.reviewsCount} revisão(ões) de gestão`} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Breakdown by Document Type */}
            <div className="xl:col-span-4 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    Não Conformidade por Documento
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Ofensores acumulados para priorização
                  </p>
                </div>
                <Layers className="w-4 h-4 text-[#2455F5]" />
              </div>

              <div className="space-y-3 flex-1">
                {summary.docBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    Nenhum documento avaliado ainda na frota.
                  </p>
                ) : (
                  summary.docBreakdown.map((item) => {
                    const high = item.nonConformityPct > config.targetMaxNcPct;
                    return (
                      <div key={item.docType} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#012499]">
                            {item.docType}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-bold text-slate-700">
                            {item.nonCompliantCount}/{item.totalApplicable} ·{' '}
                            <span className={high ? 'text-red-600' : 'text-emerald-700'}>
                              {formatPctBr(item.nonConformityPct)}
                            </span>
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              high ? 'bg-red-500' : 'bg-emerald-500'
                            }`}
                            style={{
                              width: `${Math.max(
                                item.nonConformityPct > 0 ? 6 : 0,
                                Math.min(100, item.nonConformityPct)
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Monthly Tracking Table */}
          <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-4 py-3 bg-[#022BB0] text-white flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold">
                Histórico Mensal de % Não Conformidade Documental
              </h3>
              <span className="text-[11px] text-blue-200">
                Fonte automática: Checks 1.1.5, Vencimentos da Frota e Medições Salvas
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4">Mês</th>
                    <th className="py-2.5 px-3">Fonte</th>
                    <th className="py-2.5 px-3 text-right">Verificados</th>
                    <th className="py-2.5 px-3 text-right">Não Conformes</th>
                    <th className="py-2.5 px-3 text-right">% Não Conf.</th>
                    <th className="py-2.5 px-3">Variação</th>
                    <th className="py-2.5 px-3">Principal Desvio</th>
                    <th className="py-2.5 px-3">Revisões Gestão</th>
                    <th className="py-2.5 px-3">Meta (≤ {formatPctBr(config.targetMaxNcPct)})</th>
                    <th className="py-2.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.monthlySeries.map((row) => {
                    const hasData = row.nonConformityPct !== null;
                    const okGoal =
                      hasData && row.nonConformityPct! <= config.targetMaxNcPct;

                    return (
                      <tr
                        key={row.month}
                        className={`hover:bg-blue-50/35 transition-colors ${
                          selectedMonthChart === row.month ? 'bg-blue-50/50' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 font-bold text-[#012499] whitespace-nowrap">
                          {row.month}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                          {row.source === 'snapshot'
                            ? 'Medição salva'
                            : row.source === 'checks'
                              ? 'Checks 1.1.5'
                              : row.source === 'fleet-live'
                                ? 'Frota em tempo real'
                                : 'Sem registro'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">
                          {hasData ? row.totalChecked : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-800">
                          {hasData ? row.nonCompliantCount : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-extrabold">
                          {hasData ? (
                            <span className={okGoal ? 'text-emerald-700' : 'text-red-600'}>
                              {formatPctBr(row.nonConformityPct!)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular">
                          {row.deltaFromPrev === null ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-0.5 font-bold ${
                                row.deltaFromPrev <= 0
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                              }`}
                            >
                              {row.deltaFromPrev > 0 ? '+' : ''}
                              {formatPctBr(row.deltaFromPrev)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {row.mainDriverDoc}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.reviewsCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMonthChart(row.month);
                                setSubTab('tools');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#0231cc] font-bold text-[11px] hover:bg-blue-100 cursor-pointer"
                            >
                              <Wrench className="w-3 h-3" />
                              {row.reviewsCount}{' '}
                              {row.reviewsCount === 1 ? 'revisão' : 'revisões'}
                            </button>
                          ) : (
                            <span className="text-slate-400">Nenhuma</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {!hasData ? (
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-semibold">
                              Pendente
                            </span>
                          ) : okGoal ? (
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                              Conforme
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded-md bg-red-100 border border-red-200 text-red-800 text-[11px] font-bold">
                              Revisar
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openSnapshotModal(row)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[#012499] text-[11px] font-semibold cursor-pointer"
                              title="Registrar ou ajustar medição deste mês"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Medir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openNewReviewModal({
                                  month: row.month,
                                  focusDoc:
                                    row.mainDriverDoc !== '—' &&
                                    row.mainDriverDoc !== 'Todos Conformes'
                                      ? row.mainDriverDoc
                                      : 'CRLV',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0231cc] hover:bg-[#2455F5] text-white text-[11px] font-semibold cursor-pointer"
                              title="Criar revisão com ferramenta de gestão para este mês"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Revisar</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MANAGEMENT TOOLS REVIEWS */}
      {subTab === 'tools' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  placeholder="Buscar causa raiz, ação, responsável..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
                />
              </div>

              <select
                value={toolFilter}
                onChange={(e) =>
                  setToolFilter(e.target.value as 'TODAS' | ManagementToolType)
                }
                aria-label="Filtrar por ferramenta de gestão"
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="TODAS">Todas as Ferramentas</option>
                {MANAGEMENT_TOOLS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'TODOS' | ConformityReviewStatus)
                }
                aria-label="Filtrar por status da revisão"
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="TODOS">Todos os Status</option>
                {REVIEW_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => openNewReviewModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#022BB0] hover:bg-[#0231cc] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar Revisão (PDCA / 5W2H / Ishikawa)</span>
            </button>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
              <Wrench className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-[#012499]">
                Nenhuma revisão registrada com ferramentas de gestão ainda
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Registre análises utilizando PDCA, 5W2H, Ishikawa (6M), 5 Porquês ou
                Matriz GUT para comprovar a tratativa das não conformidades documentais.
              </p>
              <button
                type="button"
                onClick={() => openNewReviewModal()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0231cc] hover:bg-[#2455F5] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar Primeira Revisão</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-extrabold ${TOOL_BADGE_STYLES[rev.tool]}`}
                        >
                          {rev.tool}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[#012499] text-[11px] font-bold">
                          {rev.month}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {rev.focusDoc}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_BADGE_STYLES[rev.status]}`}
                      >
                        {rev.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Data: <strong className="text-slate-700">{rev.reviewDate}</strong>
                      </span>
                      <span>
                        % NC na revisão:{' '}
                        <strong className="text-red-600 font-mono-tabular">
                          {rev.ncPctAtReview}
                        </strong>
                      </span>
                      <span>
                        Resp.: <strong className="text-slate-700">{rev.responsible}</strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Causa Raiz / Análise ({rev.tool})
                        </div>
                        <p className="text-slate-800 mt-0.5">{rev.rootCause}</p>
                      </div>
                      <div className="rounded-xl bg-blue-50/50 border border-blue-100 p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#0231cc]">
                          Plano de Ação / Contenção
                        </div>
                        <p className="text-slate-800 mt-0.5">{rev.actionPlan}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                          Verificação & Resultado
                        </div>
                        <p className="text-slate-800 mt-0.5">{rev.verificationResult}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {rev.fileDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = conformityDocs.find((d) => d.id === rev.id);
                            if (matched) setPreviewDoc(matched);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[#012499] text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver Evidência</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {rev.status === 'Em andamento' && (
                        <button
                          type="button"
                          onClick={() => handleQuickStatusAdvance(rev, 'Concluída')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Concluir</span>
                        </button>
                      )}
                      {rev.status === 'Concluída' && (
                        <button
                          type="button"
                          onClick={() => handleQuickStatusAdvance(rev, 'Validada DPO')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0231cc] hover:bg-[#2455F5] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Validar DPO</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditReviewModal(rev)}
                        className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-[#012499] hover:bg-slate-50 cursor-pointer"
                        title="Editar revisão"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!guardWrite()) return;
                          onDeleteRecord(rev.id);
                          showToast('Revisão removida.');
                        }}
                        className="p-1.5 rounded-md text-red-500 hover:bg-red-50 cursor-pointer"
                        title="Excluir revisão"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: NON-COMPLIANT ITEMS DETECTED */}
      {subTab === 'items' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Itens Não Conformes Rastreados na Frota ({filteredItems.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Consolidado automático de vencimentos expirados, NOKs do check mensal e bloqueios ativos
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Buscar placa, documento ou setor..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Placa</th>
                  <th className="py-2.5 px-3">Veículo</th>
                  <th className="py-2.5 px-3">Setor</th>
                  <th className="py-2.5 px-3">Documento</th>
                  <th className="py-2.5 px-3">Detalhe / Vencimento</th>
                  <th className="py-2.5 px-3">Origem</th>
                  <th className="py-2.5 px-4 text-right">Tratativa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Nenhuma não conformidade documental ativa encontrada.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-blue-50/35 transition-colors">
                      <td className="py-2.5 px-4 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                        {item.plate}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                        {item.model || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {item.sector}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {item.docType}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-red-700 font-semibold whitespace-nowrap">
                        {item.expiryOrInfo}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {item.origin}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            openNewReviewModal({
                              focusDoc: item.docType,
                              rootCause: `${item.plate} — ${item.docType} (${item.expiryOrInfo})`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0231cc] hover:bg-[#2455F5] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>Tratar c/ Ferramenta</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Meta DPO */}
      {configModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#022BB0] text-white">
              <h3 className="font-display text-sm font-bold">
                Configurar Meta DPO — 1.1.5
              </h3>
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveConfig} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Meta Máxima de Não Conformidade (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={draftTargetNc}
                  onChange={(e) => setDraftTargetNc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular focus:border-[#2455F5] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável pelo Indicador
                </label>
                <input
                  type="text"
                  value={draftOwnerName}
                  onChange={(e) => setDraftOwnerName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#2455F5] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfigModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#022BB0] text-white text-xs font-bold cursor-pointer"
                >
                  Salvar Meta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Medição Mensal */}
      {snapshotModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#022BB0] text-white">
              <h3 className="font-display text-sm font-bold">
                Registrar Medição Mensal — % Não Conformidade
              </h3>
              <button
                type="button"
                onClick={() => setSnapshotModalOpen(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSnapshot} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mês de Referência
                  </label>
                  <select
                    value={snapMonth}
                    onChange={(e) => setSnapMonth(e.target.value as ComplianceMonth)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                  >
                    {CONFORMITY_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data da Apuração
                  </label>
                  <input
                    type="text"
                    value={snapRefDate}
                    onChange={(e) => setSnapRefDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Itens Verificados
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={snapTotal}
                    onChange={(e) => setSnapTotal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Itens Não Conformes
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={snapNok}
                    onChange={(e) => setSnapNok(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    % Calculado
                  </label>
                  <div className="h-[34px] flex items-center px-3 rounded-lg bg-slate-100 border border-slate-200 text-xs font-extrabold font-mono-tabular text-[#012499]">
                    {(() => {
                      const tot = Math.max(1, Number(snapTotal) || 0);
                      const nok = Math.max(0, Math.min(tot, Number(snapNok) || 0));
                      return formatPctBr((nok / tot) * 100);
                    })()}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Principal Documento Ofensor
                </label>
                <select
                  value={snapMainDoc}
                  onChange={(e) => setSnapMainDoc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                >
                  {CONFORMITY_DOC_TYPES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações da Medição
                </label>
                <textarea
                  rows={2}
                  value={snapNotes}
                  onChange={(e) => setSnapNotes(e.target.value)}
                  placeholder="Ex.: Fechamento mensal com regularização de CRLV e ANTT..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSnapshotModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#022BB0] text-white text-xs font-bold cursor-pointer"
                >
                  Salvar Medição Mensal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Nova / Editar Revisão com Ferramenta de Gestão */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#022BB0] text-white shrink-0">
              <h3 className="font-display text-sm font-bold">
                {editingReviewId
                  ? 'Editar Revisão com Ferramenta de Gestão'
                  : 'Nova Revisão com Ferramenta de Gestão (1.1.5)'}
              </h3>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveReview} className="p-5 space-y-3.5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ferramenta de Gestão *
                  </label>
                  <select
                    value={revTool}
                    onChange={(e) => setRevTool(e.target.value as ManagementToolType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
                  >
                    {MANAGEMENT_TOOLS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mês Revisado
                  </label>
                  <select
                    value={revMonth}
                    onChange={(e) => setRevMonth(e.target.value as ComplianceMonth)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                  >
                    {CONFORMITY_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status da Revisão
                  </label>
                  <select
                    value={revStatus}
                    onChange={(e) => setRevStatus(e.target.value as ConformityReviewStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                  >
                    {REVIEW_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Documento / Foco da Revisão
                  </label>
                  <select
                    value={revFocusDoc}
                    onChange={(e) => setRevFocusDoc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                  >
                    {CONFORMITY_DOC_TYPES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    % NC Registrado
                  </label>
                  <input
                    type="text"
                    value={revNcPct}
                    onChange={(e) => setRevNcPct(e.target.value)}
                    placeholder="Ex.: 8,3%"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data da Revisão
                  </label>
                  <input
                    type="text"
                    value={revDate}
                    onChange={(e) => setRevDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Responsável pela Análise
                </label>
                <input
                  type="text"
                  value={revResp}
                  onChange={(e) => setRevResp(e.target.value)}
                  placeholder="Ex.: Supervisor de Frota / Gestão Brejo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Causa Raiz / Análise ({revTool}) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={revRootCause}
                  onChange={(e) => setRevRootCause(e.target.value)}
                  placeholder="Descreva os 5 Porquês, fatores do Ishikawa ou diagnóstico da não conformidade..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Plano de Ação Corretiva / Preventiva *
                </label>
                <textarea
                  rows={2}
                  required
                  value={revActionPlan}
                  onChange={(e) => setRevActionPlan(e.target.value)}
                  placeholder="O quê, como e quando será executado para zerar a não conformidade..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Verificação de Eficácia / Resultado Esperado
                </label>
                <textarea
                  rows={2}
                  value={revVerification}
                  onChange={(e) => setRevVerification(e.target.value)}
                  placeholder="Ex.: Bloqueio preventivo aplicado, meta de <= 5% validada na reunião mensal..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                  <Paperclip className="w-4 h-4 text-[#2455F5] shrink-0" />
                  <span className="truncate">
                    {revFileName
                      ? `Anexo: ${revFileName}`
                      : 'Anexar ata, PDCA ou evidência (PDF / Imagem opcional)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {revFileName && (
                    <button
                      type="button"
                      onClick={() => {
                        setRevFileName('');
                        setRevFileType('');
                        setRevFileSize(0);
                        setRevFileDataUrl('');
                      }}
                      className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Remover
                    </button>
                  )}
                  <input
                    ref={reviewFileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={handleReviewFileChange}
                  />
                  <button
                    type="button"
                    onClick={() => reviewFileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#2455F5] text-xs font-semibold text-[#012499] cursor-pointer"
                  >
                    Selecionar arquivo
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#022BB0] hover:bg-[#0231cc] text-white text-xs font-bold cursor-pointer"
                >
                  {editingReviewId ? 'Salvar Alterações' : 'Salvar Revisão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && previewDoc.fileDataUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-4xl h-[85vh] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 bg-[#022BB0] text-white shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-blue-200 shrink-0" />
                <span className="font-display text-sm font-bold truncate">
                  {previewDoc.fileName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-100">
              <DocumentPreviewContent
                fileName={previewDoc.fileName}
                fileType={previewDoc.fileType}
                fileSize={previewDoc.fileSize}
                fileDataUrl={previewDoc.fileDataUrl}
                onDownload={() => {
                  if (!previewDoc.fileDataUrl) return;
                  const link = document.createElement('a');
                  link.href = previewDoc.fileDataUrl;
                  link.download = previewDoc.fileName || 'evidencia';
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
