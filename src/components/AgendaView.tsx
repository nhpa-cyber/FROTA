import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AgendaCategoria,
  AgendaEventoDraft,
  AgendaEventoRecord,
  NavSection,
} from '../types/fleet';
import { AGENDA_CATEGORIAS } from '../services/agendaFirestore';
import {
  AGENDA_ALERT_PRESETS,
  evaluateAgendaEvento,
  formatIsoDateBr,
  formatLeadMinutesLabel,
  formatLeadMinutesShort,
  getDefaultNextHourTime,
  getLocalIsoDate,
  parseEventDateTime,
  playSoftAgendaChime,
  summarizeAgendaAlerts,
} from '../utils/agendaAlerts';
import {
  getAutoReminderTargetSection,
  isAutoAgendaReminderId,
} from '../utils/autoAgendaReminders';

interface AgendaViewProps {
  eventos: AgendaEventoRecord[];
  nowMs: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCreateEvento: (draft: AgendaEventoDraft) => Promise<void>;
  onUpdateEvento: (id: string, draft: AgendaEventoDraft) => Promise<void>;
  onDeleteEvento: (id: string) => Promise<void>;
  completedLog?: Record<string, string>;
  onUpdateCompletedLog?: (nextLog: Record<string, string>) => void;
  onNavigateSection?: (section: NavSection) => void;
  firestoreNotice?: string | null;
  readOnly?: boolean;
  onReadOnlyBlocked?: () => void;
}

type AgendaFilterTab = 'proximos' | 'alertas' | 'hoje' | 'todos';
type ProcessStep = 1 | 2 | 3;
type AgendaViewMode = 'home' | 'process' | 'completed';

const COMPLETED_LOG_STORAGE_KEY = 'pb_agenda_completed_log_v1';

const CATEGORIA_STYLES: Record<AgendaCategoria, string> = {
  Operacional: 'bg-blue-50 text-[#0231cc] border-blue-200',
  Manutenção: 'bg-amber-50 text-amber-800 border-amber-200',
  Reunião: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Vencimento: 'bg-rose-50 text-rose-800 border-rose-200',
  Outro: 'bg-slate-100 text-slate-700 border-slate-200',
};

function addDaysToIso(baseIso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso);
  if (!match) return getLocalIsoDate();
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  return getLocalIsoDate(d);
}

function loadCompletedLog(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(COMPLETED_LOG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveCompletedLog(log: Record<string, string>): void {
  try {
    window.localStorage.setItem(COMPLETED_LOG_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // Ignore storage quota errors
  }
}

function formatIsoTimestampBr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

function getCompletionLocalDateIso(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return getLocalIsoDate(d);
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  eventos,
  nowMs,
  soundEnabled,
  onToggleSound,
  onCreateEvento,
  onUpdateEvento,
  onDeleteEvento,
  completedLog: remoteCompletedLog,
  onUpdateCompletedLog,
  onNavigateSection,
  firestoreNotice,
  readOnly = false,
  onReadOnlyBlocked,
}) => {
  const todayIso = useMemo(() => getLocalIsoDate(new Date(nowMs)), [nowMs]);

  // View mode: 'home' (Start screen + Active Agenda), 'process' (3-step scheduling), 'completed' (Completed Tasks Registry)
  const [viewMode, setViewMode] = useState<AgendaViewMode>('home');
  const [processStep, setProcessStep] = useState<ProcessStep>(1);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState<string>(() => getLocalIsoDate());
  const [hora, setHora] = useState<string>(() => getDefaultNextHourTime());
  const [categoria, setCategoria] = useState<AgendaCategoria>('Operacional');
  const [alertasAntes, setAlertasAntes] = useState<number[]>([15, 60]);
  const [customAlertValue, setCustomAlertValue] = useState('');
  const [customAlertUnit, setCustomAlertUnit] = useState<'min' | 'horas' | 'dias'>('min');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    showCompletedLink?: boolean;
  } | null>(null);

  const [filterTab, setFilterTab] = useState<AgendaFilterTab>('proximos');
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [localCompletedLog, setLocalCompletedLog] = useState<Record<string, string>>(() =>
    loadCompletedLog()
  );
  const completedLog = remoteCompletedLog ?? localCompletedLog;
  const updateCompletedLog = (nextLog: Record<string, string>) => {
    setLocalCompletedLog(nextLog);
    saveCompletedLog(nextLog);
    onUpdateCompletedLog?.(nextLog);
  };
  const [completedCategoryFilter, setCompletedCategoryFilter] = useState<
    'Todas' | AgendaCategoria
  >('Todas');
  const [completedSearchQuery, setCompletedSearchQuery] = useState('');

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 7000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const alertsSummary = useMemo(
    () => summarizeAgendaAlerts(eventos, nowMs),
    [eventos, nowMs]
  );

  const evaluatedList = useMemo(() => {
    return eventos.map((evento) => ({
      evento,
      evaluation: evaluateAgendaEvento(evento, nowMs),
    }));
  }, [eventos, nowMs]);

  const alertSchedulePreview = useMemo(() => {
    const dt = parseEventDateTime(data, hora);
    if (!dt || alertasAntes.length === 0) return [];
    return [...alertasAntes]
      .sort((a, b) => b - a)
      .map((leadMin) => {
        const alertAt = new Date(dt.getTime() - leadMin * 60000);
        const hh = String(alertAt.getHours()).padStart(2, '0');
        const mm = String(alertAt.getMinutes()).padStart(2, '0');
        const dateIso = getLocalIsoDate(alertAt);
        return {
          leadMin,
          leadLabel: formatLeadMinutesLabel(leadMin),
          dateBr: formatIsoDateBr(dateIso),
          timeStr: `${hh}:${mm}`,
          alreadyPassed: alertAt.getTime() <= nowMs,
        };
      });
  }, [data, hora, alertasAntes, nowMs]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const items = evaluatedList.filter(({ evento, evaluation }) => {
      // Tarefas concluídas saem da fila ativa e vão direto para o Registro de Concluídas
      if (evento.concluido) return false;
      if (selectedDayIso && evento.data !== selectedDayIso) {
        return false;
      }
      if (!selectedDayIso) {
        if (filterTab === 'alertas' && !evaluation.isUrgent) return false;
        if (filterTab === 'hoje' && evento.data !== todayIso) return false;
      }
      if (!q) return true;
      return (
        evento.titulo.toLowerCase().includes(q) ||
        evento.descricao.toLowerCase().includes(q) ||
        evento.categoria.toLowerCase().includes(q) ||
        formatIsoDateBr(evento.data).includes(q)
      );
    });

    items.sort((a, b) =>
      `${a.evento.data}T${a.evento.hora}`.localeCompare(`${b.evento.data}T${b.evento.hora}`)
    );

    return items;
  }, [evaluatedList, filterTab, selectedDayIso, searchQuery, todayIso]);

  const selectedDayCompletedCount = useMemo(() => {
    if (!selectedDayIso) return 0;
    return eventos.filter((e) => e.concluido && e.data === selectedDayIso).length;
  }, [eventos, selectedDayIso]);

  const completedEntries = useMemo(() => {
    const items = eventos
      .filter((e) => e.concluido)
      .map((evento) => {
        const completedAtIso = completedLog[evento.id] || evento.updatedAtIso || evento.createdAtIso;
        return {
          id: evento.id,
          titulo: evento.titulo,
          descricao: evento.descricao,
          categoria: evento.categoria,
          scheduledDateIso: evento.data,
          scheduledHora: evento.hora,
          completedAtIso,
          completedAtMs: completedAtIso ? new Date(completedAtIso).getTime() : 0,
          evento,
        };
      });

    return items.sort((a, b) => {
      if (b.completedAtMs !== a.completedAtMs) {
        return b.completedAtMs - a.completedAtMs;
      }
      return `${b.scheduledDateIso}T${b.scheduledHora}`.localeCompare(
        `${a.scheduledDateIso}T${a.scheduledHora}`
      );
    });
  }, [eventos, completedLog]);

  const filteredCompletedEntries = useMemo(() => {
    const q = completedSearchQuery.trim().toLowerCase();
    return completedEntries.filter((entry) => {
      if (
        completedCategoryFilter !== 'Todas' &&
        entry.categoria !== completedCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.titulo.toLowerCase().includes(q) ||
        entry.descricao.toLowerCase().includes(q) ||
        entry.categoria.toLowerCase().includes(q) ||
        formatIsoDateBr(entry.scheduledDateIso).includes(q) ||
        formatIsoTimestampBr(entry.completedAtIso).toLowerCase().includes(q)
      );
    });
  }, [completedEntries, completedCategoryFilter, completedSearchQuery]);

  const completedTodayCount = useMemo(() => {
    return completedEntries.filter(
      (entry) => getCompletionLocalDateIso(entry.completedAtIso) === todayIso
    ).length;
  }, [completedEntries, todayIso]);

  const resetDraftFields = (targetDate?: string | null) => {
    setEditingId(null);
    setTitulo('');
    setDescricao('');
    setData(targetDate || getLocalIsoDate());
    setHora(getDefaultNextHourTime());
    setCategoria('Operacional');
    setAlertasAntes([15, 60]);
    setCustomAlertValue('');
    setFormError(null);
  };

  const handleStartSchedulingProcess = (targetDate?: string | null) => {
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    resetDraftFields(targetDate ?? selectedDayIso);
    setProcessStep(1);
    setViewMode('process');
  };

  const handleBackToHome = () => {
    setViewMode('home');
    setFormError(null);
    setEditingId(null);
  };

  const toggleLeadMinute = (minutes: number) => {
    setAlertasAntes((prev) => {
      if (prev.includes(minutes)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== minutes);
      }
      return [...prev, minutes].sort((a, b) => a - b);
    });
  };

  const handleAddCustomAlert = () => {
    const num = Math.round(Number(customAlertValue));
    if (!Number.isFinite(num) || num < 0) return;
    const mult = customAlertUnit === 'dias' ? 1440 : customAlertUnit === 'horas' ? 60 : 1;
    const totalMinutes = Math.min(43200, num * mult);
    setAlertasAntes((prev) => {
      if (prev.includes(totalMinutes)) return prev;
      return [...prev, totalMinutes].sort((a, b) => a - b).slice(0, 10);
    });
    setCustomAlertValue('');
  };

  const validateStep = (step: ProcessStep): boolean => {
    if (step === 1) {
      if (!titulo.trim()) {
        setFormError('Informe o que vai acontecer antes de avançar para a próxima etapa.');
        return false;
      }
    }
    if (step === 2) {
      if (!data || !hora || !parseEventDateTime(data, hora)) {
        setFormError('Selecione uma data e uma hora válidas para o compromisso.');
        return false;
      }
    }
    if (step === 3) {
      if (alertasAntes.length === 0) {
        setFormError('Selecione pelo menos um alerta antes de acontecer.');
        return false;
      }
    }
    setFormError(null);
    return true;
  };

  const handleNextStep = () => {
    if (!validateStep(processStep)) return;
    setProcessStep((prev) => (prev < 3 ? ((prev + 1) as ProcessStep) : prev));
  };

  const handleGoToStep = (target: ProcessStep) => {
    if (target <= processStep) {
      setFormError(null);
      setProcessStep(target);
      return;
    }
    for (let s = 1 as ProcessStep; s < target; s = (s + 1) as ProcessStep) {
      if (!validateStep(s)) return;
    }
    setFormError(null);
    setProcessStep(target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;

    setSaving(true);
    try {
      const existing = editingId ? eventos.find((item) => item.id === editingId) : undefined;
      const draft: AgendaEventoDraft = {
        titulo: titulo.trim(),
        descricao: descricao.trim(),
        data,
        hora,
        alertasAntesMinutos: [...alertasAntes].sort((a, b) => a - b),
        categoria,
        concluido: existing ? existing.concluido : false,
      };
      if (editingId) {
        await onUpdateEvento(editingId, draft);
        setFeedback({ message: 'Compromisso e alertas atualizados na agenda.' });
      } else {
        await onCreateEvento(draft);
        setFeedback({ message: 'Compromisso agendado com alertas programados.' });
      }
      resetDraftFields(selectedDayIso);
      setViewMode('home');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível salvar o compromisso.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (evento: AgendaEventoRecord) => {
    if (isAutoAgendaReminderId(evento.id)) return;
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    setEditingId(evento.id);
    setTitulo(evento.titulo);
    setDescricao(evento.descricao);
    setData(evento.data);
    setHora(evento.hora);
    setCategoria(evento.categoria);
    setAlertasAntes(
      evento.alertasAntesMinutos.length > 0 ? evento.alertasAntesMinutos : [15]
    );
    setFormError(null);
    setProcessStep(1);
    setViewMode('process');
  };

  const handleToggleConcluido = async (evento: AgendaEventoRecord) => {
    if (isAutoAgendaReminderId(evento.id)) return;
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    const nextConcluido = !evento.concluido;
    if (nextConcluido) {
      const nextLog = { ...completedLog, [evento.id]: new Date().toISOString() };
      updateCompletedLog(nextLog);
    } else if (completedLog[evento.id]) {
      const nextLog = { ...completedLog };
      delete nextLog[evento.id];
      updateCompletedLog(nextLog);
    }

    await onUpdateEvento(evento.id, {
      titulo: evento.titulo,
      descricao: evento.descricao,
      data: evento.data,
      hora: evento.hora,
      alertasAntesMinutos: evento.alertasAntesMinutos,
      categoria: evento.categoria,
      concluido: nextConcluido,
    });

    if (nextConcluido) {
      setFeedback({
        message: `Tarefa "${evento.titulo}" concluída e movida para o Registro de Concluídas.`,
        showCompletedLink: true,
      });
    } else {
      setFeedback({
        message: `Tarefa "${evento.titulo}" reaberta e devolvida à Agenda ativa.`,
      });
    }
  };

  const handleDelete = async (id: string) => {
    if (isAutoAgendaReminderId(id)) return;
    if (readOnly) {
      onReadOnlyBlocked?.();
      return;
    }
    if (completedLog[id]) {
      const nextLog = { ...completedLog };
      delete nextLog[id];
      updateCompletedLog(nextLog);
    }
    await onDeleteEvento(id);
    if (editingId === id) {
      handleBackToHome();
    }
  };

  const handleExportCompletedCsv = () => {
    const header = [
      'Tarefa',
      'Categoria',
      'Detalhes',
      'Data Programada',
      'Hora Programada',
      'Concluída em',
    ];
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filteredCompletedEntries.map((entry) => [
      escapeCsv(entry.titulo),
      escapeCsv(entry.categoria),
      escapeCsv(entry.descricao || ''),
      escapeCsv(formatIsoDateBr(entry.scheduledDateIso)),
      escapeCsv(entry.scheduledHora),
      escapeCsv(formatIsoTimestampBr(entry.completedAtIso)),
    ]);
    const csvContent =
      '\uFEFF' + [header.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `agenda_tarefas_concluidas_${todayIso}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const customLeadBadges = alertasAntes.filter(
    (m) => !AGENDA_ALERT_PRESETS.some((p) => p.minutes === m)
  );

  const pendingTotal = eventos.filter((e) => !e.concluido).length;
  const completedTotal = completedEntries.length;

  // =====================================================================
  // PROCESSO DE AGENDAMENTO (PASSOS 1 -> 2 -> 3)
  // =====================================================================
  if (viewMode === 'process') {
    const stepsMeta: { step: ProcessStep; label: string; desc: string }[] = [
      { step: 1, label: 'Informação', desc: 'O que vai acontecer' },
      { step: 2, label: 'Data e Hora', desc: 'Quando vai acontecer' },
      { step: 3, label: 'Alertas e Salvar', desc: 'Avisos antecipados' },
    ];

    return (
      <div className="space-y-4 pb-8 max-w-4xl w-full mx-auto">
        {/* Stepper Header Bar */}
        <section className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFD] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToHome}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#012499] cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Início</span>
              </button>
              <div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-[#012499]">
                  {editingId
                    ? 'Editar Compromisso na Agenda'
                    : 'Processo de Agendamento de Compromisso'}
                </h2>
              </div>
            </div>

            <span className="text-[11px] font-bold uppercase tracking-wider text-[#2455F5]">
              Etapa {processStep} de 3
            </span>
          </div>

          {/* Stepper Indicators */}
          <div className="px-5 py-3.5 border-b border-slate-100 bg-white flex flex-wrap items-center gap-2 sm:gap-4">
            {stepsMeta.map((item, idx) => {
              const isCurrent = processStep === item.step;
              const isDone = processStep > item.step;
              return (
                <React.Fragment key={item.step}>
                  {idx > 0 && (
                    <span className="text-slate-300 hidden sm:inline">→</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleGoToStep(item.step)}
                    className={`inline-flex items-center gap-2 text-left rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#EEF4FC] text-[#012499]'
                        : isDone
                          ? 'text-[#0231cc] hover:bg-slate-50'
                          : 'text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-[11px] font-mono-tabular font-bold shrink-0 ${
                        isCurrent
                          ? 'bg-[#0231cc] text-white'
                          : isDone
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isDone ? '✓' : item.step}
                    </span>
                    <div>
                      <div className="text-xs font-bold leading-tight">{item.label}</div>
                      <div className="text-[10px] opacity-80 leading-tight">{item.desc}</div>
                    </div>
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
            {/* PASSO 1: INFORMAÇÃO */}
            {processStep === 1 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 1 de 3 — O que vai acontecer:</strong> Descreva o compromisso, vencimento ou tarefa que deseja agendar.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="agenda-proc-titulo"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Informação / O que vai acontecer *
                    </label>
                    <input
                      id="agenda-proc-titulo"
                      type="text"
                      autoFocus
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      maxLength={200}
                      placeholder="Ex.: Pagar boleto fornecedor, Revisão veículo, Reunião DPO..."
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="agenda-proc-categoria"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Categoria
                    </label>
                    <select
                      id="agenda-proc-categoria"
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value as AgendaCategoria)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    >
                      {AGENDA_CATEGORIAS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="agenda-proc-desc"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Detalhes adicionais / Observações (opcional)
                  </label>
                  <textarea
                    id="agenda-proc-desc"
                    rows={3}
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    maxLength={1200}
                    placeholder="Ex.: Placa do veículo, responsável, endereço, link ou observação importante..."
                    className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                  />
                </div>
              </div>
            )}

            {/* PASSO 2: DATA E HORA */}
            {processStep === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 2 de 3 — Data e Hora:</strong> Defina em que dia e horário{' '}
                  <span className="font-bold">&ldquo;{titulo.trim()}&rdquo;</span> vai acontecer.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="agenda-proc-data"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Data que vai acontecer *
                    </label>
                    <input
                      id="agenda-proc-data"
                      type="date"
                      value={data}
                      onChange={(e) => setData(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: 'Hoje', iso: todayIso },
                        { label: 'Amanhã', iso: addDaysToIso(todayIso, 1) },
                        { label: 'Em 3 dias', iso: addDaysToIso(todayIso, 3) },
                        { label: 'Em 7 dias', iso: addDaysToIso(todayIso, 7) },
                      ].map((quick) => (
                        <button
                          key={quick.label}
                          type="button"
                          onClick={() => setData(quick.iso)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                            data === quick.iso
                              ? 'bg-[#0231cc] border-[#0231cc] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {quick.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="agenda-proc-hora"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Hora que vai acontecer *
                    </label>
                    <input
                      id="agenda-proc-hora"
                      type="time"
                      value={hora}
                      onChange={(e) => setHora(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['08:00', '09:00', '10:00', '14:00', '16:00', '18:00'].map((quickHour) => (
                        <button
                          key={quickHour}
                          type="button"
                          onClick={() => setHora(quickHour)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono-tabular font-semibold cursor-pointer transition-colors ${
                            hora === quickHour
                              ? 'bg-[#0231cc] border-[#0231cc] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {quickHour}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PASSO 3: ALERTAS ANTES DE ACONTECER E CONFIRMAÇÃO */}
            {processStep === 3 && (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F4F8FD] border border-blue-100 p-3.5 text-xs text-[#012499]">
                  <strong>Passo 3 de 3 — Alertas antes de acontecer:</strong> Escolha com quanto tempo de antecedência deseja ser avisado.
                </div>

                {/* Resumo do compromisso */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Compromisso selecionado
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{titulo}</div>
                    {descricao && (
                      <div className="text-xs text-slate-600 mt-0.5">{descricao}</div>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-200 font-mono-tabular font-bold text-[#012499]">
                    <CalendarIcon className="w-3.5 h-3.5 text-[#2455F5]" />
                    <span>
                      {formatIsoDateBr(data)} às {hora}
                    </span>
                  </div>
                </div>

                {/* Presets de alerta */}
                <div className="rounded-xl border border-blue-200/80 bg-[#F8FAFD] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0231cc]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#012499]">
                      Selecione um ou mais alertas antes de acontecer
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {AGENDA_ALERT_PRESETS.map((preset) => {
                      const selected = alertasAntes.includes(preset.minutes);
                      return (
                        <button
                          key={preset.minutes}
                          type="button"
                          onClick={() => toggleLeadMinute(preset.minutes)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#0231cc] border-[#0231cc] text-white shadow-2xs'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}

                    {customLeadBadges.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleLeadMinute(m)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0231cc] bg-[#0231cc] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>{formatLeadMinutesLabel(m)}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Alerta personalizado:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={customAlertValue}
                      onChange={(e) => setCustomAlertValue(e.target.value)}
                      placeholder="Ex.: 45"
                      className="w-24 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
                    />
                    <select
                      value={customAlertUnit}
                      onChange={(e) =>
                        setCustomAlertUnit(e.target.value as 'min' | 'horas' | 'dias')
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30"
                    >
                      <option value="min">minutos antes</option>
                      <option value="horas">horas antes</option>
                      <option value="dias">dias antes</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddCustomAlert}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-blue-300 bg-white hover:bg-blue-50 text-xs font-semibold text-[#012499] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar</span>
                    </button>
                  </div>

                  {alertSchedulePreview.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#012499]">
                        Previsão de disparo dos alertas:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {alertSchedulePreview.map((p) => (
                          <span
                            key={p.leadMin}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                              p.alreadyPassed
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-white border-blue-200 text-slate-800'
                            }`}
                          >
                            <BellRing className="w-3 h-3 text-[#0231cc]" />
                            <span>
                              {p.leadLabel}: {p.dateBr} às {p.timeStr}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {formError}
              </div>
            )}

            {/* Rodapé de Navegação entre Etapas */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              {processStep > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setProcessStep((prev) => (prev - 1) as ProcessStep);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Etapa Anterior</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBackToHome}
                  className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <span>Cancelar</span>
                </button>
              )}

              {processStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>
                    {processStep === 1 ? 'Avançar: Data e Hora' : 'Avançar: Alertas'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {saving
                      ? 'Salvando...'
                      : editingId
                        ? 'Salvar Alterações'
                        : 'Confirmar e Salvar na Agenda'}
                  </span>
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    );
  }

  // =====================================================================
  // REGISTRO DE TAREFAS CONCLUÍDAS (HISTÓRICO PERMANENTE)
  // =====================================================================
  if (viewMode === 'completed') {
    const latestCompleted = completedEntries[0];

    return (
      <div className="space-y-4 pb-8">
        {firestoreNotice && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{firestoreNotice}</span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold cursor-pointer"
            >
              Ver Agenda Ativa
            </button>
          </div>
        )}

        {/* Cabeçalho do Registro de Concluídas */}
        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('home')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#012499] cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar ao Início</span>
                </button>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>REGISTRO DE TAREFAS CONCLUÍDAS</span>
                </div>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#012499]">
                Histórico de Tarefas Concluídas
              </h2>
              <p className="text-xs text-slate-600 max-w-2xl">
                Todas as tarefas marcadas como concluídas na Agenda são transferidas automaticamente para este registro com data, horário programado e carimbo de conclusão.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {completedEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCompletedCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#0231cc]" />
                  <span>Exportar CSV</span>
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleStartSchedulingProcess()}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Iniciar Agendamento</span>
                </button>
              )}
            </div>
          </div>

          {/* Indicadores do Registro */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Total Registradas
                </div>
                <div className="font-display text-xl font-extrabold text-emerald-700 font-mono-tabular">
                  {completedEntries.length}
                </div>
              </div>
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
            </div>

            <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Concluídas Hoje
                </div>
                <div className="font-display text-xl font-extrabold text-[#0231cc] font-mono-tabular">
                  {completedTodayCount}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#2455F5]" />
            </div>

            <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Última Conclusão
                </div>
                <div className="text-xs font-bold text-slate-800 truncate mt-0.5">
                  {latestCompleted
                    ? formatIsoTimestampBr(latestCompleted.completedAtIso)
                    : 'Nenhum registro'}
                </div>
              </div>
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          </div>
        </section>

        {/* Lista / Registro Filtrável */}
        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start">
              {(['Todas', ...AGENDA_CATEGORIAS] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCompletedCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    completedCategoryFilter === cat
                      ? 'bg-[#0231cc] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={completedSearchQuery}
                onChange={(e) => setCompletedSearchQuery(e.target.value)}
                placeholder="Buscar no registro por tarefa ou data..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
              />
            </div>
          </div>

          {filteredCompletedEntries.length === 0 ? (
            <div className="py-12 text-center space-y-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <ClipboardCheck className="w-8 h-8 text-emerald-500/70 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#012499]">
                  {completedEntries.length === 0
                    ? 'Nenhuma tarefa concluída registrada ainda'
                    : 'Nenhuma tarefa concluída corresponde ao filtro'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {completedEntries.length === 0
                    ? 'Assim que você clicar em "Concluir" em qualquer compromisso na Agenda, ele aparecerá automaticamente registrado aqui.'
                    : 'Limpe a busca ou troque os filtros para visualizar todos os registros concluídos.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('home')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para a Agenda</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredCompletedEntries.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-xl border border-emerald-200/90 bg-emerald-50/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Concluída</span>
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                          CATEGORIA_STYLES[entry.categoria]
                        }`}
                      >
                        {entry.categoria}
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono-tabular text-[11px] font-semibold text-slate-700">
                        <CalendarIcon className="w-3 h-3 text-[#2455F5]" />
                        <span>
                          Programado: {formatIsoDateBr(entry.scheduledDateIso)} · {entry.scheduledHora}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-emerald-200 font-mono-tabular text-[11px] font-semibold text-emerald-800">
                        <Clock className="w-3 h-3 text-emerald-600" />
                        <span>Registrada em: {formatIsoTimestampBr(entry.completedAtIso)}</span>
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{entry.titulo}</h4>

                    {entry.descricao && (
                      <p className="text-xs text-slate-600">{entry.descricao}</p>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => void handleToggleConcluido(entry.evento)}
                        title="Reabrir tarefa para a Agenda ativa"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#0231cc]" />
                        <span>Reabrir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDelete(entry.evento.id)}
                        title="Excluir registro"
                        className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // =====================================================================
  // TELA INICIAL DA AGENDA (BOTÃO DE INÍCIO + CALENDÁRIO E COMPROMISSOS)
  // =====================================================================
  return (
    <div className="space-y-4 pb-8">
      {/* Aviso de sincronização caso regras do Firestore ainda estejam pendentes */}
      {firestoreNotice && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{firestoreNotice}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback.message}</span>
          </div>
          {feedback.showCompletedLink && (
            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Ver no Registro de Concluídas</span>
            </button>
          )}
        </div>
      )}

      {/* Cartão de Início da Agenda com Botão "Iniciar Agendamento" */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EEF4FC] border border-blue-200/80 text-[11px] font-bold text-[#0231cc]">
              <CalendarIcon className="w-3 h-3" />
              <span>INÍCIO · AGENDA COM ALERTAS</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#012499]">
              Gerencie seus compromissos e avisos antecipados
            </h2>
            <p className="text-xs text-slate-600 max-w-2xl">
              Clique em <strong>Iniciar Agendamento</strong> para informar o que vai acontecer, escolher data, hora e definir os alertas antes do compromisso.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              className={`inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-blue-200 bg-[#EEF4FC] text-[#012499] hover:bg-blue-100'
                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#0231cc]" />
                  <span>Som ativo</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Som mudo</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={playSoftAgendaChime}
              title="Testar som do alerta"
              className="px-3 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Testar som
            </button>

            <button
              type="button"
              onClick={() => setViewMode('completed')}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-800 transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Registro de Concluídas ({completedTotal})</span>
            </button>

            {!readOnly && (
              <button
                type="button"
                onClick={() => handleStartSchedulingProcess()}
                className="inline-flex items-center gap-2 px-5 h-10 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Iniciar Agendamento</span>
              </button>
            )}
          </div>
        </div>

        {/* Faixa compacta de indicadores */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Pendentes
              </div>
              <div className="font-display text-xl font-extrabold text-[#012499] font-mono-tabular">
                {pendingTotal}
              </div>
            </div>
            <CalendarIcon className="w-4 h-4 text-[#2455F5]" />
          </div>

          <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Alertas Ativos
              </div>
              <div
                className={`font-display text-xl font-extrabold font-mono-tabular ${
                  alertsSummary.activeAlerts.length > 0 ? 'text-amber-600' : 'text-slate-700'
                }`}
              >
                {alertsSummary.activeAlerts.length}
              </div>
            </div>
            <BellRing
              className={`w-4 h-4 ${
                alertsSummary.activeAlerts.length > 0 ? 'text-amber-500' : 'text-slate-400'
              }`}
            />
          </div>

          <div className="rounded-xl bg-[#F8FAFD] border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Para Hoje
              </div>
              <div className="font-display text-xl font-extrabold text-[#0231cc] font-mono-tabular">
                {alertsSummary.todayCount}
              </div>
            </div>
            <Clock className="w-4 h-4 text-[#2455F5]" />
          </div>

          <button
            type="button"
            onClick={() => setViewMode('completed')}
            className="rounded-xl bg-emerald-50/70 hover:bg-emerald-100/80 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer"
          >
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                Concluídas (Ver Registro)
              </div>
              <div className="font-display text-xl font-extrabold text-emerald-700 font-mono-tabular">
                {completedTotal}
              </div>
            </div>
            <ClipboardCheck className="w-4 h-4 text-emerald-600" />
          </button>
        </div>
      </section>

      {/* Lista de Compromissos e Alertas Ativos */}
      <div className="flex flex-col gap-4">
        <section className="w-full rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#0231cc]" />
              <h3 className="font-display text-sm sm:text-base font-bold text-[#012499]">
                {selectedDayIso
                  ? `Pendentes de ${formatIsoDateBr(selectedDayIso)} (${filteredEvents.length})`
                  : `Agenda Ativa (${filteredEvents.length})`}
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                {(
                  [
                    { id: 'proximos', label: `Próximos (${pendingTotal})` },
                    { id: 'alertas', label: `Alertas (${alertsSummary.activeAlerts.length})` },
                    { id: 'hoje', label: `Hoje (${alertsSummary.todayCount})` },
                    { id: 'todos', label: 'Todos Pendentes' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSelectedDayIso(null);
                      setFilterTab(tab.id);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      !selectedDayIso && filterTab === tab.id
                        ? 'bg-[#0231cc] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar compromisso..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2455F5]/30 focus:border-[#2455F5]"
                />
              </div>
            </div>
          </div>

          {selectedDayIso && selectedDayCompletedCount > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Há{' '}
                <strong>
                  {selectedDayCompletedCount}{' '}
                  {selectedDayCompletedCount === 1 ? 'tarefa concluída' : 'tarefas concluídas'}
                </strong>{' '}
                registrada{selectedDayCompletedCount === 1 ? '' : 's'} para{' '}
                {formatIsoDateBr(selectedDayIso)}.
              </span>
              <button
                type="button"
                onClick={() => setViewMode('completed')}
                className="font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                Abrir Registro de Concluídas →
              </button>
            </div>
          )}

          {filteredEvents.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
              <Bell className="w-7 h-7 text-[#2455F5]/60 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#012499]">
                  Nenhum compromisso pendente encontrado nesta visualização
                </p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Clique em &ldquo;Iniciar Agendamento&rdquo; para cadastrar um novo compromisso ou acesse o Registro de Concluídas para ver tarefas já finalizadas.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleStartSchedulingProcess(selectedDayIso)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Iniciar Agendamento</span>
                  </button>
                )}
                {completedTotal > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('completed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Ver Concluídas ({completedTotal})</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredEvents.map(({ evento, evaluation }) => {
                const isAuto = isAutoAgendaReminderId(evento.id);
                const autoTarget = isAuto ? getAutoReminderTargetSection(evento.id) : null;
                return (
                <article
                  key={evento.id}
                  className={`rounded-xl border p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${evaluation.cardClass}`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono-tabular text-[11px] font-bold text-[#012499]">
                        <CalendarIcon className="w-3 h-3 text-[#2455F5]" />
                        {formatIsoDateBr(evento.data)} · {evento.hora}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${evaluation.badgeClass}`}
                      >
                        {evaluation.status === 'now' || evaluation.status === 'pre-alert' ? (
                          <BellRing className="w-3 h-3 shrink-0" />
                        ) : evaluation.status === 'overdue' ? (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        ) : evaluation.status === 'completed' ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <Clock className="w-3 h-3 shrink-0" />
                        )}
                        <span>{evaluation.countdownLabel}</span>
                        {evaluation.activeLeadLabel && (
                          <span>· {evaluation.activeLeadLabel}</span>
                        )}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${
                          CATEGORIA_STYLES[evento.categoria]
                        }`}
                      >
                        {evento.categoria}
                      </span>

                      {isAuto && (
                        <span className="px-2 py-0.5 rounded-md border border-blue-300 bg-[#EEF4FC] text-[#012499] text-[10px] font-bold uppercase tracking-wide">
                          Automático · Até solucionar
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">{evento.titulo}</h4>

                    {evento.descricao && (
                      <p className="text-xs text-slate-600">{evento.descricao}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                        <Bell className="w-3 h-3 text-slate-400" />
                        Alertas:
                      </span>
                      {evento.alertasAntesMinutos.map((m) => (
                        <span
                          key={m}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                            evaluation.activeLeadMinutes === m
                              ? 'bg-amber-200 border-amber-400 text-amber-950'
                              : 'bg-white border-slate-200 text-slate-600'
                          }`}
                        >
                          {formatLeadMinutesShort(m)}
                        </span>
                      ))}
                    </div>
                  </div>

                  {isAuto ? (
                    autoTarget &&
                    onNavigateSection && (
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => onNavigateSection(autoTarget.section)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>{autoTarget.buttonLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  ) : (
                    !readOnly && (
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => void handleToggleConcluido(evento)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Concluir</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleEdit(evento)}
                          title="Editar compromisso"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#012499] transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDelete(evento.id)}
                          title="Excluir compromisso"
                          className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  )}
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
