import {
  AgendaEventoRecord,
  GestaoDocumentoRow,
  NavSection,
  VehicleBlockRecord,
} from '../types/fleet';
import { SHARED_WORKSPACE_ID } from '../firebase';
import { getDaysToExpiryInfo, parseExpiryDate } from './expiryCountdown';
import { getLocalIsoDate } from './agendaAlerts';
import {
  NotaPostadaRecord,
  getCalendarDayDiff,
  getVencimentoAlertInfo,
} from './notasPostadasAlert';

const DOC_EXPIRY_ITEMS: {
  key: 'crlv' | 'ipva' | 'cnt' | 'alvara' | 'extintor';
  field: keyof GestaoDocumentoRow;
  label: string;
}[] = [
  { key: 'crlv', field: 'vencimentoCrlv', label: 'CRLV' },
  { key: 'ipva', field: 'vencimentoIpva', label: 'IPVA' },
  { key: 'cnt', field: 'vencimentoCnt', label: 'CNT' },
  { key: 'alvara', field: 'vencimentoAlvaraSanitario', label: 'Alvará Sanitário' },
  { key: 'extintor', field: 'vencimentoExtintor', label: 'Extintor' },
];

export const AUTO_DOC_ID_PREFIX = 'auto-doc:';
export const AUTO_BLK_ID_PREFIX = 'auto-blk:';
export const AUTO_NOTA_ID_PREFIX = 'auto-nota:';

export function isAutoAgendaReminderId(id: string): boolean {
  return (
    id.startsWith(AUTO_DOC_ID_PREFIX) ||
    id.startsWith(AUTO_BLK_ID_PREFIX) ||
    id.startsWith(AUTO_NOTA_ID_PREFIX)
  );
}

export function getAutoReminderTargetSection(id: string): {
  section: NavSection;
  buttonLabel: string;
} | null {
  if (id.startsWith(AUTO_DOC_ID_PREFIX)) {
    return { section: 'gestao-documentos', buttonLabel: 'Resolver em Gestão de Docs' };
  }
  if (id.startsWith(AUTO_BLK_ID_PREFIX)) {
    return { section: 'bloqueios', buttonLabel: 'Resolver em Bloqueios' };
  }
  if (id.startsWith(AUTO_NOTA_ID_PREFIX)) {
    return { section: 'notas-postadas', buttonLabel: 'Resolver em Notas Postadas' };
  }
  return null;
}

function normalizeDocTypeKey(raw: string): string {
  const s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (s.includes('crlv')) return 'crlv';
  if (s.includes('ipva')) return 'ipva';
  if (s.includes('cnt') || s.includes('crono')) return 'cnt';
  if (s.includes('alvara') || s.includes('sanit')) return 'alvara';
  if (s.includes('extintor')) return 'extintor';
  return s.replace(/[^a-z0-9]+/g, '-');
}

export function buildAutoAgendaEventos(params: {
  gestaoDocumentosRows: GestaoDocumentoRow[];
  vehicleBlocks: VehicleBlockRecord[];
  notasPostadas: NotaPostadaRecord[];
  nowMs?: number;
}): AgendaEventoRecord[] {
  const nowMs = params.nowMs ?? Date.now();
  const now = new Date(nowMs);
  const todayIso = getLocalIsoDate(now);
  const createdIso = new Date(nowMs).toISOString();
  const result: AgendaEventoRecord[] = [];
  const coveredPlateDocPairs = new Set<string>();

  // 1. Documentos vencidos, bloqueados ou próximos de vencer (<= 30 dias) na Gestão de Documentos
  for (const row of params.gestaoDocumentosRows) {
    const plate = (row.placa || '').trim().toUpperCase();
    if (!plate) continue;

    for (const docItem of DOC_EXPIRY_ITEMS) {
      const rawDate = String(row[docItem.field] ?? '').trim();
      if (!rawDate) continue;
      const parsedDate = parseExpiryDate(rawDate);
      const expiryInfo = getDaysToExpiryInfo(rawDate);
      if (!parsedDate || !expiryInfo) continue;

      if (expiryInfo.diffDays <= 30) {
        coveredPlateDocPairs.add(`${plate}::${docItem.key}`);
        const expiryIso = getLocalIsoDate(parsedDate);
        const isExpired = expiryInfo.diffDays <= 0;
        result.push({
          id: `${AUTO_DOC_ID_PREFIX}${plate}:${docItem.key}`,
          ownerId: SHARED_WORKSPACE_ID,
          titulo: isExpired
            ? `[Doc. Vencido · Bloqueado] ${plate} — ${docItem.label}`
            : `[Doc. a Vencer] ${plate} — ${docItem.label}`,
          descricao: isExpired
            ? `Veículo ${plate} (${row.modelo || row.tipo}) está bloqueado com ${docItem.label} vencido em ${rawDate} (${expiryInfo.label}). Atualize o vencimento para liberar automaticamente.`
            : `Documento ${docItem.label} do veículo ${plate} (${row.modelo || row.tipo}) vence em ${rawDate} (faltam ${expiryInfo.label}). Renove antes do vencimento para evitar bloqueio.`,
          data: expiryIso,
          hora: '08:00',
          alertasAntesMinutos: [43200, 10080, 1440],
          categoria: 'Vencimento',
          concluido: false,
          createdAtIso: createdIso,
          updatedAtIso: createdIso,
        });
      }
    }
  }

  // 2. Veículos bloqueados em Bloqueio de Veículos (1.1 Item 2)
  for (const block of params.vehicleBlocks) {
    if (block.blockStatus !== 'Bloqueado') continue;
    const plate = (block.plate || '').trim().toUpperCase();
    const docKey = normalizeDocTypeKey(block.docType || 'doc');
    if (coveredPlateDocPairs.has(`${plate}::${docKey}`)) continue;

    const parsedBlockDate = parseExpiryDate(block.blockedAt || '');
    const dateIso = parsedBlockDate ? getLocalIsoDate(parsedBlockDate) : todayIso;

    result.push({
      id: `${AUTO_BLK_ID_PREFIX}${block.id}`,
      ownerId: SHARED_WORKSPACE_ID,
      titulo: `[Veículo Bloqueado] ${plate} — ${block.docType} (${block.reason})`,
      descricao: `Veículo ${plate} bloqueado na operação por ${block.docType} (${block.reason}). Regularize na aba Bloqueio de Veículos para remover este lembrete.`,
      data: dateIso,
      hora: '08:00',
      alertasAntesMinutos: [1440],
      categoria: 'Vencimento',
      concluido: false,
      createdAtIso: createdIso,
      updatedAtIso: createdIso,
    });
  }

  // 3. Notas Postadas vencidas ou próximas de vencer (até 5 dias antes do vencimento, enquanto não pagas)
  for (const nota of params.notasPostadas) {
    if (nota.pago) continue;
    const vencIso = (nota.vencimento || '').slice(0, 10);
    const diffDays = getCalendarDayDiff(vencIso, now);
    if (diffDays === null || diffDays > 5) continue;

    const info = getVencimentoAlertInfo(vencIso, false, now);
    const tituloPrefix =
      diffDays < 0
        ? '[Nota Vencida]'
        : diffDays === 0
          ? '[Nota Vence Hoje]'
          : '[Nota a Vencer]';
    const numeroPart = nota.numero ? ` Nº ${nota.numero}` : '';

    result.push({
      id: `${AUTO_NOTA_ID_PREFIX}${nota.id}`,
      ownerId: SHARED_WORKSPACE_ID,
      titulo: `${tituloPrefix} ${nota.tipo}${numeroPart} · ${nota.fornecedor || 'Fornecedor'}`,
      descricao: `Nota ${nota.tipo}${numeroPart} (${nota.fornecedor || 'Fornecedor'}) · Valor: R$ ${nota.valor || '0,00'} · Situação: ${info.label}. Marque como paga em Notas Postadas para concluir este lembrete.`,
      data: vencIso,
      hora: '08:00',
      alertasAntesMinutos: [7200, 1440, 60],
      categoria: 'Vencimento',
      concluido: false,
      createdAtIso: createdIso,
      updatedAtIso: createdIso,
    });
  }

  return result;
}
