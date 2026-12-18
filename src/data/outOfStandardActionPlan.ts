import {
  DetectedOutOfStandardItem,
  LegalizedDocumentRecord,
  OutOfStandardActionPlan,
  OutOfStandardOrigin,
  OutOfStandardPlanStatus,
  OutOfStandardSeverity,
  StratifiedProblemCriticality,
  Vehicle,
} from '../types/fleet';
import {
  VISUAL_MIME_BY_SCOPE,
  VISUAL_STANDARD_DECKS,
  parseVisualValidation,
} from './visualStandardsSeed';
import { collectStratifiedProblems } from './problemStratification';

export const OUT_OF_STANDARD_ORIGINS: OutOfStandardOrigin[] = [
  '1.2 · Item 2 (Padrões Visuais)',
  '1.2 · Item 3 (Blitz / Check)',
  '1.2 · Item 1 (Equipamentos)',
  'Outro (1.2)',
];

export const OUT_OF_STANDARD_SEVERITIES: OutOfStandardSeverity[] = [
  'Bloqueio Imediato',
  'Grave',
  'Leve/Médio',
];

export const OUT_OF_STANDARD_STATUSES: OutOfStandardPlanStatus[] = [
  'Em aberto',
  'Em andamento',
  'Concluído',
  'Cancelado',
];

const ORIGIN_CODE_TO_LABEL: Record<string, OutOfStandardOrigin> = {
  v: '1.2 · Item 2 (Padrões Visuais)',
  c: '1.2 · Item 3 (Blitz / Check)',
  e: '1.2 · Item 1 (Equipamentos)',
  o: 'Outro (1.2)',
};

const ORIGIN_LABEL_TO_CODE: Record<OutOfStandardOrigin, string> = {
  '1.2 · Item 2 (Padrões Visuais)': 'v',
  '1.2 · Item 3 (Blitz / Check)': 'c',
  '1.2 · Item 1 (Equipamentos)': 'e',
  'Outro (1.2)': 'o',
};

const SEVERITY_CODE_TO_LABEL: Record<string, OutOfStandardSeverity> = {
  b: 'Bloqueio Imediato',
  g: 'Grave',
  l: 'Leve/Médio',
};

const SEVERITY_LABEL_TO_CODE: Record<OutOfStandardSeverity, string> = {
  'Bloqueio Imediato': 'b',
  Grave: 'g',
  'Leve/Médio': 'l',
};

const STATUS_CODE_TO_LABEL: Record<string, OutOfStandardPlanStatus> = {
  a: 'Em aberto',
  e: 'Em andamento',
  c: 'Concluído',
  x: 'Cancelado',
};

const STATUS_LABEL_TO_CODE: Record<OutOfStandardPlanStatus, string> = {
  'Em aberto': 'a',
  'Em andamento': 'e',
  Concluído: 'c',
  Cancelado: 'x',
};

const utf8Encoder = new TextEncoder();

function trimStr(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function fitPlanJsonWithinBytes(
  buildObj: (limits: { it: number; rc: number; ac: number }) => Record<string, unknown>,
  maxBytes = 475
): string {
  let it = 110;
  let rc = 100;
  let ac = 120;
  let json = JSON.stringify(buildObj({ it, rc, ac }));
  while (utf8Encoder.encode(json).length > maxBytes && (it > 24 || rc > 20 || ac > 24)) {
    it = Math.max(24, Math.floor(it * 0.8));
    rc = Math.max(20, Math.floor(rc * 0.8));
    ac = Math.max(24, Math.floor(ac * 0.8));
    json = JSON.stringify(buildObj({ it, rc, ac }));
  }
  return json;
}

export function serializeOutOfStandardPlanNotes(
  plan: Omit<OutOfStandardActionPlan, 'id' | 'plate' | 'dueDate' | 'createdAt' | 'fileName' | 'fileType' | 'fileSize' | 'fileDataUrl'>
): string {
  return fitPlanJsonWithinBytes(({ it, rc, ac }) => {
    const obj: Record<string, string> = {
      o: ORIGIN_LABEL_TO_CODE[plan.origin] ?? 'o',
      s: SEVERITY_LABEL_TO_CODE[plan.severity] ?? 'g',
      st: STATUS_LABEL_TO_CODE[plan.status] ?? 'a',
      it: trimStr(plan.itemOutOfStandard, it),
      rc: trimStr(plan.rootCause, rc),
      ac: trimStr(plan.correctiveAction, ac),
      rp: trimStr(plan.responsible, 36),
    };
    if (plan.completedAt.trim()) {
      obj.ca = trimStr(plan.completedAt, 16);
    }
    if (plan.linkedKey && plan.linkedKey.trim()) {
      obj.lk = trimStr(plan.linkedKey, 48);
    }
    return obj;
  });
}

export function buildOutOfStandardPlanRecord(
  plan: OutOfStandardActionPlan,
  nowDate = new Date().toLocaleDateString('pt-BR')
): LegalizedDocumentRecord {
  const plateClean = plan.plate.trim().toUpperCase() || 'GERAL';
  const safeId =
    plan.id && plan.id.startsWith('pfp-')
      ? plan.id
      : `pfp-${plateClean.replace(/[^A-Z0-9]/g, '').toLowerCase() || 'item'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  return {
    id: safeId,
    folder: 'PLANO FORA DO PADRÃO',
    subfolder: '',
    fileName: trimStr(plan.fileName || `PFP_${plateClean}.txt`, 200),
    fileType: trimStr(plan.fileType || 'text/plain', 120),
    fileSize: Number(plan.fileSize) || 0,
    plate: plateClean.slice(0, 20),
    expiryDate: trimStr(plan.dueDate, 40),
    referenceDate: trimStr(plan.createdAt || nowDate, 40),
    notes: serializeOutOfStandardPlanNotes(plan),
    uploadedAt: nowDate,
    fileDataUrl: plan.fileDataUrl,
  };
}

export function parseOutOfStandardPlans(
  docs: LegalizedDocumentRecord[]
): OutOfStandardActionPlan[] {
  const out: OutOfStandardActionPlan[] = [];
  for (const d of docs) {
    if (d.folder !== 'PLANO FORA DO PADRÃO') continue;
    let parsed: Record<string, unknown> | null = null;
    if (d.notes && d.notes.trim().startsWith('{')) {
      try {
        parsed = JSON.parse(d.notes) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    const origin =
      (parsed && ORIGIN_CODE_TO_LABEL[String(parsed.o ?? '')]) ||
      '1.2 · Item 2 (Padrões Visuais)';
    const severity =
      (parsed && SEVERITY_CODE_TO_LABEL[String(parsed.s ?? '')]) || 'Grave';
    const status =
      (parsed && STATUS_CODE_TO_LABEL[String(parsed.st ?? '')]) || 'Em aberto';

    out.push({
      id: d.id,
      plate: (d.plate || 'GERAL').toUpperCase(),
      origin,
      severity,
      status,
      itemOutOfStandard: parsed
        ? String(parsed.it ?? '')
        : d.notes || 'Item fora do padrão',
      rootCause: parsed ? String(parsed.rc ?? '') : '',
      correctiveAction: parsed ? String(parsed.ac ?? '') : '',
      responsible: parsed ? String(parsed.rp ?? '') : '',
      dueDate: d.expiryDate || '',
      completedAt: parsed ? String(parsed.ca ?? '') : '',
      createdAt: d.referenceDate || d.uploadedAt || '',
      linkedKey: parsed && parsed.lk ? String(parsed.lk) : undefined,
      fileName: d.fileDataUrl ? d.fileName : undefined,
      fileType: d.fileDataUrl ? d.fileType : undefined,
      fileSize: d.fileSize,
      fileDataUrl: d.fileDataUrl,
    });
  }
  return out;
}

function mapCriticalityToSeverity(
  crit: StratifiedProblemCriticality
): OutOfStandardSeverity {
  if (crit === 'IMEDIATA') return 'Bloqueio Imediato';
  if (crit === 'ALTA') return 'Grave';
  return 'Leve/Médio';
}

export interface CollectOutOfStandardParams {
  vehicles: Vehicle[];
  visualStandardDocs: LegalizedDocumentRecord[];
  blitzEntregaDocs: LegalizedDocumentRecord[];
  blitzPuxadaDocs: LegalizedDocumentRecord[];
  blitzEmpilhadeiraDocs: LegalizedDocumentRecord[];
  caminhoesDocs: LegalizedDocumentRecord[];
  puxadaCheckDocs: LegalizedDocumentRecord[];
  plans: OutOfStandardActionPlan[];
}

export function collectDetectedOutOfStandardItems({
  vehicles,
  visualStandardDocs,
  blitzEntregaDocs,
  blitzPuxadaDocs,
  blitzEmpilhadeiraDocs,
  caminhoesDocs,
  puxadaCheckDocs,
  plans,
}: CollectOutOfStandardParams): DetectedOutOfStandardItem[] {
  const byKey = new Map<string, OutOfStandardActionPlan>();
  for (const p of plans) {
    if (p.linkedKey) {
      byKey.set(p.linkedKey, p);
    }
  }

  const findLinkedPlan = (
    key: string,
    plate: string,
    itemName: string
  ): OutOfStandardActionPlan | undefined => {
    const exact = byKey.get(key);
    if (exact) return exact;
    const normPlate = plate.trim().toUpperCase();
    const normItem = itemName.trim().toLowerCase();
    return plans.find(
      (p) =>
        p.plate.trim().toUpperCase() === normPlate &&
        (p.itemOutOfStandard.toLowerCase().includes(normItem) ||
          normItem.includes(p.itemOutOfStandard.toLowerCase()))
    );
  };

  const detected: DetectedOutOfStandardItem[] = [];

  // 1. 1.2 · Item 2 — Padrões Visuais (itens marcados como BLOQUEIO)
  for (const rec of visualStandardDocs) {
    const fallbackScope =
      rec.fileType === VISUAL_MIME_BY_SCOPE.equipamentos ||
      rec.id.startsWith('vp-equip-')
        ? 'equipamentos'
        : 'frota';
    const payload = parseVisualValidation(rec.fileDataUrl, fallbackScope);
    if (!payload) continue;
    const deck = VISUAL_STANDARD_DECKS[payload.scope];
    const plate = (payload.assetLabel || rec.plate || 'GERAL').toUpperCase().trim();

    for (const def of deck.items) {
      const resp = payload.items[def.id];
      if (!resp || resp.status !== 'BLOQUEIO') continue;
      const key = `vis:${rec.id}:${def.id}`.slice(0, 48);
      detected.push({
        key,
        plate,
        sourceLabel: `Padrão Visual (${payload.modalType || deck.shortTitle})`,
        origin: '1.2 · Item 2 (Padrões Visuais)',
        itemName: def.name,
        detail: resp.note?.trim()
          ? `${def.anomaly} — Obs.: ${resp.note.trim()}`
          : def.anomaly,
        severity: 'Bloqueio Imediato',
        date: payload.validatedAt || rec.referenceDate || rec.uploadedAt || '',
        linkedPlan: findLinkedPlan(key, plate, def.name),
      });
    }
  }

  // 2. 1.2 · Item 3 — Blitz e Checks Mensais (itens NOK ativos)
  const checkProblems = collectStratifiedProblems({
    vehicles,
    blitzEntregaDocs,
    blitzPuxadaDocs,
    blitzEmpilhadeiraDocs,
    caminhoesDocs,
    puxadaCheckDocs,
    estratificacaoDocs: [],
    includeHistoricalBase: false,
  });

  for (const prob of checkProblems) {
    if (prob.resolved) continue;
    const key = `chk:${prob.id}`.slice(0, 48);
    detected.push({
      key,
      plate: prob.plate.toUpperCase().trim(),
      sourceLabel: prob.sourceLabel,
      origin: '1.2 · Item 3 (Blitz / Check)',
      itemName: prob.itemName || prob.occurrenceType,
      detail: prob.details || `${prob.category} · ${prob.criticality}`,
      severity: mapCriticalityToSeverity(prob.criticality),
      date: prob.date || '',
      linkedPlan: findLinkedPlan(key, prob.plate, prob.itemName || prob.occurrenceType),
    });
  }

  const severityOrder: Record<OutOfStandardSeverity, number> = {
    'Bloqueio Imediato': 0,
    Grave: 1,
    'Leve/Médio': 2,
  };

  detected.sort((a, b) => {
    const linkedDiff = Number(Boolean(a.linkedPlan)) - Number(Boolean(b.linkedPlan));
    if (linkedDiff !== 0) return linkedDiff;
    return severityOrder[a.severity] - severityOrder[b.severity];
  });

  return detected;
}
