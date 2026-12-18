import React from 'react';
import { StatusPlanoGeral } from '../../types/fleet';

interface IndicadoresProps {
  total: number;
  emAndamento: number;
  concluidos: number;
  atrasados: number;
  activeStatusFilter: 'Todos' | StatusPlanoGeral;
  onSelectStatusFilter: (status: 'Todos' | StatusPlanoGeral) => void;
}

export const Indicadores: React.FC<IndicadoresProps> = ({
  total,
  emAndamento,
  concluidos,
  atrasados,
  activeStatusFilter,
  onSelectStatusFilter,
}) => {
  const items: Array<{
    key: 'Todos' | StatusPlanoGeral;
    label: string;
    value: number;
    caption: string;
    valueClass: string;
    ringClass: string;
  }> = [
    {
      key: 'Todos',
      label: 'Total de Planos',
      value: total,
      caption: 'Evidências registradas',
      valueClass: 'text-[#012499]',
      ringClass: 'border-[#2455F5] bg-[#F4F8FE]',
    },
    {
      key: 'Em andamento',
      label: 'Em Andamento',
      value: emAndamento,
      caption: 'Execução ou acompanhamento',
      valueClass: 'text-[#1445EB]',
      ringClass: 'border-[#2455F5] bg-[#F4F8FE]',
    },
    {
      key: 'Concluído',
      label: 'Concluídos',
      value: concluidos,
      caption: 'Todas as ações finalizadas',
      valueClass: 'text-emerald-700',
      ringClass: 'border-emerald-600 bg-emerald-50/40',
    },
    {
      key: 'Atrasado',
      label: 'Atrasados',
      value: atrasados,
      caption: 'Ações com prazo vencido',
      valueClass: atrasados > 0 ? 'text-rose-600' : 'text-slate-600',
      ringClass: 'border-rose-500 bg-rose-50/40',
    },
  ];

  return (
    <section aria-label="Indicadores dos planos de ação" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((item) => {
        const isActive = activeStatusFilter === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() =>
              onSelectStatusFilter(
                isActive && item.key !== 'Todos' ? 'Todos' : item.key
              )
            }
            className={`text-left rounded-xl border px-4 py-3.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2455F5]/50 ${
              isActive
                ? `${item.ringClass} shadow-sm`
                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
            }`}
          >
            <div className="text-xs font-semibold text-slate-500 truncate">
              {item.label}
            </div>
            <div
              className={`mt-1 text-2xl font-bold font-mono-tabular leading-none ${item.valueClass}`}
            >
              {item.value}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500 truncate">
              {item.caption}
            </div>
          </button>
        );
      })}
    </section>
  );
};
