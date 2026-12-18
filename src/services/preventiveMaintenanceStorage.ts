import {
  PreventiveAssetStatus,
  PreventiveCriterionSource,
  PreventiveGroupCycleRule,
  PreventiveGroupKey,
  PreventiveMaintenanceRecord,
  PreventivePaleteiraAsset,
  PreventivePeriodicityConfig,
  Vehicle,
} from '../types/fleet';
import { getLocalIsoDate } from '../utils/agendaAlerts';

const REVISIONS_KEY = 'pb_preventive_revisions_v1';
const PALETEIRAS_KEY = 'pb_preventive_paleteiras_v1';
const PERIODICITY_KEY = 'pb_preventive_periodicity_v1';

export const PREVENTIVE_STANDARD_SERVICES: string[] = [
  'Troca de óleo do motor',
  'Troca de filtros',
  'Verificação de lonas de freios',
  'Verificação dos tambores',
  'Troca de velas',
  'Inspeção das rodas e garfos',
  'Verificação do sistema hidráulico e vazamentos',
  'Lubrificação dos componentes móveis',
  'Conferência de pinos, buchas e fixações',
  'Teste de funcionamento geral',
];

export const DEFAULT_PERIODICITY_CONFIG: PreventivePeriodicityConfig = {
  groups: {
    Distribuição: {
      kmPlano: 10000,
      horasPlano: 0,
      legislacaoMeses: 6,
      fabricanteKm: 10000,
      fabricanteHoras: 0,
      fabricanteMeses: 6,
      historicoKm: 0,
      historicoHoras: 0,
      historicoMeses: 0,
      useObservedHistory: true,
    },
    Puxada: {
      kmPlano: 10000,
      horasPlano: 0,
      legislacaoMeses: 6,
      fabricanteKm: 10000,
      fabricanteHoras: 0,
      fabricanteMeses: 6,
      historicoKm: 0,
      historicoHoras: 0,
      historicoMeses: 0,
      useObservedHistory: true,
    },
    Empilhadeiras: {
      kmPlano: 0,
      horasPlano: 500,
      legislacaoMeses: 6,
      fabricanteKm: 0,
      fabricanteHoras: 500,
      fabricanteMeses: 6,
      historicoKm: 0,
      historicoHoras: 0,
      historicoMeses: 0,
      useObservedHistory: true,
    },
    Paleteiras: {
      kmPlano: 0,
      horasPlano: 0,
      legislacaoMeses: 3,
      fabricanteKm: 0,
      fabricanteHoras: 0,
      fabricanteMeses: 3,
      historicoKm: 0,
      historicoHoras: 0,
      historicoMeses: 0,
      useObservedHistory: true,
    },
  },
};

const DEFAULT_PALETEIRAS: PreventivePaleteiraAsset[] = [
  {
    id: 'plt-001',
    code: 'PLT001',
    model: 'Paleteira Hidráulica / Elétrica Armazém',
    sector: 'Armazém',
    status: 'Ativo',
    lastRevisionDate: '',
  },
  {
    id: 'plt-002',
    code: 'PLT002',
    model: 'Paleteira Hidráulica / Elétrica Armazém',
    sector: 'Armazém',
    status: 'Ativo',
    lastRevisionDate: '',
  },
];

export function loadPreventiveRevisions(): PreventiveMaintenanceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVISIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PreventiveMaintenanceRecord[]) : [];
  } catch {
    return [];
  }
}

export function savePreventiveRevisions(items: PreventiveMaintenanceRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(REVISIONS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

export function loadPreventivePaleteiras(): PreventivePaleteiraAsset[] {
  if (typeof window === 'undefined') return DEFAULT_PALETEIRAS;
  try {
    const raw = window.localStorage.getItem(PALETEIRAS_KEY);
    if (!raw) return DEFAULT_PALETEIRAS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PreventivePaleteiraAsset[]) : DEFAULT_PALETEIRAS;
  } catch {
    return DEFAULT_PALETEIRAS;
  }
}

export function savePreventivePaleteiras(items: PreventivePaleteiraAsset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PALETEIRAS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

function sanitizeRule(
  raw: Partial<PreventiveGroupCycleRule> | undefined,
  fallback: PreventiveGroupCycleRule
): PreventiveGroupCycleRule {
  const num = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def;
  return {
    kmPlano: num(raw?.kmPlano, fallback.kmPlano),
    horasPlano: num(raw?.horasPlano, fallback.horasPlano),
    legislacaoMeses: num(raw?.legislacaoMeses, fallback.legislacaoMeses),
    fabricanteKm: num(raw?.fabricanteKm, fallback.fabricanteKm),
    fabricanteHoras: num(raw?.fabricanteHoras, fallback.fabricanteHoras),
    fabricanteMeses: num(raw?.fabricanteMeses, fallback.fabricanteMeses),
    historicoKm: num(raw?.historicoKm, fallback.historicoKm),
    historicoHoras: num(raw?.historicoHoras, fallback.historicoHoras),
    historicoMeses: num(raw?.historicoMeses, fallback.historicoMeses),
    useObservedHistory:
      typeof raw?.useObservedHistory === 'boolean'
        ? raw.useObservedHistory
        : fallback.useObservedHistory,
  };
}

export function loadPeriodicityConfig(): PreventivePeriodicityConfig {
  if (typeof window === 'undefined') return DEFAULT_PERIODICITY_CONFIG;
  try {
    const raw = window.localStorage.getItem(PERIODICITY_KEY);
    if (!raw) return DEFAULT_PERIODICITY_CONFIG;
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    // Migrate legacy flat config if present
    if (parsed && !parsed.groups && typeof parsed.distribuicaoMeses === 'number') {
      const legacy = parsed as {
        distribuicaoMeses?: number;
        puxadaKm?: number;
        empilhadeirasHoras?: number;
        paleteirasMeses?: number;
      };
      return {
        groups: {
          Distribuição: {
            ...DEFAULT_PERIODICITY_CONFIG.groups.Distribuição,
            legislacaoMeses: legacy.distribuicaoMeses || 6,
            fabricanteMeses: legacy.distribuicaoMeses || 6,
          },
          Puxada: {
            ...DEFAULT_PERIODICITY_CONFIG.groups.Puxada,
            kmPlano: legacy.puxadaKm || 10000,
            fabricanteKm: legacy.puxadaKm || 10000,
          },
          Empilhadeiras: {
            ...DEFAULT_PERIODICITY_CONFIG.groups.Empilhadeiras,
            horasPlano: legacy.empilhadeirasHoras || 500,
            fabricanteHoras: legacy.empilhadeirasHoras || 500,
          },
          Paleteiras: {
            ...DEFAULT_PERIODICITY_CONFIG.groups.Paleteiras,
            legislacaoMeses: legacy.paleteirasMeses || 3,
            fabricanteMeses: legacy.paleteirasMeses || 3,
          },
        },
      };
    }

    const groupsRaw = (parsed?.groups ?? {}) as Partial<
      Record<PreventiveGroupKey, Partial<PreventiveGroupCycleRule>>
    >;

    return {
      groups: {
        Distribuição: sanitizeRule(
          groupsRaw.Distribuição,
          DEFAULT_PERIODICITY_CONFIG.groups.Distribuição
        ),
        Puxada: sanitizeRule(groupsRaw.Puxada, DEFAULT_PERIODICITY_CONFIG.groups.Puxada),
        Empilhadeiras: sanitizeRule(
          groupsRaw.Empilhadeiras,
          DEFAULT_PERIODICITY_CONFIG.groups.Empilhadeiras
        ),
        Paleteiras: sanitizeRule(
          groupsRaw.Paleteiras,
          DEFAULT_PERIODICITY_CONFIG.groups.Paleteiras
        ),
      },
    };
  } catch {
    return DEFAULT_PERIODICITY_CONFIG;
  }
}

export function savePeriodicityConfig(cfg: PreventivePeriodicityConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PERIODICITY_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore quota errors
  }
}

export function classifyVehiclePreventiveGroup(vehicle: Vehicle): PreventiveGroupKey {
  if (vehicle.category === 'Empilhadeira') return 'Empilhadeiras';
  if (
    vehicle.sector === 'Puxada' ||
    vehicle.category === 'Carga Semi-Reboque' ||
    vehicle.category === 'Tração Caminhão Trator'
  ) {
    return 'Puxada';
  }
  return 'Distribuição';
}

export function addMonthsIso(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1 + months, Number(match[3]));
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number | null {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toIso);
  if (!f || !t) return null;
  const fromDate = new Date(Number(f[1]), Number(f[2]) - 1, Number(f[3]));
  const toDate = new Date(Number(t[1]), Number(t[2]) - 1, Number(t[3]));
  return Math.round((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
}

export interface GroupStrictestCycleSummary {
  strictestKm: { value: number; sources: PreventiveCriterionSource[] } | null;
  strictestHoras: { value: number; sources: PreventiveCriterionSource[] } | null;
  strictestMeses: { value: number; sources: PreventiveCriterionSource[] } | null;
  headlineParts: string[];
  headline: string;
  winningSources: PreventiveCriterionSource[];
}

function pickMinimumLimit(
  entries: Array<{ value: number; source: PreventiveCriterionSource }>
): { value: number; sources: PreventiveCriterionSource[] } | null {
  const active = entries.filter((e) => e.value > 0);
  if (active.length === 0) return null;
  const minVal = Math.min(...active.map((e) => e.value));
  const sources = Array.from(
    new Set(active.filter((e) => e.value === minVal).map((e) => e.source))
  );
  return { value: minVal, sources };
}

export function computeGroupStrictestSummary(
  rule: PreventiveGroupCycleRule
): GroupStrictestCycleSummary {
  const strictestKm = pickMinimumLimit([
    { value: rule.kmPlano, source: 'KM' },
    { value: rule.fabricanteKm, source: 'Fabricante' },
    { value: rule.historicoKm, source: 'Histórico' },
  ]);

  const strictestHoras = pickMinimumLimit([
    { value: rule.horasPlano, source: 'Horas' },
    { value: rule.fabricanteHoras, source: 'Fabricante' },
    { value: rule.historicoHoras, source: 'Histórico' },
  ]);

  const strictestMeses = pickMinimumLimit([
    { value: rule.legislacaoMeses, source: 'Legislação' },
    { value: rule.fabricanteMeses, source: 'Fabricante' },
    { value: rule.historicoMeses, source: 'Histórico' },
  ]);

  const headlineParts: string[] = [];
  if (strictestKm) {
    headlineParts.push(`${strictestKm.value.toLocaleString('pt-BR')} km`);
  }
  if (strictestHoras) {
    headlineParts.push(`${strictestHoras.value.toLocaleString('pt-BR')} h`);
  }
  if (strictestMeses) {
    headlineParts.push(
      strictestMeses.value === 1
        ? '1 mês'
        : strictestMeses.value === 3
          ? '3 meses (Trim.)'
          : `${strictestMeses.value} meses`
    );
  }

  const winningSources = Array.from(
    new Set([
      ...(strictestKm?.sources ?? []),
      ...(strictestHoras?.sources ?? []),
      ...(strictestMeses?.sources ?? []),
    ])
  );

  return {
    strictestKm,
    strictestHoras,
    strictestMeses,
    headlineParts,
    headline:
      headlineParts.length > 0 ? headlineParts.join(' ou ') : 'Sem critério definido',
    winningSources,
  };
}

export interface PreventiveCriterionCandidate {
  source: PreventiveCriterionSource;
  dimension: 'km' | 'horas' | 'tempo';
  ruleLabel: string;
  dueLabel: string;
  dueStatus: PreventiveAssetStatus;
  remainingRatio: number;
  nextDueMeter?: number;
  nextDueDate?: string;
}

export interface UnifiedPreventiveAsset {
  id: string;
  plate: string;
  fleetNumber: string;
  group: PreventiveGroupKey;
  assetType: string;
  model: string;
  operationalStatus: 'Ativo' | 'Parado';
  currentMeter: number;
  meterUnit: 'km' | 'h' | 'meses';
  lastRevision?: PreventiveMaintenanceRecord;
  nextDueLabel: string;
  dueStatus: PreventiveAssetStatus;
  strictestSource: PreventiveCriterionSource;
  strictestRuleText: string;
  candidates: PreventiveCriterionCandidate[];
  isPaleteira: boolean;
}

const STATUS_WEIGHT: Record<PreventiveAssetStatus, number> = {
  Vencido: 2,
  Próximo: 1,
  'Em dia': 0,
};

const SOURCE_PRIORITY: Record<PreventiveCriterionSource, number> = {
  Histórico: 5,
  Legislação: 4,
  Fabricante: 3,
  KM: 2,
  Horas: 1,
};

function formatBrDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate;
}

export function evaluatePreventiveAssetStatus(
  asset: {
    id: string;
    plate: string;
    fleetNumber: string;
    group: PreventiveGroupKey;
    assetType: string;
    model: string;
    operationalStatus: 'Ativo' | 'Parado';
    currentMeter: number;
    meterUnit: 'km' | 'h' | 'meses';
    isPaleteira: boolean;
    fallbackLastDate?: string;
  },
  revisions: PreventiveMaintenanceRecord[],
  config: PreventivePeriodicityConfig
): UnifiedPreventiveAsset {
  const todayIso = getLocalIsoDate();
  const rule = config.groups[asset.group];
  const assetRevs = revisions
    .filter(
      (r) => r.assetId === asset.id || r.plate.toUpperCase() === asset.plate.toUpperCase()
    )
    .sort((a, b) => b.revisionDate.localeCompare(a.revisionDate));

  const latest = assetRevs[0];
  const candidates: PreventiveCriterionCandidate[] = [];

  // Observed real history from prior revisions (when >= 2 revisions exist)
  let observedMinMeterDelta = 0;
  let observedMinDaysDelta = 0;
  if (rule.useObservedHistory && assetRevs.length >= 2) {
    for (let i = 0; i < assetRevs.length - 1; i++) {
      const newer = assetRevs[i];
      const older = assetRevs[i + 1];
      if (newer.meterReading > 0 && older.meterReading > 0) {
        const diffMeter = newer.meterReading - older.meterReading;
        if (diffMeter > 0 && (observedMinMeterDelta === 0 || diffMeter < observedMinMeterDelta)) {
          observedMinMeterDelta = diffMeter;
        }
      }
      const diffDays = daysBetweenIso(older.revisionDate, newer.revisionDate);
      if (diffDays && diffDays >= 15 && (observedMinDaysDelta === 0 || diffDays < observedMinDaysDelta)) {
        observedMinDaysDelta = diffDays;
      }
    }
  }

  // Evaluate meter-based criteria (KM) when applicable to vehicle meter unit
  if (asset.meterUnit === 'km') {
    const kmCriteria: Array<{ source: PreventiveCriterionSource; interval: number }> = [
      { source: 'KM', interval: rule.kmPlano },
      { source: 'Fabricante', interval: rule.fabricanteKm },
      { source: 'Histórico', interval: rule.historicoKm },
    ];
    if (observedMinMeterDelta > 0) {
      kmCriteria.push({ source: 'Histórico', interval: observedMinMeterDelta });
    }

    const bestBySource = new Map<PreventiveCriterionSource, number>();
    for (const item of kmCriteria) {
      if (item.interval > 0) {
        const prev = bestBySource.get(item.source);
        if (prev === undefined || item.interval < prev) {
          bestBySource.set(item.source, item.interval);
        }
      }
    }

    bestBySource.forEach((interval, source) => {
      const baseMeter =
        latest && latest.meterReading > 0
          ? latest.meterReading
          : Math.floor(asset.currentMeter / interval) * interval;
      const nextDueMeter = baseMeter + interval;
      const remaining = nextDueMeter - asset.currentMeter;
      const ratio = interval > 0 ? remaining / interval : 1;
      const dueStatus: PreventiveAssetStatus =
        remaining <= 0 ? 'Vencido' : ratio <= 0.15 ? 'Próximo' : 'Em dia';

      candidates.push({
        source,
        dimension: 'km',
        ruleLabel: `${interval.toLocaleString('pt-BR')} km (${source})`,
        dueLabel: `${nextDueMeter.toLocaleString('pt-BR')} km`,
        dueStatus,
        remainingRatio: ratio,
        nextDueMeter,
      });
    });
  }

  // Evaluate meter-based criteria (Horas)
  if (asset.meterUnit === 'h') {
    const horasCriteria: Array<{ source: PreventiveCriterionSource; interval: number }> = [
      { source: 'Horas', interval: rule.horasPlano },
      { source: 'Fabricante', interval: rule.fabricanteHoras },
      { source: 'Histórico', interval: rule.historicoHoras },
    ];
    if (observedMinMeterDelta > 0) {
      horasCriteria.push({ source: 'Histórico', interval: observedMinMeterDelta });
    }

    const bestBySource = new Map<PreventiveCriterionSource, number>();
    for (const item of horasCriteria) {
      if (item.interval > 0) {
        const prev = bestBySource.get(item.source);
        if (prev === undefined || item.interval < prev) {
          bestBySource.set(item.source, item.interval);
        }
      }
    }

    bestBySource.forEach((interval, source) => {
      const baseMeter =
        latest && latest.meterReading > 0
          ? latest.meterReading
          : Math.floor(asset.currentMeter / interval) * interval;
      const nextDueMeter = baseMeter + interval;
      const remaining = nextDueMeter - asset.currentMeter;
      const ratio = interval > 0 ? remaining / interval : 1;
      const dueStatus: PreventiveAssetStatus =
        remaining <= 0 ? 'Vencido' : ratio <= 0.15 ? 'Próximo' : 'Em dia';

      candidates.push({
        source,
        dimension: 'horas',
        ruleLabel: `${interval.toLocaleString('pt-BR')} h (${source})`,
        dueLabel: `${nextDueMeter.toLocaleString('pt-BR')} h`,
        dueStatus,
        remainingRatio: ratio,
        nextDueMeter,
      });
    });
  }

  // Evaluate time-based criteria (Legislação, Fabricante meses, Histórico meses / dias observados)
  const baseDate = latest?.revisionDate || asset.fallbackLastDate || '';
  const timeCriteria: Array<{
    source: PreventiveCriterionSource;
    months: number;
    days?: number;
  }> = [
    { source: 'Legislação', months: rule.legislacaoMeses },
    { source: 'Fabricante', months: rule.fabricanteMeses },
    { source: 'Histórico', months: rule.historicoMeses },
  ];
  if (observedMinDaysDelta > 0) {
    timeCriteria.push({
      source: 'Histórico',
      months: Math.max(1, Math.round(observedMinDaysDelta / 30)),
      days: observedMinDaysDelta,
    });
  }

  const bestTimeBySource = new Map<
    PreventiveCriterionSource,
    { months: number; days: number }
  >();
  for (const item of timeCriteria) {
    const daysEquiv = item.days ?? item.months * 30;
    if (daysEquiv > 0) {
      const prev = bestTimeBySource.get(item.source);
      if (prev === undefined || daysEquiv < prev.days) {
        bestTimeBySource.set(item.source, { months: item.months, days: daysEquiv });
      }
    }
  }

  bestTimeBySource.forEach((timeVal, source) => {
    const isExactDays = timeVal.days > 0 && timeVal.days !== timeVal.months * 30;
    const ruleText = isExactDays
      ? `${timeVal.days} dias (${source})`
      : `${timeVal.months} ${timeVal.months === 1 ? 'mês' : 'meses'} (${source})`;

    if (!baseDate) {
      candidates.push({
        source,
        dimension: 'tempo',
        ruleLabel: ruleText,
        dueLabel: isExactDays ? `A cada ${timeVal.days} dias` : `A cada ${timeVal.months} meses`,
        dueStatus: 'Próximo',
        remainingRatio: 0.15,
      });
      return;
    }

    const nextDueDate = isExactDays
      ? addDaysIso(baseDate, timeVal.days)
      : addMonthsIso(baseDate, timeVal.months);
    const diffDays = daysBetweenIso(todayIso, nextDueDate) ?? 999;
    const totalDays = Math.max(1, timeVal.days);
    const ratio = diffDays / totalDays;
    const dueStatus: PreventiveAssetStatus =
      diffDays < 0 ? 'Vencido' : diffDays <= 30 || ratio <= 0.15 ? 'Próximo' : 'Em dia';

    candidates.push({
      source,
      dimension: 'tempo',
      ruleLabel: ruleText,
      dueLabel: formatBrDateShort(nextDueDate),
      dueStatus,
      remainingRatio: ratio,
      nextDueDate,
    });
  });

  // Fallback if user set all rules to 0
  if (candidates.length === 0) {
    return {
      ...asset,
      lastRevision: latest,
      nextDueLabel: 'Sem regra ativa',
      dueStatus: 'Em dia',
      strictestSource: 'Legislação',
      strictestRuleText: 'Configurar ciclo',
      candidates: [],
    };
  }

  // Pick the MOST RIGOROUS candidate ("o mais rigoroso"):
  // 1) Highest severity status (Vencido > Próximo > Em dia)
  // 2) Lowest remainingRatio (closest to or furthest past deadline)
  // 3) Source priority (Histórico > Legislação > Fabricante > KM > Horas)
  const sorted = [...candidates].sort((a, b) => {
    const statusDiff = STATUS_WEIGHT[b.dueStatus] - STATUS_WEIGHT[a.dueStatus];
    if (statusDiff !== 0) return statusDiff;
    const ratioDiff = a.remainingRatio - b.remainingRatio;
    if (Math.abs(ratioDiff) > 0.005) return ratioDiff;
    return SOURCE_PRIORITY[b.source] - SOURCE_PRIORITY[a.source];
  });

  const strictest = sorted[0];

  return {
    ...asset,
    lastRevision: latest,
    nextDueLabel: strictest.dueLabel,
    dueStatus: strictest.dueStatus,
    strictestSource: strictest.source,
    strictestRuleText: strictest.ruleLabel,
    candidates: sorted,
  };
}
