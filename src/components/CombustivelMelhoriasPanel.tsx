import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart2,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Fuel,
  Gauge,
  LineChart,
  Search,
  Target,
  TrendingDown,
  Truck,
  Users,
} from 'lucide-react';
import { AbastecimentoRecord, Vehicle } from '../types/fleet';
import { formatCurrencyBrl, formatCurrencyCompactBrl } from '../services/combustivelStorage';
import { downloadCSV } from '../utils/formatters';
import { getLocalIsoDate } from '../utils/agendaAlerts';

interface CombustivelMelhoriasPanelProps {
  records: AbastecimentoRecord[];
  allRecords: AbastecimentoRecord[];
  vehicles: Vehicle[];
  unidadeFilter: string;
  vehicleFilter: string;
}

type AnalysisDimension = 'carro' | 'motorista' | 'setor';
type ImprovementFilter = 'todos' | 'melhorou' | 'piorou' | 'estavel' | 'abaixo_meta';
type EvolutionMetricMode = 'kml' | 'custokm' | 'impacto';

interface MonthOption {
  key: string;
  label: string;
  shortLabel: string;
}

interface EntityMonthStat {
  monthKey: string;
  km: number;
  litros: number;
  idealWeighted: number;
  valorLiquido: number;
  prejuizo: number;
  economia: number;
  abastecimentos: number;
  tanqueCheioCount: number;
  kmL: number;
  idealKmL: number;
  custoKm: number;
}

interface ComparisonRow {
  id: string;
  title: string;
  subtitle: string;
  prev?: EntityMonthStat;
  curr?: EntityMonthStat;
  deltaKmL: number;
  deltaPct: number;
  custoKmDeltaPct: number;
  litrosDelta: number;
  impactoBrl: number;
  status: 'Melhorou' | 'Piorou' | 'Estável' | 'Sem base';
  hitIdeal: boolean;
  monthlyHistory: {
    monthKey: string;
    shortLabel: string;
    kmL: number;
    idealKmL: number;
    custoKm: number;
    deltaPct: number | null;
  }[];
}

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

const SERIES_COLORS = ['#0231cc', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4'];

function formatMonthLabel(monthKey: string): { label: string; shortLabel: string } {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return { label: monthKey, shortLabel: monthKey };
  const year = match[1];
  const idx = Number(match[2]) - 1;
  const full = MONTH_FULL_NAMES[idx] ?? monthKey;
  const fullCap = full.charAt(0).toUpperCase() + full.slice(1).toLowerCase();
  const short = MONTH_SHORT_NAMES[idx] ?? monthKey;
  return {
    label: `${fullCap}/${year.slice(-2)}`,
    shortLabel: `${short}/${year.slice(-2)}`,
  };
}

function formatPlateDisplay(plate: string): string {
  const clean = plate.trim().toUpperCase();
  if (/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(clean)) {
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
}

function computeAggregateForList(list: AbastecimentoRecord[], monthKey: string): EntityMonthStat {
  let km = 0;
  let litros = 0;
  let idealWeighted = 0;
  let valorLiquido = 0;
  let prejuizo = 0;
  let economia = 0;
  let tanqueCheioCount = 0;

  for (const r of list) {
    valorLiquido += r.valorLiquido;
    prejuizo += r.prejuizoEstimado;
    economia += r.economiaEstimada || Math.max(0, r.valorBruto - r.valorLiquido);
    if (r.tanqueCheio) tanqueCheioCount += 1;

    if (r.tipoCombustivel !== 'Arla 32' || r.kmPercorridos > 0) {
      km += r.kmPercorridos;
      litros += r.litros;
      idealWeighted += (r.consumoIdealKmL || 10) * Math.max(1, r.litros);
    }
  }

  const kmL = litros > 0 ? km / litros : 0;
  const idealKmL = litros > 0 ? idealWeighted / litros : 10;
  const custoKm = km > 0 ? valorLiquido / km : 0;

  return {
    monthKey,
    km,
    litros,
    idealWeighted,
    valorLiquido,
    prejuizo,
    economia,
    abastecimentos: list.length,
    tanqueCheioCount,
    kmL,
    idealKmL,
    custoKm,
  };
}

export const CombustivelMelhoriasPanel: React.FC<CombustivelMelhoriasPanelProps> = ({
  records,
  allRecords,
  vehicles,
  unidadeFilter,
  vehicleFilter,
}) => {
  const [dimension, setDimension] = useState<AnalysisDimension>('carro');
  const [statusFilter, setStatusFilter] = useState<ImprovementFilter>('todos');
  const [search, setSearch] = useState('');
  const [evolutionMetric, setEvolutionMetric] = useState<EvolutionMetricMode>('kml');
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
  const [hoveredMultiMonthIdx, setHoveredMultiMonthIdx] = useState<number | null>(null);
  const [showAllRanked, setShowAllRanked] = useState(false);

  const scopeRecords = useMemo(() => {
    const base = allRecords.length > 0 ? allRecords : records;
    return base.filter((r) => {
      if (unidadeFilter !== 'Todas' && r.unidadeNegocio !== unidadeFilter) return false;
      if (vehicleFilter !== 'Todos' && r.vehicleId !== vehicleFilter && r.plate !== vehicleFilter) {
        return false;
      }
      return true;
    });
  }, [allRecords, records, unidadeFilter, vehicleFilter]);

  const availableMonths = useMemo<MonthOption[]>(() => {
    const keys = new Set<string>();
    for (const r of scopeRecords) {
      const m = r.occurredDate.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) keys.add(m);
    }
    return Array.from(keys)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => ({ key, ...formatMonthLabel(key) }));
  }, [scopeRecords]);

  const [selectedCurrentMonth, setSelectedCurrentMonth] = useState<string>('');
  const [selectedBaseMonth, setSelectedBaseMonth] = useState<string>('auto');

  const currentMonthKey = useMemo(() => {
    if (selectedCurrentMonth && availableMonths.some((m) => m.key === selectedCurrentMonth)) {
      return selectedCurrentMonth;
    }
    return availableMonths[availableMonths.length - 1]?.key ?? '';
  }, [selectedCurrentMonth, availableMonths]);

  const baseMonthKey = useMemo(() => {
    if (!currentMonthKey) return '';
    if (
      selectedBaseMonth !== 'auto' &&
      selectedBaseMonth !== currentMonthKey &&
      availableMonths.some((m) => m.key === selectedBaseMonth)
    ) {
      return selectedBaseMonth;
    }
    const idx = availableMonths.findIndex((m) => m.key === currentMonthKey);
    return idx > 0 ? availableMonths[idx - 1].key : '';
  }, [selectedBaseMonth, currentMonthKey, availableMonths]);

  const currentMonthLabel = useMemo(
    () => availableMonths.find((m) => m.key === currentMonthKey)?.label ?? currentMonthKey,
    [availableMonths, currentMonthKey]
  );

  const baseMonthLabel = useMemo(
    () =>
      baseMonthKey
        ? availableMonths.find((m) => m.key === baseMonthKey)?.label ?? baseMonthKey
        : 'Sem mês anterior',
    [availableMonths, baseMonthKey]
  );

  // Continuous Month-by-Month Fleet Evolution with MoM deltas + financial impact
  const fleetMonthlyEvolution = useMemo(() => {
    const byMonth = new Map<string, AbastecimentoRecord[]>();
    for (const r of scopeRecords) {
      const mk = r.occurredDate.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;
      const list = byMonth.get(mk) ?? [];
      list.push(r);
      byMonth.set(mk, list);
    }

    const stats = availableMonths.map((m) => ({
      ...m,
      stat: computeAggregateForList(byMonth.get(m.key) ?? [], m.key),
    }));

    return stats.map((entry, idx) => {
      const prev = idx > 0 ? stats[idx - 1].stat : null;
      const hasPrev = Boolean(prev && prev.kmL > 0 && entry.stat.kmL > 0);
      const deltaKmL = hasPrev && prev ? entry.stat.kmL - prev.kmL : 0;
      const deltaPct = hasPrev && prev ? ((entry.stat.kmL - prev.kmL) / prev.kmL) * 100 : null;
      const expectedLitros =
        hasPrev && prev && prev.kmL > 0 && entry.stat.km > 0
          ? entry.stat.km / prev.kmL
          : entry.stat.litros;
      const litrosDelta = hasPrev ? expectedLitros - entry.stat.litros : 0;
      const avgPrice = entry.stat.litros > 0 ? entry.stat.valorLiquido / entry.stat.litros : 0;
      const impactoBrl = litrosDelta * avgPrice;
      const tanqueCheioPct =
        entry.stat.abastecimentos > 0
          ? (entry.stat.tanqueCheioCount / entry.stat.abastecimentos) * 100
          : 0;

      return {
        ...entry,
        deltaKmL,
        deltaPct,
        litrosDelta,
        impactoBrl,
        tanqueCheioPct,
      };
    });
  }, [scopeRecords, availableMonths]);

  // Overall comparison between baseMonthKey and currentMonthKey
  const overallComparison = useMemo(() => {
    const currRecords = scopeRecords.filter((r) => r.occurredDate.slice(0, 7) === currentMonthKey);
    const prevRecords = baseMonthKey
      ? scopeRecords.filter((r) => r.occurredDate.slice(0, 7) === baseMonthKey)
      : [];

    const curr = computeAggregateForList(currRecords, currentMonthKey);
    const prev = baseMonthKey ? computeAggregateForList(prevRecords, baseMonthKey) : null;

    const hasPrev = Boolean(prev && prev.kmL > 0 && curr.kmL > 0);
    const deltaKmL = hasPrev && prev ? curr.kmL - prev.kmL : 0;
    const deltaPct = hasPrev && prev ? ((curr.kmL - prev.kmL) / prev.kmL) * 100 : 0;

    const custoKmDeltaPct =
      prev && prev.custoKm > 0 && curr.custoKm > 0
        ? ((curr.custoKm - prev.custoKm) / prev.custoKm) * 100
        : 0;

    const expectedLitros = prev && prev.kmL > 0 && curr.km > 0 ? curr.km / prev.kmL : curr.litros;
    const litrosDelta = hasPrev ? expectedLitros - curr.litros : 0;
    const avgPrice = curr.litros > 0 ? curr.valorLiquido / curr.litros : 0;
    const impactoBrl = litrosDelta * avgPrice;

    const tanqueCheioCurrPct =
      curr.abastecimentos > 0 ? (curr.tanqueCheioCount / curr.abastecimentos) * 100 : 0;
    const tanqueCheioPrevPct =
      prev && prev.abastecimentos > 0 ? (prev.tanqueCheioCount / prev.abastecimentos) * 100 : 0;

    const idealDiffCurr = curr.idealKmL > 0 ? ((curr.kmL - curr.idealKmL) / curr.idealKmL) * 100 : 0;
    const metaAttainmentPct =
      curr.idealKmL > 0 ? Math.min(130, Math.max(0, (curr.kmL / curr.idealKmL) * 100)) : 0;

    return {
      curr,
      prev,
      hasPrev,
      deltaKmL,
      deltaPct,
      custoKmDeltaPct,
      litrosDelta,
      impactoBrl,
      tanqueCheioCurrPct,
      tanqueCheioPrevPct,
      idealDiffCurr,
      metaAttainmentPct,
    };
  }, [scopeRecords, currentMonthKey, baseMonthKey]);

  const buildDimensionRows = (dim: AnalysisDimension): ComparisonRow[] => {
    const groups = new Map<
      string,
      { title: string; subtitle: string; byMonth: Map<string, AbastecimentoRecord[]> }
    >();

    for (const r of scopeRecords) {
      const mk = r.occurredDate.slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(mk)) continue;

      let key = '';
      let title = '';
      let subtitle = '';

      if (dim === 'carro') {
        const plate = formatPlateDisplay(r.plate || r.vehicleId || 'SEM-PLACA');
        key = plate;
        title = plate;
        const matchedVeh = vehicles.find(
          (v) => v.id === r.vehicleId || formatPlateDisplay(v.plate) === plate
        );
        subtitle = `${r.modelo || r.vehicleModel || matchedVeh?.model || 'Veículo'} · ${r.unidadeNegocio}`;
      } else if (dim === 'motorista') {
        const drv = (r.driverName || 'Não informado').trim();
        key = drv.toUpperCase();
        title = drv;
        subtitle = r.unidadeNegocio || 'Frota';
      } else {
        const setor = (r.unidadeNegocio || 'Não informado').trim();
        key = setor.toUpperCase();
        title = setor;
        subtitle = 'Unidade / Setor';
      }

      const grp = groups.get(key) ?? {
        title,
        subtitle,
        byMonth: new Map<string, AbastecimentoRecord[]>(),
      };
      const arr = grp.byMonth.get(mk) ?? [];
      arr.push(r);
      grp.byMonth.set(mk, arr);
      groups.set(key, grp);
    }

    const rows: ComparisonRow[] = [];

    for (const [id, grp] of groups.entries()) {
      const currList = grp.byMonth.get(currentMonthKey);
      const prevList = baseMonthKey ? grp.byMonth.get(baseMonthKey) : undefined;

      if (!currList && !prevList) continue;

      const curr = currList ? computeAggregateForList(currList, currentMonthKey) : undefined;
      const prev = prevList && baseMonthKey ? computeAggregateForList(prevList, baseMonthKey) : undefined;

      const hasBoth = Boolean(curr && prev && curr.kmL > 0 && prev.kmL > 0);
      const deltaKmL = hasBoth && curr && prev ? curr.kmL - prev.kmL : 0;
      const deltaPct = hasBoth && curr && prev ? ((curr.kmL - prev.kmL) / prev.kmL) * 100 : 0;

      const custoKmDeltaPct =
        curr && prev && curr.custoKm > 0 && prev.custoKm > 0
          ? ((curr.custoKm - prev.custoKm) / prev.custoKm) * 100
          : 0;

      const expectedLitros =
        hasBoth && curr && prev && prev.kmL > 0 ? curr.km / prev.kmL : curr?.litros ?? 0;
      const litrosDelta = hasBoth && curr ? expectedLitros - curr.litros : 0;
      const avgPrice = curr && curr.litros > 0 ? curr.valorLiquido / curr.litros : 0;
      const impactoBrl = litrosDelta * avgPrice;

      let status: ComparisonRow['status'] = 'Sem base';
      if (hasBoth) {
        if (deltaPct >= 1.5) status = 'Melhorou';
        else if (deltaPct <= -1.5) status = 'Piorou';
        else status = 'Estável';
      }

      const hitIdeal = Boolean(curr && curr.kmL >= curr.idealKmL);

      const monthlyHistory = availableMonths
        .map((m, idx) => {
          const mList = grp.byMonth.get(m.key);
          if (!mList) return null;
          const mStat = computeAggregateForList(mList, m.key);
          const prevM = idx > 0 ? grp.byMonth.get(availableMonths[idx - 1].key) : undefined;
          const prevStat = prevM ? computeAggregateForList(prevM, availableMonths[idx - 1].key) : null;
          const mDeltaPct =
            prevStat && prevStat.kmL > 0 && mStat.kmL > 0
              ? ((mStat.kmL - prevStat.kmL) / prevStat.kmL) * 100
              : null;
          return {
            monthKey: m.key,
            shortLabel: m.shortLabel,
            kmL: mStat.kmL,
            idealKmL: mStat.idealKmL,
            custoKm: mStat.custoKm,
            deltaPct: mDeltaPct,
          };
        })
        .filter(Boolean) as ComparisonRow['monthlyHistory'];

      rows.push({
        id,
        title: grp.title,
        subtitle: grp.subtitle,
        prev,
        curr,
        deltaKmL,
        deltaPct,
        custoKmDeltaPct,
        litrosDelta,
        impactoBrl,
        status,
        hitIdeal,
        monthlyHistory,
      });
    }

    return rows.sort((a, b) => {
      if (a.status === 'Sem base' && b.status !== 'Sem base') return 1;
      if (b.status === 'Sem base' && a.status !== 'Sem base') return -1;
      return b.deltaPct - a.deltaPct;
    });
  };

  const carroRows = useMemo(
    () => buildDimensionRows('carro'),
    [scopeRecords, currentMonthKey, baseMonthKey, vehicles, availableMonths]
  );
  const motoristaRows = useMemo(
    () => buildDimensionRows('motorista'),
    [scopeRecords, currentMonthKey, baseMonthKey, vehicles, availableMonths]
  );
  const setorRows = useMemo(
    () => buildDimensionRows('setor'),
    [scopeRecords, currentMonthKey, baseMonthKey, vehicles, availableMonths]
  );

  const activeRows =
    dimension === 'carro' ? carroRows : dimension === 'motorista' ? motoristaRows : setorRows;

  const summaryCounts = useMemo(() => {
    const summarize = (rows: ComparisonRow[]) => {
      let melhorou = 0;
      let piorou = 0;
      let estavel = 0;
      let semBase = 0;
      for (const r of rows) {
        if (r.status === 'Melhorou') melhorou += 1;
        else if (r.status === 'Piorou') piorou += 1;
        else if (r.status === 'Estável') estavel += 1;
        else semBase += 1;
      }
      return { total: rows.length, melhorou, piorou, estavel, semBase };
    };
    return {
      carro: summarize(carroRows),
      motorista: summarize(motoristaRows),
      setor: summarize(setorRows),
    };
  }, [carroRows, motoristaRows, setorRows]);

  const activeSummary = summaryCounts[dimension];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows.filter((row) => {
      if (statusFilter === 'melhorou' && row.status !== 'Melhorou') return false;
      if (statusFilter === 'piorou' && row.status !== 'Piorou') return false;
      if (statusFilter === 'estavel' && row.status !== 'Estável') return false;
      if (statusFilter === 'abaixo_meta' && (!row.curr || row.curr.kmL >= row.curr.idealKmL)) {
        return false;
      }
      if (q) {
        return row.title.toLowerCase().includes(q) || row.subtitle.toLowerCase().includes(q);
      }
      return true;
    });
  }, [activeRows, statusFilter, search]);

  // Entities plotted in the diverging MoM bar chart (sorted with best improvements on top and worst regressions at bottom)
  const divergingChartRows = useMemo(() => {
    const withBase = filteredRows.filter((r) => r.status !== 'Sem base');
    const source = withBase.length > 0 ? withBase : filteredRows;
    return showAllRanked ? source : source.slice(0, 14);
  }, [filteredRows, showAllRanked]);

  const totalDivergingPool = useMemo(() => {
    const withBase = filteredRows.filter((r) => r.status !== 'Sem base');
    return withBase.length > 0 ? withBase.length : filteredRows.length;
  }, [filteredRows]);

  // Entities plotted in the Multi-Line Trajectory Chart (selected entities or Top 4 automatic)
  const trajectoryEntities = useMemo(() => {
    const validSelected = selectedEntityIds
      .map((id) => filteredRows.find((r) => r.id === id))
      .filter((r): r is ComparisonRow => Boolean(r));
    if (validSelected.length > 0) return validSelected.slice(0, 6);

    const multiMonth = filteredRows.filter((r) => r.monthlyHistory.length >= 2);
    const pool = multiMonth.length > 0 ? multiMonth : filteredRows;
    if (pool.length <= 4) return pool;

    // Pick top 2 improvements + bottom 2 regressions for rich contrast
    const best = pool.slice(0, 2);
    const worst = pool.slice(-2).filter((w) => !best.some((b) => b.id === w.id));
    return [...best, ...worst];
  }, [filteredRows, selectedEntityIds]);

  const toggleEntitySelection = (id: string) => {
    setSelectedEntityIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev.slice(-5), id]
    );
  };

  const handleExportImprovementsCsv = () => {
    const dimLabel =
      dimension === 'carro' ? 'Carro/Placa' : dimension === 'motorista' ? 'Motorista' : 'Setor';
    const headers = [
      dimLabel,
      'Unidade / Detalhe',
      `Mês Base (${baseMonthLabel}) km/l`,
      `Mês Atual (${currentMonthLabel}) km/l`,
      'Variação (km/l)',
      'Variação (%)',
      'Meta Ideal (km/l)',
      'Custo/km Base (R$)',
      'Custo/km Atual (R$)',
      'Litros Economizados',
      'Impacto R$',
      'Situação',
    ];
    const csvRows = filteredRows.map((r) => [
      r.title,
      r.subtitle,
      r.prev ? r.prev.kmL.toFixed(2).replace('.', ',') : '-',
      r.curr ? r.curr.kmL.toFixed(2).replace('.', ',') : '-',
      r.status !== 'Sem base' ? r.deltaKmL.toFixed(2).replace('.', ',') : '-',
      r.status !== 'Sem base' ? `${r.deltaPct.toFixed(1).replace('.', ',')}%` : '-',
      r.curr ? r.curr.idealKmL.toFixed(2).replace('.', ',') : '-',
      r.prev ? r.prev.custoKm.toFixed(2).replace('.', ',') : '-',
      r.curr ? r.curr.custoKm.toFixed(2).replace('.', ',') : '-',
      r.status !== 'Sem base' ? r.litrosDelta.toFixed(1).replace('.', ',') : '-',
      r.status !== 'Sem base' ? r.impactoBrl.toFixed(2).replace('.', ',') : '-',
      r.status,
    ]);
    downloadCSV(
      `melhorias_combustivel_${dimension}_${currentMonthKey || getLocalIsoDate()}.csv`,
      headers,
      csvRows
    );
  };

  if (availableMonths.length === 0) {
    return (
      <div className="rounded-xl bg-white border border-slate-200 p-10 text-center text-slate-500 text-xs">
        Importe ou registre abastecimentos para visualizar os gráficos de melhorias mês a mês por
        carro, motorista e setor.
      </div>
    );
  }

  // Geometry for Row 1 mini sparklines
  const sparkKmLs = fleetMonthlyEvolution.map((m) => m.stat.kmL);
  const sparkMaxKmL = Math.max(1, ...sparkKmLs) * 1.1;
  const sparkMinKmL = Math.max(0, Math.min(...sparkKmLs) * 0.85);

  const sparkCustoKms = fleetMonthlyEvolution.map((m) => m.stat.custoKm);
  const sparkMaxCusto = Math.max(0.5, ...sparkCustoKms) * 1.15;

  const sparkMaxImpacto = Math.max(
    100,
    ...fleetMonthlyEvolution.map((m) => Math.abs(m.impactoBrl))
  );

  // Geometry for Row 2 Main Monthly Combo Chart
  const comboW = 860;
  const comboH = 215;
  const comboPadL = 56;
  const comboPadR = 24;
  const comboPadT = 26;
  const comboPadB = 34;
  const comboPlotW = comboW - comboPadL - comboPadR;
  const comboPlotH = comboH - comboPadT - comboPadB;

  const comboStats = fleetMonthlyEvolution;
  const comboMaxVal =
    evolutionMetric === 'kml'
      ? Math.max(5, ...comboStats.map((m) => Math.max(m.stat.kmL, m.stat.idealKmL) * 1.2))
      : evolutionMetric === 'custokm'
      ? Math.max(0.5, ...comboStats.map((m) => m.stat.custoKm * 1.25))
      : Math.max(100, ...comboStats.map((m) => Math.abs(m.impactoBrl) * 1.25));

  const hoveredMonth = comboStats.find((m) => m.key === hoveredMonthKey) ?? null;

  // Geometry for Donut Distribution Chart
  const donutSegments = [
    {
      key: 'melhorou' as ImprovementFilter,
      label: 'Melhoraram',
      count: activeSummary.melhorou,
      color: '#10B981',
    },
    {
      key: 'estavel' as ImprovementFilter,
      label: 'Estáveis',
      count: activeSummary.estavel,
      color: '#3B82F6',
    },
    {
      key: 'piorou' as ImprovementFilter,
      label: 'Pioraram',
      count: activeSummary.piorou,
      color: '#F43F5E',
    },
    {
      key: 'todos' as ImprovementFilter,
      label: 'Sem base ant.',
      count: activeSummary.semBase,
      color: '#94A3B8',
    },
  ];
  const donutTotal = Math.max(1, activeSummary.total);

  // Geometry for Multi-Line Trajectory Chart
  const multiW = 860;
  const multiH = 225;
  const multiPadL = 48;
  const multiPadR = 24;
  const multiPadT = 20;
  const multiPadB = 30;
  const multiPlotW = multiW - multiPadL - multiPadR;
  const multiPlotH = multiH - multiPadT - multiPadB;

  const allTrajectoryValues: number[] = [];
  fleetMonthlyEvolution.forEach((m) => {
    if (m.stat.kmL > 0) allTrajectoryValues.push(m.stat.kmL);
  });
  trajectoryEntities.forEach((ent) => {
    ent.monthlyHistory.forEach((mh) => {
      if (mh.kmL > 0) allTrajectoryValues.push(mh.kmL);
    });
  });
  const multiMaxKmL = Math.max(5, ...(allTrajectoryValues.length ? allTrajectoryValues : [10])) * 1.15;
  const multiMinKmL = Math.max(
    0,
    Math.min(...(allTrajectoryValues.length ? allTrajectoryValues : [0])) * 0.8
  );
  const multiSpan = Math.max(1, multiMaxKmL - multiMinKmL);

  const dimensionTitle =
    dimension === 'carro' ? 'Carros' : dimension === 'motorista' ? 'Motoristas' : 'Setores';

  const maxAbsDeltaPct = Math.max(
    10,
    ...divergingChartRows.map((r) => Math.abs(r.deltaPct))
  );

  const maxDumbbellKmL = Math.max(
    5,
    ...divergingChartRows.map((r) =>
      Math.max(r.curr?.kmL ?? 0, r.prev?.kmL ?? 0, r.curr?.idealKmL ?? 0)
    )
  ) * 1.15;

  return (
    <div className="flex-1 flex flex-col gap-2.5">
      {/* Control Header: Month selectors + Dimension tabs + Search/Export */}
      <section className="rounded-xl bg-white border border-slate-200/90 px-3.5 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col gap-2.5">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 text-emerald-700">
              <BarChart2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-emerald-700">
                Análise Gráfica de Melhorias · Mês a Mês
              </div>
              <h3 className="font-display text-sm font-extrabold text-[#012499] truncate">
                Comparativo Visual ({baseMonthLabel} → {currentMonthLabel})
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <Calendar className="w-3.5 h-3.5 text-[#0231cc]" />
              <span className="font-semibold text-slate-600">Mês Atual:</span>
              <select
                value={currentMonthKey}
                onChange={(e) => setSelectedCurrentMonth(e.target.value)}
                className="bg-transparent font-bold text-[#012499] focus:outline-none cursor-pointer"
              >
                {availableMonths.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <ArrowRight className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="font-semibold text-slate-600">Mês Base:</span>
              <select
                value={selectedBaseMonth}
                onChange={(e) => setSelectedBaseMonth(e.target.value)}
                className="bg-transparent font-bold text-[#012499] focus:outline-none cursor-pointer"
              >
                <option value="auto">Anterior ({baseMonthLabel})</option>
                {availableMonths
                  .filter((m) => m.key !== currentMonthKey)
                  .map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </div>

        {/* Dimension Switcher + Filters Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDimension('carro');
                setSelectedEntityIds([]);
                setShowAllRanked(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                dimension === 'carro'
                  ? 'bg-[#012499] text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Por Carro ({summaryCounts.carro.total})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDimension('motorista');
                setSelectedEntityIds([]);
                setShowAllRanked(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                dimension === 'motorista'
                  ? 'bg-[#012499] text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Por Motorista ({summaryCounts.motorista.total})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDimension('setor');
                setSelectedEntityIds([]);
                setShowAllRanked(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                dimension === 'setor'
                  ? 'bg-[#012499] text-white shadow-xs'
                  : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Por Setor ({summaryCounts.setor.total})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ImprovementFilter)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#012499] focus:outline-none cursor-pointer"
            >
              <option value="todos">Situação: Todos ({activeRows.length})</option>
              <option value="melhorou">
                Melhoraram ({activeRows.filter((r) => r.status === 'Melhorou').length})
              </option>
              <option value="piorou">
                Pioraram ({activeRows.filter((r) => r.status === 'Piorou').length})
              </option>
              <option value="estavel">
                Estáveis ({activeRows.filter((r) => r.status === 'Estável').length})
              </option>
              <option value="abaixo_meta">Abaixo da Meta Ideal</option>
            </select>

            <div className="relative w-48 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filtrar ${dimension}...`}
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#0231cc]"
              />
            </div>

            <button
              type="button"
              onClick={handleExportImprovementsCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* Row 1: 4 Visual Spark-Chart KPI Cards (All 4 improvement criteria in graphical form) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {/* Critério 1: Consumo Real Sparkline */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-[#012499] flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>Critério 1 · Consumo Real</span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono-tabular text-xl font-black text-[#012499]">
                  {overallComparison.curr.kmL.toFixed(2).replace('.', ',')} km/l
                </span>
                {overallComparison.hasPrev && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-extrabold font-mono-tabular ${
                      overallComparison.deltaPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {overallComparison.deltaPct >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {overallComparison.deltaPct >= 0 ? '+' : ''}
                    {overallComparison.deltaPct.toFixed(1).replace('.', ',')}%
                  </span>
                )}
              </div>
            </div>
            <div className="text-[10.5px] text-slate-500 text-right font-mono-tabular">
              <div>Base: {overallComparison.prev ? `${overallComparison.prev.kmL.toFixed(2).replace('.', ',')}` : '—'}</div>
              <div>Ideal: {overallComparison.curr.idealKmL.toFixed(1).replace('.', ',')}</div>
            </div>
          </div>

          <svg viewBox="0 0 220 46" className="w-full h-12 overflow-visible" role="img" aria-label="Mini gráfico consumo real mensal">
            {(() => {
              const pts = fleetMonthlyEvolution.map((m, idx) => {
                const x =
                  fleetMonthlyEvolution.length === 1
                    ? 110
                    : 8 + (idx / (fleetMonthlyEvolution.length - 1)) * 204;
                const norm = (m.stat.kmL - sparkMinKmL) / Math.max(0.5, sparkMaxKmL - sparkMinKmL);
                const y = 38 - norm * 30;
                return { x, y, m };
              });
              const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
              const area = pts.length > 1
                ? `M ${pts[0].x.toFixed(1)},42 ${pts.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} L ${pts[pts.length - 1].x.toFixed(1)},42 Z`
                : '';
              return (
                <>
                  {area && <path d={area} fill="#0231cc" fillOpacity={0.12} />}
                  {pts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#0231cc"
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={line}
                    />
                  )}
                  {pts.map((p) => {
                    const isCurr = p.m.key === currentMonthKey;
                    const isBase = p.m.key === baseMonthKey;
                    return (
                      <g key={p.m.key}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isCurr ? 4 : isBase ? 3.5 : 2.3}
                          fill={isCurr ? '#10B981' : isBase ? '#F59E0B' : '#0231cc'}
                          stroke="#FFFFFF"
                          strokeWidth={1.2}
                        />
                        <text x={p.x} y={45} textAnchor="middle" className="fill-slate-400 text-[7.5px] font-mono-tabular">
                          {p.m.shortLabel.split('/')[0]}
                        </text>
                      </g>
                    );
                  })}
                </>
              );
            })()}
          </svg>
        </div>

        {/* Critério 2: Impacto de Eficiência Diverging Mini Bars */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-[#012499] flex items-center gap-1.5">
                <Fuel className="w-3.5 h-3.5 text-emerald-600" />
                <span>Critério 2 · Impacto (R$ / L)</span>
              </div>
              <div
                className={`font-mono-tabular text-xl font-black mt-1 ${
                  overallComparison.impactoBrl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {overallComparison.hasPrev
                  ? `${overallComparison.impactoBrl >= 0 ? '+' : '-'}${formatCurrencyCompactBrl(
                      Math.abs(overallComparison.impactoBrl)
                    )}`
                  : '—'}
              </div>
            </div>
            <div className="text-[10.5px] text-slate-500 text-right font-mono-tabular">
              {overallComparison.hasPrev ? (
                <span>
                  {overallComparison.litrosDelta >= 0 ? 'Economia' : 'Excesso'}:{' '}
                  {Math.abs(Math.round(overallComparison.litrosDelta)).toLocaleString('pt-BR')} L
                </span>
              ) : (
                <span>Sem base anterior</span>
              )}
            </div>
          </div>

          <svg viewBox="0 0 220 46" className="w-full h-12 overflow-visible" role="img" aria-label="Mini gráfico de impacto financeiro mensal">
            <line x1={4} x2={216} y1={21} y2={21} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="2 2" />
            {fleetMonthlyEvolution.map((m, idx) => {
              const slotW = 210 / Math.max(1, fleetMonthlyEvolution.length);
              const barW = Math.min(18, Math.max(6, slotW - 5));
              const x = 5 + idx * slotW + (slotW - barW) / 2;
              const h = Math.max(2, (Math.abs(m.impactoBrl) / sparkMaxImpacto) * 16);
              const isPos = m.impactoBrl >= 0;
              const y = isPos ? 21 - h : 21;
              const isCurr = m.key === currentMonthKey;
              return (
                <g key={m.key}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={2}
                    fill={m.deltaPct === null ? '#94A3B8' : isPos ? '#10B981' : '#F43F5E'}
                    fillOpacity={isCurr ? 1 : 0.72}
                    stroke={isCurr ? '#012499' : 'none'}
                    strokeWidth={1}
                  />
                  <text x={x + barW / 2} y={45} textAnchor="middle" className="fill-slate-400 text-[7.5px] font-mono-tabular">
                    {m.shortLabel.split('/')[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Critério 3: Custo por KM Mini Column Chart */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-[#012499] flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>Critério 3 · Custo por KM</span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono-tabular text-xl font-black text-[#012499]">
                  R$ {overallComparison.curr.custoKm.toFixed(2).replace('.', ',')}
                </span>
                {overallComparison.prev && overallComparison.prev.custoKm > 0 && (
                  <span
                    className={`text-[11px] font-extrabold font-mono-tabular ${
                      overallComparison.custoKmDeltaPct <= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {overallComparison.custoKmDeltaPct >= 0 ? '+' : ''}
                    {overallComparison.custoKmDeltaPct.toFixed(1).replace('.', ',')}%
                  </span>
                )}
              </div>
            </div>
            <div className="text-[10.5px] text-slate-500 text-right font-mono-tabular">
              <div>Ant: {overallComparison.prev ? `R$ ${overallComparison.prev.custoKm.toFixed(2).replace('.', ',')}` : '—'}</div>
              <div>{Math.round(overallComparison.curr.km).toLocaleString('pt-BR')} km</div>
            </div>
          </div>

          <svg viewBox="0 0 220 46" className="w-full h-12 overflow-visible" role="img" aria-label="Mini gráfico custo por km mensal">
            {fleetMonthlyEvolution.map((m, idx) => {
              const slotW = 210 / Math.max(1, fleetMonthlyEvolution.length);
              const barW = Math.min(18, Math.max(6, slotW - 5));
              const x = 5 + idx * slotW + (slotW - barW) / 2;
              const h = Math.max(4, (m.stat.custoKm / sparkMaxCusto) * 32);
              const y = 36 - h;
              const isCurr = m.key === currentMonthKey;
              const isBase = m.key === baseMonthKey;
              return (
                <g key={m.key}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={2.5}
                    fill={isCurr ? '#0231cc' : isBase ? '#F59E0B' : '#93C5FD'}
                  />
                  <text x={x + barW / 2} y={45} textAnchor="middle" className="fill-slate-400 text-[7.5px] font-mono-tabular">
                    {m.shortLabel.split('/')[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Critério 4: Meta Ideal & Tanque Cheio Radial Gauge + Progress */}
        <div className="rounded-xl bg-white border border-slate-200/90 p-3 shadow-[0_2px_8px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-[11px] font-bold text-[#012499] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-amber-600" />
              <span>Critério 4 · Meta & Tanque</span>
            </div>
            <div>
              <div className="flex items-center justify-between text-[10.5px] mb-1">
                <span className="text-slate-600 font-semibold">Vs Meta Ideal</span>
                <span
                  className={`font-mono-tabular font-extrabold ${
                    overallComparison.idealDiffCurr >= 0 ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {overallComparison.idealDiffCurr >= 0 ? '+' : ''}
                  {overallComparison.idealDiffCurr.toFixed(1).replace('.', ',')}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, overallComparison.metaAttainmentPct)}%` }}
                  className={`h-full rounded-full transition-all ${
                    overallComparison.idealDiffCurr >= 0 ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[10.5px] mb-1">
                <span className="text-slate-600 font-semibold">Tanque Cheio</span>
                <span className="font-mono-tabular font-extrabold text-[#012499]">
                  {Math.round(overallComparison.tanqueCheioCurrPct)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, overallComparison.tanqueCheioCurrPct)}%` }}
                  className="h-full rounded-full bg-[#0231cc] transition-all"
                />
              </div>
            </div>
          </div>

          <svg viewBox="0 0 68 68" className="w-16 h-16 shrink-0" role="img" aria-label="Atingimento da meta ideal">
            {(() => {
              const r = 26;
              const circ = 2 * Math.PI * r;
              const pct = Math.min(100, Math.max(0, overallComparison.metaAttainmentPct));
              const offset = circ - (pct / 100) * circ;
              const color = overallComparison.idealDiffCurr >= 0 ? '#10B981' : '#F59E0B';
              return (
                <>
                  <circle cx={34} cy={34} r={r} fill="none" stroke="#E2E8F0" strokeWidth={6.5} />
                  <circle
                    cx={34}
                    cy={34}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={6.5}
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={offset}
                    transform="rotate(-90 34 34)"
                  />
                  <text x={34} y={33} textAnchor="middle" className="fill-[#012499] text-[11px] font-black font-mono-tabular">
                    {Math.round(pct)}%
                  </text>
                  <text x={34} y={43} textAnchor="middle" className="fill-slate-400 text-[7.5px] font-bold">
                    META
                  </text>
                </>
              );
            })()}
          </svg>
        </div>
      </section>

      {/* Row 2: Full-Width Interactive Combo Chart — Evolução Contínua Mês a Mês */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-3.5 py-2 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart2 className="w-4 h-4 text-[#93C5FD] shrink-0" />
            <h4 className="font-display text-xs sm:text-[13px] font-bold tracking-wide truncate">
              Gráfico de Evolução Contínua Mês a Mês (Clique em qualquer mês para comparar com o anterior)
            </h4>
          </div>

          <div className="flex items-center gap-1 bg-white/15 rounded-lg p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setEvolutionMetric('kml')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                evolutionMetric === 'kml'
                  ? 'bg-white text-[#012499]'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              Consumo (km/l)
            </button>
            <button
              type="button"
              onClick={() => setEvolutionMetric('custokm')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                evolutionMetric === 'custokm'
                  ? 'bg-white text-[#012499]'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              Custo (R$/km)
            </button>
            <button
              type="button"
              onClick={() => setEvolutionMetric('impacto')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                evolutionMetric === 'impacto'
                  ? 'bg-white text-[#012499]'
                  : 'text-blue-100 hover:bg-white/10'
              }`}
            >
              Economia / Excesso (R$)
            </button>
          </div>
        </div>

        <div className="p-3 relative">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 mb-1.5">
            <div className="flex flex-wrap items-center gap-4 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Melhorou vs mês anterior
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Piorou vs mês anterior
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0231cc]" />
                Estável / Base inicial
              </span>
              {evolutionMetric === 'kml' && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed border-amber-500" />
                  Linha Meta Ideal (km/l)
                </span>
              )}
            </div>

            {hoveredMonth && (
              <div className="font-mono-tabular text-[11px] font-bold text-[#012499] bg-blue-50 border border-blue-200 rounded-md px-2.5 py-0.5">
                {hoveredMonth.label}: {hoveredMonth.stat.kmL.toFixed(2).replace('.', ',')} km/l · Ideal{' '}
                {hoveredMonth.stat.idealKmL.toFixed(1).replace('.', ',')} · R${' '}
                {hoveredMonth.stat.custoKm.toFixed(2).replace('.', ',')}/km
                {hoveredMonth.deltaPct !== null &&
                  ` · MoM ${hoveredMonth.deltaPct >= 0 ? '+' : ''}${hoveredMonth.deltaPct
                    .toFixed(1)
                    .replace('.', ',')}% (${hoveredMonth.impactoBrl >= 0 ? '+' : '-'}${formatCurrencyCompactBrl(
                    Math.abs(hoveredMonth.impactoBrl)
                  )})`}
              </div>
            )}
          </div>

          <svg
            viewBox={`0 0 ${comboW} ${comboH}`}
            className="w-full h-[205px] sm:h-[225px] overflow-visible"
            role="img"
            aria-label="Gráfico de barras e linha de evolução mensal de combustível"
          >
            {/* Horizontal grid lines */}
            {evolutionMetric === 'impacto' ? (
              [-1, -0.5, 0, 0.5, 1].map((frac) => {
                const zeroY = comboPadT + comboPlotH / 2;
                const y = zeroY - frac * (comboPlotH / 2);
                const val = frac * comboMaxVal;
                return (
                  <g key={frac}>
                    <line
                      x1={comboPadL}
                      x2={comboW - comboPadR}
                      y1={y}
                      y2={y}
                      stroke={frac === 0 ? '#94A3B8' : '#E2E8F0'}
                      strokeDasharray={frac === 0 ? undefined : '3 3'}
                      strokeWidth={frac === 0 ? 1.4 : 1}
                    />
                    <text
                      x={comboPadL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono-tabular"
                    >
                      {val === 0 ? 'R$ 0' : `${val > 0 ? '+' : '-'}${formatCurrencyCompactBrl(Math.abs(val))}`}
                    </text>
                  </g>
                );
              })
            ) : (
              [0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = comboPadT + comboPlotH - frac * comboPlotH;
                const val = frac * comboMaxVal;
                return (
                  <g key={frac}>
                    <line
                      x1={comboPadL}
                      x2={comboW - comboPadR}
                      y1={y}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={frac === 0 ? undefined : '3 3'}
                      strokeWidth={1}
                    />
                    <text
                      x={comboPadL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono-tabular"
                    >
                      {evolutionMetric === 'custokm'
                        ? `R$ ${val.toFixed(2).replace('.', ',')}`
                        : val.toFixed(1).replace('.', ',')}
                    </text>
                  </g>
                );
              })
            )}

            {/* Bars */}
            {comboStats.map((m, idx) => {
              const slotW = comboPlotW / Math.max(1, comboStats.length);
              const barW = Math.min(44, Math.max(14, slotW * 0.52));
              const cx = comboPadL + idx * slotW + slotW / 2;
              const x = cx - barW / 2;

              const isCurr = m.key === currentMonthKey;
              const isBase = m.key === baseMonthKey;

              const improved =
                evolutionMetric === 'custokm'
                  ? m.deltaPct !== null && m.stat.custoKm > 0 && idx > 0 && m.stat.custoKm < comboStats[idx - 1].stat.custoKm * 0.99
                  : m.deltaPct !== null && m.deltaPct >= 1;
              const worsened =
                evolutionMetric === 'custokm'
                  ? m.deltaPct !== null && m.stat.custoKm > 0 && idx > 0 && m.stat.custoKm > comboStats[idx - 1].stat.custoKm * 1.01
                  : m.deltaPct !== null && m.deltaPct <= -1;

              const barColor =
                m.deltaPct === null
                  ? '#0231cc'
                  : improved
                  ? '#10B981'
                  : worsened
                  ? '#F43F5E'
                  : '#3B82F6';

              let barY = comboPadT + comboPlotH;
              let barH = 4;
              if (evolutionMetric === 'impacto') {
                const zeroY = comboPadT + comboPlotH / 2;
                barH = Math.max(3, (Math.abs(m.impactoBrl) / comboMaxVal) * (comboPlotH / 2));
                barY = m.impactoBrl >= 0 ? zeroY - barH : zeroY;
              } else {
                const metricVal = evolutionMetric === 'kml' ? m.stat.kmL : m.stat.custoKm;
                barH = Math.max(4, (metricVal / comboMaxVal) * comboPlotH);
                barY = comboPadT + comboPlotH - barH;
              }

              const topLabel =
                evolutionMetric === 'kml'
                  ? m.stat.kmL.toFixed(2).replace('.', ',')
                  : evolutionMetric === 'custokm'
                  ? `R$${m.stat.custoKm.toFixed(2).replace('.', ',')}`
                  : `${m.impactoBrl >= 0 ? '+' : '-'}${formatCurrencyCompactBrl(Math.abs(m.impactoBrl))}`;

              return (
                <g
                  key={m.key}
                  onMouseEnter={() => setHoveredMonthKey(m.key)}
                  onMouseLeave={() => setHoveredMonthKey(null)}
                  onClick={() => {
                    setSelectedCurrentMonth(m.key);
                    setSelectedBaseMonth('auto');
                  }}
                  className="cursor-pointer"
                >
                  {(isCurr || isBase) && (
                    <rect
                      x={cx - slotW * 0.42}
                      y={comboPadT - 6}
                      width={slotW * 0.84}
                      height={comboPlotH + 28}
                      rx={8}
                      fill={isCurr ? '#0231cc' : '#F59E0B'}
                      fillOpacity={0.09}
                      stroke={isCurr ? '#0231cc' : '#F59E0B'}
                      strokeOpacity={0.45}
                      strokeWidth={1.2}
                    />
                  )}

                  <rect
                    x={x}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={barColor}
                    fillOpacity={hoveredMonthKey === m.key || isCurr ? 1 : 0.84}
                  />

                  <text
                    x={cx}
                    y={
                      evolutionMetric === 'impacto' && m.impactoBrl < 0
                        ? barY + barH + 11
                        : barY - 12
                    }
                    textAnchor="middle"
                    className="fill-slate-800 text-[10px] font-extrabold font-mono-tabular"
                  >
                    {topLabel}
                  </text>

                  {m.deltaPct !== null && (
                    <text
                      x={cx}
                      y={
                        evolutionMetric === 'impacto' && m.impactoBrl < 0
                          ? barY + barH + 21
                          : barY - 2
                      }
                      textAnchor="middle"
                      fill={improved ? '#059669' : worsened ? '#E11D48' : '#64748B'}
                      className="text-[9.5px] font-extrabold font-mono-tabular"
                    >
                      {m.deltaPct >= 0 ? '+' : ''}
                      {m.deltaPct.toFixed(1).replace('.', ',')}%
                    </text>
                  )}

                  <text
                    x={cx}
                    y={comboH - 12}
                    textAnchor="middle"
                    className={`text-[10.5px] font-bold ${
                      isCurr
                        ? 'fill-[#0231cc]'
                        : isBase
                        ? 'fill-amber-600'
                        : 'fill-slate-600'
                    }`}
                  >
                    {m.shortLabel}
                  </text>

                  {(isCurr || isBase) && (
                    <text
                      x={cx}
                      y={comboH - 2}
                      textAnchor="middle"
                      fill={isCurr ? '#0231cc' : '#D97706'}
                      className="text-[8px] font-extrabold uppercase"
                    >
                      {isCurr ? 'ATUAL' : 'BASE'}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Ideal Meta dashed line overlay when metric is km/l */}
            {evolutionMetric === 'kml' && comboStats.length > 1 && (
              <>
                <polyline
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  points={comboStats
                    .map((m, idx) => {
                      const slotW = comboPlotW / comboStats.length;
                      const cx = comboPadL + idx * slotW + slotW / 2;
                      const y = comboPadT + comboPlotH - (m.stat.idealKmL / comboMaxVal) * comboPlotH;
                      return `${cx.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {comboStats.map((m, idx) => {
                  const slotW = comboPlotW / comboStats.length;
                  const cx = comboPadL + idx * slotW + slotW / 2;
                  const y = comboPadT + comboPlotH - (m.stat.idealKmL / comboMaxVal) * comboPlotH;
                  return (
                    <circle
                      key={`ideal-${m.key}`}
                      cx={cx}
                      cy={y}
                      r={3.2}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={1.2}
                    />
                  );
                })}
              </>
            )}
          </svg>
        </div>
      </section>

      {/* Row 3: Diverging MoM Improvement Bar Chart + Donut Distribution & Dumbbell Ideal Comparison */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        {/* Left: Diverging Horizontal Bar Chart (% Δ Consumo Mês a Mês) */}
        <div className="xl:col-span-7 rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Gauge className="w-4 h-4 text-[#93C5FD] shrink-0" />
              <h4 className="font-display text-xs sm:text-[13px] font-bold truncate">
                Ranking Gráfico de Melhoria por {dimensionTitle} ({baseMonthLabel} → {currentMonthLabel})
              </h4>
            </div>
            <span className="text-[10.5px] text-blue-100/90 font-medium whitespace-nowrap">
              Clique na barra p/ curva
            </span>
          </div>

          <div className="p-3 flex-1 flex flex-col">
            {divergingChartRows.length === 0 ? (
              <div className="flex-1 flex items-center justify-center min-h-[200px] text-xs text-slate-400">
                Sem comparação disponível para os filtros atuais.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                  <span>← Piorou consumo (% Δ negativo)</span>
                  <span>Melhorou consumo (% Δ positivo) →</span>
                </div>

                <div className="max-h-[360px] overflow-y-auto pr-1">
                  {(() => {
                    const rowH = 34;
                    const svgW = 640;
                    const svgH = divergingChartRows.length * rowH + 14;
                    const labelColW = 148;
                    const rightInfoW = 135;
                    const plotLeft = labelColW;
                    const plotRight = svgW - rightInfoW;
                    const centerX = (plotLeft + plotRight) / 2;
                    const halfW = (plotRight - plotLeft) / 2 - 14;

                    return (
                      <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-auto overflow-visible" role="img" aria-label="Gráfico divergente de variação mensal de consumo">
                        {/* Center 0% Axis */}
                        <line
                          x1={centerX}
                          x2={centerX}
                          y1={4}
                          y2={svgH - 6}
                          stroke="#94A3B8"
                          strokeWidth={1.2}
                          strokeDasharray="3 3"
                        />

                        {divergingChartRows.map((row, idx) => {
                          const y = 8 + idx * rowH;
                          const isSelected = selectedEntityIds.includes(row.id);
                          const barLen = Math.max(
                            3,
                            (Math.abs(row.deltaPct) / maxAbsDeltaPct) * halfW
                          );
                          const isPos = row.deltaPct >= 0;
                          const barX = isPos ? centerX : centerX - barLen;
                          const barColor =
                            row.status === 'Melhorou'
                              ? '#10B981'
                              : row.status === 'Piorou'
                              ? '#F43F5E'
                              : row.status === 'Estável'
                              ? '#3B82F6'
                              : '#94A3B8';

                          return (
                            <g
                              key={row.id}
                              onClick={() => toggleEntitySelection(row.id)}
                              className="cursor-pointer group"
                            >
                              <rect
                                x={0}
                                y={y}
                                width={svgW}
                                height={rowH - 4}
                                rx={6}
                                fill={isSelected ? '#2563EB' : '#64748B'}
                                fillOpacity={isSelected ? 0.1 : 0.03}
                              />

                              <text
                                x={6}
                                y={y + 13}
                                className="fill-[#012499] text-[10.5px] font-bold"
                              >
                                {row.title.length > 20 ? `${row.title.slice(0, 19)}…` : row.title}
                              </text>
                              <text
                                x={6}
                                y={y + 24}
                                className="fill-slate-500 text-[8.5px]"
                              >
                                {row.prev ? row.prev.kmL.toFixed(1).replace('.', ',') : '—'} →{' '}
                                {row.curr ? row.curr.kmL.toFixed(1).replace('.', ',') : '—'} km/l
                              </text>

                              {row.status !== 'Sem base' && (
                                <>
                                  <rect
                                    x={barX}
                                    y={y + 8}
                                    width={barLen}
                                    height={14}
                                    rx={4}
                                    fill={barColor}
                                    fillOpacity={isSelected ? 1 : 0.88}
                                  />
                                  <text
                                    x={isPos ? barX + barLen + 5 : barX - 5}
                                    y={y + 18.5}
                                    textAnchor={isPos ? 'start' : 'end'}
                                    fill={barColor}
                                    className="text-[10px] font-extrabold font-mono-tabular"
                                  >
                                    {row.deltaPct >= 0 ? '+' : ''}
                                    {row.deltaPct.toFixed(1).replace('.', ',')}%
                                  </text>
                                </>
                              )}

                              <text
                                x={svgW - 6}
                                y={y + 18.5}
                                textAnchor="end"
                                fill={row.impactoBrl >= 0 ? '#059669' : '#E11D48'}
                                className="text-[10px] font-bold font-mono-tabular"
                              >
                                {row.status === 'Sem base'
                                  ? 'Sem base'
                                  : `${row.impactoBrl >= 0 ? '+' : '-'}${formatCurrencyCompactBrl(
                                      Math.abs(row.impactoBrl)
                                    )}`}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </div>

                {totalDivergingPool > 14 && (
                  <div className="pt-2 mt-1 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Exibindo {divergingChartRows.length} de {totalDivergingPool} itens
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllRanked((v) => !v)}
                      className="font-bold text-[#0231cc] hover:underline cursor-pointer"
                    >
                      {showAllRanked ? 'Mostrar Top 14' : `Ver todos (${totalDivergingPool})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Donut Distribution + Real vs Anterior vs Meta Bullet Chart */}
        <div className="xl:col-span-5 rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-[#93C5FD] shrink-0" />
              <h4 className="font-display text-xs sm:text-[13px] font-bold truncate">
                Proporção de Melhorias & Meta Ideal ({dimensionTitle})
              </h4>
            </div>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-3">
            {/* Donut Distribution */}
            <div className="flex flex-col sm:flex-row items-center gap-4 pb-3 border-b border-slate-100">
              <svg viewBox="0 0 120 120" className="w-28 h-28 shrink-0" role="img" aria-label="Gráfico de rosca com proporção de melhorias">
                {(() => {
                  const r = 44;
                  const circ = 2 * Math.PI * r;
                  let accLen = 0;
                  return (
                    <>
                      <circle cx={60} cy={60} r={r} fill="none" stroke="#E2E8F0" strokeWidth={15} />
                      {donutSegments.map((seg) => {
                        if (seg.count === 0) return null;
                        const segLen = (seg.count / donutTotal) * circ;
                        const dashOffset = -accLen;
                        accLen += segLen;
                        return (
                          <circle
                            key={seg.label}
                            cx={60}
                            cy={60}
                            r={r}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth={15}
                            strokeDasharray={`${segLen} ${circ - segLen}`}
                            strokeDashoffset={dashOffset}
                            transform="rotate(-90 60 60)"
                            onClick={() => setStatusFilter(seg.key)}
                            className="cursor-pointer transition-opacity hover:opacity-80"
                          />
                        );
                      })}
                      <text x={60} y={58} textAnchor="middle" className="fill-[#012499] text-[18px] font-black font-mono-tabular">
                        {activeSummary.total}
                      </text>
                      <text x={60} y={71} textAnchor="middle" className="fill-slate-500 text-[8.5px] font-bold uppercase">
                        {dimensionTitle}
                      </text>
                    </>
                  );
                })()}
              </svg>

              <div className="flex-1 w-full grid grid-cols-2 gap-1.5">
                {donutSegments.map((seg) => {
                  const pct = Math.round((seg.count / donutTotal) * 100);
                  return (
                    <button
                      key={seg.label}
                      type="button"
                      onClick={() => setStatusFilter(seg.key)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                        statusFilter === seg.key && seg.key !== 'todos'
                          ? 'border-[#0231cc] bg-blue-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="truncate">{seg.label}</span>
                      </div>
                      <div className="font-mono-tabular text-sm font-black text-slate-900 mt-0.5">
                        {seg.count}{' '}
                        <span className="text-[10.5px] font-semibold text-slate-500">
                          ({pct}%)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dumbbell / Bullet Comparison: Anterior vs Atual vs Meta Ideal */}
            <div className="flex-1 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-600 mb-2">
                <span className="font-bold text-[#012499]">
                  Real (Atual) vs Anterior vs Meta Ideal (km/l)
                </span>
                <div className="flex items-center gap-3 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Base
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[#0231cc]" />
                    Atual
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-0.5 h-3 bg-emerald-600" />
                    Meta
                  </span>
                </div>
              </div>

              <div className="max-h-[215px] overflow-y-auto pr-1 space-y-2">
                {divergingChartRows.slice(0, 12).map((row) => {
                  const currVal = row.curr?.kmL ?? 0;
                  const prevVal = row.prev?.kmL ?? 0;
                  const idealVal = row.curr?.idealKmL ?? row.prev?.idealKmL ?? 0;
                  const currPct = Math.min(100, (currVal / maxDumbbellKmL) * 100);
                  const prevPct = Math.min(100, (prevVal / maxDumbbellKmL) * 100);
                  const idealPct = Math.min(100, (idealVal / maxDumbbellKmL) * 100);

                  return (
                    <button
                      key={`bullet-${row.id}`}
                      type="button"
                      onClick={() => toggleEntitySelection(row.id)}
                      className="w-full text-left group cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-[10.5px] mb-0.5">
                        <span className="font-bold text-slate-800 truncate max-w-[55%] group-hover:text-[#0231cc]">
                          {row.title}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-500">
                          {prevVal > 0 ? prevVal.toFixed(1).replace('.', ',') : '—'} →{' '}
                          <strong className="text-[#012499]">
                            {currVal > 0 ? currVal.toFixed(1).replace('.', ',') : '—'}
                          </strong>{' '}
                          (Meta {idealVal.toFixed(1).replace('.', ',')})
                        </span>
                      </div>
                      <div className="relative h-3 rounded-full bg-slate-100">
                        <div
                          style={{ width: `${currPct}%` }}
                          className={`h-full rounded-full transition-all ${
                            row.hitIdeal ? 'bg-emerald-500/80' : 'bg-[#0231cc]/80'
                          }`}
                        />
                        {prevVal > 0 && (
                          <span
                            style={{ left: `calc(${prevPct}% - 4px)` }}
                            title={`Base (${baseMonthLabel}): ${prevVal.toFixed(2)} km/l`}
                            className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white shadow-2xs"
                          />
                        )}
                        {idealVal > 0 && (
                          <span
                            style={{ left: `${idealPct}%` }}
                            title={`Meta Ideal: ${idealVal.toFixed(1)} km/l`}
                            className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-emerald-600"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 4: Multi-Line Trajectory Chart (Continuous Month-to-Month Curves per Car / Driver / Sector) */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-3.5 py-2 bg-gradient-to-r from-[#012499] to-[#0231cc] text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <LineChart className="w-4 h-4 text-[#93C5FD] shrink-0" />
            <h4 className="font-display text-xs sm:text-[13px] font-bold truncate">
              Curva Comparativa Mês a Mês por {dimensionTitle} (km/l)
            </h4>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            {selectedEntityIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedEntityIds([])}
                className="px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 font-bold cursor-pointer"
              >
                Limpar seleção ({selectedEntityIds.length})
              </button>
            )}
          </div>
        </div>

        <div className="p-3">
          {/* Legend / Pin selector */}
          <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
              <span className="w-4 border-t-2 border-dashed border-slate-400" />
              Média da Frota
            </span>
            {trajectoryEntities.map((ent, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <button
                  key={`legend-${ent.id}`}
                  type="button"
                  onClick={() => toggleEntitySelection(ent.id)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 font-bold text-slate-800 cursor-pointer hover:bg-slate-100"
                >
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                  <span>{ent.title}</span>
                  {ent.status !== 'Sem base' && (
                    <span
                      className={`font-mono-tabular ${
                        ent.deltaPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {ent.deltaPct >= 0 ? '+' : ''}
                      {ent.deltaPct.toFixed(1).replace('.', ',')}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <svg
            viewBox={`0 0 ${multiW} ${multiH}`}
            className="w-full h-[200px] sm:h-[225px] overflow-visible"
            role="img"
            aria-label="Gráfico de linhas comparativo mês a mês por entidade"
          >
            {/* Horizontal grid */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = multiPadT + multiPlotH - frac * multiPlotH;
              const val = multiMinKmL + frac * multiSpan;
              return (
                <g key={frac}>
                  <line
                    x1={multiPadL}
                    x2={multiW - multiPadR}
                    y1={y}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray={frac === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={multiPadL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-500 text-[10px] font-mono-tabular"
                  >
                    {val.toFixed(1).replace('.', ',')}
                  </text>
                </g>
              );
            })}

            {/* X Axis Months + hover bands */}
            {availableMonths.map((m, mIdx) => {
              const x =
                availableMonths.length === 1
                  ? multiPadL + multiPlotW / 2
                  : multiPadL + (mIdx / (availableMonths.length - 1)) * multiPlotW;
              const isCurr = m.key === currentMonthKey;
              return (
                <g
                  key={`x-${m.key}`}
                  onMouseEnter={() => setHoveredMultiMonthIdx(mIdx)}
                  onMouseLeave={() => setHoveredMultiMonthIdx(null)}
                >
                  <line
                    x1={x}
                    x2={x}
                    y1={multiPadT}
                    y2={multiPadT + multiPlotH}
                    stroke={
                      hoveredMultiMonthIdx === mIdx
                        ? '#0231cc'
                        : isCurr
                        ? '#93C5FD'
                        : '#F1F5F9'
                    }
                    strokeWidth={hoveredMultiMonthIdx === mIdx ? 1.5 : 1}
                  />
                  <rect
                    x={x - 22}
                    y={multiPadT}
                    width={44}
                    height={multiPlotH}
                    fill="transparent"
                  />
                  <text
                    x={x}
                    y={multiH - 8}
                    textAnchor="middle"
                    className={`text-[10.5px] font-bold ${
                      isCurr
                        ? 'fill-[#0231cc]'
                        : 'fill-slate-600'
                    }`}
                  >
                    {m.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Fleet Average Dashed Curve */}
            {fleetMonthlyEvolution.length > 1 && (
              <polyline
                fill="none"
                stroke="#94A3B8"
                strokeWidth={2}
                strokeDasharray="5 4"
                points={fleetMonthlyEvolution
                  .map((m, idx) => {
                    const x = multiPadL + (idx / (fleetMonthlyEvolution.length - 1)) * multiPlotW;
                    const y =
                      multiPadT +
                      multiPlotH -
                      ((m.stat.kmL - multiMinKmL) / multiSpan) * multiPlotH;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
            )}

            {/* Selected / Top Entity Curves */}
            {trajectoryEntities.map((ent, eIdx) => {
              const color = SERIES_COLORS[eIdx % SERIES_COLORS.length];
              const pts = availableMonths
                .map((m, mIdx) => {
                  const found = ent.monthlyHistory.find((mh) => mh.monthKey === m.key);
                  if (!found || found.kmL <= 0) return null;
                  const x =
                    availableMonths.length === 1
                      ? multiPadL + multiPlotW / 2
                      : multiPadL + (mIdx / (availableMonths.length - 1)) * multiPlotW;
                  const y =
                    multiPadT +
                    multiPlotH -
                    ((found.kmL - multiMinKmL) / multiSpan) * multiPlotH;
                  return { x, y, val: found.kmL, mIdx };
                })
                .filter(Boolean) as { x: number; y: number; val: number; mIdx: number }[];

              if (pts.length === 0) return null;

              return (
                <g key={`curve-${ent.id}`}>
                  {pts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke={color}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                    />
                  )}
                  {pts.map((p) => (
                    <g key={`${ent.id}-${p.mIdx}`}>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={hoveredMultiMonthIdx === p.mIdx ? 5 : 3.6}
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth={1.4}
                      />
                      {(hoveredMultiMonthIdx === p.mIdx || p.mIdx === availableMonths.length - 1) && (
                        <text
                          x={p.x + 6}
                          y={p.y - 5}
                          fill={color}
                          className="text-[9.5px] font-extrabold font-mono-tabular"
                        >
                          {p.val.toFixed(1).replace('.', ',')}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Row 5: Visual Mini-Chart Cards Grid for ALL Filtered Entities (Mini Monthly Bar Chart + Cost/Ideal Bars) */}
      <section className="rounded-xl bg-white border border-slate-200/90 shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-xs font-extrabold text-[#012499]">
            Mini-Gráficos Individuais por {dimensionTitle} ({filteredRows.length}) — Clique para comparar na curva acima
          </h4>
          <span className="text-[11px] text-slate-500">
            Barras verdes = melhora no mês · Linha tracejada = Meta ideal
          </span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Nenhum item encontrado para os filtros aplicados.
          </div>
        ) : (
          <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filteredRows.map((row) => {
              const isSelected = selectedEntityIds.includes(row.id);
              const maxCardKmL = Math.max(
                4,
                ...row.monthlyHistory.map((mh) => Math.max(mh.kmL, mh.idealKmL))
              ) * 1.15;
              const idealLinePct = row.curr
                ? Math.min(100, (row.curr.idealKmL / maxCardKmL) * 100)
                : 0;

              return (
                <button
                  key={`card-${row.id}`}
                  type="button"
                  onClick={() => toggleEntitySelection(row.id)}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                    isSelected
                      ? 'border-[#0231cc] bg-blue-50/50 ring-2 ring-blue-200'
                      : 'border-slate-200/90 bg-slate-50/40 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[#012499] truncate flex items-center gap-1.5">
                        <span>{row.title}</span>
                        {row.hitIdeal && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {row.subtitle}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono-tabular text-xs font-extrabold ${
                          row.status === 'Melhorou'
                            ? 'text-emerald-600'
                            : row.status === 'Piorou'
                            ? 'text-rose-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {row.status === 'Sem base'
                          ? 'Sem base'
                          : `${row.deltaPct >= 0 ? '+' : ''}${row.deltaPct
                              .toFixed(1)
                              .replace('.', ',')}%`}
                      </div>
                      {row.status !== 'Sem base' && (
                        <div
                          className={`font-mono-tabular text-[10px] font-bold ${
                            row.impactoBrl >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {row.impactoBrl >= 0 ? '+' : '-'}
                          {formatCurrencyCompactBrl(Math.abs(row.impactoBrl))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mini Monthly Bar Chart with Ideal Target Line */}
                  <svg
                    viewBox="0 0 260 66"
                    className="w-full h-16 overflow-visible"
                    role="img"
                    aria-label={`Evolução mensal de ${row.title}`}
                  >
                    {idealLinePct > 0 && (
                      <line
                        x1={4}
                        x2={256}
                        y1={52 - (idealLinePct / 100) * 42}
                        y2={52 - (idealLinePct / 100) * 42}
                        stroke="#F59E0B"
                        strokeWidth={1.1}
                        strokeDasharray="3 3"
                      />
                    )}

                    {row.monthlyHistory.map((mh, idx) => {
                      const count = Math.max(1, row.monthlyHistory.length);
                      const slotW = 250 / count;
                      const barW = Math.min(24, Math.max(8, slotW * 0.58));
                      const cx = 5 + idx * slotW + slotW / 2;
                      const x = cx - barW / 2;
                      const barH = Math.max(4, (mh.kmL / maxCardKmL) * 42);
                      const y = 52 - barH;
                      const isCurr = mh.monthKey === currentMonthKey;
                      const isUp = mh.deltaPct !== null && mh.deltaPct >= 1.5;
                      const isDown = mh.deltaPct !== null && mh.deltaPct <= -1.5;
                      const fill = isCurr
                        ? '#0231cc'
                        : isUp
                        ? '#10B981'
                        : isDown
                        ? '#F43F5E'
                        : '#64748B';

                      return (
                        <g key={`${row.id}-${mh.monthKey}`}>
                          <rect
                            x={x}
                            y={y}
                            width={barW}
                            height={barH}
                            rx={3}
                            fill={fill}
                            fillOpacity={isCurr ? 1 : 0.8}
                          />
                          <text
                            x={cx}
                            y={y - 2.5}
                            textAnchor="middle"
                            className="fill-slate-700 text-[8.5px] font-bold font-mono-tabular"
                          >
                            {mh.kmL.toFixed(1).replace('.', ',')}
                          </text>
                          <text
                            x={cx}
                            y={63}
                            textAnchor="middle"
                            className={`text-[8px] font-bold ${
                              isCurr
                                ? 'fill-[#0231cc]'
                                : 'fill-slate-500'
                            }`}
                          >
                            {mh.shortLabel.split('/')[0]}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {/* Bottom visual R$/km comparison bar */}
                  <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-[10.5px] font-mono-tabular text-slate-600">
                    <span>
                      {baseMonthLabel}:{' '}
                      <strong>
                        {row.prev && row.prev.kmL > 0
                          ? `${row.prev.kmL.toFixed(2).replace('.', ',')} km/l`
                          : '—'}
                      </strong>
                    </span>
                    <span>
                      {currentMonthLabel}:{' '}
                      <strong className="text-[#012499]">
                        {row.curr && row.curr.kmL > 0
                          ? `${row.curr.kmL.toFixed(2).replace('.', ',')} km/l`
                          : '—'}
                      </strong>
                    </span>
                    <span>
                      R$/km:{' '}
                      <strong>
                        {row.curr && row.curr.custoKm > 0
                          ? `R$ ${row.curr.custoKm.toFixed(2).replace('.', ',')}`
                          : '—'}
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
