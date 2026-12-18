import React, { useMemo, useState } from 'react';
import { FolderOpen, Search, Wrench, X } from 'lucide-react';
import { NavSection } from '../types/fleet';
import { PLATFORM_CARD_GRID_CLASS, PlatformCard } from './PlatformCard';

interface FerramentasHubViewProps {
  onSelectSection: (section: NavSection) => void;
  planosCount?: number;
  notasCount?: number;
  notasAlertCount?: { dueToday: number; overdue: number };
  agendaAlertCount?: { active: number; overdue: number };
  dailyAlertCount?: { pendingToday: number; urgent: number };
  manutencoesPendingCount?: number;
  inventarioCount?: number;
  motosCount?: number;
  motosAlertCount?: number;
}

interface FerramentaModuleCardConfig {
  id: NavSection;
  kicker: string;
  title: string;
  subtitle: string;
  countLabel: string;
  statusLabel: string;
  alertCount?: number;
  alertTone?: 'amber' | 'rose';
}

export const FerramentasHubView: React.FC<FerramentasHubViewProps> = ({
  onSelectSection,
  planosCount = 0,
  notasCount = 0,
  notasAlertCount,
  agendaAlertCount,
  dailyAlertCount,
  manutencoesPendingCount = 0,
  inventarioCount = 0,
  motosCount = 0,
  motosAlertCount = 0,
}) => {
  const [search, setSearch] = useState('');

  const urgentNotasCount =
    (notasAlertCount?.dueToday ?? 0) + (notasAlertCount?.overdue ?? 0);
  const urgentAgendaCount =
    (agendaAlertCount?.active ?? 0) + (agendaAlertCount?.overdue ?? 0);
  const dailyPendingCount = dailyAlertCount?.pendingToday ?? 0;
  const dailyUrgentCount = dailyAlertCount?.urgent ?? 0;

  const modules: FerramentaModuleCardConfig[] = useMemo(
    () => [
      {
        id: 'plano-acao',
        kicker: 'FERRAMENTAS · 01',
        title: 'PLANO DE AÇÃO',
        subtitle:
          'Planos de Ação 5W2H gerados com IA como evidência para o DPO Pilar Frota (Ambev)',
        countLabel: `${String(planosCount).padStart(2, '0')} reg.`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: 'notas-postadas',
        kicker: 'FERRAMENTAS · 02',
        title: 'NOTAS POSTADAS',
        subtitle:
          'Nomenclatura GD, leitura automática de Nota Fiscal (PDF/XML), boletos e controle de vencimentos',
        countLabel: `${String(notasCount).padStart(2, '0')} reg.`,
        statusLabel:
          (notasAlertCount?.overdue ?? 0) > 0
            ? 'Notas vencidas'
            : (notasAlertCount?.dueToday ?? 0) > 0
              ? 'Vence hoje'
              : 'Módulo ativo',
        alertCount: urgentNotasCount,
        alertTone: (notasAlertCount?.overdue ?? 0) > 0 ? 'rose' : 'amber',
      },
      {
        id: 'agenda',
        kicker: 'FERRAMENTAS · 03',
        title: 'AGENDA',
        subtitle:
          'Agenda operacional com data, hora e alertas programados antes do compromisso acontecer',
        countLabel:
          urgentAgendaCount > 0
            ? `${urgentAgendaCount} ativo${urgentAgendaCount > 1 ? 's' : ''}`
            : 'Ativa',
        statusLabel:
          (agendaAlertCount?.overdue ?? 0) > 0
            ? 'Atrasos na agenda'
            : (agendaAlertCount?.active ?? 0) > 0
              ? 'Alertas ativos'
              : 'Módulo ativo',
        alertCount: urgentAgendaCount,
        alertTone: (agendaAlertCount?.overdue ?? 0) > 0 ? 'rose' : 'amber',
      },
      {
        id: 'demandas-diarias',
        kicker: 'FERRAMENTAS · 04',
        title: 'DEMANDAS DIÁRIAS',
        subtitle:
          'Rotina diária com intervalo de horário, contagem de entregas hoje e reabertura automática',
        countLabel:
          dailyPendingCount > 0 ? `${dailyPendingCount} pend.` : 'Rotina',
        statusLabel: dailyUrgentCount > 0 ? 'Atenção no turno' : 'Módulo ativo',
        alertCount: dailyUrgentCount,
        alertTone: 'amber',
      },
      {
        id: 'manutencoes',
        kicker: 'FERRAMENTAS · 05',
        title: 'MANUTENÇÕES',
        subtitle:
          'Solicitações de manutenção nos veículos com validação obrigatória por foto e acompanhamento',
        countLabel:
          manutencoesPendingCount > 0
            ? `${manutencoesPendingCount} aberta${manutencoesPendingCount > 1 ? 's' : ''}`
            : 'Painel',
        statusLabel: manutencoesPendingCount > 0 ? 'Em atendimento' : 'Módulo ativo',
        alertCount: manutencoesPendingCount,
        alertTone: 'amber',
      },
      {
        id: 'inventario',
        kicker: 'FERRAMENTAS · 06',
        title: 'INVETÁRIO',
        subtitle:
          'Fluxo de registro com foto, descrição e quantidade, mais controle organizado do estoque',
        countLabel: `${String(inventarioCount).padStart(2, '0')} itens`,
        statusLabel: 'Módulo ativo',
      },
      {
        id: 'gestao-motos',
        kicker: 'FERRAMENTAS · 07',
        title: 'GESTÃO DAS MOTOS',
        subtitle:
          'Painel de manutenção das motos RN: trocas de óleo, revisões, serviços por motorista e controle de KM',
        countLabel: `${String(motosCount).padStart(2, '0')} reg.`,
        statusLabel: motosAlertCount > 0 ? 'KM de revisão vencido' : 'Módulo ativo',
        alertCount: motosAlertCount,
        alertTone: 'rose',
      },
    ],
    [
      planosCount,
      notasCount,
      urgentNotasCount,
      notasAlertCount?.overdue,
      notasAlertCount?.dueToday,
      urgentAgendaCount,
      agendaAlertCount?.overdue,
      agendaAlertCount?.active,
      dailyUrgentCount,
      dailyPendingCount,
      manutencoesPendingCount,
      inventarioCount,
      motosCount,
      motosAlertCount,
    ]
  );

  const query = search.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!query) return modules;
    return modules.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.kicker.toLowerCase().includes(query) ||
        m.subtitle.toLowerCase().includes(query)
    );
  }, [modules, query]);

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
              <Wrench className="w-5 h-5 sm:w-6 sm:h-6 text-[#93C5FD]" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tracking-wide text-[#93C5FD]">
                <span>Operação Diária</span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span className="font-mono-tabular text-blue-100/90">
                  {String(modules.length).padStart(2, '0')} ferramentas disponíveis
                </span>
              </div>

              <h2 className="font-display text-lg sm:text-[1.42rem] font-bold text-white tracking-[0.015em] [word-spacing:0.14em] leading-tight mt-0.5">
                FERRAMENTAS DA FROTA
              </h2>

              <p className="text-xs sm:text-[0.82rem] text-blue-100/85 mt-0.5 leading-snug max-w-2xl">
                Selecione uma ferramenta abaixo para abrir Plano de Ação, Notas Postadas, Agenda, Demandas Diárias, Manutenções, Invetário ou Gestão das Motos.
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
                placeholder="Filtrar em Ferramentas..."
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
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
          Ferramentas Operacionais
        </div>

        {filteredModules.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200/90 py-16 text-center space-y-2.5">
            <FolderOpen className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-slate-700">
              Nenhuma ferramenta encontrada para &quot;{search}&quot;
            </div>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-semibold text-[#0231cc] hover:underline cursor-pointer"
            >
              Limpar busca
            </button>
          </div>
        ) : (
          <div className={`${PLATFORM_CARD_GRID_CLASS} pt-2`}>
            {filteredModules.map((m) => (
              <PlatformCard
                key={m.id}
                kicker={m.kicker}
                title={m.title}
                subtitle={m.subtitle}
                countLabel={m.countLabel}
                statusLabel={m.statusLabel}
                alertCount={m.alertCount}
                alertTone={m.alertTone}
                onClick={() => onSelectSection(m.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
