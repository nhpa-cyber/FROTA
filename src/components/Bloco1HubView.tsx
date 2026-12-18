import React, { useMemo, useState } from 'react';
import { ArrowLeft, Layers, Search, X } from 'lucide-react';
import { NavSection } from '../types/fleet';
import {
  PLATFORM_CARD_GRID_CLASS,
  PLATFORM_MAIN_CARD_GRID_CLASS,
  PlatformCard,
} from './PlatformCard';

interface Bloco1HubViewProps {
  onSelectSection: (section: NavSection) => void;
  vehiclesCount: number;
  gestaoDocumentosCount?: number;
  complianceCount: number;
  visualStandardsCount: number;
  safetyChecksCount: number;
  outOfStandardPlanCount: number;
  progressiveImprovementCount: number;
  problemStratificationCount: number;
  updatedAssetChecklistCount: number;
  qualityIvPct: number;
  repairIvPct: number;
  dtoCount: number;
  activeGroup: '1.1' | '1.2' | '1.3' | '1.4' | null;
  onSelectGroup: (group: '1.1' | '1.2' | '1.3' | '1.4' | null) => void;
}

interface ModuleCardConfig {
  id: NavSection | 'checklist-digital';
  group: '1.1' | '1.2' | '1.3' | '1.4' | null;
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel?: string;
  actionLabel?: string;
  externalUrl?: string;
}

interface Bloco1RootCardConfig {
  id: string;
  group: '1.1' | '1.2' | '1.3' | '1.4' | null;
  section?: NavSection;
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel: string;
}

const GROUP_1_1_TITLE = '1.1 — DOCUMENTOS E AUTORIZAÇÕES';
const GROUP_1_1_SUBTITLE =
  'Documentos legalizados, controle de frota, processo DPO, laudos sanitários e conformidade mensal';

const GROUP_1_2_TITLE = '1.2 — PADRÕES DE FROTA';
const GROUP_1_2_SUBTITLE =
  'Padrões de equipamentos de manuseio, padrões visuais de bloqueio e lista de requisitos de qualidade e segurança';

const GROUP_1_3_TITLE = '1.3 — CHECK LIST DA FROTA';
const GROUP_1_3_SUBTITLE =
  'Inspeções preventivas, verificação diária e conformidade operacional dos veículos da frota';

const GROUP_1_4_TITLE = '1.4 — DESCARTE DE RESÍDUOS DA MANUTENÇÃO';
const GROUP_1_4_SUBTITLE =
  'Controle de descarte de óleo usado e pneus inservíveis da manutenção da frota';

export const Bloco1HubView: React.FC<Bloco1HubViewProps> = ({
  onSelectSection,
  vehiclesCount,
  gestaoDocumentosCount = 15,
  complianceCount,
  visualStandardsCount,
  safetyChecksCount,
  outOfStandardPlanCount,
  progressiveImprovementCount,
  problemStratificationCount,
  updatedAssetChecklistCount,
  qualityIvPct,
  repairIvPct,
  dtoCount,
  activeGroup,
  onSelectGroup,
}) => {
  const [search, setSearch] = useState('');

  const modules11: ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'gestao-documentos',
        group: '1.1',
        kicker: '1.1 · ITEM 1',
        title: 'GESTÃO DE DOCUMENTOS',
        subtitle:
          'Planilha completa da frota com todas as linhas e colunas: identificação, vencimentos, FIPE, troca e checklist de 14 itens',
        countLabel: `${String(gestaoDocumentosCount).padStart(2, '0')} placas`,
      },
      {
        id: 'visao-geral',
        group: '1.1',
        kicker: '1.1 · ITEM 2',
        title: 'VISÃO GERAL E CÂMERAS',
        subtitle:
          'Acompanhamento das câmeras (status online/offline, qtd., foto, vídeo e ao vivo), cadastro da frota e bloqueio de veículos',
        countLabel: `${String(vehiclesCount).padStart(2, '0')} veíc.`,
      },
      {
        id: 'check-conformidade',
        group: '1.1',
        kicker: '1.1 · ITEM 5',
        title: 'CHECK DOCUMENTAÇÃO FORA DE CONFORMIDADE',
        subtitle:
          'Acompanhamento mensal por placa de CRLV do Ano, Cronotacógrafo, ANTT e Contrato de Locação',
        countLabel: `${String(complianceCount).padStart(2, '0')} checks`,
      },
    ],
    [gestaoDocumentosCount, vehiclesCount, complianceCount]
  );

  const modules12: ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'padroes-visuais',
        group: '1.2',
        kicker: '1.2 · ITEM 2',
        title: 'PADRÕES VISUAIS',
        subtitle:
          'Checklist de Conformidade da Frota (Caminhões, Carretas, Paleteiras) e Equipamentos de Armazém',
        countLabel: `${String(visualStandardsCount).padStart(2, '0')} val.`,
      },
      {
        id: 'lista-requisitos',
        group: '1.2',
        kicker: '1.2 · ITEM 3',
        title: 'LISTA DE REQUISITOS - QUALIDADE E SEGURANÇA',
        subtitle:
          'Check de Segurança mensal e Blitz rápidas (Entrega, Puxada e Empilhadeira)',
        countLabel: `${String(safetyChecksCount).padStart(2, '0')} placas`,
      },
      {
        id: 'plano-acao-fora-padrao',
        group: '1.2',
        kicker: '1.2 · ITEM 4',
        title: 'PLANO DE AÇÃO — FORA DO PADRÃO',
        subtitle:
          'Tratativa 5W2H, prazos e evidências para veículos e equipamentos fora do padrão (Padrões Visuais, Blitz e Checks)',
        countLabel: `${String(outOfStandardPlanCount).padStart(2, '0')} planos`,
      },
    ],
    [visualStandardsCount, safetyChecksCount, outOfStandardPlanCount]
  );

  const modules13: ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'checklist-digital',
        group: '1.3',
        kicker: '1.3 · ITEM 1',
        title: 'CHECKLIST DIGITAL',
        subtitle:
          'Painel de checklists de manutenção no Gestran (abre em nova guia)',
        countLabel: 'Gestran',
        statusLabel: 'Acesso externo',
        actionLabel: 'Abrir site',
        externalUrl:
          'https://app.gestran.com.br/apps/manutencao/checklist/dashboard',
      },
      {
        id: 'melhoria-progressiva',
        group: '1.3',
        kicker: '1.3 · ITEM 2',
        title: 'MELHORIA PROGRESSIVA',
        subtitle:
          'Padrão Gestão de Checklists DPO - Pilar Frota e documentos de melhoria contínua (Word / PDF)',
        countLabel: `${String(progressiveImprovementCount).padStart(2, '0')} arq.`,
      },
      {
        id: 'estratificacao-problemas',
        group: '1.3',
        kicker: '1.3 · ITENS 3-4',
        title: 'ESTRATIFICAÇÃO DOS PROBLEMAS',
        subtitle:
          'Estratificação por veículo/equipamento de manuseio, tipo de ocorrência, motorista/operador e criticidade',
        countLabel: `${String(problemStratificationCount).padStart(2, '0')} ocorr.`,
      },
      {
        id: 'checklist-atualizado-ativos',
        group: '1.3',
        kicker: '1.3 · ITEM 5',
        title: 'CHECKLIST ATUALIZADO DOS ATIVOS',
        subtitle:
          'Checklist atualizado com novos itens dos ativos (lasers, luzes de segregação, câmera de ré, telemetria e bloqueios)',
        countLabel: `${String(updatedAssetChecklistCount).padStart(2, '0')} itens`,
      },
      {
        id: 'qualidade-iv',
        group: '1.3',
        kicker: '1.3 · ITEM 7',
        title: 'QUALIDADE (IV)',
        subtitle:
          'Indicador de Valor (IV) para medir a qualidade dos checklists realizados: cobertura, rastreio, rigor e tratativa',
        countLabel: `IV ${qualityIvPct}%`,
      },
      {
        id: 'tempo-reparo-iv',
        group: '1.3',
        kicker: '1.3 · ITEM 8',
        title: 'TEMPO DE REPARO E ANS (IV)',
        subtitle:
          'Tempo para corrigir NOKs, resposta a defeitos críticos e aderência ao ANS nos últimos 3 meses',
        countLabel: `IV ${repairIvPct}%`,
      },
      {
        id: 'dto',
        group: '1.3',
        kicker: '1.3 · ITEM 9',
        title: 'DTO',
        subtitle:
          'Checklist Frota (19 passos) realizado pela liderança para condutores de veículos e equipamentos, com análises mensais',
        countLabel: `${String(dtoCount).padStart(2, '0')} DTO${dtoCount === 1 ? '' : 's'}`,
      },
    ],
    [
      progressiveImprovementCount,
      problemStratificationCount,
      updatedAssetChecklistCount,
      qualityIvPct,
      repairIvPct,
      dtoCount,
    ]
  );

  const modules14: ModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'descarte-oleo-pneu',
        group: '1.4',
        kicker: '1.4 · ITEM 1',
        title: 'ÓLEO E PNEU',
        subtitle:
          'Aba vazia para controle de descarte de óleo usado e pneus inservíveis da manutenção',
        countLabel: 'Vazia',
        statusLabel: 'Em preparação',
      },
    ],
    []
  );

  const allModules = useMemo(
    () => [...modules11, ...modules12, ...modules13, ...modules14],
    [modules11, modules12, modules13, modules14]
  );

  const query = search.trim().toLowerCase();

  const currentGroupModules =
    activeGroup === '1.1'
      ? modules11
      : activeGroup === '1.2'
        ? modules12
        : activeGroup === '1.3'
          ? modules13
          : activeGroup === '1.4'
            ? modules14
            : allModules;

  const filteredModules = useMemo(() => {
    if (!query) return currentGroupModules;
    if (activeGroup === '1.1' && GROUP_1_1_TITLE.toLowerCase().includes(query)) return modules11;
    if (activeGroup === '1.2' && GROUP_1_2_TITLE.toLowerCase().includes(query)) return modules12;
    if (activeGroup === '1.3' && GROUP_1_3_TITLE.toLowerCase().includes(query)) return modules13;
    if (activeGroup === '1.4' && GROUP_1_4_TITLE.toLowerCase().includes(query)) return modules14;
    return currentGroupModules.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.kicker.toLowerCase().includes(query) ||
        m.subtitle.toLowerCase().includes(query)
    );
  }, [currentGroupModules, activeGroup, modules11, modules12, modules13, modules14, query]);

  const rootGroupCards: Bloco1RootCardConfig[] = useMemo(
    () => [
      {
        id: '1.1',
        group: '1.1',
        kicker: 'BLOCO 1 · PARTE 1.1',
        title: GROUP_1_1_TITLE,
        subtitle: GROUP_1_1_SUBTITLE,
        countLabel: `${String(modules11.length).padStart(2, '0')} ${modules11.length === 1 ? 'mód.' : 'móds.'}`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: '1.2',
        group: '1.2',
        kicker: 'BLOCO 1 · PARTE 1.2',
        title: GROUP_1_2_TITLE,
        subtitle: GROUP_1_2_SUBTITLE,
        countLabel: `${String(modules12.length).padStart(2, '0')} móds.`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: '1.3',
        group: '1.3',
        kicker: 'BLOCO 1 · PARTE 1.3',
        title: GROUP_1_3_TITLE,
        subtitle: GROUP_1_3_SUBTITLE,
        countLabel: `${String(modules13.length).padStart(2, '0')} móds.`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: '1.4',
        group: '1.4',
        kicker: 'BLOCO 1 · PARTE 1.4',
        title: GROUP_1_4_TITLE,
        subtitle: GROUP_1_4_SUBTITLE,
        countLabel: `${String(modules14.length).padStart(2, '0')} mód.`,
        statusLabel: 'Módulo ativo',
      },
    ],
    [modules11.length, modules12.length, modules13.length, modules14.length]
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
    activeGroup === '1.1'
      ? GROUP_1_1_TITLE
      : activeGroup === '1.2'
        ? GROUP_1_2_TITLE
        : activeGroup === '1.3'
          ? GROUP_1_3_TITLE
          : activeGroup === '1.4'
            ? GROUP_1_4_TITLE
            : 'BLOCO 1 — DOCUMENTOS DA FROTA';

  const heroSubtitle =
    activeGroup === '1.1'
      ? 'Selecione um módulo abaixo para acessar os documentos, controles e processos da frota.'
      : activeGroup === '1.2'
        ? 'Selecione um módulo abaixo para acessar os padrões técnicos e equipamentos da frota.'
        : activeGroup === '1.3'
          ? 'Selecione um módulo abaixo para abrir os checklists e inspeções da frota.'
          : activeGroup === '1.4'
            ? 'Selecione o módulo abaixo para acessar os controles de descarte de resíduos da manutenção.'
            : 'Selecione uma categoria abaixo para abrir os módulos do Bloco 1.';

  const heroPlaceholder =
    activeGroup === '1.1'
      ? 'Filtrar em 1.1...'
      : activeGroup === '1.2'
        ? 'Filtrar em 1.2...'
        : activeGroup === '1.3'
          ? 'Filtrar em 1.3...'
          : activeGroup === '1.4'
            ? 'Filtrar em 1.4...'
            : 'Filtrar no Bloco 1...';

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
              <Layers className="w-5 h-5 sm:w-6 sm:h-6 text-[#93C5FD]" />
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
                      <span>Voltar ao Bloco 1</span>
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
                      04 seções · {allModules.length} módulos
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

          <div className="relative w-full lg:w-[19rem] shrink-0">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={heroPlaceholder}
              aria-label="Filtrar módulos no Bloco 1"
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-white text-[0.84rem] font-medium text-[#012499] placeholder:text-slate-400 border border-white/80 shadow-[0_4px_14px_rgba(0,12,48,0.18)] focus:outline-none focus:ring-2 focus:ring-[#38BDF8] transition-all"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Root Group Cards: 1.1, 1.2, 1.3 & 1.4 */}
      {showRootGroups ? (
        <section aria-label="Categorias do Bloco 1">
          <div className={PLATFORM_MAIN_CARD_GRID_CLASS}>
            {matchingRootGroups.map((group) => (
              <PlatformCard
                key={group.id}
                size="lg"
                kicker={group.kicker}
                countLabel={group.countLabel}
                title={group.title}
                subtitle={group.subtitle}
                statusLabel={group.statusLabel}
                onClick={() => {
                  if (group.section) {
                    onSelectGroup(null);
                    onSelectSection(group.section);
                  } else {
                    onSelectGroup(group.group);
                  }
                }}
              />
            ))}
          </div>
        </section>
      ) : filteredModules.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200/90 p-10 text-center shadow-[0_2px_10px_rgba(2,49,204,0.04)]">
          {query ? (
            <>
              <p className="text-sm font-semibold text-[#012499]">
                Nenhum módulo encontrado para &ldquo;{search}&rdquo;.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Tente buscar pela parte (1.1, 1.2, 1.3, 1.4), pelo item (Item 1, Itens 3-4, Item 7) ou pelo nome do módulo.
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-semibold hover:bg-[#1445EB] transition-colors cursor-pointer"
              >
                Limpar filtro
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[#012499]">
                {heroTitle} — Em preparação
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Nenhum submódulo adicionado ainda nesta aba.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSelectGroup(null);
                  setSearch('');
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] text-white text-xs font-semibold hover:bg-[#1445EB] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Bloco 1</span>
              </button>
            </>
          )}
        </div>
      ) : (
        <section aria-label={heroTitle}>
          <div className={PLATFORM_CARD_GRID_CLASS}>
            {filteredModules.map((mod) => (
              <PlatformCard
                key={mod.id}
                kicker={mod.kicker}
                countLabel={mod.countLabel}
                title={mod.title}
                subtitle={mod.subtitle}
                statusLabel={mod.statusLabel}
                actionLabel={mod.actionLabel}
                externalUrl={mod.externalUrl}
                onClick={
                  mod.externalUrl
                    ? undefined
                    : () => {
                        onSelectGroup(mod.group);
                        onSelectSection(mod.id as NavSection);
                      }
                }
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
