import React from 'react';
import { FileSpreadsheet, RotateCcw, Search } from 'lucide-react';
import { TIPOS_MANUTENCAO_PLANO } from '../../services/planosAcaoFirestore';
import { StatusPlanoGeral, TipoManutencaoPlano } from '../../types/fleet';

interface FiltrosProps {
  veiculoSearch: string;
  tipoFilter: 'Todos' | TipoManutencaoPlano;
  statusFilter: 'Todos' | StatusPlanoGeral;
  totalFiltered: number;
  hasAnyPlans: boolean;
  onChangeVeiculoSearch: (val: string) => void;
  onChangeTipoFilter: (val: 'Todos' | TipoManutencaoPlano) => void;
  onChangeStatusFilter: (val: 'Todos' | StatusPlanoGeral) => void;
  onClearFilters: () => void;
  onExportExcel: () => void;
}

export const Filtros: React.FC<FiltrosProps> = ({
  veiculoSearch,
  tipoFilter,
  statusFilter,
  totalFiltered,
  hasAnyPlans,
  onChangeVeiculoSearch,
  onChangeTipoFilter,
  onChangeStatusFilter,
  onClearFilters,
  onExportExcel,
}) => {
  const hasActiveFilter =
    veiculoSearch.trim() !== '' || tipoFilter !== 'Todos' || statusFilter !== 'Todos';

  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3.5 border-b border-slate-100">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={veiculoSearch}
            onChange={(e) => onChangeVeiculoSearch(e.target.value)}
            placeholder="Filtrar por veículo..."
            aria-label="Filtrar por veículo"
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
          />
        </div>

        <select
          value={tipoFilter}
          onChange={(e) => onChangeTipoFilter(e.target.value as 'Todos' | TipoManutencaoPlano)}
          aria-label="Filtrar por tipo de manutenção"
          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
        >
          <option value="Todos">Todos os tipos</option>
          {TIPOS_MANUTENCAO_PLANO.map((tipo) => (
            <option key={tipo} value={tipo}>
              {tipo}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => onChangeStatusFilter(e.target.value as 'Todos' | StatusPlanoGeral)}
          aria-label="Filtrar por status do plano"
          className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
        >
          <option value="Todos">Todos os status</option>
          <option value="Em andamento">Em andamento</option>
          <option value="Concluído">Concluído</option>
          <option value="Atrasado">Atrasado</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
        {hasActiveFilter && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Limpar</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExportExcel}
          disabled={!hasAnyPlans || totalFiltered === 0}
          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
          <span>Exportar Excel</span>
        </button>
      </div>
    </div>
  );
};
