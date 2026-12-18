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
  SocorroCategoria,
  SocorroEmRotaDraft,
  SocorroEmRotaRecord,
} from '../types/fleet';
import { sanitizeFirestoreId } from '../utils/fleetSpreadsheet';
import { getLocalIsoDate } from '../utils/agendaAlerts';

export const SOCORRO_ROTA_LOCAL_STORAGE_KEY = 'pb_socorros_rota_v1';
export const SOCORRO_SEEDED_STORAGE_KEY = 'pb_socorros_rota_seeded_v1';
export const SOCORRO_EMPTIED_STORAGE_KEY = 'pb_socorros_rota_emptied_v1';

export const DEFAULT_SOCORROS_ROTA: SocorroEmRotaRecord[] = [
  {
    id: 'soc-real-1',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-1',
    plate: 'OXO0532',
    fleetNumber: '1',
    vehicleModel: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    region: 'Distribuição',
    driverName: 'João Silva',
    occurredDate: '2026-12-03',
    categoria: 'Elétrica',
    defeito: 'Alternador / Partida',
    causaRaiz: 'Regulador de voltagem do alternador e carga baixa (Auto Elétrica Nordeste)',
    chegadaMinutos: 40,
    atendimentoMinutos: 35,
    custoTotal: 520,
    distanciaKm: 26,
    volumeDevolvidoHl: 12,
    clientesNaoAtendidos: 2,
    observacoes:
      'Falha de partida após entrega em Bananeiras. Realizado socorro elétrico com bateria auxiliar e troca do regulador; 2 PDVs reprogramados.',
    createdAtIso: '2026-12-03T14:20:00.000Z',
    updatedAtIso: '2026-12-03T15:35:00.000Z',
  },
  {
    id: 'soc-real-2',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-4',
    plate: 'NPR2601',
    fleetNumber: '7',
    vehicleModel: 'VOLKSWAGEN VW/17.250 CNC',
    region: 'Distribuição',
    driverName: 'Marcos Oliveira',
    occurredDate: '2026-11-18',
    categoria: 'Mecânica',
    defeito: 'Vazamento de Ar / Freios',
    causaRaiz: 'Mangueira pneumática da cuíca traseira rompida em rota (Rodoparaiba)',
    chegadaMinutos: 52,
    atendimentoMinutos: 43,
    custoTotal: 680,
    distanciaKm: 38,
    volumeDevolvidoHl: 0,
    clientesNaoAtendidos: 0,
    observacoes:
      'Atendimento emergencial na saída para Guarabira (PB-073). Substituição da mangueira e engate rápido; rota concluída sem devoluções.',
    createdAtIso: '2026-11-18T10:15:00.000Z',
    updatedAtIso: '2026-11-18T11:50:00.000Z',
  },
  {
    id: 'soc-real-3',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-17',
    plate: 'RLU3F59',
    fleetNumber: '45',
    vehicleModel: 'SCANIA/R450 A6X2',
    region: 'Puxada',
    driverName: 'Carlos Souza',
    occurredDate: '2026-10-24',
    categoria: 'Mecânica',
    defeito: 'Sistema de Arrefecimento',
    causaRaiz: 'Mangote inferior do radiador e abraçadeira rompidos (Mult Diesel)',
    chegadaMinutos: 65,
    atendimentoMinutos: 45,
    custoTotal: 940,
    distanciaKm: 54,
    volumeDevolvidoHl: 0,
    clientesNaoAtendidos: 0,
    observacoes:
      'Socorro prestado na BR-230 próximo a Campina Grande durante rota de puxada. Troca de mangote e reposição de fluido de arrefecimento.',
    createdAtIso: '2026-10-24T16:10:00.000Z',
    updatedAtIso: '2026-10-24T18:00:00.000Z',
  },
];

export const SOCORRO_CATEGORIAS: SocorroCategoria[] = [
  'Mecânica',
  'Elétrica',
  'Pneus',
  'Outros',
];

export const SOCORRO_DEFEITOS_SUGERIDOS: string[] = [
  'Pane no Motor',
  'Bateria',
  'Pane Elétrica',
  'Vazamento de Ar / Freios',
  'Pneu Furado / Estourado',
  'Embreagem / Câmbio',
  'Sistema de Arrefecimento',
  'Combustível / Injeção',
  'Alternador / Partida',
  'Suspensão / Molas',
];

export const SOCORRO_SLA_META_MINUTOS = 120; // Meta de 2h

const VALID_CATEGORIAS = new Set<SocorroCategoria>(SOCORRO_CATEGORIAS);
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

function clampNonNegNumber(val: unknown, max: number, roundInt = false): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  const clamped = Math.min(n, max);
  return roundInt ? Math.round(clamped) : Math.round(clamped * 100) / 100;
}

export function formatMinutesAsDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours <= 0) return `${mins}min`;
  return `${hours}h ${String(mins).padStart(2, '0')}min`;
}

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function isSocorroUserEmptied(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOCORRO_EMPTIED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markSocorroUserEmptied(emptied: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (emptied) {
      window.localStorage.setItem(SOCORRO_EMPTIED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SOCORRO_EMPTIED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalSocorrosRota(): SocorroEmRotaRecord[] {
  if (typeof window === 'undefined') return DEFAULT_SOCORROS_ROTA;
  try {
    const seeded = window.localStorage.getItem(SOCORRO_SEEDED_STORAGE_KEY) === '1';
    const raw = window.localStorage.getItem(SOCORRO_ROTA_LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const list = Array.isArray(parsed)
      ? parsed
          .map((item): SocorroEmRotaRecord | null => {
            if (!item || typeof item !== 'object') return null;
            const row = item as Record<string, unknown>;
            const id = String(row.id ?? '');
            if (!id) return null;
            return {
              id,
              ownerId: String(row.ownerId ?? SHARED_WORKSPACE_ID),
              vehicleId: String(row.vehicleId ?? ''),
              plate: String(row.plate ?? '').toUpperCase(),
              fleetNumber: String(row.fleetNumber ?? ''),
              vehicleModel: String(row.vehicleModel ?? ''),
              region: String(row.region ?? 'Distribuição'),
              driverName: String(row.driverName ?? ''),
              occurredDate:
                typeof row.occurredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.occurredDate)
                  ? row.occurredDate
                  : getLocalIsoDate(),
              categoria: VALID_CATEGORIAS.has(row.categoria as SocorroCategoria)
                ? (row.categoria as SocorroCategoria)
                : 'Mecânica',
              defeito: String(row.defeito ?? ''),
              causaRaiz: String(row.causaRaiz ?? ''),
              chegadaMinutos: clampNonNegNumber(row.chegadaMinutos, 10000, true),
              atendimentoMinutos: clampNonNegNumber(row.atendimentoMinutos, 10000, true),
              custoTotal: clampNonNegNumber(row.custoTotal, 10000000),
              distanciaKm: clampNonNegNumber(row.distanciaKm, 100000),
              volumeDevolvidoHl: clampNonNegNumber(row.volumeDevolvidoHl, 100000),
              clientesNaoAtendidos: clampNonNegNumber(row.clientesNaoAtendidos, 10000, true),
              observacoes: String(row.observacoes ?? ''),
              createdAtIso: typeof row.createdAtIso === 'string' ? row.createdAtIso : undefined,
              updatedAtIso: typeof row.updatedAtIso === 'string' ? row.updatedAtIso : undefined,
            };
          })
          .filter((r): r is SocorroEmRotaRecord => Boolean(r))
      : [];

    if (!seeded && list.length === 0 && !isSocorroUserEmptied()) {
      window.localStorage.setItem(SOCORRO_SEEDED_STORAGE_KEY, '1');
      saveLocalSocorrosRota(DEFAULT_SOCORROS_ROTA);
      return DEFAULT_SOCORROS_ROTA;
    }

    return list;
  } catch {
    return DEFAULT_SOCORROS_ROTA;
  }
}

export function saveLocalSocorrosRota(list: SocorroEmRotaRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOCORRO_ROTA_LOCAL_STORAGE_KEY, JSON.stringify(list));
    window.localStorage.setItem(SOCORRO_SEEDED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeSocorroRotaForFirestore(
  id: string,
  draft: SocorroEmRotaDraft,
  ownerId = SHARED_WORKSPACE_ID,
  createdAt?: unknown
): Record<string, unknown> {
  const safeId = sanitizeFirestoreId(id);
  const categoria: SocorroCategoria = VALID_CATEGORIAS.has(draft.categoria)
    ? draft.categoria
    : 'Mecânica';
  const occurredDate = /^\d{4}-\d{2}-\d{2}$/.test((draft.occurredDate || '').trim())
    ? draft.occurredDate.trim()
    : getLocalIsoDate();

  return {
    id: safeId,
    ownerId,
    vehicleId: sanitizeFirestoreId(draft.vehicleId || safeId),
    plate: clampNonEmpty((draft.plate || '').toUpperCase(), 20, 'SEM-PLACA'),
    fleetNumber: clampStr((draft.fleetNumber || '').trim(), 40, ''),
    vehicleModel: clampStr((draft.vehicleModel || '').trim(), 160, ''),
    region: clampNonEmpty(draft.region, 80, 'Distribuição'),
    driverName: clampNonEmpty(draft.driverName, 120, 'Motorista não informado'),
    occurredDate,
    categoria,
    defeito: clampNonEmpty(draft.defeito, 200, 'Ocorrência em rota'),
    causaRaiz: clampNonEmpty(draft.causaRaiz || draft.defeito, 200, 'Não especificada'),
    chegadaMinutos: clampNonNegNumber(draft.chegadaMinutos, 10000, true),
    atendimentoMinutos: clampNonNegNumber(draft.atendimentoMinutos, 10000, true),
    custoTotal: clampNonNegNumber(draft.custoTotal, 10000000),
    distanciaKm: clampNonNegNumber(draft.distanciaKm, 100000),
    volumeDevolvidoHl: clampNonNegNumber(draft.volumeDevolvidoHl, 100000),
    clientesNaoAtendidos: clampNonNegNumber(draft.clientesNaoAtendidos, 10000, true),
    observacoes: clampStr((draft.observacoes || '').trim(), 1200, ''),
    createdAt: createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function mapDocToSocorroRota(data: Record<string, unknown>): SocorroEmRotaRecord {
  const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
  const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;
  const categoria = VALID_CATEGORIAS.has(data.categoria as SocorroCategoria)
    ? (data.categoria as SocorroCategoria)
    : 'Mecânica';

  return {
    id: String(data.id ?? ''),
    ownerId: String(data.ownerId ?? SHARED_WORKSPACE_ID),
    vehicleId: String(data.vehicleId ?? ''),
    plate: String(data.plate ?? '').toUpperCase(),
    fleetNumber: String(data.fleetNumber ?? ''),
    vehicleModel: String(data.vehicleModel ?? ''),
    region: String(data.region ?? 'Distribuição'),
    driverName: String(data.driverName ?? ''),
    occurredDate: String(data.occurredDate ?? getLocalIsoDate()),
    categoria,
    defeito: String(data.defeito ?? ''),
    causaRaiz: String(data.causaRaiz ?? ''),
    chegadaMinutos: clampNonNegNumber(data.chegadaMinutos, 10000, true),
    atendimentoMinutos: clampNonNegNumber(data.atendimentoMinutos, 10000, true),
    custoTotal: clampNonNegNumber(data.custoTotal, 10000000),
    distanciaKm: clampNonNegNumber(data.distanciaKm, 100000),
    volumeDevolvidoHl: clampNonNegNumber(data.volumeDevolvidoHl, 100000),
    clientesNaoAtendidos: clampNonNegNumber(data.clientesNaoAtendidos, 10000, true),
    observacoes: String(data.observacoes ?? ''),
    createdAtIso: createdTs ? createdTs.toISOString() : undefined,
    updatedAtIso: updatedTs ? updatedTs.toISOString() : undefined,
  };
}

export async function saveSocorroRotaInFirestore(
  draft: SocorroEmRotaDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<SocorroEmRotaRecord> {
  const newId = sanitizeFirestoreId(
    `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const path = `socorros_rota/${newId}`;
  const payload = sanitizeSocorroRotaForFirestore(newId, draft, ownerId);
  try {
    await setDoc(doc(db, 'socorros_rota', newId), payload);
    return {
      id: newId,
      ownerId,
      vehicleId: String(payload.vehicleId),
      plate: String(payload.plate),
      fleetNumber: String(payload.fleetNumber),
      vehicleModel: String(payload.vehicleModel),
      region: String(payload.region),
      driverName: String(payload.driverName),
      occurredDate: String(payload.occurredDate),
      categoria: payload.categoria as SocorroCategoria,
      defeito: String(payload.defeito),
      causaRaiz: String(payload.causaRaiz),
      chegadaMinutos: Number(payload.chegadaMinutos),
      atendimentoMinutos: Number(payload.atendimentoMinutos),
      custoTotal: Number(payload.custoTotal),
      distanciaKm: Number(payload.distanciaKm),
      volumeDevolvidoHl: Number(payload.volumeDevolvidoHl),
      clientesNaoAtendidos: Number(payload.clientesNaoAtendidos),
      observacoes: String(payload.observacoes),
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSocorroRotaInFirestore(
  id: string,
  draft: SocorroEmRotaDraft,
  ownerId = SHARED_WORKSPACE_ID
): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `socorros_rota/${safeId}`;
  try {
    const full = sanitizeSocorroRotaForFirestore(safeId, draft, ownerId, 'preserve');
    const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updatable } = full;
    await updateDoc(doc(db, 'socorros_rota', safeId), updatable);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('not-found') || msg.includes('no document to update')) {
      try {
        const createPayload = sanitizeSocorroRotaForFirestore(safeId, draft, ownerId);
        await setDoc(doc(db, 'socorros_rota', safeId), createPayload);
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSocorroRotaInFirestore(id: string): Promise<void> {
  const safeId = sanitizeFirestoreId(id);
  const path = `socorros_rota/${safeId}`;
  try {
    await deleteDoc(doc(db, 'socorros_rota', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
