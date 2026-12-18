import React, { useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, LayoutGrid, Search, X } from 'lucide-react';
import { NavSection } from '../types/fleet';
import {
  PLATFORM_CARD_GRID_CLASS,
  PLATFORM_MAIN_CARD_GRID_CLASS,
  PlatformCard,
} from './PlatformCard';

interface Bloco3HubViewProps {
  onSelectSection: (section: NavSection) => void;
  activeGroup: '3.1' | '3.2' | null;
  onSelectGroup: (group: '3.1' | '3.2' | null) => void;
}

interface Bloco3ModuleCardConfig {
  id: NavSection;
  group: '3.1' | '3.2';
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel?: string;
}

interface Bloco3RootCardConfig {
  id: string;
  group: '3.1' | '3.2';
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel: string;
}

const GROUP_3_1_TITLE = '3.1 — GESTÃO DE COMBUSTÍVEL';
const GROUP_3_1_SUBTITLE =
  'Acompanhamento de combustível (3.1.3), custos líquido/bruto, consumo médio (km/l), eficiência e anomalias';

const GROUP_3_2_TITLE = '3.2 — CONTROLE DE ORÇAMENTO/CUSTOS';
const GROUP_3_2_SUBTITLE =
  'Relação de custo por veículo (3.2.2) a partir das OS da aba 2.1.2.3, média por OS, ofensores e exportação em CSV';

export const Bloco3HubView: React.FC<Bloco3HubViewProps> = ({
  onSelectSection,
  activeGroup,
  onSelectGroup,
}) => {
  const [search, setSearch] = useState('');

  const modules31: Bloco3ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'acompanhamento-combustivel',
        group: '3.1',
        kicker: 'BLOCO 3 · ABA 3.1.3',
        title: '3.1.3 ACOMPANHAMENTO DE COMBUSTÍVEL',
        subtitle:
          'Painel de abastecimentos, evolução de custos bruto/líquido, média km/l, eficiência da frota, ranking e anomalias',
        countLabel: 'Painel',
        statusLabel: 'Ativo',
      },
    ],
    []
  );

  const modules32: Bloco3ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'controle-orcamento-custos',
        group: '3.2',
        kicker: 'BLOCO 3 · ABA 3.2.2',
        title: '3.2.2 — RELAÇÃO DE CUSTO POR VEÍCULO',
        subtitle:
          'Custo total e mês a mês por placa a partir das OS da aba 2.1.2.3, quantidade de OS, ticket médio, ofensores e CSV completo',
        countLabel: 'Painel',
        statusLabel: 'Ativo',
      },
    ],
    []
  );

  const allModules = useMemo(() => [...modules31, ...modules32], [modules31, modules32]);
  const query = search.trim().toLowerCase();

  const currentGroupModules =
    activeGroup === '3.1' ? modules31 : activeGroup === '3.2' ? modules32 : allModules;

  const filteredModules = useMemo(() => {
    if (!query) return currentGroupModules;
    if (activeGroup === '3.1' && GROUP_3_1_TITLE.toLowerCase().includes(query)) {
      return modules31;
    }
    if (activeGroup === '3.2' && GROUP_3_2_TITLE.toLowerCase().includes(query)) {
      return modules32;
    }
    return currentGroupModules.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.kicker.toLowerCase().includes(query) ||
        m.subtitle.toLowerCase().includes(query) ||
        (m.id === 'acompanhamento-combustivel' &&
          ('3.1.3'.includes(query) ||
            '3.1'.includes(query) ||
            'combustivel'.includes(query) ||
            'combustível'.includes(query) ||
            'abastecimento'.includes(query))) ||
        (m.id === 'controle-orcamento-custos' &&
          ('3.2.2'.includes(query) ||
            '3.2'.includes(query) ||
            'orcamento'.includes(query) ||
            'orçamento'.includes(query) ||
            'custo'.includes(query) ||
            'custos'.includes(query) ||
            'veiculo'.includes(query) ||
            'veículo'.includes(query) ||
            '2.1.2.3'.includes(query)))
    );
  }, [currentGroupModules, activeGroup, modules31, modules32, query]);

  const rootGroupCards: Bloco3RootCardConfig[] = useMemo(
    () => [
      {
        id: '3.1',
        group: '3.1',
        kicker: 'BLOCO 3 · PARTE 3.1',
        title: GROUP_3_1_TITLE,
        subtitle: GROUP_3_1_SUBTITLE,
        countLabel: `${String(modules31.length).padStart(2, '0')} mód.`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: '3.2',
        group: '3.2',
        kicker: 'BLOCO 3 · PARTE 3.2',
        title: GROUP_3_2_TITLE,
        subtitle: GROUP_3_2_SUBTITLE,
        countLabel: `${String(modules32.length).padStart(2, '0')} mód.`,
        statusLabel: 'Módulo ativo',
      },
    ],
    [modules31.length, modules32.length]
  );

  const matchingRootGroups = useMemo(() => {
    if (!query) return rootGroupCards;
    return rootGroupCards.filter(
      (g) =>
        g.title.toLowerCase().includes(query) ||
        g.kicker.toLowerCase().includes(query) ||
        g.subtitle.toLowerCase().includes(query)
    );
  }, [rootGroupCards, query]);

  const showRootGroups =
    activeGroup === null &&
    (query.length === 0 || (matchingRootGroups.length > 0 && filteredModules.length === 0));

  const heroTitle =
    activeGroup === '3.1'
      ? GROUP_3_1_TITLE
      : activeGroup === '3.2'
        ? GROUP_3_2_TITLE
        : 'BLOCO 3 — GERENCIAMENTO DA FROTA';

  const heroSubtitle =
    activeGroup === '3.1'
      ? 'Selecione um módulo abaixo para acessar o acompanhamento de combustível e eficiência da frota.'
      : activeGroup === '3.2'
        ? 'Selecione a aba 3.2.2 abaixo para consultar a relação completa de custos por veículo.'
        : 'Selecione uma aba ou categoria abaixo para abrir os módulos do Bloco 3.';

  const heroPlaceholder =
    activeGroup === '3.1'
      ? 'Filtrar em 3.1...'
      : activeGroup === '3.2'
        ? 'Filtrar em 3.2...'
        : 'Filtrar no Bloco 3...';

  return (
    <div className="flex-1 flex flex-col gap-4 py-1">
      {/* Category Index Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0231cc] via-[#012499] to-[#0231cc] px-5 py-4 sm:px-6 sm:py-5 shadow-[0_10px_26px_rgba(2,49,204,0.18)] border border-[#2956E0]/60">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#38BDF8]/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]">
              <LayoutGrid className="w-5 h-5 sm:w-6 sm:h-6 text-[#93C5FD]" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-wide text-[#93C5FD]">
                {activeGroup !== null ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectGroup(null);
                        setSearch('');
                      }}
                      className="inline-flex items-center gap-1 text-white/90 hover:text-white transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Voltar ao Bloco 3</span>
                    </button>
                    <span aria-hidden="true" className="text-white/35">
                      ·
                    </span>
                    <span className="font-mono-tabular text-blue-100/90">
                      {currentGroupModules.length}{' '}
                      {currentGroupModules.length === 1
                        ? 'módulo disponível'
                        : 'módulos disponíveis'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>Índice da Categoria</span>
                    <span aria-hidden="true" className="text-white/35">
                      ·
                    </span>
                    <span className="font-mono-tabular text-blue-100/90">
                      {String(rootGroupCards.length).padStart(2, '0')}{' '}
                      {rootGroupCards.length === 1 ? 'seção' : 'seções'} · {allModules.length}{' '}
                      {allModules.length === 1 ? 'módulo' : 'módulos'}
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display text-lg sm:text-[1.42rem] font-bold text-white tracking-[0.015em] [word-spacing:0.14em] leading-tight mt-0.5">
                {heroTitle}
              </h2>

              <p className="text-xs sm:text-[0.82rem] text-blue-100/85 mt-0.5 leading-snug max-w-2xl">
                {heroSubtitle}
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
                placeholder={heroPlaceholder}
                className="w-full rounded-xl border border-white/20 bg-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder:text-blue-100/70 focus:bg-white focus:text-slate-900 focus:outline-none transition-all shadow-inner"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-white/70 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area: Root Group Cards or Module Cards */}
      {showRootGroups ? (
        <div className={PLATFORM_MAIN_CARD_GRID_CLASS}>
          {rootGroupCards.map((groupCard) => (
            <PlatformCard
              key={groupCard.id}
              kicker={groupCard.kicker}
              title={groupCard.title}
              subtitle={groupCard.subtitle}
              countLabel={groupCard.countLabel}
              statusLabel={groupCard.statusLabel}
              onClick={() => {
                onSelectGroup(groupCard.group);
                setSearch('');
              }}
            />
          ))}
        </div>
      ) : (
        <div className={PLATFORM_CARD_GRID_CLASS}>
          {filteredModules.map((mod) => (
            <PlatformCard
              key={mod.id}
              kicker={mod.kicker}
              title={mod.title}
              subtitle={mod.subtitle}
              countLabel={mod.countLabel}
              statusLabel={mod.statusLabel}
              onClick={() => onSelectSection(mod.id)}
            />
          ))}
          {filteredModules.length === 0 && (
            <div className="col-span-full py-16 rounded-2xl bg-white border border-slate-200/90 text-center shadow-xs">
              <FolderOpen className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <h3 className="font-display text-sm font-bold text-slate-800">
                Nenhum módulo encontrado
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Nenhum módulo corresponde à busca &quot;{search}&quot;.
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-3 px-3.5 py-1.5 rounded-lg bg-[#0231cc] text-white text-xs font-semibold hover:bg-[#012499] transition-colors cursor-pointer"
              >
                Limpar busca
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
