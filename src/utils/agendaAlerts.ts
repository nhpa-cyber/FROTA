import { AgendaEventoRecord } from '../types/fleet';

export interface AgendaAlertOption {
  minutes: number;
  label: string;
  shortLabel: string;
}

export const AGENDA_ALERT_PRESETS: AgendaAlertOption[] = [
  { minutes: 0, label: 'Na hora exata', shortLabel: 'Na hora' },
  { minutes: 5, label: '5 min antes', shortLabel: '5 min' },
  { minutes: 15, label: '15 min antes', shortLabel: '15 min' },
  { minutes: 30, label: '30 min antes', shortLabel: '30 min' },
  { minutes: 60, label: '1 hora antes', shortLabel: '1h' },
  { minutes: 120, label: '2 horas antes', shortLabel: '2h' },
  { minutes: 1440, label: '1 dia antes', shortLabel: '1 dia' },
  { minutes: 2880, label: '2 dias antes', shortLabel: '2 dias' },
];

export const AGENDA_SOUND_PREF_KEY = 'pb_agenda_sound_enabled_v1';
export const AGENDA_DISMISSED_KEY = 'pb_agenda_dismissed_alerts_v1';

export function formatLeadMinutesLabel(minutes: number): string {
  if (minutes <= 0) return 'Na hora exata';
  if (minutes < 60) return `${minutes} min antes`;
  if (minutes % 1440 === 0) {
    const days = minutes / 1440;
    return days === 1 ? '1 dia antes' : `${days} dias antes`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hora antes' : `${hours} horas antes`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}min antes`;
}

export function formatLeadMinutesShort(minutes: number): string {
  if (minutes <= 0) return 'Na hora';
  if (minutes < 60) return `${minutes}m`;
  if (minutes % 1440 === 0) return `${minutes / 1440}d`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${Math.floor(minutes / 60)}h${minutes % 60}m`;
}

export function getLocalIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultNextHourTime(now: Date = new Date()): string {
  const next = new Date(now.getTime() + 60 * 60 * 1000);
  const hh = String(next.getHours()).padStart(2, '0');
  const mm = next.getMinutes() < 30 ? '00' : '30';
  return `${hh}:${mm}`;
}

export function parseEventDateTime(dataIso: string, hora: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dataIso || '').trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec((hora || '').trim());
  if (!dateMatch || !timeMatch) return null;
  const y = Number(dateMatch[1]);
  const m = Number(dateMatch[2]);
  const d = Number(dateMatch[3]);
  const hh = Number(timeMatch[1]);
  const mm = Number(timeMatch[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatIsoDateBr(dataIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dataIso || '').trim());
  if (!match) return dataIso || '—';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatCountdownHuman(diffMs: number): string {
  const absMin = Math.round(Math.abs(diffMs) / 60000);
  if (diffMs >= -60000 && diffMs <= 60000) {
    return 'Agora!';
  }
  if (diffMs < -60000) {
    if (absMin < 60) return `Atrasado há ${absMin} min`;
    const hours = Math.floor(absMin / 60);
    const mins = absMin % 60;
    if (hours < 24) {
      return mins > 0 ? `Atrasado há ${hours}h ${mins}min` : `Atrasado há ${hours}h`;
    }
    const days = Math.floor(hours / 24);
    return days === 1 ? 'Atrasado há 1 dia' : `Atrasado há ${days} dias`;
  }

  const totalMin = Math.ceil(diffMs / 60000);
  if (totalMin < 60) return `Em ${totalMin} min`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) {
    return mins > 0 ? `Em ${hours}h ${mins}min` : `Em ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days === 1) {
    return remHours > 0 ? `Em 1 dia e ${remHours}h` : 'Em 1 dia';
  }
  return `Em ${days} dias`;
}

export type AgendaEventAlertStatus =
  | 'completed'
  | 'overdue'
  | 'now'
  | 'pre-alert'
  | 'today'
  | 'upcoming';

export interface AgendaEventEvaluation {
  status: AgendaEventAlertStatus;
  eventDate: Date | null;
  diffMs: number;
  countdownLabel: string;
  activeLeadMinutes: number | null;
  activeLeadLabel: string | null;
  alertSignature: string | null;
  isUrgent: boolean;
  badgeClass: string;
  cardClass: string;
}

export function evaluateAgendaEvento(
  evento: Pick<
    AgendaEventoRecord,
    'id' | 'data' | 'hora' | 'alertasAntesMinutos' | 'concluido'
  >,
  nowMs: number = Date.now()
): AgendaEventEvaluation {
  const eventDate = parseEventDateTime(evento.data, evento.hora);
  if (evento.concluido) {
    return {
      status: 'completed',
      eventDate,
      diffMs: eventDate ? eventDate.getTime() - nowMs : 0,
      countdownLabel: 'Concluído',
      activeLeadMinutes: null,
      activeLeadLabel: null,
      alertSignature: null,
      isUrgent: false,
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      cardClass: 'border-slate-200 bg-slate-50/70 opacity-85',
    };
  }

  if (!eventDate) {
    return {
      status: 'upcoming',
      eventDate: null,
      diffMs: Number.POSITIVE_INFINITY,
      countdownLabel: 'Data inválida',
      activeLeadMinutes: null,
      activeLeadLabel: null,
      alertSignature: null,
      isUrgent: false,
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
      cardClass: 'border-slate-200 bg-white',
    };
  }

  const diffMs = eventDate.getTime() - nowMs;
  const countdownLabel = formatCountdownHuman(diffMs);

  // Overdue (more than 1 minute past scheduled time)
  if (diffMs < -60000) {
    return {
      status: 'overdue',
      eventDate,
      diffMs,
      countdownLabel,
      activeLeadMinutes: -1,
      activeLeadLabel: 'Horário ultrapassado',
      alertSignature: `${evento.id}:overdue:${evento.data}T${evento.hora}`,
      isUrgent: true,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
      cardClass: 'border-rose-300 bg-rose-50/55',
    };
  }

  // Happening right now (within +/- 60s)
  if (diffMs <= 60000) {
    return {
      status: 'now',
      eventDate,
      diffMs,
      countdownLabel: 'Acontecendo agora!',
      activeLeadMinutes: 0,
      activeLeadLabel: 'No horário programado',
      alertSignature: `${evento.id}:now:${evento.data}T${evento.hora}`,
      isUrgent: true,
      badgeClass: 'bg-amber-200 text-amber-950 border-amber-500 ring-1 ring-amber-400',
      cardClass: 'border-amber-400 bg-amber-50/85 shadow-xs',
    };
  }

  // Check triggered pre-alerts (smallest lead time that has already been crossed)
  const leads = Array.isArray(evento.alertasAntesMinutos)
    ? [...evento.alertasAntesMinutos].filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b)
    : [15];

  let triggeredSmallestLead: number | null = null;
  for (const lead of leads) {
    if (lead === 0) continue;
    if (diffMs <= lead * 60000) {
      triggeredSmallestLead = lead;
      break;
    }
  }

  if (triggeredSmallestLead !== null) {
    return {
      status: 'pre-alert',
      eventDate,
      diffMs,
      countdownLabel,
      activeLeadMinutes: triggeredSmallestLead,
      activeLeadLabel: `Alerta: ${formatLeadMinutesLabel(triggeredSmallestLead)}`,
      alertSignature: `${evento.id}:lead-${triggeredSmallestLead}:${evento.data}T${evento.hora}`,
      isUrgent: true,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-400 ring-1 ring-amber-300',
      cardClass: 'border-amber-300 bg-amber-50/60',
    };
  }

  const nowDate = new Date(nowMs);
  const isToday = evento.data === getLocalIsoDate(nowDate);
  if (isToday) {
    return {
      status: 'today',
      eventDate,
      diffMs,
      countdownLabel,
      activeLeadMinutes: null,
      activeLeadLabel: null,
      alertSignature: null,
      isUrgent: false,
      badgeClass: 'bg-blue-50 text-[#0231cc] border-blue-200',
      cardClass: 'border-blue-200 bg-white',
    };
  }

  return {
    status: 'upcoming',
    eventDate,
    diffMs,
    countdownLabel,
    activeLeadMinutes: null,
    activeLeadLabel: null,
    alertSignature: null,
    isUrgent: false,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    cardClass: 'border-slate-200 bg-white',
  };
}

export interface EvaluatedAgendaItem {
  evento: AgendaEventoRecord;
  evaluation: AgendaEventEvaluation;
}

export interface AgendaAlertsSummary {
  activeAlerts: EvaluatedAgendaItem[];
  nowOrPreAlerts: EvaluatedAgendaItem[];
  overdueAlerts: EvaluatedAgendaItem[];
  todayCount: number;
  activeCount: number;
  overdueCount: number;
}

export function summarizeAgendaAlerts(
  eventos: AgendaEventoRecord[],
  nowMs: number = Date.now()
): AgendaAlertsSummary {
  const todayIso = getLocalIsoDate(new Date(nowMs));
  const activeAlerts: EvaluatedAgendaItem[] = [];
  const nowOrPreAlerts: EvaluatedAgendaItem[] = [];
  const overdueAlerts: EvaluatedAgendaItem[] = [];
  let todayCount = 0;

  for (const evento of eventos) {
    const evaluation = evaluateAgendaEvento(evento, nowMs);
    if (!evento.concluido && evento.data === todayIso) {
      todayCount += 1;
    }
    if (evaluation.isUrgent) {
      const entry = { evento, evaluation };
      activeAlerts.push(entry);
      if (evaluation.status === 'overdue') {
        overdueAlerts.push(entry);
      } else {
        nowOrPreAlerts.push(entry);
      }
    }
  }

  activeAlerts.sort((a, b) => a.evaluation.diffMs - b.evaluation.diffMs);
  nowOrPreAlerts.sort((a, b) => a.evaluation.diffMs - b.evaluation.diffMs);
  overdueAlerts.sort((a, b) => a.evaluation.diffMs - b.evaluation.diffMs);

  return {
    activeAlerts,
    nowOrPreAlerts,
    overdueAlerts,
    todayCount,
    activeCount: nowOrPreAlerts.length,
    overdueCount: overdueAlerts.length,
  };
}

export function playSoftAgendaChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.34);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio context restrictions
  }
}

export function timeToMinutes(hora: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec((hora || '').trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function formatIntervalDurationLabel(horaInicio: string, horaFim: string): string | null {
  const startMin = timeToMinutes(horaInicio);
  const endMin = timeToMinutes(horaFim);
  if (startMin === null || endMin === null || endMin <= startMin) return null;
  const diff = endMin - startMin;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function formatTimeRangeLabel(horaInicio: string, horaFim?: string): string {
  if (!horaFim || horaFim === horaInicio) return horaInicio;
  return `${horaInicio} às ${horaFim}`;
}

export type DailyWindowPhase =
  | 'done'
  | 'before-window'
  | 'in-window'
  | 'pre-alert'
  | 'overdue';

export interface DailyDemandWindowEvaluation {
  phase: DailyWindowPhase;
  isUrgent: boolean;
  statusLabel: string;
  detailLabel: string;
  progressPct: number;
  activeLeadMinutes: number | null;
  activeLeadLabel: string | null;
  badgeClass: string;
  cardClass: string;
}

export function evaluateDailyDemandWindow(
  params: {
    id: string;
    todayIso: string;
    horaInicio: string;
    horaFim: string;
    alertasAntesMinutos: number[];
    doneToday: boolean;
  },
  nowMs: number = Date.now()
): DailyDemandWindowEvaluation {
  const endTime = params.horaFim || params.horaInicio;
  const deadlineEval = evaluateAgendaEvento(
    {
      id: `daily:${params.id}:${params.todayIso}`,
      data: params.todayIso,
      hora: endTime,
      alertasAntesMinutos: params.alertasAntesMinutos,
      concluido: params.doneToday,
    },
    nowMs
  );

  if (params.doneToday) {
    return {
      phase: 'done',
      isUrgent: false,
      statusLabel: 'Concluída hoje',
      detailLabel: formatTimeRangeLabel(params.horaInicio, endTime),
      progressPct: 100,
      activeLeadMinutes: null,
      activeLeadLabel: null,
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      cardClass: 'border-emerald-200 bg-emerald-50/45',
    };
  }

  const startDt = parseEventDateTime(params.todayIso, params.horaInicio);
  const endDt = parseEventDateTime(params.todayIso, endTime);

  if (deadlineEval.status === 'overdue') {
    return {
      phase: 'overdue',
      isUrgent: true,
      statusLabel: `Prazo encerrado às ${endTime}`,
      detailLabel: deadlineEval.countdownLabel,
      progressPct: 100,
      activeLeadMinutes: deadlineEval.activeLeadMinutes,
      activeLeadLabel: deadlineEval.activeLeadLabel,
      badgeClass: deadlineEval.badgeClass,
      cardClass: deadlineEval.cardClass,
    };
  }

  const startMs = startDt?.getTime() ?? null;
  const endMs = endDt?.getTime() ?? null;
  const inWindowNow =
    startMs !== null && endMs !== null && endMs > startMs && nowMs >= startMs && nowMs <= endMs;

  const progressPct =
    startMs !== null && endMs !== null && endMs > startMs
      ? Math.max(0, Math.min(100, Math.round(((nowMs - startMs) / (endMs - startMs)) * 100)))
      : 0;

  if (deadlineEval.status === 'now' || deadlineEval.status === 'pre-alert') {
    const remMs = endMs !== null ? Math.max(0, endMs - nowMs) : 0;
    const remLabel = deadlineEval.status === 'now' ? 'Encerrando agora!' : formatCountdownHuman(remMs);
    return {
      phase: 'pre-alert',
      isUrgent: true,
      statusLabel: inWindowNow
        ? `No intervalo · Fecha às ${endTime} (${remLabel})`
        : `Alerta · Prazo às ${endTime} (${remLabel})`,
      detailLabel: deadlineEval.activeLeadLabel ?? 'Alerta ativo',
      progressPct,
      activeLeadMinutes: deadlineEval.activeLeadMinutes,
      activeLeadLabel: deadlineEval.activeLeadLabel,
      badgeClass: deadlineEval.badgeClass,
      cardClass: deadlineEval.cardClass,
    };
  }

  if (inWindowNow && endMs !== null) {
    const remLabel = formatCountdownHuman(Math.max(0, endMs - nowMs));
    return {
      phase: 'in-window',
      isUrgent: false,
      statusLabel: `No intervalo (${params.horaInicio}–${endTime}) · Resta ${remLabel.replace(/^Em /, '')}`,
      detailLabel: `Cumprir até ${endTime}`,
      progressPct,
      activeLeadMinutes: null,
      activeLeadLabel: null,
      badgeClass: 'bg-blue-100 text-[#012499] border-blue-300 ring-1 ring-blue-200',
      cardClass: 'border-blue-300 bg-[#EEF4FC]/70',
    };
  }

  if (startMs !== null && nowMs < startMs) {
    const untilStart = formatCountdownHuman(startMs - nowMs);
    return {
      phase: 'before-window',
      isUrgent: false,
      statusLabel: `Aguardando intervalo · Abre às ${params.horaInicio} (${untilStart})`,
      detailLabel: `Intervalo ${formatTimeRangeLabel(params.horaInicio, endTime)}`,
      progressPct: 0,
      activeLeadMinutes: null,
      activeLeadLabel: null,
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
      cardClass: 'border-slate-200 bg-[#F8FAFD]',
    };
  }

  return {
    phase: 'before-window',
    isUrgent: false,
    statusLabel: `Pendente hoje · ${formatTimeRangeLabel(params.horaInicio, endTime)}`,
    detailLabel: deadlineEval.countdownLabel,
    progressPct: 0,
    activeLeadMinutes: null,
    activeLeadLabel: null,
    badgeClass: 'bg-blue-100 text-[#012499] border-blue-300',
    cardClass: 'border-blue-200/80 bg-[#F8FAFD]',
  };
}

