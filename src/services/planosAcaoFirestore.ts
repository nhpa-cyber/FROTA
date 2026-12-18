import {
  Timestamp,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  OperationType,
  SHARED_WORKSPACE_ID,
  db,
  handleFirestoreError,
} from '../firebase';
import {
  Acao5W2H,
  PlanoAcaoDraft,
  PlanoAcaoRecord,
  StatusAcao5W2H,
  StatusPlanoGeral,
  TipoManutencaoPlano,
} from '../types/fleet';
import { sanitizeFirestoreId } from '../utils/fleetSpreadsheet';

export const PLANO_AREA_FIXA = 'FROTA';
export const PLANO_REUNIAO_FIXA = 'RPS FROTA';
export const PLANO_ONDE_FIXO = 'GUARABIRA';

export const TIPOS_MANUTENCAO_PLANO: TipoManutencaoPlano[] = [
  'Corretiva',
  'Preventiva',
  'Preditiva',
  'Socorro em rota',
  'Pneus',
  'Checklist NOK',
  'Outros',
];

const VALID_MAINTENANCE_TYPES = new Set<TipoManutencaoPlano>(TIPOS_MANUTENCAO_PLANO);
const VALID_ACTION_STATUS = new Set<StatusAcao5W2H>([
  'Concluída',
  'Em andamento',
  'Planejada',
]);

const utf8Encoder = new TextEncoder();

function clampStr(val: unknown, maxBytes: number, fallback = ''): string {
  const raw = typeof val === 'string' ? val : val == null ? fallback : String(val);
  if (raw.length === 0 || maxBytes <= 0) return fallback;
  if (utf8Encoder.encode(raw).length <= maxBytes) return raw;
  let end = raw.length;
  while (end > 0 && utf8Encoder.encode(raw.slice(0, end)).length > maxBytes) {
    end -= Math.max(1, Math.floor(end * 0.1));
    if (end > 0 && utf8Encoder.encode(raw.slice(0, end)).length <= maxBytes) {
      while (end < raw.length && utf8Encoder.encode(raw.slice(0, end + 1)).length <= maxBytes) {
        end += 1;
      }
      break;
    }
  }
  return raw.slice(0, Math.max(0, end)) || fallback;
}

function clampNonEmpty(val: unknown, maxBytes: number, fallback: string): string {
  const cleaned = typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
  return clampStr(cleaned || fallback, maxBytes, fallback);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateToBr(iso: string | undefined | null): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function parseIsoDateToUtcMs(iso: string | undefined | null): number | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return Date.UTC(y, m - 1, d);
}

function diffIsoDays(startIso: string, endIso: string): number | null {
  const startMs = parseIsoDateToUtcMs(startIso);
  const endMs = parseIsoDateToUtcMs(endIso);
  if (startMs === null || endMs === null) return null;
  return Math.round((endMs - startMs) / 86400000);
}

export function isAcaoAtrasada(acao: Acao5W2H, todayIso = getTodayIsoDate()): boolean {
  if (acao.status === 'Concluída') return false;
  const termino = acao.termino?.trim();
  if (!termino || !/^\d{4}-\d{2}-\d{2}$/.test(termino)) return false;
  return termino < todayIso;
}

export function computePrazoAcao(acao: Acao5W2H): string {
  if (!acao.termino?.trim()) return '—';
  const days = diffIsoDays(acao.inicio, acao.termino);
  if (days === null) return '—';
  if (days < 0) return '1';
  return String(days + 1);
}

export function computeAtrasoAcao(
  acao: Acao5W2H,
  todayIso = getTodayIsoDate()
): { dias: number; label: string; atrasado: boolean } {
  if (acao.status === 'Concluída') {
    return { dias: 0, label: '', atrasado: false };
  }
  const termino = acao.termino?.trim();
  if (!termino || !/^\d{4}-\d{2}-\d{2}$/.test(termino)) {
    return { dias: 0, label: '', atrasado: false };
  }
  const lateDays = diffIsoDays(termino, todayIso);
  if (lateDays !== null && lateDays > 0) {
    return {
      dias: lateDays,
      label: String(lateDays),
      atrasado: true,
    };
  }
  return { dias: 0, label: '', atrasado: false };
}

export interface FarolAcaoInfo {
  cor: 'Verde' | 'Amarelo' | 'Vermelho';
  label: 'Verde' | 'Amarelo' | 'Vermelho';
  detalhe: string;
}

export function computeFarolAcao(
  acao: Acao5W2H,
  todayIso = getTodayIsoDate()
): FarolAcaoInfo {
  if (acao.status === 'Concluída') {
    return { cor: 'Verde', label: 'Verde', detalhe: 'Concluída' };
  }
  const atraso = computeAtrasoAcao(acao, todayIso);
  if (atraso.atrasado) {
    return { cor: 'Vermelho', label: 'Vermelho', detalhe: 'Em atraso' };
  }
  const termino = acao.termino?.trim();
  if (!termino) {
    return { cor: 'Amarelo', label: 'Amarelo', detalhe: 'Em aberto' };
  }
  const remaining = diffIsoDays(todayIso, termino);
  if (remaining !== null && remaining <= 2) {
    return { cor: 'Amarelo', label: 'Amarelo', detalhe: 'Prazo próximo' };
  }
  return { cor: 'Verde', label: 'Verde', detalhe: 'No prazo' };
}

export function buildRpsFrotaSpreadsheetRow(
  acao: Acao5W2H,
  todayIso = getTodayIsoDate()
): Record<string, string> {
  const atraso = computeAtrasoAcao(acao, todayIso);
  const farol = computeFarolAcao(acao, todayIso);
  return {
    'Área': PLANO_AREA_FIXA,
    'Reunião': PLANO_REUNIAO_FIXA,
    'Responsável': acao.responsavel || '',
    'Indicador': acao.por_que || '',
    'O que fazer': acao.o_que || '',
    'Onde': PLANO_ONDE_FIXO,
    'Início': formatIsoDateToBr(acao.inicio) || '',
    'Final': acao.termino ? formatIsoDateToBr(acao.termino) : 'Em aberto',
    'Prazo': computePrazoAcao(acao),
    'Atraso': atraso.label,
    'Status': acao.status,
    'Farol': farol.label,
    'Obs do Responsável:': acao.como || '',
  };
}

export function isPlanoAtrasado(plano: PlanoAcaoDraft, todayIso = getTodayIsoDate()): boolean {
  return plano.acoes.some((a) => isAcaoAtrasada(a, todayIso));
}

export function computePlanoStatus(plano: PlanoAcaoDraft, todayIso = getTodayIsoDate()): StatusPlanoGeral {
  if (isPlanoAtrasado(plano, todayIso)) {
    return 'Atrasado';
  }
  const allDone =
    plano.acoes.length > 0 && plano.acoes.every((a) => a.status === 'Concluída');
  if (allDone) {
    return 'Concluído';
  }
  return 'Em andamento';
}

export function sanitizeAcoes5W2H(acoes: Acao5W2H[]): Acao5W2H[] {
  const list = Array.isArray(acoes) && acoes.length > 0 ? acoes.slice(0, 25) : [];
  if (list.length === 0) {
    return [
      {
        o_que: 'Serviço em análise',
        por_que: 'Disponibilidade de Frota / MTTR',
        como: 'Acompanhar execução e registrar evidência na RPS Frota.',
        responsavel: 'Coordenador de Frota',
        onde: PLANO_ONDE_FIXO,
        inicio: getTodayIsoDate(),
        termino: '',
        custo: 'a definir',
        status: 'Em andamento',
      },
    ];
  }

  return list.map((a) => ({
    o_que: clampNonEmpty(a.o_que, 400, 'a confirmar'),
    por_que: clampNonEmpty(a.por_que, 400, 'Disponibilidade de Frota / MTTR'),
    como: clampNonEmpty(a.como, 600, 'Sem observações registradas'),
    responsavel: clampNonEmpty(a.responsavel, 120, 'Coordenador de Frota'),
    onde: PLANO_ONDE_FIXO,
    inicio: clampStr(String(a.inicio ?? '').trim(), 20, ''),
    termino: clampStr(String(a.termino ?? '').trim(), 20, ''),
    custo: clampNonEmpty(a.custo, 120, 'a definir'),
    status: VALID_ACTION_STATUS.has(a.status) ? a.status : 'Planejada',
  }));
}

export function compressEvidenceImageFile(
  file: File
): Promise<{ dataUrl: string; fileName: string }> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Arquivo de imagem vazio.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        reject(new Error('Formato de imagem não suportado pelo navegador.'));
      };
      img.onload = () => {
        const maxDim = 1000;
        const largest = Math.max(img.width, img.height);
        const scale = largest > maxDim ? maxDim / largest : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: clampStr(result, 420000),
            fileName: clampStr(file.name, 160, 'evidencia.jpg'),
          });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let compressed = canvas.toDataURL('image/jpeg', 0.82);
        for (const q of [0.7, 0.56, 0.42, 0.3]) {
          if (compressed.length <= 420000) break;
          compressed = canvas.toDataURL('image/jpeg', q);
        }
        if (compressed.length > 445000) {
          reject(
            new Error(
              'A foto ainda ficou muito grande após compressão. Tente outra imagem menor.'
            )
          );
          return;
        }
        resolve({
          dataUrl: compressed,
          fileName: clampStr(file.name, 160, 'evidencia.jpg'),
        });
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizePlanoAcaoForFirestore(
  id: string,
  plano: PlanoAcaoDraft,
  ownerId = SHARED_WORKSPACE_ID,
  createdAt?: unknown
): Record<string, unknown> {
  const safeId = sanitizeFirestoreId(id);
  const tipoManutencao = VALID_MAINTENANCE_TYPES.has(plano.tipoManutencao)
    ? plano.tipoManutencao
    : 'Outros';
  const rawPhoto = typeof plano.fotoEvidencia === 'string' ? plano.fotoEvidencia.trim() : '';
  const fotoEvidencia = rawPhoto.startsWith('data:image/')
    ? clampStr(rawPhoto, 450000, '')
    : '';
  const fotoNome = fotoEvidencia
    ? clampStr(plano.fotoNome, 160, 'evidencia.jpg')
    : '';

  return {
    id: safeId,
    ownerId,
    titulo: clampNonEmpty(plano.titulo, 200, 'Plano de Ação 5W2H'),
    veiculo: clampNonEmpty(plano.veiculo, 120, 'Veículo não informado'),
    tipoManutencao,
    dataInicio: clampNonEmpty(plano.dataInicio, 20, getTodayIsoDate()),
    dataTermino: clampStr(String(plano.dataTermino ?? '').trim(), 20, ''),
    descricaoServico: clampNonEmpty(plano.descricaoServico, 2500, 'Serviço registrado'),
    problema: clampNonEmpty(plano.problema, 1200, 'a confirmar'),
    causa_raiz: clampNonEmpty(plano.causa_raiz, 1200, 'a confirmar'),
    acoes: sanitizeAcoes5W2H(plano.acoes),
    acao_preventiva: clampNonEmpty(plano.acao_preventiva, 1200, 'a confirmar'),
    indicador_acompanhamento: clampNonEmpty(
      plano.indicador_acompanhamento,
      300,
      'MTTR / Reincidência'
    ),
    resultado_esperado: clampNonEmpty(plano.resultado_esperado, 1200, 'a confirmar'),
    fotoEvidencia,
    fotoNome,
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function mapDocToPlanoAcao(data: Record<string, unknown>): PlanoAcaoRecord {
  const rawAcoes = Array.isArray(data.acoes) ? data.acoes : [];
  const acoes: Acao5W2H[] = sanitizeAcoes5W2H(
    rawAcoes.map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        o_que: String(item.o_que ?? 'a confirmar'),
        por_que: String(item.por_que ?? 'a confirmar'),
        como: String(item.como ?? 'a confirmar'),
        responsavel: String(item.responsavel ?? 'a confirmar'),
        onde: String(item.onde ?? 'a confirmar'),
        inicio: String(item.inicio ?? ''),
        termino: String(item.termino ?? ''),
        custo: String(item.custo ?? 'a definir'),
        status: VALID_ACTION_STATUS.has(item.status as StatusAcao5W2H)
          ? (item.status as StatusAcao5W2H)
          : 'Planejada',
      };
    })
  );

  const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
  const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;

  return {
    id: String(data.id ?? ''),
    ownerId: String(data.ownerId ?? SHARED_WORKSPACE_ID),
    titulo: String(data.titulo ?? 'Plano de Ação 5W2H'),
    veiculo: String(data.veiculo ?? ''),
    tipoManutencao: VALID_MAINTENANCE_TYPES.has(data.tipoManutencao as TipoManutencaoPlano)
      ? (data.tipoManutencao as TipoManutencaoPlano)
      : 'Outros',
    dataInicio: String(data.dataInicio ?? ''),
    dataTermino: String(data.dataTermino ?? ''),
    descricaoServico: String(data.descricaoServico ?? ''),
    problema: String(data.problema ?? ''),
    causa_raiz: String(data.causa_raiz ?? ''),
    acoes,
    acao_preventiva: String(data.acao_preventiva ?? ''),
    indicador_acompanhamento: String(data.indicador_acompanhamento ?? ''),
    resultado_esperado: String(data.resultado_esperado ?? ''),
    fotoEvidencia: typeof data.fotoEvidencia === 'string' ? data.fotoEvidencia : '',
    fotoNome: typeof data.fotoNome === 'string' ? data.fotoNome : '',
    createdAtIso: createdTs ? createdTs.toISOString() : undefined,
    updatedAtIso: updatedTs ? updatedTs.toISOString() : undefined,
  };
}

export async function savePlanoAcaoInFirestore(
  plano: PlanoAcaoDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<string> {
  const newId = sanitizeFirestoreId(
    `pa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `planos_acao/${newId}`;
  try {
    const payload = sanitizePlanoAcaoForFirestore(newId, plano, ownerId);
    await setDoc(doc(db, 'planos_acao', newId), payload);
    return newId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePlanoAcaoInFirestore(
  id: string,
  plano: PlanoAcaoDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `planos_acao/${safeId}`;
  try {
    const full = sanitizePlanoAcaoForFirestore(safeId, plano, ownerId, 'preserve');
    const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updatable } = full;
    await updateDoc(doc(db, 'planos_acao', safeId), updatable);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlanoAcaoInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `planos_acao/${safeId}`;
  try {
    await deleteDoc(doc(db, 'planos_acao', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
