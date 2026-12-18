import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  ExternalLink,
  FilterX,
  Search,
  X,
} from 'lucide-react';
import {
  BASELINE_OS_RECORDS,
  BusinessUnitKind,
  ExecutionKind,
  InteractiveOsRecord,
} from '../data/manutencaoCorretivaBaseline';
import type { CloudManutencaoCorretivaImport } from '../services/workspaceCloudSync';
import { Vehicle } from '../types/fleet';
import { downloadCSV, formatCurrencyBRL } from '../utils/formatters';

interface ControleOrcamentoCustosViewProps {
  vehicles: Vehicle[];
  persistedImport: CloudManutencaoCorretivaImport | null;
  onOpenManutencoes2123?: () => void;
}

type BillingFilter = 'all' | 'billed' | 'zero';
type VehicleChartMetric = 'totalCost' | 'avgCost' | 'osCount' | 'zeroCostOsCount';
type OffenderChartMode = 'supplier' | 'purpose';

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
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

interface VehicleCostSummaryRow {
  plate: string;
  fleetNumber: string;
  model: string;
  sector: string;
  osCount: number;
  externalOsCount: number;
  internalOsCount: number;
  externalCost: number;
  internalCost: number;
  servicesCount: number;
  totalCost: number;
  billedOsCount: number;
  zeroCostOsCount: number;
  avgCostPerOs: number;
  sharePct: number;
  topSupplier: string;
  topSupplierCost: number;
  topPurpose: string;
  topPurposeCost: number;
  monthlyCosts: number[];
  monthlyOsCounts: number[];
  supplierBreakdown: { name: string; cost: number; count: number }[];
  purposeBreakdown: { name: string; cost: number; count: number }[];
  records: InteractiveOsRecord[];
}

function formatDateTimeBr(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCompactCurrency(val: number): string {
  if (val <= 0) return '';
  if (val >= 1000) {
    return `${(val / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return `${Math.round(val)}`;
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

export const ControleOrcamentoCustosView: React.FC<ControleOrcamentoCustosViewProps> = ({
  vehicles,
  persistedImport,
  onOpenManutencoes2123,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'3.2.2'>('3.2.2');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [unitFilter, setUnitFilter] = useState<BusinessUnitKind | 'all'>('all');
  const [executionFilter, setExecutionFilter] = useState<ExecutionKind | 'all'>('all');
  const [supplierFilter, setSupplierFilter] = useState<string | null>(null);
  const [purposeFilter, setPurposeFilter] = useState<string | null>(null);
  const [billingFilter, setBillingFilter] = useState<BillingFilter>('all');
  const [onlyVehiclesWithZeroCost, setOnlyVehiclesWithZeroCost] = useState(false);

  const [vehicleChartMetric, setVehicleChartMetric] = useState<VehicleChartMetric>('totalCost');
  const [offenderMode, setOffenderMode] = useState<OffenderChartMode>('supplier');
  const [selectedPlate, setSelectedPlate] = useState<string | null>(null);

  const sourceRecords = useMemo<InteractiveOsRecord[]>(
    () => persistedImport?.records ?? BASELINE_OS_RECORDS,
    [persistedImport]
  );

  const vehicleByPlate = useMemo(() => {
    const map = new Map<string, Vehicle>();
    vehicles.forEach((v) => {
      const normalized = v.plate.trim().toUpperCase();
      if (normalized) map.set(normalized, v);
    });
    return map;
  }, [vehicles]);

  const availableMonths = useMemo(() => {
    const set = new Set<number>();
    sourceRecords.forEach((r) => {
      if (Number.isInteger(r.monthIdx) && r.monthIdx >= 0 && r.monthIdx <= 11) {
        set.add(r.monthIdx);
      }
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [sourceRecords]);

  // Base filtrada sem filtro de mês para o gráfico mensal não "sumir" com os demais meses quando 1 mês está selecionado
  const recordsIgnoringMonth = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceRecords.filter((r) => {
      if (unitFilter !== 'all' && r.businessUnit !== unitFilter) return false;
      if (executionFilter !== 'all' && r.execution !== executionFilter) return false;
      if (supplierFilter && r.supplier !== supplierFilter) return false;
      if (purposeFilter && r.purpose !== purposeFilter) return false;
      if (billingFilter === 'billed' && r.cost <= 0) return false;
      if (billingFilter === 'zero' && r.cost > 0) return false;

      if (q) {
        const veh = vehicleByPlate.get(r.plate.trim().toUpperCase());
        const matchesPlate = r.plate.toLowerCase().includes(q);
        const matchesSupplier = r.supplier.toLowerCase().includes(q);
        const matchesPurpose = r.purpose.toLowerCase().includes(q);
        const matchesOs = r.osNumber.toLowerCase().includes(q);
        const matchesModel = veh?.model?.toLowerCase().includes(q) ?? false;
        const matchesFleet = veh?.fleetNumber?.toLowerCase().includes(q) ?? false;
        if (
          !matchesPlate &&
          !matchesSupplier &&
          !matchesPurpose &&
          !matchesOs &&
          !matchesModel &&
          !matchesFleet
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    sourceRecords,
    unitFilter,
    executionFilter,
    supplierFilter,
    purposeFilter,
    billingFilter,
    searchQuery,
    vehicleByPlate,
  ]);

  const filteredOsRecords = useMemo(() => {
    if (monthFilter === 'all') return recordsIgnoringMonth;
    return recordsIgnoringMonth.filter((r) => r.monthIdx === monthFilter);
  }, [recordsIgnoringMonth, monthFilter]);

  const monthlyChartData = useMemo(() => {
    const monthsToShow =
      availableMonths.length > 0 ? availableMonths : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const items = monthsToShow.map((mIdx) => {
      const subset = recordsIgnoringMonth.filter((r) => r.monthIdx === mIdx);
      const cost = subset.reduce((s, r) => s + r.cost, 0);
      const osCount = subset.length;
      const zeroCount = subset.filter((r) => r.cost <= 0).length;
      return {
        monthIdx: mIdx,
        label: MONTH_LABELS[mIdx] ?? `M${mIdx + 1}`,
        fullLabel: MONTH_FULL[mIdx] ?? `Mês ${mIdx + 1}`,
        cost: Math.round(cost * 100) / 100,
        osCount,
        zeroCount,
      };
    });
    const maxCost = Math.max(...items.map((i) => i.cost), 1);
    return { items, maxCost };
  }, [recordsIgnoringMonth, availableMonths]);

  const { vehicleRows, totals, executionBreakdown, unitBreakdown, supplierOffenders, purposeOffenders } =
    useMemo(() => {
      const grouped = new Map<
        string,
        {
          records: InteractiveOsRecord[];
          externalOsCount: number;
          internalOsCount: number;
          externalCost: number;
          internalCost: number;
          servicesCount: number;
          totalCost: number;
          billedOsCount: number;
          zeroCostOsCount: number;
          monthlyCosts: number[];
          monthlyOsCounts: number[];
          supplierTotals: Map<string, { cost: number; count: number }>;
          purposeTotals: Map<string, { cost: number; count: number }>;
        }
      >();

      const unitMap = new Map<BusinessUnitKind, { cost: number; osCount: number }>([
        ['Entrega', { cost: 0, osCount: 0 }],
        ['Puxada', { cost: 0, osCount: 0 }],
        ['Vendas', { cost: 0, osCount: 0 }],
        ['Armazém', { cost: 0, osCount: 0 }],
      ]);
      const globalSupplierMap = new Map<string, { cost: number; osCount: number }>();
      const globalPurposeMap = new Map<string, { cost: number; osCount: number }>();

      let grandTotalCost = 0;
      let grandTotalServices = 0;
      let grandZeroCostOs = 0;
      let grandZeroCostInternal = 0;
      let grandZeroCostExternal = 0;
      let totalExternalCost = 0;
      let totalInternalCost = 0;
      let totalExternalOs = 0;
      let totalInternalOs = 0;

      filteredOsRecords.forEach((r) => {
        const plate = r.plate.trim().toUpperCase() || 'SEM PLACA';
        if (!grouped.has(plate)) {
          grouped.set(plate, {
            records: [],
            externalOsCount: 0,
            internalOsCount: 0,
            externalCost: 0,
            internalCost: 0,
            servicesCount: 0,
            totalCost: 0,
            billedOsCount: 0,
            zeroCostOsCount: 0,
            monthlyCosts: Array(12).fill(0),
            monthlyOsCounts: Array(12).fill(0),
            supplierTotals: new Map(),
            purposeTotals: new Map(),
          });
        }

        const bucket = grouped.get(plate)!;
        bucket.records.push(r);
        if (r.execution === 'Externa') {
          bucket.externalOsCount += 1;
          bucket.externalCost += r.cost;
          totalExternalOs += 1;
          totalExternalCost += r.cost;
        } else {
          bucket.internalOsCount += 1;
          bucket.internalCost += r.cost;
          totalInternalOs += 1;
          totalInternalCost += r.cost;
        }
        bucket.servicesCount += r.servicesCount || 1;
        bucket.totalCost = Math.round((bucket.totalCost + r.cost) * 100) / 100;

        if (r.cost > 0) {
          bucket.billedOsCount += 1;
        } else {
          bucket.zeroCostOsCount += 1;
          grandZeroCostOs += 1;
          if (r.execution === 'Interna') {
            grandZeroCostInternal += 1;
          } else {
            grandZeroCostExternal += 1;
          }
        }

        if (r.monthIdx >= 0 && r.monthIdx <= 11) {
          bucket.monthlyCosts[r.monthIdx] =
            Math.round((bucket.monthlyCosts[r.monthIdx] + r.cost) * 100) / 100;
          bucket.monthlyOsCounts[r.monthIdx] += 1;
        }

        const supKey = r.supplier || 'Não informado';
        const curSup = bucket.supplierTotals.get(supKey) ?? { cost: 0, count: 0 };
        bucket.supplierTotals.set(supKey, {
          cost: curSup.cost + r.cost,
          count: curSup.count + 1,
        });
        const gSup = globalSupplierMap.get(supKey) ?? { cost: 0, osCount: 0 };
        globalSupplierMap.set(supKey, {
          cost: gSup.cost + r.cost,
          osCount: gSup.osCount + 1,
        });

        const purKey = r.purpose || 'Outros Serviços';
        const curPur = bucket.purposeTotals.get(purKey) ?? { cost: 0, count: 0 };
        bucket.purposeTotals.set(purKey, {
          cost: curPur.cost + r.cost,
          count: curPur.count + 1,
        });
        const gPur = globalPurposeMap.get(purKey) ?? { cost: 0, osCount: 0 };
        globalPurposeMap.set(purKey, {
          cost: gPur.cost + r.cost,
          osCount: gPur.osCount + 1,
        });

        const curUnit = unitMap.get(r.businessUnit) ?? { cost: 0, osCount: 0 };
        unitMap.set(r.businessUnit, {
          cost: curUnit.cost + r.cost,
          osCount: curUnit.osCount + 1,
        });

        grandTotalCost = Math.round((grandTotalCost + r.cost) * 100) / 100;
        grandTotalServices += r.servicesCount || 1;
      });

      const rows: VehicleCostSummaryRow[] = Array.from(grouped.entries()).map(([plate, b]) => {
        const veh = vehicleByPlate.get(plate);
        const osCount = b.records.length;

        const supplierBreakdown = Array.from(b.supplierTotals.entries())
          .map(([name, d]) => ({ name, cost: d.cost, count: d.count }))
          .sort((a, c) => c.cost - a.cost || c.count - a.count);
        const topSup = supplierBreakdown[0];

        const purposeBreakdown = Array.from(b.purposeTotals.entries())
          .map(([name, d]) => ({ name, cost: d.cost, count: d.count }))
          .sort((a, c) => c.cost - a.cost || c.count - a.count);
        const topPur = purposeBreakdown[0];

        return {
          plate,
          fleetNumber: veh?.fleetNumber || '—',
          model: veh?.model || 'Não cadastrado',
          sector: veh?.sector || b.records[0]?.businessUnit || '—',
          osCount,
          externalOsCount: b.externalOsCount,
          internalOsCount: b.internalOsCount,
          externalCost: Math.round(b.externalCost * 100) / 100,
          internalCost: Math.round(b.internalCost * 100) / 100,
          servicesCount: b.servicesCount,
          totalCost: b.totalCost,
          billedOsCount: b.billedOsCount,
          zeroCostOsCount: b.zeroCostOsCount,
          avgCostPerOs: osCount > 0 ? b.totalCost / osCount : 0,
          sharePct: grandTotalCost > 0 ? (b.totalCost / grandTotalCost) * 100 : 0,
          topSupplier: topSup ? topSup.name : '—',
          topSupplierCost: topSup ? topSup.cost : 0,
          topPurpose: topPur ? topPur.name : '—',
          topPurposeCost: topPur ? topPur.cost : 0,
          monthlyCosts: b.monthlyCosts,
          monthlyOsCounts: b.monthlyOsCounts,
          supplierBreakdown,
          purposeBreakdown,
          records: [...b.records].sort((a, c) => c.cost - a.cost || c.monthIdx - a.monthIdx),
        };
      });

      const filteredRows = onlyVehiclesWithZeroCost
        ? rows.filter((row) => row.zeroCostOsCount > 0)
        : rows;

      const extPct = grandTotalCost > 0 ? Math.round((totalExternalCost / grandTotalCost) * 100) : 0;
      const intPct = grandTotalCost > 0 ? 100 - extPct : 0;
      const extAngle =
        grandTotalCost > 0
          ? (totalExternalCost / grandTotalCost) * 360
          : totalExternalOs + totalInternalOs > 0
            ? (totalExternalOs / (totalExternalOs + totalInternalOs)) * 360
            : 0;

      const unitItems = Array.from(unitMap.entries())
        .map(([name, data]) => ({
          name,
          cost: Math.round(data.cost * 100) / 100,
          osCount: data.osCount,
          pct: grandTotalCost > 0 ? Math.round((data.cost / grandTotalCost) * 100) : 0,
        }))
        .sort((a, b) => b.cost - a.cost || b.osCount - a.osCount);
      const maxUnitCost = Math.max(...unitItems.map((u) => u.cost), 1);

      const supItems = Array.from(globalSupplierMap.entries())
        .map(([name, data]) => ({
          name,
          cost: Math.round(data.cost * 100) / 100,
          osCount: data.osCount,
        }))
        .sort((a, b) => b.cost - a.cost || b.osCount - a.osCount)
        .slice(0, 10);
      const maxSupCost = Math.max(...supItems.map((s) => s.cost), 1);

      const purItems = Array.from(globalPurposeMap.entries())
        .map(([name, data]) => ({
          name,
          cost: Math.round(data.cost * 100) / 100,
          osCount: data.osCount,
        }))
        .sort((a, b) => b.cost - a.cost || b.osCount - a.osCount)
        .slice(0, 10);
      const maxPurCost = Math.max(...purItems.map((p) => p.cost), 1);

      return {
        vehicleRows: filteredRows,
        totals: {
          totalCost: grandTotalCost,
          totalOs: filteredOsRecords.length,
          totalServices: grandTotalServices,
          vehiclesCount: filteredRows.length,
          avgCostPerVehicle:
            filteredRows.length > 0 ? grandTotalCost / filteredRows.length : 0,
          avgCostPerOs:
            filteredOsRecords.length > 0 ? grandTotalCost / filteredOsRecords.length : 0,
          zeroCostOs: grandZeroCostOs,
          zeroCostInternal: grandZeroCostInternal,
          zeroCostExternal: grandZeroCostExternal,
        },
        executionBreakdown: {
          externalCost: Math.round(totalExternalCost * 100) / 100,
          internalCost: Math.round(totalInternalCost * 100) / 100,
          externalOs: totalExternalOs,
          internalOs: totalInternalOs,
          externalPct: extPct,
          internalPct: intPct,
          externalAngle: extAngle,
        },
        unitBreakdown: { items: unitItems, maxCost: maxUnitCost },
        supplierOffenders: { items: supItems, maxCost: maxSupCost },
        purposeOffenders: { items: purItems, maxCost: maxPurCost },
      };
    }, [filteredOsRecords, vehicleByPlate, onlyVehiclesWithZeroCost]);

  const orderedVehicleRows = useMemo(
    () =>
      [...vehicleRows].sort(
        (a, b) => b.totalCost - a.totalCost || b.osCount - a.osCount || a.plate.localeCompare(b.plate, 'pt-BR')
      ),
    [vehicleRows]
  );

  const vehicleChartRows = useMemo(() => {
    const copy = [...vehicleRows];
    copy.sort((a, b) => {
      if (vehicleChartMetric === 'avgCost') {
        return b.avgCostPerOs - a.avgCostPerOs || b.totalCost - a.totalCost;
      }
      if (vehicleChartMetric === 'osCount') {
        return b.osCount - a.osCount || b.totalCost - a.totalCost;
      }
      if (vehicleChartMetric === 'zeroCostOsCount') {
        return b.zeroCostOsCount - a.zeroCostOsCount || b.osCount - a.osCount;
      }
      return b.totalCost - a.totalCost || b.osCount - a.osCount;
    });
    const maxVal = Math.max(
      ...copy.map((r) =>
        vehicleChartMetric === 'avgCost'
          ? r.avgCostPerOs
          : vehicleChartMetric === 'osCount'
            ? r.osCount
            : vehicleChartMetric === 'zeroCostOsCount'
              ? r.zeroCostOsCount
              : r.totalCost
      ),
      1
    );
    return { items: copy, maxVal };
  }, [vehicleRows, vehicleChartMetric]);

  const selectedVehicleDetail = useMemo(
    () => orderedVehicleRows.find((r) => r.plate === selectedPlate) ?? null,
    [orderedVehicleRows, selectedPlate]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    monthFilter !== 'all' ||
    unitFilter !== 'all' ||
    executionFilter !== 'all' ||
    supplierFilter !== null ||
    purposeFilter !== null ||
    billingFilter !== 'all' ||
    onlyVehiclesWithZeroCost;

  const handleClearFilters = () => {
    setSearchQuery('');
    setMonthFilter('all');
    setUnitFilter('all');
    setExecutionFilter('all');
    setSupplierFilter(null);
    setPurposeFilter(null);
    setBillingFilter('all');
    setOnlyVehiclesWithZeroCost(false);
  };

  const handleExportAllVehiclesCsv = () => {
    const headers = [
      'Posição',
      'Placa',
      'Frota',
      'Modelo',
      'Setor / Unidade',
      'Qtd. OS',
      'OS Externas',
      'OS Internas',
      'Qtd. Serviços',
      'Custo Total (R$)',
      '% Participação',
      'Custo Médio por OS (R$)',
      'OS Sem Valor (R$ 0,00)',
      'Principal Fornecedor Ofensor',
      'Custo no Principal Fornecedor (R$)',
      'Principal Finalidade Ofensora',
      ...MONTH_LABELS.map((m) => `${m} (R$)`),
    ];

    const rows = orderedVehicleRows.map((row, idx) => [
      idx + 1,
      row.plate,
      row.fleetNumber,
      row.model,
      row.sector,
      row.osCount,
      row.externalOsCount,
      row.internalOsCount,
      row.servicesCount,
      row.totalCost.toFixed(2).replace('.', ','),
      `${row.sharePct.toFixed(1).replace('.', ',')}%`,
      row.avgCostPerOs.toFixed(2).replace('.', ','),
      row.zeroCostOsCount,
      row.topSupplier,
      row.topSupplierCost.toFixed(2).replace('.', ','),
      row.topPurpose,
      ...row.monthlyCosts.map((c) => c.toFixed(2).replace('.', ',')),
    ]);

    downloadCSV('3_2_2_custo_por_veiculo_os.csv', headers, rows);
  };

  const handleExportVehicleOsCsv = (vehicleRow: VehicleCostSummaryRow) => {
    const headers = [
      'Placa',
      'Nº OS',
      'Emissão',
      'Mês',
      'Execução',
      'Unidade de Negócio',
      'Prioridade',
      'Fornecedor',
      'Finalidade',
      'Qtd. Serviços',
      'Dias em Atraso',
      'Valor Total (R$)',
      'Observação Faturamento',
      'Resumo',
    ];

    const rows = vehicleRow.records.map((os) => [
      os.plate,
      os.osNumber,
      os.emissaoOs,
      os.monthLabel,
      os.execution,
      os.businessUnit,
      os.priority,
      os.supplier,
      os.purpose,
      os.servicesCount,
      os.delayDays,
      os.cost.toFixed(2).replace('.', ','),
      os.cost > 0 ? 'Faturada' : 'Sem valor informado (R$ 0,00)',
      os.summary,
    ]);

    downloadCSV(`3_2_2_os_veiculo_${vehicleRow.plate}.csv`, headers, rows);
  };

  const extMidAngle = executionBreakdown.externalAngle / 2;
  const intMidAngle =
    executionBreakdown.externalAngle + (360 - executionBreakdown.externalAngle) / 2;
  const extMidPos = polarToCartesian(110, 110, 68, extMidAngle);
  const intMidPos = polarToCartesian(110, 110, 68, intMidAngle);

  return (
    <div className="space-y-4 pb-8">
      {/* Cabeçalho e Sub-aba 3.2.2 */}
      <section className="rounded-2xl bg-white border border-slate-200/90 px-5 py-4 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0231cc]">Bloco 3 · Aba 3.2</span>
              <span aria-hidden="true">·</span>
              <span>
                Fonte:{' '}
                {persistedImport
                  ? `Planilha importada na 2.1.2.3 (${persistedImport.fileName}${
                      persistedImport.importedAtIso
                        ? ` · ${formatDateTimeBr(persistedImport.importedAtIso)}`
                        : ''
                    })`
                  : 'Base oficial de OS da aba 2.1.2.3'}
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#012499] mt-0.5">
              3.2 — Controle de Orçamento/Custos
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenManutencoes2123 && (
              <button
                type="button"
                onClick={onOpenManutencoes2123}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>Abrir OS na 2.1.2.3</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportAllVehiclesCsv}
              disabled={orderedVehicleRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV ({orderedVehicleRows.length})</span>
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Sub-abas de 3.2 Controle de Orçamento/Custos"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === '3.2.2'}
              onClick={() => setActiveSubTab('3.2.2')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                activeSubTab === '3.2.2'
                  ? 'bg-[#0231cc] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3.2.2 — Dashboard de Custos por Veículo
            </button>
          </div>

          <span className="text-xs text-slate-500">
            Clique nos gráficos ou barras para filtrar o dashboard em tempo real
          </span>
        </div>
      </section>

      {/* Barra Compacta de Filtros */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar placa, frota, modelo, fornecedor ou OS..."
              className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filtrar por mês"
            value={monthFilter}
            onChange={(e) =>
              setMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
          >
            <option value="all">Todos os meses</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {MONTH_FULL[m] ?? `Mês ${m + 1}`}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por unidade de negócio"
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(
                e.target.value === 'all' ? 'all' : (e.target.value as BusinessUnitKind)
              )
            }
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
          >
            <option value="all">Todas as unidades</option>
            <option value="Entrega">Entrega</option>
            <option value="Puxada">Puxada</option>
            <option value="Vendas">Vendas</option>
            <option value="Armazém">Armazém</option>
          </select>

          <select
            aria-label="Filtrar por tipo de execução"
            value={executionFilter}
            onChange={(e) =>
              setExecutionFilter(
                e.target.value === 'all' ? 'all' : (e.target.value as ExecutionKind)
              )
            }
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
          >
            <option value="all">Execução (Interna + Externa)</option>
            <option value="Externa">Somente Externa</option>
            <option value="Interna">Somente Interna</option>
          </select>

          <select
            aria-label="Filtrar por faturamento da OS"
            value={billingFilter}
            onChange={(e) => setBillingFilter(e.target.value as BillingFilter)}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
          >
            <option value="all">Todas as OS (faturadas + R$ 0)</option>
            <option value="billed">Somente com valor (&gt; R$ 0)</option>
            <option value="zero">Somente R$ 0,00</option>
          </select>
        </div>

        {(hasActiveFilters || supplierFilter || purposeFilter || monthFilter !== 'all') && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Filtros ativos:</span>
              {monthFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setMonthFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#012499] font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <span>Mês: {MONTH_FULL[monthFilter]}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {unitFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setUnitFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#012499] font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <span>Unidade: {unitFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {executionFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setExecutionFilter('all')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#012499] font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <span>Execução: {executionFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {supplierFilter && (
                <button
                  type="button"
                  onClick={() => setSupplierFilter(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#012499] font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <span>Fornecedor: {supplierFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {purposeFilter && (
                <button
                  type="button"
                  onClick={() => setPurposeFilter(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-[#012499] font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <span>Finalidade: {purposeFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {onlyVehiclesWithZeroCost && (
                <button
                  type="button"
                  onClick={() => setOnlyVehiclesWithZeroCost(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200 cursor-pointer"
                >
                  <span>Veículos c/ OS R$ 0,00</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          </div>
        )}
      </section>

      {/* Strip de 4 KPIs Principais */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Custo Total das OS
          </div>
          <div className="mt-1 font-mono-tabular text-xl sm:text-2xl font-bold text-[#012499]">
            {formatCurrencyBRL(totals.totalCost)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {totals.vehiclesCount} {totals.vehiclesCount === 1 ? 'veículo' : 'veículos'} ·{' '}
            {executionBreakdown.externalPct}% ext / {executionBreakdown.internalPct}% int
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Volume de OS e Serviços
          </div>
          <div className="mt-1 font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900">
            {totals.totalOs} OS
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {totals.totalServices} serviços executados no recorte
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-2xs">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Ticket Médio
          </div>
          <div className="mt-1 font-mono-tabular text-xl sm:text-2xl font-bold text-slate-900">
            {formatCurrencyBRL(totals.avgCostPerVehicle)}
            <span className="text-xs font-normal text-slate-500"> / veíc.</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            Média por OS: {formatCurrencyBRL(totals.avgCostPerOs)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setOnlyVehiclesWithZeroCost((prev) => !prev)}
          className={`text-left rounded-xl border px-4 py-3.5 shadow-2xs transition-colors cursor-pointer ${
            onlyVehiclesWithZeroCost
              ? 'bg-amber-50 border-amber-400'
              : 'bg-white border-slate-200/90 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              OS Sem Valor (R$ 0,00)
            </span>
            {totals.zeroCostOs > 0 && (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            )}
          </div>
          <div
            className={`mt-1 font-mono-tabular text-xl sm:text-2xl font-bold ${
              totals.zeroCostOs > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {totals.zeroCostOs} OS
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {totals.zeroCostInternal} int · {totals.zeroCostExternal} ext ·{' '}
            <span className="text-amber-800 font-semibold">
              {onlyVehiclesWithZeroCost ? 'Filtro ativo' : 'Clique para isolar'}
            </span>
          </div>
        </button>
      </section>

      {/* Linha 1 de Gráficos: Evolução Mensal, Execução Externa/Interna (Donut) e Unidade de Negócio */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfico 1: Evolução Mensal de Custos (R$) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                EVOLUÇÃO MENSAL DE CUSTOS (R$)
              </h3>
              {monthFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setMonthFilter('all')}
                  className="text-[11px] font-bold text-[#2455F5] hover:underline cursor-pointer"
                >
                  {MONTH_FULL[monthFilter]} · limpar
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Soma de Valor Total por mês · Clique na coluna para filtrar
            </p>
          </div>

          <div className="mt-4 flex-1 flex items-end justify-between gap-1.5 h-52 pt-7 px-1">
            {monthlyChartData.items.map((item) => {
              const isSelected = monthFilter === item.monthIdx;
              const isDimmed = monthFilter !== 'all' && !isSelected;
              const barHeightPx =
                item.cost > 0
                  ? Math.max(8, Math.round((item.cost / monthlyChartData.maxCost) * 136))
                  : item.osCount > 0
                    ? 6
                    : 0;
              const compactLabel = formatCompactCurrency(item.cost);
              return (
                <button
                  key={item.monthIdx}
                  type="button"
                  onClick={() =>
                    setMonthFilter((prev) => (prev === item.monthIdx ? 'all' : item.monthIdx))
                  }
                  title={`${item.fullLabel}: ${formatCurrencyBRL(item.cost)} · ${item.osCount} OS${
                    item.zeroCount > 0 ? ` (${item.zeroCount} em R$ 0,00)` : ''
                  }`}
                  className={`flex-1 flex flex-col items-center justify-end h-full min-w-0 group cursor-pointer transition-opacity duration-150 focus-visible:outline-none ${
                    isDimmed ? 'opacity-30 hover:opacity-80' : 'opacity-100'
                  }`}
                >
                  {compactLabel ? (
                    <span className="font-mono-tabular text-[10px] font-bold text-[#012499] mb-1 leading-none whitespace-nowrap">
                      {compactLabel}
                    </span>
                  ) : item.osCount > 0 ? (
                    <span className="font-mono-tabular text-[10px] font-semibold text-amber-700 mb-1 leading-none">
                      R$0
                    </span>
                  ) : null}
                  <div
                    className={`w-full max-w-[28px] rounded-t-lg transition-all duration-150 ${
                      isSelected
                        ? 'ring-2 ring-sky-300 ring-offset-1'
                        : 'group-hover:brightness-110'
                    }`}
                    style={{
                      height: `${barHeightPx}px`,
                      background:
                        item.cost > 0
                          ? 'linear-gradient(180deg, #60A5FA 0%, #0231cc 100%)'
                          : '#F59E0B',
                    }}
                  />
                  <span
                    className={`text-[11px] font-semibold mt-1.5 leading-none px-1 py-0.5 rounded ${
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

        {/* Gráfico 2: Execução Externa vs Interna (Donut SVG) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                CUSTO POR EXECUÇÃO (EXTERNA VS. INTERNA)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Proporção financeira das OS · Clique no anel para filtrar
              </p>
            </div>
            {executionFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setExecutionFilter('all')}
                className="text-[11px] font-bold text-[#2455F5] hover:underline cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col items-center justify-center pt-2">
            <div className="w-44 h-44">
              <svg viewBox="0 0 220 220" className="w-full h-full">
                {totals.totalCost === 0 && totals.totalOs === 0 ? (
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
                    {executionBreakdown.externalAngle > 0 && (
                      <path
                        d={describeDonutArc(
                          110,
                          110,
                          executionFilter === 'Externa' ? 89 : 86,
                          52,
                          0,
                          executionBreakdown.externalAngle
                        )}
                        fill="#0231cc"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        opacity={
                          executionFilter === 'all' || executionFilter === 'Externa' ? 1 : 0.28
                        }
                        className="cursor-pointer transition-all duration-150 hover:brightness-110"
                        onClick={() =>
                          setExecutionFilter((prev) => (prev === 'Externa' ? 'all' : 'Externa'))
                        }
                      >
                        <title>{`Externa: ${formatCurrencyBRL(executionBreakdown.externalCost)} (${executionBreakdown.externalOs} OS · ${executionBreakdown.externalPct}%)`}</title>
                      </path>
                    )}

                    {360 - executionBreakdown.externalAngle > 0 && (
                      <path
                        d={describeDonutArc(
                          110,
                          110,
                          executionFilter === 'Interna' ? 89 : 86,
                          52,
                          executionBreakdown.externalAngle,
                          360
                        )}
                        fill="#38BDF8"
                        stroke="#FFFFFF"
                        strokeWidth="2.5"
                        opacity={
                          executionFilter === 'all' || executionFilter === 'Interna' ? 1 : 0.28
                        }
                        className="cursor-pointer transition-all duration-150 hover:brightness-110"
                        onClick={() =>
                          setExecutionFilter((prev) => (prev === 'Interna' ? 'all' : 'Interna'))
                        }
                      >
                        <title>{`Interna: ${formatCurrencyBRL(executionBreakdown.internalCost)} (${executionBreakdown.internalOs} OS · ${executionBreakdown.internalPct}%)`}</title>
                      </path>
                    )}

                    {executionBreakdown.externalPct >= 10 && (
                      <text
                        x={extMidPos.x}
                        y={extMidPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-white text-[12px] font-bold font-mono-tabular pointer-events-none"
                      >
                        {executionBreakdown.externalPct}%
                      </text>
                    )}

                    {executionBreakdown.internalPct >= 10 && (
                      <text
                        x={intMidPos.x}
                        y={intMidPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-slate-900 text-[12px] font-bold font-mono-tabular pointer-events-none"
                      >
                        {executionBreakdown.internalPct}%
                      </text>
                    )}
                  </>
                )}

                <text
                  x="110"
                  y="102"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-[#012499] text-[15px] font-extrabold font-mono-tabular"
                >
                  {formatCompactCurrency(totals.totalCost)
                    ? `R$ ${formatCompactCurrency(totals.totalCost)}`
                    : 'R$ 0'}
                </text>
                <text
                  x="110"
                  y="122"
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-slate-500 text-[11px] font-semibold"
                >
                  {totals.totalOs} OS
                </text>
              </svg>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 w-full text-xs">
              <button
                type="button"
                onClick={() =>
                  setExecutionFilter((prev) => (prev === 'Externa' ? 'all' : 'Externa'))
                }
                className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                  executionFilter === 'Externa'
                    ? 'border-[#0231cc] bg-blue-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0231cc] shrink-0" />
                  <span>Externa ({executionBreakdown.externalOs})</span>
                </div>
                <div className="font-mono-tabular font-bold text-[#012499] mt-0.5">
                  {formatCurrencyBRL(executionBreakdown.externalCost)}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setExecutionFilter((prev) => (prev === 'Interna' ? 'all' : 'Interna'))
                }
                className={`rounded-lg border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                  executionFilter === 'Interna'
                    ? 'border-[#38BDF8] bg-sky-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#38BDF8] shrink-0" />
                  <span>Interna ({executionBreakdown.internalOs})</span>
                </div>
                <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                  {formatCurrencyBRL(executionBreakdown.internalCost)}
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Gráfico 3: Custo por Unidade de Negócio */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#012499]">
                CUSTO POR UNIDADE DE NEGÓCIO
              </h3>
              {unitFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setUnitFilter('all')}
                  className="text-[11px] font-bold text-[#2455F5] hover:underline cursor-pointer"
                >
                  {unitFilter} · limpar
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Entrega, Puxada, Vendas e Armazém · Clique para filtrar
            </p>
          </div>

          <div className="mt-4 flex-1 flex flex-col justify-center space-y-3">
            {unitBreakdown.items.map((unit) => {
              const isSelected = unitFilter === unit.name;
              const isDimmed = unitFilter !== 'all' && !isSelected;
              const barPct =
                unit.cost > 0
                  ? Math.max(5, Math.round((unit.cost / unitBreakdown.maxCost) * 100))
                  : 0;
              return (
                <button
                  key={unit.name}
                  type="button"
                  onClick={() =>
                    setUnitFilter((prev) => (prev === unit.name ? 'all' : unit.name))
                  }
                  className={`w-full text-left rounded-lg p-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50 ring-1 ring-blue-300'
                      : isDimmed
                        ? 'opacity-35 hover:opacity-85'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">
                      {unit.name}{' '}
                      <span className="font-normal text-slate-500 font-mono-tabular">
                        ({unit.osCount} OS)
                      </span>
                    </span>
                    <span className="font-mono-tabular font-bold text-[#012499]">
                      {formatCurrencyBRL(unit.cost)}{' '}
                      <span className="text-[11px] font-normal text-slate-500">
                        ({unit.pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${barPct}%`,
                        background: 'linear-gradient(90deg, #0231cc 0%, #38BDF8 100%)',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Linha 2 de Gráficos: Relação Visual Completa de Todos os Veículos + Ofensores (Fornecedores / Finalidades) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Gráfico 4 (Principal — 7 colunas): Relação Visual de Custo por Veículo (TODOS os veículos) */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0231cc]" />
                <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                  RELAÇÃO DE CUSTO POR VEÍCULO ({vehicleChartRows.items.length} placas)
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Todos os veículos do recorte · Clique em uma placa para abrir os gráficos individuais
              </p>
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80 self-start sm:self-auto">
              {(
                [
                  { id: 'totalCost', label: 'Custo Total' },
                  { id: 'avgCost', label: 'Média / OS' },
                  { id: 'osCount', label: 'Qtd. OS' },
                  { id: 'zeroCostOsCount', label: 'OS R$ 0,00' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVehicleChartMetric(m.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    vehicleChartMetric === m.id
                      ? 'bg-[#0231cc] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {vehicleChartRows.items.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-500">
              Nenhum veículo encontrado para o filtro atual.
            </div>
          ) : (
            <div className="mt-3 max-h-[470px] overflow-y-auto pr-1 space-y-1.5">
              {vehicleChartRows.items.map((row, idx) => {
                const isSelected = selectedPlate === row.plate;
                const rawMetric =
                  vehicleChartMetric === 'avgCost'
                    ? row.avgCostPerOs
                    : vehicleChartMetric === 'osCount'
                      ? row.osCount
                      : vehicleChartMetric === 'zeroCostOsCount'
                        ? row.zeroCostOsCount
                        : row.totalCost;
                const barWidthPct =
                  rawMetric > 0
                    ? Math.max(3, Math.round((rawMetric / vehicleChartRows.maxVal) * 100))
                    : 0;

                const metricFormatted =
                  vehicleChartMetric === 'osCount'
                    ? `${row.osCount} OS`
                    : vehicleChartMetric === 'zeroCostOsCount'
                      ? `${row.zeroCostOsCount} OS R$0`
                      : formatCurrencyBRL(rawMetric);

                return (
                  <button
                    key={row.plate}
                    type="button"
                    onClick={() =>
                      setSelectedPlate((prev) => (prev === row.plate ? null : row.plate))
                    }
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-[#EEF4FC] border-[#2455F5]/60'
                        : 'border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <span className="w-6 text-right font-mono-tabular text-[11px] font-bold text-slate-400 shrink-0">
                      {idx + 1}
                    </span>

                    <div className="w-28 sm:w-36 shrink-0 min-w-0">
                      <div className="font-mono-tabular text-xs font-bold text-[#012499] truncate">
                        {row.plate}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {row.osCount} OS · {row.topPurpose}
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="h-5 w-full rounded-md bg-slate-100 overflow-hidden relative flex items-center">
                        <div
                          className="h-full rounded-md transition-all duration-200"
                          style={{
                            width: `${barWidthPct}%`,
                            background:
                              vehicleChartMetric === 'zeroCostOsCount'
                                ? 'linear-gradient(90deg, #D97706 0%, #F59E0B 100%)'
                                : isSelected
                                  ? 'linear-gradient(90deg, #012499 0%, #38BDF8 100%)'
                                  : 'linear-gradient(90deg, #0231cc 0%, #2455F5 100%)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="w-32 sm:w-36 text-right shrink-0">
                      <div className="font-mono-tabular text-xs font-bold text-slate-900">
                        {metricFormatted}
                      </div>
                      <div className="text-[10.5px] font-mono-tabular text-slate-500">
                        {row.sharePct.toFixed(1)}%
                        {row.zeroCostOsCount > 0 && vehicleChartMetric !== 'zeroCostOsCount'
                          ? ` · ${row.zeroCostOsCount} R$0`
                          : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Gráfico 5 (5 colunas): Principais Ofensores — Fornecedor ou Finalidade */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                PRINCIPAIS OFENSORES DE CUSTO
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Clique em qualquer barra para filtrar todo o dashboard
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200/80 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setOffenderMode('supplier')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  offenderMode === 'supplier'
                    ? 'bg-white text-[#012499] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fornecedores
              </button>
              <button
                type="button"
                onClick={() => setOffenderMode('purpose')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  offenderMode === 'purpose'
                    ? 'bg-white text-[#012499] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Finalidade / Sistema
              </button>
            </div>
          </div>

          <div className="mt-3 flex-1 space-y-2 max-h-[470px] overflow-y-auto pr-1">
            {(offenderMode === 'supplier' ? supplierOffenders.items : purposeOffenders.items).map(
              (item) => {
                const maxVal =
                  offenderMode === 'supplier'
                    ? supplierOffenders.maxCost
                    : purposeOffenders.maxCost;
                const isSelected =
                  offenderMode === 'supplier'
                    ? supplierFilter === item.name
                    : purposeFilter === item.name;
                const activeOther =
                  offenderMode === 'supplier' ? supplierFilter !== null : purposeFilter !== null;
                const isDimmed = activeOther && !isSelected;
                const widthPct =
                  item.cost > 0 ? Math.max(4, Math.round((item.cost / maxVal) * 100)) : 0;

                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      if (offenderMode === 'supplier') {
                        setSupplierFilter((prev) => (prev === item.name ? null : item.name));
                      } else {
                        setPurposeFilter((prev) => (prev === item.name ? null : item.name));
                      }
                    }}
                    className={`w-full rounded-xl p-2 text-left transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-blue-50 border-[#2455F5]/60'
                        : isDimmed
                          ? 'opacity-35 border-transparent hover:opacity-85'
                          : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 truncate" title={item.name}>
                        {item.name}
                      </span>
                      <span className="font-mono-tabular font-bold text-[#012499] shrink-0">
                        {formatCurrencyBRL(item.cost)} ·{' '}
                        <span className="font-normal text-slate-500">{item.osCount} OS</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${widthPct}%`,
                          background:
                            offenderMode === 'supplier'
                              ? 'linear-gradient(90deg, #0231cc 0%, #2455F5 100%)'
                              : 'linear-gradient(90deg, #0EA5E9 0%, #0231cc 100%)',
                        }}
                      />
                    </div>
                  </button>
                );
              }
            )}
          </div>
        </div>
      </section>

      {/* Painel Gráfico Individual do Veículo Selecionado */}
      {selectedVehicleDetail && (
        <section className="rounded-2xl bg-white border border-[#2455F5]/50 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="text-xs text-slate-500">
                Raio-X do Veículo · {selectedVehicleDetail.model} · Frota{' '}
                {selectedVehicleDetail.fleetNumber} · {selectedVehicleDetail.sector}
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#012499]">
                Placa {selectedVehicleDetail.plate} —{' '}
                <span className="font-mono-tabular">
                  {formatCurrencyBRL(selectedVehicleDetail.totalCost)}
                </span>{' '}
                ({selectedVehicleDetail.osCount} OS · Média{' '}
                <span className="font-mono-tabular">
                  {formatCurrencyBRL(selectedVehicleDetail.avgCostPerOs)}
                </span>
                /OS)
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportVehicleOsCsv(selectedVehicleDetail)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#0231cc]" />
                <span>Exportar OS desta placa (CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPlate(null)}
                aria-label="Fechar detalhamento do veículo"
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Gráfico Mês a Mês da Placa */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
              <div className="text-xs font-bold text-[#012499]">
                Custo Mensal da Placa {selectedVehicleDetail.plate} (R$)
              </div>
              <div className="mt-3 flex items-end justify-between gap-1.5 h-36 pt-5">
                {(() => {
                  const maxM = Math.max(...selectedVehicleDetail.monthlyCosts, 1);
                  return MONTH_LABELS.map((label, mIdx) => {
                    const cost = selectedVehicleDetail.monthlyCosts[mIdx] || 0;
                    const count = selectedVehicleDetail.monthlyOsCounts[mIdx] || 0;
                    const hPx =
                      cost > 0 ? Math.max(8, Math.round((cost / maxM) * 86)) : count > 0 ? 5 : 0;
                    return (
                      <div
                        key={label}
                        title={`${MONTH_FULL[mIdx]}: ${formatCurrencyBRL(cost)} (${count} OS)`}
                        className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                      >
                        {cost > 0 && (
                          <span className="font-mono-tabular text-[9.5px] font-bold text-[#012499] mb-1 leading-none">
                            {formatCompactCurrency(cost)}
                          </span>
                        )}
                        <div
                          className="w-full max-w-[22px] rounded-t-md"
                          style={{
                            height: `${hPx}px`,
                            background:
                              cost > 0
                                ? 'linear-gradient(180deg, #60A5FA 0%, #0231cc 100%)'
                                : '#F59E0B',
                          }}
                        />
                        <span className="text-[10px] font-semibold text-slate-500 mt-1">
                          {label}
                        </span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Ofensores da Placa */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="text-xs font-bold text-[#012499]">
                Principais Ofensores desta Placa
              </div>
              <div className="space-y-2">
                {selectedVehicleDetail.supplierBreakdown.slice(0, 4).map((sup) => {
                  const maxSup = Math.max(
                    selectedVehicleDetail.supplierBreakdown[0]?.cost || 1,
                    1
                  );
                  const wPct = sup.cost > 0 ? Math.max(6, Math.round((sup.cost / maxSup) * 100)) : 0;
                  return (
                    <div key={sup.name} className="text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-700 truncate">{sup.name}</span>
                        <span className="font-mono-tabular font-bold text-[#012499] shrink-0">
                          {formatCurrencyBRL(sup.cost)} ({sup.count} OS)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0231cc]"
                          style={{ width: `${wPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Lista de OS da Placa */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full min-w-[840px] text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Nº OS</th>
                  <th className="py-2 px-3">Emissão</th>
                  <th className="py-2 px-3">Execução</th>
                  <th className="py-2 px-3">Fornecedor</th>
                  <th className="py-2 px-3">Finalidade</th>
                  <th className="py-2 px-3 text-center">Serviços</th>
                  <th className="py-2 px-3 text-right">Valor Total</th>
                  <th className="py-2 px-3">Resumo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedVehicleDetail.records.map((os) => (
                  <tr key={os.id} className={os.cost === 0 ? 'bg-amber-50/40' : ''}>
                    <td className="py-2 px-3 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                      {os.osNumber}
                    </td>
                    <td className="py-2 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {os.emissaoOs}
                    </td>
                    <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                      {os.execution} · {os.businessUnit}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-800">{os.supplier}</td>
                    <td className="py-2 px-3 text-slate-700">{os.purpose}</td>
                    <td className="py-2 px-3 text-center font-mono-tabular text-slate-700">
                      {os.servicesCount}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                      {os.cost > 0 ? (
                        <span className="font-bold text-slate-900">
                          {formatCurrencyBRL(os.cost)}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">
                          R$ 0,00 (sem valor)
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-slate-600 max-w-[220px] truncate">
                      {os.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
