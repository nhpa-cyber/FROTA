import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Download,
  Edit3,
  Eye,
  Filter,
  LifeBuoy,
  Lightbulb,
  Lock,
  MapPin,
  Package,
  PieChart,
  Plus,
  Search,
  Target,
  Trash2,
  Truck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { INITIAL_DRIVERS } from '../data/fleetSeed';
import {
  SOCORRO_CATEGORIAS,
  SOCORRO_DEFEITOS_SUGERIDOS,
  SOCORRO_SLA_META_MINUTOS,
  formatCurrencyBrl,
  formatMinutesAsDuration,
} from '../services/socorroRotaFirestore';
import {
  SocorroCategoria,
  SocorroEmRotaDraft,
  SocorroEmRotaRecord,
  Vehicle,
} from '../types/fleet';
import { getLocalIsoDate } from '../utils/agendaAlerts';
import { downloadCSV } from '../utils/formatters';

interface SocorroEmRotaViewProps {
  vehicles: Vehicle[];
  records: SocorroEmRotaRecord[];
  onCreateRecord: (draft: SocorroEmRotaDraft) => Promise<void> | void;
  onUpdateRecord: (id: string, draft: SocorroEmRotaDraft) => Promise<void> | void;
  onDeleteRecord: (id: string) => Promise<void> | void;
  firestoreNotice?: string | null;
  lastUpdated?: string;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type PeriodFilter = '12m' | '6m' | '30d' | 'all';

const MONTH_LABELS = [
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

const CATEGORY_COLORS: Record<
  SocorroCategoria,
  { stroke: string; badge: string; dot: string; label: string }
> = {
  Mecânica: {
    stroke: '#0231cc',
    badge: 'bg-[#EEF4FC] text-[#012499] border-[#CFE0F5]',
    dot: '#0231cc',
    label: 'Mecânica',
  },
  Elétrica: {
    stroke: '#D97706',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: '#D97706',
    label: 'Elétrica',
  },
  Pneus: {
    stroke: '#0EA5E9',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: '#0EA5E9',
    label: 'Pneus',
  },
  Outros: {
    stroke: '#64748B',
    badge: 'bg-slate-100 text-slate-800 border-slate-300',
    dot: '#64748B',
    label: 'Outros',
  },
};

const REGION_OPTIONS = [
  'Distribuição',
  'Puxada',
  'Vendas',
  'Armazém',
  'Brejo / Guarabira',
  'Rota Externa',
];

function parseIsoDateLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatBrDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso || '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function parseFleetNum(fleet: string): number | null {
  const clean = fleet.trim();
  if (!clean || clean === 'N/A' || clean === '-') return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

export const SocorroEmRotaView: React.FC<SocorroEmRotaViewProps> = ({
  vehicles,
  records,
  onCreateRecord,
  onUpdateRecord,
  onDeleteRecord,
  firestoreNotice,
  lastUpdated,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('12m');
  const [regionFilter, setRegionFilter] = useState<string>('Todas');
  const [vehicleFilter, setVehicleFilter] = useState<string>('Todos');
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<
    'Todas' | SocorroCategoria
  >('Todas');
  const [selectedDefectFilter, setSelectedDefectFilter] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SocorroEmRotaRecord | null>(null);
  const [allRecordsModalOpen, setAllRecordsModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form states
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formRegion, setFormRegion] = useState('Distribuição');
  const [formDriver, setFormDriver] = useState('');
  const [formDate, setFormDate] = useState(() => getLocalIsoDate());
  const [formCategoria, setFormCategoria] = useState<SocorroCategoria>('Mecânica');
  const [formDefeito, setFormDefeito] = useState('');
  const [formCausaRaiz, setFormCausaRaiz] = useState('');
  const [formChegadaMin, setFormChegadaMin] = useState('45');
  const [formAtendimentoMin, setFormAtendimentoMin] = useState('35');
  const [formCusto, setFormCusto] = useState('0');
  const [formDistancia, setFormDistancia] = useState('0');
  const [formVolumeHl, setFormVolumeHl] = useState('0');
  const [formClientesNaoAtendidos, setFormClientesNaoAtendidos] = useState('0');
  const [formObservacoes, setFormObservacoes] = useState('');

  const sortedVehicles = useMemo(() => {
    return [...vehicles].sort((a, b) => {
      const fa = parseFleetNum(a.fleetNumber);
      const fb = parseFleetNum(b.fleetNumber);
      if (fa !== null && fb !== null && fa !== fb) return fa - fb;
      if (fa !== null && fb === null) return -1;
      if (fa === null && fb !== null) return 1;
      return a.plate.localeCompare(b.plate, 'pt-BR');
    });
  }, [vehicles]);

  const driverSuggestions = useMemo(() => {
    const set = new Set<string>();
    INITIAL_DRIVERS.forEach((d) => set.add(d.name));
    records.forEach((r) => {
      if (r.driverName.trim()) set.add(r.driverName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [records]);

  const availableRegions = useMemo(() => {
    const set = new Set<string>(['Distribuição', 'Puxada', 'Vendas', 'Armazém']);
    vehicles.forEach((v) => {
      if (v.sector) set.add(v.sector);
    });
    records.forEach((r) => {
      if (r.region) set.add(r.region);
    });
    return Array.from(set);
  }, [vehicles, records]);

  // Period window logic
  const periodCutoffDate = useMemo(() => {
    if (periodFilter === 'all') return null;
    const now = new Date();
    const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (periodFilter === '30d') cutoff.setDate(cutoff.getDate() - 30);
    else if (periodFilter === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
    else cutoff.setMonth(cutoff.getMonth() - 12);
    return cutoff;
  }, [periodFilter]);

  const previousPeriodWindow = useMemo(() => {
    if (periodFilter === 'all' || !periodCutoffDate) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = today.getTime() - periodCutoffDate.getTime();
    const prevStart = new Date(periodCutoffDate.getTime() - diffMs);
    return { start: prevStart, end: periodCutoffDate };
  }, [periodFilter, periodCutoffDate]);

  // Base filtered records (period + region + vehicle)
  const baseFilteredRecords = useMemo(() => {
    return records
      .filter((r) => {
        if (periodCutoffDate) {
          const dt = parseIsoDateLocal(r.occurredDate);
          if (dt && dt < periodCutoffDate) return false;
        }
        if (regionFilter !== 'Todas' && r.region !== regionFilter) return false;
        if (vehicleFilter !== 'Todos' && r.vehicleId !== vehicleFilter && r.plate !== vehicleFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
  }, [records, periodCutoffDate, regionFilter, vehicleFilter]);

  // Previous period comparison records
  const prevPeriodRecords = useMemo(() => {
    if (!previousPeriodWindow) return [];
    return records.filter((r) => {
      const dt = parseIsoDateLocal(r.occurredDate);
      if (!dt) return false;
      if (dt < previousPeriodWindow.start || dt >= previousPeriodWindow.end) return false;
      if (regionFilter !== 'Todas' && r.region !== regionFilter) return false;
      if (vehicleFilter !== 'Todos' && r.vehicleId !== vehicleFilter && r.plate !== vehicleFilter) {
        return false;
      }
      return true;
    });
  }, [records, previousPeriodWindow, regionFilter, vehicleFilter]);

  // Drilldown filtered records (when clicking month bar, category slice, or defect row)
  const displayRecords = useMemo(() => {
    return baseFilteredRecords.filter((r) => {
      if (selectedMonthIdx !== null) {
        const dt = parseIsoDateLocal(r.occurredDate);
        if (!dt || dt.getMonth() !== selectedMonthIdx) return false;
      }
      if (selectedCategoryFilter !== 'Todas' && r.categoria !== selectedCategoryFilter) {
        return false;
      }
      if (
        selectedDefectFilter &&
        r.defeito.trim().toLowerCase() !== selectedDefectFilter.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [baseFilteredRecords, selectedMonthIdx, selectedCategoryFilter, selectedDefectFilter]);

  // KPI Metrics (from baseFilteredRecords so charts reflect main filters; or displayRecords when drilldown active? Keep KPIs tied to displayRecords when drilled down OR baseFilteredRecords? Wait: tying KPIs/tables cleanly to displayRecords when interactive filters exist gives instant feedback!)
  const metrics = useMemo(() => {
    const total = displayRecords.length;
    const mecanicos = displayRecords.filter((r) => r.categoria === 'Mecânica').length;
    const eletricos = displayRecords.filter((r) => r.categoria === 'Elétrica').length;
    const pneus = displayRecords.filter((r) => r.categoria === 'Pneus').length;
    const outros = displayRecords.filter((r) => r.categoria === 'Outros').length;

    let sumChegada = 0;
    let sumAtendimento = 0;
    let sumTotalMin = 0;
    let withinSla = 0;
    let sumCost = 0;
    let sumDist = 0;
    let sumVolumeHl = 0;
    let sumClientes = 0;

    for (const r of displayRecords) {
      const chegada = Math.max(0, Number(r.chegadaMinutos) || 0);
      const atend = Math.max(0, Number(r.atendimentoMinutos) || 0);
      const tot = chegada + atend;
      sumChegada += chegada;
      sumAtendimento += atend;
      sumTotalMin += tot;
      if (tot <= SOCORRO_SLA_META_MINUTOS) withinSla += 1;
      sumCost += Math.max(0, Number(r.custoTotal) || 0);
      sumDist += Math.max(0, Number(r.distanciaKm) || 0);
      sumVolumeHl += Math.max(0, Number(r.volumeDevolvidoHl) || 0);
      sumClientes += Math.max(0, Number(r.clientesNaoAtendidos) || 0);
    }

    const avgChegada = total > 0 ? Math.round(sumChegada / total) : 0;
    const avgAtendimento = total > 0 ? Math.round(sumAtendimento / total) : 0;
    const avgTotal = total > 0 ? Math.round(sumTotalMin / total) : 0;
    const slaPct = total > 0 ? Math.round((withinSla / total) * 100) : 0;

    // Period deltas
    const prevTotal = prevPeriodRecords.length;
    const prevMecanicos = prevPeriodRecords.filter((r) => r.categoria === 'Mecânica').length;
    const prevEletricos = prevPeriodRecords.filter((r) => r.categoria === 'Elétrica').length;
    const prevAvgTotal =
      prevTotal > 0
        ? Math.round(
            prevPeriodRecords.reduce(
              (acc, r) => acc + (r.chegadaMinutos || 0) + (r.atendimentoMinutos || 0),
              0
            ) / prevTotal
          )
        : 0;

    const calcDeltaPct = (curr: number, prev: number): number | null => {
      if (prev === 0) return curr > 0 ? 100 : null;
      return Math.round(((curr - prev) / prev) * 100);
    };

    return {
      total,
      mecanicos,
      eletricos,
      pneus,
      outros,
      withinSla,
      slaPct,
      avgChegada,
      avgAtendimento,
      avgTotal,
      sumCost,
      sumDist,
      sumVolumeHl,
      sumClientes,
      totalDeltaPct: calcDeltaPct(total, prevTotal),
      mecDeltaPct: calcDeltaPct(mecanicos, prevMecanicos),
      eleDeltaPct: calcDeltaPct(eletricos, prevEletricos),
      timeDeltaPct:
        prevAvgTotal > 0 ? Math.round(((avgTotal - prevAvgTotal) / prevAvgTotal) * 100) : null,
    };
  }, [displayRecords, prevPeriodRecords]);

  // Monthly distribution (always from baseFilteredRecords so user can click any bar)
  const monthlyCounts = useMemo(() => {
    const counts = Array<number>(12).fill(0);
    for (const r of baseFilteredRecords) {
      const dt = parseIsoDateLocal(r.occurredDate);
      if (dt) counts[dt.getMonth()] += 1;
    }
    const maxCount = Math.max(2, ...counts);
    return { counts, maxCount };
  }, [baseFilteredRecords]);

  // Pie / Donut segments for Quebras por Categoria (from baseFilteredRecords so user can click slices)
  const categoryBreakdown = useMemo(() => {
    const total = baseFilteredRecords.length;
    const counts: Record<SocorroCategoria, number> = {
      Mecânica: 0,
      Elétrica: 0,
      Pneus: 0,
      Outros: 0,
    };
    for (const r of baseFilteredRecords) {
      counts[r.categoria] = (counts[r.categoria] || 0) + 1;
    }
    const activeEntries = SOCORRO_CATEGORIAS.map((cat) => ({
      category: cat,
      count: counts[cat],
      pct: total > 0 ? Math.round((counts[cat] / total) * 100) : 0,
      color: CATEGORY_COLORS[cat].stroke,
    })).filter((entry) => entry.count > 0);

    // SVG donut calculations (r=38, C=2*pi*38 = 238.76)
    const radius = 38;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const segments = activeEntries.map((item) => {
      const length = total > 0 ? (item.count / total) * circumference : 0;
      const seg = {
        ...item,
        dashArray: `${length} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });

    return { total, counts, activeEntries, segments };
  }, [baseFilteredRecords]);

  // Principais Defeitos e Motivos
  const defectRanking = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of baseFilteredRecords) {
      const key = r.defeito.trim() || 'Não informado';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([defeito, count]) => ({ defeito, count }))
      .sort((a, b) => b.count - a.count || a.defeito.localeCompare(b.defeito, 'pt-BR'));
  }, [baseFilteredRecords]);

  // Insights & Actions
  const insights = useMemo(() => {
    if (metrics.total === 0) {
      return [
        'Nenhum socorro registrado no filtro atual. Clique em "+ Registrar Socorro" para lançar um atendimento real.',
        'Os tempos de chegada e atendimento alimentam automaticamente a meta operacional de 2 horas (120 min).',
        'Acompanhe custos, distância percorrida, devolução de volume (Hl) e reincidência de defeitos por placa.',
      ];
    }

    const slaMsg = `Meta de 2h atingida em ${metrics.slaPct}% dos atendimentos (${metrics.withinSla} de ${metrics.total}).`;

    const topCat = categoryBreakdown.activeEntries
      .slice()
      .sort((a, b) => b.count - a.count)[0];
    const catMsg = topCat
      ? `Principais ocorrências: ${topCat.category} (${topCat.pct}% do total).`
      : 'Distribuição por categoria em acompanhamento.';

    const topDef = defectRanking[0];
    const defMsg = topDef
      ? `Monitorar reincidência de ${topDef.defeito.toLowerCase()} (${topDef.count} ${
          topDef.count === 1 ? 'registro' : 'registros'
        }).`
      : 'Sem defeitos reincidentes no período.';

    return [slaMsg, catMsg, defMsg];
  }, [metrics, categoryBreakdown, defectRanking]);

  const openCreateModal = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const defaultVehicle =
      vehicleFilter !== 'Todos'
        ? sortedVehicles.find((v) => v.id === vehicleFilter || v.plate === vehicleFilter) ??
          sortedVehicles[0]
        : sortedVehicles[0];
    setEditingRecord(null);
    setFormVehicleId(defaultVehicle?.id ?? '');
    setFormRegion(defaultVehicle?.sector || 'Distribuição');
    setFormDriver('');
    setFormDate(getLocalIsoDate());
    setFormCategoria('Mecânica');
    setFormDefeito('');
    setFormCausaRaiz('');
    setFormChegadaMin('45');
    setFormAtendimentoMin('35');
    setFormCusto('0');
    setFormDistancia('0');
    setFormVolumeHl('0');
    setFormClientesNaoAtendidos('0');
    setFormObservacoes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: SocorroEmRotaRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const matchedVehicle =
      sortedVehicles.find((v) => v.id === rec.vehicleId || v.plate === rec.plate) ?? null;
    setEditingRecord(rec);
    setFormVehicleId(matchedVehicle?.id ?? rec.vehicleId);
    setFormRegion(rec.region || matchedVehicle?.sector || 'Distribuição');
    setFormDriver(rec.driverName);
    setFormDate(rec.occurredDate);
    setFormCategoria(rec.categoria);
    setFormDefeito(rec.defeito);
    setFormCausaRaiz(rec.causaRaiz);
    setFormChegadaMin(String(rec.chegadaMinutos));
    setFormAtendimentoMin(String(rec.atendimentoMinutos));
    setFormCusto(String(rec.custoTotal));
    setFormDistancia(String(rec.distanciaKm));
    setFormVolumeHl(String(rec.volumeDevolvidoHl));
    setFormClientesNaoAtendidos(String(rec.clientesNaoAtendidos));
    setFormObservacoes(rec.observacoes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleVehicleChange = (nextVehicleId: string) => {
    setFormVehicleId(nextVehicleId);
    const v = sortedVehicles.find((item) => item.id === nextVehicleId);
    if (v && v.sector) {
      setFormRegion(v.sector);
    }
    // Suggest assigned driver if driver field is still blank
    if (v && !formDriver.trim()) {
      const assigned = INITIAL_DRIVERS.find((d) =>
        d.assignedPlates.some((p) => p.toUpperCase() === v.plate.toUpperCase())
      );
      if (assigned) setFormDriver(assigned.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const selectedVehicle = sortedVehicles.find((v) => v.id === formVehicleId);
    const plate = selectedVehicle?.plate || editingRecord?.plate || '';
    if (!plate) {
      setFormError('Selecione um veículo cadastrado na plataforma.');
      return;
    }
    if (!formDriver.trim()) {
      setFormError('Informe o nome do motorista.');
      return;
    }
    if (!formDefeito.trim()) {
      setFormError('Informe o defeito ou motivo do socorro.');
      return;
    }

    const chegadaMinutos = Math.max(0, Math.round(Number(formChegadaMin) || 0));
    const atendimentoMinutos = Math.max(0, Math.round(Number(formAtendimentoMin) || 0));

    const draft: SocorroEmRotaDraft = {
      vehicleId: selectedVehicle?.id || editingRecord?.vehicleId || plate,
      plate,
      fleetNumber: selectedVehicle?.fleetNumber || editingRecord?.fleetNumber || '',
      vehicleModel:
        selectedVehicle?.manufacturerModel ||
        selectedVehicle?.model ||
        editingRecord?.vehicleModel ||
        '',
      region: formRegion.trim() || 'Distribuição',
      driverName: formDriver.trim(),
      occurredDate: /^\d{4}-\d{2}-\d{2}$/.test(formDate) ? formDate : getLocalIsoDate(),
      categoria: formCategoria,
      defeito: formDefeito.trim(),
      causaRaiz: formCausaRaiz.trim() || formDefeito.trim(),
      chegadaMinutos,
      atendimentoMinutos,
      custoTotal: Math.max(0, Number(formCusto) || 0),
      distanciaKm: Math.max(0, Number(formDistancia) || 0),
      volumeDevolvidoHl: Math.max(0, Number(formVolumeHl) || 0),
      clientesNaoAtendidos: Math.max(0, Math.round(Number(formClientesNaoAtendidos) || 0)),
      observacoes: formObservacoes.trim(),
    };

    try {
      setSaving(true);
      setFormError(null);
      if (editingRecord) {
        await onUpdateRecord(editingRecord.id, draft);
      } else {
        await onCreateRecord(draft);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível salvar o atendimento.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    downloadCSV(
      `acompanhamento-socorro-rota-${getLocalIsoDate()}.csv`,
      [
        'Data',
        'Placa',
        'Frota',
        'Modelo',
        'Região / Setor',
        'Motorista',
        'Categoria',
        'Defeito',
        'Causa Raiz',
        'Chegada (min)',
        'Atendimento (min)',
        'Tempo Total',
        'Dentro da Meta 2h',
        'Custo Total (R$)',
        'Distância (km)',
        'Volume Devolvido (Hl)',
        'Clientes Não Atendidos',
        'Observações',
      ],
      displayRecords.map((r) => {
        const totalMin = (r.chegadaMinutos || 0) + (r.atendimentoMinutos || 0);
        return [
          formatBrDate(r.occurredDate),
          r.plate,
          r.fleetNumber || '—',
          r.vehicleModel || '—',
          r.region,
          r.driverName,
          r.categoria,
          r.defeito,
          r.causaRaiz,
          r.chegadaMinutos,
          r.atendimentoMinutos,
          formatMinutesAsDuration(totalMin),
          totalMin <= SOCORRO_SLA_META_MINUTOS ? 'Sim' : 'Não',
          r.custoTotal.toFixed(2).replace('.', ','),
          r.distanciaKm,
          r.volumeDevolvidoHl,
          r.clientesNaoAtendidos,
          r.observacoes || '',
        ];
      })
    );
  };

  const formLiveTotalMinutes =
    Math.max(0, Math.round(Number(formChegadaMin) || 0)) +
    Math.max(0, Math.round(Number(formAtendimentoMin) || 0));

  const hasDrilldownFilters =
    selectedMonthIdx !== null ||
    selectedCategoryFilter !== 'Todas' ||
    selectedDefectFilter !== null;

  const modalFilteredRecords = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    if (!q) return displayRecords;
    return displayRecords.filter(
      (r) =>
        r.plate.toLowerCase().includes(q) ||
        r.fleetNumber.toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q) ||
        r.defeito.toLowerCase().includes(q) ||
        r.causaRaiz.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q)
    );
  }, [displayRecords, modalSearch]);

  // Gauge progress calculations (normalized against sensible SLA targets)
  const chegadaProgress = Math.min(100, Math.round((metrics.avgChegada / 90) * 100));
  const atendimentoProgress = Math.min(100, Math.round((metrics.avgAtendimento / 60) * 100));
  const totalProgress = Math.min(
    100,
    Math.round((metrics.avgTotal / SOCORRO_SLA_META_MINUTOS) * 100)
  );
  const ringCircumference = 2 * Math.PI * 34; // r = 34 -> 213.63

  return (
    <div className="space-y-4 pb-6">
      {/* Top Bar — Platform Styled Header & Controls */}
      <section className="rounded-xl bg-white border border-slate-200 px-5 py-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] text-[#0231cc] flex items-center justify-center shrink-0">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#2455F5]">
                <span>2.3 · SOCORRO EM ROTA</span>
                {lastUpdated && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600 font-medium tabular-nums">
                      Última atualização: {lastUpdated}
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#012499] tracking-tight mt-0.5">
                Acompanhamento Socorro em Rota
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Acompanhamento e análise dos atendimentos em rota
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Período */}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="text-slate-600 hidden sm:inline">Período:</span>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                aria-label="Filtrar por período"
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="12m">Últimos 12 meses</option>
                <option value="6m">Últimos 6 meses</option>
                <option value="30d">Últimos 30 dias</option>
                <option value="all">Todo período</option>
              </select>
            </label>

            {/* Região */}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <MapPin className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="text-slate-600 hidden sm:inline">Região:</span>
              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                aria-label="Filtrar por região"
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Todas">Todas</option>
                {availableRegions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </label>

            {/* Veículo */}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700">
              <Truck className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="text-slate-600 hidden sm:inline">Veículo:</span>
              <select
                value={vehicleFilter}
                onChange={(e) => setVehicleFilter(e.target.value)}
                aria-label="Filtrar por veículo"
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer max-w-[165px]"
              >
                <option value="Todos">Todos ({sortedVehicles.length})</option>
                {sortedVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate}
                    {v.fleetNumber && v.fleetNumber !== 'N/A'
                      ? ` · Frota ${v.fleetNumber}`
                      : ''}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Exportar CSV</span>
            </button>

            {!readOnly ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 text-white text-xs font-bold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Registrar Socorro</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                <Lock className="w-3.5 h-3.5" />
                <span>Somente leitura</span>
              </span>
            )}
          </div>
        </div>

        {hasDrilldownFilters && (
          <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[#012499]">
              <Filter className="w-3.5 h-3.5" />
              Filtros do painel ativos:
            </span>
            {selectedMonthIdx !== null && (
              <button
                type="button"
                onClick={() => setSelectedMonthIdx(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#012499] font-semibold cursor-pointer"
              >
                <span>Mês: {MONTH_LABELS[selectedMonthIdx]}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedCategoryFilter !== 'Todas' && (
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter('Todas')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#012499] font-semibold cursor-pointer"
              >
                <span>Categoria: {selectedCategoryFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {selectedDefectFilter && (
              <button
                type="button"
                onClick={() => setSelectedDefectFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#012499] font-semibold cursor-pointer"
              >
                <span>Defeito: {selectedDefectFilter}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedMonthIdx(null);
                setSelectedCategoryFilter('Todas');
                setSelectedDefectFilter(null);
              }}
              className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer ml-1"
            >
              Limpar filtros do painel
            </button>
          </div>
        )}
      </section>

      {firestoreNotice && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
        >
          {firestoreNotice}
        </div>
      )}

      {/* Row 1: 5 KPI Cards */}
      <section
        aria-label="Indicadores de Socorro em Rota"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        {/* KPI 1: Socorros Registrados */}
        <div className="rounded-xl bg-gradient-to-br from-[#012499] via-[#0231cc] to-[#011D7A] text-white border border-[#012499] p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">
                {metrics.total}
              </div>
              <div className="text-xs text-blue-100 mt-1">Socorros Registrados</div>
            </div>
          </div>
          <div className="text-[11px] text-blue-100/90 tabular-nums">
            {metrics.totalDeltaPct !== null ? (
              <span className="font-semibold text-emerald-300">
                {metrics.totalDeltaPct >= 0 ? `↑ +${metrics.totalDeltaPct}%` : `↓ ${metrics.totalDeltaPct}%`}{' '}
                vs. período anterior
              </span>
            ) : (
              <span>Total no período selecionado</span>
            )}
          </div>
        </div>

        {/* KPI 2: Mecânicos */}
        <button
          type="button"
          onClick={() =>
            setSelectedCategoryFilter((prev) => (prev === 'Mecânica' ? 'Todas' : 'Mecânica'))
          }
          className={`text-left rounded-xl bg-white border p-4 flex flex-col justify-between gap-2 transition-all cursor-pointer ${
            selectedCategoryFilter === 'Mecânica'
              ? 'border-[#0231cc] ring-2 ring-[#2455F5]/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.mecanicos}
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Mecânicos</div>
            </div>
          </div>
          <div className="text-[11px] font-semibold text-[#0231cc] tabular-nums">
            {metrics.total > 0
              ? `${Math.round((metrics.mecanicos / metrics.total) * 100)}% das ocorrências`
              : 'Sem registros'}
          </div>
        </button>

        {/* KPI 3: Elétricos */}
        <button
          type="button"
          onClick={() =>
            setSelectedCategoryFilter((prev) => (prev === 'Elétrica' ? 'Todas' : 'Elétrica'))
          }
          className={`text-left rounded-xl bg-white border p-4 flex flex-col justify-between gap-2 transition-all cursor-pointer ${
            selectedCategoryFilter === 'Elétrica'
              ? 'border-amber-500 ring-2 ring-amber-400/25'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.eletricos}
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Elétricos</div>
            </div>
          </div>
          <div className="text-[11px] font-semibold text-amber-700 tabular-nums">
            {metrics.total > 0
              ? `${Math.round((metrics.eletricos / metrics.total) * 100)}% das ocorrências`
              : 'Sem registros'}
          </div>
        </button>

        {/* KPI 4: Tempo Médio Total */}
        <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#2455F5] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                {metrics.total > 0 ? formatMinutesAsDuration(metrics.avgTotal) : '—'}
              </div>
              <div className="text-xs font-medium text-slate-600 mt-1">Tempo Médio Total</div>
            </div>
          </div>
          <div className="text-[11px] font-semibold tabular-nums">
            {metrics.total === 0 ? (
              <span className="text-slate-600">Meta operacional: 2h 00min</span>
            ) : metrics.avgTotal <= SOCORRO_SLA_META_MINUTOS ? (
              <span className="text-emerald-700">
                ↓ {SOCORRO_SLA_META_MINUTOS - metrics.avgTotal} min abaixo da meta
              </span>
            ) : (
              <span className="text-rose-700">
                ↑ {metrics.avgTotal - SOCORRO_SLA_META_MINUTOS} min acima da meta
              </span>
            )}
          </div>
        </div>

        {/* KPI 5: Dentro da Meta (2h) */}
        <div className="col-span-2 sm:col-span-1 rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#012499] flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                  {metrics.total > 0 ? `${metrics.slaPct}%` : '—'}
                </div>
                <div className="text-xs font-medium text-slate-600 mt-1">
                  Dentro da Meta (2h)
                </div>
              </div>
            </div>
            {metrics.total > 0 &&
              (metrics.slaPct >= 80 ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              ))}
          </div>
          <div className="text-[11px] font-medium text-slate-600 tabular-nums">
            {metrics.total > 0
              ? `${metrics.withinSla} de ${metrics.total} atendimentos ≤ 2h`
              : 'Aguardando registros'}
          </div>
        </div>
      </section>

      {/* Row 2: 3 Middle Cards (Socorros por Mês | Tempo Médio dos Atendimentos | Custo e Distância) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Card 1: Socorros por Mês */}
        <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Socorros por Mês
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-600 tabular-nums">
              {selectedMonthIdx !== null
                ? `Mês: ${MONTH_LABELS[selectedMonthIdx]}`
                : 'Jan – Dez'}
            </span>
          </div>

          <div className="flex items-end gap-2 pt-3 pb-1">
            {/* Y-axis scale */}
            <div className="flex flex-col justify-between h-36 pb-6 pr-1 text-[10px] font-medium text-slate-600 tabular-nums text-right shrink-0">
              <span>{monthlyCounts.maxCount}</span>
              <span>{Math.round((monthlyCounts.maxCount * 0.5) * 10) / 10}</span>
              <span>0</span>
            </div>

            {/* Bars */}
            <div className="flex-1 grid grid-cols-12 gap-1.5 items-end h-36 border-l border-b border-slate-200 pl-2 pb-1 relative">
              {/* Subtle mid horizontal guideline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/80"
              />
              {monthlyCounts.counts.map((count, idx) => {
                const heightPct =
                  count > 0 ? Math.max(12, Math.round((count / monthlyCounts.maxCount) * 100)) : 0;
                const isSelected = selectedMonthIdx === idx;
                return (
                  <button
                    key={MONTH_LABELS[idx]}
                    type="button"
                    onClick={() =>
                      setSelectedMonthIdx((prev) => (prev === idx ? null : idx))
                    }
                    title={`${MONTH_LABELS[idx]}: ${count} ${
                      count === 1 ? 'socorro' : 'socorros'
                    }`}
                    className="group flex flex-col items-center justify-end h-full cursor-pointer focus:outline-none"
                  >
                    <span
                      className={`text-[10px] font-bold tabular-nums mb-1 ${
                        isSelected
                          ? 'text-[#012499]'
                          : count > 0
                            ? 'text-slate-900'
                            : 'text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                    <div className="w-full flex items-end justify-center h-24">
                      {count > 0 ? (
                        <div
                          className={`w-full max-w-[18px] rounded-t-md transition-all ${
                            isSelected
                              ? 'bg-[#012499] ring-2 ring-[#2455F5]/30'
                              : 'bg-[#0231cc] group-hover:bg-[#2455F5]'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      ) : (
                        <div className="w-full max-w-[18px] h-[2px] rounded-full bg-slate-200" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Month labels row aligned under bars */}
          <div className="flex items-center gap-2">
            <div className="w-5 shrink-0" />
            <div className="flex-1 grid grid-cols-12 gap-1.5 pl-2 text-center">
              {MONTH_LABELS.map((m, idx) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setSelectedMonthIdx((prev) => (prev === idx ? null : idx))
                  }
                  className={`text-[10px] tabular-nums cursor-pointer ${
                    selectedMonthIdx === idx
                      ? 'font-bold text-[#012499]'
                      : 'font-medium text-slate-600 hover:text-[#0231cc]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Card 2: Tempo Médio dos Atendimentos (3 circular gauges) */}
        <section className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Tempo Médio dos Atendimentos
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-600 tabular-nums">
              Meta ≤ 2h
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 my-auto py-2">
            {[
              {
                label: 'Chegada ao Local',
                value: metrics.total > 0 ? formatMinutesAsDuration(metrics.avgChegada) : '—',
                pct: metrics.total > 0 ? chegadaProgress : 0,
                color: '#2455F5',
              },
              {
                label: 'Atendimento',
                value:
                  metrics.total > 0 ? formatMinutesAsDuration(metrics.avgAtendimento) : '—',
                pct: metrics.total > 0 ? atendimentoProgress : 0,
                color: '#16A34A',
              },
              {
                label: 'Total',
                value: metrics.total > 0 ? formatMinutesAsDuration(metrics.avgTotal) : '—',
                pct: metrics.total > 0 ? totalProgress : 0,
                color:
                  metrics.avgTotal > SOCORRO_SLA_META_MINUTOS ? '#D97706' : '#012499',
              },
            ].map((gauge) => {
              const dashLen = (gauge.pct / 100) * ringCircumference;
              return (
                <div key={gauge.label} className="flex flex-col items-center text-center">
                  <div className="relative w-24 h-24 flex items-center justify-center">
                    <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="42"
                        cy="42"
                        r="34"
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="6.5"
                      />
                      <circle
                        cx="42"
                        cy="42"
                        r="34"
                        fill="none"
                        stroke={gauge.color}
                        strokeWidth="6.5"
                        strokeLinecap="round"
                        strokeDasharray={`${dashLen} ${ringCircumference}`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center px-1.5">
                      <span className="font-display text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums leading-tight">
                        {gauge.value}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 mt-1.5 leading-snug">
                    {gauge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Card 3: Custo e Distância */}
        <section className="lg:col-span-3 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-[#0231cc] shrink-0" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Custo e Distância
            </h3>
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-200 my-auto py-2">
            {/* Custo Total */}
            <div className="pr-3 flex flex-col items-center text-center justify-between gap-2.5">
              <div>
                <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                  {formatCurrencyBrl(metrics.sumCost)}
                </div>
                <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                  Custo Total
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] flex items-center justify-center">
                <svg viewBox="0 0 40 40" className="w-7 h-7" aria-hidden="true">
                  <ellipse cx="14" cy="28" rx="9" ry="3.5" fill="#012499" />
                  <path d="M5 23v5c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5v-5z" fill="#0231cc" />
                  <ellipse cx="14" cy="23" rx="9" ry="3.5" fill="#2455F5" />
                  <path d="M5 18v5c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5v-5z" fill="#3B82F6" />
                  <ellipse cx="14" cy="18" rx="9" ry="3.5" fill="#93C5FD" />
                  <ellipse cx="26" cy="30" rx="8" ry="3" fill="#012499" />
                  <path d="M18 25.5v4.5c0 1.7 3.6 3 8 3s8-1.3 8-3v-4.5z" fill="#0231cc" />
                  <ellipse cx="26" cy="25.5" rx="8" ry="3" fill="#60A5FA" />
                </svg>
              </div>
            </div>

            {/* Distância Total */}
            <div className="pl-3 flex flex-col items-center text-center justify-between gap-2.5">
              <div>
                <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums leading-tight">
                  {metrics.sumDist.toLocaleString('pt-BR')} km
                </div>
                <div className="text-[11px] font-medium text-slate-600 mt-0.5">
                  Distância Total
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[#EEF4FC] border border-[#CFE0F5] flex items-center justify-center">
                <svg viewBox="0 0 40 40" className="w-7 h-7" aria-hidden="true">
                  <path d="M14 8h12l9 26H5L14 8z" fill="#012499" />
                  <path d="M19.2 11h1.6l.4 5h-2.4l.4-5zm-.6 8.5h2.8l.5 5.5h-3.8l.5-5.5zm-.7 8.5h4.2l.5 5h-5.2l.5-5z" fill="#E0F2FE" />
                </svg>
              </div>
            </div>
          </div>

          <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
            <span>
              Média/socorro:{' '}
              <strong className="text-slate-900">
                {metrics.total > 0
                  ? formatCurrencyBrl(metrics.sumCost / metrics.total)
                  : 'R$ 0,00'}
              </strong>
            </span>
            <span>
              <strong className="text-slate-900">
                {metrics.total > 0
                  ? `${Math.round(metrics.sumDist / metrics.total)} km`
                  : '0 km'}
              </strong>
              /atend.
            </span>
          </div>
        </section>
      </div>

      {/* Row 3: 4 Bottom Cards (Quebras por Categoria | Principais Defeitos | Clientes e Volume | Detalhes das Ocorrências) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 items-stretch">
        {/* Col 1: Quebras por Categoria */}
        <section className="xl:col-span-3 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Quebras por Categoria
              </h3>
            </div>
          </div>

          {categoryBreakdown.total === 0 ? (
            <div className="my-auto py-6 text-center text-xs text-slate-600">
              Sem ocorrências registradas para agrupar por categoria.
            </div>
          ) : (
            <div className="flex items-center gap-4 my-auto">
              <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="22"
                  />
                  {categoryBreakdown.segments.map((seg) => (
                    <circle
                      key={seg.category}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="22"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className="cursor-pointer transition-opacity hover:opacity-85"
                      onClick={() =>
                        setSelectedCategoryFilter((prev) =>
                          prev === seg.category ? 'Todas' : seg.category
                        )
                      }
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-display text-lg font-extrabold text-slate-900 tabular-nums leading-none">
                    {categoryBreakdown.total}
                  </span>
                  <span className="text-[10px] font-medium text-slate-600">Total</span>
                </div>
              </div>

              <div className="flex-1 space-y-1.5 min-w-0">
                {categoryBreakdown.activeEntries.map((entry) => {
                  const isActive = selectedCategoryFilter === entry.category;
                  return (
                    <button
                      key={entry.category}
                      type="button"
                      onClick={() =>
                        setSelectedCategoryFilter((prev) =>
                          prev === entry.category ? 'Todas' : entry.category
                        )
                      }
                      className={`w-full flex items-center justify-between gap-2 text-left text-xs rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#EEF4FC] font-bold text-[#012499]'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="truncate">{entry.category}</span>
                      </span>
                      <span className="tabular-nums font-bold text-slate-900 shrink-0">
                        {entry.pct}% ({entry.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Col 2: Principais Defeitos e Motivos */}
        <section className="xl:col-span-3 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Principais Defeitos e Motivos
              </h3>
            </div>
          </div>

          {defectRanking.length === 0 ? (
            <div className="my-auto py-6 text-center text-xs text-slate-600">
              Nenhum defeito lançado no período.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EEF4FC] text-[#012499] border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-bold">Defeito</th>
                    <th className="px-3 py-2 font-bold text-right">Quantidade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {defectRanking.slice(0, 5).map((item) => {
                    const isSelected =
                      selectedDefectFilter?.toLowerCase() === item.defeito.toLowerCase();
                    return (
                      <tr
                        key={item.defeito}
                        onClick={() =>
                          setSelectedDefectFilter((prev) =>
                            prev === item.defeito ? null : item.defeito
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#EEF4FC] font-bold text-[#012499]'
                            : 'hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        <td className="px-3 py-2 font-medium truncate max-w-[160px]">
                          {item.defeito}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-900">
                          {item.count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Col 3: Clientes e Volume */}
        <section className="xl:col-span-2 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-[#0231cc] shrink-0" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Clientes e Volume
            </h3>
          </div>

          <div className="my-auto divide-y divide-slate-200">
            <div className="pb-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#0231cc] flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-600">Volume Devolvido</div>
                <div className="font-display text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {metrics.sumVolumeHl.toLocaleString('pt-BR')} Hl
                </div>
              </div>
            </div>

            <div className="pt-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] text-[#012499] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-600">
                  Clientes Não Atendidos
                </div>
                <div className="font-display text-xl font-extrabold text-slate-900 tabular-nums leading-tight mt-0.5">
                  {metrics.sumClientes}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Col 4: Detalhes das Ocorrências */}
        <section className="xl:col-span-4 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Detalhes das Ocorrências
              </h3>
            </div>
            {displayRecords.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setModalSearch('');
                  setAllRecordsModalOpen(true);
                }}
                className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer whitespace-nowrap"
              >
                Ver todos ({displayRecords.length}) →
              </button>
            )}
          </div>

          {displayRecords.length === 0 ? (
            <div className="my-auto py-5 text-center space-y-2.5">
              <p className="text-xs text-slate-600">
                Nenhuma ocorrência de socorro em rota registrada neste filtro.
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[#012499] text-xs font-bold cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Primeiro Socorro</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EEF4FC] text-[#012499] border-b border-slate-200">
                  <tr>
                    <th className="px-2.5 py-2 font-bold">Veículo</th>
                    <th className="px-2.5 py-2 font-bold">Motorista</th>
                    <th className="px-2.5 py-2 font-bold">Causa Raiz</th>
                    <th className="px-2.5 py-2 font-bold text-right">Tempo Total</th>
                    {!readOnly && <th className="px-2 py-2 font-bold text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayRecords.slice(0, 4).map((rec) => {
                    const totalMin = (rec.chegadaMinutos || 0) + (rec.atendimentoMinutos || 0);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span className="font-bold text-[#012499] tabular-nums">
                            {rec.plate}
                          </span>
                          {rec.fleetNumber && rec.fleetNumber !== 'N/A' && (
                            <span className="block text-[10px] text-slate-600 tabular-nums">
                              Frota {rec.fleetNumber}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-slate-800 max-w-[100px] truncate">
                          {rec.driverName}
                        </td>
                        <td className="px-2.5 py-2 text-slate-800 max-w-[115px] truncate">
                          {rec.causaRaiz}
                        </td>
                        <td className="px-2.5 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              totalMin <= SOCORRO_SLA_META_MINUTOS
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {formatMinutesAsDuration(totalMin)}
                          </span>
                        </td>
                        {!readOnly && (
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(rec)}
                                title="Editar ocorrência"
                                aria-label={`Editar ocorrência ${rec.plate}`}
                                className="p-1 rounded-md text-[#0231cc] hover:bg-[#EEF4FC] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteRecord(rec.id)}
                                title="Excluir ocorrência"
                                aria-label={`Excluir ocorrência ${rec.plate}`}
                                className="p-1 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Row 4: Insights e Ações Banner (Platform Dark Navy Gradient) */}
      <section
        aria-label="Insights e Ações"
        className="rounded-xl bg-gradient-to-r from-[#012499] via-[#0231cc] to-[#011D7A] text-white px-5 py-3.5 shadow-xs"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-5">
          <div className="flex items-center gap-2 shrink-0">
            <Lightbulb className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-display text-sm font-bold whitespace-nowrap">
              Insights e Ações
            </span>
          </div>

          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-2.5 lg:divide-x lg:divide-white/15">
            {insights.map((text, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 text-xs text-blue-50 ${
                  idx > 0 ? 'lg:pl-4' : ''
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span className="leading-snug">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Modal: Registrar / Editar Socorro em Rota */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="socorro-modal-title"
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#012499] via-[#0231cc] to-[#2455F5] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <LifeBuoy className="w-5 h-5 text-blue-200 shrink-0" />
                <div>
                  <h3 id="socorro-modal-title" className="font-display text-base font-bold">
                    {editingRecord
                      ? `Editar Socorro em Rota — ${editingRecord.plate}`
                      : 'Registrar Atendimento de Socorro em Rota'}
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    Vincule o veículo real da frota, tempos de atendimento, custos e impacto
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Veículo da Frota *
                  </label>
                  <select
                    value={formVehicleId}
                    onChange={(e) => handleVehicleChange(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  >
                    <option value="">Selecione um veículo...</option>
                    {sortedVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate}
                        {v.fleetNumber && v.fleetNumber !== 'N/A'
                          ? ` · Frota ${v.fleetNumber}`
                          : ''}{' '}
                        — {v.manufacturerModel || v.model}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Data da Ocorrência *
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Motorista *
                  </label>
                  <input
                    type="text"
                    list="socorro-motoristas-list"
                    value={formDriver}
                    onChange={(e) => setFormDriver(e.target.value)}
                    placeholder="Nome do motorista"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  />
                  <datalist id="socorro-motoristas-list">
                    {driverSuggestions.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Região / Operação *
                  </label>
                  <select
                    value={formRegion}
                    onChange={(e) => setFormRegion(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  >
                    {Array.from(new Set([...REGION_OPTIONS, ...availableRegions])).map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Categoria da Quebra *
                  </label>
                  <select
                    value={formCategoria}
                    onChange={(e) => setFormCategoria(e.target.value as SocorroCategoria)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  >
                    {SOCORRO_CATEGORIAS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Defeito / Motivo *
                  </label>
                  <input
                    type="text"
                    list="socorro-defeitos-list"
                    value={formDefeito}
                    onChange={(e) => setFormDefeito(e.target.value)}
                    placeholder="Ex.: Pane no Motor, Bateria, Pane Elétrica..."
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                  />
                  <datalist id="socorro-defeitos-list">
                    {SOCORRO_DEFEITOS_SUGERIDOS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Causa Raiz *
                </label>
                <input
                  type="text"
                  value={formCausaRaiz}
                  onChange={(e) => setFormCausaRaiz(e.target.value)}
                  placeholder="Ex.: Falha Mecânica, Desgaste na bateria, Chicote elétrico..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <div className="rounded-xl bg-[#F8FAFD] border border-slate-200 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#012499]">
                    Tempos de Atendimento (Meta SLA: 2h / 120 min)
                  </span>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      formLiveTotalMinutes <= SOCORRO_SLA_META_MINUTOS
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    Total: {formatMinutesAsDuration(formLiveTotalMinutes)} (
                    {formLiveTotalMinutes <= SOCORRO_SLA_META_MINUTOS
                      ? 'Dentro da meta'
                      : 'Acima da meta'}
                    )
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Chegada ao Local (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={formChegadaMin}
                      onChange={(e) => setFormChegadaMin(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Atendimento (min)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={formAtendimentoMin}
                      onChange={(e) => setFormAtendimentoMin(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Distância Total (km)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={formDistancia}
                      onChange={(e) => setFormDistancia(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Custo Total (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={formCusto}
                    onChange={(e) => setFormCusto(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Volume Devolvido (Hl)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={formVolumeHl}
                    onChange={(e) => setFormVolumeHl(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Clientes Não Atendidos
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={formClientesNaoAtendidos}
                    onChange={(e) => setFormClientesNaoAtendidos(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 bg-white tabular-nums focus:border-[#0231cc] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Observações do Atendimento
                </label>
                <textarea
                  rows={2}
                  value={formObservacoes}
                  onChange={(e) => setFormObservacoes(e.target.value)}
                  placeholder="Detalhes adicionais sobre o socorro em rota, peça aplicada ou encaminhamento..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] hover:brightness-110 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {saving
                    ? 'Salvando...'
                    : editingRecord
                      ? 'Salvar Alterações'
                      : 'Registrar Socorro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ver Todas as Ocorrências */}
      {allRecordsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="socorro-all-modal-title"
            className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#012499] via-[#0231cc] to-[#2455F5] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Eye className="w-5 h-5 text-blue-200 shrink-0" />
                <div>
                  <h3 id="socorro-all-modal-title" className="font-display text-base font-bold">
                    Ocorrências de Socorro em Rota ({modalFilteredRecords.length})
                  </h3>
                  <p className="text-[11px] text-blue-100">
                    Histórico completo filtrado com tempos, custos, distância e ações
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAllRecordsModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFD]">
              <div className="relative min-w-[240px] flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Buscar por placa, frota, motorista, defeito ou causa..."
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-[#0231cc] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar CSV</span>
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setAllRecordsModalOpen(false);
                      openCreateModal();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Registrar Socorro</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#012499] text-white sticky top-0">
                  <tr>
                    <th className="px-3.5 py-2.5 font-bold">Data</th>
                    <th className="px-3.5 py-2.5 font-bold">Veículo</th>
                    <th className="px-3.5 py-2.5 font-bold">Região</th>
                    <th className="px-3.5 py-2.5 font-bold">Motorista</th>
                    <th className="px-3.5 py-2.5 font-bold">Categoria</th>
                    <th className="px-3.5 py-2.5 font-bold">Defeito / Causa Raiz</th>
                    <th className="px-3.5 py-2.5 font-bold text-right">Tempo Total</th>
                    <th className="px-3.5 py-2.5 font-bold text-right">Custo</th>
                    <th className="px-3.5 py-2.5 font-bold text-right">Distância</th>
                    {!readOnly && <th className="px-3.5 py-2.5 font-bold text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {modalFilteredRecords.map((rec) => {
                    const totalMin = (rec.chegadaMinutos || 0) + (rec.atendimentoMinutos || 0);
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 tabular-nums whitespace-nowrap text-slate-800">
                          {formatBrDate(rec.occurredDate)}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span className="font-bold text-[#012499] tabular-nums">
                            {rec.plate}
                          </span>
                          {rec.fleetNumber && rec.fleetNumber !== 'N/A' && (
                            <span className="block text-[10px] text-slate-600 tabular-nums">
                              Frota {rec.fleetNumber}
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800 whitespace-nowrap">
                          {rec.region}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-800">{rec.driverName}</td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                              CATEGORY_COLORS[rec.categoria].badge
                            }`}
                          >
                            {rec.categoria}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{rec.defeito}</div>
                          {rec.causaRaiz && rec.causaRaiz !== rec.defeito && (
                            <div className="text-[11px] text-slate-600">{rec.causaRaiz}</div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap font-semibold">
                          <span
                            className={
                              totalMin <= SOCORRO_SLA_META_MINUTOS
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {formatMinutesAsDuration(totalMin)}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap font-semibold text-slate-900">
                          {formatCurrencyBrl(rec.custoTotal)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap text-slate-800">
                          {rec.distanciaKm.toLocaleString('pt-BR')} km
                        </td>
                        {!readOnly && (
                          <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setAllRecordsModalOpen(false);
                                  openEditModal(rec);
                                }}
                                title="Editar"
                                className="p-1.5 rounded-lg text-[#0231cc] hover:bg-[#EEF4FC] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteRecord(rec.id)}
                                title="Excluir"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
