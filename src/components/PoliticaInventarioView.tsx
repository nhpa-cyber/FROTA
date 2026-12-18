import React, { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  Info,
  PackageX,
  Printer,
  Wrench,
} from 'lucide-react';

const DECLARATION_TEXT =
  'Declaramos, para fins de comprovação no DPO Pilar Frota (Item 2.4.2 — Política de Inventário Definida), que a Revenda Pau Brasil Guarabira não possui estoque local de peças ou almoxarifado próprio para a frota. Todas as peças e componentes de reposição são adquiridos sob demanda junto a oficinas e fornecedores credenciados conforme a Política de Peças e Reposições.';

export const PoliticaInventarioView: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopyDeclaration = async () => {
    try {
      await navigator.clipboard.writeText(DECLARATION_TEXT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <div className="flex-1 flex flex-col gap-3">
      {/* Compact Summary Strip */}
      <section
        aria-label="Resumo da Política de Inventário"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
      >
        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Unidade Operacional
            </div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              Revenda Pau Brasil Guarabira
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[#E6F0FD] text-[#2455F5] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Situação do Estoque
            </div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              Não possui estoque local
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 border border-amber-200/70 flex items-center justify-center shrink-0">
            <PackageX className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/90 px-4 py-3.5 shadow-[0_1px_4px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Modelo de Reposição
            </div>
            <div className="text-base sm:text-lg font-bold text-[#012499] mt-0.5 truncate">
              Aquisição sob demanda
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/70 flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Main Declaration Card */}
      <section className="flex-1 flex flex-col rounded-xl bg-white border border-slate-200/90 shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#022BB0] via-[#0231cc] to-[#1445EB] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold tracking-[0.015em] [word-spacing:0.12em] truncate">
              2.4 · Item 2 — POLÍTICA DE INVENTÁRIO DEFINIDA
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 truncate mt-0.5">
              Bloco 2 · Parte 2.4 · Item 2 — Informação oficial de inexistência de estoque na Revenda Pau Brasil Guarabira
            </p>
          </div>

          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleCopyDeclaration}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>Texto copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar Declaração</span>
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

        {/* Body */}
        <div className="p-5 sm:p-7 flex flex-col gap-5">
          {/* Primary Notice Banner */}
          <div className="rounded-xl border border-[#CFE0F5] bg-[#F4F8FE] p-5 sm:p-6 flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#0231cc] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
              <Info className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#2455F5]">
                Posição Oficial da Unidade · DPO 2.4.2
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#012499] mt-1 leading-snug">
                Não temos estoque na Revenda Pau Brasil Guarabira
              </h3>
              <p className="text-sm sm:text-base text-slate-700 mt-2.5 leading-relaxed">
                {DECLARATION_TEXT}
              </p>
            </div>
          </div>

          {/* Structured Operational Clarifications */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-[#012499] font-bold text-sm sm:text-base mb-2">
                <PackageX className="w-4 h-4 sm:w-5 sm:h-5 text-[#2455F5] shrink-0" />
                <span>Sem Almoxarifado Próprio</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                A unidade de Guarabira opera com inventário físico zero de peças automotivas, sem armazenagem local de itens de reposição.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-[#012499] font-bold text-sm sm:text-base mb-2">
                <Wrench className="w-4 h-4 sm:w-5 sm:h-5 text-[#2455F5] shrink-0" />
                <span>Fornecimento Direto</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Peças e insumos são adquiridos pontualmente na execução de cada manutenção junto a oficinas e distribuidores homologados.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-[#012499] font-bold text-sm sm:text-base mb-2">
                <FileCheck2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#2455F5] shrink-0" />
                <span>Conformidade de Auditoria</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Por não manter estoque local na Revenda Pau Brasil Guarabira, controles de contagem cíclica e giro de estoque não se aplicam.
              </p>
            </div>
          </div>

          {/* Footer Verification Line */}
          <div className="pt-3.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Política definida e registrada para evidência no Bloco 2 — Confiabilidade da Frota</span>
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
