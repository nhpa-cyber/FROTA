import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { formatCurrencyBrl } from '../services/combustivelStorage';
import { AbastecimentoRecord, Vehicle } from '../types/fleet';
import {
  COMBUSTIVEL_REPORT_HEADERS,
  downloadCombustivelTemplateXlsx,
  ParsedCombustivelImport,
  parseCombustivelSpreadsheetFile,
  parseCombustivelSpreadsheetText,
} from '../utils/combustivelSpreadsheet';

export type FuelImportMode = 'replace' | 'replace-months' | 'merge';

interface ImportCombustivelModalProps {
  isOpen: boolean;
  existingCount: number;
  hasOnlySeedData?: boolean;
  vehicles: Vehicle[];
  onClose: () => void;
  onConfirmImport: (
    records: AbastecimentoRecord[],
    mode: FuelImportMode,
    onProgress?: (pct: number) => void
  ) => Promise<void>;
}

type InputTab = 'file' | 'paste';

function formatBrDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso || '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export const ImportCombustivelModal: React.FC<ImportCombustivelModalProps> = ({
  isOpen,
  existingCount,
  hasOnlySeedData = false,
  vehicles,
  onClose,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputTab, setInputTab] = useState<InputTab>('file');
  const [pasteText, setPasteText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [fileName, setFileName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [skipCanceled, setSkipCanceled] = useState(true);
  const [parsed, setParsed] = useState<ParsedCombustivelImport | null>(null);
  const recommendedMode: FuelImportMode =
    existingCount > 0 && !hasOnlySeedData ? 'merge' : 'replace';
  const [importMode, setImportMode] = useState<FuelImportMode>(recommendedMode);

  useEffect(() => {
    if (isOpen) {
      setImportMode(existingCount > 0 && !hasOnlySeedData ? 'merge' : 'replace');
    }
  }, [isOpen, existingCount, hasOnlySeedData]);

  if (!isOpen) return null;

  const resetState = () => {
    setPasteText('');
    setErrorMsg('');
    setFileName('');
    setSelectedFile(null);
    setParsed(null);
    setDragActive(false);
    setParsing(false);
    setSaving(false);
    setSaveProgress(0);
  };

  const handleClose = () => {
    if (saving) return;
    resetState();
    onClose();
  };

  const processFile = async (
    file: File,
    preferredSheetName?: string,
    nextSkipCanceled = skipCanceled
  ) => {
    setParsing(true);
    setErrorMsg('');
    setFileName(file.name);
    setSelectedFile(file);
    try {
      const result = await parseCombustivelSpreadsheetFile(file, {
        vehicles,
        skipCanceled: nextSkipCanceled,
        preferredSheetName,
      });
      if (result.matchedColumns.length === 0) {
        setParsed(result.availableSheets.length > 1 ? result : null);
        setErrorMsg(
          'Nenhuma coluna do relatório foi identificada nesta aba. Confira se a linha de cabeçalho possui Placa, Data, Litros, Total Líquido, Motorista ou Fornecedor.'
        );
      } else if (result.records.length === 0) {
        setParsed(result.availableSheets.length > 1 ? result : null);
        setErrorMsg(
          'O cabeçalho foi reconhecido, mas nenhum abastecimento válido foi encontrado nesta aba.'
        );
      } else {
        setParsed(result);
        setImportMode(existingCount > 0 && !hasOnlySeedData ? 'merge' : 'replace');
      }
    } catch {
      setParsed(null);
      setErrorMsg(
        'Não foi possível ler este arquivo. Envie um relatório válido no formato .xlsx, .xls ou .csv.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handlePasteAnalyze = (nextSkipCanceled = skipCanceled) => {
    setErrorMsg('');
    setSelectedFile(null);
    if (!pasteText.trim()) {
      setErrorMsg('Cole os dados copiados do Excel antes de analisar.');
      return;
    }
    const result = parseCombustivelSpreadsheetText(pasteText, {
      vehicles,
      skipCanceled: nextSkipCanceled,
    });
    if (result.matchedColumns.length === 0) {
      setParsed(null);
      setErrorMsg(
        'Nenhuma coluna compatível foi reconhecida. Certifique-se de copiar também a linha de cabeçalho (Status, Fornecedor, Data, Placa, Litros...).'
      );
    } else if (result.records.length === 0) {
      setParsed(null);
      setErrorMsg('Cabeçalho encontrado, mas não há linhas válidas de abastecimento.');
    } else {
      setFileName('Dados colados do Excel');
      setParsed(result);
      setImportMode(existingCount > 0 && !hasOnlySeedData ? 'merge' : 'replace');
    }
  };

  const handleToggleSkipCanceled = (checked: boolean) => {
    setSkipCanceled(checked);
    if (selectedFile) {
      void processFile(selectedFile, parsed?.sheetName, checked);
    } else if (inputTab === 'paste' && pasteText.trim()) {
      handlePasteAnalyze(checked);
    }
  };

  const handleConfirm = async () => {
    if (!parsed || parsed.records.length === 0 || saving) return;
    setSaving(true);
    setSaveProgress(8);
    setErrorMsg('');
    try {
      await onConfirmImport(parsed.records, importMode, (pct) => setSaveProgress(pct));
      resetState();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erro ao gravar os registros importados no banco de dados.'
      );
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0231cc] text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold leading-tight truncate">
                Importar Relatório de Combustível
              </h2>
              <p className="text-[11px] text-blue-100 truncate">
                Reconhece automaticamente as {COMBUSTIVEL_REPORT_HEADERS.length} colunas padrão (.xlsx, .xls, .csv) e atualiza todo o dashboard
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadCombustivelTemplateXlsx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar Modelo (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              aria-label="Fechar janela de importação"
              className="p-1.5 rounded-lg hover:bg-white/15 text-white cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {/* Tabs + Canceled Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setInputTab('file')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-colors cursor-pointer ${
                  inputTab === 'file'
                    ? 'bg-white text-[#012499] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Enviar Arquivo (.xlsx / .csv)</span>
              </button>
              <button
                type="button"
                onClick={() => setInputTab('paste')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-colors cursor-pointer ${
                  inputTab === 'paste'
                    ? 'bg-white text-[#012499] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Colar do Excel</span>
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={skipCanceled}
                onChange={(e) => handleToggleSkipCanceled(e.target.checked)}
                className="rounded border-slate-300 text-[#0231cc]"
              />
              <span>Ignorar registros com Status Cancelado / Estornado</span>
            </label>
          </div>

          {inputTab === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void processFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-[#0231cc] bg-[#EEF4FC]'
                  : 'border-slate-300 bg-slate-50/70 hover:border-[#0231cc]/60 hover:bg-blue-50/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void processFile(f);
                }}
              />
              <FileSpreadsheet className="w-8 h-8 text-[#0231cc] mx-auto mb-2" />
              <p className="text-sm font-bold text-[#012499]">
                {parsing
                  ? 'Lendo relatório de combustível...'
                  : fileName
                    ? `Arquivo selecionado: ${fileName}`
                    : 'Clique ou arraste sua planilha de combustível aqui'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Suporta .xlsx, .xls ou .csv com as colunas Status, Fornecedor, Data, Número, Tipo de veículo, Fabricante, Modelo, Ano, Placa, Combustível, Litros, Motorista, Unidade de Negócio, Hodômetro, Total Horas / KM Rodado, Valores Bruto/Líquido, Tanque Cheio, Média Ideal, Média, Custo, Prejuízo, Economia e Centros de Resultado.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Selecione as linhas no Excel (incluindo o cabeçalho Status, Fornecedor, Data...) e cole aqui com Ctrl+V..."
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/25"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handlePasteAnalyze()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white font-bold cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Analisar Dados Colados</span>
                </button>
              </div>
            </div>
          )}

          {/* Sheet Selector if workbook has > 1 sheets */}
          {parsed && parsed.availableSheets.length > 1 && selectedFile && (
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
              <span className="font-bold text-slate-700">Aba da planilha:</span>
              <select
                value={parsed.sheetName}
                onChange={(e) => void processFile(selectedFile, e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-bold text-[#012499]"
              >
                {parsed.availableSheets.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-rose-800 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsed && parsed.records.length > 0 && (
            <div className="space-y-3">
              {/* Summary banner */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {parsed.records.length} registro(s) prontos · {parsed.matchedColumns.length} de{' '}
                      {COMBUSTIVEL_REPORT_HEADERS.length} colunas reconhecidas
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-800 font-medium">
                    {parsed.canceledSkippedRows > 0 &&
                      `${parsed.canceledSkippedRows} cancelado(s) ignorado(s) · `}
                    {parsed.skippedRows > 0 &&
                      `${parsed.skippedRows} linha(s) vazias/totais/sem data ignoradas`}
                  </div>
                </div>
                {parsed.monthsDetected.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-emerald-200/70">
                    <span className="text-[11px] font-bold text-emerald-900">
                      Meses encontrados no arquivo:
                    </span>
                    {parsed.monthsDetected.map((m) => (
                      <span
                        key={m.key}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[11px] font-bold text-[#012499]"
                      >
                        {m.label} ({m.count})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Totals Preview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-bold text-slate-500">Total Abastecido</div>
                  <div className="font-mono-tabular text-sm font-extrabold text-[#012499]">
                    {Math.round(parsed.totals.litros).toLocaleString('pt-BR')} L
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-bold text-slate-500">Total Líquido</div>
                  <div className="font-mono-tabular text-sm font-extrabold text-[#012499]">
                    {formatCurrencyBrl(parsed.totals.valorLiquido)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-bold text-slate-500">Valor de Prejuízo</div>
                  <div className="font-mono-tabular text-sm font-extrabold text-rose-700">
                    {formatCurrencyBrl(parsed.totals.prejuizo)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-[11px] font-bold text-slate-500">Valor de Economia</div>
                  <div className="font-mono-tabular text-sm font-extrabold text-emerald-700">
                    {formatCurrencyBrl(parsed.totals.economia)}
                  </div>
                </div>
              </div>

              {/* Mode Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label
                  className={`rounded-xl border p-3 cursor-pointer transition-colors flex items-start gap-2.5 ${
                    importMode === 'merge'
                      ? 'border-[#0231cc] bg-[#EEF4FC]'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="fuel-import-mode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="mt-0.5 text-[#0231cc]"
                  />
                  <div>
                    <div className="font-bold text-[#012499]">
                      Somar item por item ao histórico
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Ideal para importar mês a mês ou item por item: mantém os {existingCount} registros salvos e soma os novos sem duplicar.
                    </div>
                  </div>
                </label>

                <label
                  className={`rounded-xl border p-3 cursor-pointer transition-colors flex items-start gap-2.5 ${
                    importMode === 'replace-months'
                      ? 'border-[#0231cc] bg-[#EEF4FC]'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="fuel-import-mode"
                    checked={importMode === 'replace-months'}
                    onChange={() => setImportMode('replace-months')}
                    className="mt-0.5 text-[#0231cc]"
                  />
                  <div>
                    <div className="font-bold text-[#012499]">
                      Substituir apenas os meses deste arquivo
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Mantém os outros meses e substitui todos os registros dos meses encontrados neste arquivo.
                    </div>
                  </div>
                </label>

                <label
                  className={`rounded-xl border p-3 cursor-pointer transition-colors flex items-start gap-2.5 ${
                    importMode === 'replace'
                      ? 'border-[#0231cc] bg-[#EEF4FC]'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="fuel-import-mode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 text-[#0231cc]"
                  />
                  <div>
                    <div className="font-bold text-[#012499]">
                      Substituir todo o painel
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Apaga todos os {existingCount} registros atuais e deixa apenas os dados deste relatório.
                    </div>
                  </div>
                </label>
              </div>

              {/* Preview Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                  Pré-visualização ({Math.min(8, parsed.records.length)} de {parsed.records.length}{' '}
                  registros)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-bold">
                        <th className="py-1.5 px-2.5">Data</th>
                        <th className="py-1.5 px-2.5">Placa</th>
                        <th className="py-1.5 px-2.5">Unidade</th>
                        <th className="py-1.5 px-2.5">Motorista</th>
                        <th className="py-1.5 px-2.5">Fornecedor</th>
                        <th className="py-1.5 px-2.5 text-right">Litros</th>
                        <th className="py-1.5 px-2.5 text-right">Total Líquido</th>
                        <th className="py-1.5 px-2.5 text-right">Média</th>
                        <th className="py-1.5 px-2.5">Anomalias</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.records.slice(0, 8).map((rec) => {
                        const media =
                          rec.mediaInformadaKmL ??
                          (rec.litros > 0 ? rec.kmPercorridos / rec.litros : 0);
                        return (
                          <tr key={rec.id} className="hover:bg-blue-50/30">
                            <td className="py-1.5 px-2.5 font-mono-tabular whitespace-nowrap">
                              {formatBrDate(rec.occurredDate)}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                              {rec.plate}
                            </td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap">
                              {rec.unidadeNegocio}
                            </td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap max-w-[140px] truncate">
                              {rec.driverName}
                            </td>
                            <td className="py-1.5 px-2.5 max-w-[150px] truncate">{rec.posto}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular whitespace-nowrap">
                              {rec.litros.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular font-bold text-[#012499] whitespace-nowrap">
                              {formatCurrencyBrl(rec.valorLiquido)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular whitespace-nowrap">
                              {media > 0 ? `${media.toFixed(1).replace('.', ',')} km/l` : '—'}
                            </td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap">
                              {rec.anomalias.length === 0 ? (
                                <span className="text-emerald-700 font-semibold">Regular</span>
                              ) : (
                                <span className="text-rose-700 font-semibold">
                                  {rec.anomalias.length} anomalia(s)
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {saving && (
            <div className="rounded-xl border border-blue-200 bg-[#EEF4FC] px-4 py-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#012499]">
                <span>Salvando relatório no banco de dados e atualizando dashboard...</span>
                <span className="font-mono-tabular">{saveProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-blue-100 overflow-hidden">
                <div
                  style={{ width: `${saveProgress}%` }}
                  className="h-full rounded-full bg-[#0231cc] transition-all duration-200"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0 text-xs">
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.records.length === 0 || saving}
            onClick={() => void handleConfirm()}
            className="px-4 py-2 rounded-lg bg-[#0231cc] hover:bg-[#012499] disabled:opacity-50 text-white font-bold shadow-sm cursor-pointer"
          >
            {saving
              ? 'Atualizando Dashboard...'
              : parsed && parsed.records.length > 0
                ? `Importar ${parsed.records.length} Registro(s) e Atualizar Dashboard`
                : 'Importar Relatório'}
          </button>
        </div>
      </div>
    </div>
  );
};
