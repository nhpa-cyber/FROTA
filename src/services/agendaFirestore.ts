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
  AgendaCategoria,
  AgendaEventoDraft,
  AgendaEventoRecord,
} from '../types/fleet';
import { sanitizeFirestoreId } from '../utils/fleetSpreadsheet';
import { getLocalIsoDate } from '../utils/agendaAlerts';

export const AGENDA_LOCAL_STORAGE_KEY = 'pb_agenda_eventos_v1';

export const AGENDA_CATEGORIAS: AgendaCategoria[] = [
  'Operacional',
  'Manutenção',
  'Reunião',
  'Vencimento',
  'Outro',
];

const VALID_CATEGORIAS = new Set<AgendaCategoria>(AGENDA_CATEGORIAS);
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

export function sanitizeAlertMinutesList(list: unknown): number[] {
  if (!Array.isArray(list)) return [15];
  const unique = new Set<number>();
  for (const item of list) {
    const n = Math.round(Number(item));
    if (Number.isFinite(n) && n >= 0 && n <= 43200) {
      unique.add(n);
    }
  }
  const sorted = Array.from(unique).sort((a, b) => a - b).slice(0, 10);
  return sorted.length > 0 ? sorted : [15];
}

export function loadLocalAgendaEventos(): AgendaEventoRecord[] {
  try {
    const raw = window.localStorage.getItem(AGENDA_LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AgendaEventoRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAgendaEventos(list: AgendaEventoRecord[]): void {
  try {
    window.localStorage.setItem(AGENDA_LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeAgendaEventoForFirestore(
  id: string,
  draft: AgendaEventoDraft,
  ownerId = SHARED_WORKSPACE_ID,
  createdAt?: unknown
): Record<string, unknown> {
  const safeId = sanitizeFirestoreId(id);
  const categoria = VALID_CATEGORIAS.has(draft.categoria) ? draft.categoria : 'Operacional';
  const rawData = /^\d{4}-\d{2}-\d{2}$/.test((draft.data || '').trim())
    ? draft.data.trim()
    : getLocalIsoDate();
  const rawHora = /^\d{2}:\d{2}$/.test((draft.hora || '').trim())
    ? draft.hora.trim()
    : '09:00';

  return {
    id: safeId,
    ownerId,
    titulo: clampNonEmpty(draft.titulo, 200, 'Compromisso'),
    descricao: clampStr((draft.descricao || '').trim(), 1200, ''),
    data: rawData,
    hora: rawHora,
    alertasAntesMinutos: sanitizeAlertMinutesList(draft.alertasAntesMinutos),
    categoria,
    concluido: Boolean(draft.concluido),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function mapDocToAgendaEvento(data: Record<string, unknown>): AgendaEventoRecord {
  const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
  const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;
  const categoria = VALID_CATEGORIAS.has(data.categoria as AgendaCategoria)
    ? (data.categoria as AgendaCategoria)
    : 'Operacional';

  return {
    id: String(data.id ?? ''),
    ownerId: String(data.ownerId ?? SHARED_WORKSPACE_ID),
    titulo: String(data.titulo ?? 'Compromisso'),
    descricao: String(data.descricao ?? ''),
    data: String(data.data ?? getLocalIsoDate()),
    hora: String(data.hora ?? '09:00'),
    alertasAntesMinutos: sanitizeAlertMinutesList(data.alertasAntesMinutos),
    categoria,
    concluido: Boolean(data.concluido),
    createdAtIso: createdTs ? createdTs.toISOString() : undefined,
    updatedAtIso: updatedTs ? updatedTs.toISOString() : undefined,
  };
}

export async function saveAgendaEventoInFirestore(
  draft: AgendaEventoDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<AgendaEventoRecord> {
  const newId = sanitizeFirestoreId(
    `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `agenda_eventos/${newId}`;
  const payload = sanitizeAgendaEventoForFirestore(newId, draft, ownerId);
  try {
    await setDoc(doc(db, 'agenda_eventos', newId), payload);
    return {
      id: newId,
      ownerId,
      titulo: String(payload.titulo),
      descricao: String(payload.descricao),
      data: String(payload.data),
      hora: String(payload.hora),
      alertasAntesMinutos: payload.alertasAntesMinutos as number[],
      categoria: payload.categoria as AgendaCategoria,
      concluido: Boolean(payload.concluido),
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAgendaEventoInFirestore(
  id: string,
  draft: AgendaEventoDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `agenda_eventos/${safeId}`;
  try {
    const full = sanitizeAgendaEventoForFirestore(safeId, draft, ownerId, 'preserve');
    const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updatable } = full;
    await updateDoc(doc(db, 'agenda_eventos', safeId), updatable);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAgendaEventoInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `agenda_eventos/${safeId}`;
  try {
    await deleteDoc(doc(db, 'agenda_eventos', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
