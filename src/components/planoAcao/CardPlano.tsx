import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Loader2,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  PLANO_AREA_FIXA,
  PLANO_ONDE_FIXO,
  PLANO_REUNIAO_FIXA,
  TIPOS_MANUTENCAO_PLANO,
  buildRpsFrotaSpreadsheetRow,
  compressEvidenceImageFile,
  computeAtrasoAcao,
  computeFarolAcao,
  computePlanoStatus,
  computePrazoAcao,
  formatIsoDateToBr,
  getTodayIsoDate,
  isAcaoAtrasada,
} from '../../services/planosAcaoFirestore';
import {
  Acao5W2H,
  PlanoAcaoDraft,
  StatusAcao5W2H,
  TipoManutencaoPlano,
} from '../../types/fleet';

interface CardPlanoProps {
  plano: PlanoAcaoDraft;
  mode: 'draft' | 'detail';
  saving?: boolean;
  deleting?: boolean;
  rowEvidences?: Record<number, { dataUrl: string; fileName: string }>;
  onRowEvidenceChange?: (index: number, dataUrl: string, fileName: string) => void;
  onRemoveActionRow?: (index: number) => void;
  onChange: (next: PlanoAcaoDraft) => void;
  onSave: () => void;
  onPrint?: () => void;
  onDiscardOrClose?: () => void;
  onDelete?: () => void;
  readOnly?: boolean;
}

const ACTION_STATUS_OPTIONS: StatusAcao5W2H[] = [
  'Concluída',
  'Em andamento',
  'Planejada',
];

const RPS_COLUMNS_ORDER = [
  'Área',
  'Reunião',
  'Responsável',
  'Indicador',
  'O que fazer',
  'Onde',
  'Início',
  'Final',
  'Prazo',
  'Atraso',
  'Status',
  'Farol',
  'Obs do Responsável:',
] as const;

export const CardPlano: React.FC<CardPlanoProps> = ({
  plano,
  mode,
  saving = false,
  deleting = false,
  rowEvidences,
  onRowEvidenceChange,
  onRemoveActionRow,
  onChange,
  onSave,
  onPrint,
  onDiscardOrClose,
  onDelete,
  readOnly = false,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [zoomPreview, setZoomPreview] = useState<{ src: string; alt: string } | null>(null);
  const [copiedTable, setCopiedTable] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const targetEvidenceRowRef = useRef<number | null>(null);

  const statusGeral = computePlanoStatus(plano);
  const overdueCount = plano.acoes.filter((a) => isAcaoAtrasada(a)).length;

  const updateField = <K extends keyof PlanoAcaoDraft>(
    key: K,
    value: PlanoAcaoDraft[K]
  ) => {
    if (readOnly) return;
    onChange({
      ...plano,
      [key]: value,
    });
  };

  const triggerPhotoUploadForRow = (rowIndex: number) => {
    if (readOnly) return;
    targetEvidenceRowRef.current = rowIndex;
    fileInputRef.current?.click();
  };

  const handlePhotoFile = async (file: File | undefined | null) => {
    if (!file || readOnly) return;
    const rowIdx = targetEvidenceRowRef.current;
    setPhotoError(null);
    setPhotoLoading(true);
    try {
      const { dataUrl, fileName } = await compressEvidenceImageFile(file);
      if (rowIdx !== null && onRowEvidenceChange) {
        onRowEvidenceChange(rowIdx, dataUrl, fileName);
      }
      onChange({
        ...plano,
        fotoEvidencia: dataUrl,
        fotoNome: fileName,
      });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Erro ao processar a imagem.'
      );
    } finally {
      setPhotoLoading(false);
      targetEvidenceRowRef.current = null;
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const updateAction = (index: number, patch: Partial<Acao5W2H>) => {
    if (readOnly) return;
    const nextAcoes = plano.acoes.map((a, idx) =>
      idx === index ? { ...a, ...patch, onde: PLANO_ONDE_FIXO } : a
    );
    updateField('acoes', nextAcoes);
  };

  const toggleActionConcluded = (index: number) => {
    if (readOnly) return;
    const target = plano.acoes[index];
    if (!target) return;
    const nextStatus: StatusAcao5W2H =
      target.status === 'Concluída' ? 'Em andamento' : 'Concluída';
    updateAction(index, { status: nextStatus });
  };

  const addActionRow = () => {
    if (readOnly) return;
    const baseDate = plano.dataTermino || plano.dataInicio || getTodayIsoDate();
    const newRow: Acao5W2H = {
      o_que: '',
      por_que: plano.indicador_acompanhamento || 'Disponibilidade de Frota / MTTR',
      como: '',
      responsavel: 'Coordenador de Frota',
      onde: PLANO_ONDE_FIXO,
      inicio: baseDate,
      termino: baseDate,
      custo: 'a definir',
      status: 'Planejada',
    };
    updateField('acoes', [...plano.acoes, newRow]);
  };

  const removeActionRow = (index: number) => {
    if (readOnly || plano.acoes.length <= 1) return;
    onRemoveActionRow?.(index);
    updateField(
      'acoes',
      plano.acoes.filter((_, idx) => idx !== index)
    );
  };

  const handleCopyRpsTable = async (includeHeader: boolean) => {
    const sanitizeCell = (val: string) =>
      val.replace(/[\t\r\n]+/g, ' ').trim();
    const headerLine = RPS_COLUMNS_ORDER.join('\t');
    const dataLines = plano.acoes.map((acao) => {
      const row = buildRpsFrotaSpreadsheetRow(acao);
      return RPS_COLUMNS_ORDER.map((col) => sanitizeCell(row[col] ?? '')).join('\t');
    });
    const tsv = (includeHeader ? [headerLine, ...dataLines] : dataLines).join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTable(true);
      window.setTimeout(() => setCopiedTable(false), 2500);
    } catch {
      // Clipboard fallback ignored silently if blocked
    }
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
      {/* Cabeçalho do Plano */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 bg-[#F8FAFD] flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span className="font-semibold text-[#0231cc]">
                {mode === 'draft' ? 'Prévia Editável · RPS Frota' : 'Detalhes do Plano de Ação'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{plano.veiculo || 'Veículo não informado'}</span>
              <span aria-hidden="true">·</span>
              <span>{plano.tipoManutencao}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {formatIsoDateToBr(plano.dataInicio)}
                {plano.dataTermino ? ` até ${formatIsoDateToBr(plano.dataTermino)}` : ' · Em andamento'}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-bold ${
                  statusGeral === 'Atrasado'
                    ? 'text-rose-600'
                    : statusGeral === 'Concluído'
                      ? 'text-emerald-700'
                      : 'text-[#1445EB]'
                }`}
              >
                {statusGeral}
              </span>
            </div>

            <input
              type="text"
              value={plano.titulo}
              onChange={(e) => updateField('titulo', e.target.value)}
              aria-label="Título do plano de ação"
              placeholder="Título do plano de ação"
              className="w-full font-display text-base sm:text-lg font-bold text-[#012499] bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Imprimir / PDF</span>
              </button>
            )}

            {!readOnly && (
              <button
                type="button"
                onClick={onSave}
                disabled={saving || deleting || photoLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-[#0231cc] hover:bg-[#022BB0] text-white text-xs font-semibold shadow-xs disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Save className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{mode === 'draft' ? 'Salvar plano' : 'Salvar alterações'}</span>
              </button>
            )}

            {!readOnly && mode === 'detail' && onDelete && (
              confirmingDelete ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1">
                  <span className="text-xs font-semibold text-rose-800">Excluir?</span>
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={deleting}
                    className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {deleting ? 'Excluindo...' : 'Confirmar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    className="px-2 py-1 rounded text-xs font-medium text-slate-600 hover:bg-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Excluir</span>
                </button>
              )
            )}

            {onDiscardOrClose && (
              <button
                type="button"
                onClick={onDiscardOrClose}
                aria-label={mode === 'draft' ? 'Descartar rascunho' : 'Fechar detalhes'}
                className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">
                  {mode === 'draft' ? 'Descartar' : 'Fechar'}
                </span>
              </button>
            )}
          </div>
        </div>

        {overdueCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              Atenção: {overdueCount}{' '}
              {overdueCount === 1
                ? 'ação está com a data final vencida e ainda não foi concluída.'
                : 'ações estão com a data final vencida e ainda não foram concluídas.'}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Metadados editáveis no modo detalhe */}
        {mode === 'detail' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-4 border-b border-slate-100">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Veículo / Equipamento
              </label>
              <input
                type="text"
                value={plano.veiculo}
                onChange={(e) => updateField('veiculo', e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Tipo de manutenção
              </label>
              <select
                value={plano.tipoManutencao}
                onChange={(e) =>
                  updateField('tipoManutencao', e.target.value as TipoManutencaoPlano)
                }
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs sm:text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              >
                {TIPOS_MANUTENCAO_PLANO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {tipo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Data de início
              </label>
              <input
                type="date"
                value={plano.dataInicio}
                onChange={(e) => updateField('dataInicio', e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Data de término
              </label>
              <input
                type="date"
                value={plano.dataTermino}
                min={plano.dataInicio || undefined}
                onChange={(e) => updateField('dataTermino', e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
          className="hidden"
          disabled={photoLoading || saving}
        />

        {photoError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {photoError}
          </div>
        )}

        {/* Cards Problema & Causa Raiz */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label className="block text-xs font-bold text-[#012499] mb-1.5">
              Problema Identificado
            </label>
            <textarea
              rows={3}
              value={plano.problema}
              onChange={(e) => updateField('problema', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] resize-y"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label className="block text-xs font-bold text-[#012499] mb-1.5">
              Causa Raiz
            </label>
            <textarea
              rows={3}
              value={plano.causa_raiz}
              onChange={(e) => updateField('causa_raiz', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] resize-y"
            />
          </div>
        </div>

        {/* Tabela Padrão Planilha RPS Frota (13 colunas em ordem, uma ação abaixo da outra) */}
        <div>
          {(() => {
            const totalAcoes = plano.acoes.length;
            const atrasadas = plano.acoes.filter((a) => isAcaoAtrasada(a)).length;
            const finalizadas = plano.acoes.filter((a) => a.status === 'Concluída').length;
            const emAndamento = Math.max(0, totalAcoes - finalizadas - atrasadas);
            const parado = 0;
            const pct = (n: number) =>
              totalAcoes > 0 ? `${Math.round((n / totalAcoes) * 100)}%` : '0%';

            return (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="overflow-x-auto">
                  <table className="border-collapse border border-slate-400 text-xs font-mono-tabular text-center">
                    <thead>
                      <tr>
                        <th className="bg-[#00B050] text-white font-bold px-3 py-1 border border-slate-400 min-w-[82px]">
                          Finalizado
                        </th>
                        <th className="bg-[#FFC000] text-white font-bold px-3 py-1 border border-slate-400 min-w-[98px]">
                          Em Andamento
                        </th>
                        <th className="bg-[#FF0000] text-white font-bold px-3 py-1 border border-slate-400 min-w-[66px]">
                          Atras.
                        </th>
                        <th className="bg-[#000000] text-white font-bold px-3 py-1 border border-slate-400 min-w-[66px]">
                          Parado
                        </th>
                        <th className="bg-[#7F7F7F] text-white font-bold px-3 py-1 border border-slate-400 min-w-[60px]">
                          TT
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-white font-semibold text-slate-800">
                        <td className="px-3 py-1 border border-slate-300 bg-emerald-50 text-emerald-800">
                          {pct(finalizadas)}
                        </td>
                        <td className="px-3 py-1 border border-slate-300 bg-amber-50 text-amber-800">
                          {pct(emAndamento)}
                        </td>
                        <td className="px-3 py-1 border border-slate-300 bg-rose-50 text-rose-800">
                          {pct(atrasadas)}
                        </td>
                        <td className="px-3 py-1 border border-slate-300 bg-slate-50 text-slate-700">
                          {pct(parado)}
                        </td>
                        <td className="px-3 py-1 border border-slate-300 bg-slate-100 font-bold text-slate-900">
                          {totalAcoes}
                        </td>
                      </tr>
                      <tr className="bg-[#595959] text-white font-bold">
                        <td className="px-3 py-1 border border-slate-400">{finalizadas}</td>
                        <td className="px-3 py-1 border border-slate-400">{emAndamento}</td>
                        <td className="px-3 py-1 border border-slate-400">{atrasadas}</td>
                        <td className="px-3 py-1 border border-slate-400">{parado}</td>
                        <td className="px-3 py-1 border border-slate-400">{totalAcoes}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <h3 className="font-display text-sm font-bold text-[#012499]">
                Ações Geradas · Planilha RPS Frota (1 ação por vez, listada uma abaixo da outra)
              </h3>
              <p className="text-[11px] text-slate-500">
                Colunas fixas (<strong>FROTA</strong>, <strong>RPS FROTA</strong>, <strong>GUARABIRA</strong>) aplicadas automaticamente. Cada clique gera 1 ação na linha abaixo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyRpsTable(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                title="Copiar apenas as linhas (sem cabeçalho) para colar direto abaixo das ações no seu Excel"
              >
                {copiedTable ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Linhas copiadas!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar linhas p/ Excel</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyRpsTable(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                title="Copiar tabela completa com cabeçalho"
              >
                <span>Com cabeçalho</span>
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={addActionRow}
                  disabled={plano.acoes.length >= 25}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CFE0F5] bg-[#EEF4FC] hover:bg-[#DFEBFB] text-xs font-semibold text-[#0231cc] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar ação</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-400 rounded-lg">
            <table className="w-full min-w-[1580px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#595959] text-white text-[11px] font-semibold tracking-wide">
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Área</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Reunião</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[130px]">Responsável</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[155px]">Indicador</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[230px]">O que fazer</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Onde</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center w-[118px]">Início</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center w-[118px]">Final</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Prazo</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Atraso</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center w-[124px]">Status</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center whitespace-nowrap">Farol</th>
                  <th className="py-2.5 px-2.5 border-r border-slate-400 text-center min-w-[210px]">Obs do Responsável:</th>
                  <th className="py-2.5 px-1.5 text-center w-[66px]">Ações</th>
                  <th className="py-2.5 px-2 border-l border-slate-400 text-center whitespace-nowrap w-[108px]">Evidência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {plano.acoes.map((acao, idx) => {
                  const prazoLabel = computePrazoAcao(acao);
                  const atrasoInfo = computeAtrasoAcao(acao);
                  const farolInfo = computeFarolAcao(acao);
                  const overdue = atrasoInfo.atrasado;
                  const evUrl = rowEvidences?.[idx]?.dataUrl || plano.fotoEvidencia;
                  const evName = rowEvidences?.[idx]?.fileName || plano.fotoNome;

                  return (
                    <tr
                      key={idx}
                      className={
                        overdue
                          ? 'bg-rose-50/75'
                          : acao.status === 'Concluída'
                            ? 'bg-emerald-50/25'
                            : 'bg-white'
                      }
                    >
                      {/* 1. Área (FIXO) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap bg-slate-50/70">
                        <span className="text-xs font-bold text-[#012499]">
                          {PLANO_AREA_FIXA}
                        </span>
                      </td>

                      {/* 2. Reunião (FIXO) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap bg-slate-50/70">
                        <span className="text-xs font-bold text-[#012499]">
                          {PLANO_REUNIAO_FIXA}
                        </span>
                      </td>

                      {/* 3. Responsável */}
                      <td className="p-1.5 border-r border-slate-300 align-middle">
                        <input
                          type="text"
                          value={acao.responsavel}
                          onChange={(e) =>
                            updateAction(idx, { responsavel: e.target.value })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs text-center text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2455F5]"
                        />
                      </td>

                      {/* 4. Indicador */}
                      <td className="p-1.5 border-r border-slate-300 align-middle">
                        <textarea
                          rows={2}
                          value={acao.por_que}
                          onChange={(e) => updateAction(idx, { por_que: e.target.value })}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2455F5]"
                        />
                      </td>

                      {/* 5. O que fazer */}
                      <td className="p-1.5 border-r border-slate-300 align-middle">
                        <textarea
                          rows={2}
                          value={acao.o_que}
                          onChange={(e) => updateAction(idx, { o_que: e.target.value })}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2455F5]"
                        />
                      </td>

                      {/* 6. Onde (FIXO) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap bg-slate-50/70">
                        <span className="text-xs font-bold text-[#012499]">
                          {PLANO_ONDE_FIXO}
                        </span>
                      </td>

                      {/* 7. Início */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center">
                        <input
                          type="date"
                          value={acao.inicio}
                          onChange={(e) => updateAction(idx, { inicio: e.target.value })}
                          className="w-full rounded border border-slate-200 bg-white px-1 py-1 text-[11px] font-mono-tabular text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2455F5]"
                        />
                        {acao.inicio && (
                          <div className="mt-0.5 text-[10px] font-mono-tabular text-slate-600">
                            {formatIsoDateToBr(acao.inicio)}
                          </div>
                        )}
                      </td>

                      {/* 8. Final */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center">
                        <input
                          type="date"
                          value={acao.termino}
                          onChange={(e) => updateAction(idx, { termino: e.target.value })}
                          className={`w-full rounded border px-1 py-1 text-[11px] font-mono-tabular focus:outline-none focus:ring-1 focus:ring-[#2455F5] ${
                            overdue
                              ? 'border-rose-300 bg-white text-rose-800 font-semibold'
                              : 'border-slate-200 bg-white text-slate-900'
                          }`}
                        />
                        <div
                          className={`mt-0.5 text-[10px] font-mono-tabular ${
                            overdue ? 'text-rose-700 font-bold' : 'text-slate-600'
                          }`}
                        >
                          {acao.termino ? formatIsoDateToBr(acao.termino) : 'Em aberto'}
                        </div>
                      </td>

                      {/* 9. Prazo (Calculado em dias) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap font-mono-tabular font-bold text-slate-800">
                        {prazoLabel}
                      </td>

                      {/* 10. Atraso (Calculado em dias) */}
                      <td
                        className={`p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap font-mono-tabular font-bold ${
                          overdue ? 'bg-rose-100 text-rose-800' : 'text-slate-700'
                        }`}
                      >
                        {atrasoInfo.label}
                      </td>

                      {/* 11. Status */}
                      <td className="p-1.5 border-r border-slate-300 align-middle">
                        <select
                          value={acao.status}
                          onChange={(e) =>
                            updateAction(idx, {
                              status: e.target.value as StatusAcao5W2H,
                            })
                          }
                          className={`w-full rounded border px-1.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-[#2455F5] ${
                            overdue
                              ? 'border-rose-300 bg-white text-rose-700'
                              : acao.status === 'Concluída'
                                ? 'border-emerald-300 bg-white text-emerald-700'
                                : 'border-slate-200 bg-white text-[#0231cc]'
                          }`}
                        >
                          {ACTION_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 12. Farol (Calculado) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle text-center whitespace-nowrap">
                        <div
                          title={farolInfo.detalhe}
                          className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800"
                        >
                          <span
                            aria-hidden="true"
                            className={`w-3 h-3 rounded-full shrink-0 ${
                              farolInfo.cor === 'Verde'
                                ? 'bg-emerald-500'
                                : farolInfo.cor === 'Amarelo'
                                  ? 'bg-amber-400'
                                  : 'bg-rose-600'
                            }`}
                          />
                          <span>{farolInfo.label}</span>
                        </div>
                      </td>

                      {/* 13. Obs do Responsável: (Fundo amarelo suave igual planilha) */}
                      <td className="p-1.5 border-r border-slate-300 align-middle bg-[#FEF9C3]">
                        <textarea
                          rows={2}
                          value={acao.como}
                          onChange={(e) => updateAction(idx, { como: e.target.value })}
                          className="w-full rounded border border-amber-200/80 bg-[#FEFCE8] px-2 py-1 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#2455F5]"
                        />
                      </td>

                      {/* Controles rápidos da linha */}
                      <td className="p-1.5 text-center align-middle whitespace-nowrap">
                        {readOnly ? (
                          <span className="text-[11px] text-slate-400">—</span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleActionConcluded(idx)}
                              title={
                                acao.status === 'Concluída'
                                  ? 'Reabrir ação'
                                  : 'Marcar ação como concluída'
                              }
                              aria-label={
                                acao.status === 'Concluída'
                                  ? `Ação ${idx + 1} concluída`
                                  : `Marcar ação ${idx + 1} como concluída`
                              }
                              className={`inline-flex items-center justify-center w-6 h-6 rounded border transition-colors cursor-pointer ${
                                acao.status === 'Concluída'
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-400 hover:border-emerald-500 hover:text-emerald-600'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeActionRow(idx)}
                              disabled={plano.acoes.length <= 1}
                              title="Remover ação"
                              aria-label={`Remover ação ${idx + 1}`}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Evidência (visualizar ou anexar foto após Ações) */}
                      <td className="p-1.5 border-l border-slate-300 text-center align-middle whitespace-nowrap">
                        {evUrl ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setZoomPreview({
                                  src: evUrl,
                                  alt: evName || `Evidência da ação ${idx + 1}`,
                                })
                              }
                              title={
                                evName
                                  ? `Visualizar evidência: ${evName}`
                                  : 'Visualizar foto de evidência'
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#CFE0F5] bg-[#EEF4FC] hover:bg-[#DFEBFB] text-[11px] font-semibold text-[#0231cc] transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>Ver foto</span>
                            </button>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() => triggerPhotoUploadForRow(idx)}
                                disabled={photoLoading || saving}
                                title="Trocar foto de evidência"
                                aria-label={`Trocar foto da ação ${idx + 1}`}
                                className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[#0231cc] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Camera className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : readOnly ? (
                          <span className="text-[11px] text-slate-400">Sem foto</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => triggerPhotoUploadForRow(idx)}
                            disabled={photoLoading || saving}
                            title="Anexar foto de evidência"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-semibold text-rose-700 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Camera className="w-3.5 h-3.5 shrink-0" />
                            <span>Anexar</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cards Ação Preventiva, Indicador e Resultado Esperado */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label className="block text-xs font-bold text-[#012499] mb-1.5">
              Ação Preventiva (Não Reincidência)
            </label>
            <textarea
              rows={3}
              value={plano.acao_preventiva}
              onChange={(e) => updateField('acao_preventiva', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] resize-y"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label className="block text-xs font-bold text-[#012499] mb-1.5">
              Indicador de Acompanhamento
            </label>
            <textarea
              rows={3}
              value={plano.indicador_acompanhamento}
              onChange={(e) => updateField('indicador_acompanhamento', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] resize-y"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
            <label className="block text-xs font-bold text-[#012499] mb-1.5">
              Resultado Esperado
            </label>
            <textarea
              rows={3}
              value={plano.resultado_esperado}
              onChange={(e) => updateField('resultado_esperado', e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] resize-y"
            />
          </div>
        </div>
      </div>

      {/* Lightbox de ampliação da foto */}
      {zoomPreview && (
        <div
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-slate-950/85 p-4 gap-3"
          onClick={() => setZoomPreview(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Visualização ampliada da foto de evidência"
        >
          <button
            type="button"
            onClick={() => setZoomPreview(null)}
            aria-label="Fechar visualização"
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomPreview.src}
            alt={zoomPreview.alt}
            className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain shadow-2xl bg-white/5"
            onClick={(e) => e.stopPropagation()}
          />
          <div
            className="rounded-full bg-slate-900/80 px-3.5 py-1 text-xs font-medium text-white/90"
            onClick={(e) => e.stopPropagation()}
          >
            {zoomPreview.alt}
          </div>
        </div>
      )}
    </div>
  );
};
