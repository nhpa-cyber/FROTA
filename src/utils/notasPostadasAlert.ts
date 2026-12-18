export type TipoNotaGd = 'NFC' | 'NFS';

export interface NotaPostadaArquivo {
  kind: 'nota' | 'boleto' | 'evidencia';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface NotaPostadaRecord {
  id: string;
  tipo: TipoNotaGd;
  numero: string;
  emissao: string;
  fornecedor: string;
  valor: string;
  vencimento: string;
  nomeNota: string;
  nomeBoleto: string;
  nomeFormulario?: string;
  createdAtIso: string;
  pago?: boolean;
  notaArquivo?: NotaPostadaArquivo;
  boletoArquivo?: NotaPostadaArquivo;
  evidenciaPostagem?: NotaPostadaArquivo;
}

export const NOTAS_POSTADAS_STORAGE_KEY = 'pb_notas_postadas_v1';
export const NOTAS_POSTADAS_UPDATED_EVENT = 'pb-notas-postadas-updated';

export function saveNotasPostadasLocal(items: NotaPostadaRecord[]): void {
  try {
    window.localStorage.setItem(NOTAS_POSTADAS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    try {
      // Fallback: preserve all metadata & alerts if binary attachments exceed browser 5MB localStorage quota
      const compact = items.map((item) => ({
        ...item,
        notaArquivo: item.notaArquivo
          ? { ...item.notaArquivo, dataUrl: '' }
          : undefined,
        boletoArquivo: item.boletoArquivo
          ? { ...item.boletoArquivo, dataUrl: '' }
          : undefined,
        evidenciaPostagem: item.evidenciaPostagem
          ? { ...item.evidenciaPostagem, dataUrl: '' }
          : undefined,
      }));
      window.localStorage.setItem(NOTAS_POSTADAS_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore private-browsing or strict storage quota errors
    }
  }
}

export type VencimentoAlertStatus =
  | 'paid'
  | 'none'
  | 'overdue'
  | 'due-today'
  | 'due-soon'
  | 'upcoming';

export interface VencimentoAlertInfo {
  status: VencimentoAlertStatus;
  diffDays: number | null;
  label: string;
  shortLabel: string;
  badgeClass: string;
  rowClass: string;
}

export function getLocalTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCalendarDayDiff(targetIso: string, now: Date = new Date()): number | null {
  if (!targetIso || targetIso.length < 10) return null;
  const parts = targetIso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  const targetMidnight = new Date(y, m - 1, d);
  if (
    targetMidnight.getFullYear() !== y ||
    targetMidnight.getMonth() !== m - 1 ||
    targetMidnight.getDate() !== d
  ) {
    return null;
  }
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetMidnight.getTime() - todayMidnight.getTime()) / 86400000);
}

export function getVencimentoAlertInfo(
  vencimentoIso: string,
  pago = false,
  now: Date = new Date()
): VencimentoAlertInfo {
  if (pago) {
    return {
      status: 'paid',
      diffDays: getCalendarDayDiff(vencimentoIso, now),
      label: 'Pago',
      shortLabel: 'Pago',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      rowClass: 'bg-emerald-50/20',
    };
  }

  const diffDays = getCalendarDayDiff(vencimentoIso, now);
  if (diffDays === null) {
    return {
      status: 'none',
      diffDays: null,
      label: 'Sem vencimento',
      shortLabel: 'Sem data',
      badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
      rowClass: '',
    };
  }

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return {
      status: 'overdue',
      diffDays,
      label: abs === 1 ? 'Vencida há 1 dia' : `Vencida há ${abs} dias`,
      shortLabel: `-${abs}d`,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
      rowClass: 'bg-rose-50/55',
    };
  }

  if (diffDays === 0) {
    return {
      status: 'due-today',
      diffDays: 0,
      label: 'HOJE · Está para vencer!',
      shortLabel: 'HOJE',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-400 ring-1 ring-amber-300',
      rowClass: 'bg-amber-50/75',
    };
  }

  if (diffDays === 1) {
    return {
      status: 'due-soon',
      diffDays: 1,
      label: 'Falta 1 dia (amanhã)',
      shortLabel: '1 dia',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      rowClass: 'bg-amber-50/25',
    };
  }

  if (diffDays <= 3) {
    return {
      status: 'due-soon',
      diffDays,
      label: `Faltam ${diffDays} dias`,
      shortLabel: `${diffDays} dias`,
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      rowClass: '',
    };
  }

  return {
    status: 'upcoming',
    diffDays,
    label: `Faltam ${diffDays} dias`,
    shortLabel: `${diffDays} dias`,
    badgeClass: 'bg-blue-50 text-[#012499] border-blue-200',
    rowClass: '',
  };
}

export function loadSavedNotasPostadas(): NotaPostadaRecord[] {
  try {
    const raw = window.localStorage.getItem(NOTAS_POSTADAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotaPostadaRecord[]) : [];
  } catch {
    return [];
  }
}

export interface NotasPostadasDueSummary {
  dueTodayItems: NotaPostadaRecord[];
  overdueItems: NotaPostadaRecord[];
  dueSoonItems: NotaPostadaRecord[];
  dueTodayCount: number;
  overdueCount: number;
  dueSoonCount: number;
  urgentCount: number;
}

export function summarizeNotasPostadasDue(
  items: NotaPostadaRecord[],
  now: Date = new Date()
): NotasPostadasDueSummary {
  const dueTodayItems: NotaPostadaRecord[] = [];
  const overdueItems: NotaPostadaRecord[] = [];
  const dueSoonItems: NotaPostadaRecord[] = [];

  for (const item of items) {
    const info = getVencimentoAlertInfo(item.vencimento, Boolean(item.pago), now);
    if (info.status === 'due-today') {
      dueTodayItems.push(item);
    } else if (info.status === 'overdue') {
      overdueItems.push(item);
    } else if (info.status === 'due-soon') {
      dueSoonItems.push(item);
    }
  }

  return {
    dueTodayItems,
    overdueItems,
    dueSoonItems,
    dueTodayCount: dueTodayItems.length,
    overdueCount: overdueItems.length,
    dueSoonCount: dueSoonItems.length,
    urgentCount: dueTodayItems.length + overdueItems.length,
  };
}

export function getNotasPostadasDueSummary(now: Date = new Date()): NotasPostadasDueSummary {
  return summarizeNotasPostadasDue(loadSavedNotasPostadas(), now);
}

function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/pdf'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;]+)/i.exec(header);
  const mimeType =
    mimeMatch?.[1] && mimeMatch[1] !== 'application/octet-stream'
      ? mimeMatch[1]
      : fallbackMime;
  if (/;base64/i.test(header)) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

export function openArquivoInNewTab(arquivo?: NotaPostadaArquivo): boolean {
  if (!arquivo?.dataUrl) return false;
  try {
    let targetUrl = arquivo.dataUrl;
    let shouldRevoke = false;

    if (arquivo.dataUrl.startsWith('data:')) {
      const lowerName = (arquivo.fileName || '').toLowerCase();
      const fallbackMime =
        arquivo.mimeType && arquivo.mimeType !== 'application/octet-stream'
          ? arquivo.mimeType
          : lowerName.endsWith('.pdf')
            ? 'application/pdf'
            : lowerName.endsWith('.xml')
              ? 'text/xml'
              : lowerName.endsWith('.png')
                ? 'image/png'
                : lowerName.endsWith('.webp')
                  ? 'image/webp'
                  : /\.(jpe?g)$/i.test(lowerName)
                    ? 'image/jpeg'
                    : 'application/pdf';
      const blob = dataUrlToBlob(arquivo.dataUrl, fallbackMime);
      targetUrl = URL.createObjectURL(blob);
      shouldRevoke = true;
    }

    const link = document.createElement('a');
    link.href = targetUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (shouldRevoke) {
      window.setTimeout(() => {
        URL.revokeObjectURL(targetUrl);
      }, 60_000);
    }
    return true;
  } catch {
    return false;
  }
}
