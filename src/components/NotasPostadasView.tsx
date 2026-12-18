import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  NOTAS_POSTADAS_STORAGE_KEY,
  NOTAS_POSTADAS_UPDATED_EVENT,
  NotaPostadaArquivo,
  NotaPostadaRecord,
  TipoNotaGd,
  getLocalTodayDateKey,
  getVencimentoAlertInfo,
  openArquivoInNewTab,
  saveNotasPostadasLocal,
  summarizeNotasPostadasDue,
} from '../utils/notasPostadasAlert';
import { extrairNotaPdfComIA } from '../services/ai';
import { NotaArquivoViewerModal } from './NotaArquivoViewerModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface ParsedGdFields {
  tipo?: TipoNotaGd;
  num?: string;
  emi?: string;
  val?: string;
  forn?: string;
  ven?: string;
  emiFromFallback?: boolean;
}

interface ImportMetaState {
  fileNames: string[];
  aiUsed: boolean;
  aiObservations: string[];
  aiUnavailableMsg?: string;
}

interface LogItem {
  id: string;
  kind: 'ok' | 'warn';
  message: string;
}

interface NotasPostadasViewProps {
  records?: NotaPostadaRecord[];
  aliases?: Record<string, string>;
  onCreateRecord?: (record: NotaPostadaRecord) => void;
  onUpdateRecord?: (record: NotaPostadaRecord) => void;
  onTogglePaidRecord?: (id: string) => void;
  onDeleteRecord?: (id: string) => void;
  onSaveAlias?: (fullName: string, alias: string) => void;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type AlertFilterMode = 'todas' | 'urgentes' | 'proximas' | 'pagas';

interface ActiveViewerState {
  title: string;
  subtitle?: string;
  tipoNota?: TipoNotaGd;
  nomeNotaGd?: string;
  nomeBoletoGd?: string;
  notaArquivo?: NotaPostadaArquivo;
  boletoArquivo?: NotaPostadaArquivo;
  evidenciaArquivo?: NotaPostadaArquivo;
  initialTab: 'nota' | 'boleto' | 'evidencia';
}

const STORAGE_KEY = NOTAS_POSTADAS_STORAGE_KEY;
const ALIAS_PREFIX = 'alias3:';
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler o arquivo.'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Erro ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 1200;
        const h = img.naturalHeight || 900;
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

async function buildNotaAttachment(
  file: File,
  kind: 'nota' | 'boleto' | 'evidencia'
): Promise<NotaPostadaArquivo> {
  const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
  const dataUrl =
    kind === 'evidencia' && isImage
      ? await compressImageToDataUrl(file)
      : await readFileAsDataUrl(file);
  const inferredMime =
    kind === 'evidencia' && isImage
      ? 'image/jpeg'
      : file.type ||
        (/\.xml$/i.test(file.name)
          ? 'application/xml'
          : /\.pdf$/i.test(file.name)
            ? 'application/pdf'
            : 'application/octet-stream');
  return {
    kind,
    fileName: file.name,
    mimeType: inferredMime,
    sizeBytes: file.size,
    dataUrl,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

function fmtVal(s: string): string {
  let n = String(s).replace(/[^\d,.]/g, '');
  if (n.includes(',')) n = n.replace(/\./g, '').replace(',', '.');
  const x = parseFloat(n);
  if (Number.isNaN(x)) return '';
  return x.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function brToIso(d: string): string {
  const m = d.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

function formatIsoToBr(iso: string): string {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function shortName(n: string): string {
  const w = n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((x) => x);
  const kw = /COMERCIO|DISTRIBUIDORA|INDUSTRIA|PECAS|AUTOMOTIV|MATERIAIS|SERVICOS|TRANSPORTES/;
  const corp = /^(LTDA|ME|EPP|EIRELI|SA|S)$/;
  let a = w[0] || '';
  let b = w[1] || '';
  if (!b && a.length > 12) {
    const i = a.search(kw);
    if (i > 0) {
      const kwMatch = a.slice(i).match(kw);
      b = kwMatch ? kwMatch[0] : '';
      a = a.slice(0, i);
    }
  }
  if (corp.test(b)) b = '';
  return (b ? `${a}_${b}` : a).slice(0, 28);
}

function sanitizeFornForGd(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '')
    .replace(/_+/g, '_');
}

async function pdfText(file: File): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({ data: await file.arrayBuffer() });
  const pdf = await loadingTask.promise;
  let t = '';
  try {
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const page = await pdf.getPage(i);
      const c = await page.getTextContent();
      t +=
        c.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ') + ' ';
    }
  } finally {
    void loadingTask.destroy();
  }
  return t.replace(/\s+/g, ' ');
}

function fatorToDate(f: string): string {
  const num = Number(f);
  if (!Number.isFinite(num) || num < 1000) return '';
  const d = new Date(Date.UTC(1997, 9, 7) + num * 864e5);
  const lim = Date.UTC(2025, 1, 22);
  while (d.getTime() < lim) d.setTime(d.getTime() + 9000 * 864e5);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function extractVencimentoFromText(t: string): string {
  const labeledMatch =
    t.match(/(?:Data\s*(?:de|do)\s*)?Vencimento\D{0,30}(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/Vencto\.?\D{0,22}(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/Dt\.?\s*Venc\.?\D{0,22}(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/Venc\.?\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/Data\s*(?:Limite|para\s*Pagamento)\D{0,22}(\d{2}\/\d{2}\/\d{4})/i);
  if (labeledMatch) {
    const iso = brToIso(labeledMatch[1]);
    if (iso) return iso;
  }

  const cobrancaIdx = t.search(/FATURA|DUPLICATA|COBRAN[ÇC]A|PARCELA/i);
  if (cobrancaIdx >= 0) {
    const snippet = t.slice(cobrancaIdx, cobrancaIdx + 500);
    const dupMatch =
      snippet.match(/(\d{2}\/\d{2}\/\d{4})\s+(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2}/) ||
      snippet.match(/\b\d{1,3}(?:[\/\-]\d{1,3})?\s+(\d{2}\/\d{2}\/\d{4})/);
    if (dupMatch) {
      const iso = brToIso(dupMatch[1]);
      if (iso) return iso;
    }
  }

  return '';
}

function parseNota(t: string): ParsedGdFields {
  const r: ParsedGdFields = {};
  let m: RegExpMatchArray | null;

  if (/NFS-?e|Nota Fiscal de Servi[çc]o|Servi[çc]os Prestados|ISSQN|Tributa[çc][ãa]o Municipal|C[óo]digo de Verifica[çc][ãa]o/i.test(t)) {
    r.tipo = 'NFS';
  } else if (/DANFE|NF-e|NFC-e|CHAVE DE ACESSO/i.test(t)) {
    r.tipo = 'NFC';
  }

  const ch = t.replace(/\s+/g, '').match(/\d{44}/);
  if (ch) {
    r.num = ch[0].slice(25, 34).replace(/^0+/, '');
    r.emi = `20${ch[0].slice(2, 4)}-${ch[0].slice(4, 6)}-01`;
    r.emiFromFallback = true;
  }
  if (!r.num) {
    m =
      t.match(/N[º°o]\.?\s*:?\s*([\d.]{3,13})/i) ||
      t.match(/N[ÚU]MERO\D{0,12}([\d.]{3,13})/i);
    if (m) r.num = m[1].replace(/\./g, '').replace(/^0+/, '');
  }

  m =
    t.match(/DATA (?:DA |DE )?EMISS[ÃA]O\D{0,25}(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/EMISS[ÃA]O\D{0,20}(\d{2}\/\d{2}\/\d{4})/i) ||
    t.match(/Data e Hora(?: de)? Emiss[ãa]o\D{0,20}(\d{2}\/\d{2}\/\d{4})/i);
  if (m) {
    r.emi = brToIso(m[1]);
    r.emiFromFallback = false;
  } else {
    const firstDate = t.match(/(\d{2}\/\d{2}\/\d{4})/);
    if (firstDate) {
      r.emi = brToIso(firstDate[1]);
      r.emiFromFallback = true;
    }
  }

  m = t.match(/(?:VALOR TOTAL DA NOTA|VALOR TOTAL DOS SERVI[ÇC]OS|VALOR L[ÍI]QUIDO)\D{0,20}([\d.]+,\d{2})/i);
  if (m) {
    r.val = m[1];
  } else {
    const v = (t.match(/\d{1,3}(?:\.\d{3})*,\d{2}/g) || []).sort(
      (a, b) =>
        parseFloat(b.replace(/\./g, '').replace(',', '.')) -
        parseFloat(a.replace(/\./g, '').replace(',', '.'))
    );
    if (v[0]) r.val = v[0];
  }

  m =
    t.match(/RECEBEMOS DE (.+?) OS PRODUTOS/i) ||
    t.match(/IDENTIFICA[ÇC][ÃA]O DO EMITENTE\s+(.+?)(?:\s+CNPJ|\s+CPF|\s+RUA|\s+AV\.|\s+AVENIDA|\s+ROD|\s+ENDERE|\s+CEP|\s+\d{2}\.\d{3}\.\d{3})/i) ||
    t.match(/Raz[ãa]o Social[:\s]+(.+?)(?: CNPJ| CPF| Inscri| Endere| Nome Fantasia)/i);
  if (m) r.forn = m[1].trim();

  const ven = extractVencimentoFromText(t);
  if (ven) r.ven = ven;

  return r;
}

function parseXml(s: string): ParsedGdFields {
  const d = new DOMParser().parseFromString(s, 'text/xml');
  const g = (tag: string) => d.getElementsByTagName(tag)[0]?.textContent?.trim() || '';
  const e = d.getElementsByTagName('emit')[0];
  const prestador = d.getElementsByTagName('PrestadorServico')[0];
  const nome =
    e?.getElementsByTagName('xNome')[0]?.textContent?.trim() ||
    prestador?.getElementsByTagName('RazaoSocial')[0]?.textContent?.trim() ||
    g('xNome');
  const dh = g('dhEmi') || g('dEmi') || g('DataEmissao');
  const vnf = g('vNF') || g('ValorLiquidoNfse') || g('ValorServicos');
  const numRaw = g('nNF') || g('Numero');
  const mod = g('mod');
  const isNfse =
    Boolean(d.getElementsByTagName('InfNfse')[0]) ||
    Boolean(d.getElementsByTagName('CompNfse')[0]) ||
    Boolean(d.getElementsByTagName('Nfse')[0]);
  const dVenc = g('dVenc') || g('DataVencimento');

  return {
    tipo: isNfse ? 'NFS' : mod === '55' || mod === '65' ? 'NFC' : undefined,
    num: numRaw.replace(/^0+/, ''),
    emi: dh.slice(0, 10),
    val: vnf ? Number(vnf).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '',
    forn: nome,
    ven: dVenc ? dVenc.slice(0, 10) : '',
  };
}

function parseBoleto(t: string): ParsedGdFields {
  const r: ParsedGdFields = {};
  const venFromText = extractVencimentoFromText(t);
  if (venFromText) r.ven = venFromText;

  let m = t.match(/Data (?:do Documento|de Emiss[ãa]o)\D{0,25}(\d{2}\/\d{2}\/\d{4})/i);
  if (m) r.emi = brToIso(m[1]);
  m = t.match(/(?:N[uú]mero|N[º°o]\.?) ?(?:do )?Documento\D{0,15}([\d.]{3,13})/i);
  if (m) r.num = m[1].replace(/\./g, '').replace(/^0+/, '');
  m = t.match(
    /(\d{5}[.\s]?\d{5})\s+(\d{5}[.\s]?\d{6})\s+(\d{5}[.\s]?\d{6})\s+\d\s+(\d{14})/
  );
  if (m) {
    if (!r.ven) r.ven = fatorToDate(m[4].slice(0, 4));
    const parsedFromCode = parseInt(m[4].slice(4), 10);
    if (Number.isFinite(parsedFromCode) && parsedFromCode > 0) {
      r.val = (parsedFromCode / 100).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
      });
    }
  }
  if (!r.val) {
    m = t.match(/(?:Valor do Documento|Valor Cobrado|Valor Total|Valor a Pagar|Valor\s*\(=\))\D{0,25}([\d.]+,\d{2})/i);
    if (m) r.val = m[1];
  }
  m = t.match(
    /(?:Benefici[áa]rio|Cedente)\s*[:\-]?\s*([A-ZÀ-Ú0-9][A-ZÀ-Ú0-9\s.&,\-\/]{3,65}?)(?:\s+CNPJ|\s+CPF|\s+Ag[êe]ncia|\s+C[óo]digo|\s+\d{2}\.\d{3}\.\d{3})/i
  );
  if (m) r.forn = m[1].trim();
  return r;
}

export const NotasPostadasView: React.FC<NotasPostadasViewProps> = ({
  records: remoteNotas,
  aliases: remoteAliases,
  onCreateRecord,
  onUpdateRecord,
  onTogglePaidRecord,
  onDeleteRecord,
  onSaveAlias,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const evidenciaInputRef = useRef<HTMLInputElement | null>(null);
  const pendingEvidenciaRecordIdRef = useRef<string | null>(null);

  const [tipo, setTipo] = useState<TipoNotaGd>('NFC');
  const [num, setNum] = useState('');
  const [emi, setEmi] = useState('');
  const [forn, setForn] = useState('');
  const [val, setVal] = useState('');
  const [ven, setVen] = useState('');
  const [fullName, setFullName] = useState('');

  const [draftNotaArquivo, setDraftNotaArquivo] = useState<NotaPostadaArquivo | null>(null);
  const [draftBoletoArquivo, setDraftBoletoArquivo] = useState<NotaPostadaArquivo | null>(null);
  const [viewerState, setViewerState] = useState<ActiveViewerState | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [processingFiles, setProcessingFiles] = useState(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [uploadingEvidenciaId, setUploadingEvidenciaId] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [importMeta, setImportMeta] = useState<ImportMetaState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [localSavedNotas, setLocalSavedNotas] = useState<NotaPostadaRecord[]>(() => {
    const raw = safeGetStorage(STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as NotaPostadaRecord[]) : [];
    } catch {
      return [];
    }
  });
  const savedNotas = remoteNotas ?? localSavedNotas;
  const [searchQuery, setSearchQuery] = useState('');
  const [alertFilter, setAlertFilter] = useState<AlertFilterMode>('todas');
  const [todayKey, setTodayKey] = useState<string>(() => getLocalTodayDateKey());

  useEffect(() => {
    const refreshDay = () => {
      const next = getLocalTodayDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const intervalId = window.setInterval(refreshDay, 60000);
    window.addEventListener('visibilitychange', refreshDay);
    window.addEventListener('focus', refreshDay);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', refreshDay);
      window.removeEventListener('focus', refreshDay);
    };
  }, []);

  useEffect(() => {
    saveNotasPostadasLocal(savedNotas);
    window.dispatchEvent(new CustomEvent(NOTAS_POSTADAS_UPDATED_EVENT));
  }, [savedNotas]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const cleanForn = useMemo(() => sanitizeFornForGd(forn), [forn]);

  useEffect(() => {
    if (fullName && cleanForn) {
      safeSetStorage(`${ALIAS_PREFIX}${fullName}`, cleanForn);
      onSaveAlias?.(fullName, cleanForn);
    }
  }, [fullName, cleanForn, onSaveAlias]);

  const generatedNames = useMemo(() => {
    const cleanNum = num.replace(/\D/g, '');
    const cleanVal = val.replace(/[^\d.,]/g, '');
    const mm = emi ? `${emi.slice(5, 7)}${emi.slice(0, 4)}` : 'MMAAAA';
    const base = `${tipo}_${cleanNum || 'NUMERO'}_${mm}_${cleanForn || 'FORNECEDOR'}_${cleanVal || 'VALOR'}`;
    const venStr = ven
      ? `${ven.slice(8, 10)}${ven.slice(5, 7)}${ven.slice(0, 4)}`
      : 'DDMMAAAA';
    return {
      nota: base,
      boleto: `${venStr}_BOL_${base}`,
      formulario: `FORMULARIO_${base}`,
    };
  }, [tipo, num, emi, cleanForn, val, ven]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1200);
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setProcessingFiles(true);
    setProcessingStage('Extraindo texto dos arquivos...');
    const nextLogs: LogItem[] = [];
    const fileNames: string[] = files.map((f) => f.name);
    const aiObservations: string[] = [];
    let aiUsed = false;
    let aiUnavailableMsg: string | undefined;

    let draftTipo: TipoNotaGd = tipo;
    let draftNum = num;
    let draftEmi = emi;
    let draftEmiFromFallback = false;
    let draftVal = val;
    let draftForn = forn;
    let draftVen = ven;
    let draftFullName = fullName;

    let nextDraftNotaArquivo: NotaPostadaArquivo | null = draftNotaArquivo;
    let nextDraftBoletoArquivo: NotaPostadaArquivo | null = draftBoletoArquivo;

    const captureAttachment = async (
      file: File,
      kind: 'nota' | 'boleto'
    ): Promise<void> => {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        nextLogs.push({
          id: `size-${file.name}-${Date.now()}`,
          kind: 'warn',
          message: `⚠ ${file.name}: arquivo acima de 10 MB — leitura feita, mas a prévia não foi anexada.`,
        });
        return;
      }
      try {
        const attachment = await buildNotaAttachment(file, kind);
        if (kind === 'boleto') {
          nextDraftBoletoArquivo = attachment;
        } else {
          nextDraftNotaArquivo = attachment;
        }
      } catch {
        // Ignore preview read errors
      }
    };

    const applyFornecedor = (rawFornecedor: string) => {
      const cleaned = rawFornecedor.trim();
      if (!cleaned) return;
      draftFullName = cleaned;
      const alias = remoteAliases?.[cleaned] ?? safeGetStorage(`${ALIAS_PREFIX}${cleaned}`);
      draftForn = alias || shortName(cleaned);
    };

    const applyNotaFields = (r: ParsedGdFields) => {
      if (r.tipo) draftTipo = r.tipo;
      if (r.num) draftNum = r.num;
      if (r.emi) {
        draftEmi = r.emi;
        draftEmiFromFallback = Boolean(r.emiFromFallback);
      }
      if (r.val && !draftVal) draftVal = fmtVal(r.val);
      if (r.forn) applyFornecedor(r.forn);
      if (r.ven) draftVen = r.ven;
    };

    interface PendingPdfCheck {
      file: File;
      logId: string;
      text: string;
      isScanned: boolean;
      isBoleto: boolean;
    }

    const pendingPdfChecks: PendingPdfCheck[] = [];

    for (let idx = 0; idx < files.length; idx++) {
      const f = files[idx];
      const logId = `${f.name}-${idx}`;
      try {
        if (/\.xml$/i.test(f.name)) {
          const parsed = parseXml(await f.text());
          applyNotaFields(parsed);
          await captureAttachment(f, 'nota');
          const resumoXml = [
            parsed.num ? `NF ${parsed.num}` : '',
            parsed.ven ? `Venc. ${formatIsoToBr(parsed.ven)}` : 'sem vencimento no XML',
          ]
            .filter(Boolean)
            .join(' · ');
          nextLogs.push({
            id: logId,
            kind: parsed.ven ? 'ok' : 'warn',
            message: `✓ ${f.name}: XML lido (${resumoXml})`,
          });
          continue;
        }

        const t = await pdfText(f);
        const filenameHintsBoleto = /\bbol(eto)?\b|_bol_|^\d{8}_bol/i.test(f.name);
        if (t.length < 30) {
          const guessedKind: 'nota' | 'boleto' =
            filenameHintsBoleto || (Boolean(nextDraftNotaArquivo) && !nextDraftBoletoArquivo)
              ? 'boleto'
              : 'nota';
          await captureAttachment(f, guessedKind);
          pendingPdfChecks.push({
            file: f,
            logId,
            text: '',
            isScanned: true,
            isBoleto: guessedKind === 'boleto',
          });
          nextLogs.push({
            id: logId,
            kind: 'warn',
            message: `… ${f.name}: PDF escaneado detectado — iniciando leitura inteligente.`,
          });
          continue;
        }

        const isBoleto =
          ((/linha digit[áa]vel|benefici[áa]rio|cedente/i.test(t) && /vencimento/i.test(t)) ||
            filenameHintsBoleto) &&
          !/DANFE/i.test(t);

        if (isBoleto) {
          const b = parseBoleto(t);
          if (b.ven) draftVen = b.ven;
          if (b.emi && !draftEmi) draftEmi = b.emi;
          if (b.num && !draftNum) draftNum = b.num;
          if (b.val && !draftVal) draftVal = fmtVal(b.val);
          if (b.forn && !draftForn) applyFornecedor(b.forn);
          await captureAttachment(f, 'boleto');
          pendingPdfChecks.push({
            file: f,
            logId,
            text: t,
            isScanned: false,
            isBoleto: true,
          });
          nextLogs.push({
            id: logId,
            kind: b.ven ? 'ok' : 'warn',
            message: b.ven
              ? `✓ ${f.name}: boleto lido (Venc. ${formatIsoToBr(b.ven)})`
              : `… ${f.name}: boleto sem vencimento identificado localmente`,
          });
        } else {
          const n = parseNota(t);
          applyNotaFields(n);
          await captureAttachment(f, 'nota');
          pendingPdfChecks.push({
            file: f,
            logId,
            text: t,
            isScanned: false,
            isBoleto: false,
          });
          nextLogs.push({
            id: logId,
            kind: n.ven ? 'ok' : 'warn',
            message: n.ven
              ? `✓ ${f.name}: nota lida (Venc. ${formatIsoToBr(n.ven)})`
              : `… ${f.name}: nota lida localmente (vencimento não identificado ainda)`,
          });
        }
      } catch {
        nextLogs.push({
          id: logId,
          kind: 'warn',
          message: `⚠ ${f.name}: não foi possível abrir este arquivo.`,
        });
      }
    }

    const needsAiExtraction = () =>
      !draftVen || !draftNum || !draftEmi || !draftForn || !draftVal || draftEmiFromFallback;

    for (const pdfItem of pendingPdfChecks) {
      if (!pdfItem.isScanned && !needsAiExtraction()) {
        const existingLog = nextLogs.find((l) => l.id === pdfItem.logId);
        if (existingLog && existingLog.message.startsWith('…')) {
          existingLog.kind = 'ok';
          existingLog.message = existingLog.message.replace(/^… /, '✓ ');
        }
        continue;
      }

      try {
        aiUsed = true;
        setProcessingStage(
          `Analisando ${pdfItem.file.name} com leitura inteligente (buscando vencimento e dados da nota)...`
        );
        const aiRes = await extrairNotaPdfComIA(pdfItem.file, pdfItem.text);

        if (aiRes.tipoNota) draftTipo = aiRes.tipoNota;
        if (aiRes.numero && !draftNum) draftNum = aiRes.numero;
        if (aiRes.emissao && (!draftEmi || draftEmiFromFallback)) {
          draftEmi = aiRes.emissao;
          draftEmiFromFallback = false;
        }
        if (aiRes.valor && !draftVal) draftVal = fmtVal(aiRes.valor) || aiRes.valor;
        if (aiRes.fornecedor && !draftForn) applyFornecedor(aiRes.fornecedor);
        if (aiRes.vencimento && !draftVen) draftVen = aiRes.vencimento;
        if (aiRes.observacao) aiObservations.push(aiRes.observacao);

        const foundSummary = [
          aiRes.numero ? `Nº ${aiRes.numero}` : '',
          aiRes.emissao ? `Emissão ${formatIsoToBr(aiRes.emissao)}` : '',
          aiRes.vencimento ? `Venc. ${formatIsoToBr(aiRes.vencimento)}` : 'sem vencimento no PDF',
          aiRes.valor ? `R$ ${aiRes.valor}` : '',
        ]
          .filter(Boolean)
          .join(' · ');

        const logTarget = nextLogs.find((l) => l.id === pdfItem.logId);
        if (logTarget) {
          const hasVencAfter = Boolean(draftVen || aiRes.vencimento);
          logTarget.kind = hasVencAfter ? 'ok' : 'warn';
          logTarget.message = `${hasVencAfter ? '✓' : '⚠'} ${pdfItem.file.name} (IA): ${foundSummary || 'leitura concluída'}`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'HTTP_405_STATIC_PREVIEW') {
          aiUnavailableMsg =
            'A leitura avançada com IA requer o servidor ativo. Os campos extraídos diretamente do texto foram mantidos; complete o que faltar manualmente.';
        } else {
          aiUnavailableMsg = msg;
        }

        const logTarget = nextLogs.find((l) => l.id === pdfItem.logId);
        if (logTarget) {
          if (pdfItem.isScanned) {
            logTarget.kind = 'warn';
            logTarget.message = `⚠ ${pdfItem.file.name}: PDF escaneado e leitura inteligente indisponível (${aiUnavailableMsg}). Preencha manualmente.`;
          } else {
            logTarget.kind = draftVen ? 'ok' : 'warn';
            logTarget.message = draftVen
              ? `✓ ${pdfItem.file.name}: lido pelo texto do PDF`
              : `⚠ ${pdfItem.file.name}: vencimento não encontrado no texto do PDF`;
          }
        }
      }
    }

    setTipo(draftTipo);
    setNum(draftNum);
    setEmi(draftEmi);
    setVal(draftVal);
    setForn(draftForn);
    setVen(draftVen);
    setFullName(draftFullName);
    setDraftNotaArquivo(nextDraftNotaArquivo);
    setDraftBoletoArquivo(nextDraftBoletoArquivo);
    setLogs(nextLogs);
    setImportMeta({
      fileNames,
      aiUsed,
      aiObservations,
      aiUnavailableMsg,
    });
    setProcessingStage('');
    setProcessingFiles(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSwapDraftAttachments = () => {
    const prevNota = draftNotaArquivo;
    const prevBoleto = draftBoletoArquivo;
    setDraftNotaArquivo(prevBoleto ? { ...prevBoleto, kind: 'nota' } : null);
    setDraftBoletoArquivo(prevNota ? { ...prevNota, kind: 'boleto' } : null);
  };

  const handleOpenDraftViewer = (initialTab: 'nota' | 'boleto') => {
    if (!draftNotaArquivo && !draftBoletoArquivo) return;
    const targetFile = initialTab === 'boleto' ? draftBoletoArquivo : draftNotaArquivo;
    if (openArquivoInNewTab(targetFile ?? undefined)) return;
    setViewerState({
      title: `Prévia do documento importado · ${tipo} ${num.replace(/\D/g, '') || 'S/N'}`,
      subtitle: `${cleanForn || 'Fornecedor não informado'}${val ? ` · R$ ${val}` : ''}`,
      tipoNota: tipo,
      nomeNotaGd: generatedNames.nota,
      nomeBoletoGd: generatedNames.boleto,
      notaArquivo: draftNotaArquivo ?? undefined,
      boletoArquivo: draftBoletoArquivo ?? undefined,
      initialTab,
    });
  };

  const handleOpenRecordViewer = (
    record: NotaPostadaRecord,
    initialTab: 'nota' | 'boleto' | 'evidencia'
  ) => {
    const targetFile =
      initialTab === 'boleto'
        ? record.boletoArquivo
        : initialTab === 'evidencia'
          ? record.evidenciaPostagem
          : record.notaArquivo;
    if (openArquivoInNewTab(targetFile)) return;
    setViewerState({
      title: `${record.tipo} · ${record.numero} — ${record.fornecedor}`,
      subtitle: `Valor: R$ ${record.valor} · Emissão: ${formatIsoToBr(record.emissao)} · Vencimento: ${formatIsoToBr(record.vencimento)}`,
      tipoNota: record.tipo,
      nomeNotaGd: record.nomeNota,
      nomeBoletoGd: record.nomeBoleto,
      notaArquivo: record.notaArquivo,
      boletoArquivo: record.boletoArquivo,
      evidenciaArquivo: record.evidenciaPostagem,
      initialTab,
    });
  };

  const handleClearFields = () => {
    setTipo('NFC');
    setNum('');
    setEmi('');
    setForn('');
    setVal('');
    setVen('');
    setFullName('');
    setDraftNotaArquivo(null);
    setDraftBoletoArquivo(null);
    setLogs([]);
    setImportMeta(null);
  };

  const handleRegisterPostedNote = () => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const record: NotaPostadaRecord = {
      id: `np-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tipo,
      numero: num.replace(/\D/g, '') || 'S/N',
      emissao: emi,
      fornecedor: cleanForn || 'FORNECEDOR',
      valor: fmtVal(val) || val || '0,00',
      vencimento: ven,
      nomeNota: generatedNames.nota,
      nomeBoleto: generatedNames.boleto,
      nomeFormulario: generatedNames.formulario,
      createdAtIso: new Date().toISOString(),
      notaArquivo: draftNotaArquivo ?? undefined,
      boletoArquivo: draftBoletoArquivo ?? undefined,
    };
    if (onCreateRecord) {
      onCreateRecord(record);
    } else {
      setLocalSavedNotas((prev) => [record, ...prev]);
    }
    setFeedback('Nota registrada na lista de Notas Postadas.');
  };

  const handleTogglePaid = (id: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (onTogglePaidRecord) {
      onTogglePaidRecord(id);
      return;
    }
    setLocalSavedNotas((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pago: !item.pago } : item))
    );
  };

  const handleDeleteSaved = (id: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (onDeleteRecord) {
      onDeleteRecord(id);
      return;
    }
    setLocalSavedNotas((prev) => prev.filter((item) => item.id !== id));
  };

  const handleTriggerEvidenciaUpload = (recordId: string) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    pendingEvidenciaRecordIdRef.current = recordId;
    evidenciaInputRef.current?.click();
  };

  const handleEvidenciaFileSelected = async (file: File) => {
    const recordId = pendingEvidenciaRecordIdRef.current;
    pendingEvidenciaRecordIdRef.current = null;
    if (evidenciaInputRef.current) evidenciaInputRef.current.value = '';
    if (!recordId) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setFeedback('Arquivo acima de 10 MB. Reduza o tamanho antes de anexar a evidência.');
      return;
    }

    const target = savedNotas.find((n) => n.id === recordId);
    if (!target) return;

    setUploadingEvidenciaId(recordId);
    try {
      const attachment = await buildNotaAttachment(file, 'evidencia');
      const updated: NotaPostadaRecord = {
        ...target,
        evidenciaPostagem: attachment,
      };
      if (onUpdateRecord) {
        onUpdateRecord(updated);
      } else {
        setLocalSavedNotas((prev) =>
          prev.map((item) => (item.id === recordId ? updated : item))
        );
      }
      setFeedback(`Evidência de postagem anexada em ${target.tipo} ${target.numero}.`);
    } catch {
      setFeedback('Não foi possível ler o arquivo da evidência. Tente novamente.');
    } finally {
      setUploadingEvidenciaId(null);
    }
  };

  const handleRemoveEvidencia = (record: NotaPostadaRecord) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const updated: NotaPostadaRecord = {
      ...record,
      evidenciaPostagem: undefined,
    };
    if (onUpdateRecord) {
      onUpdateRecord(updated);
    } else {
      setLocalSavedNotas((prev) =>
        prev.map((item) => (item.id === record.id ? updated : item))
      );
    }
    setFeedback(`Evidência removida de ${record.tipo} ${record.numero}.`);
  };

  const nowRefDate = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [todayKey]);

  const dueSummary = useMemo(
    () => summarizeNotasPostadasDue(savedNotas, nowRefDate),
    [savedNotas, nowRefDate]
  );

  const draftVenAlert = useMemo(
    () => (ven ? getVencimentoAlertInfo(ven, false, nowRefDate) : null),
    [ven, nowRefDate]
  );

  const missingAfterImport = useMemo(() => {
    if (!importMeta) return [];
    const missing: Array<{
      key: 'ven' | 'num' | 'emi' | 'forn' | 'val';
      label: string;
      hint: string;
      priority: boolean;
    }> = [];

    if (!ven.trim()) {
      missing.push({
        key: 'ven',
        label: 'Data de vencimento',
        hint: 'Não consta no arquivo importado. Anexe também o boleto em PDF ou preencha a data manualmente.',
        priority: true,
      });
    }
    if (!num.trim()) {
      missing.push({
        key: 'num',
        label: 'Número da nota',
        hint: 'Informe o número da nota fiscal.',
        priority: false,
      });
    }
    if (!emi.trim()) {
      missing.push({
        key: 'emi',
        label: 'Emissão da nota',
        hint: 'Informe a data de emissão.',
        priority: false,
      });
    }
    if (!forn.trim()) {
      missing.push({
        key: 'forn',
        label: 'Fornecedor',
        hint: 'Informe o nome do fornecedor/emitente.',
        priority: false,
      });
    }
    if (!val.trim()) {
      missing.push({
        key: 'val',
        label: 'Valor',
        hint: 'Informe o valor total da nota ou boleto.',
        priority: false,
      });
    }
    return missing;
  }, [importMeta, ven, num, emi, forn, val]);

  const missingKeysSet = useMemo(
    () => new Set(missingAfterImport.map((item) => item.key)),
    [missingAfterImport]
  );

  const filteredNotas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedNotas.filter((n) => {
      const info = getVencimentoAlertInfo(n.vencimento, Boolean(n.pago), nowRefDate);
      if (alertFilter === 'urgentes' && info.status !== 'due-today' && info.status !== 'overdue') {
        return false;
      }
      if (alertFilter === 'proximas' && info.status !== 'due-soon' && info.status !== 'due-today') {
        return false;
      }
      if (alertFilter === 'pagas' && info.status !== 'paid') {
        return false;
      }
      if (!q) return true;
      return (
        n.fornecedor.toLowerCase().includes(q) ||
        n.numero.toLowerCase().includes(q) ||
        n.nomeNota.toLowerCase().includes(q) ||
        n.nomeBoleto.toLowerCase().includes(q) ||
        (n.evidenciaPostagem?.fileName || '').toLowerCase().includes(q) ||
        info.label.toLowerCase().includes(q)
      );
    });
  }, [savedNotas, searchQuery, alertFilter, nowRefDate]);

  return (
    <div className="space-y-4 pb-6">
      {/* Alertas de Vencimento (Hoje / Vencidas / Próximas) */}
      {(dueSummary.dueTodayCount > 0 || dueSummary.overdueCount > 0 || dueSummary.dueSoonCount > 0) && (
        <div className="space-y-2.5">
          {dueSummary.dueTodayCount > 0 && (
            <div
              role="alert"
              className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3.5 shadow-xs flex flex-col gap-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-amber-950">
                      Aviso de Vencimento: {dueSummary.dueTodayCount}{' '}
                      {dueSummary.dueTodayCount === 1
                        ? 'nota vence hoje e está para vencer!'
                        : 'notas vencem hoje e estão para vencer!'}
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Confira o pagamento hoje ({formatIsoToBr(todayKey)}) para evitar atrasos.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertFilter((prev) => (prev === 'urgentes' ? 'todas' : 'urgentes'))}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  {alertFilter === 'urgentes' ? 'Mostrar todas' : 'Filtrar urgentes'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {dueSummary.dueTodayItems.map((item) => {
                  const hasAttachment = Boolean(
                    item.boletoArquivo?.dataUrl || item.notaArquivo?.dataUrl
                  );
                  return (
                    <div
                      key={item.id}
                      className="inline-flex items-center gap-2 rounded-lg bg-white border border-amber-300 px-2.5 py-1.5 text-xs text-amber-950"
                    >
                      <span className="font-bold">{item.fornecedor}</span>
                      <span className="font-mono-tabular text-amber-800">
                        {item.tipo} {item.numero}
                      </span>
                      <span className="font-mono-tabular font-semibold">R$ {item.valor}</span>
                      {hasAttachment && (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenRecordViewer(
                              item,
                              item.boletoArquivo?.dataUrl ? 'boleto' : 'nota'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Ver</span>
                        </button>
                      )}
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => handleTogglePaid(item.id)}
                          className="ml-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Marcar pago
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dueSummary.overdueCount > 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
                <div className="text-xs text-rose-900">
                  <span className="font-bold">
                    {dueSummary.overdueCount}{' '}
                    {dueSummary.overdueCount === 1
                      ? 'nota vencida sem baixa de pagamento:'
                      : 'notas vencidas sem baixa de pagamento:'}
                  </span>{' '}
                  {dueSummary.overdueItems
                    .slice(0, 4)
                    .map((item) => `${item.fornecedor} (${item.tipo} ${item.numero} · R$ ${item.valor})`)
                    .join(' · ')}
                  {dueSummary.overdueCount > 4 ? ` (+${dueSummary.overdueCount - 4})` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertFilter('urgentes')}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                Ver vencidas
              </button>
            </div>
          )}

          {dueSummary.dueSoonCount > 0 && dueSummary.dueTodayCount === 0 && (
            <div className="rounded-xl border border-blue-200 bg-[#EEF4FC] px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[#012499]">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#0231cc] shrink-0" />
                <span>
                  <strong>{dueSummary.dueSoonCount}</strong>{' '}
                  {dueSummary.dueSoonCount === 1
                    ? 'nota vence nos próximos 3 dias.'
                    : 'notas vencem nos próximos 3 dias.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAlertFilter('proximas')}
                className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 font-semibold text-[#012499] cursor-pointer shrink-0"
              >
                Ver próximas
              </button>
            </div>
          )}
        </div>
      )}

      {/* Cabeçalho e Dropzone Nomenclatura GD */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#012499]">
              Nomenclatura GD · Notas Postadas
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Arraste a nota (PDF ou XML) e o boleto (PDF). Os campos são preenchidos sozinhos; confira e copie os nomes padronizados.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearFields}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Limpar campos</span>
          </button>
        </div>

        {/* Dropzone */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragActive(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors cursor-pointer ${
            dragActive
              ? 'border-[#0231cc] bg-[#EEF4FC]'
              : 'border-[#2455F5]/60 bg-[#F8FAFD] hover:bg-[#EEF4FC]/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.xml"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFiles(e.target.files);
              }
            }}
            className="hidden"
          />
          {processingFiles ? (
            <Loader2 className="w-7 h-7 text-[#0231cc] mx-auto mb-2 animate-spin" />
          ) : (
            <Upload className="w-7 h-7 text-[#0231cc] mx-auto mb-2" />
          )}
          <p className="text-sm font-semibold text-[#012499]">
            {processingFiles
              ? processingStage || 'Lendo arquivos...'
              : 'Arraste os arquivos aqui ou clique para escolher (PDF ou XML)'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Lê notas e boletos automaticamente (inclusive PDF escaneado) e avisa se faltar data de vencimento ou outros dados
          </p>
        </div>

        {logs.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1 text-xs">
            {logs.map((item) => (
              <div
                key={item.id}
                className={
                  item.kind === 'warn'
                    ? 'font-semibold text-amber-800'
                    : 'font-medium text-emerald-800'
                }
              >
                {item.message}
              </div>
            ))}
          </div>
        )}

        {(draftNotaArquivo || draftBoletoArquivo) && (
          <div className="rounded-xl border border-blue-200/90 bg-[#EEF4FC]/60 px-3.5 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#012499]">
                <Eye className="w-4 h-4 text-[#0231cc]" />
                <span>Arquivos importados prontos para visualização</span>
              </div>
              <button
                type="button"
                onClick={handleSwapDraftAttachments}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-[11px] font-semibold text-[#012499] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Inverter Nota / Boleto</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[#0231cc] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#012499]">
                      Nota Fiscal ({tipo})
                    </div>
                    <div className="text-xs text-slate-700 truncate">
                      {draftNotaArquivo
                        ? `${draftNotaArquivo.fileName} · ${formatFileSize(draftNotaArquivo.sizeBytes)}`
                        : 'Nenhuma nota anexada'}
                    </div>
                  </div>
                </div>
                {draftNotaArquivo && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenDraftViewer('nota')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Visualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftNotaArquivo(null)}
                      title="Remover nota anexada"
                      aria-label="Remover nota anexada"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-800">
                      Boleto Bancário
                    </div>
                    <div className="text-xs text-slate-700 truncate">
                      {draftBoletoArquivo
                        ? `${draftBoletoArquivo.fileName} · ${formatFileSize(draftBoletoArquivo.sizeBytes)}`
                        : 'Nenhum boleto anexado'}
                    </div>
                  </div>
                </div>
                {draftBoletoArquivo && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenDraftViewer('boleto')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Visualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftBoletoArquivo(null)}
                      title="Remover boleto anexado"
                      aria-label="Remover boleto anexado"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {importMeta && missingAfterImport.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border-2 border-amber-400 bg-amber-50/90 px-4 py-3.5 space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs sm:text-sm font-bold text-amber-950">
                    Atenção: {missingAfterImport.length === 1 ? '1 informação não foi encontrada' : `${missingAfterImport.length} informações não foram encontradas`} no arquivo importado
                  </p>
                  {importMeta.aiUsed && !importMeta.aiUnavailableMsg && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-amber-300 text-[10px] font-semibold text-amber-900">
                      <Sparkles className="w-3 h-3" />
                      Verificado com leitura inteligente
                    </span>
                  )}
                </div>
                <p className="text-xs text-amber-900">
                  Para concluir corretamente o registro, preencha os campos destacados abaixo ou anexe outro arquivo complementar (ex.: boleto):
                </p>
                <ul className="space-y-1 pt-1">
                  {missingAfterImport.map((item) => (
                    <li
                      key={item.key}
                      className={`text-xs rounded-lg px-2.5 py-1.5 border ${
                        item.priority
                          ? 'bg-rose-50 border-rose-300 text-rose-950 font-semibold'
                          : 'bg-white/80 border-amber-200 text-amber-950'
                      }`}
                    >
                      <span className="font-bold">• {item.label}:</span> {item.hint}
                    </li>
                  ))}
                </ul>
                {importMeta.aiObservations.length > 0 && (
                  <p className="text-[11px] text-amber-900/90 pt-0.5">
                    Obs. da leitura: {importMeta.aiObservations.join(' · ')}
                  </p>
                )}
                {importMeta.aiUnavailableMsg && (
                  <p className="text-[11px] text-amber-900/90 pt-0.5">
                    {importMeta.aiUnavailableMsg}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {importMeta && missingAfterImport.length === 0 && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-900"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Leitura completa: todos os campos obrigatórios (incluindo a data de vencimento) foram preenchidos automaticamente. Confira abaixo antes de registrar.
            </span>
          </div>
        )}

        {/* Campos editáveis */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="gd-tipo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Tipo
            </label>
            <select
              id="gd-tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoNotaGd)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
            >
              <option value="NFC">NFC</option>
              <option value="NFS">NFS</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="gd-num"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Número da nota
            </label>
            <input
              id="gd-num"
              type="text"
              inputMode="numeric"
              value={num}
              onChange={(e) => setNum(e.target.value)}
              placeholder="Ex.: 12345"
              className={`w-full h-10 px-3 rounded-lg border bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] ${
                missingKeysSet.has('num') ? 'border-amber-500 bg-amber-50/30' : 'border-slate-300'
              }`}
            />
            {missingKeysSet.has('num') && (
              <p className="mt-1 text-[11px] font-semibold text-amber-800">
                Faltando — preencha o número
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="gd-emi"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Emissão da nota
            </label>
            <input
              id="gd-emi"
              type="date"
              value={emi}
              onChange={(e) => setEmi(e.target.value)}
              className={`w-full h-10 px-3 rounded-lg border bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] ${
                emi ? 'border-slate-300' : 'border-rose-400'
              }`}
            />
            {missingKeysSet.has('emi') && (
              <p className="mt-1 text-[11px] font-semibold text-rose-700">
                Faltando — informe a data de emissão
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="gd-forn"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Fornecedor (como no GD)
            </label>
            <input
              id="gd-forn"
              type="text"
              value={forn}
              onChange={(e) => setForn(e.target.value)}
              placeholder="Ex.: AUTO_PECAS"
              className={`w-full h-10 px-3 rounded-lg border bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] ${
                missingKeysSet.has('forn') ? 'border-amber-500 bg-amber-50/30' : 'border-slate-300'
              }`}
            />
            {missingKeysSet.has('forn') && (
              <p className="mt-1 text-[11px] font-semibold text-amber-800">
                Faltando — informe o fornecedor
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="gd-val"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Valor
            </label>
            <input
              id="gd-val"
              type="text"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              onBlur={() => {
                const formatted = fmtVal(val);
                if (formatted) setVal(formatted);
              }}
              placeholder="1.215,28"
              className={`w-full h-10 px-3 rounded-lg border bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] ${
                missingKeysSet.has('val') ? 'border-amber-500 bg-amber-50/30' : 'border-slate-300'
              }`}
            />
            {missingKeysSet.has('val') && (
              <p className="mt-1 text-[11px] font-semibold text-amber-800">
                Faltando — informe o valor
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="gd-ven"
                className="block text-xs font-semibold text-slate-700"
              >
                Data de Vencimento
              </label>
              {draftVenAlert ? (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${draftVenAlert.badgeClass}`}
                >
                  {draftVenAlert.label}
                </span>
              ) : (
                missingKeysSet.has('ven') && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-rose-300 bg-rose-100 text-[11px] font-bold text-rose-800">
                    Não encontrada no PDF
                  </span>
                )
              )}
            </div>
            <input
              id="gd-ven"
              type="date"
              value={ven}
              onChange={(e) => setVen(e.target.value)}
              className={`w-full h-10 px-3 rounded-lg border bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5] ${
                missingKeysSet.has('ven')
                  ? 'border-2 border-rose-500 bg-rose-50/40'
                  : 'border-slate-300'
              }`}
            />
            {missingKeysSet.has('ven') && (
              <p className="mt-1 text-[11px] font-semibold text-rose-700">
                Importante: informe a data de vencimento ou importe o boleto
              </p>
            )}
          </div>
        </div>

        {/* Resultados padronizados (NOTA e BOLETO) */}
        <div className="rounded-xl border border-blue-200/80 bg-[#F8FAFD] p-4 space-y-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#012499] mb-1">
              NOTA
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto whitespace-nowrap px-3 py-2.5 rounded-lg bg-white border border-slate-200 font-mono-tabular text-xs sm:text-sm font-semibold text-slate-900">
                {generatedNames.nota}
              </code>
              {draftNotaArquivo && (
                <button
                  type="button"
                  onClick={() => handleOpenDraftViewer('nota')}
                  title="Visualizar Nota importada"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-xs font-semibold text-[#012499] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Visualizar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy('out-nota', generatedNames.nota)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                {copiedKey === 'out-nota' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copiado ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#012499] mb-1">
              BOLETO
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto whitespace-nowrap px-3 py-2.5 rounded-lg bg-white border border-slate-200 font-mono-tabular text-xs sm:text-sm font-semibold text-slate-900">
                {generatedNames.boleto}
              </code>
              {draftBoletoArquivo && (
                <button
                  type="button"
                  onClick={() => handleOpenDraftViewer('boleto')}
                  title="Visualizar Boleto importado"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-xs font-semibold text-[#012499] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Visualizar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy('out-boleto', generatedNames.boleto)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                {copiedKey === 'out-boleto' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copiado ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#012499] mb-1">
              FORMULÁRIO
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto whitespace-nowrap px-3 py-2.5 rounded-lg bg-white border border-slate-200 font-mono-tabular text-xs sm:text-sm font-semibold text-slate-900">
                {generatedNames.formulario}
              </code>
              <button
                type="button"
                onClick={() => void handleCopy('out-formulario', generatedNames.formulario)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                {copiedKey === 'out-formulario' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copiado ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70">
            <span className="text-[11px] text-slate-500">
              {fullName
                ? `Razão social detectada: ${fullName} (apelido salvo automaticamente para este fornecedor)`
                : 'Dica: ao editar o nome do fornecedor após importar, o sistema memoriza o apelido para próximas notas.'}
            </span>

            {!readOnly && (
              <button
                type="button"
                onClick={handleRegisterPostedNote}
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Registrar em Notas Postadas</span>
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </section>

      {/* Histórico de Notas Postadas */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Receipt className="w-4 h-4 text-[#0231cc]" />
            <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
              Notas Postadas Registradas ({filteredNotas.length})
            </h3>
            {dueSummary.urgentCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-300 bg-amber-100 text-[11px] font-bold text-amber-900">
                <BellRing className="w-3 h-3" />
                {dueSummary.dueTodayCount > 0
                  ? `${dueSummary.dueTodayCount} vence(m) hoje`
                  : `${dueSummary.overdueCount} vencida(s)`}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'urgentes', label: `Hoje/Vencidas (${dueSummary.urgentCount})` },
                  { id: 'proximas', label: `Próx. 3d (${dueSummary.dueSoonCount + dueSummary.dueTodayCount})` },
                  { id: 'pagas', label: 'Pagas' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAlertFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    alertFilter === tab.id
                      ? 'bg-[#0231cc] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar por fornecedor, nº ou alerta..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>
          </div>
        </div>

        {filteredNotas.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <FileText className="w-7 h-7 text-[#2455F5]/60 mx-auto" />
            <p className="text-xs font-semibold text-[#012499]">
              {savedNotas.length === 0
                ? 'Nenhuma nota registrada nesta lista ainda'
                : 'Nenhuma nota corresponde ao filtro selecionado'}
            </p>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              {savedNotas.length === 0
                ? 'Preencha ou importe uma nota acima e clique em "Registrar em Notas Postadas" para manter o histórico rápido de postagens.'
                : 'Ajuste a busca ou selecione "Todas" para visualizar todos os registros.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto lg:overflow-x-visible border border-slate-200 rounded-xl">
            <input
              ref={evidenciaInputRef}
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleEvidenciaFileSelected(file);
              }}
              className="hidden"
            />
            <table className="w-full min-w-[960px] lg:min-w-0 lg:table-fixed text-left border-collapse text-[11px]">
              <thead className="bg-[#EEF4FC] text-[#012499] font-bold border-b border-blue-200/80">
                <tr>
                  <th className="py-2.5 px-2 w-[8.5%]">Tipo / Nº</th>
                  <th className="py-2.5 px-1.5 w-[7%]">Emissão</th>
                  <th className="py-2.5 px-2 w-[9.5%]">Fornecedor</th>
                  <th className="py-2.5 px-1.5 w-[7.5%]">Valor</th>
                  <th className="py-2.5 px-1.5 w-[7%]">Vencim.</th>
                  <th className="py-2.5 px-1.5 w-[13.5%]">Alerta (Dias)</th>
                  <th className="py-2.5 px-2 w-[12.5%]">Nomenclatura NOTA</th>
                  <th className="py-2.5 px-2 w-[12.5%]">Nomenclatura BOLETO</th>
                  <th className="py-2.5 px-2 w-[12.5%]">Evidência de Postagens</th>
                  <th className="py-2.5 px-2 w-[9.5%] text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredNotas.map((item) => {
                  const alertInfo = getVencimentoAlertInfo(
                    item.vencimento,
                    Boolean(item.pago),
                    nowRefDate
                  );
                  const hasNotaDoc = Boolean(item.notaArquivo?.dataUrl);
                  const hasBoletoDoc = Boolean(item.boletoArquivo?.dataUrl);
                  const hasEvidenciaDoc = Boolean(item.evidenciaPostagem?.dataUrl);
                  const isUploadingEvidencia = uploadingEvidenciaId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-blue-50/35 align-middle ${alertInfo.rowClass}`}
                    >
                      <td
                        title={`${item.tipo} · ${item.numero}`}
                        className="py-2 px-2 truncate font-mono-tabular font-bold text-[#012499]"
                      >
                        {item.tipo} · {item.numero}
                      </td>
                      <td className="py-2 px-1.5 whitespace-nowrap font-mono-tabular text-slate-700">
                        {formatIsoToBr(item.emissao)}
                      </td>
                      <td
                        title={item.fornecedor}
                        className="py-2 px-2 truncate font-semibold text-slate-900"
                      >
                        {item.fornecedor}
                      </td>
                      <td className="py-2 px-1.5 whitespace-nowrap font-mono-tabular font-semibold text-slate-900">
                        R$ {item.valor}
                      </td>
                      <td className="py-2 px-1.5 whitespace-nowrap font-mono-tabular text-slate-700">
                        {formatIsoToBr(item.vencimento)}
                      </td>
                      <td className="py-2 px-1.5">
                        <span
                          title={alertInfo.label}
                          className={`inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${alertInfo.badgeClass}`}
                        >
                          {alertInfo.status === 'due-today' && <BellRing className="w-3 h-3 shrink-0" />}
                          {alertInfo.status === 'overdue' && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          {alertInfo.status === 'paid' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                          <span className="truncate">{alertInfo.label}</span>
                        </span>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1 min-w-0">
                          <code
                            title={item.nomeNota}
                            className="min-w-0 flex-1 truncate text-[10.5px] font-mono-tabular bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-slate-800"
                          >
                            {item.nomeNota}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`n-${item.id}`, item.nomeNota)}
                            title="Copiar nome da NOTA"
                            className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer shrink-0"
                          >
                            {copiedKey === `n-${item.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          {hasNotaDoc && (
                            <button
                              type="button"
                              onClick={() => handleOpenRecordViewer(item, 'nota')}
                              title={`Abrir em nova aba: ${item.notaArquivo?.fileName || 'Nota'}`}
                              className="p-1 rounded border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] cursor-pointer shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex items-center gap-1 min-w-0">
                          <code
                            title={item.nomeBoleto}
                            className="min-w-0 flex-1 truncate text-[10.5px] font-mono-tabular bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-slate-800"
                          >
                            {item.nomeBoleto}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`b-${item.id}`, item.nomeBoleto)}
                            title="Copiar nome do BOLETO"
                            className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer shrink-0"
                          >
                            {copiedKey === `b-${item.id}` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                          {hasBoletoDoc && (
                            <button
                              type="button"
                              onClick={() => handleOpenRecordViewer(item, 'boleto')}
                              title={`Abrir em nova aba: ${item.boletoArquivo?.fileName || 'Boleto'}`}
                              className="p-1 rounded border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] cursor-pointer shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        {hasEvidenciaDoc ? (
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              title={item.evidenciaPostagem?.fileName || 'Evidência anexada'}
                              className="inline-flex items-center gap-1 min-w-0 flex-1 px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-[10.5px] font-semibold text-emerald-800"
                            >
                              <FileCheck2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {item.evidenciaPostagem?.fileName || 'Anexada'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenRecordViewer(item, 'evidencia')}
                              title={`Abrir evidência em nova aba: ${item.evidenciaPostagem?.fileName || 'Postagem'}`}
                              className="p-1 rounded border border-blue-200 bg-[#EEF4FC] hover:bg-blue-100 text-[#012499] cursor-pointer shrink-0"
                            >
                              <Eye className="w-3 h-3" />
                            </button>
                            {!readOnly && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleTriggerEvidenciaUpload(item.id)}
                                  disabled={isUploadingEvidencia}
                                  title="Substituir evidência de postagem"
                                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer shrink-0 disabled:opacity-50"
                                >
                                  {isUploadingEvidencia ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Upload className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveEvidencia(item)}
                                  title="Remover evidência"
                                  className="p-1 rounded border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        ) : !readOnly ? (
                          <button
                            type="button"
                            onClick={() => handleTriggerEvidenciaUpload(item.id)}
                            disabled={isUploadingEvidencia}
                            title="Anexar evidência de postagem"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-dashed border-blue-300 bg-[#EEF4FC]/70 hover:bg-[#EEF4FC] text-[10.5px] font-semibold text-[#012499] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {isUploadingEvidencia ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{isUploadingEvidencia ? 'Enviando...' : 'Anexar'}</span>
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-slate-400">Sem evidência</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        {!readOnly && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleTogglePaid(item.id)}
                              title={item.pago ? 'Desmarcar pagamento' : 'Marcar como pago'}
                              className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                item.pago
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                              }`}
                            >
                              {item.pago ? 'Pago ✓' : 'Dar baixa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSaved(item.id)}
                              title="Remover registro"
                              className="p-1 rounded-md border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <NotaArquivoViewerModal
        isOpen={Boolean(viewerState)}
        onClose={() => setViewerState(null)}
        title={viewerState?.title || ''}
        subtitle={viewerState?.subtitle}
        tipoNota={viewerState?.tipoNota}
        nomeNotaGd={viewerState?.nomeNotaGd}
        nomeBoletoGd={viewerState?.nomeBoletoGd}
        notaArquivo={viewerState?.notaArquivo}
        boletoArquivo={viewerState?.boletoArquivo}
        evidenciaArquivo={viewerState?.evidenciaArquivo}
        initialTab={viewerState?.initialTab}
      />
    </div>
  );
};
