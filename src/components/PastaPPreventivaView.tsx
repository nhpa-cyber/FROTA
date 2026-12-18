import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FolderOpen,
  Printer,
  Wrench,
} from 'lucide-react';
import { NavSection } from '../types/fleet';

interface PastaPPreventivaViewProps {
  onSelectSection: (section: NavSection) => void;
}

const PASTA_P_TEXT =
  'Informamos, para fins de controle e auditoria no Bloco 2 — Manutenção Preventiva (Item 2.2), que todos os documentos físicos e comprovantes deste item encontram-se arquivados e disponíveis na Pasta P da Frota Pau Brasil – Guarabira.';

export const PastaPPreventivaView: React.FC<PastaPPreventivaViewProps> = ({
  onSelectSection,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(PASTA_P_TEXT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-3">
      {/* Compact Summary Strip */}
      <section
        aria-label="Resumo da Pasta P — Manutenção Preventiva"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
      >
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">Local dos Documentos</div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              Pasta P
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">Item Vinculado</div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              2.2 — Manutenção Preventiva
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">Unidade Operacional</div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              Revenda Pau Brasil Guarabira
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FC] text-[#0231cc] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Main Folder Info Card */}
      <section className="flex-1 flex flex-col rounded-xl bg-white border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold tracking-[0.015em] truncate">
              2.2 · PASTA P — DOCUMENTOS DE MANUTENÇÃO PREVENTIVA
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 truncate mt-0.5">
              Bloco 2 · Parte 2.2 — Informação oficial de localização dos documentos deste item
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>Informação copiada</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar Informação</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#012499] hover:bg-blue-50 text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 flex flex-col gap-5">
          <div className="rounded-xl border border-[#CFE0F5] bg-[#F4F8FE] p-5 sm:p-6 flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#0231cc] text-white flex items-center justify-center shrink-0 mt-0.5">
              <FolderOpen className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#2455F5]">
                Informação de Arquivo · Bloco 2.2
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#012499] mt-1 leading-snug">
                Os documentos deste item estão na Pasta P
              </h3>
              <p className="text-sm sm:text-base text-slate-700 mt-2.5 leading-relaxed">
                {PASTA_P_TEXT}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-[#012499] font-bold text-sm sm:text-base mb-1.5">
                <FileText className="w-4 h-4 text-[#0231cc] shrink-0" />
                <span>Organização Física — Pasta P</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Ordens de serviço, notas fiscais de revisão preventiva, relatórios de troca de óleo, filtros e planos impressos referentes ao item 2.2 estão organizados na <strong>Pasta P</strong> para conferência imediata em auditoria.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[#012499] font-bold text-sm sm:text-base mb-1.5">
                  <Wrench className="w-4 h-4 text-[#0231cc] shrink-0" />
                  <span>Ferramenta Digital de Controle (2.2.3.4.5)</span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Para acompanhar KM, horas de empilhadeiras, periodicidade das revisões e serviços realizados pela frota, acesse o painel digital do item 2.2.3.4.5.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onSelectSection('plano-manutencao-preventiva-digital')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Abrir 2.2.3.4.5 Plano de Manutenção</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Localização registrada: Pasta P — Bloco 2.2 Manutenção Preventiva</span>
            </span>
            <span className="font-mono-tabular text-slate-400">
              Revenda Pau Brasil · Unidade Guarabira
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
