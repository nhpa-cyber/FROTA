import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  FilterX,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  ComplianceCheckRecord,
  LegalizedDocumentRecord,
  StratifiedMonthShort,
  Vehicle,
} from '../types/fleet';
import { STRATIFIED_MONTHS } from '../data/problemStratification';
import {
  QualityAuditExecutionRow,
  QualityChecklistFamilyId,
  QualityGrade,
  QualityIvConfig,
  buildQualityIvConfigRecord,
  computeQualityIvAnalysis,
  parseQualityIvConfig,
} from '../data/qualityIv';

interface QualityIvViewProps {
  vehicles: Vehicle[];
  complianceChecks: ComplianceCheckRecord[];
  safetyCheckDocs: LegalizedDocumentRecord[];
  visualStandardDocs: LegalizedDocumentRecord[];
  blitzEntregaDocs: LegalizedDocumentRecord[];
  blitzPuxadaDocs: LegalizedDocumentRecord[];
  blitzEmpilhadeiraDocs: LegalizedDocumentRecord[];
  caminhoesDocs: LegalizedDocumentRecord[];
  puxadaCheckDocs: LegalizedDocumentRecord[];
  estratificacaoDocs: LegalizedDocumentRecord[];
  onAddRecords: (items: LegalizedDocumentRecord[]) => void;
  onUpdateRecord: (id: string, patch: Partial<LegalizedDocumentRecord>) => void;
}

type OperationTypeFilter = 'Entrega' | 'Puxada' | 'Armazém' | 'Frota Geral';
type AnalysisSubTab = 'overview' | 'pareto';
type MonthlyMetricKey =
  | 'ivPct'
  | 'conformityPct'
  | 'traceabilityPct'
  | 'rigorPct'
  | 'nokResolutionPct';
type RankingTabKey = 'bottom' | 'top' | 'inspectors' | 'drivers';

const MONTHLY_METRICS: { key: MonthlyMetricKey; label: string }[] = [
  { key: 'ivPct', label: 'IV Geral' },
  { key: 'conformityPct', label: 'Conformidade' },
  { key: 'traceabilityPct', label: 'Rastreabilidade' },
  { key: 'rigorPct', label: 'Rigor' },
  { key: 'nokResolutionPct', label: 'Tratativa NOK' },
];

const GRADE_META: Record<
  QualityGrade,
  { color: string; label: string; badgeClass: string }
> = {
  Excelente: {
    color: '#0231cc',
    label: 'Excelente (≥90%)',
    badgeClass: 'bg-blue-100 text-[#012499] border-blue-300',
  },
  Adequado: {
    color: '#2455F5',
    label: 'Adequado (78–89%)',
    badgeClass: 'bg-blue-50 text-[#2455F5] border-blue-200',
  },
  Atenção: {
    color: '#3B82F6',
    label: 'Atenção (62–77%)',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  Crítico: {
    color: '#93C5FD',
    label: 'Crítico (<62%)',
    badgeClass: 'bg-slate-100 text-[#012499] border-slate-300',
  },
};

function barGradient(score: number): string {
  if (score >= 90) return 'linear-gradient(180deg, #2455F5 0%, #012499 100%)';
  if (score >= 78) return 'linear-gradient(180deg, #3B82F6 0%, #2455F5 100%)';
  if (score >= 62) return 'linear-gradient(180deg, #60A5FA 0%, #2563EB 100%)';
  return 'linear-gradient(180deg, #93C5FD 0%, #3B82F6 100%)';
}

function horizBarColor(score: number): string {
  if (score >= 90) return '#0231cc';
  if (score >= 78) return '#2455F5';
  if (score >= 62) return '#3B82F6';
  return '#60A5FA';
}

function scoreTextClass(score: number): string {
  if (score >= 90) return 'text-[#012499]';
  if (score >= 78) return 'text-[#2455F5]';
  if (score >= 62) return 'text-blue-600';
  return 'text-sky-700';
}

export const QualityIvView: React.FC<QualityIvViewProps> = ({
  vehicles,
  complianceChecks,
  safetyCheckDocs,
  visualStandardDocs,
  blitzEntregaDocs,
  blitzPuxadaDocs,
  blitzEmpilhadeiraDocs,
  caminhoesDocs,
  puxadaCheckDocs,
  estratificacaoDocs,
  onAddRecords,
  onUpdateRecord,
}) => {
  const savedConfig = useMemo(
    () => parseQualityIvConfig(estratificacaoDocs),
    [estratificacaoDocs]
  );

  const [subTab, setSubTab] = useState<AnalysisSubTab>('overview');
  const [monthlyMetric, setMonthlyMetric] = useState<MonthlyMetricKey>('ivPct');
  const [selectedMonth, setSelectedMonth] = useState<StratifiedMonthShort | 'ALL'>('ALL');
  const [selectedFamily, setSelectedFamily] = useState<QualityChecklistFamilyId | 'ALL'>('ALL');
  const [selectedOperation, setSelectedOperation] = useState<OperationTypeFilter | 'ALL'>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<QualityGrade | 'ALL'>('ALL');
  const [selectedPlate, setSelectedPlate] = useState<string | 'ALL'>('ALL');

  const [hoveredGrade, setHoveredGrade] = useState<QualityGrade | null>(null);
  const [rankingTab, setRankingTab] = useState<RankingTabKey>('bottom');

  const [recordsModalOpen, setRecordsModalOpen] = useState(false);
  const [recordsSearch, setRecordsSearch] = useState('');
  const [recordsFlagFilter, setRecordsFlagFilter] = useState<'ALL' | 'FLAGGED' | 'CLEAN'>('ALL');
  const [selectedExecution, setSelectedExecution] =
    useState<QualityAuditExecutionRow | null>(null);

  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [draftTarget, setDraftTarget] = useState<number>(savedConfig.targetIvPct);
  const [draftAuditor, setDraftAuditor] = useState<string>(savedConfig.auditorName);
  const [draftNotes, setDraftNotes] = useState<string>(savedConfig.auditNotes);
  const [notice, setNotice] = useState<string | null>(null);

  const analysis = useMemo(
    () =>
      computeQualityIvAnalysis({
        vehicles,
        complianceChecks,
        safetyCheckDocs,
        visualStandardDocs,
        blitzEntregaDocs,
        blitzPuxadaDocs,
        blitzEmpilhadeiraDocs,
        caminhoesDocs,
        puxadaCheckDocs,
        estratificacaoDocs,
        selectedMonth,
        selectedFamily,
        selectedOperation,
        selectedGrade,
        selectedPlate,
      }),
    [
      vehicles,
      complianceChecks,
      safetyCheckDocs,
      visualStandardDocs,
      blitzEntregaDocs,
      blitzPuxadaDocs,
      blitzEmpilhadeiraDocs,
      caminhoesDocs,
      puxadaCheckDocs,
      estratificacaoDocs,
      selectedMonth,
      selectedFamily,
      selectedOperation,
      selectedGrade,
      selectedPlate,
    ]
  );

  const hasFilters =
    selectedMonth !== 'ALL' ||
    selectedFamily !== 'ALL' ||
    selectedOperation !== 'ALL' ||
    selectedGrade !== 'ALL' ||
    selectedPlate !== 'ALL';

  const clearFilters = () => {
    setSelectedMonth('ALL');
    setSelectedFamily('ALL');
    setSelectedOperation('ALL');
    setSelectedGrade('ALL');
    setSelectedPlate('ALL');
  };

  const visibleMonthlyPoints = useMemo(() => {
    const hasLate = analysis.monthlySeries.some(
      (p) =>
        (p.month === 'SET' || p.month === 'OUT' || p.month === 'NOV' || p.month === 'DEZ') &&
        p.ivPct !== null
    );
    return hasLate ? analysis.monthlySeries : analysis.monthlySeries.slice(0, 8);
  }, [analysis.monthlySeries]);

  const pillarList = useMemo(
    () => [
      {
        key: 'coberturaPct',
        label: 'Cobertura da Frota',
        pct: analysis.pillars.coberturaPct,
        detail: `${analysis.totals.coveredAssetsCount}/${analysis.totals.activeFleetCount} ativos`,
      },
      {
        key: 'rastreabilidadePct',
        label: 'Rastreabilidade',
        pct: analysis.pillars.rastreabilidadePct,
        detail: `${analysis.totals.cleanExecutionsPct}% íntegros`,
      },
      {
        key: 'rigorPct',
        label: 'Rigor de Aplicação',
        pct: analysis.pillars.rigorPct,
        detail:
          analysis.totals.crossCheckCount > 0
            ? `${analysis.totals.crossCheckConsistentCount}/${analysis.totals.crossCheckCount} cruzados OK`
            : 'Sem divergências',
      },
      {
        key: 'conformidadePct',
        label: 'Conformidade Técnica',
        pct: analysis.pillars.conformidadePct,
        detail: `${analysis.totals.totalItemsChecked} itens avaliados`,
      },
      {
        key: 'tratativaPct',
        label: 'Tratativa de NOKs',
        pct: analysis.pillars.tratativaPct,
        detail: `${analysis.totals.resolvedNoks}/${analysis.totals.totalNoks} resolvidos (${analysis.totals.resolvedIn1DayPct}% ≤24h)`,
      },
    ],
    [analysis.pillars, analysis.totals]
  );


  const answerPercentages = useMemo(() => {
    const { okTotal, nokTotal, naTotal, unansweredTotal, totalSlots } =
      analysis.answerComposition;
    if (totalSlots === 0) {
      return { okPct: 0, nokPct: 0, naPct: 0, unansweredPct: 0 };
    }
    return {
      okPct: Math.round((okTotal / totalSlots) * 1000) / 10,
      nokPct: Math.round((nokTotal / totalSlots) * 1000) / 10,
      naPct: Math.round((naTotal / totalSlots) * 1000) / 10,
      unansweredPct: Math.round((unansweredTotal / totalSlots) * 1000) / 10,
    };
  }, [analysis.answerComposition]);

  const gradeDonutData = useMemo(() => {
    const size = 166;
    const strokeWidth = 28;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const total = analysis.totals.totalExecutions;
    let cumulative = 0;

    const slices = analysis.gradeDistribution.map((item) => {
      const pctFloat = total > 0 ? item.count / total : 0;
      const dashLength = pctFloat * circumference;
      const gapLength = circumference - dashLength;
      const dashOffset = -cumulative * circumference;
      cumulative += pctFloat;
      return {
        ...item,
        color: GRADE_META[item.grade].color,
        label: GRADE_META[item.grade].label,
        dashLength,
        gapLength,
        dashOffset,
      };
    });

    return { size, strokeWidth, radius, total, slices };
  }, [analysis.gradeDistribution, analysis.totals.totalExecutions]);

  const modalFilteredExecutions = useMemo(() => {
    const q = recordsSearch.trim().toLowerCase();
    return analysis.executions.filter((row) => {
      if (recordsFlagFilter === 'FLAGGED' && row.flags.length === 0) return false;
      if (recordsFlagFilter === 'CLEAN' && row.flags.length > 0) return false;
      if (!q) return true;
      return (
        row.plate.toLowerCase().includes(q) ||
        row.familyLabel.toLowerCase().includes(q) ||
        row.responsible.toLowerCase().includes(q) ||
        row.driverOrOperator.toLowerCase().includes(q) ||
        row.flags.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [analysis.executions, recordsFlagFilter, recordsSearch]);

  const openConfigModal = () => {
    setDraftTarget(savedConfig.targetIvPct);
    setDraftAuditor(savedConfig.auditorName);
    setDraftNotes(savedConfig.auditNotes);
    setConfigModalOpen(true);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig: QualityIvConfig = {
      targetIvPct: draftTarget,
      auditorName: draftAuditor,
      auditNotes: draftNotes,
      updatedAt: new Date().toLocaleDateString('pt-BR'),
    };
    const record = buildQualityIvConfigRecord(nextConfig);
    const existing = estratificacaoDocs.find((d) => d.id === record.id);
    if (existing) {
      onUpdateRecord(existing.id, record);
    } else {
      onAddRecords([record]);
    }
    setConfigModalOpen(false);
    setNotice(`Meta IV atualizada para ${record.expiryDate}.`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        {
          Indicador: 'IV Geral dos Checklists (%)',
          Valor: `${analysis.ivScorePct}%`,
          Meta: `${savedConfig.targetIvPct}%`,
          Detalhe: analysis.grade,
        },
        ...pillarList.map((p) => ({
          Indicador: `Pilar · ${p.label}`,
          Valor: `${p.pct}%`,
          Meta: `${savedConfig.targetIvPct}%`,
          Detalhe: p.detail,
        })),
        {
          Indicador: 'Checklists Íntegros (sem alertas)',
          Valor: `${analysis.totals.cleanExecutionsPct}%`,
          Meta: '100%',
          Detalhe: `${analysis.totals.totalExecutions - analysis.totals.flaggedExecutionsCount}/${analysis.totals.totalExecutions}`,
        },
      ]),
      'Resumo e 5 Pilares'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        analysis.families.map((f) => ({
          Checklist: f.label,
          Operacao: f.operation,
          Checklists: f.executionsCount,
          Ativos_Unicos: f.uniqueAssetsCount,
          IV_Modulo: `${f.ivScorePct}%`,
          Conformidade: `${f.avgConformityPct}%`,
          Rastreabilidade: `${f.avgTraceabilityPct}%`,
          Rigor: `${f.avgRigorPct}%`,
          NOKs: f.nokTotal,
          Com_Alertas: f.flaggedCount,
        }))
      ),
      'Por Checklist'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        analysis.flagPareto.length > 0
          ? analysis.flagPareto.map((f) => ({
              Alerta: f.flag,
              Ocorrencias: f.count,
              Participacao_Pct: `${f.pct}%`,
            }))
          : [{ Alerta: 'Nenhum alerta registrado', Ocorrencias: 0, Participacao_Pct: '0%' }]
      ),
      'Pareto Alertas'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        analysis.crossChecks.length > 0
          ? analysis.crossChecks.map((c) => ({
              Placa: c.plate,
              Mes: c.month,
              Blitz: c.blitzLabel,
              Blitz_Pct: `${c.blitzPct}%`,
              Mensal: c.mensalLabel,
              Mensal_Pct: `${c.mensalPct}%`,
              Diferenca_PP: c.diffPp,
              Situacao: c.consistent ? 'Consistente' : 'Divergência (>10 p.p.)',
            }))
          : [{ Placa: 'Sem pares comparáveis', Mes: '-' }]
      ),
      'Auditoria Cruzada'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        analysis.executions.map((r) => ({
          Checklist: r.familyLabel,
          Operacao: r.operation,
          Momento: r.moment,
          Mes: r.month,
          Data: r.date,
          Placa: r.plate,
          Responsavel: r.responsible,
          Motorista: r.driverOrOperator,
          IV: `${r.qualityIvPct}%`,
          Conformidade: `${r.conformityPct}%`,
          Rastreabilidade: `${r.traceabilityPct}%`,
          Rigor: `${r.rigorPct}%`,
          Alertas: r.flags.join(' | ') || 'Conforme',
        }))
      ),
      'Auditorias'
    );
    XLSX.writeFile(wb, '1.3_Item_7_Qualidade_IV_Checklists.xlsx');
    setNotice('Planilha completa exportada com sucesso.');
    setTimeout(() => setNotice(null), 3000);
  };

  const deltaFromTarget = analysis.ivScorePct - savedConfig.targetIvPct;

  return (
    <div className="space-y-4">
      {/* Header Bar & Sub-tabs */}
      <section className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#012499]">
              1.3 · Item 7 — Qualidade dos Checklists (IV)
            </h2>
            <p className="text-xs text-black mt-0.5">
              Auditoria multidimensional do Indicador de Valor (Cobertura, Rastreabilidade, Rigor, Conformidade e Tratativa) · Meta {savedConfig.targetIvPct}%
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por Operação"
              value={selectedOperation}
              onChange={(e) =>
                setSelectedOperation(e.target.value as OperationTypeFilter | 'ALL')
              }
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="ALL">Todas operações</option>
              <option value="Entrega">Entrega</option>
              <option value="Puxada">Puxada</option>
              <option value="Armazém">Armazém</option>
              <option value="Frota Geral">Frota Geral</option>
            </select>

            <select
              aria-label="Filtrar por Mês"
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value as StratifiedMonthShort | 'ALL')
              }
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <option value="ALL">Todos os meses</option>
              {STRATIFIED_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-9 px-3 rounded-xl border border-blue-200 bg-blue-50 text-[#0231cc] hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FilterX className="w-3.5 h-3.5" />
                Limpar
              </button>
            )}

            <button
              type="button"
              onClick={openConfigModal}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#2455F5]" />
              Meta
            </button>

            <button
              type="button"
              onClick={() => setRecordsModalOpen(true)}
              className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#012499] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#2455F5]" />
              Ver lista ({analysis.totals.totalExecutions})
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="h-9 px-4 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'overview' as const, label: 'Visão Executiva & Pilares', icon: BarChart3 },
              {
                id: 'pareto' as const,
                label: `Pareto, Respostas & Frota (${analysis.flagPareto.length})`,
                icon: ShieldAlert,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0231cc] text-white shadow-[0_2px_6px_rgba(2,49,204,0.28)]'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-[#012499]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {selectedFamily !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedFamily('ALL')}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Checklist filtrado ×
              </button>
            )}
            {selectedGrade !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedGrade('ALL')}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Faixa: {selectedGrade} ×
              </button>
            )}
            {selectedPlate !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedPlate('ALL')}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-semibold text-[#012499] hover:bg-blue-100 cursor-pointer"
              >
                Placa: {selectedPlate} ×
              </button>
            )}
            {notice && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#2455F5]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {notice}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 6 Executive KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>IV Geral</span>
            <Target className="w-3.5 h-3.5 text-[#2455F5]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-extrabold font-mono-tabular leading-none ${scoreTextClass(
                analysis.ivScorePct
              )}`}
            >
              {analysis.ivScorePct}%
            </span>
            <span
              className={`text-[11px] font-bold font-mono-tabular ${
                deltaFromTarget >= 0 ? 'text-[#2455F5]' : 'text-sky-700'
              }`}
            >
              {deltaFromTarget >= 0 ? `+${deltaFromTarget}` : deltaFromTarget} p.p.
            </span>
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.grade} · Meta {savedConfig.targetIvPct}%
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Cobertura Frota</span>
            <Truck className="w-3.5 h-3.5 text-[#0231cc]" />
          </div>
          <div
            className={`mt-1 font-display text-2xl font-extrabold font-mono-tabular leading-none ${scoreTextClass(
              analysis.pillars.coberturaPct
            )}`}
          >
            {analysis.pillars.coberturaPct}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.totals.coveredAssetsCount}/{analysis.totals.activeFleetCount} ativos cobertos
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Conformidade</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#2455F5]" />
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-[#012499] font-mono-tabular leading-none">
            {analysis.pillars.conformidadePct}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.totals.totalItemsChecked} itens checados
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Rastreabilidade</span>
            <ClipboardCheck className="w-3.5 h-3.5 text-[#2455F5]" />
          </div>
          <div className="mt-1 font-display text-2xl font-extrabold text-[#012499] font-mono-tabular leading-none">
            {analysis.pillars.rastreabilidadePct}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.totals.cleanExecutionsPct}% sem alertas ({analysis.totals.totalExecutions})
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Rigor Aplicação</span>
            <ShieldAlert className="w-3.5 h-3.5 text-[#0231cc]" />
          </div>
          <div
            className={`mt-1 font-display text-2xl font-extrabold font-mono-tabular leading-none ${scoreTextClass(
              analysis.pillars.rigorPct
            )}`}
          >
            {analysis.pillars.rigorPct}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.totals.flaggedExecutionsCount} checks com alerta
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <span>Tratativa NOK</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#2455F5]" />
          </div>
          <div
            className={`mt-1 font-display text-2xl font-extrabold font-mono-tabular leading-none ${scoreTextClass(
              analysis.pillars.tratativaPct
            )}`}
          >
            {analysis.pillars.tratativaPct}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 mt-1">
            {analysis.totals.resolvedNoks}/{analysis.totals.totalNoks} NOKs · {analysis.totals.resolvedIn1DayPct}% ≤24h
          </div>
        </div>
      </section>

      {/* SUB-TAB 1: OVERVIEW */}
      {subTab === 'overview' && (
        <>

          {/* Row 1: Evolução Mensal + IV por Operação */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Chart 1: Série Mensal com Seletor de Métrica */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    EVOLUÇÃO MENSAL —{' '}
                    {MONTHLY_METRICS.find((m) => m.key === monthlyMetric)?.label.toUpperCase()}
                  </h3>
                  <span className="text-[11px] font-medium text-slate-500">
                    Linha tracejada: Meta {savedConfig.targetIvPct}% · Clique na barra para filtrar o mês
                  </span>
                </div>
                <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 border border-slate-200/80">
                  {MONTHLY_METRICS.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMonthlyMetric(m.key)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        monthlyMetric === m.key
                          ? 'bg-white text-[#012499] shadow-xs'
                          : 'text-slate-600 hover:text-[#012499]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <div className="relative h-[190px] pl-9 pr-1 pt-5">
                  <div className="absolute inset-y-0 left-9 right-1 top-5 bottom-0 flex flex-col justify-between pointer-events-none">
                    {[100, 50, 0].map((tick) => (
                      <div key={tick} className="relative flex items-center w-full">
                        <span className="absolute -left-9 w-7 text-right text-[11px] font-mono-tabular text-slate-400 leading-none">
                          {tick}%
                        </span>
                        <div
                          className={`w-full border-t ${
                            tick === 0 ? 'border-slate-300' : 'border-slate-100'
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  <div
                    className="absolute left-9 right-1 border-t-2 border-dashed border-sky-400 pointer-events-none z-20"
                    style={{
                      top: `calc(1.25rem + ${(100 - savedConfig.targetIvPct) / 100} * (100% - 1.25rem))`,
                    }}
                  />

                  <div
                    className="relative z-10 h-full grid gap-2.5 items-end"
                    style={{
                      gridTemplateColumns: `repeat(${visibleMonthlyPoints.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {visibleMonthlyPoints.map((pt) => {
                      const rawVal = pt[monthlyMetric];
                      const val = rawVal ?? 0;
                      const active = selectedMonth === pt.month;
                      const dimmed = selectedMonth !== 'ALL' && !active;
                      return (
                        <button
                          key={pt.month}
                          type="button"
                          disabled={rawVal === null}
                          onClick={() => setSelectedMonth(active ? 'ALL' : pt.month)}
                          title={`${pt.month}: ${val}% (${pt.executionsCount} checklists)`}
                          className="group h-full flex flex-col items-center justify-end cursor-pointer focus-visible:outline-none min-w-0"
                        >
                          {rawVal !== null && (
                            <span className="text-xs font-bold font-mono-tabular text-[#012499] mb-1 leading-none">
                              {val}%
                            </span>
                          )}
                          <div className="w-full max-w-[42px] flex-1 flex items-end justify-center">
                            <div
                              className="w-full rounded-t-lg transition-opacity group-hover:brightness-110"
                              style={{
                                height: rawVal !== null ? `${Math.max(val, 6)}%` : '0%',
                                background: barGradient(val),
                                opacity: dimmed ? 0.35 : 1,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="pl-9 pr-1 pt-2 grid gap-2.5"
                  style={{
                    gridTemplateColumns: `repeat(${visibleMonthlyPoints.length}, minmax(0, 1fr))`,
                  }}
                >
                  {visibleMonthlyPoints.map((pt) => (
                    <button
                      key={pt.month}
                      type="button"
                      onClick={() =>
                        setSelectedMonth(selectedMonth === pt.month ? 'ALL' : pt.month)
                      }
                      className={`text-center text-xs cursor-pointer ${
                        selectedMonth === pt.month
                          ? 'font-bold text-[#012499]'
                          : 'font-semibold text-slate-600'
                      }`}
                    >
                      <div>{pt.month}</div>
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        {pt.executionsCount}x
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart 2: IV por Operação com Detalhamento */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  IV (%) POR OPERAÇÃO
                </h3>
                <span className="text-[11px] text-slate-500">
                  Clique para filtrar
                </span>
              </div>

              <div className="mt-4">
                <div className="relative h-[165px] pl-9 pr-1 pt-5">
                  <div className="absolute inset-y-0 left-9 right-1 top-5 bottom-0 flex flex-col justify-between pointer-events-none">
                    {[100, 50, 0].map((tick) => (
                      <div key={tick} className="relative flex items-center w-full">
                        <span className="absolute -left-9 w-7 text-right text-[11px] font-mono-tabular text-slate-400 leading-none">
                          {tick}%
                        </span>
                        <div
                          className={`w-full border-t ${
                            tick === 0 ? 'border-slate-300' : 'border-slate-100'
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  <div
                    className="relative z-10 h-full grid gap-4 items-end"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, analysis.operationBreakdown.length)}, minmax(0, 1fr))`,
                    }}
                  >
                    {analysis.operationBreakdown.map((op) => {
                      const active = selectedOperation === op.operation;
                      const dimmed = selectedOperation !== 'ALL' && !active;
                      return (
                        <button
                          key={op.operation}
                          type="button"
                          onClick={() =>
                            setSelectedOperation(active ? 'ALL' : op.operation)
                          }
                          title={`${op.operation}: IV ${op.ivPct}% | Conf ${op.conformityPct}% | Rastr ${op.traceabilityPct}% | Rigor ${op.rigorPct}%`}
                          className="group h-full flex flex-col items-center justify-end cursor-pointer focus-visible:outline-none min-w-0"
                        >
                          <span className="text-xs font-bold font-mono-tabular text-[#012499] mb-1 leading-none">
                            {op.ivPct}%
                          </span>
                          <div className="w-full max-w-[52px] flex-1 flex items-end justify-center">
                            <div
                              className="w-full rounded-t-lg transition-opacity group-hover:brightness-110"
                              style={{
                                height: `${Math.max(op.ivPct, 6)}%`,
                                background: barGradient(op.ivPct),
                                opacity: dimmed ? 0.35 : 1,
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="pl-9 pr-1 pt-2 grid gap-4"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, analysis.operationBreakdown.length)}, minmax(0, 1fr))`,
                  }}
                >
                  {analysis.operationBreakdown.map((op) => (
                    <button
                      key={op.operation}
                      type="button"
                      onClick={() =>
                        setSelectedOperation(
                          selectedOperation === op.operation ? 'ALL' : op.operation
                        )
                      }
                      className={`text-center text-xs truncate cursor-pointer ${
                        selectedOperation === op.operation
                          ? 'font-bold text-[#012499]'
                          : 'font-semibold text-slate-600'
                      }`}
                    >
                      <div>{op.operation}</div>
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        {op.executionsCount} chk · {op.flaggedCount} al.
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Row 2: 3 Cards (Donut + Checklists + Rankings) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Chart 3: Classificação dos Checklists (Donut) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                CLASSIFICAÇÃO DA QUALIDADE
              </h3>

              <div className="my-4 flex flex-col items-center gap-4">
                <div className="relative shrink-0 w-[160px] h-[160px]">
                  <svg
                    viewBox={`0 0 ${gradeDonutData.size} ${gradeDonutData.size}`}
                    className="w-full h-full -rotate-90"
                  >
                    <circle
                      cx={gradeDonutData.size / 2}
                      cy={gradeDonutData.size / 2}
                      r={gradeDonutData.radius}
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth={gradeDonutData.strokeWidth}
                    />
                    {gradeDonutData.total > 0 &&
                      gradeDonutData.slices
                        .filter((s) => s.count > 0)
                        .map((slice) => {
                          const isSelected =
                            selectedGrade === 'ALL' || selectedGrade === slice.grade;
                          const isHovered = hoveredGrade === slice.grade;
                          return (
                            <circle
                              key={slice.grade}
                              cx={gradeDonutData.size / 2}
                              cy={gradeDonutData.size / 2}
                              r={gradeDonutData.radius}
                              fill="none"
                              stroke={slice.color}
                              strokeWidth={
                                isHovered
                                  ? gradeDonutData.strokeWidth + 4
                                  : gradeDonutData.strokeWidth
                              }
                              strokeDasharray={`${Math.max(slice.dashLength - 1.2, 0)} ${
                                slice.gapLength + 1.2
                              }`}
                              strokeDashoffset={slice.dashOffset}
                              opacity={isSelected ? 1 : 0.3}
                              className="transition-all duration-200 cursor-pointer"
                              onMouseEnter={() => setHoveredGrade(slice.grade)}
                              onMouseLeave={() => setHoveredGrade(null)}
                              onClick={() =>
                                setSelectedGrade(
                                  selectedGrade === slice.grade ? 'ALL' : slice.grade
                                )
                              }
                            />
                          );
                        })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                    <span className="font-display text-2xl font-extrabold text-[#012499] font-mono-tabular leading-none">
                      {hoveredGrade
                        ? gradeDonutData.slices.find((s) => s.grade === hoveredGrade)?.count ??
                          gradeDonutData.total
                        : gradeDonutData.total}
                    </span>
                    <span className="text-xs font-medium text-slate-500 mt-1">
                      {hoveredGrade ?? 'Checklists'}
                    </span>
                  </div>
                </div>

                <ul className="w-full space-y-1.5">
                  {gradeDonutData.slices.map((slice) => {
                    const active = selectedGrade === slice.grade;
                    return (
                      <li key={slice.grade}>
                        <button
                          type="button"
                          onMouseEnter={() => setHoveredGrade(slice.grade)}
                          onMouseLeave={() => setHoveredGrade(null)}
                          onClick={() => setSelectedGrade(active ? 'ALL' : slice.grade)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-50 font-semibold text-[#012499]'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: slice.color }}
                            />
                            <span className="truncate">{slice.label}</span>
                          </span>
                          <span className="font-mono-tabular shrink-0 font-bold text-[#012499]">
                            {slice.count} ({slice.pct}%)
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* Chart 4: IV por Checklist */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  IV (%) POR CHECKLIST
                </h3>
                <span className="text-[11px] text-slate-500">Qtd · IV</span>
              </div>

              <div className="mt-4 space-y-2.5 flex-1">
                {analysis.families.map((fam) => {
                  const active = selectedFamily === fam.familyId;
                  const dimmed = selectedFamily !== 'ALL' && !active;
                  return (
                    <button
                      key={fam.familyId}
                      type="button"
                      onClick={() => setSelectedFamily(active ? 'ALL' : fam.familyId)}
                      style={{ opacity: dimmed ? 0.38 : 1 }}
                      title={`${fam.label}: ${fam.executionsCount} execuções · ${fam.nokTotal} NOKs · ${fam.flaggedCount} alertas`}
                      className="w-full flex items-center gap-2.5 text-xs group cursor-pointer"
                    >
                      <span className="w-32 shrink-0 text-left font-medium text-slate-700 group-hover:text-[#012499] truncate">
                        {fam.shortLabel}
                      </span>
                      <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(5, fam.ivScorePct)}%`,
                            backgroundColor: horizBarColor(fam.ivScorePct),
                          }}
                        />
                      </div>
                      <span className="text-[10.5px] font-mono-tabular text-slate-400 shrink-0 w-7 text-right">
                        {fam.executionsCount}x
                      </span>
                      <span className="w-9 text-right font-bold font-mono-tabular text-[#012499] shrink-0">
                        {fam.ivScorePct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chart 5: Rankings (Menor IV, Melhor IV, Inspetores, Motoristas) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    {rankingTab === 'bottom'
                      ? 'VEÍCULOS · MENOR IV'
                      : rankingTab === 'top'
                        ? 'VEÍCULOS · TOP IV'
                        : rankingTab === 'inspectors'
                          ? 'INSPETORES · IV MÉDIO'
                          : 'MOTORISTAS · IV MÉDIO'}
                  </h3>
                  <Users className="w-4 h-4 text-[#2455F5]" />
                </div>

                <div className="grid grid-cols-4 rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 gap-0.5">
                  {[
                    { key: 'bottom' as const, label: 'Críticos' },
                    { key: 'top' as const, label: 'Melhores' },
                    { key: 'inspectors' as const, label: 'Inspetores' },
                    { key: 'drivers' as const, label: 'Condutores' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setRankingTab(tab.key)}
                      className={`px-1.5 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer truncate ${
                        rankingTab === tab.key
                          ? 'bg-white text-[#012499] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-2.5 flex-1">
                {rankingTab === 'bottom' || rankingTab === 'top' ? (
                  (rankingTab === 'bottom'
                    ? analysis.plateRankingBottom
                    : analysis.plateRankingTop
                  ).length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Sem registros para os filtros atuais.
                    </div>
                  ) : (
                    (rankingTab === 'bottom'
                      ? analysis.plateRankingBottom
                      : analysis.plateRankingTop
                    ).map((item) => {
                      const active = selectedPlate === item.plate;
                      return (
                        <button
                          key={item.plate}
                          type="button"
                          onClick={() =>
                            setSelectedPlate(active ? 'ALL' : item.plate)
                          }
                          title={`${item.plate} (${item.operation}): ${item.executionsCount} checks · ${item.nokTotal} NOKs · ${item.flaggedCount} alertas`}
                          className={`w-full flex items-center gap-2.5 text-xs rounded-md px-1 py-0.5 cursor-pointer ${
                            active ? 'bg-blue-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="w-20 shrink-0 text-left font-mono-tabular font-bold text-[#012499] truncate">
                            {item.plate}
                          </span>
                          <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(5, item.avgIvPct)}%`,
                                backgroundColor: horizBarColor(item.avgIvPct),
                              }}
                            />
                          </div>
                          <span className="text-[10.5px] font-mono-tabular text-slate-400 shrink-0 w-6 text-right">
                            {item.executionsCount}x
                          </span>
                          <span className="w-9 text-right font-bold font-mono-tabular text-[#012499] shrink-0">
                            {item.avgIvPct}%
                          </span>
                        </button>
                      );
                    })
                  )
                ) : (rankingTab === 'inspectors'
                    ? analysis.inspectorRanking
                    : analysis.driverRanking
                  ).length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Sem nomes nominais para os filtros atuais.
                  </div>
                ) : (
                  (rankingTab === 'inspectors'
                    ? analysis.inspectorRanking
                    : analysis.driverRanking
                  )
                    .slice(0, 8)
                    .map((person) => (
                      <div
                        key={person.name}
                        title={`${person.name}: ${person.count} checks · Conf ${person.avgConformityPct}% · Rastr ${person.avgTraceabilityPct}% · ${person.nokTotal} NOKs`}
                        className="flex items-center gap-2.5 text-xs py-0.5"
                      >
                        <span className="w-24 shrink-0 text-left font-medium text-slate-700 truncate">
                          {person.name}
                        </span>
                        <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(5, person.avgIvPct)}%`,
                              backgroundColor: horizBarColor(person.avgIvPct),
                            }}
                          />
                        </div>
                        <span className="text-[10.5px] font-mono-tabular text-slate-400 shrink-0 w-6 text-right">
                          {person.count}x
                        </span>
                        <span className="w-9 text-right font-bold font-mono-tabular text-[#012499] shrink-0">
                          {person.avgIvPct}%
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {/* SUB-TAB 2: PARETO, COMPOSIÇÃO DE RESPOSTAS, MOMENTO & FROTA DESCOBERTA */}
      {subTab === 'pareto' && (
        <div className="space-y-4">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Pareto de Alertas que Derrubam o IV */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    PARETO DE ALERTAS QUE DERRUBAM O IV
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Principais desvios de preenchimento, rastreio ou rigor nos checklists
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#0231cc] text-xs font-bold font-mono-tabular">
                  {analysis.totals.flaggedExecutionsCount} c/ alertas
                </span>
              </div>

              {analysis.flagPareto.length === 0 ? (
                <div className="mt-6 p-8 rounded-xl border border-dashed border-blue-200 bg-blue-50/40 text-center text-xs font-semibold text-[#0231cc]">
                  Nenhum alerta de qualidade detectado nos checklists filtrados.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {analysis.flagPareto.map((item, idx) => (
                    <div key={item.flag} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-[#012499] truncate">
                          {idx + 1}. {item.flag}
                        </span>
                        <span className="font-mono-tabular font-bold text-slate-700 shrink-0">
                          {item.count} ({item.pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0231cc] to-[#3B82F6]"
                          style={{ width: `${Math.max(6, item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Composição das Respostas + Momento */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#012499]">
                    COMPOSIÇÃO DAS RESPOSTAS NOS CHECKLISTS DETALHADOS
                  </h3>
                  <span className="text-xs font-mono-tabular font-bold text-slate-500">
                    {analysis.answerComposition.totalSlots.toLocaleString('pt-BR')} posições
                  </span>
                </div>

                {/* Stacked Bar */}
                <div className="mt-3 h-4 rounded-full bg-slate-100 overflow-hidden flex">
                  {answerPercentages.okPct > 0 && (
                    <div
                      className="bg-[#0231cc] h-full"
                      style={{ width: `${answerPercentages.okPct}%` }}
                      title={`OK: ${answerPercentages.okPct}%`}
                    />
                  )}
                  {answerPercentages.nokPct > 0 && (
                    <div
                      className="bg-[#2563EB] h-full"
                      style={{ width: `${answerPercentages.nokPct}%` }}
                      title={`NOK: ${answerPercentages.nokPct}%`}
                    />
                  )}
                  {answerPercentages.naPct > 0 && (
                    <div
                      className="bg-[#93C5FD] h-full"
                      style={{ width: `${answerPercentages.naPct}%` }}
                      title={`N/A: ${answerPercentages.naPct}%`}
                    />
                  )}
                  {answerPercentages.unansweredPct > 0 && (
                    <div
                      className="bg-sky-300 h-full"
                      style={{ width: `${answerPercentages.unansweredPct}%` }}
                      title={`Sem resposta: ${answerPercentages.unansweredPct}%`}
                    />
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    {
                      label: 'OK (Conforme)',
                      count: analysis.answerComposition.okTotal,
                      pct: answerPercentages.okPct,
                      dot: 'bg-[#0231cc]',
                    },
                    {
                      label: 'NOK (Desvio)',
                      count: analysis.answerComposition.nokTotal,
                      pct: answerPercentages.nokPct,
                      dot: 'bg-[#2563EB]',
                    },
                    {
                      label: 'N/A',
                      count: analysis.answerComposition.naTotal,
                      pct: answerPercentages.naPct,
                      dot: 'bg-[#93C5FD]',
                    },
                    {
                      label: 'Em aberto',
                      count: analysis.answerComposition.unansweredTotal,
                      pct: answerPercentages.unansweredPct,
                      dot: 'bg-sky-300',
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                        <span>{s.label}</span>
                      </div>
                      <div className="mt-1 font-mono-tabular font-extrabold text-[#012499]">
                        {s.count.toLocaleString('pt-BR')}{' '}
                        <span className="text-[11px] font-semibold text-slate-500">
                          ({s.pct}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  ANÁLISE POR MOMENTO DA INSPEÇÃO (SAÍDA × RETORNO × MENSAL)
                </h3>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {analysis.momentBreakdown.map((m) => (
                    <div
                      key={m.moment}
                      className="rounded-xl border border-slate-200/90 bg-[#F8FAFD] p-3"
                    >
                      <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        {m.moment}
                      </div>
                      <div
                        className={`mt-1 font-display text-xl font-extrabold font-mono-tabular ${scoreTextClass(
                          m.ivPct
                        )}`}
                      >
                        {m.ivPct}%
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular mt-0.5">
                        {m.count} checks ({m.pct}%)
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Veículos Ativos Sem Checklist no Período */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#012499]">
                  VEÍCULOS ATIVOS SEM COBERTURA NO PERÍODO ({analysis.uncoveredActivePlates.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Placas ativas na frota sem registro de checklist nos filtros atuais
                </p>
              </div>
              <span className="text-xs font-mono-tabular font-bold text-[#0231cc]">
                Cobertura atual: {analysis.pillars.coberturaPct}%
              </span>
            </div>

            {analysis.uncoveredActivePlates.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-blue-200 bg-blue-50/40 text-center text-xs font-semibold text-[#0231cc]">
                Todos os veículos ativos da frota possuem checklists registrados no recorte selecionado.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {analysis.uncoveredActivePlates.map((u) => (
                  <div
                    key={u.plate}
                    className="rounded-xl border border-blue-200/90 bg-blue-50/40 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono-tabular font-extrabold text-xs text-[#012499]">
                        {u.plate}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {u.model} · {u.sector}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-[#0231cc] text-[10px] font-bold shrink-0">
                      Pendente
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal: Ver Lista */}
      {recordsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setRecordsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#F7FAFE]">
              <div>
                <h4 className="font-display text-sm font-bold text-[#012499]">
                  Lista de Checklists Auditados ({modalFilteredExecutions.length})
                </h4>
                <p className="text-xs text-slate-500">
                  Clique em uma linha para ver os detalhes
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  {[
                    { key: 'ALL' as const, label: 'Todos' },
                    { key: 'FLAGGED' as const, label: 'Com alertas' },
                    { key: 'CLEAN' as const, label: 'Conformes' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setRecordsFlagFilter(opt.key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        recordsFlagFilter === opt.key
                          ? 'bg-white text-[#012499] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={recordsSearch}
                    onChange={(e) => setRecordsSearch(e.target.value)}
                    placeholder="Buscar placa, inspetor..."
                    className="h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs w-48"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setRecordsModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">Checklist</th>
                    <th className="py-2.5 px-2">Placa</th>
                    <th className="py-2.5 px-2">Mês/Data</th>
                    <th className="py-2.5 px-2">Responsável</th>
                    <th className="py-2.5 px-2 text-right">Conf.</th>
                    <th className="py-2.5 px-2 text-right">Preench.</th>
                    <th className="py-2.5 px-2 text-right">Rigor</th>
                    <th className="py-2.5 px-2 text-right">IV</th>
                    <th className="py-2.5 px-3">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {modalFilteredExecutions.slice(0, 150).map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedExecution(row)}
                      className="hover:bg-[#F7FAFF] cursor-pointer"
                    >
                      <td className="py-2 px-3 font-semibold text-[#012499]">
                        {row.familyLabel}
                      </td>
                      <td className="py-2 px-2 font-mono-tabular font-bold">{row.plate}</td>
                      <td className="py-2 px-2 font-mono-tabular text-[11px]">
                        {row.month} {row.date}
                      </td>
                      <td className="py-2 px-2 max-w-[180px] truncate">
                        {row.responsible}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular">
                        {row.conformityPct}%
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular">
                        {row.traceabilityPct}%
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular">
                        {row.rigorPct}%
                      </td>
                      <td className="py-2 px-2 text-right">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono-tabular font-bold text-[11px] ${
                            GRADE_META[row.grade].badgeClass
                          }`}
                        >
                          {row.qualityIvPct}%
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[11px] text-[#0231cc]">
                        {row.flags.length === 0 ? (
                          <span className="text-[#2455F5] font-medium">Conforme</span>
                        ) : (
                          row.flags.join(' · ')
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Execution Detail Modal */}
      {selectedExecution && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setSelectedExecution(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-display text-base font-bold text-[#012499]">
                  {selectedExecution.familyLabel} — {selectedExecution.plate}
                </h4>
                <p className="text-xs text-slate-500">
                  {selectedExecution.operation} · {selectedExecution.moment} · {selectedExecution.month}{' '}
                  {selectedExecution.date ? `(${selectedExecution.date})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExecution(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'IV Final', val: `${selectedExecution.qualityIvPct}%` },
                { label: 'Conformidade', val: `${selectedExecution.conformityPct}%` },
                { label: 'Rastreio', val: `${selectedExecution.traceabilityPct}%` },
                { label: 'Rigor', val: `${selectedExecution.rigorPct}%` },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl bg-slate-50 border border-slate-200/80 py-2.5 px-2"
                >
                  <div className="font-mono-tabular text-base font-extrabold text-[#012499]">
                    {m.val}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {m.label}
                  </div>
                </div>
              ))}
            </div>

            <div>
              {selectedExecution.flags.length === 0 ? (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-[#0231cc] flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  <span>Checklist 100% conforme.</span>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {selectedExecution.flags.map((flag, i) => (
                    <li
                      key={i}
                      className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-[#012499] flex items-center gap-2"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#2455F5]" />
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Config / Meta IV Modal */}
      {configModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setConfigModalOpen(false)}
        >
          <form
            onSubmit={handleSaveConfig}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#2455F5]" />
                <h4 className="font-display text-base font-bold text-[#012499]">
                  Parâmetros da Meta IV (%)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Meta do Indicador de Valor (IV %)
                </label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={draftTarget}
                  onChange={(e) => setDraftTarget(Number(e.target.value) || 90)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm font-mono-tabular font-bold text-[#012499]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Responsável pela Auditoria
                </label>
                <input
                  type="text"
                  value={draftAuditor}
                  onChange={(e) => setDraftAuditor(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observações
                </label>
                <textarea
                  rows={3}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfigModalOpen(false)}
                className="h-9 px-3.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                Salvar Meta
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
