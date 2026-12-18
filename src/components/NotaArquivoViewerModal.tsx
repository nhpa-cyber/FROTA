import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Receipt,
  X,
} from 'lucide-react';
import {
  NotaPostadaArquivo,
  TipoNotaGd,
  openArquivoInNewTab,
} from '../utils/notasPostadasAlert';
import { PdfCanvasPreview } from './PdfCanvasPreview';

export interface NotaArquivoViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  tipoNota?: TipoNotaGd;
  nomeNotaGd?: string;
  nomeBoletoGd?: string;
  notaArquivo?: NotaPostadaArquivo;
  boletoArquivo?: NotaPostadaArquivo;
  evidenciaArquivo?: NotaPostadaArquivo;
  initialTab?: 'nota' | 'boleto' | 'evidencia';
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function decodeXmlDataUrl(dataUrl: string): string {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return dataUrl;
    const meta = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return '';
  }
}

function prettyFormatXml(xmlText: string): string {
  try {
    const cleaned = xmlText.replace(/>\s+</g, '><').trim();
    const tokens = cleaned.replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
    let indent = 0;
    const lines: string[] = [];
    for (const token of tokens) {
      if (/^<\/.+>/.test(token)) {
        indent = Math.max(0, indent - 1);
      }
      lines.push(`${'  '.repeat(indent)}${token}`);
      if (/^<[^!?/][^>]*[^/]>$/.test(token) && !token.includes('</')) {
        indent += 1;
      }
    }
    return lines.join('\n');
  } catch {
    return xmlText;
  }
}

interface XmlSummary {
  emitente: string;
  destinatario: string;
  numero: string;
  serie: string;
  chave: string;
  emissao: string;
  valorTotal: string;
  vencimento: string;
}

function extractXmlSummary(xmlText: string): XmlSummary | null {
  if (!xmlText.trim()) return null;
  try {
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return null;

    const getText = (parent: Document | Element | undefined, tag: string): string =>
      parent?.getElementsByTagName(tag)[0]?.textContent?.trim() || '';

    const emit = doc.getElementsByTagName('emit')[0] || doc.getElementsByTagName('PrestadorServico')[0];
    const dest = doc.getElementsByTagName('dest')[0] || doc.getElementsByTagName('TomadorServico')[0];

    const emitente =
      getText(emit, 'xNome') ||
      getText(emit, 'RazaoSocial') ||
      getText(doc, 'xNome');
    const destinatario =
      getText(dest, 'xNome') ||
      getText(dest, 'RazaoSocial');
    const numero = getText(doc, 'nNF') || getText(doc, 'Numero');
    const serie = getText(doc, 'serie') || getText(doc, 'Serie');
    const chave = getText(doc, 'chNFe') || doc.getElementsByTagName('infNFe')[0]?.getAttribute('Id')?.replace(/^NFe/, '') || '';
    const dh = getText(doc, 'dhEmi') || getText(doc, 'dEmi') || getText(doc, 'DataEmissao');
    const emissao = dh ? dh.slice(0, 10).split('-').reverse().join('/') : '';
    const vRaw = getText(doc, 'vNF') || getText(doc, 'ValorLiquidoNfse') || getText(doc, 'ValorServicos');
    const vNum = Number(vRaw);
    const valorTotal =
      vRaw && Number.isFinite(vNum)
        ? `R$ ${vNum.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '';
    const dVenc = getText(doc, 'dVenc') || getText(doc, 'DataVencimento');
    const vencimento = dVenc ? dVenc.slice(0, 10).split('-').reverse().join('/') : '';

    return {
      emitente,
      destinatario,
      numero,
      serie,
      chave,
      emissao,
      valorTotal,
      vencimento,
    };
  } catch {
    return null;
  }
}

function buildDownloadFilename(
  arquivo: NotaPostadaArquivo,
  tab: 'nota' | 'boleto' | 'evidencia',
  nomeNotaGd?: string,
  nomeBoletoGd?: string
): string {
  const extMatch = arquivo.fileName.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch
    ? `.${extMatch[1].toLowerCase()}`
    : arquivo.mimeType.includes('xml')
      ? '.xml'
      : arquivo.mimeType.startsWith('image/')
        ? '.jpg'
        : '.pdf';
  if (tab === 'evidencia') {
    if (nomeNotaGd && !nomeNotaGd.includes('NUMERO') && !nomeNotaGd.includes('FORNECEDOR')) {
      return `EVIDENCIA_${nomeNotaGd}${ext}`;
    }
    return arquivo.fileName || `evidencia_postagem${ext}`;
  }
  const gdBase = tab === 'boleto' ? nomeBoletoGd : nomeNotaGd;
  if (gdBase && !gdBase.includes('NUMERO') && !gdBase.includes('FORNECEDOR')) {
    return `${gdBase}${ext}`;
  }
  return arquivo.fileName || `documento${ext}`;
}

export const NotaArquivoViewerModal: React.FC<NotaArquivoViewerModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  tipoNota = 'NFC',
  nomeNotaGd,
  nomeBoletoGd,
  notaArquivo,
  boletoArquivo,
  evidenciaArquivo,
  initialTab = 'nota',
}) => {
  const [activeTab, setActiveTab] = useState<'nota' | 'boleto' | 'evidencia'>(initialTab);
  const [copiedXml, setCopiedXml] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab === 'evidencia' && evidenciaArquivo) {
      setActiveTab('evidencia');
    } else if (initialTab === 'boleto' && boletoArquivo) {
      setActiveTab('boleto');
    } else if (initialTab === 'nota' && notaArquivo) {
      setActiveTab('nota');
    } else if (notaArquivo) {
      setActiveTab('nota');
    } else if (boletoArquivo) {
      setActiveTab('boleto');
    } else if (evidenciaArquivo) {
      setActiveTab('evidencia');
    }
  }, [isOpen, initialTab, notaArquivo, boletoArquivo, evidenciaArquivo]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const activeFile =
    activeTab === 'boleto'
      ? boletoArquivo
      : activeTab === 'evidencia'
        ? evidenciaArquivo
        : notaArquivo;

  const isXml = Boolean(
    activeFile &&
      (activeFile.mimeType.includes('xml') || /\.xml$/i.test(activeFile.fileName))
  );
  const isImage = Boolean(
    activeFile && activeFile.mimeType.startsWith('image/')
  );

  const xmlDecoded = useMemo(() => {
    if (!isXml || !activeFile?.dataUrl) return '';
    return decodeXmlDataUrl(activeFile.dataUrl);
  }, [isXml, activeFile?.dataUrl]);

  const xmlPretty = useMemo(() => {
    if (!xmlDecoded) return '';
    return prettyFormatXml(xmlDecoded);
  }, [xmlDecoded]);

  const xmlSummary = useMemo(() => {
    if (!xmlDecoded) return null;
    return extractXmlSummary(xmlDecoded);
  }, [xmlDecoded]);

  if (!isOpen) return null;

  const downloadName = activeFile
    ? buildDownloadFilename(activeFile, activeTab, nomeNotaGd, nomeBoletoGd)
    : 'documento.pdf';

  const handleDownload = () => {
    if (!activeFile?.dataUrl) return;
    const link = document.createElement('a');
    link.href = activeFile.dataUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyXml = async () => {
    if (!xmlPretty) return;
    try {
      await navigator.clipboard.writeText(xmlPretty);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = xmlPretty;
      ta.className = 'fixed opacity-0 pointer-events-none';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedXml(true);
    window.setTimeout(() => setCopiedXml(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl h-[92vh] sm:h-[88vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-4 py-3 sm:px-5 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#0231cc] shrink-0" />
              <h3 className="font-display text-sm sm:text-base font-bold text-[#012499] truncate">
                {title}
              </h3>
            </div>
            {subtitle && (
              <p className="text-xs text-slate-600 truncate mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeFile?.dataUrl && (
              <>
                <button
                  type="button"
                  onClick={() => openArquivoInNewTab(activeFile)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir em nova aba</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar visualização"
              className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document switcher & file metadata strip */}
        <div className="px-4 py-2.5 sm:px-5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
            {notaArquivo && (
              <button
                type="button"
                onClick={() => setActiveTab('nota')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'nota'
                    ? 'bg-[#0231cc] text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Nota Fiscal ({tipoNota})</span>
              </button>
            )}
            {boletoArquivo && (
              <button
                type="button"
                onClick={() => setActiveTab('boleto')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'boleto'
                    ? 'bg-[#0231cc] text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Boleto Bancário</span>
              </button>
            )}
            {evidenciaArquivo && (
              <button
                type="button"
                onClick={() => setActiveTab('evidencia')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'evidencia'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                <span>Evidência de Postagem</span>
              </button>
            )}
          </div>

          {activeFile && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="font-medium text-slate-700 truncate max-w-[240px] sm:max-w-[360px]">
                {activeFile.fileName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{formatBytes(activeFile.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#012499]">
                {isXml ? 'XML' : isImage ? 'Imagem' : 'PDF'}
              </span>
            </div>
          )}
        </div>

        {/* Viewer viewport */}
        <div className="flex-1 min-h-0 bg-slate-100/90 p-3 sm:p-5 overflow-auto flex flex-col">
          {!activeFile || !activeFile.dataUrl ? (
            <div className="m-auto text-center max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Arquivo não disponível para visualização
              </p>
              <p className="text-xs text-slate-500">
                {activeFile?.fileName
                  ? `O arquivo "${activeFile.fileName}" foi registrado sem conteúdo em cache local. Conecte à nuvem ou anexe o documento novamente na tabela.`
                  : 'Nenhum documento anexado para esta aba.'}
              </p>
            </div>
          ) : isXml ? (
            <div className="w-full max-w-4xl mx-auto space-y-4">
              {xmlSummary && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-[#012499]">
                      Dados fiscais extraídos do XML
                    </span>
                    <span className="text-xs font-mono-tabular text-slate-500">
                      {xmlSummary.numero ? `Nº ${xmlSummary.numero}` : ''}
                      {xmlSummary.serie ? ` · Série ${xmlSummary.serie}` : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">Emitente</span>
                      <span className="font-semibold text-slate-900">
                        {xmlSummary.emitente || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Destinatário / Tomador</span>
                      <span className="font-semibold text-slate-900">
                        {xmlSummary.destinatario || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Valor total</span>
                      <span className="font-mono-tabular font-bold text-[#012499]">
                        {xmlSummary.valorTotal || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Emissão</span>
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {xmlSummary.emissao || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Vencimento</span>
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {xmlSummary.vencimento || 'Não informado no XML'}
                      </span>
                    </div>
                    {xmlSummary.chave && (
                      <div className="sm:col-span-2 lg:col-span-3">
                        <span className="text-slate-500 block">Chave de acesso</span>
                        <span className="font-mono-tabular text-[11px] text-slate-700 break-all">
                          {xmlSummary.chave}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Code2 className="w-4 h-4 text-[#0231cc]" />
                    <span>Conteúdo XML completo</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyXml()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {copiedXml ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar XML</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 text-[11px] leading-relaxed font-mono-tabular text-slate-800 overflow-x-auto max-h-[55vh]">
                  {xmlPretty || 'Conteúdo XML vazio.'}
                </pre>
              </div>
            </div>
          ) : isImage ? (
            <div className="m-auto max-w-full">
              <img
                src={activeFile.dataUrl}
                alt={activeFile.fileName}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto rounded-lg border border-slate-200 shadow-md bg-white"
              />
            </div>
          ) : (
            <PdfCanvasPreview
              dataUrl={activeFile.dataUrl}
              fileName={downloadName}
              onDownload={handleDownload}
            />
          )}
        </div>
      </div>
    </div>
  );
};
