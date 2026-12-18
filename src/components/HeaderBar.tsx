import React from 'react';
import {
  ArrowLeft,
  Home,
  Menu,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { NavSection } from '../types/fleet';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderBarProps {
  activeSection: NavSection;
  lastUpdated: string;
  onSelectSection: (section: NavSection) => void;
  onToggleMenu: () => void;
  userRole?: 'usuario' | 'visita';
}

const SECTION_HEADERS: Record<NavSection, { context: string; subtitle: string }> = {
  'bloco-1': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle: 'Central de módulos do Bloco 1: documentos legalizados, controle da frota, DPO e laudos',
  },
  'bloco-2': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle: 'Central de módulos do Bloco 2: confiabilidade da frota',
  },
  'bloco-3': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle: 'Central de módulos do Bloco 3: gerenciamento da frota',
  },
  'bloco-4': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle: 'Central de módulos do Bloco 4: gestão avançada e governança',
  },
  ferramentas: {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Central de ferramentas: Plano de Ação, Notas Postadas, Agenda, Demandas Diárias, Manutenções, Invetário e Gestão das Motos',
  },
  'plano-acao': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Planos de Ação 5W2H gerados com IA como evidência para o DPO Pilar Frota (Ambev)',
  },
  'notas-postadas': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Nomenclatura GD: gere nomes padronizados de Nota Fiscal (PDF/XML) e Boleto (PDF) para postagem no GD',
  },
  agenda: {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Agenda operacional com data, hora e alertas programados antes do compromisso acontecer',
  },
  'demandas-diarias': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Rotina diária com intervalo de horário, contagem de entregas hoje e reabertura automática ao virar o dia',
  },
  manutencoes: {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Solicitações de manutenção em todos os carros cadastrados com validação obrigatória por foto (aceita colar Ctrl+V)',
  },
  inventario: {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Fluxo guiado (Tirar Foto · Registrar Descrição · Registrar Quantidade) e estoque completo organizado com fotos',
  },
  'gestao-motos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Gestão de manutenção das motos RN: trocas de óleo, revisões, serviços por motorista e controle de KM',
  },
  'documentos-legalizados': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.1 · Item 1 — Pastas oficiais da frota: ANTT, Contrato de Locação Veicular, CRLV e Cronotacógrafos',
  },
  'gestao-documentos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Gestão de Documentos — Planilha completa da frota: identificação, vencimentos legais, FIPE, troca e checklist de 14 itens',
  },
  'processo-garantia': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.1 · Item 3 — Padrão DPO Ambev: Processos e diretrizes para garantir a conformidade documental da frota',
  },
  'laudo-vigilancia': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.1 · Item 4 — Laudo técnico, alvará sanitário e certidões oficiais da Vigilância Sanitária',
  },
  'check-conformidade': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.1 · Item 5 — Acompanhamento mensal de documentos obrigatórios por placa (CRLV, Cronotacógrafo, ANTT e Contrato)',
  },
  'conformidade-documental': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Aba 1.1.5 — % de não conformidade rastreado ao longo do tempo e revisado com ferramentas de gestão',
  },
  'padroes-equipamentos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.2 · Item 1 — Padrões de equipamentos de manuseio, transporte e documentos técnicos oficiais da frota',
  },
  'padroes-visuais': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.2 · Item 2 — Inspeção visual e validação por placa ou equipamento (Frota e Equipamentos de Armazém)',
  },
  'lista-requisitos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.2 · Item 3 — Lista de Requisitos - Qualidade e Segurança: Check de Segurança mensal por operação e placa',
  },
  'plano-acao-fora-padrao': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.2 · Item 4 — Plano de Ação para itens fora do padrão (Padrões Visuais, Blitz e Checks)',
  },
  'melhoria-progressiva': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Item 2 — DPO Pilar Frota: Padrão Gestão de Checklists e documentos técnicos',
  },
  'estratificacao-problemas': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Itens 3-4 — Estratificação dos Problemas: análise digital por veículo/equipamento, ocorrência, condutor e criticidade',
  },
  'checklist-atualizado-ativos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Item 5 — Checklist atualizado com novos itens dos ativos (lasers, luzes de segregação, câmera de ré, telemetria e bloqueios)',
  },
  'qualidade-iv': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Item 7 — Qualidade (IV): Indicador de Valor para medir a qualidade dos checklists realizados na plataforma',
  },
  'tempo-reparo-iv': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Item 8 — Tempo de Reparo e ANS (IV): correção de NOKs, resposta a críticos e aderência ao ANS (últimos 3 meses)',
  },
  dto: {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.3 · Item 9 — DTO: Diálogo Técnico Operacional (Checklist Frota), realização pela liderança e análises mensais',
  },
  'descarte-oleo-pneu': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 1 · Parte 1.4 · Item 1 — Descarte de Resíduos da Manutenção: Óleo e Pneu',
  },
  'visao-geral': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle: 'Bloco 1 · Parte 1.1 · Item 2 — Acompanhe em tempo real o desempenho e a documentação da frota',
  },
  cadastro: {
    context: 'Cadastro de Frota',
    subtitle: 'Bloco 1 · Parte 1.1 · Item 2 — Gerencie os veículos, especificações técnicas e importação em lote',
  },
  bloqueios: {
    context: 'Bloqueio Documental',
    subtitle:
      'Bloco 1 · Parte 1.1 · Item 2 — Processo que mantém o veículo bloqueado até regularizar documento vencido, perdido ou roubado',
  },
  documentos: {
    context: 'Vencimentos e Certidões',
    subtitle: 'Bloco 1 · Parte 1.1 · Item 2 — Monitore vencimentos de CRLV, IPVA, ANTT, Cronotacógrafo e Extintores',
  },
  evidencias: {
    context: 'Evidências Anexadas',
    subtitle: 'Bloco 1 · Parte 1.1 · Item 2 — Valide comprovantes digitais e situação documental de cada veículo',
  },
  checklists: {
    context: 'Checklists de Inspeção',
    subtitle: 'Bloco 1 · Parte 1.1 · Item 2 — Acompanhe os 15 itens de segurança e conformidade por veículo',
  },
  'politica-pecas': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · Parte 2.4 · Item 1 — Política de Peças e Reposições: documento padrão da frota (Word / PDF)',
  },
  'politica-inventario': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · Parte 2.4 · Item 2 — Política de Inventário Definida: não temos estoque na Revenda Pau Brasil Guarabira',
  },
  'ic-iv-pecas': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · Parte 2.4 · Item 6 — Acompanhamento do IC (IV): painel de cotação, catálogo histórico GESTRAN e comparativo de pneus',
  },
  'padrao-manutencao-corretiva': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.1.1 — Padrões de manutenção corretiva definidos (Entrega e Puxada / Armazém — Word / PDF)',
  },
  'padrao-manutencao-preventiva': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.2.1 — Padrões de manutenção preventiva definidos para a frota (Word / PDF)',
  },
  'padrao-socorro-rota': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.3.1 — Padrão oficial de socorro em rota e atendimento emergencial da frota (Word / PDF)',
  },
  'manutencoes-sistema-frota': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.1.2.3 — Manutenções no Sistema de Frota (Painel corretiva, KPIs e relatório)',
  },
  'pasta-p-preventiva': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · Parte 2.2 — Informação oficial de arquivo: os documentos deste item estão na Pasta P',
  },
  'plano-manutencao-preventiva-digital': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.2.3.4.5 — Ciclo baseado em KM, horas, legislação, fabricante ou histórico (o mais rigoroso)',
  },
  'acompanhamento-socorro-rota': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Acompanhamento e análise dos atendimentos em rota, tempos de resposta, metas de 2h, custos e defeitos',
  },
  'foco-cliente': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 2 · 2.5 — Foco no Cliente: Gestão de satisfação, pontualidade de entregas e feedback dos clientes',
  },
  'acompanhamento-combustivel': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 3 · 3.1.3 — Acompanhamento de Combustível: custos bruto/líquido, média km/l, eficiência, ranking e anomalias',
  },
  'controle-orcamento-custos': {
    context: 'Frota Pau Brasil – Brejo',
    subtitle:
      'Bloco 3 · 3.2 Controle de Orçamento/Custos · 3.2.2 Relação completa de custo por veículo (OS 2.1.2.3)',
  },
};

const SUB_TABS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'visao-geral', label: 'Visão Geral', icon: Home },
  { id: 'cadastro', label: 'Cadastro de Frota', icon: Truck },
  { id: 'bloqueios', label: 'Bloqueio de Veículos', icon: ShieldAlert },
];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeSection,
  lastUpdated,
  onSelectSection,
  onToggleMenu,
  userRole,
}) => {
  const { context, subtitle } = SECTION_HEADERS[activeSection];
  const isInsideSubmodule =
    activeSection !== 'bloco-1' &&
    activeSection !== 'bloco-2' &&
    activeSection !== 'bloco-3' &&
    activeSection !== 'bloco-4' &&
    activeSection !== 'ferramentas' &&
    activeSection !== 'acompanhamento-socorro-rota';
  const isFerramentasSubmodule =
    activeSection === 'plano-acao' ||
    activeSection === 'notas-postadas' ||
    activeSection === 'agenda' ||
    activeSection === 'demandas-diarias' ||
    activeSection === 'manutencoes' ||
    activeSection === 'inventario' ||
    activeSection === 'gestao-motos';
  const isBloco2Submodule =
    activeSection === 'politica-pecas' ||
    activeSection === 'politica-inventario' ||
    activeSection === 'ic-iv-pecas' ||
    activeSection === 'padrao-manutencao-corretiva' ||
    activeSection === 'padrao-manutencao-preventiva' ||
    activeSection === 'padrao-socorro-rota' ||
    activeSection === 'manutencoes-sistema-frota' ||
    activeSection === 'pasta-p-preventiva' ||
    activeSection === 'plano-manutencao-preventiva-digital' ||
    activeSection === 'acompanhamento-socorro-rota' ||
    activeSection === 'foco-cliente';
  const isBloco3Submodule =
    activeSection === 'acompanhamento-combustivel' ||
    activeSection === 'controle-orcamento-custos';

  return (
    <header className="sticky top-0 z-30 bg-gradient-to-b from-white via-white to-[#F7FAFE] border-b border-slate-200/90 shadow-[0_2px_12px_rgba(2,49,204,0.05)] px-4 sm:px-5 pt-2.5 pb-2 no-print">
      {/* Top Row: Module Title & Primary Action */}
      <div className="flex items-center justify-between gap-4 pb-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleMenu}
            aria-label="Abrir menu lateral"
            className="md:hidden p-2 -ml-1 rounded-lg text-[#012499] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2455F5]/50 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          {isInsideSubmodule && (
            <button
              type="button"
              onClick={() =>
                onSelectSection(
                  isFerramentasSubmodule
                    ? 'ferramentas'
                    : isBloco3Submodule
                      ? 'bloco-3'
                      : isBloco2Submodule
                        ? 'bloco-2'
                        : 'bloco-1'
                )
              }
              title={
                isFerramentasSubmodule
                  ? 'Voltar às Ferramentas'
                  : isBloco3Submodule
                    ? 'Voltar aos módulos do Bloco 3'
                    : isBloco2Submodule
                      ? 'Voltar aos módulos do Bloco 2'
                      : 'Voltar aos módulos do Bloco 1'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-[#EEF4FC] hover:bg-[#DFEBFB] border border-[#CFE0F5] text-[#0231cc] text-xs font-bold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2455F5]/50 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {isFerramentasSubmodule
                  ? 'Ferramentas'
                  : isBloco3Submodule
                    ? 'Bloco 3'
                    : isBloco2Submodule
                      ? 'Bloco 2'
                      : 'Bloco 1'}
              </span>
            </button>
          )}

          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-[1.22rem] font-bold text-[#012499] tracking-[0.01em] [word-spacing:0.1em] leading-tight truncate">
              <span className="text-[#1445EB]">
                {activeSection === 'bloco-1'
                  ? 'BLOCO 1 · Documentos da Frota'
                  : activeSection === 'bloco-2'
                    ? 'BLOCO 2 · Confiabilidade da Frota'
                    : activeSection === 'bloco-3'
                      ? 'BLOCO 3 · Gerenciamento da Frota'
                      : activeSection === 'bloco-4'
                        ? 'BLOCO 4 · Gestão Avançada e Governança'
                        : activeSection === 'ferramentas'
                          ? 'FERRAMENTAS · Operação Diária'
                          : activeSection === 'plano-acao'
                      ? 'Plano de Ação · 5W2H DPO'
                      : activeSection === 'notas-postadas'
                        ? 'Notas Postadas · Nomenclatura GD'
                        : activeSection === 'agenda'
                          ? 'Agenda · Compromissos e Alertas'
                          : activeSection === 'demandas-diarias'
                            ? 'Demandas Diárias · Rotina e Intervalos'
                            : activeSection === 'manutencoes'
                              ? 'Manutenções · Solicitações da Frota'
                              : activeSection === 'inventario'
                                ? 'Invetário · Registro e Estoque com Fotos'
                                : activeSection === 'gestao-motos'
                                  ? 'Gestão das Motos · Manutenção RN'
                                  : activeSection === 'acompanhamento-socorro-rota'
                                ? 'Acompanhamento Socorro em Rota'
                      : activeSection === 'documentos-legalizados'
                        ? '1.1 · Item 1 — Documentos Legalizados'
                        : activeSection === 'processo-garantia'
                          ? '1.1 · Item 3 — Processo para Garantir Documentação'
                          : activeSection === 'laudo-vigilancia'
                            ? '1.1 · Item 4 — Laudo de Vigilância Sanitária'
                            : activeSection === 'check-conformidade'
                              ? '1.1 · Item 5 — Check Documentação Fora de Conformidade'
                              : activeSection === 'padroes-equipamentos'
                                ? '1.2 · Item 1 — Padrões de Equipamentos'
                                : activeSection === 'padroes-visuais'
                                  ? '1.2 · Item 2 — Padrões Visuais'
                                  : activeSection === 'lista-requisitos'
                                    ? '1.2 · Item 3 — Lista de Requisitos - Qualidade e Segurança'
                                    : activeSection === 'melhoria-progressiva'
                                      ? '1.3 · Item 2 — Melhoria Progressiva'
                                      : activeSection === 'estratificacao-problemas'
                                        ? '1.3 · Itens 3-4 — Estratificação dos Problemas'
                                        : activeSection === 'checklist-atualizado-ativos'
                                          ? '1.3 · Item 5 — Checklist Atualizado dos Ativos'
                                          : activeSection === 'qualidade-iv'
                                          ? '1.3 · Item 7 — Qualidade (IV)'
                                          : activeSection === 'tempo-reparo-iv'
                                            ? '1.3 · Item 8 — Tempo de Reparo e ANS (IV)'
                                            : activeSection === 'dto'
                                              ? '1.3 · Item 9 — DTO'
                                              : activeSection === 'politica-pecas'
                                                ? '2.4 · Item 1 — Política de Peças e Reposições'
                                                : activeSection === 'politica-inventario'
                                                  ? '2.4 · Item 2 — Política de Inventário Definida'
                                                  : activeSection === 'ic-iv-pecas'
                                                    ? '2.4 · Item 6 — A Unidade Está Acompanhando o IC (IV)'
                                                    : activeSection === 'padrao-manutencao-corretiva'
                                                      ? '2.1.1 — Padrão de Manutenção Corretiva'
                                                      : activeSection === 'padrao-manutencao-preventiva'
                                                        ? '2.2.1 — Padrão de Manutenção Preventiva'
                                                        : activeSection === 'padrao-socorro-rota'
                                                          ? '2.3.1 — Padrão Socorro em Rota'
                                                          : activeSection === 'manutencoes-sistema-frota'
                                                            ? '2.1.2.3 — Manutenções no Sistema de Frota'
                                                            : activeSection === 'pasta-p-preventiva'
                                                              ? '2.2 · Pasta P — Manutenção Preventiva'
                                                              : activeSection === 'plano-manutencao-preventiva-digital'
                                                                ? '2.2.3.4.5 — Plano de Manutenção Ferramenta Digital'
                                                        : activeSection === 'conformidade-documental'
                                                          ? '1.1.5 — CONFORMIDADE DOCUMENTAL'
                                                          : activeSection === 'plano-acao-fora-padrao'
                                                            ? '1.2 · Item 4 — Plano de Ação — Fora do Padrão'
                                                            : activeSection === 'descarte-oleo-pneu'
                                                              ? '1.4 · Item 1 — Óleo e Pneu'
                                                              : activeSection === 'acompanhamento-combustivel'
                                                                ? '3.1.3 — Acompanhamento de Combustível'
                                                                : activeSection === 'controle-orcamento-custos'
                                                                  ? '3.2 — Controle de Orçamento/Custos · 3.2.2'
                                                                  : activeSection === 'gestao-documentos'
                                                                    ? 'Bloco 1 — Gestão de Documentos'
                                                                    : '1.1 · Item 2 — Controle de Documentos'}
              </span>
              <span className="mx-2 text-slate-300 font-normal" aria-hidden="true">
                |
              </span>
              <span>{context}</span>
            </h1>
            <p className="text-sm sm:text-[0.94rem] font-medium text-black mt-0.5 truncate leading-snug">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <PWAInstallButton />
          {userRole === 'visita' && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-xs font-black uppercase tracking-wider shadow-2xs">
              Modo Visita (Somente Leitura)
            </span>
          )}
          <span className="text-sm text-black font-medium hidden sm:inline">
            Atualizado: {lastUpdated}
          </span>
        </div>
      </div>

      {/* Sub-navigation Menu Rail (1.1 · Item 2 — Controle de Documentos) */}
      {activeSection !== 'bloco-1' &&
        activeSection !== 'bloco-2' &&
        activeSection !== 'bloco-3' &&
        activeSection !== 'bloco-4' &&
        activeSection !== 'ferramentas' &&
        activeSection !== 'plano-acao' &&
        activeSection !== 'notas-postadas' &&
        activeSection !== 'agenda' &&
        activeSection !== 'demandas-diarias' &&
        activeSection !== 'manutencoes' &&
        activeSection !== 'inventario' &&
        activeSection !== 'gestao-motos' &&
        activeSection !== 'documentos-legalizados' &&
        activeSection !== 'processo-garantia' &&
        activeSection !== 'laudo-vigilancia' &&
        activeSection !== 'check-conformidade' &&
        activeSection !== 'padroes-equipamentos' &&
        activeSection !== 'padroes-visuais' &&
        activeSection !== 'lista-requisitos' &&
        activeSection !== 'melhoria-progressiva' &&
        activeSection !== 'estratificacao-problemas' &&
        activeSection !== 'checklist-atualizado-ativos' &&
        activeSection !== 'qualidade-iv' &&
        activeSection !== 'tempo-reparo-iv' &&
        activeSection !== 'dto' &&
        activeSection !== 'politica-pecas' &&
        activeSection !== 'politica-inventario' &&
        activeSection !== 'ic-iv-pecas' &&
        activeSection !== 'padrao-manutencao-corretiva' &&
        activeSection !== 'padrao-manutencao-preventiva' &&
        activeSection !== 'padrao-socorro-rota' &&
        activeSection !== 'manutencoes-sistema-frota' &&
        activeSection !== 'pasta-p-preventiva' &&
        activeSection !== 'plano-manutencao-preventiva-digital' &&
        activeSection !== 'acompanhamento-socorro-rota' &&
        activeSection !== 'foco-cliente' &&
        activeSection !== 'acompanhamento-combustivel' &&
        activeSection !== 'controle-orcamento-custos' &&
        activeSection !== 'conformidade-documental' &&
        activeSection !== 'plano-acao-fora-padrao' &&
        activeSection !== 'descarte-oleo-pneu' &&
        activeSection !== 'gestao-documentos' && (
        <div className="pt-1.5 border-t border-slate-200/70">
          <nav
            aria-label="Subseções de 1.1 · Item 2 — Controle de Documentos"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EAF1FA] border border-[#D6E2F2] max-w-full overflow-x-auto"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectSection(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[34px] rounded-lg text-[0.82rem] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2455F5]/50 transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#2455F5] text-white font-semibold shadow-[0_2px_8px_rgba(2,49,204,0.28)]'
                      : 'text-slate-600 font-medium hover:text-[#012499] hover:bg-white/90 hover:shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 transition-colors duration-150 ${
                      isActive
                        ? 'text-blue-200'
                        : 'text-slate-400 group-hover:text-[#2455F5]'
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
};
