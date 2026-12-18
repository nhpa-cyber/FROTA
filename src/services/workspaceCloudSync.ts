import {
  AbastecimentoRecord,
  AgendaDemandaConclusaoRecord,
  AgendaDemandaDiariaRecord,
  AgendaEventoRecord,
  FocoClienteRecord,
  InventarioItemRecord,
  LegalizedDocumentRecord,
  LegalizedFolderName,
  ManutencaoSolicitacaoRecord,
  PreventiveMaintenanceRecord,
  PreventivePaleteiraAsset,
  PreventivePeriodicityConfig,
  SocorroEmRotaRecord,
} from '../types/fleet';
import { sanitizeInventarioRecord } from './inventarioStorage';
import type { InteractiveOsRecord } from '../data/manutencaoCorretivaBaseline';
import { NotaPostadaRecord } from '../utils/notasPostadasAlert';
import {
  AGENDA_EVENTOS_ID_PREFIX,
  COMBUSTIVEL_ID_PREFIX,
  DEMANDAS_DIARIAS_ID_PREFIX,
  FOCO_CLIENTE_ID_PREFIX,
  HISTORICO_DIARIO_ID_PREFIX,
  INVENTARIO_ID_PREFIX,
  LegalizedDocFirestoreDoc,
  MANUTENCOES_ID_PREFIX,
  NOTAS_POSTADAS_ID_PREFIX,
  PLANO_PREV_PALETEIRAS_ID_PREFIX,
  PLANO_PREV_REVISOES_ID_PREFIX,
  SOCORRO_ROTA_ID_PREFIX,
  WORKSPACE_CONFIG_ID_PREFIX,
  batchSyncLegalizedDocsInFirestore,
  deleteLegalizedDocInFirestore,
  upsertLegalizedDocInFirestore,
} from './fleetFirestore';
import { SHARED_WORKSPACE_ID } from '../firebase';
import { sanitizeFirestoreId } from '../utils/fleetSpreadsheet';

export const CLOUD_SEED_SENTINEL_ID = 'wscfg-seed-v1';
export const CLOUD_FUEL_SEED_SENTINEL_ID = 'wscfg-fuel-seed-v1';
export const CLOUD_FUEL_DEC_CLEANUP_ID = 'wscfg-fuel-dec-cleanup-v1';
export const CLOUD_PREV_PERIODICITY_ID = 'wscfg-preventive-periodicity';
export const CLOUD_CAMERAS_CONFIG_ID = 'wscfg-cameras';
export const CLOUD_USERS_CONFIG_ID = 'wscfg-users';
export const CLOUD_AGENDA_PREFS_ID = 'wscfg-agenda-prefs';
export const CLOUD_NOTAS_ALIASES_ID = 'wscfg-notas-aliases';
export const CLOUD_MANUTENCAO_CORRETIVA_IMPORT_ID = 'wscfg-manutencao-corretiva-import';
export const CLOUD_MOTOS_GESTAO_ID = 'wscfg-motos-gestao';
export const CLOUD_GESTAO_DOCUMENTOS_ID = 'wscfg-gestao-documentos';

export interface CloudManutencaoCorretivaImport {
  fileName: string;
  importedAtIso: string;
  records: InteractiveOsRecord[];
}

export interface CameraModesState {
  foto: boolean;
  video: boolean;
  aoVivo: boolean;
}

export type OkNokStatus = 'OK' | 'NOK';

export interface CameraTriCheckState {
  foto: OkNokStatus;
  video: OkNokStatus;
  aoVivo: OkNokStatus;
}

export interface CloudCameraConfig {
  statusByVehicle: Record<string, 'online' | 'offline'>;
  countByVehicle: Record<string, number>;
  modesByVehicle?: Record<string, CameraModesState>;
  mediaCheckByVehicle?: Record<string, 'OK' | 'NOK'>;
  triCheckByVehicle?: Record<string, CameraTriCheckState>;
}

export interface CloudUserRecord {
  matricula: string;
  senha: string;
  name: string;
  role: 'usuario' | 'visita';
  isSystemDefault?: boolean;
}

export interface CloudAgendaPrefs {
  soundEnabled: boolean;
  dismissedSigs: string[];
  completedLog: Record<string, string>;
}

function safeParseJson<T>(raw?: string): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function ensurePrefix(rawId: string, prefix: string): string {
  const clean = sanitizeFirestoreId(rawId);
  return clean.startsWith(prefix) ? clean.slice(0, 120) : `${prefix}${clean}`.slice(0, 120);
}

function buildJsonDoc(
  id: string,
  folder: LegalizedFolderName,
  fileName: string,
  payload: unknown,
  opts?: { plate?: string; referenceDate?: string; expiryDate?: string; notes?: string }
): LegalizedDocumentRecord {
  const serialized = JSON.stringify(payload);
  const nowBr = new Date().toLocaleDateString('pt-BR');
  return {
    id: sanitizeFirestoreId(id),
    folder,
    subfolder: '',
    fileName: fileName.slice(0, 200),
    fileType: 'application/json',
    fileSize: serialized.length,
    plate: (opts?.plate ?? '').slice(0, 20).toUpperCase(),
    expiryDate: (opts?.expiryDate ?? '').slice(0, 40),
    referenceDate: (opts?.referenceDate ?? nowBr).slice(0, 40),
    notes: (opts?.notes ?? '').slice(0, 500),
    uploadedAt: nowBr,
    fileDataUrl: serialized,
  };
}

export function socorroToCloudDoc(rec: SocorroEmRotaRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, SOCORRO_ROTA_ID_PREFIX);
  return buildJsonDoc(id, 'SOCORRO EM ROTA', `socorro_${rec.plate || 'frota'}.json`, { ...rec, id }, {
    plate: rec.plate,
    referenceDate: rec.occurredDate,
    notes: `${rec.categoria} · ${rec.defeito} · ${rec.driverName}`,
  });
}

export function parseSocorrosFromCloudDocs(docs: LegalizedDocFirestoreDoc[]): SocorroEmRotaRecord[] {
  const out: SocorroEmRotaRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'SOCORRO EM ROTA') continue;
    const parsed = safeParseJson<SocorroEmRotaRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
}

export function focoClienteToCloudDoc(rec: FocoClienteRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, FOCO_CLIENTE_ID_PREFIX);
  return buildJsonDoc(id, 'FOCO CLIENTE', `foco_cliente_${rec.plate || 'frota'}.json`, { ...rec, id }, {
    plate: rec.plate,
    referenceDate: rec.deliveryDate,
    notes: `${rec.clientName} · ${rec.satisfaction}`,
  });
}

export function parseFocoClienteFromCloudDocs(docs: LegalizedDocFirestoreDoc[]): FocoClienteRecord[] {
  const out: FocoClienteRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'FOCO CLIENTE') continue;
    const parsed = safeParseJson<FocoClienteRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => (b.createdAtIso || b.deliveryDate).localeCompare(a.createdAtIso || a.deliveryDate));
}

export function manutencaoToCloudDoc(rec: ManutencaoSolicitacaoRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, MANUTENCOES_ID_PREFIX);
  return buildJsonDoc(id, 'MANUTENÇÕES', `manutencao_${rec.plate || 'frota'}.json`, { ...rec, id }, {
    plate: rec.plate,
    referenceDate: rec.dataPrevista || rec.createdAtIso.slice(0, 10),
    notes: `${rec.tipo} · ${rec.status} · ${rec.titulo}`,
  });
}

export function parseManutencoesFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): ManutencaoSolicitacaoRecord[] {
  const out: ManutencaoSolicitacaoRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'MANUTENÇÕES') continue;
    const parsed = safeParseJson<ManutencaoSolicitacaoRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export function dailyDemandToCloudDoc(rec: AgendaDemandaDiariaRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, DEMANDAS_DIARIAS_ID_PREFIX);
  return buildJsonDoc(id, 'DEMANDAS DIÁRIAS', `demanda_diaria_${rec.hora}.json`, { ...rec, id }, {
    referenceDate: rec.hora,
    notes: `${rec.categoria} · ${rec.titulo}`,
  });
}

export function parseDailyDemandsFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): AgendaDemandaDiariaRecord[] {
  const out: AgendaDemandaDiariaRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'DEMANDAS DIÁRIAS') continue;
    const parsed = safeParseJson<AgendaDemandaDiariaRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => a.hora.localeCompare(b.hora));
}

export function dailyHistoryCloudId(historyId: string): string {
  return ensurePrefix(historyId.replace(/:/g, '_'), HISTORICO_DIARIO_ID_PREFIX);
}

export function dailyHistoryToCloudDoc(rec: AgendaDemandaConclusaoRecord): LegalizedDocumentRecord {
  const docId = dailyHistoryCloudId(rec.id);
  return buildJsonDoc(docId, 'HISTÓRICO DIÁRIO', `historico_diario_${rec.dateIso}.json`, rec, {
    referenceDate: rec.dateIso,
    notes: `${rec.categoria} · ${rec.titulo}`,
  });
}

export function parseDailyHistoryFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): AgendaDemandaConclusaoRecord[] {
  const out: AgendaDemandaConclusaoRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'HISTÓRICO DIÁRIO') continue;
    const parsed = safeParseJson<AgendaDemandaConclusaoRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => b.completedAtIso.localeCompare(a.completedAtIso));
}

export function agendaEventoToCloudDoc(rec: AgendaEventoRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, AGENDA_EVENTOS_ID_PREFIX);
  return buildJsonDoc(id, 'AGENDA EVENTOS', `agenda_${rec.data}.json`, { ...rec, id }, {
    referenceDate: `${rec.data} ${rec.hora}`,
    notes: `${rec.categoria} · ${rec.titulo}`,
  });
}

export function parseAgendaEventosFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): AgendaEventoRecord[] {
  const out: AgendaEventoRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'AGENDA EVENTOS') continue;
    const parsed = safeParseJson<AgendaEventoRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));
}

export function notaPostadaToCloudDoc(rec: NotaPostadaRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, NOTAS_POSTADAS_ID_PREFIX);
  return buildJsonDoc(id, 'NOTAS POSTADAS', `nota_${rec.tipo}_${rec.numero || 'sn'}.json`, { ...rec, id }, {
    referenceDate: rec.emissao,
    expiryDate: rec.vencimento,
    notes: `${rec.fornecedor} · R$ ${rec.valor}`,
  });
}

export function parseNotasPostadasFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): NotaPostadaRecord[] {
  const out: NotaPostadaRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'NOTAS POSTADAS') continue;
    const parsed = safeParseJson<NotaPostadaRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
}

export function preventiveRevisionToCloudDoc(
  rec: PreventiveMaintenanceRecord
): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, PLANO_PREV_REVISOES_ID_PREFIX);
  return buildJsonDoc(
    id,
    'PLANO PREVENTIVO REVISÕES',
    `revisao_${rec.plate || 'ativo'}.json`,
    { ...rec, id },
    {
      plate: rec.plate,
      referenceDate: rec.revisionDate,
      expiryDate: rec.nextDueDate || '',
      notes: `${rec.group} · ${rec.executor || 'Preventiva'}`,
    }
  );
}

export function parsePreventiveRevisionsFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): PreventiveMaintenanceRecord[] {
  const out: PreventiveMaintenanceRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'PLANO PREVENTIVO REVISÕES') continue;
    const parsed = safeParseJson<PreventiveMaintenanceRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => b.revisionDate.localeCompare(a.revisionDate));
}

export function paleteiraToCloudDoc(rec: PreventivePaleteiraAsset): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, PLANO_PREV_PALETEIRAS_ID_PREFIX);
  return buildJsonDoc(
    id,
    'PLANO PREVENTIVO PALETEIRAS',
    `paleteira_${rec.code}.json`,
    { ...rec, id },
    {
      plate: rec.code,
      referenceDate: rec.lastRevisionDate,
      notes: `${rec.model} · ${rec.sector}`,
    }
  );
}

export function parsePaleteirasFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): PreventivePaleteiraAsset[] {
  const out: PreventivePaleteiraAsset[] = [];
  for (const d of docs) {
    if (d.folder !== 'PLANO PREVENTIVO PALETEIRAS') continue;
    const parsed = safeParseJson<PreventivePaleteiraAsset>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => a.code.localeCompare(b.code, 'pt-BR'));
}

export function combustivelToCloudDoc(rec: AbastecimentoRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, COMBUSTIVEL_ID_PREFIX);
  return buildJsonDoc(
    id,
    'ABASTECIMENTO COMBUSTÍVEL',
    `abastecimento_${rec.plate || 'frota'}_${rec.occurredDate}.json`,
    { ...rec, id },
    {
      plate: rec.plate,
      referenceDate: rec.occurredDate,
      notes: `${rec.unidadeNegocio} · ${rec.litros}L · R$ ${rec.valorLiquido.toFixed(2)}`,
    }
  );
}

export function parseCombustivelFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): AbastecimentoRecord[] {
  const out: AbastecimentoRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'ABASTECIMENTO COMBUSTÍVEL') continue;
    const parsed = safeParseJson<AbastecimentoRecord>(d.fileDataUrl);
    if (parsed && parsed.id) out.push(parsed);
  }
  return out.sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
}

export function inventarioToCloudDoc(rec: InventarioItemRecord): LegalizedDocumentRecord {
  const id = ensurePrefix(rec.id, INVENTARIO_ID_PREFIX);
  return buildJsonDoc(
    id,
    'INVENTÁRIO',
    `inventario_${rec.codigo || id}.json`,
    { ...rec, id },
    {
      plate: rec.codigo || 'ESTOQUE',
      referenceDate: rec.updatedAtIso.slice(0, 10),
      notes: `${rec.categoria} · ${rec.descricao} · Qtd: ${rec.quantidade} ${rec.unidade}`,
    }
  );
}

export function parseInventarioFromCloudDocs(
  docs: LegalizedDocFirestoreDoc[]
): InventarioItemRecord[] {
  const out: InventarioItemRecord[] = [];
  for (const d of docs) {
    if (d.folder !== 'INVENTÁRIO') continue;
    const raw = safeParseJson<unknown>(d.fileDataUrl);
    const parsed = sanitizeInventarioRecord(raw);
    if (parsed) out.push(parsed);
  }
  return out.sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
}

export function configToCloudDoc(
  configId: string,
  payload: unknown,
  notes = ''
): LegalizedDocumentRecord {
  const id = ensurePrefix(configId, WORKSPACE_CONFIG_ID_PREFIX);
  return buildJsonDoc(id, 'WORKSPACE CONFIG', `${id}.json`, payload, { notes });
}

export function parseConfigFromCloudDocs<T>(
  docs: LegalizedDocFirestoreDoc[],
  configId: string
): T | null {
  const docItem = docs.find((d) => d.id === configId);
  return safeParseJson<T>(docItem?.fileDataUrl);
}

export async function saveCloudRecord(
  existingDocs: LegalizedDocFirestoreDoc[],
  record: LegalizedDocumentRecord,
  lastUpdatedDisplay: string,
  skipMeta = false
): Promise<void> {
  await upsertLegalizedDocInFirestore(
    existingDocs,
    record,
    SHARED_WORKSPACE_ID,
    lastUpdatedDisplay,
    skipMeta
  );
}

export async function removeCloudRecord(
  existingDocs: LegalizedDocFirestoreDoc[],
  docId: string,
  lastUpdatedDisplay: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(docId);
  const existing = existingDocs.find((d) => d.id === safeId);
  try {
    await deleteLegalizedDocInFirestore(
      safeId,
      SHARED_WORKSPACE_ID,
      lastUpdatedDisplay,
      existing?.rawFileDataUrl
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    if (!msg.includes('not-found') && !msg.includes('no document')) {
      throw err;
    }
  }
}

export async function batchSaveCloudRecords(
  existingDocs: LegalizedDocFirestoreDoc[],
  records: LegalizedDocumentRecord[],
  lastUpdatedDisplay: string
): Promise<void> {
  if (records.length === 0) return;
  await batchSyncLegalizedDocsInFirestore(
    existingDocs,
    records,
    [],
    SHARED_WORKSPACE_ID,
    lastUpdatedDisplay
  );
}

export async function batchSyncFuelCloudRecords(
  existingDocs: LegalizedDocFirestoreDoc[],
  recordsToSave: AbastecimentoRecord[],
  idsToDelete: string[],
  lastUpdatedDisplay: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  const docsToWrite: LegalizedDocumentRecord[] = recordsToSave.map((rec) =>
    combustivelToCloudDoc(rec)
  );
  if (!existingDocs.some((d) => d.id === CLOUD_FUEL_SEED_SENTINEL_ID)) {
    docsToWrite.push(
      configToCloudDoc(
        CLOUD_FUEL_SEED_SENTINEL_ID,
        { seededAt: new Date().toISOString() },
        'Marcador inicialização combustível'
      )
    );
  }
  await batchSyncLegalizedDocsInFirestore(
    existingDocs,
    docsToWrite,
    idsToDelete,
    SHARED_WORKSPACE_ID,
    lastUpdatedDisplay,
    onProgress
  );
}
