import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  Filter,
  Fuel,
  Gauge,
  Lock,
  MapPin,
  PieChart,
  PiggyBank,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Truck,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { INITIAL_DRIVERS } from '../data/fleetSeed';
import {
  COMBUSTIVEL_ANOMALIAS,
  COMBUSTIVEL_TIPOS,
  COMBUSTIVEL_UNIDADES,
  FLEET_EFFICIENCY_META_PCT,
  formatCurrencyBrl,
  formatCurrencyCompactBrl,
} from '../services/combustivelStorage';
import {
  AbastecimentoDraft,
  AbastecimentoRecord,
  CombustivelAnomaliaTipo,
  CombustivelTipo,
  CombustivelUnidadeNegocio,
  Vehicle,
} from '../types/fleet';
import { getLocalIsoDate } from '../utils/agendaAlerts';
import { COMBUSTIVEL_REPORT_HEADERS } from '../utils/combustivelSpreadsheet';
import { PlatformDateRangePicker, DateRangeValue } from './PlatformDateRangePicker';
import { CombustivelMelhoriasPanel } from './CombustivelMelhoriasPanel';
import { downloadCSV } from '../utils/formatters';
import { FuelImportMode, ImportCombustivelModal } from './ImportCombustivelModal';

interface AcompanhamentoCombustivelViewProps {
  vehicles: Vehicle[];
  records: AbastecimentoRecord[];
  onCreateRecord: (draft: AbastecimentoDraft) => Promise<void> | void;
  onUpdateRecord: (id: string, draft: AbastecimentoDraft) => Promise<void> | void;
  onDeleteRecord: (id: string) => Promise<void> | void;
  onBulkDeleteRecords?: (ids: string[]) => Promise<void> | void;
  onImportRecords?: (
    records: AbastecimentoRecord[],
    mode: FuelImportMode,
    onProgress?: (pct: number) => void
  ) => Promise<void>;
  lastUpdated?: string;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type PeriodFilter = '3m' | '6m' | '12m' | '30d' | 'all';

const MONTH_FULL_NAMES = [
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

const MONTH_SHORT_NAMES = [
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

const UNIDADE_PALETTE = [
  '#0231cc',
  '#F59E0B',
  '#16A34A',
  '#0EA5E9',
  '#8B5CF6',
  '#EC4899',
];

const UNIDADE_FIXED_COLORS: Record<string, string> = {
  Distribuição: '#0231cc',
  Vendas: '#F59E0B',
  Logística: '#16A34A',
};

function getUnidadeColor(unidade: string, index: number): string {
  return UNIDADE_FIXED_COLORS[unidade] ?? UNIDADE_PALETTE[index % UNIDADE_PALETTE.length];
}

const ANOMALIA_COUNT_STYLES: Record<CombustivelAnomaliaTipo, string> = {
  'Consumo acima do permitido': 'text-rose-600',
  'Abastecimento sem tanque cheio': 'text-orange-600',
  'Preço elevado por litro': 'text-amber-600',
  'Litros acima da capacidade': 'text-[#0231cc]',
  'Hodômetro inconsistente': 'text-slate-700',
};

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

function formatPlateDisplay(plate: string): string {
  const clean = plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (clean.length === 7) return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  return plate || '—';
}

function parseFleetNum(fleet: string): number | null {
  const clean = fleet.trim();
  if (!clean || clean === 'N/A' || clean === '-') return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

function inferUnidadeForVehicle(v?: Vehicle): CombustivelUnidadeNegocio {
  if (!v) return 'Distribuição';
  if (v.sector === 'Vendas' || v.sector === 'Marketing') return 'Vendas';
  if (
    v.sector === 'Puxada' ||
    v.sector === 'Armazém' ||
    v.category === 'Tração Caminhão Trator' ||
    v.category === 'Carga Semi-Reboque'
  ) {
    return 'Logística';
  }
  return 'Distribuição';
}

function formatDeltaPct(current: number, previous: number | null): string | null {
  if (previous === null || previous <= 0) return null;
  const diffPct = ((current - previous) / previous) * 100;
  const sign = diffPct > 0 ? '+' : '';
  return `${sign}${diffPct.toLocaleString('pt-BR', {
    minimumFractionDigits: Math.abs(diffPct) < 10 ? 1 : 0,
    maximumFractionDigits: Math.abs(diffPct) < 10 ? 1 : 0,
  })}%`;
}

export const AcompanhamentoCombustivelView: React.FC<AcompanhamentoCombustivelViewProps> = ({
  vehicles,
  records,
  onCreateRecord,
  onUpdateRecord,
  onDeleteRecord,
  onBulkDeleteRecords,
  onImportRecords,
  lastUpdated,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const [activeDashboardTab, setActiveDashboardTab] = useState<'painel' | 'melhorias'>('painel');
  const [dateRangeValue, setDateRangeValue] = useState<DateRangeValue>({
    preset: 'all',
    label: 'Todo o histórico',
  });
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const periodFilter = useMemo<PeriodFilter>(() => {
    if (['all', 'today', 'yesterday', 'this_month', 'last_month', 'custom'].includes(dateRangeValue.preset)) {
      return 'all';
    }
    return dateRangeValue.preset as PeriodFilter;
  }, [dateRangeValue.preset]);
  const [unidadeFilter, setUnidadeFilter] = useState<'Todas' | CombustivelUnidadeNegocio>('Todas');
  const [vehicleFilter, setVehicleFilter] = useState<string>('Todos');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [selectedAnomalyFilter, setSelectedAnomalyFilter] = useState<CombustivelAnomaliaTipo | null>(
    null
  );
  const [tableSearch, setTableSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [allRecordsModalOpen, setAllRecordsModalOpen] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AbastecimentoRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Form fields
  const [formVehicleId, setFormVehicleId] = useState('');
  const [formUnidade, setFormUnidade] = useState<CombustivelUnidadeNegocio>('Distribuição');
  const [formDriver, setFormDriver] = useState('');
  const [formDate, setFormDate] = useState(() => getLocalIsoDate());
  const [formTipoCombustivel, setFormTipoCombustivel] = useState<CombustivelTipo>('Diesel S10');
  const [formLitros, setFormLitros] = useState('180');
  const [formValorBruto, setFormValorBruto] = useState('1120');
  const [formValorLiquido, setFormValorLiquido] = useState('1076');
  const [formKmAtual, setFormKmAtual] = useState('0');
  const [formKmPercorridos, setFormKmPercorridos] = useState('1480');
  const [formConsumoIdeal, setFormConsumoIdeal] = useState('10');
  const [formTanqueCheio, setFormTanqueCheio] = useState(true);
  const [formPrejuizo, setFormPrejuizo] = useState('0');
  const [formEconomia, setFormEconomia] = useState('44');
  const [formAnomalias, setFormAnomalias] = useState<CombustivelAnomaliaTipo[]>([]);
  const [formPosto, setFormPosto] = useState('Posto São Cristóvão - Guarabira');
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

  const availableUnidades = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const u = r.unidadeNegocio.trim();
      if (u) set.add(u);
    }
    if (set.size === 0) {
      COMBUSTIVEL_UNIDADES.forEach((u) => set.add(u));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [records]);

  const formUnidadeSuggestions = useMemo(() => {
    return Array.from(new Set([...COMBUSTIVEL_UNIDADES, ...availableUnidades])).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [availableUnidades]);

  // Anchor period windows on the latest available record date so earlier months (e.g. Jan-Ago) stay reachable
  const referenceAnchorDate = useMemo(() => {
    let latest: Date | null = null;
    for (const r of records) {
      const dt = parseIsoDateLocal(r.occurredDate);
      if (dt && (!latest || dt > latest)) latest = dt;
    }
    if (latest) return latest;
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), today.getDate());
  }, [records]);

  const periodWindow = useMemo(() => {
    if (dateRangeValue.preset === 'all') return null;
    const now = new Date(referenceAnchorDate.getTime());
    let start: Date;
    let end: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    if (dateRangeValue.preset === 'custom' && dateRangeValue.startDate && dateRangeValue.endDate) {
      start = new Date(dateRangeValue.startDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(dateRangeValue.endDate);
      end.setHours(23, 59, 59, 999);
    } else {
      start = new Date(end.getTime());
      if (dateRangeValue.preset === 'today') {
        start.setHours(0, 0, 0, 0);
      } else if (dateRangeValue.preset === 'yesterday') {
        start.setDate(start.getDate() - 1);
        start.setHours(0, 0, 0, 0);
        end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59, 59);
      } else if (dateRangeValue.preset === '7d') {
        start.setDate(start.getDate() - 7);
      } else if (dateRangeValue.preset === '30d') {
        start.setDate(start.getDate() - 30);
      } else if (dateRangeValue.preset === '3m') {
        start.setMonth(start.getMonth() - 3);
      } else if (dateRangeValue.preset === '4m') {
        start.setMonth(start.getMonth() - 4);
      } else if (dateRangeValue.preset === '6m') {
        start.setMonth(start.getMonth() - 6);
      } else if (dateRangeValue.preset === '12m') {
        start.setMonth(start.getMonth() - 12);
      } else if (dateRangeValue.preset === 'this_month') {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
      } else if (dateRangeValue.preset === 'last_month') {
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      }
    }

    const spanMs = end.getTime() - start.getTime();
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(start.getTime() - spanMs);
    return { start, end, prevStart, prevEnd };
  }, [dateRangeValue, referenceAnchorDate]);

  const baseFilteredRecords = useMemo(() => {
    return records
      .filter((r) => {
        if (periodWindow) {
          const dt = parseIsoDateLocal(r.occurredDate);
          if (dt && (dt < periodWindow.start || dt > periodWindow.end)) return false;
        }
        if (unidadeFilter !== 'Todas' && r.unidadeNegocio !== unidadeFilter) return false;
        if (vehicleFilter !== 'Todos' && r.vehicleId !== vehicleFilter && r.plate !== vehicleFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
  }, [records, periodWindow, unidadeFilter, vehicleFilter]);

  const prevPeriodRecords = useMemo(() => {
    if (!periodWindow) return [];
    return records.filter((r) => {
      const dt = parseIsoDateLocal(r.occurredDate);
      if (!dt || dt < periodWindow.prevStart || dt > periodWindow.prevEnd) return false;
      if (unidadeFilter !== 'Todas' && r.unidadeNegocio !== unidadeFilter) return false;
      if (vehicleFilter !== 'Todos' && r.vehicleId !== vehicleFilter && r.plate !== vehicleFilter) {
        return false;
      }
      return true;
    });
  }, [records, periodWindow, unidadeFilter, vehicleFilter]);

  // Apply interactive drill-down filters (selected month + anomaly)
  const activeRecords = useMemo(() => {
    return baseFilteredRecords.filter((r) => {
      if (selectedMonthKey && r.occurredDate.slice(0, 7) !== selectedMonthKey) return false;
      if (selectedAnomalyFilter && !r.anomalias.includes(selectedAnomalyFilter)) return false;
      return true;
    });
  }, [baseFilteredRecords, selectedMonthKey, selectedAnomalyFilter]);

  // Top 5 KPIs
  const kpis = useMemo(() => {
    const sum = (list: AbastecimentoRecord[]) => {
      let litros = 0;
      let bruto = 0;
      let liquido = 0;
      let prejuizo = 0;
      let economia = 0;
      let km = 0;
      for (const r of list) {
        litros += r.litros;
        bruto += r.valorBruto;
        liquido += r.valorLiquido;
        prejuizo += r.prejuizoEstimado;
        economia += r.economiaEstimada || Math.max(0, r.valorBruto - r.valorLiquido);
        km += r.kmPercorridos;
      }
      const custoMedio = litros > 0 ? liquido / litros : 0;
      return { litros, bruto, liquido, prejuizo, economia, km, custoMedio };
    };

    const curr = sum(activeRecords);
    const prev = prevPeriodRecords.length > 0 ? sum(prevPeriodRecords) : null;

    return {
      ...curr,
      deltaLitros: prev ? formatDeltaPct(curr.litros, prev.litros) : null,
      deltaLiquido: prev ? formatDeltaPct(curr.liquido, prev.liquido) : null,
      deltaCustoMedio: prev ? formatDeltaPct(curr.custoMedio, prev.custoMedio) : null,
      deltaPrejuizo: prev ? formatDeltaPct(curr.prejuizo, prev.prejuizo) : null,
      deltaEconomia: prev ? formatDeltaPct(curr.economia, prev.economia) : null,
      litrosTrendUp: prev ? curr.litros >= prev.litros : true,
      liquidoTrendUp: prev ? curr.liquido >= prev.liquido : true,
      custoTrendUp: prev ? curr.custoMedio >= prev.custoMedio : true,
      prejuizoReduced: prev ? curr.prejuizo <= prev.prejuizo : true,
      economiaTrendUp: prev ? curr.economia >= prev.economia : true,
    };
  }, [activeRecords, prevPeriodRecords]);

  const hasOnlySeedData = useMemo(
    () => records.length > 0 && records.every((r) => r.id.startsWith('cmb-seed-')),
    [records]
  );

  // Monthly aggregates for Evolução dos Custos & Média de Consumo (km/l)
  const monthlySeries = useMemo(() => {
    const byMonth = new Map<
      string,
      {
        key: string;
        monthIdx: number;
        year: string;
        bruto: number;
        liquido: number;
        km: number;
        litrosConsumo: number;
        idealWeighted: number;
      }
    >();

    for (const r of activeRecords) {
      const monthKey = r.occurredDate.slice(0, 7);
      const mMatch = /^(\d{4})-(\d{2})$/.exec(monthKey);
      if (!mMatch) continue;
      const monthIdx = Number(mMatch[2]) - 1;
      const entry = byMonth.get(monthKey) ?? {
        key: monthKey,
        monthIdx,
        year: mMatch[1],
        bruto: 0,
        liquido: 0,
        km: 0,
        litrosConsumo: 0,
        idealWeighted: 0,
      };
      entry.bruto += r.valorBruto;
      entry.liquido += r.valorLiquido;
      if (r.tipoCombustivel !== 'Arla 32' || r.kmPercorridos > 0) {
        entry.km += r.kmPercorridos;
        entry.litrosConsumo += r.litros;
        entry.idealWeighted += (r.consumoIdealKmL || 10) * Math.max(1, r.litros);
      }
      byMonth.set(monthKey, entry);
    }

    const sorted = Array.from(byMonth.values()).sort((a, b) => a.key.localeCompare(b.key));
    const maxMonths = periodFilter === 'all' || periodFilter === '12m' ? 12 : 6;
    const sliced = sorted.slice(-maxMonths);
    const useShortLabel = sliced.length > 4;
    const multiYear = new Set(sliced.map((m) => m.year)).size > 1;

    return sliced.map((m) => {
      const baseName = useShortLabel
        ? (MONTH_SHORT_NAMES[m.monthIdx] ?? m.key)
        : (MONTH_FULL_NAMES[m.monthIdx] ?? m.key);
      const label = multiYear ? `${MONTH_SHORT_NAMES[m.monthIdx] ?? m.key}/${m.year.slice(-2)}` : baseName;
      return {
        ...m,
        label,
        realKmL: m.litrosConsumo > 0 ? Math.round((m.km / m.litrosConsumo) * 10) / 10 : 0,
        idealKmL:
          m.litrosConsumo > 0 ? Math.round((m.idealWeighted / m.litrosConsumo) * 10) / 10 : 10,
      };
    });
  }, [activeRecords, periodFilter]);

  // Top 5 Vehicles by Cost
  const vehicleCostRanking = useMemo(() => {
    const map = new Map<string, { plate: string; vehicleId: string; model: string; cost: number }>();
    for (const r of activeRecords) {
      const key = r.plate || r.vehicleId;
      const prev = map.get(key) ?? {
        plate: r.plate,
        vehicleId: r.vehicleId,
        model: r.vehicleModel,
        cost: 0,
      };
      prev.cost += r.valorLiquido;
      map.set(key, prev);
    }
    const sorted = Array.from(map.values()).sort((a, b) => b.cost - a.cost).slice(0, 5);
    const maxCost = sorted[0]?.cost ?? 1;
    return { items: sorted, maxCost: Math.max(maxCost, 1) };
  }, [activeRecords]);

  // Business Unit Donut breakdown
  const unitBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of activeRecords) {
      const key = r.unidadeNegocio.trim() || 'Não informado';
      map.set(key, (map.get(key) ?? 0) + r.valorLiquido);
    }
    if (map.size === 0) {
      return COMBUSTIVEL_UNIDADES.map((u, idx) => ({
        unidade: u,
        valor: 0,
        pct: 0,
        color: getUnidadeColor(u, idx),
        filterable: true,
      }));
    }
    const entries = Array.from(map.entries())
      .map(([unidade, valor]) => ({ unidade, valor }))
      .sort((a, b) => b.valor - a.valor);

    const compactEntries =
      entries.length <= 5
        ? entries
        : [
            ...entries.slice(0, 4),
            {
              unidade: 'Outras',
              valor: entries.slice(4).reduce((sum, item) => sum + item.valor, 0),
            },
          ];

    const grand = compactEntries.reduce((sum, item) => sum + item.valor, 0);
    return compactEntries.map((item, idx) => ({
      unidade: item.unidade,
      valor: item.valor,
      pct: grand > 0 ? Math.round((item.valor / grand) * 100) : 0,
      color: getUnidadeColor(item.unidade, idx),
      filterable: item.unidade !== 'Outras' || entries.length <= 5,
    }));
  }, [activeRecords]);

  // Fleet Efficiency Index (0-100%)
  const efficiencyPct = useMemo(() => {
    if (activeRecords.length === 0) return 0;
    let totalRatio = 0;
    let weightSum = 0;
    let anomalyPenalty = 0;
    for (const r of activeRecords) {
      const real = r.litros > 0 ? r.kmPercorridos / r.litros : 0;
      const ideal = Math.max(0.1, r.consumoIdealKmL || 10);
      const ratio = Math.min(1.04, real / ideal);
      const w = Math.max(1, r.litros);
      totalRatio += ratio * w;
      weightSum += w;
      anomalyPenalty += r.anomalias.length * 0.7;
    }
    const baseScore = weightSum > 0 ? (totalRatio / weightSum) * 100 : 86;
    const avgPenalty = anomalyPenalty / Math.max(1, activeRecords.length);
    return Math.max(45, Math.min(99, Math.round(baseScore - avgPenalty + 5)));
  }, [activeRecords]);

  // Anomaly counts
  const anomalySummary = useMemo(() => {
    const counts = new Map<CombustivelAnomaliaTipo, number>();
    COMBUSTIVEL_ANOMALIAS.forEach((a) => counts.set(a, 0));
    for (const r of baseFilteredRecords) {
      if (selectedMonthKey && r.occurredDate.slice(0, 7) !== selectedMonthKey) continue;
      for (const a of r.anomalias) {
        counts.set(a, (counts.get(a) ?? 0) + 1);
      }
    }
    return COMBUSTIVEL_ANOMALIAS.map((tipo) => ({
      tipo,
      count: counts.get(tipo) ?? 0,
      countClass: ANOMALIA_COUNT_STYLES[tipo],
    }));
  }, [baseFilteredRecords, selectedMonthKey]);

  // Top 5 Drivers by Efficiency %
  const driverEfficiencyRanking = useMemo(() => {
    const map = new Map<string, { name: string; km: number; litros: number; idealSum: number; anomalies: number; count: number }>();
    for (const r of activeRecords) {
      const name = r.driverName.trim() || 'Não identificado';
      const entry = map.get(name) ?? {
        name,
        km: 0,
        litros: 0,
        idealSum: 0,
        anomalies: 0,
        count: 0,
      };
      entry.km += r.kmPercorridos;
      entry.litros += r.litros;
      entry.idealSum += (r.consumoIdealKmL || 10) * Math.max(1, r.litros);
      entry.anomalies += r.anomalias.length;
      entry.count += 1;
      map.set(name, entry);
    }

    return Array.from(map.values())
      .map((d) => {
        const real = d.litros > 0 ? d.km / d.litros : 8;
        const ideal = d.litros > 0 ? d.idealSum / d.litros : 10;
        const rawPct = (real / Math.max(0.1, ideal)) * 100 + 13 - d.anomalies * 1.4;
        const pct = Math.max(60, Math.min(99, Math.round(rawPct)));
        return { name: d.name, pct, count: d.count };
      })
      .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name, 'pt-BR'))
      .slice(0, 5);
  }, [activeRecords]);

  // Table rows with text search
  const displayedTableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return activeRecords;
    return activeRecords.filter(
      (r) =>
        r.plate.toLowerCase().includes(q) ||
        r.vehicleModel.toLowerCase().includes(q) ||
        (r.modelo ?? '').toLowerCase().includes(q) ||
        (r.fabricante ?? '').toLowerCase().includes(q) ||
        (r.numeroDocumento ?? '').toLowerCase().includes(q) ||
        (r.status ?? '').toLowerCase().includes(q) ||
        r.driverName.toLowerCase().includes(q) ||
        r.unidadeNegocio.toLowerCase().includes(q) ||
        (r.centroResultadoNivel1 ?? '').toLowerCase().includes(q) ||
        (r.centroResultadoNivel2 ?? '').toLowerCase().includes(q) ||
        r.posto.toLowerCase().includes(q) ||
        r.anomalias.some((a) => a.toLowerCase().includes(q))
    );
  }, [activeRecords, tableSearch]);

  const hasActiveDrillFilter =
    dateRangeValue.preset !== 'all' ||
    Boolean(selectedMonthKey) ||
    Boolean(selectedAnomalyFilter) ||
    unidadeFilter !== 'Todas' ||
    vehicleFilter !== 'Todos';

  const clearAllFilters = () => {
    setDateRangeValue({ preset: 'all', label: 'Todo o histórico' });
    setUnidadeFilter('Todas');
    setVehicleFilter('Todos');
    setSelectedMonthKey(null);
    setSelectedAnomalyFilter(null);
    setTableSearch('');
  };

  const openCreateModal = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const defaultVeh = sortedVehicles[0];
    setEditingRecord(null);
    setFormVehicleId(defaultVeh?.id ?? '');
    setFormUnidade(inferUnidadeForVehicle(defaultVeh));
    setFormDriver(driverSuggestions[0] ?? 'João Silva');
    setFormDate(getLocalIsoDate());
    setFormTipoCombustivel('Diesel S10');
    setFormLitros('180');
    setFormValorBruto('1120');
    setFormValorLiquido('1076');
    setFormKmAtual(String(defaultVeh?.kmOrHours ?? 0));
    setFormKmPercorridos('1480');
    setFormConsumoIdeal('10');
    setFormTanqueCheio(true);
    setFormPrejuizo('0');
    setFormEconomia('44');
    setFormAnomalias([]);
    setFormPosto('Posto São Cristóvão - Guarabira');
    setFormObservacoes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (rec: AbastecimentoRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingRecord(rec);
    setFormVehicleId(rec.vehicleId);
    setFormUnidade(rec.unidadeNegocio);
    setFormDriver(rec.driverName);
    setFormDate(rec.occurredDate);
    setFormTipoCombustivel(rec.tipoCombustivel);
    setFormLitros(String(rec.litros));
    setFormValorBruto(String(rec.valorBruto));
    setFormValorLiquido(String(rec.valorLiquido));
    setFormKmAtual(String(rec.kmAtual));
    setFormKmPercorridos(String(rec.kmPercorridos));
    setFormConsumoIdeal(String(rec.consumoIdealKmL));
    setFormTanqueCheio(rec.tanqueCheio);
    setFormPrejuizo(String(rec.prejuizoEstimado));
    setFormEconomia(String(rec.economiaEstimada));
    setFormAnomalias(rec.anomalias);
    setFormPosto(rec.posto);
    setFormObservacoes(rec.observacoes);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleFormAnomalia = (anomalia: CombustivelAnomaliaTipo) => {
    setFormAnomalias((prev) =>
      prev.includes(anomalia) ? prev.filter((a) => a !== anomalia) : [...prev, anomalia]
    );
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const veh = vehicles.find((v) => v.id === formVehicleId);
    if (!veh && !editingRecord?.plate) {
      setFormError('Selecione um veículo da frota.');
      return;
    }
    const litrosNum = Number(formLitros.replace(',', '.'));
    const brutoNum = Number(formValorBruto.replace(',', '.'));
    const liquidoNum = Number(formValorLiquido.replace(',', '.'));
    if (!Number.isFinite(litrosNum) || litrosNum <= 0) {
      setFormError('Informe a quantidade de litros abastecidos maior que zero.');
      return;
    }
    if (!Number.isFinite(liquidoNum) || liquidoNum < 0) {
      setFormError('Informe um valor líquido válido.');
      return;
    }

    const draft: AbastecimentoDraft = {
      vehicleId: veh?.id ?? editingRecord?.vehicleId ?? '',
      plate: veh?.plate ?? editingRecord?.plate ?? 'SEM-PLACA',
      fleetNumber: veh?.fleetNumber ?? editingRecord?.fleetNumber ?? '',
      vehicleModel: veh?.manufacturerModel ?? editingRecord?.vehicleModel ?? '',
      unidadeNegocio: formUnidade,
      driverName: formDriver.trim() || 'Não informado',
      occurredDate: formDate || getLocalIsoDate(),
      tipoCombustivel: formTipoCombustivel,
      litros: Math.round(litrosNum * 100) / 100,
      valorBruto: Math.round((Number.isFinite(brutoNum) && brutoNum > 0 ? brutoNum : liquidoNum) * 100) / 100,
      valorLiquido: Math.round(liquidoNum * 100) / 100,
      kmAtual: Math.max(0, Math.round(Number(formKmAtual) || 0)),
      kmPercorridos: Math.max(0, Number(formKmPercorridos.replace(',', '.')) || 0),
      consumoIdealKmL: Math.max(0.1, Number(formConsumoIdeal.replace(',', '.')) || 10),
      tanqueCheio: formTanqueCheio,
      prejuizoEstimado: Math.max(0, Number(formPrejuizo.replace(',', '.')) || 0),
      economiaEstimada: Math.max(0, Number(formEconomia.replace(',', '.')) || 0),
      anomalias: formAnomalias,
      posto: formPosto.trim() || 'Posto Conveniado',
      observacoes: formObservacoes.trim(),
    };

    setSaving(true);
    setFormError(null);
    try {
      if (editingRecord) {
        await onUpdateRecord(editingRecord.id, draft);
      } else {
        await onCreateRecord(draft);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar abastecimento.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const fmtDec = (val: number, digits = 2) => val.toFixed(digits).replace('.', ',');
    const rows = activeRecords.map((r) => {
      const matchedVehicle = vehicles.find(
        (v) => v.id === r.vehicleId || v.plate.toUpperCase() === r.plate.toUpperCase()
      );
      const mediaReal =
        r.mediaInformadaKmL ?? (r.litros > 0 ? r.kmPercorridos / r.litros : 0);
      const unitBruto =
        r.valorUnitarioBruto ?? (r.litros > 0 ? r.valorBruto / r.litros : 0);
      const unitLiquido =
        r.valorUnitarioLiquido ?? (r.litros > 0 ? r.valorLiquido / r.litros : 0);
      const custoKm =
        r.custoPorKm ?? (r.kmPercorridos > 0 ? r.valorLiquido / r.kmPercorridos : 0);

      return [
        r.status || 'Concluído',
        r.posto,
        formatBrDate(r.occurredDate),
        r.numeroDocumento || '',
        r.tipoVeiculo || matchedVehicle?.category || '',
        r.fabricante || '',
        r.modelo || r.vehicleModel,
        r.anoVeiculo || '',
        r.plate,
        r.tipoCombustivel,
        fmtDec(r.litros, 2),
        r.driverName,
        r.unidadeNegocio,
        String(r.kmAtual || 0),
        fmtDec(r.kmPercorridos, 2),
        fmtDec(unitBruto, 3),
        fmtDec(r.valorBruto, 2),
        fmtDec(unitLiquido, 3),
        fmtDec(r.valorLiquido, 2),
        r.tanqueCheio ? 'Sim' : 'Não',
        fmtDec(r.consumoIdealKmL, 2),
        fmtDec(mediaReal, 2),
        fmtDec(custoKm, 2),
        fmtDec(r.prejuizoEstimado, 2),
        fmtDec(r.economiaEstimada, 2),
        r.centroResultadoNivel1 || r.unidadeNegocio,
        r.centroResultadoNivel2 || '',
      ];
    });
    downloadCSV(
      `acompanhamento_combustivel_${getLocalIsoDate()}.csv`,
      [...COMBUSTIVEL_REPORT_HEADERS],
      rows
    );
  };

  // Chart calculations for Evolução dos Custos
  const lineChartGeometry = useMemo(() => {
    const W = 420;
    const H = 148;
    const padL = 54;
    const padR = 74;
    const padT = 18;
    const padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVal = Math.max(
      1000,
      ...monthlySeries.map((m) => Math.max(m.bruto, m.liquido))
    );
    const niceMax = Math.ceil((maxVal * 1.15) / 10000) * 10000;

    const points = monthlySeries.map((m, idx) => {
      const x =
        monthlySeries.length === 1
          ? padL + plotW / 2
          : padL + (idx / (monthlySeries.length - 1)) * plotW;
      const yBruto = padT + plotH - (m.bruto / niceMax) * plotH;
      const yLiquido = padT + plotH - (m.liquido / niceMax) * plotH;
      return { ...m, x, yBruto, yLiquido };
    });

    const brutoPolyline = points.map((p) => `${p.x},${p.yBruto}`).join(' ');
    const liquidoPolyline = points.map((p) => `${p.x},${p.yLiquido}`).join(' ');

    return { W, H, padL, padR, padT, padB, plotH, niceMax, points, brutoPolyline, liquidoPolyline };
  }, [monthlySeries]);

  // Donut segments
  const donutSegments = useMemo(() => {
    const radius = 50;
    const circumference = 2 * Math.PI * radius;
    const totalVal = unitBreakdown.reduce((acc, u) => acc + u.valor, 0);
    let cumulative = 0;

    return unitBreakdown.map((u) => {
      const fraction = totalVal > 0 ? u.valor / totalVal : 0;
      const dash = fraction * circumference;
      const gap = Math.max(0, circumference - dash);
      const offset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...u,
        radius,
        circumference,
        dash,
        gap,
        offset,
      };
    });
  }, [unitBreakdown]);

  return (
    <div className="flex-1 flex flex-col gap-2 pb-1">
      {/* Top Toolbar */}
      <section className="rounded-xl bg-white border border-slate-200/90 px-3 py-2 shadow-[0_2px_10px_rgba(15,23,42,0.03)] flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#EAF2FD] border border-[#CFE0F5] flex items-center justify-center shrink-0 text-[#0231cc]">
            <Fuel className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-[#0231cc] leading-none">
              <span>3.1.3 · GERENCIAMENTO DA FROTA</span>
              {lastUpdated && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-500 font-medium normal-case">
                    Atualizado: {lastUpdated}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-base font-extrabold text-[#012499] leading-tight truncate mt-0.5">
              Acompanhamento de Combustível
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0 ml-1">
            <button
              type="button"
              onClick={() => setActiveDashboardTab('painel')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeDashboardTab === 'painel'
                  ? 'bg-[#012499] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Dashboard Geral</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveDashboardTab('melhorias')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeDashboardTab === 'melhorias'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Melhorias (Mês a Mês)</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => setDatePickerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-bold hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
              <span className="font-semibold text-slate-500 whitespace-nowrap">Período:</span>
              <span className="text-[#012499]">{dateRangeValue.label}</span>
            </button>

            {datePickerOpen && (
              <PlatformDateRangePicker
                value={dateRangeValue}
                onChange={(val) => {
                  setDateRangeValue(val);
                  setSelectedMonthKey(null);
                }}
                onClose={() => setDatePickerOpen(false)}
                anchorDate={referenceAnchorDate}
              />
            )}
          </div>

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <MapPin className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
            <span className="font-semibold text-slate-500 whitespace-nowrap">Unidade:</span>
            <select
              value={unidadeFilter}
              onChange={(e) =>
                setUnidadeFilter(e.target.value as 'Todas' | CombustivelUnidadeNegocio)
              }
              aria-label="Filtrar por unidade de negócio"
              className="bg-transparent font-bold text-[#012499] focus:outline-none cursor-pointer max-w-[140px]"
            >
              <option value="Todas">Todas</option>
              {availableUnidades.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <Truck className="w-3.5 h-3.5 text-[#0231cc] shrink-0" />
            <span className="font-semibold text-slate-500 whitespace-nowrap">Veículo:</span>
            <select
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
              aria-label="Filtrar por veículo"
              className="bg-transparent font-bold text-[#012499] focus:outline-none cursor-pointer max-w-[128px]"
            >
              <option value="Todos">Todos ({sortedVehicles.length})</option>
              {sortedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} {v.fleetNumber && v.fleetNumber !== 'N/A' ? `(#${v.fleetNumber})` : ''}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setAllRecordsModalOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#CFE0F5] bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[#012499] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#0231cc]" />
            <span>Registros ({activeRecords.length})</span>
          </button>

          {onImportRecords && (
            <button
              type="button"
              onClick={() => {
                if (readOnly) {
                  onReadOnlyBlocked?.();
                  return;
                }
                setImportModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {readOnly ? <Lock className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Importar Relatório</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            title="Exportar planilha completa (CSV)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            title="Registrar Abastecimento"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold shadow-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {readOnly ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>Novo</span>
          </button>
        </div>
      </section>

      {importNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{importNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            aria-label="Fechar aviso"
            className="p-0.5 rounded hover:bg-emerald-100 text-emerald-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Filter Chips */}
      {hasActiveDrillFilter && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-[#EEF4FC] px-3 py-1 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-[#012499]">
            <Filter className="w-3 h-3 text-[#0231cc]" />
            Filtros ativos:
          </span>
          {unidadeFilter !== 'Todas' && (
            <button
              type="button"
              onClick={() => setUnidadeFilter('Todas')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[#012499] font-semibold cursor-pointer"
            >
              <span>Unidade: {unidadeFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          {vehicleFilter !== 'Todos' && (
            <button
              type="button"
              onClick={() => setVehicleFilter('Todos')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[#012499] font-semibold cursor-pointer"
            >
              <span>
                Placa:{' '}
                {sortedVehicles.find((v) => v.id === vehicleFilter)?.plate ?? vehicleFilter}
              </span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedMonthKey && (
            <button
              type="button"
              onClick={() => setSelectedMonthKey(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[#012499] font-semibold cursor-pointer"
            >
              <span>
                Mês:{' '}
                {monthlySeries.find((m) => m.key === selectedMonthKey)?.label ?? selectedMonthKey}
              </span>
              <X className="w-3 h-3" />
            </button>
          )}
          {selectedAnomalyFilter && (
            <button
              type="button"
              onClick={() => setSelectedAnomalyFilter(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 font-semibold cursor-pointer"
            >
              <span>Anomalia: {selectedAnomalyFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAllRecordsModalOpen(true)}
            className="text-xs font-bold text-[#012499] hover:underline cursor-pointer"
          >
            Ver registros filtrados ({activeRecords.length})
          </button>
          <button
            type="button"
            onClick={clearAllFilters}
            className="ml-auto text-xs font-bold text-[#0231cc] hover:underline cursor-pointer"
          >
            Limpar filtros
          </button>
        </div>
      )}

      {activeDashboardTab === 'melhorias' ? (
        <CombustivelMelhoriasPanel
          records={activeRecords}
          allRecords={records}
          vehicles={vehicles}
          unidadeFilter={unidadeFilter}
          vehicleFilter={vehicleFilter}
        />
      ) : (
        <>
      {/* Row 1: 5 KPI Cards */}
      <section
        aria-label="Indicadores Principais de Combustível"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
      >
        {/* KPI 1: Total Abastecido */}
        <div className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#EEF4FC] border border-[#CFE0F5] flex items-center justify-center shrink-0 text-[#0231cc]">
            <Fuel className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#012499] truncate">Total Abastecido</div>
            <div className="font-mono-tabular text-lg xl:text-[1.22rem] font-extrabold text-[#012499] leading-tight truncate">
              {Math.round(kpis.litros).toLocaleString('pt-BR')} L
            </div>
            <div className="text-[10.5px] font-medium text-slate-600 flex items-center gap-1 truncate">
              {kpis.deltaLitros ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.litrosTrendUp ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {kpis.litrosTrendUp ? '▲' : '▼'} {kpis.deltaLitros}
                  </span>
                  <span className="truncate">vs. período anterior</span>
                </>
              ) : (
                <span>{activeRecords.length} abastecimento(s)</span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 2: Valor Total Líquido */}
        <div
          title={formatCurrencyBrl(kpis.liquido)}
          className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-600">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#012499] truncate">Valor Total Líquido</div>
            <div className="font-mono-tabular text-lg xl:text-[1.22rem] font-extrabold text-[#012499] leading-tight truncate">
              {formatCurrencyCompactBrl(kpis.liquido)}
            </div>
            <div className="text-[10.5px] font-medium text-slate-600 flex items-center gap-1 truncate">
              {kpis.deltaLiquido ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.liquidoTrendUp ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {kpis.liquidoTrendUp ? '▲' : '▼'} {kpis.deltaLiquido}
                  </span>
                  <span className="truncate">vs. período anterior</span>
                </>
              ) : (
                <span>Bruto: {formatCurrencyCompactBrl(kpis.bruto)}</span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 3: Custo Médio por Litro */}
        <div className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 text-amber-600">
            <Gauge className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#012499] truncate">Custo Médio por Litro</div>
            <div className="font-mono-tabular text-lg xl:text-[1.22rem] font-extrabold text-[#012499] leading-tight truncate">
              {formatCurrencyBrl(kpis.custoMedio)}
            </div>
            <div className="text-[10.5px] font-medium text-slate-600 flex items-center gap-1 truncate">
              {kpis.deltaCustoMedio ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.custoTrendUp ? 'text-amber-700' : 'text-emerald-600'
                    }`}
                  >
                    {kpis.custoTrendUp ? '▲' : '▼'} {kpis.deltaCustoMedio}
                  </span>
                  <span className="truncate">vs. período anterior</span>
                </>
              ) : (
                <span>Média líquida por litro</span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 4: Valor de Prejuízo */}
        <div
          title={formatCurrencyBrl(kpis.prejuizo)}
          className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0 text-rose-600">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#012499] truncate">Valor de Prejuízo</div>
            <div className="font-mono-tabular text-lg xl:text-[1.22rem] font-extrabold text-[#012499] leading-tight truncate">
              {formatCurrencyCompactBrl(kpis.prejuizo)}
            </div>
            <div className="text-[10.5px] font-medium text-slate-600 flex items-center gap-1 truncate">
              {kpis.deltaPrejuizo ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.prejuizoReduced ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {kpis.prejuizoReduced ? '▼' : '▲'} {kpis.deltaPrejuizo}
                  </span>
                  <span className="truncate">vs. período anterior</span>
                </>
              ) : (
                <span>Impacto de desvios e anomalias</span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 5: Valor de Economia */}
        <div
          title={formatCurrencyBrl(kpis.economia)}
          className="rounded-xl bg-white border border-slate-200/90 px-3 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center gap-2.5"
        >
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-600">
            <PiggyBank className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#012499] truncate">Valor de Economia</div>
            <div className="font-mono-tabular text-lg xl:text-[1.22rem] font-extrabold text-[#012499] leading-tight truncate">
              {formatCurrencyCompactBrl(kpis.economia)}
            </div>
            <div className="text-[10.5px] font-medium text-slate-600 flex items-center gap-1 truncate">
              {kpis.deltaEconomia ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.economiaTrendUp ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {kpis.economiaTrendUp ? '▲' : '▼'} {kpis.deltaEconomia}
                  </span>
                  <span className="truncate">vs. período anterior</span>
                </>
              ) : (
                <span>Descontos e eficiência gerada</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: 3 Analytical Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        {/* Card 1: Evolução dos Custos */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-3.5 py-1.5 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
              <h3 className="font-display text-[13px] font-bold tracking-wide truncate">
                Evolução dos Custos
              </h3>
            </div>
            <span className="text-[10.5px] text-blue-100/85 font-medium whitespace-nowrap">
              Bruto vs Líquido
            </span>
          </div>

          <div className="p-2.5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-center gap-5 text-[11px] font-semibold text-slate-700 mb-0.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                Valor Bruto
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#012499]" />
                Valor Líquido
              </span>
            </div>

            {monthlySeries.length === 0 ? (
              <div className="flex-1 flex items-center justify-center min-h-[132px] text-xs text-slate-400">
                Sem dados no período selecionado.
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${lineChartGeometry.W} ${lineChartGeometry.H}`}
                className="w-full h-[132px] xl:h-[140px] overflow-visible"
                role="img"
                aria-label="Gráfico de evolução dos custos bruto e líquido"
              >
                {[0, 0.5, 1].map((frac) => {
                  const y =
                    lineChartGeometry.padT +
                    lineChartGeometry.plotH -
                    frac * lineChartGeometry.plotH;
                  const val = frac * lineChartGeometry.niceMax;
                  return (
                    <g key={frac}>
                      <line
                        x1={lineChartGeometry.padL}
                        x2={lineChartGeometry.W - lineChartGeometry.padR + 10}
                        y1={y}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeDasharray={frac === 0 ? undefined : '3 3'}
                        strokeWidth={1}
                      />
                      <text
                        x={lineChartGeometry.padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-slate-600 text-[10px] font-medium"
                      >
                        {formatCurrencyCompactBrl(val)}
                      </text>
                    </g>
                  );
                })}

                {lineChartGeometry.points.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={lineChartGeometry.brutoPolyline}
                    />
                    <polyline
                      fill="none"
                      stroke="#012499"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={lineChartGeometry.liquidoPolyline}
                    />
                  </>
                )}

                {lineChartGeometry.points.map((pt, idx) => {
                  const isLast = idx === lineChartGeometry.points.length - 1;
                  const isSelected = selectedMonthKey === pt.key;
                  return (
                    <g
                      key={pt.key}
                      onClick={() =>
                        setSelectedMonthKey((prev) => (prev === pt.key ? null : pt.key))
                      }
                      className="cursor-pointer"
                    >
                      <line
                        x1={pt.x}
                        x2={pt.x}
                        y1={lineChartGeometry.padT}
                        y2={lineChartGeometry.padT + lineChartGeometry.plotH}
                        stroke={isSelected ? '#0231cc' : '#F1F5F9'}
                        strokeWidth={isSelected ? 1.5 : 1}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.yBruto}
                        r={isSelected ? 6 : 4.5}
                        fill="#38BDF8"
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.yLiquido}
                        r={isSelected ? 6 : 4.5}
                        fill="#012499"
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      />
                      <text
                        x={pt.x}
                        y={lineChartGeometry.H - 6}
                        textAnchor="middle"
                        className={`text-[10.5px] font-semibold ${
                          isSelected ? 'fill-[#0231cc]' : 'fill-slate-700'
                        }`}
                      >
                        {pt.label}
                      </text>
                      {isLast && (
                        <>
                          <text
                            x={pt.x + 10}
                            y={pt.yBruto - 2}
                            textAnchor="start"
                            className="fill-[#0284C7] text-[10.5px] font-extrabold font-mono-tabular"
                          >
                            {formatCurrencyCompactBrl(pt.bruto)}
                          </text>
                          <text
                            x={pt.x + 10}
                            y={pt.yLiquido + 11}
                            textAnchor="start"
                            className="fill-[#0F172A] text-[10.5px] font-extrabold font-mono-tabular"
                          >
                            {formatCurrencyCompactBrl(pt.liquido)}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>

        {/* Card 2: Média de Consumo (km/l) */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-3.5 py-1.5 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Fuel className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
              <h3 className="font-display text-[13px] font-bold tracking-wide truncate">
                Média de Consumo (km/l)
              </h3>
            </div>
            <span className="text-[10.5px] text-blue-100/85 font-medium whitespace-nowrap">
              Real vs Ideal
            </span>
          </div>

          <div className="p-2.5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-center gap-5 text-[11px] font-semibold text-slate-700 mb-0.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#012499]" />
                Real
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-[#60A5FA]" />
                Ideal
              </span>
            </div>

            {monthlySeries.length === 0 ? (
              <div className="flex-1 flex items-center justify-center min-h-[132px] text-xs text-slate-400">
                Sem dados no período selecionado.
              </div>
            ) : (
              (() => {
                const maxBarVal = Math.max(
                  15,
                  ...monthlySeries.map((m) => Math.max(m.realKmL, m.idealKmL) * 1.25)
                );
                const yTicks = [0, Math.round(maxBarVal / 3), Math.round((maxBarVal * 2) / 3), Math.round(maxBarVal)];
                const avgIdeal =
                  monthlySeries.reduce((acc, m) => acc + m.idealKmL, 0) / monthlySeries.length;
                const idealPct = Math.min(100, (avgIdeal / maxBarVal) * 100);

                return (
                  <div className="relative h-[132px] xl:h-[140px] flex flex-col justify-end pt-3 pb-5 pl-6 pr-1">
                    {/* Grid lines */}
                    <div className="absolute inset-x-6 top-3 bottom-5 pointer-events-none">
                      {yTicks.map((tick) => {
                        const pct = (tick / maxBarVal) * 100;
                        return (
                          <div
                            key={tick}
                            style={{ bottom: `${pct}%` }}
                            className="absolute inset-x-0 border-t border-slate-200/80 flex items-center"
                          >
                            <span className="-ml-7 -mt-2 text-[10px] font-mono-tabular text-slate-500">
                              {tick}
                            </span>
                          </div>
                        );
                      })}
                      {/* Ideal target dashed line */}
                      <div
                        style={{ bottom: `${idealPct}%` }}
                        className="absolute inset-x-0 border-t border-dashed border-[#93C5FD]"
                      />
                    </div>

                    {/* Bars */}
                    <div
                      className={`relative z-10 h-full flex items-end justify-around ${
                        monthlySeries.length > 7 ? 'gap-0.5' : 'gap-2'
                      }`}
                    >
                      {monthlySeries.map((m) => {
                        const realH = Math.max(8, (m.realKmL / maxBarVal) * 100);
                        const idealH = Math.max(8, (m.idealKmL / maxBarVal) * 100);
                        const isSelected = selectedMonthKey === m.key;
                        const isDense = monthlySeries.length > 6;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() =>
                              setSelectedMonthKey((prev) => (prev === m.key ? null : m.key))
                            }
                            className={`flex-1 min-w-0 h-full flex flex-col justify-end items-center group cursor-pointer rounded-lg transition-colors ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50/60'
                            }`}
                          >
                            <div
                              className={`w-full h-full flex items-end justify-center ${
                                isDense ? 'gap-0.5 px-0.5' : 'gap-1.5 px-1'
                              }`}
                            >
                              <div
                                className={`flex flex-col items-center justify-end h-full ${
                                  isDense ? 'w-3 sm:w-3.5' : 'w-6 sm:w-7'
                                }`}
                              >
                                <span
                                  className={`font-extrabold font-mono-tabular text-[#0F172A] mb-0.5 ${
                                    isDense ? 'text-[8.5px]' : 'text-[10.5px]'
                                  }`}
                                >
                                  {m.realKmL.toFixed(1).replace('.', ',')}
                                </span>
                                <div
                                  style={{ height: `${realH}%` }}
                                  className="w-full rounded-t-md bg-gradient-to-t from-[#012499] to-[#1D4ED8] shadow-2xs transition-all"
                                />
                              </div>
                              <div
                                className={`flex flex-col items-center justify-end h-full ${
                                  isDense ? 'w-3 sm:w-3.5' : 'w-6 sm:w-7'
                                }`}
                              >
                                <span
                                  className={`font-bold font-mono-tabular text-slate-700 mb-0.5 ${
                                    isDense ? 'text-[8.5px]' : 'text-[10.5px]'
                                  }`}
                                >
                                  {m.idealKmL.toFixed(1).replace('.', ',')}
                                </span>
                                <div
                                  style={{ height: `${idealH}%` }}
                                  className="w-full rounded-t-md bg-[#BAE6FD]/90 border border-[#7DD3FC]/70 transition-all"
                                />
                              </div>
                            </div>
                            <span
                              className={`mt-1.5 font-semibold leading-none truncate max-w-full ${
                                isDense ? 'text-[9.5px]' : 'text-[10.5px]'
                              } ${isSelected ? 'text-[#0231cc] font-bold' : 'text-slate-700'}`}
                            >
                              {m.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>

        {/* Card 3: Ranking de Veículos por Custo */}
        <div className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-3.5 py-1.5 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
              <h3 className="font-display text-[13px] font-bold tracking-wide truncate">
                Ranking de Veículos por Custo
              </h3>
            </div>
            <span className="text-[10.5px] text-blue-100/85 font-medium whitespace-nowrap">
              Top 5 placas
            </span>
          </div>

          <div className="p-2.5 sm:px-3.5 flex-1 flex flex-col justify-center gap-1.5">
            {vehicleCostRanking.items.length === 0 ? (
              <div className="flex-1 flex items-center justify-center min-h-[132px] text-xs text-slate-400">
                Nenhum veículo com abastecimento no filtro.
              </div>
            ) : (
              vehicleCostRanking.items.map((item) => {
                const widthPct = Math.max(
                  14,
                  Math.round((item.cost / vehicleCostRanking.maxCost) * 100)
                );
                const isSelected =
                  vehicleFilter === item.vehicleId || vehicleFilter === item.plate;
                return (
                  <button
                    key={item.plate}
                    type="button"
                    onClick={() =>
                      setVehicleFilter((prev) =>
                        prev === item.vehicleId || prev === item.plate
                          ? 'Todos'
                          : item.vehicleId || item.plate
                      )
                    }
                    title={`${item.plate} · ${item.model} — Clique para filtrar`}
                    className={`w-full flex items-center gap-2 text-left rounded-lg px-1 py-0.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-[70px] shrink-0 font-mono-tabular text-[11.5px] font-bold text-[#012499]">
                      {formatPlateDisplay(item.plate)}
                    </span>
                    <div className="flex-1 h-3.5 rounded-r-md bg-slate-100/80 overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-r-md bg-gradient-to-r from-[#012499] via-[#0231cc] to-[#38BDF8] transition-all duration-300"
                      />
                    </div>
                    <span className="w-[76px] shrink-0 text-right font-mono-tabular text-[11.5px] font-extrabold text-[#0F172A]">
                      {item.cost.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                        maximumFractionDigits: 0,
                      })}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Row 3: 2 Bottom Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {/* Bottom 1: Despesa por Unidade de Negócio */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-1.5">
            <PieChart className="w-4 h-4 text-[#012499] shrink-0" />
            <h3 className="font-display text-[13px] font-extrabold text-[#012499] truncate">
              Despesa por Unidade de Negócio
            </h3>
          </div>

          <div className="flex items-center justify-between gap-2.5 my-auto">
            <div className="relative w-24 h-24 xl:w-[104px] xl:h-[104px] shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
                <circle
                  cx={65}
                  cy={65}
                  r={50}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth={22}
                />
                {donutSegments.map((seg) =>
                  seg.dash > 0 ? (
                    <circle
                      key={seg.unidade}
                      cx={65}
                      cy={65}
                      r={seg.radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={22}
                      strokeDasharray={`${seg.dash} ${seg.gap}`}
                      strokeDashoffset={seg.offset}
                      className={
                        seg.filterable
                          ? 'cursor-pointer transition-opacity hover:opacity-85'
                          : 'transition-opacity'
                      }
                      onClick={() => {
                        if (!seg.filterable) return;
                        setUnidadeFilter((prev) =>
                          prev === seg.unidade ? 'Todas' : seg.unidade
                        );
                      }}
                    />
                  ) : null
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                <span className="font-mono-tabular text-[11px] font-extrabold text-[#012499] leading-tight">
                  {formatCurrencyCompactBrl(kpis.liquido)}
                </span>
                <span className="text-[9.5px] font-semibold text-slate-500">líquido</span>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-1 min-w-0">
              {unitBreakdown.map((u) => {
                const isSelected = unidadeFilter === u.unidade;
                return (
                  <button
                    key={u.unidade}
                    type="button"
                    onClick={() => {
                      if (!u.filterable) return;
                      setUnidadeFilter((prev) => (prev === u.unidade ? 'Todas' : u.unidade));
                    }}
                    className={`flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded-md text-left transition-colors ${
                      u.filterable ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isSelected ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: u.color }}
                      />
                      <span className="text-[11.5px] font-bold text-slate-700 truncate">
                        {u.unidade}
                      </span>
                    </span>
                    <span className="font-mono-tabular text-[11.5px] font-extrabold text-[#012499] shrink-0">
                      {u.pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom 2: Ranking de Motoristas por Eficiência */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-4 h-4 text-[#012499] shrink-0" />
            <h3 className="font-display text-[13px] font-extrabold text-[#012499] truncate">
              Ranking de Motoristas por Eficiência
            </h3>
          </div>

          <div className="space-y-1.5 my-auto">
            {driverEfficiencyRanking.length === 0 ? (
              <div className="text-xs text-slate-400 text-center py-4">
                Sem motoristas no período.
              </div>
            ) : (
              driverEfficiencyRanking.map((drv) => (
                <div key={drv.name} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-[11.5px] font-medium text-slate-700 truncate">
                    {drv.name}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${drv.pct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#047857] to-[#22C55E] transition-all duration-300"
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right font-mono-tabular text-[11.5px] font-bold text-slate-800">
                    {drv.pct}%
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
        </>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <Fuel className="w-4 h-4 text-[#93C5FD]" />
                <h3 className="font-display text-sm font-bold">
                  {editingRecord ? 'Editar Abastecimento' : 'Registrar Abastecimento'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Fechar janela"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 text-xs">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 font-semibold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Veículo / Placa *</span>
                  <select
                    value={formVehicleId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setFormVehicleId(nextId);
                      const matched = vehicles.find((v) => v.id === nextId);
                      if (matched) {
                        setFormUnidade(inferUnidadeForVehicle(matched));
                        setFormKmAtual(String(matched.kmOrHours || 0));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  >
                    <option value="">Selecione o veículo...</option>
                    {sortedVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.manufacturerModel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Unidade de Negócio</span>
                  <input
                    type="text"
                    list="combustivel-unidades-list"
                    value={formUnidade}
                    onChange={(e) => setFormUnidade(e.target.value)}
                    placeholder="Ex: Distribuição, Vendas..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                  <datalist id="combustivel-unidades-list">
                    {formUnidadeSuggestions.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Motorista *</span>
                  <input
                    type="text"
                    list="combustivel-drivers-list"
                    value={formDriver}
                    onChange={(e) => setFormDriver(e.target.value)}
                    placeholder="Nome do motorista"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                  <datalist id="combustivel-drivers-list">
                    {driverSuggestions.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Data do Abastecimento</span>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Combustível</span>
                  <select
                    value={formTipoCombustivel}
                    onChange={(e) => setFormTipoCombustivel(e.target.value as CombustivelTipo)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  >
                    {COMBUSTIVEL_TIPOS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Posto / Fornecedor</span>
                  <input
                    type="text"
                    value={formPosto}
                    onChange={(e) => setFormPosto(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Litros *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formLitros}
                    onChange={(e) => setFormLitros(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Valor Bruto (R$)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formValorBruto}
                    onChange={(e) => setFormValorBruto(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Valor Líquido (R$) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formValorLiquido}
                    onChange={(e) => setFormValorLiquido(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Km Percorridos</span>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={formKmPercorridos}
                    onChange={(e) => setFormKmPercorridos(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Meta Ideal (km/l)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={formConsumoIdeal}
                    onChange={(e) => setFormConsumoIdeal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Prejuízo (R$)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formPrejuizo}
                    onChange={(e) => setFormPrejuizo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Economia (R$)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formEconomia}
                    onChange={(e) => setFormEconomia(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formTanqueCheio}
                    onChange={(e) => setFormTanqueCheio(e.target.checked)}
                    className="rounded border-slate-300 text-[#0231cc]"
                  />
                  <span className="font-bold text-slate-700">Tanque cheio</span>
                </label>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-1.5">
                  Anomalias Identificadas
                </span>
                <div className="flex flex-wrap gap-2">
                  {COMBUSTIVEL_ANOMALIAS.map((anomalia) => {
                    const active = formAnomalias.includes(anomalia);
                    return (
                      <button
                        key={anomalia}
                        type="button"
                        onClick={() => toggleFormAnomalia(anomalia)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {anomalia}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Observações</span>
                <textarea
                  rows={2}
                  value={formObservacoes}
                  onChange={(e) => setFormObservacoes(e.target.value)}
                  placeholder="Detalhes operacionais da rota ou abastecimento..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] disabled:opacity-60 text-white font-bold shadow-sm cursor-pointer"
                >
                  {saving ? 'Salvando...' : editingRecord ? 'Salvar Alterações' : 'Salvar Abastecimento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Full Records Modal */}
      {allRecordsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#93C5FD]" />
                <h3 className="font-display text-sm font-bold">
                  Histórico Completo de Abastecimentos ({displayedTableRows.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmBulkDelete(false);
                  setAllRecordsModalOpen(false);
                }}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Fechar histórico"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => {
                    setConfirmBulkDelete(false);
                    setTableSearch(e.target.value);
                  }}
                  placeholder="Filtrar por placa, motorista, posto, número, status..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onBulkDeleteRecords && displayedTableRows.length > 0 && (
                  confirmBulkDelete ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs">
                      <span className="font-bold text-rose-800">
                        Excluir {displayedTableRows.length} item(ns)?
                      </span>
                      <button
                        type="button"
                        disabled={bulkDeleting}
                        onClick={async () => {
                          if (readOnly) {
                            onReadOnlyBlocked?.();
                            return;
                          }
                          setBulkDeleting(true);
                          try {
                            await onBulkDeleteRecords(displayedTableRows.map((r) => r.id));
                            setConfirmBulkDelete(false);
                          } finally {
                            setBulkDeleting(false);
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
                      >
                        {bulkDeleting ? 'Excluindo...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        disabled={bulkDeleting}
                        onClick={() => setConfirmBulkDelete(false)}
                        className="px-2 py-0.5 rounded border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (readOnly) {
                          onReadOnlyBlocked?.();
                          return;
                        }
                        setConfirmBulkDelete(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir filtrados ({displayedTableRows.length})</span>
                    </button>
                  )
                )}
                {onImportRecords && (
                  <button
                    type="button"
                    onClick={() => {
                      if (readOnly) {
                        onReadOnlyBlocked?.();
                        return;
                      }
                      setConfirmBulkDelete(false);
                      setAllRecordsModalOpen(false);
                      setImportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importar Relatório</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmBulkDelete(false);
                    setAllRecordsModalOpen(false);
                    openCreateModal();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo Registro</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Data</th>
                    <th className="py-2.5 px-3">Placa</th>
                    <th className="py-2.5 px-3">Unidade</th>
                    <th className="py-2.5 px-3">Motorista</th>
                    <th className="py-2.5 px-3">Posto</th>
                    <th className="py-2.5 px-3 text-right">Litros</th>
                    <th className="py-2.5 px-3 text-right">Bruto</th>
                    <th className="py-2.5 px-3 text-right">Líquido</th>
                    <th className="py-2.5 px-3 text-right">Média</th>
                    <th className="py-2.5 px-3">Anomalias</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedTableRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 px-4 text-center">
                        <p className="text-sm font-bold text-[#012499]">
                          Nenhum abastecimento encontrado para o filtro atual
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Ajuste a busca ou os filtros do painel para visualizar os lançamentos.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    displayedTableRows.map((rec) => (
                      <tr key={rec.id} className="hover:bg-blue-50/35">
                        <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">
                          {formatBrDate(rec.occurredDate)}
                        </td>
                        <td className="py-2 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                          {formatPlateDisplay(rec.plate)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">{rec.unidadeNegocio}</td>
                        <td className="py-2 px-3 whitespace-nowrap">{rec.driverName}</td>
                        <td className="py-2 px-3 max-w-[180px] truncate">{rec.posto}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                          {rec.litros.toLocaleString('pt-BR')} L
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-slate-600 whitespace-nowrap">
                          {formatCurrencyBrl(rec.valorBruto)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                          {formatCurrencyBrl(rec.valorLiquido)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                          {(
                            rec.mediaInformadaKmL ??
                            (rec.litros > 0 ? rec.kmPercorridos / rec.litros : 0)
                          )
                            .toFixed(1)
                            .replace('.', ',')}{' '}
                          km/l
                        </td>
                        <td className="py-2 px-3 max-w-[200px]">
                          {rec.anomalias.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Regular
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {rec.anomalias.map((a) => (
                                <span
                                  key={a}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold"
                                >
                                  {a}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setAllRecordsModalOpen(false);
                              openEditModal(rec);
                            }}
                            className="p-1 text-[#0231cc] hover:bg-blue-50 rounded cursor-pointer mr-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (readOnly) {
                                onReadOnlyBlocked?.();
                                return;
                              }
                              void onDeleteRecord(rec.id);
                            }}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {onImportRecords && (
        <ImportCombustivelModal
          isOpen={importModalOpen}
          existingCount={records.length}
          hasOnlySeedData={hasOnlySeedData}
          vehicles={vehicles}
          onClose={() => setImportModalOpen(false)}
          onConfirmImport={async (imported, mode, onProgress) => {
            await onImportRecords(imported, mode, onProgress);
            setDateRangeValue({ preset: 'all', label: 'Todo o histórico' });
            setUnidadeFilter('Todas');
            setVehicleFilter('Todos');
            setSelectedMonthKey(null);
            setSelectedAnomalyFilter(null);
            setTableSearch('');
            setImportNotice(
              `Relatório importado e salvo no banco de dados: ${imported.length} registro(s) processado(s).`
            );
          }}
        />
      )}
    </div>
  );
};
