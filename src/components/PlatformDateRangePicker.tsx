import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type DateRangePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | '3m'
  | '4m'
  | '6m'
  | '12m'
  | 'this_month'
  | 'last_month'
  | 'custom';

export interface DateRangeValue {
  preset: DateRangePreset;
  startDate?: Date;
  endDate?: Date;
  label: string;
}

interface PlatformDateRangePickerProps {
  value: DateRangeValue;
  onChange: (val: DateRangeValue) => void;
  onClose: () => void;
  anchorDate?: Date; // reference anchor date e.g. latest record or today
}

const MONTH_NAMES = [
  'JANEIRO',
  'FEVEREIRO',
  'MARÇO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO',
];

const WEEK_DAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export const PlatformDateRangePicker: React.FC<PlatformDateRangePickerProps> = ({
  value,
  onChange,
  onClose,
  anchorDate = new Date(),
}) => {
  const [activePreset, setActivePreset] = useState<DateRangePreset>(value.preset);
  const [viewYear, setViewYear] = useState<number>(anchorDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(anchorDate.getMonth()); // 0-11
  
  const [customStart, setCustomStart] = useState<Date | undefined>(value.startDate);
  const [customEnd, setCustomEnd] = useState<Date | undefined>(value.endDate);
  const [selectionStep, setSelectionStep] = useState<'start' | 'end'>('start');

  // Days in month calculation
  const calendarGrid = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const lastDayOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const startDayOfWeek = firstDayOfMonth.getDay(); // 0 (Sun) to 6 (Sat)
    const totalDays = lastDayOfMonth.getDate();

    const days: { date: Date; isCurrentMonth: boolean; dayNum: number }[] = [];

    // Previous month trailing days
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth - 1, prevMonthLastDay - i);
      days.push({ date: dt, isCurrentMonth: false, dayNum: dt.getDate() });
    }

    // Current month days
    for (let d = 1; d <= totalDays; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      days.push({ date: dt, isCurrentMonth: true, dayNum: d });
    }

    // Next month leading days to complete full weeks (up to 42 cells = 6 rows)
    const remainingCells = 42 - days.length;
    for (let d = 1; d <= remainingCells; d++) {
      const dt = new Date(viewYear, viewMonth + 1, d);
      days.push({ date: dt, isCurrentMonth: false, dayNum: d });
    }

    return days;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectPreset = (preset: DateRangePreset) => {
    setActivePreset(preset);
    const now = new Date(anchorDate.getTime());
    let start: Date;
    let end: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    let label = '';

    switch (preset) {
      case 'all':
        onChange({ preset: 'all', label: 'Todo o histórico' });
        onClose();
        return;
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        label = 'Hoje';
        break;
      case 'yesterday':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59);
        label = 'Ontem';
        break;
      case '7d':
        start = new Date(now.getTime());
        start.setDate(start.getDate() - 7);
        label = 'Últimos 7 dias';
        break;
      case '30d':
        start = new Date(now.getTime());
        start.setDate(start.getDate() - 30);
        label = 'Últimos 30 dias';
        break;
      case '3m':
        start = new Date(now.getTime());
        start.setMonth(start.getMonth() - 3);
        label = 'Últimos 3 meses';
        break;
      case '4m':
        start = new Date(now.getTime());
        start.setMonth(start.getMonth() - 4);
        label = 'Últimos 4 meses';
        break;
      case '6m':
        start = new Date(now.getTime());
        start.setMonth(start.getMonth() - 6);
        label = 'Últimos 6 meses';
        break;
      case '12m':
        start = new Date(now.getTime());
        start.setMonth(start.getMonth() - 12);
        label = 'Últimos 12 meses';
        break;
      case 'this_month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        label = 'Este Mês';
        break;
      case 'last_month':
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        label = 'Mês Passado';
        break;
      default:
        return;
    }

    setCustomStart(start);
    setCustomEnd(end);
    onChange({ preset, startDate: start, endDate: end, label });
    onClose();
  };

  const handleDateClick = (date: Date) => {
    setActivePreset('custom');
    if (selectionStep === 'start' || !customStart || (customStart && customEnd)) {
      setCustomStart(date);
      setCustomEnd(undefined);
      setSelectionStep('end');
    } else {
      if (date < customStart) {
        setCustomStart(date);
        setCustomEnd(customStart);
      } else {
        setCustomEnd(date);
      }
      setSelectionStep('start');
    }
  };

  const handleApplyCustom = () => {
    if (customStart && customEnd) {
      const fmtStart = customStart.toLocaleDateString('pt-BR');
      const fmtEnd = customEnd.toLocaleDateString('pt-BR');
      onChange({
        preset: 'custom',
        startDate: customStart,
        endDate: customEnd,
        label: `${fmtStart} - ${fmtEnd}`,
      });
    } else if (customStart) {
      const fmt = customStart.toLocaleDateString('pt-BR');
      onChange({
        preset: 'custom',
        startDate: customStart,
        endDate: customStart,
        label: fmt,
      });
    }
    onClose();
  };

  const handleClear = () => {
    setActivePreset('all');
    setCustomStart(undefined);
    setCustomEnd(undefined);
    onChange({ preset: 'all', label: 'Todo o histórico' });
    onClose();
  };

  const formatDateShort = (dt?: Date) => {
    if (!dt) return '-';
    return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  return (
    <div className="absolute top-full left-0 mt-2 z-50 bg-white rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col md:flex-row overflow-hidden text-slate-800 animate-in fade-in zoom-in-95 duration-150">
      {/* Left Sidebar: Atalhos */}
      <div className="w-full md:w-52 bg-slate-50/80 border-r border-slate-200 p-3 flex flex-col justify-between shrink-0">
        <div>
          <div className="text-[11px] font-extrabold tracking-wider text-slate-500 uppercase px-2 mb-2 font-display">
            Atalhos
          </div>
          <div className="space-y-0.5">
            {[
              { id: 'today', label: 'Hoje' },
              { id: 'yesterday', label: 'Ontem' },
              { id: '7d', label: 'Últimos 7 dias' },
              { id: '30d', label: 'Últimos 30 dias' },
              { id: '3m', label: 'Últimos 3 meses' },
              { id: '4m', label: 'Últimos 4 meses' },
              { id: '6m', label: 'Últimos 6 meses' },
              { id: '12m', label: 'Últimos 12 meses' },
              { id: 'this_month', label: 'Este Mês' },
              { id: 'last_month', label: 'Mês Passado' },
              { id: 'all', label: 'Todo o Histórico' },
            ].map((item) => {
              const isSelected = activePreset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPreset(item.id as DateRangePreset)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#012499] text-white font-bold shadow-sm'
                      : 'text-slate-700 hover:bg-slate-200/60'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 mt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={handleClear}
            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-extrabold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            LIMPAR FILTRO
          </button>
        </div>
      </div>

      {/* Right Section: Calendar & Footer */}
      <div className="p-4 flex flex-col justify-between bg-white w-full md:w-[320px]">
        {/* Calendar Header */}
        <div>
          <div className="flex items-center justify-between mb-3 px-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-display text-xs font-black tracking-wider text-[#012499]">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
              aria-label="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {WEEK_DAYS.map((wd) => (
              <span key={wd} className="text-[10px] font-extrabold text-slate-400">
                {wd}
              </span>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarGrid.map((cell, idx) => {
              const isSelectedStart =
                customStart &&
                cell.date.toDateString() === customStart.toDateString();
              const isSelectedEnd =
                customEnd &&
                cell.date.toDateString() === customEnd.toDateString();
              const isInRange =
                customStart &&
                customEnd &&
                cell.date > customStart &&
                cell.date < customEnd;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDateClick(cell.date)}
                  className={`h-7 w-full flex items-center justify-center text-xs font-medium rounded-md transition-all cursor-pointer ${
                    isSelectedStart || isSelectedEnd
                      ? 'bg-[#012499] text-white font-black shadow-sm'
                      : isInRange
                      ? 'bg-blue-50 text-[#012499] font-bold'
                      : cell.isCurrentMonth
                      ? 'text-slate-800 hover:bg-slate-100 font-semibold'
                      : 'text-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              const monthStart = new Date(viewYear, viewMonth, 1);
              const monthEnd = new Date(viewYear, viewMonth + 1, 0, 23, 59, 59);
              const monthTitle =
                MONTH_NAMES[viewMonth].charAt(0) + MONTH_NAMES[viewMonth].slice(1).toLowerCase();
              onChange({
                preset: 'custom',
                startDate: monthStart,
                endDate: monthEnd,
                label: `${monthTitle}/${viewYear}`,
              });
              onClose();
            }}
            className="mt-2.5 w-full py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#012499] text-[11px] font-bold transition-colors cursor-pointer"
          >
            Filtrar mês inteiro ({MONTH_NAMES[viewMonth].charAt(0) + MONTH_NAMES[viewMonth].slice(1).toLowerCase()} {viewYear})
          </button>
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wide">
              {activePreset === 'custom' ? 'Customizado' : 'Período'}
            </div>
            <div className="text-[11px] font-extrabold text-slate-800 truncate">
              {activePreset === 'all'
                ? 'Todo o histórico'
                : customStart && customEnd
                ? `${formatDateShort(customStart)} - ${formatDateShort(customEnd)}`
                : customStart
                ? formatDateShort(customStart)
                : value.label}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={handleApplyCustom}
              className="px-3 py-1.5 rounded-lg bg-[#012499] hover:bg-[#0231cc] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              Aplicar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
