import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Cog,
  Download,
  Filter,
  FolderOpen,
  History,
  Lock,
  Package,
  Plus,
  Scale,
  Search,
  Settings2,
  Trash2,
  Trophy,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ManutencaoSolicitacaoRecord,
  PreventiveAssetStatus,
  PreventiveCriterionSource,
  PreventiveGroupKey,
  PreventiveMaintenanceRecord,
  PreventivePaleteiraAsset,
  PreventivePeriodicityConfig,
  Vehicle,
} from '../types/fleet';
import {
  DEFAULT_PERIODICITY_CONFIG,
  PREVENTIVE_STANDARD_SERVICES,
  UnifiedPreventiveAsset,
  addMonthsIso,
  classifyVehiclePreventiveGroup,
  computeGroupStrictestSummary,
  evaluatePreventiveAssetStatus,
  loadPeriodicityConfig,
  loadPreventivePaleteiras,
  loadPreventiveRevisions,
  savePeriodicityConfig,
  savePreventivePaleteiras,
  savePreventiveRevisions,
} from '../services/preventiveMaintenanceStorage';
import { downloadCSV } from '../utils/formatters';
import { getLocalIsoDate } from '../utils/agendaAlerts';

interface PlanoManutencaoDigitalViewProps {
  vehicles: Vehicle[];
  manutencoes?: ManutencaoSolicitacaoRecord[];
  revisions?: PreventiveMaintenanceRecord[];
  paleteiras?: PreventivePaleteiraAsset[];
  periodicity?: PreventivePeriodicityConfig;
  onAddRevision?: (rev: PreventiveMaintenanceRecord) => void;
  onDeleteRevision?: (id: string) => void;
  onAddPaleteira?: (item: PreventivePaleteiraAsset) => void;
  onUpdatePaleteira?: (item: PreventivePaleteiraAsset) => void;
  onSavePeriodicity?: (cfg: PreventivePeriodicityConfig) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type PeriodFilter = '12m' | '6m' | '30d' | 'all';

const GROUP_COLORS: Record<
  PreventiveGroupKey,
  { stroke: string; bar: string; text: string; bg: string }
> = {
  Distribuição: {
    stroke: '#0231cc',
    bar: 'bg-[#0231cc]',
    text: 'text-[#0231cc]',
    bg: 'bg-[#EEF4FC]',
  },
  Puxada: {
    stroke: '#38BDF8',
    bar: 'bg-sky-500',
    text: 'text-sky-600',
    bg: 'bg-sky-50',
  },
  Empilhadeiras: {
    stroke: '#16A34A',
    bar: 'bg-emerald-600',
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
  },
  Paleteiras: {
    stroke: '#D97706',
    bar: 'bg-amber-500',
    text: 'text-amber-700',
    bg: 'bg-amber-50',
  },
};

const SOURCE_STYLE: Record<PreventiveCriterionSource, string> = {
  Histórico: 'text-violet-700',
  Legislação: 'text-rose-700',
  Fabricante: 'text-[#0231cc]',
  KM: 'text-sky-700',
  Horas: 'text-emerald-700',
};

function formatBrDate(iso?: string): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

export const PlanoManutencaoDigitalView: React.FC<PlanoManutencaoDigitalViewProps> = ({
  vehicles,
  manutencoes = [],
  revisions: remoteRevisions,
  paleteiras: remotePaleteiras,
  periodicity: remotePeriodicity,
  onAddRevision,
  onDeleteRevision,
  onAddPaleteira,
  onUpdatePaleteira,
  onSavePeriodicity,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [localRevisions, setLocalRevisions] = useState<PreventiveMaintenanceRecord[]>(() =>
    loadPreventiveRevisions()
  );
  const [localPaleteiras, setLocalPaleteiras] = useState<PreventivePaleteiraAsset[]>(() =>
    loadPreventivePaleteiras()
  );
  const [localPeriodicity, setLocalPeriodicity] = useState<PreventivePeriodicityConfig>(() =>
    loadPeriodicityConfig()
  );
  const revisions = remoteRevisions ?? localRevisions;
  const paleteiras = remotePaleteiras ?? localPaleteiras;
  const periodicity = remotePeriodicity ?? localPeriodicity;

  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('12m');
  const [groupFilter, setGroupFilter] = useState<'Todos' | PreventiveGroupKey>('Todos');
  const [dueFilter, setDueFilter] = useState<'Todos' | PreventiveAssetStatus>('Todos');
  const [sourceFilter, setSourceFilter] = useState<'Todos' | PreventiveCriterionSource>('Todos');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // Modals
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [assetsDetailsModalOpen, setAssetsDetailsModalOpen] = useState(false);
  const [detailsSearch, setDetailsSearch] = useState('');
  const [paleteiraModalOpen, setPaleteiraModalOpen] = useState(false);
  const [periodicityModalOpen, setPeriodicityModalOpen] = useState(false);
  const [selectedCycleGroupTab, setSelectedCycleGroupTab] =
    useState<PreventiveGroupKey>('Distribuição');
  const [historyAssetFilter, setHistoryAssetFilter] = useState<string>('Todos');

  // Revision form state
  const [formAssetId, setFormAssetId] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(() => getLocalIsoDate());
  const [formMeter, setFormMeter] = useState<string>('');
  const [formExecutor, setFormExecutor] = useState<string>('');
  const [formServices, setFormServices] = useState<string[]>([]);
  const [formCustomService, setFormCustomService] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Paleteira form state
  const [pltCode, setPltCode] = useState('');
  const [pltModel, setPltModel] = useState('Paleteira Elétrica / Hidráulica Armazém');
  const [pltSector, setPltSector] = useState('Armazém');
  const [pltLastDate, setPltLastDate] = useState('');
  const [pltError, setPltError] = useState<string | null>(null);

  // Periodicity draft
  const [cfgDraft, setCfgDraft] = useState<PreventivePeriodicityConfig>(periodicity);

  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setCfgDraft(periodicity);
  }, [periodicity]);

  useEffect(() => {
    savePreventiveRevisions(revisions);
  }, [revisions]);

  useEffect(() => {
    savePreventivePaleteiras(paleteiras);
  }, [paleteiras]);

  useEffect(() => {
    savePeriodicityConfig(periodicity);
  }, [periodicity]);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 5000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Combine registered vehicles + registered Paleteiras into unified assets
  const unifiedAssets: UnifiedPreventiveAsset[] = useMemo(() => {
    const vehicleAssets = vehicles.map((v) => {
      const group = classifyVehiclePreventiveGroup(v);
      const meterUnit: 'km' | 'h' | 'meses' =
        group === 'Empilhadeiras' ? 'h' : 'km';
      return evaluatePreventiveAssetStatus(
        {
          id: v.id,
          plate: v.plate,
          fleetNumber: v.fleetNumber,
          group,
          assetType: v.category === 'Empilhadeira' ? 'Empilhadeira' : v.category,
          model: v.manufacturerModel || v.model,
          operationalStatus: v.status,
          currentMeter: v.kmOrHours || 0,
          meterUnit,
          isPaleteira: false,
        },
        revisions,
        periodicity
      );
    });

    const pltAssets = paleteiras.map((p) =>
      evaluatePreventiveAssetStatus(
        {
          id: p.id,
          plate: p.code,
          fleetNumber: '',
          group: 'Paleteiras',
          assetType: 'Paleteira',
          model: p.model,
          operationalStatus: p.status,
          currentMeter: 0,
          meterUnit: 'meses',
          isPaleteira: true,
          fallbackLastDate: p.lastRevisionDate,
        },
        revisions,
        periodicity
      )
    );

    const groupOrder: Record<PreventiveGroupKey, number> = {
      Distribuição: 1,
      Puxada: 2,
      Empilhadeiras: 3,
      Paleteiras: 4,
    };

    const parseFleetNum = (fleet: string): number | null => {
      const clean = fleet.trim();
      if (!clean || clean === 'N/A' || clean === '-') return null;
      const n = Number(clean);
      return Number.isFinite(n) ? n : null;
    };

    return [...vehicleAssets, ...pltAssets].sort((a, b) => {
      const gCmp = groupOrder[a.group] - groupOrder[b.group];
      if (gCmp !== 0) return gCmp;
      const fa = parseFleetNum(a.fleetNumber);
      const fb = parseFleetNum(b.fleetNumber);
      if (fa !== null && fb !== null && fa !== fb) return fa - fb;
      if (fa !== null && fb === null) return -1;
      if (fa === null && fb !== null) return 1;
      return a.plate.localeCompare(b.plate, 'pt-BR');
    });
  }, [vehicles, paleteiras, revisions, periodicity]);

  const groupCycleSummaries = useMemo(
    () => ({
      Distribuição: computeGroupStrictestSummary(periodicity.groups.Distribuição),
      Puxada: computeGroupStrictestSummary(periodicity.groups.Puxada),
      Empilhadeiras: computeGroupStrictestSummary(periodicity.groups.Empilhadeiras),
      Paleteiras: computeGroupStrictestSummary(periodicity.groups.Paleteiras),
    }),
    [periodicity]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<PreventiveGroupKey, number> = {
      Distribuição: 0,
      Puxada: 0,
      Empilhadeiras: 0,
      Paleteiras: 0,
    };
    unifiedAssets.forEach((a) => {
      counts[a.group] += 1;
    });
    const total = unifiedAssets.length;
    return { ...counts, total };
  }, [unifiedAssets]);

  const filteredRevisionsByPeriod = useMemo(() => {
    if (periodFilter === 'all') return revisions;
    const now = new Date();
    const days = periodFilter === '30d' ? 30 : periodFilter === '6m' ? 183 : 365;
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const cutoffIso = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
    return revisions.filter((r) => r.revisionDate >= cutoffIso);
  }, [revisions, periodFilter]);

  const attentionSummary = useMemo(() => {
    const vehiclesGroup = unifiedAssets.filter(
      (a) => a.group === 'Distribuição' || a.group === 'Puxada'
    );
    const forkliftsGroup = unifiedAssets.filter((a) => a.group === 'Empilhadeiras');
    const paleteirasGroup = unifiedAssets.filter((a) => a.group === 'Paleteiras');

    const summarize = (list: UnifiedPreventiveAsset[]) => {
      const total = list.length;
      const overdue = list.filter((x) => x.dueStatus === 'Vencido').length;
      const soon = list.filter((x) => x.dueStatus === 'Próximo').length;
      const ok = list.filter((x) => x.dueStatus === 'Em dia').length;
      const compliancePct = total > 0 ? Math.round((ok / total) * 100) : 0;
      return { total, overdue, soon, ok, compliancePct };
    };

    const total = unifiedAssets.length;
    const okCount = unifiedAssets.filter((a) => a.dueStatus === 'Em dia').length;
    const overdueCount = unifiedAssets.filter((a) => a.dueStatus === 'Vencido').length;
    const soonCount = unifiedAssets.filter((a) => a.dueStatus === 'Próximo').length;
    const emDiaPct = total > 0 ? Math.round((okCount / total) * 100) : 0;

    return {
      totalAttention: overdueCount + soonCount,
      okCount,
      overdueCount,
      soonCount,
      emDiaPct,
      veiculos: summarize(vehiclesGroup),
      empilhadeiras: summarize(forkliftsGroup),
      paleteiras: summarize(paleteirasGroup),
    };
  }, [unifiedAssets]);

  const operationalStats = useMemo(() => {
    const inExecutionPlates = new Set(
      manutencoes
        .filter((m) => m.status === 'Em Execução')
        .map((m) => m.plate.trim().toUpperCase())
        .filter(Boolean)
    );
    const total = unifiedAssets.length;
    const unavailable = unifiedAssets.filter(
      (a) =>
        a.operationalStatus === 'Parado' ||
        inExecutionPlates.has(a.plate.trim().toUpperCase())
    ).length;
    const activeCount = Math.max(0, total - unavailable);
    const availabilityPct = total > 0 ? Math.round((activeCount / total) * 100) : 100;

    const correctiveList = manutencoes.filter((m) => m.tipo !== 'Preventiva');
    const correctiveOpen = correctiveList.filter((m) => m.status !== 'Concluída').length;
    const correctiveCompleted = correctiveList.filter((m) => m.status === 'Concluída').length;

    return {
      total,
      activeCount,
      unavailable,
      availabilityPct,
      correctiveTotal: correctiveList.length,
      correctiveOpen,
      correctiveCompleted,
    };
  }, [unifiedAssets, manutencoes]);

  const weeklyPerformance = useMemo(() => {
    const labels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const distAssets = unifiedAssets.filter((a) => a.group === 'Distribuição');
    const puxadaAssets = unifiedAssets.filter((a) => a.group === 'Puxada');

    const distStopped = distAssets.filter((a) => a.operationalStatus === 'Parado').length;
    const puxadaStopped = puxadaAssets.filter((a) => a.operationalStatus === 'Parado').length;

    const distPlateSet = new Set(distAssets.map((a) => a.plate.trim().toUpperCase()));
    const puxadaPlateSet = new Set(puxadaAssets.map((a) => a.plate.trim().toUpperCase()));

    const distMaintByDay = [0, 0, 0, 0, 0, 0, 0];
    const puxadaMaintByDay = [0, 0, 0, 0, 0, 0, 0];

    manutencoes.forEach((m) => {
      if (m.status === 'Concluída') return;
      const dt = new Date(m.createdAtIso || m.dataPrevista);
      if (Number.isNaN(dt.getTime())) return;
      const jsDay = dt.getDay(); // 0=Dom..6=Sab
      const idx = jsDay === 0 ? 6 : jsDay - 1;
      const plate = m.plate.trim().toUpperCase();
      if (distPlateSet.has(plate)) {
        distMaintByDay[idx] += 1;
      } else if (puxadaPlateSet.has(plate)) {
        puxadaMaintByDay[idx] += 1;
      }
    });

    const points = labels.map((label, idx) => ({
      label,
      distribuicao: Math.max(0, distAssets.length - distStopped - distMaintByDay[idx]),
      puxada: Math.max(0, puxadaAssets.length - puxadaStopped - puxadaMaintByDay[idx]),
    }));

    const maxVal = Math.max(
      10,
      ...points.map((p) => Math.max(p.distribuicao, p.puxada))
    );
    const yMax = Math.ceil((maxVal + 4) / 10) * 10;

    return { points, yMax };
  }, [unifiedAssets, manutencoes]);

  const topFiveAssets = useMemo(() => {
    return [...unifiedAssets]
      .sort((a, b) => {
        if (b.currentMeter !== a.currentMeter) return b.currentMeter - a.currentMeter;
        return a.plate.localeCompare(b.plate, 'pt-BR');
      })
      .slice(0, 5);
  }, [unifiedAssets]);

  const filteredAssets = useMemo(() => {
    const q = detailsSearch.trim().toLowerCase();
    return unifiedAssets.filter((a) => {
      if (groupFilter !== 'Todos' && a.group !== groupFilter) return false;
      if (dueFilter !== 'Todos' && a.dueStatus !== dueFilter) return false;
      if (sourceFilter !== 'Todos' && a.strictestSource !== sourceFilter) return false;
      if (!q) return true;
      return (
        a.plate.toLowerCase().includes(q) ||
        a.fleetNumber.toLowerCase().includes(q) ||
        a.model.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.assetType.toLowerCase().includes(q)
      );
    });
  }, [unifiedAssets, groupFilter, dueFilter, sourceFilter, detailsSearch]);

  const filteredHistory = useMemo(() => {
    return [...filteredRevisionsByPeriod]
      .filter((r) => {
        if (historyAssetFilter !== 'Todos' && r.assetId !== historyAssetFilter) return false;
        if (groupFilter !== 'Todos' && r.group !== groupFilter) return false;
        return true;
      })
      .sort((a, b) => b.revisionDate.localeCompare(a.revisionDate) || b.createdAtIso.localeCompare(a.createdAtIso));
  }, [filteredRevisionsByPeriod, historyAssetFilter, groupFilter]);

  const openRevisionModal = (preselectedAsset?: UnifiedPreventiveAsset, preselectedService?: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const targetAsset = preselectedAsset ?? filteredAssets[0] ?? unifiedAssets[0];
    setFormAssetId(targetAsset?.id ?? '');
    setFormDate(getLocalIsoDate());
    setFormMeter(targetAsset && targetAsset.currentMeter > 0 ? String(targetAsset.currentMeter) : '');
    setFormExecutor('');
    setFormServices(preselectedService ? [preselectedService] : []);
    setFormCustomService('');
    setFormNotes('');
    setFormError(null);
    setRevisionModalOpen(true);
  };

  const handleToggleService = (svc: string) => {
    setFormServices((prev) =>
      prev.includes(svc) ? prev.filter((item) => item !== svc) : [...prev, svc]
    );
  };

  const handleSaveRevision = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const asset = unifiedAssets.find((a) => a.id === formAssetId);
    if (!asset) {
      setFormError('Selecione um ativo da frota.');
      return;
    }
    if (!formDate) {
      setFormError('Informe a data da revisão.');
      return;
    }

    const customTrimmed = formCustomService.trim();
    const finalServices = customTrimmed
      ? Array.from(new Set([...formServices, customTrimmed]))
      : formServices;

    if (finalServices.length === 0) {
      setFormError('Selecione ou informe pelo menos 1 serviço realizado na revisão.');
      return;
    }

    const meterNum = Math.max(0, Number(formMeter.replace(/[^\d]/g, '')) || asset.currentMeter || 0);
    const groupSummary = groupCycleSummaries[asset.group];

    let nextDueMeter: number | undefined;
    let nextDueDate: string | undefined;

    if (asset.group === 'Empilhadeiras' && groupSummary.strictestHoras) {
      nextDueMeter = meterNum + groupSummary.strictestHoras.value;
    } else if (groupSummary.strictestKm && asset.meterUnit === 'km') {
      nextDueMeter = meterNum + groupSummary.strictestKm.value;
    }

    if (groupSummary.strictestMeses) {
      nextDueDate = addMonthsIso(formDate, groupSummary.strictestMeses.value);
    }

    const newRec: PreventiveMaintenanceRecord = {
      id: `prev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      assetId: asset.id,
      plate: asset.plate,
      group: asset.group,
      assetType: asset.assetType,
      revisionDate: formDate,
      meterReading: meterNum,
      meterUnit: asset.meterUnit,
      nextDueMeter,
      nextDueDate,
      strictestCriterion: asset.strictestSource,
      services: finalServices,
      executor: formExecutor.trim(),
      notes: formNotes.trim(),
      createdAtIso: new Date().toISOString(),
    };

    if (onAddRevision) {
      onAddRevision(newRec);
    } else {
      setLocalRevisions((prev) => [newRec, ...prev]);
    }

    if (asset.isPaleteira) {
      const targetPlt = paleteiras.find((p) => p.id === asset.id);
      if (targetPlt) {
        const updatedPlt = { ...targetPlt, lastRevisionDate: formDate };
        if (onUpdatePaleteira) {
          onUpdatePaleteira(updatedPlt);
        } else {
          setLocalPaleteiras((prev) =>
            prev.map((p) => (p.id === asset.id ? updatedPlt : p))
          );
        }
      }
    }

    setRevisionModalOpen(false);
    setFeedback(
      `Revisão preventiva registrada para ${asset.plate} (critério mais rigoroso: ${asset.strictestSource}).`
    );
  };

  const handleAddPaleteira = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const cleanCode = pltCode.trim().toUpperCase();
    if (cleanCode.length < 3) {
      setPltError('Informe um código para a paleteira (ex.: PLT003).');
      return;
    }
    if (unifiedAssets.some((a) => a.plate.toUpperCase() === cleanCode)) {
      setPltError(`Já existe um ativo cadastrado com o código ${cleanCode}.`);
      return;
    }
    const item: PreventivePaleteiraAsset = {
      id: `plt-${Date.now()}`,
      code: cleanCode,
      model: pltModel.trim() || 'Paleteira Armazém',
      sector: pltSector.trim() || 'Armazém',
      status: 'Ativo',
      lastRevisionDate: pltLastDate,
    };
    if (onAddPaleteira) {
      onAddPaleteira(item);
    } else {
      setLocalPaleteiras((prev) => [...prev, item]);
    }
    setPltCode('');
    setPltLastDate('');
    setPltError(null);
    setPaleteiraModalOpen(false);
    setFeedback(`Paleteira ${item.code} adicionada ao Plano de Manutenção Preventiva.`);
  };

  const updateDraftRuleField = (
    group: PreventiveGroupKey,
    field: keyof PreventivePeriodicityConfig['groups']['Distribuição'],
    value: number | boolean
  ) => {
    setCfgDraft((prev) => ({
      groups: {
        ...prev.groups,
        [group]: {
          ...prev.groups[group],
          [field]: value,
        },
      },
    }));
  };

  const handleSavePeriodicity = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (onSavePeriodicity) {
      onSavePeriodicity(cfgDraft);
    } else {
      setLocalPeriodicity(cfgDraft);
    }
    setPeriodicityModalOpen(false);
    setFeedback('Ciclos do plano atualizados (aplicando sempre o critério mais rigoroso).');
  };

  const handleExportCsv = () => {
    downloadCSV(
      `plano_manutencao_preventiva_${getLocalIsoDate()}.csv`,
      [
        'Placa / Código',
        'Categoria',
        'Tipo',
        'Medidor Atual',
        'Última Revisão',
        'Próxima Revisão',
        'Critério Mais Rigoroso',
        'Regra Aplicada',
        'Status Preventiva',
        'Status Operacional',
      ],
      filteredAssets.map((a) => [
        a.plate,
        a.group,
        a.assetType,
        a.group === 'Paleteiras'
          ? 'Por tempo / histórico'
          : `${a.currentMeter.toLocaleString('pt-BR')} ${a.meterUnit}`,
        a.lastRevision ? formatBrDate(a.lastRevision.revisionDate) : 'Sem registro',
        a.nextDueLabel,
        a.strictestSource,
        a.strictestRuleText,
        a.dueStatus,
        a.operationalStatus,
      ])
    );
  };

  // Donut Chart Calculations (SVG r=42, circumference = 2 * PI * 42 ≈ 263.89)
  const donutSegments = useMemo(() => {
    const total = groupCounts.total;
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    const items: Array<{ key: PreventiveGroupKey; count: number; pct: number; color: string }> = [
      {
        key: 'Distribuição',
        count: groupCounts.Distribuição,
        pct: total > 0 ? Math.round((groupCounts.Distribuição / total) * 100) : 0,
        color: GROUP_COLORS.Distribuição.stroke,
      },
      {
        key: 'Puxada',
        count: groupCounts.Puxada,
        pct: total > 0 ? Math.round((groupCounts.Puxada / total) * 100) : 0,
        color: GROUP_COLORS.Puxada.stroke,
      },
      {
        key: 'Empilhadeiras',
        count: groupCounts.Empilhadeiras,
        pct: total > 0 ? Math.round((groupCounts.Empilhadeiras / total) * 100) : 0,
        color: GROUP_COLORS.Empilhadeiras.stroke,
      },
      {
        key: 'Paleteiras',
        count: groupCounts.Paleteiras,
        pct: total > 0 ? Math.round((groupCounts.Paleteiras / total) * 100) : 0,
        color: GROUP_COLORS.Paleteiras.stroke,
      },
    ];

    let accumulatedOffset = 0;
    return items.map((item) => {
      const length = total > 0 ? (item.count / total) * circumference : 0;
      const seg = {
        ...item,
        dashArray: `${length} ${circumference}`,
        dashOffset: -accumulatedOffset,
      };
      accumulatedOffset += length;
      return seg;
    });
  }, [groupCounts]);

  const selectedFormAsset = useMemo(
    () => unifiedAssets.find((a) => a.id === formAssetId) ?? null,
    [unifiedAssets, formAssetId]
  );

  const selectedHistoryAsset = useMemo(
    () => unifiedAssets.find((a) => a.id === historyAssetFilter) ?? null,
    [unifiedAssets, historyAssetFilter]
  );

  const activeDraftRule = cfgDraft.groups[selectedCycleGroupTab];
  const activeDraftSummary = useMemo(
    () => computeGroupStrictestSummary(activeDraftRule),
    [activeDraftRule]
  );

  return (
    <div className="space-y-4 pb-6">
      {/* Header Bar */}
      <section className="rounded-xl bg-white border border-slate-200 px-5 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] text-[#0231cc] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#2455F5]">
                <span>2.2.3.4.5 PLANO DE MANUTENÇÃO FERRAMENTA DIGITAL</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                  <FolderOpen className="w-3.5 h-3.5 text-[#0231cc]" />
                  <span>Documentos na Pasta P</span>
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#012499] tracking-tight mt-0.5">
                GESTÃO DE MANUTENÇÃO PREVENTIVA
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Ciclo do plano baseado em KM, horas, legislação, fabricante ou histórico (o mais rigoroso)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                aria-label="Período das revisões"
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="12m">Últimos 12 meses</option>
                <option value="6m">Últimos 6 meses</option>
                <option value="30d">Últimos 30 dias</option>
                <option value="all">Todo período</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowFiltersPanel((prev) => !prev)}
              aria-expanded={showFiltersPanel}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showFiltersPanel ||
                groupFilter !== 'Todos' ||
                dueFilter !== 'Todos' ||
                sourceFilter !== 'Todos'
                  ? 'border-[#0231cc] bg-[#EEF4FC] text-[#012499]'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span>Filtros</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Exportar CSV</span>
            </button>

            {!readOnly ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPltError(null);
                    setPaleteiraModalOpen(true);
                  }}
                  title="Cadastrar Paleteira"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#012499] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Paleteira</span>
                </button>

                <button
                  type="button"
                  onClick={() => openRevisionModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Registrar Revisão</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                <Lock className="w-3.5 h-3.5" />
                <span>Somente leitura</span>
              </span>
            )}
          </div>
        </div>

        {showFiltersPanel && (
          <div className="mt-3.5 pt-3.5 border-t border-slate-200 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Categoria:</span>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Todos', 'Distribuição', 'Puxada', 'Empilhadeiras', 'Paleteiras'] as const).map(
                  (grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setGroupFilter(grp)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        groupFilter === grp
                          ? 'bg-white text-[#012499] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {grp}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Vencimento:</span>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Todos', 'Em dia', 'Próximo', 'Vencido'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDueFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      dueFilter === st
                        ? 'bg-white text-[#012499] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Critério mais rigoroso:</span>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['Todos', 'KM', 'Horas', 'Legislação', 'Fabricante', 'Histórico'] as const).map(
                  (src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setSourceFilter(src)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        sourceFilter === src
                          ? 'bg-white text-[#012499] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {src}
                    </button>
                  )
                )}
              </div>
            </div>

            {(groupFilter !== 'Todos' ||
              dueFilter !== 'Todos' ||
              sourceFilter !== 'Todos') && (
              <button
                type="button"
                onClick={() => {
                  setGroupFilter('Todos');
                  setDueFilter('Todos');
                  setSourceFilter('Todos');
                }}
                className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
      </section>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-semibold text-emerald-900"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top 5 KPI Strip */}
      <section aria-label="Resumo da Frota Preventiva" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setGroupFilter('Todos')}
          className={`text-left rounded-xl p-4 transition-all cursor-pointer bg-gradient-to-br from-[#012499] via-[#0231cc] to-[#011D7A] text-white border ${
            groupFilter === 'Todos' ? 'border-[#38BDF8] ring-2 ring-[#2455F5]/25' : 'border-[#012499]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div className="text-right">
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">
                {groupCounts.total}
              </div>
              <div className="text-xs text-blue-100 mt-1">Ativos Cadastrados</div>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-blue-100/90 tabular-nums">
            <span>Em operação</span>
            <span className="font-bold text-emerald-300">
              {operationalStats.activeCount}/{operationalStats.total} ativos
            </span>
          </div>
        </button>

        {(
          [
            { key: 'Distribuição', label: 'Distribuição', icon: Truck },
            { key: 'Puxada', label: 'Puxada', icon: Truck },
            { key: 'Empilhadeiras', label: 'Empilhadeiras', icon: Wrench },
            { key: 'Paleteiras', label: 'Paleteiras', icon: Cog },
          ] as const
        ).map((card) => {
          const count = groupCounts[card.key];
          const sharePct =
            groupCounts.total > 0 ? Math.round((count / groupCounts.total) * 100) : 0;
          const barPct = Math.max(6, sharePct);
          const colors = GROUP_COLORS[card.key];
          const isActive = groupFilter === card.key;
          const Icon = card.icon;

          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setGroupFilter((prev) => (prev === card.key ? 'Todos' : card.key))}
              className={`text-left rounded-xl bg-white p-4 border transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                isActive ? 'border-[#0231cc] ring-2 ring-[#2455F5]/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg ${colors.bg} ${colors.text} flex items-center justify-center shrink-0`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                      {count}
                    </div>
                    <div className="text-xs font-medium text-slate-600 mt-1">{card.label}</div>
                  </div>
                </div>
                <span className={`text-[11px] font-bold tabular-nums ${colors.text}`}>
                  {sharePct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${colors.bar}`}
                  style={{ width: `${barPct}%` }}
                />
              </div>
            </button>
          );
        })}
      </section>

      {/* Middle 3 Cards: Distribuição da Frota | Ciclo do Plano (Mais Rigoroso) | Situação da Frota */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Card 1: Distribuição da Frota */}
        <section className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Distribuição da Frota
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setAssetsDetailsModalOpen(true)}
              className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver detalhes →
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="55"
                  cy="55"
                  r="42"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="16"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="55"
                    cy="55"
                    r="42"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="16"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    className="cursor-pointer transition-opacity hover:opacity-85"
                    onClick={() =>
                      setGroupFilter((prev) => (prev === seg.key ? 'Todos' : seg.key))
                    }
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                  {groupCounts.total}
                </span>
                <span className="text-xs font-medium text-slate-500 mt-0.5">Ativos</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {donutSegments.map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() =>
                    setGroupFilter((prev) => (prev === seg.key ? 'Todos' : seg.key))
                  }
                  className={`w-full flex items-center justify-between gap-2 text-left text-xs rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                    groupFilter === seg.key ? 'bg-[#EEF4FC] font-bold text-[#012499]' : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate">{seg.key}</span>
                  </span>
                  <span className="tabular-nums font-semibold text-slate-900 shrink-0">
                    {seg.count} ({seg.pct}%)
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Card 2: Ciclo do Plano (KM, Horas, Legislação, Fabricante ou Histórico — O Mais Rigoroso) */}
        <section className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#0231cc] shrink-0" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Ciclo do Plano (Mais Rigoroso)
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                KM · Horas · Legislação · Fabricante · Histórico
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setCfgDraft(periodicity);
                  setPeriodicityModalOpen(true);
                }}
                title="Configurar ciclos por KM, horas, legislação, fabricante e histórico"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0231cc] hover:underline cursor-pointer shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Ajustar</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { key: 'Distribuição', icon: Truck, barColor: 'bg-[#0231cc]', iconColor: 'text-[#0231cc]' },
                { key: 'Puxada', icon: Truck, barColor: 'bg-sky-500', iconColor: 'text-sky-600' },
                { key: 'Empilhadeiras', icon: Package, barColor: 'bg-emerald-600', iconColor: 'text-emerald-600' },
                { key: 'Paleteiras', icon: Cog, barColor: 'bg-amber-500', iconColor: 'text-amber-600' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const sum = groupCycleSummaries[item.key];
              const rule = periodicity.groups[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (readOnly) return;
                    setCfgDraft(periodicity);
                    setSelectedCycleGroupTab(item.key);
                    setPeriodicityModalOpen(true);
                  }}
                  className="text-left rounded-lg bg-slate-50 hover:bg-[#EEF4FC]/60 border border-slate-200/80 p-3 flex flex-col justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-start gap-2">
                    <Icon className={`w-4 h-4 ${item.iconColor} shrink-0 mt-0.5`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800">{item.key}</div>
                      <div className="text-xs font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
                        {sum.headline}
                      </div>
                      <div className="text-[10px] font-medium text-slate-500 mt-0.5 leading-snug">
                        Origem:{' '}
                        {sum.winningSources.length > 0
                          ? sum.winningSources.join(' · ')
                          : 'Não definido'}
                        {rule.useObservedHistory ? ' (+Hist. real)' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-1 rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full ${item.barColor} w-4/5 rounded-full`} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Card 3: Situação da Frota */}
        <section className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Situação da Frota
              </h3>
            </div>
            {attentionSummary.overdueCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDueFilter('Vencido');
                  setAssetsDetailsModalOpen(true);
                }}
                className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
              >
                {attentionSummary.overdueCount} vencido(s)
              </button>
            )}
          </div>

          <div className="flex items-center gap-4 my-auto">
            <button
              type="button"
              onClick={() => setAssetsDetailsModalOpen(true)}
              className="flex flex-col items-center text-center shrink-0 group cursor-pointer"
            >
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="10"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke={
                      attentionSummary.emDiaPct >= 75
                        ? '#16A34A'
                        : attentionSummary.emDiaPct > 0
                          ? '#D97706'
                          : '#0231cc'
                    }
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${(attentionSummary.emDiaPct / 100) * (2 * Math.PI * 40)} ${2 * Math.PI * 40}`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-xl font-extrabold text-slate-900 tabular-nums leading-none">
                    {attentionSummary.emDiaPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-600 mt-0.5">
                    Em dia
                  </span>
                </div>
              </div>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 group-hover:text-[#0231cc] max-w-[126px] leading-tight">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    attentionSummary.overdueCount === 0 && attentionSummary.totalAttention === 0
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`}
                />
                <span>
                  {attentionSummary.totalAttention === 0
                    ? 'Acompanhamento em conformidade'
                    : `${attentionSummary.totalAttention} p/ acompanhamento`}
                </span>
              </span>
            </button>

            <div className="flex-1 space-y-3 min-w-0">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-800">Veículos</span>
                  <span className="tabular-nums text-slate-500">
                    {attentionSummary.veiculos.ok}/{attentionSummary.veiculos.total} em dia
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0231cc]"
                    style={{ width: `${attentionSummary.veiculos.compliancePct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-800">Empilhadeiras</span>
                  <span className="tabular-nums text-slate-500">
                    {attentionSummary.empilhadeiras.ok}/{attentionSummary.empilhadeiras.total} em dia
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600"
                    style={{ width: `${attentionSummary.empilhadeiras.compliancePct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-800">Paleteiras</span>
                  <span className="tabular-nums text-slate-500">
                    {attentionSummary.paleteiras.ok}/{attentionSummary.paleteiras.total} em dia
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${attentionSummary.paleteiras.compliancePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 3 Cards: Desempenho da Frota | Manutenções e Paradas | Top 5 Veículos / Equipamentos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Bottom Card 1: Desempenho da Frota */}
        <section
          aria-labelledby="desempenho-frota-heading"
          className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3
                id="desempenho-frota-heading"
                className="font-display text-sm font-bold text-slate-900"
              >
                Desempenho da Frota
              </h3>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#0231cc]" />
                <span>Distribuição</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                <span>Puxada</span>
              </span>
            </div>
          </div>

          <div className="my-auto pt-1">
            {(() => {
              const svgW = 360;
              const svgH = 165;
              const padL = 26;
              const padR = 14;
              const padT = 18;
              const padB = 24;
              const chartW = svgW - padL - padR;
              const chartH = svgH - padT - padB;
              const yMax = weeklyPerformance.yMax;
              const pts = weeklyPerformance.points;

              const toX = (i: number) =>
                padL + (pts.length > 1 ? (i / (pts.length - 1)) * chartW : chartW / 2);
              const toY = (v: number) =>
                padT + chartH - (yMax > 0 ? (v / yMax) * chartH : 0);

              const distLine = pts.map((p, i) => `${toX(i)},${toY(p.distribuicao)}`).join(' ');
              const puxadaLine = pts.map((p, i) => `${toX(i)},${toY(p.puxada)}`).join(' ');
              const distArea = `${padL},${padT + chartH} ${distLine} ${toX(pts.length - 1)},${padT + chartH}`;
              const yTicks = [0, Math.round(yMax / 3), Math.round((yMax * 2) / 3), yMax];

              return (
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-44 overflow-visible"
                  role="img"
                  aria-label="Gráfico semanal de disponibilidade da frota de Distribuição e Puxada"
                >
                  <defs>
                    <linearGradient id="distAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0231cc" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#0231cc" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {yTicks.map((t) => {
                    const y = toY(t);
                    return (
                      <g key={t}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 text-[9px] tabular-nums"
                        >
                          {t}
                        </text>
                      </g>
                    );
                  })}

                  <polygon points={distArea} fill="url(#distAreaGrad)" />
                  <polyline
                    fill="none"
                    stroke="#0231cc"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={distLine}
                  />
                  <polyline
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={puxadaLine}
                  />

                  {pts.map((p, i) => {
                    const x = toX(i);
                    const yDist = toY(p.distribuicao);
                    const yPux = toY(p.puxada);
                    return (
                      <g key={p.label}>
                        <circle
                          cx={x}
                          cy={yDist}
                          r="3.2"
                          fill="#0231cc"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={x}
                          y={yDist - 7}
                          textAnchor="middle"
                          className="fill-slate-700 text-[9px] font-bold tabular-nums"
                        >
                          {p.distribuicao}
                        </text>

                        <circle
                          cx={x}
                          cy={yPux}
                          r="3.2"
                          fill="#16A34A"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={x}
                          y={yPux - 7}
                          textAnchor="middle"
                          className="fill-slate-700 text-[9px] font-bold tabular-nums"
                        >
                          {p.puxada}
                        </text>

                        <text
                          x={x}
                          y={svgH - 6}
                          textAnchor="middle"
                          className="fill-slate-500 text-[10px] font-medium"
                        >
                          {p.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </section>

        {/* Bottom Card 2: Manutenções e Paradas */}
        <section
          aria-labelledby="manutencoes-paradas-heading"
          className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3
                id="manutencoes-paradas-heading"
                className="font-display text-sm font-bold text-slate-900"
              >
                Manutenções e Paradas
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setHistoryAssetFilter('Todos');
                setHistoryModalOpen(true);
              }}
              className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver todas →
            </button>
          </div>

          <div className="flex items-center gap-4 my-auto">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke={operationalStats.availabilityPct >= 80 ? '#16A34A' : '#D97706'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(operationalStats.availabilityPct / 100) * (2 * Math.PI * 40)} ${2 * Math.PI * 40}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-extrabold text-slate-900 tabular-nums leading-none">
                  {operationalStats.availabilityPct}%
                </span>
                <span className="text-[9px] font-semibold text-slate-500 mt-0.5">
                  Disponibilidade
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 divide-y divide-slate-200 border-l border-slate-200 pl-3.5">
              <button
                type="button"
                onClick={() => {
                  setHistoryAssetFilter('Todos');
                  setHistoryModalOpen(true);
                }}
                className="w-full pb-2.5 flex items-center justify-between gap-2 text-left hover:opacity-85 cursor-pointer"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <Wrench className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-700 truncate">
                      Manutenções Preventivas
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {filteredRevisionsByPeriod.length}{' '}
                      {filteredRevisionsByPeriod.length === 1 ? 'realizada' : 'realizadas'}
                    </div>
                  </div>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setAssetsDetailsModalOpen(true)}
                className="w-full pt-2.5 flex items-center justify-between gap-2 text-left hover:opacity-85 cursor-pointer"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-700 truncate">
                      Manutenções Corretivas
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {operationalStats.correctiveTotal}{' '}
                      {operationalStats.correctiveTotal === 1 ? 'registrada' : 'registradas'}
                    </div>
                    {operationalStats.correctiveTotal > 0 && (
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {operationalStats.correctiveOpen} aberta(s) ·{' '}
                        {operationalStats.correctiveCompleted} concluída(s)
                      </div>
                    )}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-500 shrink-0" />
              </button>
            </div>
          </div>
        </section>

        {/* Bottom Card 3: Top 5 Veículos / Equipamentos */}
        <section
          aria-labelledby="top-5-ativos-heading"
          className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <h3
                id="top-5-ativos-heading"
                className="font-display text-sm font-bold text-slate-900"
              >
                Top 5 Veículos / Equipamentos
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto my-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-1.5 pr-2">Equipamento</th>
                  <th className="py-1.5 px-2 text-right whitespace-nowrap">Km/Horas</th>
                  <th className="py-1.5 pl-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {topFiveAssets.map((asset, index) => {
                  const statusBadge =
                    asset.dueStatus === 'Em dia'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : asset.dueStatus === 'Próximo'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200';
                  const statusLabel =
                    asset.dueStatus === 'Próximo' ? 'Atenção' : asset.dueStatus;
                  const shortModel =
                    asset.model && asset.model !== 'Não informado'
                      ? asset.model.replace(/^VOLKSWAGEN\s+/i, 'VW ').replace(/^CHEVROLET\s+/i, '')
                      : asset.assetType;

                  return (
                    <tr
                      key={asset.id}
                      onClick={() => openRevisionModal(asset)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2 pr-2 max-w-[170px]">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="tabular-nums text-slate-400 font-semibold shrink-0">
                            {index + 1}.
                          </span>
                          <span className="font-semibold text-slate-800 truncate" title={`${shortModel} - ${asset.plate}`}>
                            {shortModel} · <span className="text-[#012499] tabular-nums">{asset.plate}</span>
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums font-medium text-slate-700 whitespace-nowrap">
                        {asset.currentMeter > 0
                          ? `${asset.currentMeter.toLocaleString('pt-BR')} ${asset.meterUnit}`
                          : '—'}
                      </td>
                      <td className="py-2 pl-2 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusBadge}`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal: Registrar Revisão Preventiva */}
      {revisionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Revisão Preventiva"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setRevisionModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                Registrar Revisão Preventiva
              </h3>
              <button
                type="button"
                onClick={() => setRevisionModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRevision} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="prev-asset"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Ativo / Placa <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="prev-asset"
                    value={formAssetId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setFormAssetId(nextId);
                      const found = unifiedAssets.find((a) => a.id === nextId);
                      if (found && found.currentMeter > 0) {
                        setFormMeter(String(found.currentMeter));
                      } else {
                        setFormMeter('');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  >
                    {unifiedAssets.map((a) => {
                      const hasFleet =
                        a.fleetNumber && a.fleetNumber !== 'N/A' && a.fleetNumber !== '-';
                      const modelSuffix =
                        a.model && a.model !== 'Não informado' ? ` · ${a.model}` : '';
                      return (
                        <option key={a.id} value={a.id}>
                          {a.plate}
                          {hasFleet ? ` (Frota ${a.fleetNumber})` : ''} · {a.group} · {a.assetType}
                          {modelSuffix}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="prev-date"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Data da Revisão <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="prev-date"
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>

              {selectedFormAsset && selectedFormAsset.candidates.length > 0 && (
                <div className="rounded-xl border border-[#CFE0F5] bg-[#EEF4FC]/70 p-3 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#012499]">
                      Critério mais rigoroso ativo: {selectedFormAsset.strictestSource} (
                      {selectedFormAsset.strictestRuleText})
                    </span>
                    <span className="tabular-nums font-semibold text-slate-700">
                      Venc.: {selectedFormAsset.nextDueLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Regras avaliadas:{' '}
                    {selectedFormAsset.candidates
                      .map((c) => `${c.ruleLabel} → ${c.dueLabel}`)
                      .join(' · ')}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="prev-meter"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {selectedFormAsset?.group === 'Empilhadeiras'
                      ? 'Horímetro na revisão (horas)'
                      : selectedFormAsset?.group === 'Paleteiras'
                        ? 'Medição (opcional)'
                        : 'Odômetro na revisão (km)'}
                  </label>
                  <input
                    id="prev-meter"
                    type="number"
                    min={0}
                    value={formMeter}
                    onChange={(e) => setFormMeter(e.target.value)}
                    placeholder={
                      selectedFormAsset?.group === 'Empilhadeiras' ? 'Ex.: 2500' : 'Ex.: 145000'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prev-exec"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Oficina / Responsável (opcional)
                  </label>
                  <input
                    id="prev-exec"
                    type="text"
                    value={formExecutor}
                    onChange={(e) => setFormExecutor(e.target.value)}
                    placeholder="Ex.: Oficina Parceira / Mecânico"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Serviços Realizados <span className="text-rose-600">*</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PREVENTIVE_STANDARD_SERVICES.map((svc) => {
                    const checked = formServices.includes(svc);
                    return (
                      <label
                        key={svc}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#EEF4FC] border-[#2455F5] text-[#012499] font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleService(svc)}
                          className="accent-[#0231cc] rounded cursor-pointer"
                        />
                        <span>{svc}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="prev-custom-svc"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Outro serviço realizado (opcional)
                  </label>
                  <input
                    id="prev-custom-svc"
                    type="text"
                    value={formCustomService}
                    onChange={(e) => setFormCustomService(e.target.value)}
                    placeholder="Descreva outro item preventivo..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prev-notes"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Observações / Nº OS na Pasta P (opcional)
                  </label>
                  <input
                    id="prev-notes"
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Ex.: Comprovante arquivado na Pasta P"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  {formError}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRevisionModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                >
                  Salvar Revisão
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ver Todos os Serviços / Histórico e Critérios do Ativo */}
      {historyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Histórico de Serviços Preventivos"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setHistoryModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                  Histórico de Revisões e Critérios Avaliados
                </h3>
                <p className="text-xs text-slate-500">
                  {filteredHistory.length} registro(s) encontrado(s) · Documentos na Pasta P
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                aria-label="Fechar histórico"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <select
                value={historyAssetFilter}
                onChange={(e) => setHistoryAssetFilter(e.target.value)}
                aria-label="Filtrar histórico por ativo"
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
              >
                <option value="Todos">Todos os ativos</option>
                {unifiedAssets.map((a) => {
                  const hasFleet =
                    a.fleetNumber && a.fleetNumber !== 'N/A' && a.fleetNumber !== '-';
                  return (
                    <option key={a.id} value={a.id}>
                      {a.plate}
                      {hasFleet ? ` (Frota ${a.fleetNumber})` : ''} · {a.group}
                    </option>
                  );
                })}
              </select>

              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryModalOpen(false);
                    openRevisionModal(selectedHistoryAsset ?? undefined);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Revisão</span>
                </button>
              )}
            </div>

            {selectedHistoryAsset && selectedHistoryAsset.candidates.length > 0 && (
              <div className="px-5 py-3 bg-[#F8FAFD] border-b border-slate-200 space-y-1.5 text-xs">
                <div className="font-bold text-[#012499]">
                  Critérios do Ciclo para {selectedHistoryAsset.plate} (O mais rigoroso vence:{' '}
                  {selectedHistoryAsset.strictestSource})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {selectedHistoryAsset.candidates.map((cand, idx) => (
                    <div
                      key={`${cand.source}-${cand.dimension}-${idx}`}
                      className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                        idx === 0
                          ? 'bg-[#EEF4FC] border-[#2455F5] text-[#012499] font-semibold'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>{cand.ruleLabel}</span>
                      <span className="tabular-nums">
                        {cand.dueLabel} · {cand.dueStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {filteredHistory.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <History className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Nenhuma revisão preventiva registrada ainda
                  </p>
                  <p className="text-xs text-slate-500">
                    Clique em Registrar Revisão para lançar os serviços executados por placa ou equipamento.
                  </p>
                </div>
              ) : (
                filteredHistory.map((rev) => (
                  <div key={rev.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#012499] tabular-nums text-sm">
                          {rev.plate}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-medium text-slate-700">{rev.group}</span>
                        <span className="text-slate-300">·</span>
                        <span className="tabular-nums text-slate-600">
                          {formatBrDate(rev.revisionDate)}
                        </span>
                        {rev.meterReading > 0 && rev.meterUnit !== 'meses' && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="tabular-nums text-slate-600">
                              {rev.meterReading.toLocaleString('pt-BR')} {rev.meterUnit}
                            </span>
                          </>
                        )}
                        {rev.strictestCriterion && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className={`font-semibold ${SOURCE_STYLE[rev.strictestCriterion]}`}>
                              Critério: {rev.strictestCriterion}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-slate-900">
                        {rev.services.join(' · ')}
                      </div>
                      {(rev.executor || rev.notes) && (
                        <div className="text-xs text-slate-600">
                          {[rev.executor && `Resp.: ${rev.executor}`, rev.notes]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onDeleteRevision) {
                            onDeleteRevision(rev.id);
                          } else {
                            setLocalRevisions((prev) => prev.filter((item) => item.id !== rev.id));
                          }
                        }}
                        aria-label={`Excluir revisão ${rev.plate}`}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cadastrar Paleteira */}
      {paleteiraModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Adicionar Paleteira"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPaleteiraModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Cadastrar Paleteira
              </h3>
              <button
                type="button"
                onClick={() => setPaleteiraModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPaleteira} className="p-5 space-y-3.5 text-xs">
              <div>
                <label htmlFor="plt-code" className="block font-semibold text-slate-700 mb-1">
                  Código / Identificação <span className="text-rose-600">*</span>
                </label>
                <input
                  id="plt-code"
                  type="text"
                  value={pltCode}
                  onChange={(e) => setPltCode(e.target.value)}
                  placeholder="Ex.: PLT003"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-slate-900 tabular-nums uppercase"
                />
              </div>
              <div>
                <label htmlFor="plt-model" className="block font-semibold text-slate-700 mb-1">
                  Modelo / Descrição
                </label>
                <input
                  id="plt-model"
                  type="text"
                  value={pltModel}
                  onChange={(e) => setPltModel(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="plt-sector" className="block font-semibold text-slate-700 mb-1">
                    Setor
                  </label>
                  <input
                    id="plt-sector"
                    type="text"
                    value={pltSector}
                    onChange={(e) => setPltSector(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="plt-date" className="block font-semibold text-slate-700 mb-1">
                    Última Revisão
                  </label>
                  <input
                    id="plt-date"
                    type="date"
                    value={pltLastDate}
                    onChange={(e) => setPltLastDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-slate-900 tabular-nums"
                  />
                </div>
              </div>
              {pltError && (
                <p className="text-rose-700 font-semibold">{pltError}</p>
              )}
              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaleteiraModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0231cc] text-white font-bold cursor-pointer"
                >
                  Adicionar Paleteira
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Configurar Ciclo do Plano (KM, Horas, Legislação, Fabricante e Histórico — O Mais Rigoroso) */}
      {periodicityModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Configurar Ciclos do Plano (O Mais Rigoroso)"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPeriodicityModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                  Ciclo do Plano — Critério Mais Rigoroso
                </h3>
                <p className="text-[11px] text-slate-500">
                  Informe os limites de KM, Horas, Legislação, Fabricante e Histórico (0 = não se aplica). O sistema aplica sempre o mais rigoroso.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPeriodicityModalOpen(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePeriodicity} className="p-5 space-y-4 text-xs overflow-y-auto">
              {/* Category Tabs */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-full">
                {(['Distribuição', 'Puxada', 'Empilhadeiras', 'Paleteiras'] as const).map((grp) => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setSelectedCycleGroupTab(grp)}
                    className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      selectedCycleGroupTab === grp
                        ? 'bg-white text-[#012499] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {grp}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                  <div className="font-bold text-sky-700">1. Por KM (Plano)</div>
                  <label className="block text-[11px] text-slate-600">
                    Intervalo em KM (0 = N/A)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={activeDraftRule.kmPlano}
                    onChange={(e) =>
                      updateDraftRuleField(
                        selectedCycleGroupTab,
                        'kmPlano',
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                  <div className="font-bold text-emerald-700">2. Por Horas (Plano)</div>
                  <label className="block text-[11px] text-slate-600">
                    Intervalo em Horas (0 = N/A)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={activeDraftRule.horasPlano}
                    onChange={(e) =>
                      updateDraftRuleField(
                        selectedCycleGroupTab,
                        'horasPlano',
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                  <div className="font-bold text-rose-700">3. Legislação</div>
                  <label className="block text-[11px] text-slate-600">
                    Prazo legal em meses (0 = N/A)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={activeDraftRule.legislacaoMeses}
                    onChange={(e) =>
                      updateDraftRuleField(
                        selectedCycleGroupTab,
                        'legislacaoMeses',
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                  />
                </div>
              </div>

              {/* 4. Fabricante */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="font-bold text-[#0231cc]">
                  4. Manual do Fabricante (informe os limites recomendados pelo fabricante)
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Fabricante (KM)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={activeDraftRule.fabricanteKm}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'fabricanteKm',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Fabricante (Horas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={activeDraftRule.fabricanteHoras}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'fabricanteHoras',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Fabricante (Meses)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={activeDraftRule.fabricanteMeses}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'fabricanteMeses',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Histórico */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-violet-700">
                    5. Histórico de Operação / Quebras (redução por criticidade)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeDraftRule.useObservedHistory}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'useObservedHistory',
                          e.target.checked
                        )
                      }
                      className="accent-[#0231cc] cursor-pointer"
                    />
                    <span>Considerar menor intervalo real das revisões</span>
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Histórico (KM)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={activeDraftRule.historicoKm}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'historicoKm',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Histórico (Horas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={activeDraftRule.historicoHoras}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'historicoHoras',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Histórico (Meses)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={activeDraftRule.historicoMeses}
                      onChange={(e) =>
                        updateDraftRuleField(
                          selectedCycleGroupTab,
                          'historicoMeses',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 tabular-nums text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* Strictest Live Preview */}
              <div className="rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#2455F5]">
                    Resultado Mais Rigoroso ({selectedCycleGroupTab})
                  </div>
                  <div className="text-sm font-extrabold text-[#012499] tabular-nums">
                    {activeDraftSummary.headline}
                  </div>
                </div>
                <div className="text-[11px] font-semibold text-slate-700">
                  Critério(s) determinante(s):{' '}
                  {activeDraftSummary.winningSources.length > 0
                    ? activeDraftSummary.winningSources.join(' · ')
                    : 'Nenhum'}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setCfgDraft(DEFAULT_PERIODICITY_CONFIG)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Restaurar padrão
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPeriodicityModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0231cc] text-white font-bold cursor-pointer"
                  >
                    Salvar Regras
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalhamento dos Ativos da Frota (Ver detalhes ->) */}
      {assetsDetailsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Detalhamento dos Ativos da Frota"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAssetsDetailsModalOpen(false)}
        >
          <div
            className="w-full max-w-5xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                  Detalhamento dos Ativos da Frota
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {filteredAssets.length} de {unifiedAssets.length} ativo(s) · Ciclo baseado no critério mais rigoroso
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={detailsSearch}
                    onChange={(e) => setDetailsSearch(e.target.value)}
                    placeholder="Buscar placa, frota ou modelo..."
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAssetsDetailsModalOpen(false)}
                  aria-label="Fechar detalhes dos ativos"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              {filteredAssets.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Nenhum ativo encontrado para os filtros aplicados.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#012499] text-white text-[11px] font-semibold">
                    <tr>
                      <th className="px-3.5 py-2.5">Placa / Frota</th>
                      <th className="px-3.5 py-2.5">Categoria</th>
                      <th className="px-3.5 py-2.5 text-right">Medidor</th>
                      <th className="px-3.5 py-2.5">Próx. Revisão</th>
                      <th className="px-3.5 py-2.5">Mais Rigoroso</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredAssets.map((asset) => {
                      const statusColor =
                        asset.dueStatus === 'Em dia'
                          ? 'text-emerald-700'
                          : asset.dueStatus === 'Próximo'
                            ? 'text-amber-700'
                            : 'text-rose-700';

                      return (
                        <tr key={asset.id} className="hover:bg-slate-50/90 transition-colors">
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold tabular-nums text-[#012499]">
                                {asset.plate}
                              </span>
                              {asset.fleetNumber &&
                                asset.fleetNumber !== 'N/A' &&
                                asset.fleetNumber !== '-' && (
                                  <span className="text-[10px] font-semibold text-slate-600">
                                    · Frota {asset.fleetNumber}
                                  </span>
                                )}
                            </div>
                            <div className="text-[10px] text-slate-500 max-w-[230px] truncate">
                              {asset.assetType}
                              {asset.model && asset.model !== 'Não informado'
                                ? ` · ${asset.model}`
                                : ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap">
                            {asset.group}
                          </td>
                          <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-700 whitespace-nowrap">
                            {asset.currentMeter > 0
                              ? `${asset.currentMeter.toLocaleString('pt-BR')} ${asset.meterUnit}`
                              : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 tabular-nums text-slate-700 whitespace-nowrap">
                            {asset.nextDueLabel}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <div className={`font-bold ${SOURCE_STYLE[asset.strictestSource]}`}>
                              {asset.strictestSource}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {asset.strictestRuleText}
                            </div>
                          </td>
                          <td className={`px-3.5 py-2.5 font-semibold whitespace-nowrap ${statusColor}`}>
                            {asset.dueStatus}
                          </td>
                          <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setAssetsDetailsModalOpen(false);
                                  setHistoryAssetFilter(asset.id);
                                  setHistoryModalOpen(true);
                                }}
                                title="Ver histórico de revisões"
                                className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssetsDetailsModalOpen(false);
                                    openRevisionModal(asset);
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[#0231cc] font-semibold text-[11px] cursor-pointer"
                                >
                                  Revisar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
