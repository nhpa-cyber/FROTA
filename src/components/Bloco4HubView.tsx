import React, { useMemo, useState } from 'react';
import { BarChart2, FolderOpen, Search, X } from 'lucide-react';
import { NavSection } from '../types/fleet';
import {
  PLATFORM_CARD_GRID_CLASS,
  PlatformCard,
} from './PlatformCard';

interface Bloco4HubViewProps {
  onSelectSection: (section: NavSection) => void;
}

interface Bloco4ModuleCardConfig {
  id: NavSection;
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel?: string;
}

export const Bloco4HubView: React.FC<Bloco4HubViewProps> = ({ onSelectSection }) => {
  const [search, setSearch] = useState('');

  const modules4: Bloco4ModuleCardConfig[] = useMemo(() => [], []);

  const query = search.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!query) return modules4;
    return modules4.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.kicker.toLowerCase().includes(query) ||
        m.subtitle.toLowerCase().includes(query)
    );
  }, [modules4, query]);

  return (
    <div className="flex-1 flex flex-col gap-4 py-1">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0231cc] via-[#012499] to-[#0231cc] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_26px_rgba(2,49,204,0.18)] border border-[#2956E0]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#38BDF8]/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]">
              <BarChart2 className="w-5 h-5 sm:w-6 sm:h-6 text-[#93C5FD]" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-wide text-[#93C5FD]">
                <span>Central de Gestão</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span className="font-mono-tabular text-blue-100/90">
                  {modules4.length} {modules4.length === 1 ? 'módulo disponível' : 'módulos disponíveis'}
                </span>
              </div>

              <h2 className="font-display text-lg sm:text-[1.42rem] font-bold text-white tracking-[0.015em] [word-spacing:0.14em] leading-tight mt-0.5">
                BLOCO 4 — GESTÃO AVANÇADA E GOVERNANÇA
              </h2>

              <p className="text-xs sm:text-[0.82rem] text-blue-100/85 mt-0.5 leading-snug max-w-2xl">
                Selecione um módulo abaixo para acessar os relatórios e indicadores do Bloco 4.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-white/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar no Bloco 4..."
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-white/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        {filteredModules.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200/90 py-16 px-4 text-center space-y-2.5">
            <FolderOpen className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              {query
                ? `Nenhum módulo encontrado para "${search}"`
                : 'Nenhum módulo cadastrado no Bloco 4'}
            </div>
            {query ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer"
              >
                Limpar busca
              </button>
            ) : (
              <p className="text-xs text-slate-500">
                Os módulos adicionados ao Bloco 4 aparecerão aqui.
              </p>
            )}
          </div>
        ) : (
          <div className={PLATFORM_CARD_GRID_CLASS}>
            {filteredModules.map((m) => (
              <PlatformCard
                key={m.title}
                kicker={m.kicker}
                title={m.title}
                subtitle={m.subtitle}
                countLabel={m.countLabel}
                statusLabel={m.statusLabel}
                onClick={() => onSelectSection(m.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
