import React, { useState } from 'react';
import { CircleDot, Droplets } from 'lucide-react';

type WasteTab = 'oleo' | 'pneu';

export const WasteOilTireView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WasteTab>('oleo');

  return (
    <div className="flex-1 flex flex-col gap-3">
      <section className="flex-1 flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold tracking-[0.015em] [word-spacing:0.12em] truncate">
              1.4 · Item 1 — ÓLEO E PNEU
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 truncate mt-0.5">
              Bloco 1 · Parte 1.4 · Descarte de Resíduos da Manutenção — Aba para controle de óleo e pneu
            </p>
          </div>
        </div>

        {/* Sub-tabs: Óleo & Pneu */}
        <div className="px-5 pt-3.5 pb-2.5 border-b border-slate-200/80 bg-[#F7FAFE]">
          <nav
            aria-label="Sub-abas de Óleo e Pneu"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EAF1FA] border border-[#D6E2F2]"
          >
            <button
              type="button"
              onClick={() => setActiveTab('oleo')}
              aria-current={activeTab === 'oleo' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[34px] rounded-lg text-[0.82rem] whitespace-nowrap transition-all duration-150 cursor-pointer ${
                activeTab === 'oleo'
                  ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white font-semibold shadow-[0_2px_8px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 font-medium hover:text-[#012499] hover:bg-white/90'
              }`}
            >
              <Droplets
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeTab === 'oleo' ? 'text-blue-200' : 'text-slate-400'
                }`}
              />
              <span>Óleo</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pneu')}
              aria-current={activeTab === 'pneu' ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 min-h-[34px] rounded-lg text-[0.82rem] whitespace-nowrap transition-all duration-150 cursor-pointer ${
                activeTab === 'pneu'
                  ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white font-semibold shadow-[0_2px_8px_rgba(2,49,204,0.28)]'
                  : 'text-slate-600 font-medium hover:text-[#012499] hover:bg-white/90'
              }`}
            >
              <CircleDot
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeTab === 'pneu' ? 'text-blue-200' : 'text-slate-400'
                }`}
              />
              <span>Pneu</span>
            </button>
          </nav>
        </div>

        {/* Clean Empty State */}
        <div className="flex-1 flex flex-col items-center justify-center p-10 min-h-[320px] text-center">
          <div className="w-12 h-12 rounded-xl bg-[#EAF1FA] border border-[#CFE0F5] text-[#2455F5] flex items-center justify-center mb-3">
            {activeTab === 'oleo' ? (
              <Droplets className="w-6 h-6" />
            ) : (
              <CircleDot className="w-6 h-6" />
            )}
          </div>
          <h3 className="font-display text-base font-bold text-[#012499]">
            {activeTab === 'oleo'
              ? 'Descarte de Óleo — Aba vazia'
              : 'Descarte de Pneu — Aba vazia'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">
            {activeTab === 'oleo'
              ? 'Espaço reservado para o registro e controle de descarte de óleo da manutenção.'
              : 'Espaço reservado para o registro e controle de descarte de pneus da manutenção.'}
          </p>
        </div>
      </section>
    </div>
  );
};
