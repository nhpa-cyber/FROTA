import React, { useId, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutGrid,
  LogOut,
  Settings,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { NavSection } from '../types/fleet';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout?: () => void;
  onOpenSettings?: () => void;
  notasAlertCount?: { dueToday: number; overdue: number };
  agendaAlertCount?: { active: number; overdue: number };
  dailyAlertCount?: { pendingToday: number; urgent: number };
  manutencoesPendingCount?: number;
  motosAlertCount?: number;
}

const MARK_VIEWBOX = '10.2 21.7 209.0 250.7';
const MARK_PATH =
  'M175.3 41.2 L168.2 36.5 L168.0 36.8 L165.8 35.3 L150.7 28.3 L140.3 25.2 L127.7 22.7 L118.8 21.8 L106.3 21.8 L96.3 23.0 L84.0 26.0 L78.2 28.0 L66.7 33.2 L58.5 37.8 L51.0 43.3 L42.3 51.0 L35.0 59.0 L29.0 67.2 L23.3 76.7 L17.3 89.8 L13.3 103.0 L10.7 117.7 L10.3 122.3 L10.2 270.3 L10.5 272.3 L11.2 271.7 L17.0 259.3 L22.7 251.7 L31.8 243.0 L36.7 239.8 L42.3 236.8 L48.0 234.7 L56.0 232.5 L65.5 231.2 L79.8 231.5 L92.0 233.2 L99.8 233.5 L101.8 233.3 L102.8 232.3 L106.2 225.7 L108.7 217.0 L109.5 210.7 L109.2 201.7 L107.8 197.7 L106.3 195.3 L96.7 184.2 L91.3 177.2 L91.0 175.5 L91.5 175.2 L93.0 175.8 L95.2 177.7 L104.8 187.5 L111.2 193.3 L113.2 194.7 L114.5 194.7 L116.0 194.0 L120.2 191.2 L125.7 185.7 L126.7 183.3 L127.5 182.5 L128.5 182.3 L129.7 182.8 L129.5 184.2 L122.0 196.7 L120.8 199.8 L120.0 204.7 L120.0 210.3 L121.0 215.8 L126.2 230.0 L127.2 231.2 L134.7 229.8 L148.2 226.0 L157.2 222.3 L167.5 216.8 L173.0 213.3 L183.8 204.8 L190.3 198.7 L198.8 188.3 L204.5 179.5 L209.5 170.0 L213.0 161.5 L216.2 151.0 L218.0 141.7 L219.0 132.0 L219.0 120.3 L218.0 110.7 L215.0 97.0 L212.0 88.2 L209.8 83.3 L209.8 80.3 L205.2 72.2 L198.8 63.2 L191.8 55.0 L186.5 49.8ZM116.2 74.5 L124.7 77.5 L128.2 79.2 L138.2 82.5 L145.2 86.0 L147.2 87.7 L147.5 89.0 L147.0 89.7 L146.0 90.0 L136.5 90.0 L112.7 88.2 L107.7 88.2 L107.5 88.5 L108.5 89.3 L115.5 92.5 L134.7 98.5 L141.2 101.0 L152.3 106.5 L158.2 110.0 L161.2 113.2 L161.0 114.0 L159.7 115.0 L156.5 115.2 L148.7 114.5 L131.5 112.2 L132.5 112.8 L149.5 119.0 L160.2 124.2 L168.2 130.2 L168.2 136.2 L167.2 136.7 L161.8 136.2 L143.5 132.3 L130.7 130.2 L120.5 127.7 L117.2 127.3 L119.7 128.8 L128.2 132.2 L138.0 136.8 L168.0 149.5 L168.2 160.2 L167.7 160.3 L162.2 158.8 L144.3 152.3 L134.0 149.2 L121.7 146.2 L119.7 146.2 L123.5 148.2 L139.2 153.5 L154.5 160.7 L160.2 164.2 L162.5 166.5 L162.8 167.8 L160.7 170.2 L157.7 170.5 L145.3 166.8 L136.5 163.5 L136.7 164.3 L149.8 173.2 L151.7 175.2 L151.7 176.7 L150.8 177.5 L149.3 178.2 L145.7 178.8 L136.7 177.0 L117.5 170.2 L105.5 166.7 L106.2 167.8 L116.7 176.7 L120.5 179.0 L123.7 181.7 L123.2 182.5 L117.0 181.7 L115.3 181.8 L114.5 182.8 L113.8 189.2 L112.7 189.7 L111.7 188.3 L110.5 184.7 L108.0 182.2 L103.2 180.0 L94.7 175.0 L65.7 162.0 L61.5 159.0 L62.2 157.8 L66.7 157.2 L89.8 157.0 L91.8 156.7 L91.5 156.2 L63.3 147.2 L58.8 144.8 L57.3 143.3 L57.2 142.5 L57.8 141.7 L59.3 141.2 L66.8 141.0 L104.2 145.8 L107.0 145.8 L101.8 144.0 L79.8 137.8 L75.7 137.0 L64.3 133.5 L61.3 132.2 L59.7 130.8 L57.3 128.2 L57.2 127.0 L58.3 126.0 L64.2 126.2 L83.0 128.8 L101.5 132.3 L108.3 132.8 L107.0 131.8 L72.3 122.2 L66.0 120.0 L62.7 117.8 L63.3 116.7 L68.0 116.2 L82.0 116.8 L110.5 121.0 L134.0 122.8 L134.0 122.2 L128.0 119.2 L117.8 115.5 L91.0 109.2 L79.5 106.0 L71.0 103.2 L68.8 102.2 L68.0 101.2 L68.7 100.0 L73.2 98.3 L84.7 98.2 L93.7 98.7 L106.7 100.5 L124.7 102.3 L124.0 101.7 L116.5 98.2 L89.5 88.7 L84.8 86.5 L82.3 85.0 L81.7 84.2 L82.7 83.0 L87.8 81.5 L92.3 81.2 L100.5 82.2 L111.8 82.8 L124.8 84.5 L124.5 84.0 L111.7 77.7 L109.5 76.0 L109.7 75.2 L110.3 74.7Z';

export const PauBrasilTreeMark: React.FC<{
  className?: string;
  fill?: string;
  fillOpacity?: number;
  variant?: 'solid' | 'vibrant';
}> = ({
  className,
  fill = '#FFFFFF',
  fillOpacity = 1,
  variant = 'solid',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `pb-mark-grad-${uid}`;

  return (
    <svg viewBox={MARK_VIEWBOX} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      {variant === 'vibrant' && (
        <defs>
          <linearGradient id={gradId} x1="15%" y1="0%" x2="88%" y2="100%">
            <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.46" />
            <stop offset="48%" stopColor="#60A5FA" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.24" />
          </linearGradient>
        </defs>
      )}
      <path
        d={MARK_PATH}
        fill={variant === 'vibrant' ? `url(#${gradId})` : fill}
        fillOpacity={variant === 'vibrant' ? 1 : fillOpacity}
        stroke={variant === 'vibrant' ? '#93C5FD' : 'none'}
        strokeOpacity={variant === 'vibrant' ? 0.28 : 0}
        strokeWidth={variant === 'vibrant' ? 1.1 : 0}
        fillRule="evenodd"
      />
    </svg>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  onLogout,
  onOpenSettings,
  notasAlertCount,
  agendaAlertCount,
  dailyAlertCount,
  manutencoesPendingCount = 0,
  motosAlertCount = 0,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const urgentNotasCount =
    (notasAlertCount?.dueToday ?? 0) + (notasAlertCount?.overdue ?? 0);
  const urgentAgendaCount =
    (agendaAlertCount?.active ?? 0) + (agendaAlertCount?.overdue ?? 0);
  const dailyPendingCount = dailyAlertCount?.pendingToday ?? 0;
  const dailyUrgentCount = dailyAlertCount?.urgent ?? 0;

  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const isBloco1Active =
    activeSection === 'bloco-1' ||
    activeSection === 'documentos-legalizados' ||
    activeSection === 'visao-geral' ||
    activeSection === 'cadastro' ||
    activeSection === 'bloqueios' ||
    activeSection === 'documentos' ||
    activeSection === 'evidencias' ||
    activeSection === 'checklists' ||
    activeSection === 'processo-garantia' ||
    activeSection === 'laudo-vigilancia' ||
    activeSection === 'check-conformidade' ||
    activeSection === 'padroes-equipamentos' ||
    activeSection === 'padroes-visuais' ||
    activeSection === 'lista-requisitos' ||
    activeSection === 'melhoria-progressiva' ||
    activeSection === 'estratificacao-problemas' ||
    activeSection === 'checklist-atualizado-ativos' ||
    activeSection === 'qualidade-iv' ||
    activeSection === 'tempo-reparo-iv' ||
    activeSection === 'dto' ||
    activeSection === 'conformidade-documental' ||
    activeSection === 'plano-acao-fora-padrao' ||
    activeSection === 'descarte-oleo-pneu' ||
    activeSection === 'gestao-documentos';

  const isBloco2Active =
    activeSection === 'bloco-2' ||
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

  const isBloco3Active =
    activeSection === 'bloco-3' ||
    activeSection === 'acompanhamento-combustivel' ||
    activeSection === 'controle-orcamento-custos';

  const isBloco4Active = activeSection === 'bloco-4';

  const isFerramentasActive =
    activeSection === 'ferramentas' ||
    activeSection === 'plano-acao' ||
    activeSection === 'notas-postadas' ||
    activeSection === 'agenda' ||
    activeSection === 'demandas-diarias' ||
    activeSection === 'manutencoes' ||
    activeSection === 'inventario' ||
    activeSection === 'gestao-motos';

  const totalFerramentasAlerts =
    urgentNotasCount +
    urgentAgendaCount +
    dailyUrgentCount +
    manutencoesPendingCount +
    motosAlertCount;

  const sidebarContent = (
    <aside
      className={`relative flex h-full transition-all duration-200 ${
        collapsed ? 'w-20' : 'w-[14.5rem]'
      } flex-col justify-between overflow-hidden bg-gradient-to-b from-[#0231cc] via-[#0231cc] to-[#0126A8] text-white select-none`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-0 inset-x-0 bottom-[5.25rem] flex justify-center"
      >
        <div className="relative h-[clamp(3.5rem,calc(100vh-36rem),6rem)] aspect-[209/251]">
          <div
            className="animate-logo-aura absolute inset-x-2 top-3 bottom-5 rounded-full blur-lg"
            style={{
              background:
                'radial-gradient(circle at 52% 46%, rgba(56, 189, 248, 0.34) 0%, rgba(43, 134, 255, 0.22) 45%, rgba(20, 105, 242, 0) 76%)',
            }}
          />
          <PauBrasilTreeMark className="animate-logo-breathe relative w-full h-full" variant="vibrant" />
        </div>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="relative px-3 pt-3 pb-4 text-center">
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar menu"
            className="md:hidden absolute right-3 top-3 p-1.5 rounded-md text-white/75 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleSelect('bloco-1')}
            title="Voltar para o Bloco 1"
            aria-label="Voltar para o Bloco 1"
            className="mx-auto block w-full rounded-xl py-1 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] transition-colors cursor-pointer"
          >
            <div className={`mx-auto ${collapsed ? 'w-10 h-10' : 'w-[3.5rem] h-[4.2rem]'} flex items-center justify-center mb-1 transition-all`}>
              <PauBrasilTreeMark className="w-full h-full drop-shadow-[0_4px_14px_rgba(56,189,248,0.28)]" />
            </div>
            {!collapsed && (
              <>
                <div className="font-display text-[1.4rem] leading-none tracking-[0.1em] text-white whitespace-nowrap">
                  <span className="font-light">PAU</span>
                  <span className="font-extrabold">BRASIL</span>
                </div>
                <div className="font-display text-[0.84rem] font-semibold text-white/95 tracking-tight mt-1">
                  distribuidora ambev
                </div>
              </>
            )}
          </button>
        </div>

        <nav className={`px-2.5 space-y-1.5 ${collapsed ? 'px-2' : ''}`} aria-label="Navegação principal">
          {!collapsed && (
            <div className="px-2 pb-1 text-[11px] font-medium text-blue-200/60">
              Módulos
            </div>
          )}

          <button
            type="button"
            onClick={() => handleSelect('bloco-1')}
            aria-current={isBloco1Active ? 'page' : undefined}
            title="Bloco 1"
            className={`group relative w-full flex items-center ${
              collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
            } gap-3 rounded-xl text-left transition-all duration-150 cursor-pointer border ${
              isBloco1Active
                ? 'bg-gradient-to-r from-white/18 via-white/14 to-white/10 border-white/25 text-white shadow-[0_8px_20px_rgba(0,12,52,0.28)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-transparent hover:border-white/12 text-blue-100/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Layers
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isBloco1Active
                    ? 'text-[#7DD3FC]'
                    : 'text-blue-200/70 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <span className="font-display text-[0.84rem] font-bold tracking-[0.08em] leading-none truncate">
                  BLOCO 1
                </span>
              )}
            </span>

            {!collapsed && (
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-all ${
                  isBloco1Active
                    ? 'text-white opacity-95 translate-x-0.5'
                    : 'text-blue-200/45 group-hover:text-white/90 group-hover:translate-x-0.5'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('bloco-2')}
            aria-current={isBloco2Active ? 'page' : undefined}
            title="Bloco 2"
            className={`group relative w-full flex items-center ${
              collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
            } gap-3 rounded-xl text-left transition-all duration-150 cursor-pointer border ${
              isBloco2Active
                ? 'bg-gradient-to-r from-white/18 via-white/14 to-white/10 border-white/25 text-white shadow-[0_8px_20px_rgba(0,12,52,0.28)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-transparent hover:border-white/12 text-blue-100/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <ShieldCheck
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isBloco2Active
                    ? 'text-[#7DD3FC]'
                    : 'text-blue-200/70 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <span className="font-display text-[0.84rem] font-bold tracking-[0.08em] leading-none truncate">
                  BLOCO 2
                </span>
              )}
            </span>

            {!collapsed && (
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-all ${
                  isBloco2Active
                    ? 'text-white opacity-95 translate-x-0.5'
                    : 'text-blue-200/45 group-hover:text-white/90 group-hover:translate-x-0.5'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('bloco-3')}
            aria-current={isBloco3Active ? 'page' : undefined}
            title="Bloco 3 — Gerenciamento da Frota"
            className={`group relative w-full flex items-center ${
              collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
            } gap-3 rounded-xl text-left transition-all duration-150 cursor-pointer border ${
              isBloco3Active
                ? 'bg-gradient-to-r from-white/18 via-white/14 to-white/10 border-white/25 text-white shadow-[0_8px_20px_rgba(0,12,52,0.28)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-transparent hover:border-white/12 text-blue-100/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <LayoutGrid
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isBloco3Active
                    ? 'text-[#7DD3FC]'
                    : 'text-blue-200/70 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <span className="font-display text-[0.84rem] font-bold tracking-[0.08em] leading-none truncate">
                  BLOCO 3
                </span>
              )}
            </span>

            {!collapsed && (
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-all ${
                  isBloco3Active
                    ? 'text-white opacity-95 translate-x-0.5'
                    : 'text-blue-200/45 group-hover:text-white/90 group-hover:translate-x-0.5'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('bloco-4')}
            aria-current={isBloco4Active ? 'page' : undefined}
            title="Bloco 4 — Gestão Avançada e Governança"
            className={`group relative w-full flex items-center ${
              collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
            } gap-3 rounded-xl text-left transition-all duration-150 cursor-pointer border ${
              isBloco4Active
                ? 'bg-gradient-to-r from-white/18 via-white/14 to-white/10 border-white/25 text-white shadow-[0_8px_20px_rgba(0,12,52,0.28)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-transparent hover:border-white/12 text-blue-100/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <LayoutGrid
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isBloco4Active
                    ? 'text-[#7DD3FC]'
                    : 'text-blue-200/70 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <span className="font-display text-[0.84rem] font-bold tracking-[0.08em] leading-none truncate">
                  BLOCO 4
                </span>
              )}
            </span>

            {!collapsed && (
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-all ${
                  isBloco4Active
                    ? 'text-white opacity-95 translate-x-0.5'
                    : 'text-blue-200/45 group-hover:text-white/90 group-hover:translate-x-0.5'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('ferramentas')}
            aria-current={isFerramentasActive ? 'page' : undefined}
            title={
              totalFerramentasAlerts > 0
                ? `Ferramentas (${totalFerramentasAlerts} alerta(s)/pendência(s))`
                : 'Ferramentas — Plano de Ação, Notas Postadas, Agenda, Demandas, Manutenção e Invetário'
            }
            className={`group relative w-full flex items-center ${
              collapsed ? 'justify-center px-2 py-3' : 'justify-between px-3.5 py-2.5'
            } gap-3 rounded-xl text-left transition-all duration-150 cursor-pointer border ${
              isFerramentasActive
                ? 'bg-gradient-to-r from-white/18 via-white/14 to-white/10 border-white/25 text-white shadow-[0_8px_20px_rgba(0,12,52,0.28)]'
                : 'bg-white/[0.04] hover:bg-white/[0.09] border-transparent hover:border-white/12 text-blue-100/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Wrench
                className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                  isFerramentasActive
                    ? 'text-[#7DD3FC]'
                    : 'text-blue-200/70 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <span className="font-display text-[0.84rem] font-bold tracking-[0.08em] leading-none truncate">
                  FERRAMENTAS
                </span>
              )}
            </span>

            {!collapsed ? (
              <span className="flex items-center gap-1.5 shrink-0">
                {totalFerramentasAlerts > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold font-mono-tabular bg-amber-400 text-amber-950">
                    {totalFerramentasAlerts}
                  </span>
                )}
                <ChevronRight
                  className={`w-4 h-4 shrink-0 transition-all ${
                    isFerramentasActive
                      ? 'text-white opacity-95 translate-x-0.5'
                      : 'text-blue-200/45 group-hover:text-white/90 group-hover:translate-x-0.5'
                  }`}
                />
              </span>
            ) : (
              totalFerramentasAlerts > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-amber-400" />
              )
            )}
          </button>

        </nav>
      </div>

      <div className="relative z-20">
        {settingsOpen && onLogout && (
          <div className="mx-3 mb-2 rounded-xl bg-[#012499] border border-white/15 p-2 shadow-xl text-xs">
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onLogout();
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-300 shrink-0" />
              {!collapsed && <span>Encerrar Sessão (Sair)</span>}
            </button>
          </div>
        )}

        <div className={`${collapsed ? 'mx-2' : 'mx-5'} border-t border-[#2956E0]`} />
        <div
          className={`${
            collapsed ? 'px-2 py-3 justify-center' : 'px-5 py-4 justify-between'
          } flex items-center gap-2`}
        >
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-white leading-tight truncate">
                Pau Brasil
              </div>
              <div className="text-[12.5px] text-white/75 mt-0.5 truncate">
                Gestão de Frota v1.0
              </div>
            </div>
          )}

          <div className={`flex items-center ${collapsed ? 'gap-1' : 'gap-1.5'} shrink-0`}>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'Expandir barra de menu' : 'Minimizar barra de menu'}
              aria-label={collapsed ? 'Expandir barra de menu' : 'Minimizar barra de menu'}
              className="p-1.5 rounded-lg transition-colors cursor-pointer text-blue-200/80 hover:text-white hover:bg-white/10"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenSettings) {
                  onOpenSettings();
                  onCloseMobile();
                } else {
                  setSettingsOpen((prev) => !prev);
                }
              }}
              title="Configurações e Conta"
              aria-label="Configurações e Conta"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                settingsOpen
                  ? 'bg-white/20 text-white'
                  : 'text-blue-200/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block shrink-0 h-screen sticky top-0 no-print">
        {sidebarContent}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
