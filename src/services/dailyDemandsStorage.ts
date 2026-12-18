import {
  AgendaCategoria,
  AgendaDemandaConclusaoRecord,
  AgendaDemandaDiariaDraft,
  AgendaDemandaDiariaRecord,
  AgendaEventoRecord,
} from '../types/fleet';
import { AGENDA_CATEGORIAS, sanitizeAlertMinutesList } from './agendaFirestore';
import { getLocalIsoDate } from '../utils/agendaAlerts';
import { SHARED_WORKSPACE_ID } from '../firebase';

export const DAILY_DEMANDS_STORAGE_KEY = 'pb_agenda_daily_demands_v1';
export const DAILY_HISTORY_STORAGE_KEY = 'pb_agenda_daily_history_v1';

const VALID_CATEGORIAS = new Set<AgendaCategoria>(AGENDA_CATEGORIAS);

export function loadLocalDailyDemands(): AgendaDemandaDiariaRecord[] {
  try {
    const raw = window.localStorage.getItem(DAILY_DEMANDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const hora = /^\d{2}:\d{2}$/.test(String(item.hora ?? ''))
        ? String(item.hora)
        : '08:00';
      const rawFim = String(item.horaFim ?? '');
      const horaFim =
        /^\d{2}:\d{2}$/.test(rawFim) && rawFim >= hora ? rawFim : hora;
      return {
        id: String(item.id ?? ''),
        titulo: String(item.titulo ?? 'Demanda Diária'),
        descricao: String(item.descricao ?? ''),
        hora,
        horaFim,
        alertasAntesMinutos: sanitizeAlertMinutesList(item.alertasAntesMinutos),
        categoria: VALID_CATEGORIAS.has(item.categoria as AgendaCategoria)
          ? (item.categoria as AgendaCategoria)
          : 'Operacional',
        completedDates: Array.isArray(item.completedDates)
          ? Array.from(
              new Set<string>(
                item.completedDates.filter(
                  (d: unknown): d is string =>
                    typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
                )
              )
            ).sort()
          : [],
        createdAtIso: String(item.createdAtIso ?? new Date().toISOString()),
        updatedAtIso: String(item.updatedAtIso ?? new Date().toISOString()),
      };
    });
  } catch {
    return [];
  }
}

export function saveLocalDailyDemands(list: AgendaDemandaDiariaRecord[]): void {
  try {
    window.localStorage.setItem(DAILY_DEMANDS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalDailyHistory(): AgendaDemandaConclusaoRecord[] {
  try {
    const raw = window.localStorage.getItem(DAILY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: String(item.id ?? ''),
      demandId: String(item.demandId ?? ''),
      titulo: String(item.titulo ?? 'Demanda Diária'),
      descricao: String(item.descricao ?? ''),
      categoria: VALID_CATEGORIAS.has(item.categoria as AgendaCategoria)
        ? (item.categoria as AgendaCategoria)
        : 'Operacional',
      horaProgramada: String(item.horaProgramada ?? '08:00'),
      horaInicioProgramada:
        typeof item.horaInicioProgramada === 'string' ? item.horaInicioProgramada : undefined,
      horaFimProgramada:
        typeof item.horaFimProgramada === 'string' ? item.horaFimProgramada : undefined,
      withinInterval:
        typeof item.withinInterval === 'boolean' ? item.withinInterval : undefined,
      dateIso: /^\d{4}-\d{2}-\d{2}$/.test(String(item.dateIso ?? ''))
        ? String(item.dateIso)
        : getLocalIsoDate(),
      completedAtIso: String(item.completedAtIso ?? new Date().toISOString()),
    }));
  } catch {
    return [];
  }
}

export function saveLocalDailyHistory(list: AgendaDemandaConclusaoRecord[]): void {
  try {
    window.localStorage.setItem(DAILY_HISTORY_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function createDailyDemandRecord(
  draft: AgendaDemandaDiariaDraft
): AgendaDemandaDiariaRecord {
  const nowIso = new Date().toISOString();
  const id = `dd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const hora = /^\d{2}:\d{2}$/.test(draft.hora.trim()) ? draft.hora.trim() : '08:00';
  const rawFim = draft.horaFim.trim();
  const horaFim = /^\d{2}:\d{2}$/.test(rawFim) && rawFim >= hora ? rawFim : hora;
  return {
    id,
    titulo: draft.titulo.trim() || 'Demanda Diária',
    descricao: draft.descricao.trim(),
    hora,
    horaFim,
    alertasAntesMinutos: sanitizeAlertMinutesList(draft.alertasAntesMinutos),
    categoria: VALID_CATEGORIAS.has(draft.categoria) ? draft.categoria : 'Operacional',
    completedDates: [],
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function buildTodayDailyVirtualEventos(
  demands: AgendaDemandaDiariaRecord[],
  nowMs: number
): AgendaEventoRecord[] {
  const todayIso = getLocalIsoDate(new Date(nowMs));
  return demands.map((d) => {
    const doneToday = d.completedDates.includes(todayIso);
    const deadlineHora = d.horaFim && d.horaFim >= d.hora ? d.horaFim : d.hora;
    const rangeTag =
      d.horaFim && d.horaFim !== d.hora ? `${d.hora}–${d.horaFim}` : d.hora;
    return {
      id: `daily:${d.id}:${todayIso}`,
      ownerId: SHARED_WORKSPACE_ID,
      titulo: `[Diária ${rangeTag}] ${d.titulo}`,
      descricao: d.descricao,
      data: todayIso,
      hora: deadlineHora,
      alertasAntesMinutos: d.alertasAntesMinutos,
      categoria: d.categoria,
      concluido: doneToday,
      createdAtIso: d.createdAtIso,
      updatedAtIso: d.updatedAtIso,
    };
  });
}
