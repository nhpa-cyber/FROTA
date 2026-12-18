import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  DetectedOutOfStandardItem,
  LegalizedDocumentRecord,
  OutOfStandardActionPlan,
  OutOfStandardOrigin,
  OutOfStandardPlanStatus,
  OutOfStandardSeverity,
  Vehicle,
} from '../types/fleet';
import {
  OUT_OF_STANDARD_ORIGINS,
  OUT_OF_STANDARD_SEVERITIES,
  OUT_OF_STANDARD_STATUSES,
  buildOutOfStandardPlanRecord,
  collectDetectedOutOfStandardItems,
  parseOutOfStandardPlans,
  serializeOutOfStandardPlanNotes,
} from '../data/outOfStandardActionPlan';
import { MAX_LEGALIZED_FILE_BYTES } from '../services/fleetFirestore';
import { getDaysToExpiryInfo } from '../utils/expiryCountdown';
import { DocumentPreviewContent } from './DocumentPreviewContent';

interface OutOfStandardActionPlanViewProps {
  vehicles: Vehicle[];
  planDocs: LegalizedDocumentRecord[];
  visualStandardDocs: LegalizedDocumentRecord[];
  blitzEntregaDocs: LegalizedDocumentRecord[];
  blitzPuxadaDocs: LegalizedDocumentRecord[];
  blitzEmpilhadeiraDocs: LegalizedDocumentRecord[];
  caminhoesDocs: LegalizedDocumentRecord[];
  puxadaCheckDocs: LegalizedDocumentRecord[];
  onAddRecords: (items: LegalizedDocumentRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<LegalizedDocumentRecord>) => void;
  onDeleteRecord: (id: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type SubTab = 'plans' | 'detected';

const SEVERITY_BADGES: Record<OutOfStandardSeverity, string> = {
  'Bloqueio Imediato': 'bg-rose-100 text-rose-800 border-rose-200',
  Grave: 'bg-amber-100 text-amber-900 border-amber-200',
  'Leve/Médio': 'bg-sky-100 text-sky-900 border-sky-200',
};

const STATUS_BADGES: Record<OutOfStandardPlanStatus, string> = {
  'Em aberto': 'bg-rose-50 text-rose-800 border-rose-200',
  'Em andamento': 'bg-amber-50 text-amber-900 border-amber-200',
  Concluído: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Cancelado: 'bg-slate-100 text-slate-600 border-slate-200',
};

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR');
}

function addDaysBr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('pt-BR');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Erro ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

export const OutOfStandardActionPlanView: React.FC<
  OutOfStandardActionPlanViewProps
> = ({
  vehicles,
  planDocs,
  visualStandardDocs,
  blitzEntregaDocs,
  blitzPuxadaDocs,
  blitzEmpilhadeiraDocs,
  caminhoesDocs,
  puxadaCheckDocs,
  onAddRecords,
  onUpdateRecord,
  onDeleteRecord,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [activeTab, setActiveTab] = useState<SubTab>('plans');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OutOfStandardPlanStatus | 'ALL'>('ALL');
  const [severityFilter, setSeverityFilter] = useState<OutOfStandardSeverity | 'ALL'>('ALL');
  const [originFilter, setOriginFilter] = useState<OutOfStandardOrigin | 'ALL'>('ALL');
  const [detectedOnlyPending, setDetectedOnlyPending] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<OutOfStandardActionPlan | null>(null);
  const [draftPlate, setDraftPlate] = useState('');
  const [draftOrigin, setDraftOrigin] = useState<OutOfStandardOrigin>(
    '1.2 · Item 2 (Padrões Visuais)'
  );
  const [draftSeverity, setDraftSeverity] =
    useState<OutOfStandardSeverity>('Bloqueio Imediato');
  const [draftStatus, setDraftStatus] =
    useState<OutOfStandardPlanStatus>('Em aberto');
  const [draftItem, setDraftItem] = useState('');
  const [draftRootCause, setDraftRootCause] = useState('');
  const [draftAction, setDraftAction] = useState('');
  const [draftResponsible, setDraftResponsible] = useState('');
  const [draftDueDate, setDraftDueDate] = useState(() => addDaysBr(7));
  const [draftCompletedAt, setDraftCompletedAt] = useState('');
  const [draftLinkedKey, setDraftLinkedKey] = useState('');
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewDoc, setPreviewDoc] = useState<LegalizedDocumentRecord | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const plans = useMemo(() => parseOutOfStandardPlans(planDocs), [planDocs]);

  const detectedItems = useMemo(
    () =>
      collectDetectedOutOfStandardItems({
        vehicles,
        visualStandardDocs,
        blitzEntregaDocs,
        blitzPuxadaDocs,
        blitzEmpilhadeiraDocs,
        caminhoesDocs,
        puxadaCheckDocs,
        plans,
      }),
    [
      vehicles,
      visualStandardDocs,
      blitzEntregaDocs,
      blitzPuxadaDocs,
      blitzEmpilhadeiraDocs,
      caminhoesDocs,
      puxadaCheckDocs,
      plans,
    ]
  );

  const kpis = useMemo(() => {
    const total = plans.length;
    const completed = plans.filter((p) => p.status === 'Concluído').length;
    const openOrProgress = plans.filter(
      (p) => p.status === 'Em aberto' || p.status === 'Em andamento'
    );
    const overdue = openOrProgress.filter((p) => {
      const info = getDaysToExpiryInfo(p.dueDate);
      return info !== null && info.diffDays < 0;
    }).length;

    const pendingDetected = detectedItems.filter((d) => !d.linkedPlan).length;
    const resolutionPct =
      total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      openCount: openOrProgress.length,
      completed,
      overdue,
      resolutionPct,
      totalDetected: detectedItems.length,
      pendingDetected,
    };
  }, [plans, detectedItems]);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (severityFilter !== 'ALL' && p.severity !== severityFilter) return false;
      if (originFilter !== 'ALL' && p.origin !== originFilter) return false;
      if (!q) return true;
      return (
        p.plate.toLowerCase().includes(q) ||
        p.itemOutOfStandard.toLowerCase().includes(q) ||
        p.rootCause.toLowerCase().includes(q) ||
        p.correctiveAction.toLowerCase().includes(q) ||
        p.responsible.toLowerCase().includes(q)
      );
    });
  }, [plans, statusFilter, severityFilter, originFilter, search]);

  const filteredDetected = useMemo(() => {
    const q = search.trim().toLowerCase();
    return detectedItems.filter((item) => {
      if (detectedOnlyPending && item.linkedPlan) return false;
      if (severityFilter !== 'ALL' && item.severity !== severityFilter) return false;
      if (originFilter !== 'ALL' && item.origin !== originFilter) return false;
      if (!q) return true;
      return (
        item.plate.toLowerCase().includes(q) ||
        item.itemName.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [detectedItems, detectedOnlyPending, severityFilter, originFilter, search]);

  const sortedPlates = useMemo(
    () =>
      [...vehicles]
        .map((v) => v.plate)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b)),
    [vehicles]
  );

  const openNewPlanModal = (prefill?: DetectedOutOfStandardItem) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingPlan(null);
    setDraftPlate(prefill ? prefill.plate : '');
    setDraftOrigin(prefill ? prefill.origin : '1.2 · Item 2 (Padrões Visuais)');
    setDraftSeverity(prefill ? prefill.severity : 'Bloqueio Imediato');
    setDraftStatus('Em aberto');
    setDraftItem(
      prefill
        ? `${prefill.itemName}${prefill.detail ? ` (${prefill.detail})` : ''}`.slice(0, 110)
        : ''
    );
    setDraftRootCause('');
    setDraftAction('');
    setDraftResponsible('Manutenção / Frota');
    setDraftDueDate(
      addDaysBr(prefill?.severity === 'Bloqueio Imediato' ? 2 : 7)
    );
    setDraftCompletedAt('');
    setDraftLinkedKey(prefill ? prefill.key : '');
    setDraftFile(null);
    setModalOpen(true);
  };

  const openEditPlanModal = (plan: OutOfStandardActionPlan) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingPlan(plan);
    setDraftPlate(plan.plate);
    setDraftOrigin(plan.origin);
    setDraftSeverity(plan.severity);
    setDraftStatus(plan.status);
    setDraftItem(plan.itemOutOfStandard);
    setDraftRootCause(plan.rootCause);
    setDraftAction(plan.correctiveAction);
    setDraftResponsible(plan.responsible);
    setDraftDueDate(plan.dueDate);
    setDraftCompletedAt(plan.completedAt);
    setDraftLinkedKey(plan.linkedKey || '');
    setDraftFile(null);
    setModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!draftPlate.trim() || !draftItem.trim() || !draftAction.trim()) {
      showToast('Preencha Placa/Equipamento, Item Fora do Padrão e Ação Corretiva.');
      return;
    }
    if (draftFile && draftFile.size > MAX_LEGALIZED_FILE_BYTES) {
      showToast('Arquivo excede o limite de 15 MB.');
      return;
    }

    setIsSaving(true);
    try {
      const now = todayBr();
      const completedAt =
        draftStatus === 'Concluído' ? draftCompletedAt.trim() || now : '';

      let fileName = editingPlan?.fileName;
      let fileType = editingPlan?.fileType;
      let fileSize = editingPlan?.fileSize;
      let fileDataUrl = editingPlan?.fileDataUrl;

      if (draftFile) {
        fileDataUrl = await readFileAsDataUrl(draftFile);
        fileName = draftFile.name;
        fileType = draftFile.type || 'application/octet-stream';
        fileSize = draftFile.size;
      }

      if (editingPlan) {
        const nextNotes = serializeOutOfStandardPlanNotes({
          origin: draftOrigin,
          severity: draftSeverity,
          status: draftStatus,
          itemOutOfStandard: draftItem,
          rootCause: draftRootCause,
          correctiveAction: draftAction,
          responsible: draftResponsible,
          completedAt,
          linkedKey: draftLinkedKey || undefined,
        });

        const patch: Partial<LegalizedDocumentRecord> = {
          plate: draftPlate.trim().toUpperCase(),
          expiryDate: draftDueDate.trim(),
          notes: nextNotes,
        };
        if (fileDataUrl) {
          patch.fileName = fileName;
          patch.fileType = fileType;
          patch.fileSize = fileSize;
          patch.fileDataUrl = fileDataUrl;
        }
        onUpdateRecord(editingPlan.id, patch);
        showToast('Plano de ação atualizado com sucesso.');
      } else {
        const record = buildOutOfStandardPlanRecord(
          {
            id: '',
            plate: draftPlate.trim().toUpperCase(),
            origin: draftOrigin,
            severity: draftSeverity,
            status: draftStatus,
            itemOutOfStandard: draftItem.trim(),
            rootCause: draftRootCause.trim(),
            correctiveAction: draftAction.trim(),
            responsible: draftResponsible.trim() || 'Manutenção / Frota',
            dueDate: draftDueDate.trim(),
            completedAt,
            createdAt: now,
            linkedKey: draftLinkedKey || undefined,
            fileName,
            fileType,
            fileSize,
            fileDataUrl,
          },
          now
        );
        onAddRecords([record]);
        showToast('Plano de ação registrado em 1.2 · Item 4.');
      }

      setModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickComplete = (plan: OutOfStandardActionPlan) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const nextStatus: OutOfStandardPlanStatus =
      plan.status === 'Concluído' ? 'Em andamento' : 'Concluído';
    const completedAt = nextStatus === 'Concluído' ? todayBr() : '';
    const nextNotes = serializeOutOfStandardPlanNotes({
      origin: plan.origin,
      severity: plan.severity,
      status: nextStatus,
      itemOutOfStandard: plan.itemOutOfStandard,
      rootCause: plan.rootCause,
      correctiveAction: plan.correctiveAction,
      responsible: plan.responsible,
      completedAt,
      linkedKey: plan.linkedKey,
    });
    onUpdateRecord(plan.id, { notes: nextNotes });
    showToast(
      nextStatus === 'Concluído'
        ? `Plano de ${plan.plate} marcado como Concluído.`
        : `Plano de ${plan.plate} reaberto como Em andamento.`
    );
  };

  const handleDeletePlan = (plan: OutOfStandardActionPlan) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    onDeleteRecord(plan.id);
    showToast(`Plano de ação de ${plan.plate} excluído.`);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const plansRows = plans.map((p) => {
      const info = getDaysToExpiryInfo(p.dueDate);
      return {
        Placa: p.plate,
        Origem: p.origin,
        Criticidade: p.severity,
        Status: p.status,
        'Item Fora do Padrão': p.itemOutOfStandard,
        'Causa Raiz': p.rootCause,
        'Ação Corretiva (5W2H)': p.correctiveAction,
        Responsável: p.responsible,
        Prazo: p.dueDate,
        'Situação Prazo': p.status === 'Concluído' ? 'Concluído' : info?.label || '—',
        'Concluído em': p.completedAt || '—',
        'Criado em': p.createdAt,
      };
    });
    const ws1 = XLSX.utils.json_to_sheet(
      plansRows.length > 0
        ? plansRows
        : [{ Mensagem: 'Nenhum plano de ação cadastrado ainda.' }]
    );
    XLSX.utils.book_append_sheet(wb, ws1, 'Planos_Fora_Padrao');

    const detectedRows = detectedItems.map((d) => ({
      Placa: d.plate,
      Origem: d.origin,
      Fonte: d.sourceLabel,
      Criticidade: d.severity,
      'Item Fora do Padrão': d.itemName,
      Detalhamento: d.detail,
      'Data Inspeção': d.date,
      'Plano Vinculado': d.linkedPlan ? d.linkedPlan.status : 'Sem Plano',
    }));
    const ws2 = XLSX.utils.json_to_sheet(
      detectedRows.length > 0
        ? detectedRows
        : [{ Mensagem: 'Nenhum item fora do padrão detectado em 1.2.' }]
    );
    XLSX.utils.book_append_sheet(wb, ws2, 'Desvios_Detectados_1_2');

    XLSX.writeFile(
      wb,
      `1_2_Item4_Plano_Acao_Fora_Padrao_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5 py-0.5">
      {notice && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-[70] flex items-center gap-2 rounded-xl bg-[#022BB0] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-blue-400/30"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Hero Header */}
      <section className="rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white px-5 py-4 shadow-[0_6px_18px_rgba(2,49,204,0.18)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[0.68rem] font-bold uppercase tracking-wider text-blue-200/90">
            BLOCO 1 · PARTE 1.2 · ITEM 4 — PADRÕES DE FROTA
          </div>
          <h2 className="font-display text-base sm:text-lg font-bold tracking-[0.015em] [word-spacing:0.12em]">
            1.2 · Item 4 — PLANO DE AÇÃO — FORA DO PADRÃO
          </h2>
          <p className="text-xs text-blue-100/85 mt-0.5 max-w-2xl">
            Tratativa 5W2H, prazos, responsáveis e evidências de regularização para itens fora do padrão identificados em Padrões Visuais, Blitz e Checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>

          <button
            type="button"
            onClick={() => openNewPlanModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 text-[#012499] text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Novo Plano de Ação</span>
          </button>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Planos Registrados</span>
            <ClipboardCheck className="w-4 h-4 text-[#1445EB]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-[#012499] font-mono-tabular">
              {kpis.total}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {kpis.openCount} em aberto/andamento
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Resolvidos / Concluídos</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold text-emerald-700 font-mono-tabular">
              {kpis.completed}
            </span>
            <span className="text-xs font-semibold text-emerald-700/80">
              {kpis.resolutionPct}% de aderência
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Prazos Vencidos</span>
            <Clock className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-extrabold font-mono-tabular ${
                kpis.overdue > 0 ? 'text-rose-600' : 'text-[#012499]'
              }`}
            >
              {kpis.overdue}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              planos atrasados
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Desvios Detectados (1.2)</span>
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-extrabold font-mono-tabular ${
                kpis.pendingDetected > 0 ? 'text-amber-700' : 'text-[#012499]'
              }`}
            >
              {kpis.pendingDetected}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              sem plano ({kpis.totalDetected} no total)
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Card */}
      <section className="flex-1 flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-[0_3px_14px_rgba(15,23,42,0.05)] overflow-hidden">
        {/* Sub-tabs + Filters */}
        <div className="px-4 py-2.5 bg-[#F4F8FD] border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'plans'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Planos de Ação ({plans.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('detected')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'detected'
                  ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 hover:bg-white hover:text-[#012499]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                Itens Fora do Padrão 1.2 ({kpis.pendingDetected} pendentes /{' '}
                {kpis.totalDetected})
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar placa, item ou ação..."
                className="w-full h-8 pl-8 pr-7 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#012499] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {activeTab === 'plans' && (
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as OutOfStandardPlanStatus | 'ALL')
                }
                aria-label="Filtrar por status"
                className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
              >
                <option value="ALL">Todos Status</option>
                {OUT_OF_STANDARD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            <select
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as OutOfStandardSeverity | 'ALL')
              }
              aria-label="Filtrar por criticidade"
              className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
            >
              <option value="ALL">Todas Criticidades</option>
              {OUT_OF_STANDARD_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={originFilter}
              onChange={(e) =>
                setOriginFilter(e.target.value as OutOfStandardOrigin | 'ALL')
              }
              aria-label="Filtrar por origem"
              className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]/40"
            >
              <option value="ALL">Todas Origens</option>
              {OUT_OF_STANDARD_ORIGINS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>

            {activeTab === 'detected' && (
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none px-1">
                <input
                  type="checkbox"
                  checked={detectedOnlyPending}
                  onChange={(e) => setDetectedOnlyPending(e.target.checked)}
                  className="rounded border-slate-300 text-[#0231cc]"
                />
                <span>Apenas sem plano</span>
              </label>
            )}
          </div>
        </div>

        {/* Tab 1: Action Plans Table */}
        {activeTab === 'plans' ? (
          filteredPlans.length === 0 ? (
            <div className="p-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center mx-auto mb-3">
                <ClipboardCheck className="w-6 h-6 text-[#1445EB]" />
              </div>
              <p className="text-sm font-bold text-[#012499]">
                {plans.length === 0
                  ? 'Nenhum Plano de Ação — Fora do Padrão registrado ainda.'
                  : 'Nenhum plano encontrado para os filtros aplicados.'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {plans.length === 0
                  ? 'Clique em "Novo Plano de Ação" ou acesse a aba "Itens Fora do Padrão 1.2" para abrir tratativas diretamente a partir das inspeções.'
                  : 'Tente limpar os filtros de busca, status ou criticidade.'}
              </p>
              <div className="mt-4 flex items-center justify-center gap-2">
                {plans.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openNewPlanModal()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Novo Plano de Ação</span>
                    </button>
                    {kpis.totalDetected > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('detected')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Ver {kpis.pendingDetected} itens detectados</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setStatusFilter('ALL');
                      setSeverityFilter('ALL');
                      setOriginFilter('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-semibold hover:bg-[#1445EB] transition-colors cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[1020px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-3">Placa / Equip.</th>
                    <th className="py-2.5 px-3">Origem (1.2)</th>
                    <th className="py-2.5 px-3">Item Fora do Padrão</th>
                    <th className="py-2.5 px-3">Ação Corretiva (5W2H)</th>
                    <th className="py-2.5 px-3">Responsável</th>
                    <th className="py-2.5 px-3">Prazo</th>
                    <th className="py-2.5 px-3">Dias p/ Prazo</th>
                    <th className="py-2.5 px-3">Criticidade</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredPlans.map((plan) => {
                    const expiryInfo = getDaysToExpiryInfo(plan.dueDate);
                    const isDone =
                      plan.status === 'Concluído' || plan.status === 'Cancelado';
                    const matchedDoc = planDocs.find((d) => d.id === plan.id);
                    return (
                      <tr
                        key={plan.id}
                        className="hover:bg-blue-50/35 transition-colors align-top"
                      >
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                          {plan.plate}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                          {plan.origin}
                        </td>
                        <td className="py-2.5 px-3 max-w-[230px]">
                          <div className="font-semibold text-slate-900">
                            {plan.itemOutOfStandard}
                          </div>
                          {plan.rootCause && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Causa: {plan.rootCause}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-[240px] text-slate-700">
                          {plan.correctiveAction}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {plan.responsible || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {plan.dueDate || '—'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isDone ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                              {plan.completedAt
                                ? `Em ${plan.completedAt}`
                                : plan.status}
                            </span>
                          ) : expiryInfo ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold font-mono-tabular ${expiryInfo.badgeClass}`}
                            >
                              {expiryInfo.label}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${SEVERITY_BADGES[plan.severity]}`}
                          >
                            {plan.severity}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_BADGES[plan.status]}`}
                          >
                            {plan.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickComplete(plan)}
                              title={
                                plan.status === 'Concluído'
                                  ? 'Reabrir plano'
                                  : 'Marcar como Concluído'
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                plan.status === 'Concluído'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-white border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>

                            {matchedDoc?.fileDataUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(matchedDoc)}
                                title="Visualizar evidência anexada"
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0231cc] hover:border-blue-300 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditPlanModal(plan)}
                              title="Editar plano"
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-[#0231cc] hover:border-blue-300 transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeletePlan(plan)}
                              title="Excluir plano"
                              className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : /* Tab 2: Detected Out-of-Standard Items from 1.2 */
        filteredDetected.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>
            <p className="text-sm font-bold text-[#012499]">
              Nenhum item fora do padrão pendente encontrado em 1.2.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Todos os desvios de Padrões Visuais (BLOQUEIO) e Checks/Blitz (NOK) já estão tratados ou não há ocorrências para os filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-3">Placa / Ativo</th>
                  <th className="py-2.5 px-3">Origem</th>
                  <th className="py-2.5 px-3">Fonte</th>
                  <th className="py-2.5 px-3">Item Fora do Padrão</th>
                  <th className="py-2.5 px-3">Criticidade</th>
                  <th className="py-2.5 px-3">Data</th>
                  <th className="py-2.5 px-3">Situação Plano</th>
                  <th className="py-2.5 px-3 text-right">Tratativa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredDetected.map((item) => (
                  <tr
                    key={item.key}
                    className="hover:bg-blue-50/35 transition-colors align-top"
                  >
                    <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                      {item.plate}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {item.origin}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {item.sourceLabel}
                    </td>
                    <td className="py-2.5 px-3 max-w-[300px]">
                      <div className="font-semibold text-slate-900">
                        {item.itemName}
                      </div>
                      {item.detail && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.detail}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${SEVERITY_BADGES[item.severity]}`}
                      >
                        {item.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-slate-600 whitespace-nowrap">
                      {item.date || '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {item.linkedPlan ? (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_BADGES[item.linkedPlan.status]}`}
                        >
                          {item.linkedPlan.status}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold bg-rose-50 text-rose-700 border-rose-200">
                          Sem Plano
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-right">
                      {item.linkedPlan ? (
                        <button
                          type="button"
                          onClick={() => openEditPlanModal(item.linkedPlan!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#0231cc] hover:bg-blue-50 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Abrir Plano</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openNewPlanModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0231cc] text-white text-xs font-bold hover:bg-[#1445EB] transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Criar Plano 5W2H</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] to-[#1445EB] text-white flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  1.2 · Item 4 — Plano de Ação — Fora do Padrão
                </div>
                <h3 className="font-display text-sm sm:text-base font-bold truncate">
                  {editingPlan
                    ? `Editar Plano — ${editingPlan.plate}`
                    : 'Registrar Plano de Ação (Fora do Padrão)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePlan}
              className="p-5 overflow-y-auto space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Placa / Equipamento *
                  </label>
                  <input
                    type="text"
                    required
                    list="pfp-plate-suggestions"
                    value={draftPlate}
                    onChange={(e) => setDraftPlate(e.target.value.toUpperCase())}
                    placeholder="Ex.: OXO0532 ou EMP0008"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono-tabular font-semibold uppercase text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                  <datalist id="pfp-plate-suggestions">
                    {sortedPlates.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Origem no Bloco 1.2
                  </label>
                  <select
                    value={draftOrigin}
                    onChange={(e) =>
                      setDraftOrigin(e.target.value as OutOfStandardOrigin)
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  >
                    {OUT_OF_STANDARD_ORIGINS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Criticidade
                  </label>
                  <select
                    value={draftSeverity}
                    onChange={(e) =>
                      setDraftSeverity(e.target.value as OutOfStandardSeverity)
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  >
                    {OUT_OF_STANDARD_SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Item / Desvio Fora do Padrão *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={draftItem}
                  onChange={(e) => setDraftItem(e.target.value)}
                  placeholder="Ex.: Alça pega-mão ausente / Pneu liso / Luz de ré inoperante"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Causa Raiz (Por quê)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={draftRootCause}
                  onChange={(e) => setDraftRootCause(e.target.value)}
                  placeholder="Ex.: Desgaste em operação / Falta de inspeção pré-viagem"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Ação Corretiva / Tratativa (Como) *
                </label>
                <textarea
                  required
                  rows={2}
                  maxLength={140}
                  value={draftAction}
                  onChange={(e) => setDraftAction(e.target.value)}
                  placeholder="Descreva a correção imediata e ação preventiva para voltar ao padrão"
                  className="w-full p-2.5 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Responsável (Quem)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={draftResponsible}
                    onChange={(e) => setDraftResponsible(e.target.value)}
                    placeholder="Ex.: Oficina / Gestor Frota"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Prazo (DD/MM/AAAA)
                  </label>
                  <input
                    type="text"
                    value={draftDueDate}
                    onChange={(e) => setDraftDueDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Status
                  </label>
                  <select
                    value={draftStatus}
                    onChange={(e) =>
                      setDraftStatus(e.target.value as OutOfStandardPlanStatus)
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-semibold text-[#012499] focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  >
                    {OUT_OF_STANDARD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {draftStatus === 'Concluído' && (
                <div>
                  <label className="block font-bold text-[#012499] mb-1">
                    Data de Conclusão (DD/MM/AAAA)
                  </label>
                  <input
                    type="text"
                    value={draftCompletedAt}
                    onChange={(e) => setDraftCompletedAt(e.target.value)}
                    placeholder={todayBr()}
                    className="w-full sm:w-48 h-9 px-3 rounded-lg border border-slate-300 font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-[#012499] mb-1">
                  Evidência de Regularização (Foto / PDF opcional)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf,.docx,.xlsx"
                    onChange={(e) => setDraftFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>
                      {draftFile
                        ? draftFile.name
                        : editingPlan?.fileName
                          ? `Substituir (${editingPlan.fileName})`
                          : 'Anexar foto ou PDF'}
                    </span>
                  </button>
                  {draftFile && (
                    <button
                      type="button"
                      onClick={() => setDraftFile(null)}
                      className="text-rose-600 font-semibold hover:underline cursor-pointer"
                    >
                      Remover seleção
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-[#0231cc] text-white font-bold hover:bg-[#1445EB] disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Plano de Ação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Evidence Modal */}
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
