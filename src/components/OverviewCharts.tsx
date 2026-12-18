import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DashboardFilters,
  Vehicle,
  VehicleCategory,
  VehicleDocumentRecord,
} from '../types/fleet';

interface OverviewChartsProps {
  vehicles: Vehicle[];
  documents: VehicleDocumentRecord[];
  selectedTypeFilter: string;
  onSelectTypeFilter: (category: string) => void;
  statusFilter: DashboardFilters['status'];
  onSelectStatusFilter: (status: DashboardFilters['status']) => void;
}

interface DonutSlice {
  id: string;
  label: string;
  shortLabel: string;
  count: number;
  pct: number;
  color: string;
  bgTint: string;
}

const CATEGORY_STYLE: Record<
  VehicleCategory,
  { label: string; shortLabel: string; color: string; bgTint: string }
> = {
  'Caminhão': {
    label: 'Caminhão',
    shortLabel: 'Caminhão',
    color: '#2455F5',
    bgTint: 'bg-blue-50 text-[#0231cc]',
  },
  'Carga Semi-Reboque': {
    label: 'Carreta / Semi-Reboque',
    shortLabel: 'Carreta',
    color: '#F59E0B',
    bgTint: 'bg-amber-50 text-amber-800',
  },
  'Empilhadeira': {
    label: 'Empilhadeira',
    shortLabel: 'Empilhadeira',
    color: '#10B981',
    bgTint: 'bg-emerald-50 text-emerald-800',
  },
  'Frota Leve': {
    label: 'Frota Leve',
    shortLabel: 'Frota Leve',
    color: '#7C3AED',
    bgTint: 'bg-purple-50 text-purple-800',
  },
  'Tração Caminhão Trator': {
    label: 'Cavalo Trator',
    shortLabel: 'Trator',
    color: '#0EA5E9',
    bgTint: 'bg-sky-50 text-sky-800',
  },
};

const SECTOR_COLORS: Record<string, string> = {
  'Distribuição': '#2455F5',
  'Puxada': '#0EA5E9',
  'Armazém': '#10B981',
  'Vendas': '#8B5CF6',
  'Marketing': '#F59E0B',
};

const InteractiveDonutChart: React.FC<{
  slices: DonutSlice[];
  total: number;
  hoveredId: string | null;
  activeId: string | null;
  defaultCenterValue: string;
  defaultCenterLabel: string;
  defaultCenterSub?: string;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}> = ({
  slices,
  total,
  hoveredId,
  activeId,
  defaultCenterValue,
  defaultCenterLabel,
  defaultCenterSub,
  onHover,
  onSelect,
}) => {
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const nonZeroSlices = slices.filter((s) => s.count > 0);
  const hasMultiple = nonZeroSlices.length > 1;
  const gap = hasMultiple ? 3.5 : 0;

  let cumulativeOffset = 0;
  const arcs = nonZeroSlices.map((slice) => {
    const rawLength = total > 0 ? (slice.count / total) * circumference : 0;
    const drawLength = Math.max(2.5, rawLength - gap);
    const offset = cumulativeOffset;
    cumulativeOffset += rawLength;
    return {
      ...slice,
      drawLength,
      offset,
    };
  });

  const focusedId = hoveredId ?? activeId;
  const focusedSlice = focusedId
    ? slices.find((s) => s.id === focusedId) ?? null
    : null;

  return (
    <div className="relative w-40 h-40 shrink-0 select-none">
      <svg
        viewBox="0 0 160 160"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label={defaultCenterLabel}
      >
        {/* Background track */}
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#EEF2F7"
          strokeWidth={18}
        />

        {arcs.map((arc) => {
          const isFocused = focusedId === arc.id;
          const isDimmed = focusedId !== null && !isFocused;
          return (
            <circle
              key={arc.id}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={isFocused ? 22 : 18}
              strokeDasharray={`${arc.drawLength} ${circumference}`}
              strokeDashoffset={-arc.offset}
              transform="rotate(-90 80 80)"
              opacity={isDimmed ? 0.38 : 1}
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => onHover(arc.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(arc.id)}
            />
          );
        })}
      </svg>

      {/* Center Readout */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        {focusedSlice ? (
          <>
            <span
              className="font-display text-2xl font-black tabular-nums leading-none"
              style={{ color: focusedSlice.color }}
            >
              {focusedSlice.pct}%
            </span>
            <span className="text-[11px] font-extrabold text-[#012499] mt-1 leading-tight truncate max-w-[92px]">
              {focusedSlice.shortLabel}
            </span>
            <span className="text-[10px] font-mono-tabular font-semibold text-slate-500 mt-0.5">
              {focusedSlice.count} {focusedSlice.count === 1 ? 'unid.' : 'unids.'}
            </span>
          </>
        ) : (
          <>
            <span className="font-display text-2xl font-black text-[#012499] tabular-nums leading-none">
              {defaultCenterValue}
            </span>
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mt-1 leading-tight">
              {defaultCenterLabel}
            </span>
            {defaultCenterSub && (
              <span className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                {defaultCenterSub}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export const OverviewCharts: React.FC<OverviewChartsProps> = ({
  vehicles,
  documents,
  selectedTypeFilter,
  onSelectTypeFilter,
  statusFilter,
  onSelectStatusFilter,
}) => {
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);

  const totalVehicles = vehicles.length;

  const categorySlices = useMemo<DonutSlice[]>(() => {
    const counts = new Map<VehicleCategory, number>();
    for (const v of vehicles) {
      counts.set(v.category, (counts.get(v.category) ?? 0) + 1);
    }

    const orderedCategories = (Object.keys(CATEGORY_STYLE) as VehicleCategory[])
      .map((cat) => {
        const count = counts.get(cat) ?? 0;
        const meta = CATEGORY_STYLE[cat];
        return {
          id: cat,
          label: meta.label,
          shortLabel: meta.shortLabel,
          count,
          pct: totalVehicles > 0 ? Math.round((count / totalVehicles) * 100) : 0,
          color: meta.color,
          bgTint: meta.bgTint,
        };
      })
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);

    return orderedCategories;
  }, [vehicles, totalVehicles]);

  const statusData = useMemo(() => {
    const unavailable = vehicles.filter(
      (v) =>
        v.status === 'Parado' ||
        v.finalStatus?.toLowerCase().includes('manutenção')
    ).length;
    const operational = Math.max(0, totalVehicles - unavailable);
    const operationalPct =
      totalVehicles > 0 ? Math.round((operational / totalVehicles) * 100) : 0;
    const unavailablePct =
      totalVehicles > 0 ? Math.max(0, 100 - operationalPct) : 0;

    const slices: DonutSlice[] = [
      {
        id: 'Ativo',
        label: 'Operacionais',
        shortLabel: 'Operacionais',
        count: operational,
        pct: operationalPct,
        color: '#10B981',
        bgTint: 'bg-emerald-50 text-emerald-800',
      },
      {
        id: 'Parado',
        label: 'Indisponíveis / Manutenção',
        shortLabel: 'Indisponíveis',
        count: unavailable,
        pct: unavailablePct,
        color: '#F43F5E',
        bgTint: 'bg-rose-50 text-rose-800',
      },
    ];

    return {
      operational,
      unavailable,
      operationalPct,
      unavailablePct,
      slices,
    };
  }, [vehicles, totalVehicles]);

  const sectorBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of vehicles) {
      map.set(v.sector, (map.get(v.sector) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([sector, count]) => ({
        sector,
        count,
        pct: totalVehicles > 0 ? Math.round((count / totalVehicles) * 100) : 0,
        color: SECTOR_COLORS[sector] ?? '#64748B',
      }))
      .sort((a, b) => b.count - a.count);
  }, [vehicles, totalVehicles]);

  const docComplianceStats = useMemo(() => {
    const regular = documents.filter((d) => d.status === 'Regular').length;
    const totalDocs = documents.length;
    const pct = totalDocs > 0 ? Math.round((regular / totalDocs) * 100) : 100;
    return { regular, totalDocs, pct };
  }, [documents]);

  const activeCategoryFilter =
    selectedTypeFilter !== 'Todos' ? selectedTypeFilter : null;
  const activeStatusFilter = statusFilter !== 'Todos' ? statusFilter : null;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Card 1: Por Tipo de Equipamento */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xs font-extrabold text-[#012499] uppercase tracking-wider">
              Por Tipo de Equipamento
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Clique em uma categoria para filtrar a lista abaixo
            </p>
          </div>
          {activeCategoryFilter ? (
            <button
              type="button"
              onClick={() => onSelectTypeFilter('Todos')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#2455F5] text-[11px] font-bold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Mostrar todos</span>
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-mono-tabular font-bold">
              {categorySlices.length} {categorySlices.length === 1 ? 'categoria' : 'categorias'}
            </span>
          )}
        </div>

        {totalVehicles === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Nenhum equipamento cadastrado para exibir distribuição.
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
            <InteractiveDonutChart
              slices={categorySlices}
              total={totalVehicles}
              hoveredId={hoveredCategory}
              activeId={activeCategoryFilter}
              defaultCenterValue={String(totalVehicles)}
              defaultCenterLabel="Total Frota"
              onHover={setHoveredCategory}
              onSelect={(id) =>
                onSelectTypeFilter(selectedTypeFilter === id ? 'Todos' : id)
              }
            />

            <div className="flex-1 w-full space-y-2.5">
              {categorySlices.map((item) => {
                const isSelected = selectedTypeFilter === item.id;
                const isHovered = hoveredCategory === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setHoveredCategory(item.id)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onClick={() =>
                      onSelectTypeFilter(isSelected ? 'Todos' : item.id)
                    }
                    className={`w-full text-left rounded-xl px-3 py-2 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/80 border-blue-300 shadow-2xs'
                        : isHovered
                          ? 'bg-slate-50 border-slate-300'
                          : 'bg-slate-50/50 border-slate-200/70 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="inline-flex items-center gap-2 font-bold text-[#012499] min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="font-mono-tabular font-extrabold text-[#012499] shrink-0">
                        {item.count}{' '}
                        <span className="text-slate-500 font-semibold">
                          ({item.pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(item.pct, 3)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Card 2: Status Operacional & Distribuição por Setor */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xs font-extrabold text-[#012499] uppercase tracking-wider">
              Status Operacional &amp; Setores
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Disponibilidade em tempo real e divisão por operação
            </p>
          </div>
          {activeStatusFilter ? (
            <button
              type="button"
              onClick={() => onSelectStatusFilter('Todos')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#2455F5] text-[11px] font-bold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpar filtro</span>
            </button>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                statusData.operationalPct >= 90
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {statusData.operationalPct}% Disponível
            </span>
          )}
        </div>

        {totalVehicles === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            Nenhum equipamento cadastrado para exibir status.
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
            <InteractiveDonutChart
              slices={statusData.slices}
              total={totalVehicles}
              hoveredId={hoveredStatus}
              activeId={activeStatusFilter}
              defaultCenterValue={`${statusData.operationalPct}%`}
              defaultCenterLabel="Operacionais"
              defaultCenterSub={`${statusData.operational} de ${totalVehicles}`}
              onHover={setHoveredStatus}
              onSelect={(id) => {
                const nextStatus = id as DashboardFilters['status'];
                onSelectStatusFilter(
                  statusFilter === nextStatus ? 'Todos' : nextStatus
                );
              }}
            />

            <div className="flex-1 w-full space-y-3">
              {/* Operational vs Unavailable rows */}
              <div className="grid grid-cols-2 gap-2.5">
                {statusData.slices.map((slice) => {
                  const isSelected = statusFilter === slice.id;
                  return (
                    <button
                      key={slice.id}
                      type="button"
                      onMouseEnter={() => setHoveredStatus(slice.id)}
                      onMouseLeave={() => setHoveredStatus(null)}
                      onClick={() => {
                        const next = slice.id as DashboardFilters['status'];
                        onSelectStatusFilter(isSelected ? 'Todos' : next);
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-blue-300 bg-blue-50/70 shadow-2xs'
                          : 'border-slate-200/80 bg-slate-50/60 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: slice.color }}
                          />
                          {slice.shortLabel}
                        </span>
                        <span className="text-[11px] font-mono-tabular font-bold text-slate-500">
                          {slice.pct}%
                        </span>
                      </div>
                      <div
                        className="font-display text-xl font-black tabular-nums mt-1"
                        style={{ color: slice.color }}
                      >
                        {slice.count}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sector stacked bar */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#012499] uppercase tracking-wider">
                    Distribuição por Setor
                  </span>
                  <span className="font-mono-tabular font-semibold text-slate-500">
                    Docs em dia: {docComplianceStats.pct}%
                  </span>
                </div>

                {/* Stacked bar */}
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex gap-0.5">
                  {sectorBreakdown.map((sec) => (
                    <div
                      key={sec.sector}
                      title={`${sec.sector}: ${sec.count} (${sec.pct}%)`}
                      className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
                      style={{
                        width: `${Math.max((sec.count / totalVehicles) * 100, 4)}%`,
                        backgroundColor: sec.color,
                      }}
                    />
                  ))}
                </div>

                {/* Sector chips */}
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-0.5 text-[11px]">
                  {sectorBreakdown.map((sec) => (
                    <span
                      key={sec.sector}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-700"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: sec.color }}
                      />
                      <span>{sec.sector}:</span>
                      <span className="font-mono-tabular font-bold text-[#012499]">
                        {sec.count} ({sec.pct}%)
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
