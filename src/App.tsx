/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { BellRing, Lock, X } from 'lucide-react';
import {
  AbastecimentoDraft,
  AbastecimentoRecord,
  AgendaDemandaConclusaoRecord,
  AgendaDemandaDiariaDraft,
  AgendaDemandaDiariaRecord,
  AgendaEventoDraft,
  AgendaEventoRecord,
  ChecklistKey,
  ComplianceCheckRecord,
  CrlvSubfolderName,
  DashboardFilters,
  DocumentStatus,
  DocumentType,
  FocoClienteDraft,
  FocoClienteRecord,
  GestaoDocumentoRow,
  InventarioItemDraft,
  InventarioItemRecord,
  LegalizedDocumentRecord,
  LegalizedFolderName,
  ManutencaoSolicitacaoDraft,
  ManutencaoSolicitacaoRecord,
  ManutencaoSolicitacaoStatus,
  MotoManutencaoDraft,
  MotoManutencaoRecord,
  MotoMotoristaItem,
  MotosWorkspaceData,
  NavSection,
  PlanoAcaoRecord,
  PreventiveMaintenanceRecord,
  PreventivePaleteiraAsset,
  PreventivePeriodicityConfig,
  SocorroEmRotaDraft,
  SocorroEmRotaRecord,
  Vehicle,
  VehicleDocumentRecord,
} from './types/fleet';
import { getChecklistItemsForCategory, resolveVehiclePhoto } from './data/fleetSeed';
import {
  OperationType,
  SHARED_WORKSPACE_ID,
  db,
  handleFirestoreError,
} from './firebase';
import {
  AGENDA_EVENTOS_ID_PREFIX,
  COMBUSTIVEL_ID_PREFIX,
  ComplianceCheckFirestoreDoc,
  DEMANDAS_DIARIAS_ID_PREFIX,
  DocumentFirestoreDoc,
  EvidenceFirestoreDoc,
  FOCO_CLIENTE_ID_PREFIX,
  INVENTARIO_ID_PREFIX,
  LegalizedDocFirestoreDoc,
  MANUTENCOES_ID_PREFIX,
  NOTAS_POSTADAS_ID_PREFIX,
  PLANO_PREV_PALETEIRAS_ID_PREFIX,
  PLANO_PREV_REVISOES_ID_PREFIX,
  SOCORRO_ROTA_ID_PREFIX,
  VehicleFirestoreDoc,
  addComplianceChecksInFirestore,
  addDocumentInFirestore,
  addLegalizedDocInFirestore,
  batchSyncLegalizedDocsInFirestore,
  buildCollectionQuery,
  clearAllFleetInFirestore,
  deleteComplianceCheckInFirestore,
  deleteLegalizedDocInFirestore,
  deleteVehicleBundle,
  importFleetToFirestore,
  loadDefaultFleetToFirestore,
  mapDocToComplianceCheck,
  mapDocToVehicle,
  mapDocToVehicleDocument,
  mapDocToVehicleEvidence,
  reassembleLegalizedDocs,
  saveVehicleBundle,
  saveVehiclePhotoInFirestore,
  setVehicleDocsStatusInFirestore,
  setVehicleLockStatusInFirestore,
  toggleEvidenceFieldInFirestore,
  toggleVehicleStatusInFirestore,
  updateComplianceCheckInFirestore,
  updateDocumentInFirestore,
  updateLegalizedDocInFirestore,
  updateVehicleChecklistInFirestore,
  upsertFleetMeta,
} from './services/fleetFirestore';
import { PauBrasilTreeMark, Sidebar } from './components/Sidebar';
import { HeaderBar } from './components/HeaderBar';
import { OverviewView } from './components/OverviewView';
import { FleetRegistryView } from './components/FleetRegistryView';
import { DocumentsView } from './components/DocumentsView';
import { EvidenceUploadedFilePayload, EvidencesView } from './components/EvidencesView';
import { ChecklistsView } from './components/ChecklistsView';
import { LegalizedDocumentsView } from './components/LegalizedDocumentsView';
import { ProcessGuaranteeView } from './components/ProcessGuaranteeView';
import { SanitaryLaudoView } from './components/SanitaryLaudoView';
import { Bloco1HubView } from './components/Bloco1HubView';
import { Bloco2HubView } from './components/Bloco2HubView';
import { Bloco3HubView } from './components/Bloco3HubView';
import { Bloco4HubView } from './components/Bloco4HubView';
import { FerramentasHubView } from './components/FerramentasHubView';
import { ControleOrcamentoCustosView } from './components/ControleOrcamentoCustosView';
import { PlanoAcaoView } from './components/PlanoAcaoView';
import { NotasPostadasView } from './components/NotasPostadasView';
import { AgendaView } from './components/AgendaView';
import { DailyDemandsView } from './components/DailyDemandsView';
import { ManutencoesView } from './components/ManutencoesView';
import { InventarioView } from './components/InventarioView';
import { GestaoMotosView } from './components/GestaoMotosView';
import { GestaoDocumentosView } from './components/GestaoDocumentosView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  NOTAS_POSTADAS_UPDATED_EVENT,
  NotaPostadaRecord,
  loadSavedNotasPostadas,
  saveNotasPostadasLocal,
  summarizeNotasPostadasDue,
} from './utils/notasPostadasAlert';
import {
  AGENDA_DISMISSED_KEY,
  AGENDA_SOUND_PREF_KEY,
  formatTimeRangeLabel,
  getLocalIsoDate,
  parseEventDateTime,
  playSoftAgendaChime,
  summarizeAgendaAlerts,
} from './utils/agendaAlerts';
import { buildAutoAgendaEventos } from './utils/autoAgendaReminders';
import {
  deleteAgendaEventoInFirestore,
  loadLocalAgendaEventos,
  mapDocToAgendaEvento,
  saveLocalAgendaEventos,
} from './services/agendaFirestore';
import {
  buildTodayDailyVirtualEventos,
  createDailyDemandRecord,
  loadLocalDailyDemands,
  loadLocalDailyHistory,
  saveLocalDailyDemands,
  saveLocalDailyHistory,
} from './services/dailyDemandsStorage';
import {
  createManutencaoRecord,
  loadLocalManutencoes,
  saveLocalManutencoes,
} from './services/manutencoesStorage';
import {
  createInventarioItemRecord,
  loadLocalInventario,
  saveLocalInventario,
} from './services/inventarioStorage';
import {
  computeMotoOverdueAlertCount,
  createMotoManutencaoRecord,
  loadLocalMotosData,
  sanitizeMotosWorkspaceData,
  saveLocalMotosData,
} from './services/motosStorage';
import { mapDocToPlanoAcao } from './services/planosAcaoFirestore';
import {
  ComplianceCheckView,
  INITIAL_COMPLIANCE_CHECKS,
} from './components/ComplianceCheckView';
import { EquipmentStandardsView } from './components/EquipmentStandardsView';
import { PoliticaInventarioView } from './components/PoliticaInventarioView';
import { IcIvPecasView } from './components/IcIvPecasView';
import { VisualStandardsView } from './components/VisualStandardsView';
import { QualitySafetyRequirementsView } from './components/QualitySafetyRequirementsView';
import { ProblemStratificationView } from './components/ProblemStratificationView';
import { QualityIvView } from './components/QualityIvView';
import { RepairIvView } from './components/RepairIvView';
import { DtoView } from './components/DtoView';
import { ManutencoesSistemaFrotaView } from './components/ManutencoesSistemaFrotaView';
import { PastaPPreventivaView } from './components/PastaPPreventivaView';
import { PlanoManutencaoDigitalView } from './components/PlanoManutencaoDigitalView';
import { SocorroEmRotaView } from './components/SocorroEmRotaView';
import { FocoClienteView } from './components/FocoClienteView';
import { AcompanhamentoCombustivelView } from './components/AcompanhamentoCombustivelView';
import { FuelImportMode } from './components/ImportCombustivelModal';
import {
  DEFAULT_SOCORROS_ROTA,
  deleteSocorroRotaInFirestore,
  isSocorroUserEmptied,
  loadLocalSocorrosRota,
  mapDocToSocorroRota,
  markSocorroUserEmptied,
  saveLocalSocorrosRota,
} from './services/socorroRotaFirestore';
import {
  createFocoClienteRecord,
  loadLocalFocoClienteRecords,
  saveLocalFocoClienteRecords,
} from './services/focoClienteStorage';
import {
  DEFAULT_ABASTECIMENTOS,
  createAbastecimentoRecord,
  isCombustivelUserEmptied,
  loadLocalAbastecimentos,
  markCombustivelUserEmptied,
  saveLocalAbastecimentos,
} from './services/combustivelStorage';
import {
  loadPeriodicityConfig,
  loadPreventivePaleteiras,
  loadPreventiveRevisions,
  savePeriodicityConfig,
  savePreventivePaleteiras,
  savePreventiveRevisions,
} from './services/preventiveMaintenanceStorage';
import {
  loadLocalGestaoDocumentos,
  saveLocalGestaoDocumentos,
} from './data/gestaoDocumentosSeed';
import type { InteractiveOsRecord } from './data/manutencaoCorretivaBaseline';
import {
  CLOUD_AGENDA_PREFS_ID,
  CLOUD_CAMERAS_CONFIG_ID,
  CLOUD_FUEL_DEC_CLEANUP_ID,
  CLOUD_FUEL_SEED_SENTINEL_ID,
  CLOUD_GESTAO_DOCUMENTOS_ID,
  CLOUD_MANUTENCAO_CORRETIVA_IMPORT_ID,
  CLOUD_MOTOS_GESTAO_ID,
  CLOUD_NOTAS_ALIASES_ID,
  CLOUD_PREV_PERIODICITY_ID,
  CLOUD_SEED_SENTINEL_ID,
  CLOUD_USERS_CONFIG_ID,
  CameraModesState,
  CameraTriCheckState,
  CloudAgendaPrefs,
  CloudCameraConfig,
  CloudManutencaoCorretivaImport,
  CloudUserRecord,
  agendaEventoToCloudDoc,
  batchSaveCloudRecords,
  batchSyncFuelCloudRecords,
  combustivelToCloudDoc,
  configToCloudDoc,
  dailyDemandToCloudDoc,
  dailyHistoryCloudId,
  dailyHistoryToCloudDoc,
  focoClienteToCloudDoc,
  inventarioToCloudDoc,
  manutencaoToCloudDoc,
  notaPostadaToCloudDoc,
  paleteiraToCloudDoc,
  parseAgendaEventosFromCloudDocs,
  parseCombustivelFromCloudDocs,
  parseConfigFromCloudDocs,
  parseDailyDemandsFromCloudDocs,
  parseDailyHistoryFromCloudDocs,
  parseFocoClienteFromCloudDocs,
  parseInventarioFromCloudDocs,
  parseManutencoesFromCloudDocs,
  parseNotasPostadasFromCloudDocs,
  parsePaleteirasFromCloudDocs,
  parsePreventiveRevisionsFromCloudDocs,
  parseSocorrosFromCloudDocs,
  preventiveRevisionToCloudDoc,
  removeCloudRecord,
  saveCloudRecord,
  socorroToCloudDoc,
} from './services/workspaceCloudSync';
import { sanitizeFirestoreId } from './utils/fleetSpreadsheet';
import { DocumentConformityView } from './components/DocumentConformityView';
import { OutOfStandardActionPlanView } from './components/OutOfStandardActionPlanView';
import { UpdatedAssetChecklistView } from './components/UpdatedAssetChecklistView';
import { WasteOilTireView } from './components/WasteOilTireView';
import { SAFETY_CHECK_SEED_ROWS } from './data/safetyCheckSeed';
import { collectStratifiedProblems } from './data/problemStratification';
import { computeQualityIvAnalysis } from './data/qualityIv';
import { computeRepairIvAnalysis } from './data/repairIv';
import { parseDtoRecords } from './data/dtoChecklist';
import { parseUpdatedAssetCatalog } from './data/updatedAssetChecklist';
import { VehicleModal } from './components/VehicleModal';
import { ImportFleetModal } from './components/ImportFleetModal';
import { LoginScreen } from './components/LoginScreen';
import { UserSettingsModal, RegisteredUser } from './components/UserSettingsModal';
import {
  LockVehiclePayload,
  UnlockVehiclePayload,
  VehicleBlockView,
} from './components/VehicleBlockView';
import {
  ExpiredFleetAlert,
  parseVehicleBlockRecords,
  serializeVehicleBlockNotes,
} from './data/vehicleBlock';

function nowTimestamp(): string {
  const d = new Date();
  const datePart = d.toLocaleDateString('pt-BR');
  const timePart = d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} ${timePart}`;
}

const REGISTERED_USERS_STORAGE_KEY = 'pb_registered_users_v1';
const DEFAULT_MASTER_USER: RegisteredUser = {
  matricula: 'G1009',
  senha: 'Frota01',
  name: 'Gestor Frota',
  role: 'usuario',
  isSystemDefault: true,
};

function loadRegisteredUsers(): RegisteredUser[] {
  try {
    const raw = window.localStorage.getItem(REGISTERED_USERS_STORAGE_KEY);
    if (!raw) return [DEFAULT_MASTER_USER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [DEFAULT_MASTER_USER];
    const valid = parsed.filter(
      (u): u is RegisteredUser =>
        Boolean(u) &&
        typeof u.matricula === 'string' &&
        typeof u.senha === 'string' &&
        (u.role === 'usuario' || u.role === 'visita') &&
        typeof u.name === 'string'
    );
    const withoutMaster = valid.filter(
      (u) => u.matricula.trim().toUpperCase() !== DEFAULT_MASTER_USER.matricula
    );
    return [DEFAULT_MASTER_USER, ...withoutMaster];
  } catch {
    return [DEFAULT_MASTER_USER];
  }
}

const CAMERA_STATUS_STORAGE_KEY = 'pb_camera_system_status_v1';
const CAMERA_COUNT_STORAGE_KEY = 'pb_camera_quantity_by_vehicle_v1';
const CAMERA_MODES_STORAGE_KEY = 'pb_camera_modes_by_vehicle_v1';
const CAMERA_MEDIA_CHECK_STORAGE_KEY = 'pb_camera_media_check_v1';
const CAMERA_TRICHECK_STORAGE_KEY = 'pb_camera_tricheck_v1';
const AGENDA_COMPLETED_LOG_STORAGE_KEY = 'pb_agenda_completed_log_v1';
const NOTAS_ALIAS_STORAGE_PREFIX = 'alias3:';

function loadLocalCameraConfig(): CloudCameraConfig {
  try {
    const rawStatus = window.localStorage.getItem(CAMERA_STATUS_STORAGE_KEY);
    const rawCount = window.localStorage.getItem(CAMERA_COUNT_STORAGE_KEY);
    const rawModes = window.localStorage.getItem(CAMERA_MODES_STORAGE_KEY);
    const rawMediaCheck = window.localStorage.getItem(CAMERA_MEDIA_CHECK_STORAGE_KEY);
    const rawTriCheck = window.localStorage.getItem(CAMERA_TRICHECK_STORAGE_KEY);
    const parsedStatus = rawStatus ? JSON.parse(rawStatus) : {};
    const parsedCount = rawCount ? JSON.parse(rawCount) : {};
    const parsedModes = rawModes ? JSON.parse(rawModes) : {};
    const parsedMediaCheck = rawMediaCheck ? JSON.parse(rawMediaCheck) : {};
    const parsedTriCheck = rawTriCheck ? JSON.parse(rawTriCheck) : {};
    return {
      statusByVehicle:
        parsedStatus && typeof parsedStatus === 'object'
          ? (parsedStatus as Record<string, 'online' | 'offline'>)
          : {},
      countByVehicle:
        parsedCount && typeof parsedCount === 'object'
          ? (parsedCount as Record<string, number>)
          : {},
      modesByVehicle:
        parsedModes && typeof parsedModes === 'object'
          ? (parsedModes as Record<string, CameraModesState>)
          : {},
      mediaCheckByVehicle:
        parsedMediaCheck && typeof parsedMediaCheck === 'object'
          ? (parsedMediaCheck as Record<string, 'OK' | 'NOK'>)
          : {},
      triCheckByVehicle:
        parsedTriCheck && typeof parsedTriCheck === 'object'
          ? (parsedTriCheck as Record<string, CameraTriCheckState>)
          : {},
    };
  } catch {
    return {
      statusByVehicle: {},
      countByVehicle: {},
      modesByVehicle: {},
      mediaCheckByVehicle: {},
      triCheckByVehicle: {},
    };
  }
}

function loadLocalAgendaCompletedLog(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(AGENDA_COMPLETED_LOG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function loadLocalNotasAliases(): Record<string, string> {
  const aliases: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(NOTAS_ALIAS_STORAGE_PREFIX)) {
        const val = window.localStorage.getItem(k);
        if (val) {
          aliases[k.slice(NOTAS_ALIAS_STORAGE_PREFIX.length)] = val;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return aliases;
}

export default function App() {
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [rawVehicles, setRawVehicles] = useState<VehicleFirestoreDoc[]>([]);
  const [documents, setDocuments] = useState<DocumentFirestoreDoc[]>([]);
  const [evidences, setEvidences] = useState<EvidenceFirestoreDoc[]>([]);
  const [legalizedDocs, setLegalizedDocs] = useState<LegalizedDocFirestoreDoc[]>([]);
  const [complianceChecks, setComplianceChecks] = useState<ComplianceCheckFirestoreDoc[]>([]);
  const [planosAcao, setPlanosAcao] = useState<PlanoAcaoRecord[]>([]);
  const [planosAcaoError, setPlanosAcaoError] = useState<string | null>(null);
  const [remotePhotoByVehicleId, setRemotePhotoByVehicleId] = useState<Record<string, string>>({});
  const [lastUpdated, setLastUpdated] = useState<string>(() => nowTimestamp());
  const [firestoreLoaded, setFirestoreLoaded] = useState(false);
  const [complianceSnapshotLoaded, setComplianceSnapshotLoaded] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('bloco-1');
  const [bloco1Group, setBloco1Group] = useState<'1.1' | '1.2' | '1.3' | '1.4' | null>(null);
  const [bloco2Group, setBloco2Group] = useState<'2.1' | '2.2' | '2.3' | '2.4' | '2.5' | null>(null);
  const [bloco3Group, setBloco3Group] = useState<'3.1' | '3.2' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [filters, setFilters] = useState<DashboardFilters>({
    period: '12m',
    company: 'Todas',
    sector: 'Todos',
    category: 'Todos',
    status: 'Todos',
    search: '',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [sessionBaseRole, setSessionBaseRole] = useState<'usuario' | 'visita'>('usuario');
  const [currentUserRole, setCurrentUserRole] = useState<'usuario' | 'visita'>('usuario');
  const [currentUserName, setCurrentUserName] = useState<string>(DEFAULT_MASTER_USER.name);
  const [currentUserMatricula, setCurrentUserMatricula] = useState<string>(
    DEFAULT_MASTER_USER.matricula
  );
  const [localRegisteredUsers, setLocalRegisteredUsers] = useState<RegisteredUser[]>(
    loadRegisteredUsers
  );
  const [readOnlyNotice, setReadOnlyNotice] = useState<string | null>(null);
  const [dismissedDueBanner, setDismissedDueBanner] = useState(false);

  const [legalizedSnapshotLoaded, setLegalizedSnapshotLoaded] = useState(false);
  const [remoteAgendaCollection, setRemoteAgendaCollection] = useState<AgendaEventoRecord[]>([]);
  const [remoteSocorrosCollection, setRemoteSocorrosCollection] = useState<SocorroEmRotaRecord[]>([]);

  const [localAgendaEventos, setLocalAgendaEventos] = useState<AgendaEventoRecord[]>(() =>
    loadLocalAgendaEventos()
  );
  const [localDailyDemands, setLocalDailyDemands] = useState<AgendaDemandaDiariaRecord[]>(() =>
    loadLocalDailyDemands()
  );
  const [localDailyHistory, setLocalDailyHistory] = useState<AgendaDemandaConclusaoRecord[]>(() =>
    loadLocalDailyHistory()
  );
  const [localManutencoes, setLocalManutencoes] = useState<ManutencaoSolicitacaoRecord[]>(() =>
    loadLocalManutencoes()
  );
  const [localInventario, setLocalInventario] = useState<InventarioItemRecord[]>(() =>
    loadLocalInventario()
  );
  const [localMotosData, setLocalMotosData] = useState<MotosWorkspaceData>(() =>
    loadLocalMotosData()
  );
  const [localGestaoDocumentos, setLocalGestaoDocumentos] = useState<GestaoDocumentoRow[]>(() =>
    loadLocalGestaoDocumentos()
  );
  const [localSocorrosRota, setLocalSocorrosRota] = useState<SocorroEmRotaRecord[]>(() =>
    loadLocalSocorrosRota()
  );
  const [localFocoCliente, setLocalFocoCliente] = useState<FocoClienteRecord[]>(() =>
    loadLocalFocoClienteRecords()
  );
  const [localAbastecimentos, setLocalAbastecimentos] = useState<AbastecimentoRecord[]>(() =>
    loadLocalAbastecimentos()
  );
  const [localNotasPostadas, setLocalNotasPostadas] = useState<NotaPostadaRecord[]>(() =>
    loadSavedNotasPostadas()
  );
  const [localNotasAliases, setLocalNotasAliases] = useState<Record<string, string>>(() =>
    loadLocalNotasAliases()
  );
  const [localPreventiveRevisions, setLocalPreventiveRevisions] = useState<
    PreventiveMaintenanceRecord[]
  >(() => loadPreventiveRevisions());
  const [localPreventivePaleteiras, setLocalPreventivePaleteiras] = useState<
    PreventivePaleteiraAsset[]
  >(() => loadPreventivePaleteiras());
  const [localPreventivePeriodicity, setLocalPreventivePeriodicity] =
    useState<PreventivePeriodicityConfig>(() => loadPeriodicityConfig());
  const [localCameraConfig, setLocalCameraConfig] = useState<CloudCameraConfig>(() =>
    loadLocalCameraConfig()
  );
  const [localAgendaCompletedLog, setLocalAgendaCompletedLog] = useState<Record<string, string>>(
    () => loadLocalAgendaCompletedLog()
  );

  const [agendaNowMs, setAgendaNowMs] = useState<number>(() => Date.now());
  const [localAgendaSoundEnabled, setLocalAgendaSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AGENDA_SOUND_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [localDismissedAgendaSigs, setLocalDismissedAgendaSigs] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(AGENDA_DISMISSED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  });

  const metaInitCheckedRef = useRef(false);
  const cloudMigrationStartedRef = useRef(false);
  const fuelCloudMigrationStartedRef = useRef(false);
  const fuelDecCleanupStartedRef = useRef(false);
  const compliance2026SeedStartedRef = useRef(false);
  const legalizedDocsRef = useRef<LegalizedDocFirestoreDoc[]>([]);
  const seenAgendaAlertSigsRef = useRef<Set<string>>(new Set());
  const agendaInitialTickRef = useRef(false);

  if (fatalError) {
    throw fatalError;
  }

  const captureAsyncError = useCallback((err: unknown) => {
    setFatalError(err instanceof Error ? err : new Error(String(err)));
  }, []);

  useEffect(() => {
    legalizedDocsRef.current = legalizedDocs;
  }, [legalizedDocs]);

  useEffect(() => {
    try {
      localStorage.removeItem('pb_platform_theme_v1');
    } catch {
      // ignore storage errors
    }
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
  }, []);

  const cloudSentinelReady = useMemo(
    () => legalizedDocs.some((d) => d.id === CLOUD_SEED_SENTINEL_ID),
    [legalizedDocs]
  );

  const cloudFuelSeedSentinelReady = useMemo(
    () => legalizedDocs.some((d) => d.id === CLOUD_FUEL_SEED_SENTINEL_ID),
    [legalizedDocs]
  );

  const cloudFuelDecCleanupDone = useMemo(
    () => legalizedDocs.some((d) => d.id === CLOUD_FUEL_DEC_CLEANUP_ID),
    [legalizedDocs]
  );

  const cloudSocorrosRota = useMemo(
    () => parseSocorrosFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudFocoCliente = useMemo(
    () => parseFocoClienteFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudAbastecimentos = useMemo(
    () => parseCombustivelFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudManutencoes = useMemo(
    () => parseManutencoesFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudInventario = useMemo(
    () => parseInventarioFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudDailyDemands = useMemo(
    () => parseDailyDemandsFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudDailyHistory = useMemo(
    () => parseDailyHistoryFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudAgendaEventos = useMemo(
    () => parseAgendaEventosFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudNotasPostadas = useMemo(
    () => parseNotasPostadasFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudPreventiveRevisions = useMemo(
    () => parsePreventiveRevisionsFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudPreventivePaleteiras = useMemo(
    () => parsePaleteirasFromCloudDocs(legalizedDocs),
    [legalizedDocs]
  );
  const cloudPreventivePeriodicity = useMemo(
    () =>
      parseConfigFromCloudDocs<PreventivePeriodicityConfig>(
        legalizedDocs,
        CLOUD_PREV_PERIODICITY_ID
      ),
    [legalizedDocs]
  );
  const cloudCameraConfig = useMemo(
    () => parseConfigFromCloudDocs<CloudCameraConfig>(legalizedDocs, CLOUD_CAMERAS_CONFIG_ID),
    [legalizedDocs]
  );
  const cloudUsersConfig = useMemo(
    () => parseConfigFromCloudDocs<CloudUserRecord[]>(legalizedDocs, CLOUD_USERS_CONFIG_ID),
    [legalizedDocs]
  );
  const cloudAgendaPrefs = useMemo(
    () => parseConfigFromCloudDocs<CloudAgendaPrefs>(legalizedDocs, CLOUD_AGENDA_PREFS_ID),
    [legalizedDocs]
  );
  const cloudNotasAliases = useMemo(
    () => parseConfigFromCloudDocs<Record<string, string>>(legalizedDocs, CLOUD_NOTAS_ALIASES_ID),
    [legalizedDocs]
  );
  const cloudManutencaoCorretivaImport = useMemo(
    () =>
      parseConfigFromCloudDocs<CloudManutencaoCorretivaImport>(
        legalizedDocs,
        CLOUD_MANUTENCAO_CORRETIVA_IMPORT_ID
      ),
    [legalizedDocs]
  );
  const cloudMotosData = useMemo(() => {
    const raw = parseConfigFromCloudDocs<MotosWorkspaceData>(
      legalizedDocs,
      CLOUD_MOTOS_GESTAO_ID
    );
    return raw ? sanitizeMotosWorkspaceData(raw) : null;
  }, [legalizedDocs]);
  const cloudGestaoDocumentos = useMemo(
    () => parseConfigFromCloudDocs<GestaoDocumentoRow[]>(legalizedDocs, CLOUD_GESTAO_DOCUMENTOS_ID),
    [legalizedDocs]
  );

  const registeredUsers: RegisteredUser[] = useMemo(() => {
    if (!cloudUsersConfig || !Array.isArray(cloudUsersConfig)) {
      return localRegisteredUsers;
    }
    const valid = cloudUsersConfig.filter(
      (u): u is RegisteredUser =>
        Boolean(u) &&
        typeof u.matricula === 'string' &&
        typeof u.senha === 'string' &&
        (u.role === 'usuario' || u.role === 'visita') &&
        typeof u.name === 'string'
    );
    const withoutMaster = valid.filter(
      (u) => u.matricula.trim().toUpperCase() !== DEFAULT_MASTER_USER.matricula
    );
    return [DEFAULT_MASTER_USER, ...withoutMaster];
  }, [cloudUsersConfig, localRegisteredUsers]);

  const socorrosRota = useMemo(() => {
    const base = cloudSentinelReady ? cloudSocorrosRota : localSocorrosRota;
    if (remoteSocorrosCollection.length === 0) return base;
    const seen = new Set(base.map((s) => s.id));
    const merged = [...base];
    for (const remote of remoteSocorrosCollection) {
      if (!seen.has(remote.id)) {
        seen.add(remote.id);
        merged.push(remote);
      }
    }
    return merged.sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
  }, [cloudSentinelReady, cloudSocorrosRota, localSocorrosRota, remoteSocorrosCollection]);

  const focoClienteRecords = useMemo(
    () => (cloudSentinelReady ? cloudFocoCliente : localFocoCliente),
    [cloudSentinelReady, cloudFocoCliente, localFocoCliente]
  );

  const abastecimentos = useMemo(
    () => (cloudFuelSeedSentinelReady ? cloudAbastecimentos : localAbastecimentos),
    [cloudFuelSeedSentinelReady, cloudAbastecimentos, localAbastecimentos]
  );

  const manutencoes = useMemo(
    () => (cloudSentinelReady ? cloudManutencoes : localManutencoes),
    [cloudSentinelReady, cloudManutencoes, localManutencoes]
  );
  const inventarioItems = useMemo(
    () => (cloudSentinelReady ? cloudInventario : localInventario),
    [cloudSentinelReady, cloudInventario, localInventario]
  );

  const motosData = useMemo(
    () => (cloudSentinelReady && cloudMotosData ? cloudMotosData : localMotosData),
    [cloudSentinelReady, cloudMotosData, localMotosData]
  );

  const gestaoDocumentosRows = useMemo(
    () => (Array.isArray(cloudGestaoDocumentos) ? cloudGestaoDocumentos : localGestaoDocumentos),
    [cloudGestaoDocumentos, localGestaoDocumentos]
  );

  const motosAlertCount = useMemo(
    () => computeMotoOverdueAlertCount(motosData.records),
    [motosData.records]
  );

  const dailyDemands = useMemo(
    () => (cloudSentinelReady ? cloudDailyDemands : localDailyDemands),
    [cloudSentinelReady, cloudDailyDemands, localDailyDemands]
  );

  const dailyHistory = useMemo(
    () => (cloudSentinelReady ? cloudDailyHistory : localDailyHistory),
    [cloudSentinelReady, cloudDailyHistory, localDailyHistory]
  );

  const agendaEventos = useMemo(() => {
    const base = cloudSentinelReady ? cloudAgendaEventos : localAgendaEventos;
    if (remoteAgendaCollection.length === 0) return base;
    const seen = new Set(base.map((a) => a.id));
    const merged = [...base];
    for (const remote of remoteAgendaCollection) {
      if (!seen.has(remote.id)) {
        seen.add(remote.id);
        merged.push(remote);
      }
    }
    return merged.sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));
  }, [cloudSentinelReady, cloudAgendaEventos, localAgendaEventos, remoteAgendaCollection]);

  const notasPostadas = useMemo(
    () => (cloudSentinelReady ? cloudNotasPostadas : localNotasPostadas),
    [cloudSentinelReady, cloudNotasPostadas, localNotasPostadas]
  );

  const notasAliases = useMemo(
    () => cloudNotasAliases ?? localNotasAliases,
    [cloudNotasAliases, localNotasAliases]
  );

  const preventiveRevisions = useMemo(
    () => (cloudSentinelReady ? cloudPreventiveRevisions : localPreventiveRevisions),
    [cloudSentinelReady, cloudPreventiveRevisions, localPreventiveRevisions]
  );

  const preventivePaleteiras = useMemo(
    () => (cloudSentinelReady ? cloudPreventivePaleteiras : localPreventivePaleteiras),
    [cloudSentinelReady, cloudPreventivePaleteiras, localPreventivePaleteiras]
  );

  const preventivePeriodicity = useMemo(
    () => cloudPreventivePeriodicity ?? localPreventivePeriodicity,
    [cloudPreventivePeriodicity, localPreventivePeriodicity]
  );

  const cameraConfig = useMemo(
    () => cloudCameraConfig ?? localCameraConfig,
    [cloudCameraConfig, localCameraConfig]
  );

  const agendaCompletedLog = useMemo(
    () => cloudAgendaPrefs?.completedLog ?? localAgendaCompletedLog,
    [cloudAgendaPrefs, localAgendaCompletedLog]
  );

  const agendaSoundEnabled = useMemo(
    () => cloudAgendaPrefs?.soundEnabled ?? localAgendaSoundEnabled,
    [cloudAgendaPrefs, localAgendaSoundEnabled]
  );

  const dismissedAgendaSigs = useMemo(
    () => cloudAgendaPrefs?.dismissedSigs ?? localDismissedAgendaSigs,
    [cloudAgendaPrefs, localDismissedAgendaSigs]
  );

  const notasDueSummary = useMemo(
    () => summarizeNotasPostadasDue(notasPostadas, new Date(agendaNowMs)),
    [notasPostadas, agendaNowMs]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        REGISTERED_USERS_STORAGE_KEY,
        JSON.stringify(registeredUsers)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [registeredUsers]);

  useEffect(() => {
    saveLocalSocorrosRota(socorrosRota);
  }, [socorrosRota]);

  useEffect(() => {
    saveLocalFocoClienteRecords(focoClienteRecords);
  }, [focoClienteRecords]);

  useEffect(() => {
    saveLocalAbastecimentos(abastecimentos);
  }, [abastecimentos]);

  useEffect(() => {
    saveLocalManutencoes(manutencoes);
  }, [manutencoes]);

  useEffect(() => {
    saveLocalInventario(inventarioItems);
  }, [inventarioItems]);

  useEffect(() => {
    saveLocalMotosData(motosData);
  }, [motosData]);

  useEffect(() => {
    saveLocalGestaoDocumentos(gestaoDocumentosRows);
  }, [gestaoDocumentosRows]);

  useEffect(() => {
    saveLocalDailyDemands(dailyDemands);
  }, [dailyDemands]);

  useEffect(() => {
    saveLocalDailyHistory(dailyHistory);
  }, [dailyHistory]);

  useEffect(() => {
    saveLocalAgendaEventos(agendaEventos);
  }, [agendaEventos]);

  useEffect(() => {
    saveNotasPostadasLocal(notasPostadas);
    window.dispatchEvent(new CustomEvent(NOTAS_POSTADAS_UPDATED_EVENT));
  }, [notasPostadas]);

  useEffect(() => {
    savePreventiveRevisions(preventiveRevisions);
  }, [preventiveRevisions]);

  useEffect(() => {
    savePreventivePaleteiras(preventivePaleteiras);
  }, [preventivePaleteiras]);

  useEffect(() => {
    savePeriodicityConfig(preventivePeriodicity);
  }, [preventivePeriodicity]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CAMERA_STATUS_STORAGE_KEY,
        JSON.stringify(cameraConfig.statusByVehicle)
      );
      window.localStorage.setItem(
        CAMERA_COUNT_STORAGE_KEY,
        JSON.stringify(cameraConfig.countByVehicle)
      );
      window.localStorage.setItem(
        CAMERA_MODES_STORAGE_KEY,
        JSON.stringify(cameraConfig.modesByVehicle ?? {})
      );
      window.localStorage.setItem(
        CAMERA_MEDIA_CHECK_STORAGE_KEY,
        JSON.stringify(cameraConfig.mediaCheckByVehicle ?? {})
      );
      window.localStorage.setItem(
        CAMERA_TRICHECK_STORAGE_KEY,
        JSON.stringify(cameraConfig.triCheckByVehicle ?? {})
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cameraConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        AGENDA_COMPLETED_LOG_STORAGE_KEY,
        JSON.stringify(agendaCompletedLog)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [agendaCompletedLog]);

  useEffect(() => {
    if (!readOnlyNotice) return;
    const timer = window.setTimeout(() => setReadOnlyNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [readOnlyNotice]);

  useEffect(() => {
    const tickClock = () => setAgendaNowMs(Date.now());
    const intervalId = window.setInterval(tickClock, 15000);
    window.addEventListener('visibilitychange', tickClock);
    window.addEventListener('focus', tickClock);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('visibilitychange', tickClock);
      window.removeEventListener('focus', tickClock);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(AGENDA_SOUND_PREF_KEY, String(agendaSoundEnabled));
    } catch {
      // Ignore storage error
    }
  }, [agendaSoundEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        AGENDA_DISMISSED_KEY,
        JSON.stringify(dismissedAgendaSigs.slice(-60))
      );
    } catch {
      // Ignore storage error
    }
  }, [dismissedAgendaSigs]);

  const guardWrite = useCallback((): boolean => {
    if (currentUserRole === 'visita') {
      setReadOnlyNotice('Modo Visita: somente leitura. Alterações não são permitidas.');
      return false;
    }
    return true;
  }, [currentUserRole]);

  useEffect(() => {
    let active = true;

    let vehiclesReady = false;
    let docsReady = false;
    let evsReady = false;
    let photosReady = false;
    let legalizedReady = false;
    let complianceReady = false;
    let coreTimeoutId: number | null = null;

    const unlockUi = () => {
      if (active) {
        setFirestoreLoaded(true);
      }
    };

    const hardFallbackTimeoutId = window.setTimeout(unlockUi, 4500);

    const checkAllLoaded = async () => {
      if (!active) return;

      if (vehiclesReady && docsReady && evsReady && complianceReady && coreTimeoutId === null) {
        coreTimeoutId = window.setTimeout(unlockUi, 1200);
      }

      if (
        !vehiclesReady ||
        !docsReady ||
        !evsReady ||
        !photosReady ||
        !legalizedReady ||
        !complianceReady
      ) {
        return;
      }
      window.clearTimeout(hardFallbackTimeoutId);
      if (coreTimeoutId !== null) {
        window.clearTimeout(coreTimeoutId);
      }
      setFirestoreLoaded(true);

      if (metaInitCheckedRef.current) return;
      metaInitCheckedRef.current = true;

      try {
        const metaSnap = await getDoc(doc(db, 'fleetMeta', SHARED_WORKSPACE_ID));
        if (!active) return;
        if (!metaSnap.exists()) {
          await upsertFleetMeta(SHARED_WORKSPACE_ID, nowTimestamp(), true);
        }
      } catch (err) {
        if (active) {
          captureAsyncError(err);
        }
      }
    };

    const handleListenerError = (
      error: unknown,
      operationType: OperationType,
      path: string
    ) => {
      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrapped) {
        if (active) {
          captureAsyncError(wrapped);
        }
      }
    };

    const unsubVehicles = onSnapshot(
      buildCollectionQuery('vehicles'),
      (snapshot) => {
        if (!active) return;
        try {
          const list = snapshot.docs.map((d) =>
            mapDocToVehicle(d.data() as Record<string, unknown>)
          );
          list.sort((a, b) => String(a.plate ?? '').localeCompare(String(b.plate ?? '')));
          setRawVehicles(list);
        } catch (err) {
          console.error('Erro ao processar veículos:', err);
        } finally {
          vehiclesReady = true;
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'vehicles')
    );

    const unsubDocs = onSnapshot(
      buildCollectionQuery('documents'),
      (snapshot) => {
        if (!active) return;
        try {
          const list = snapshot.docs.map((d) =>
            mapDocToVehicleDocument(d.data() as Record<string, unknown>)
          );
          setDocuments(list);
        } catch (err) {
          console.error('Erro ao processar documentos:', err);
        } finally {
          docsReady = true;
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'documents')
    );

    const unsubEvs = onSnapshot(
      buildCollectionQuery('evidences'),
      (snapshot) => {
        if (!active) return;
        try {
          const list = snapshot.docs.map((d) =>
            mapDocToVehicleEvidence(d.data() as Record<string, unknown>)
          );
          setEvidences(list);
        } catch (err) {
          console.error('Erro ao processar evidências:', err);
        } finally {
          evsReady = true;
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'evidences')
    );

    const unsubPhotos = onSnapshot(
      buildCollectionQuery('vehiclePhotos'),
      (snapshot) => {
        if (!active) return;
        try {
          const nextMap: Record<string, string> = {};
          snapshot.docs.forEach((docSnap) => {
            const data = docSnap.data() as { vehicleId?: string; dataUrl?: string };
            if (typeof data?.dataUrl === 'string' && data.dataUrl) {
              nextMap[data.vehicleId || docSnap.id] = data.dataUrl;
            }
          });
          setRemotePhotoByVehicleId(nextMap);
        } catch (err) {
          console.error('Erro ao processar fotos da frota:', err);
        } finally {
          photosReady = true;
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'vehiclePhotos')
    );

    const unsubLegalized = onSnapshot(
      buildCollectionQuery('legalizedDocs'),
      (snapshot) => {
        if (!active) return;
        try {
          const list = reassembleLegalizedDocs(
            snapshot.docs.map((d) => d.data() as Record<string, unknown>)
          );
          setLegalizedDocs(list);
          setLegalizedSnapshotLoaded(true);
        } catch (err) {
          console.error('Erro ao processar documentos legalizados:', err);
        } finally {
          legalizedReady = true;
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'legalizedDocs')
    );

    const unsubCompliance = onSnapshot(
      buildCollectionQuery('complianceChecks'),
      (snapshot) => {
        if (!active) return;
        try {
          const list = snapshot.docs.map((d) =>
            mapDocToComplianceCheck(d.data() as Record<string, unknown>)
          );
          list.sort((a, b) => String(a.plate ?? '').localeCompare(String(b.plate ?? '')));
          setComplianceChecks(list);
        } catch (err) {
          console.error('Erro ao processar check de conformidade:', err);
        } finally {
          complianceReady = true;
          setComplianceSnapshotLoaded(true);
          void checkAllLoaded();
        }
      },
      (error) => handleListenerError(error, OperationType.LIST, 'complianceChecks')
    );

    const unsubMeta = onSnapshot(
      doc(db, 'fleetMeta', SHARED_WORKSPACE_ID),
      (snapshot) => {
        if (!active || !snapshot.exists()) return;
        const data = snapshot.data() as { lastUpdatedDisplay?: string };
        if (data?.lastUpdatedDisplay) {
          setLastUpdated(data.lastUpdatedDisplay);
        }
      },
      (error) =>
        handleListenerError(
          error,
          OperationType.GET,
          `fleetMeta/${SHARED_WORKSPACE_ID}`
        )
    );

    const unsubPlanosAcao = onSnapshot(
      buildCollectionQuery('planos_acao'),
      (snapshot) => {
        if (!active) return;
        const list = snapshot.docs.map((d) =>
          mapDocToPlanoAcao(d.data() as Record<string, unknown>)
        );
        list.sort((a, b) =>
          (b.createdAtIso ?? b.dataInicio).localeCompare(a.createdAtIso ?? a.dataInicio)
        );
        setPlanosAcao(list);
        setPlanosAcaoError(null);
      },
      (error) => {
        if (!active) return;
        const msg = error instanceof Error ? error.message : String(error);
        setPlanosAcaoError(
          msg.toLowerCase().includes('permission')
            ? 'Permissão pendente no Firestore para a coleção "planos_acao". Publique as regras atualizadas em firestore.rules para salvar e listar planos.'
            : `Não foi possível carregar os planos de ação: ${msg}`
        );
      }
    );

    const unsubAgendaEventos = onSnapshot(
      buildCollectionQuery('agenda_eventos'),
      (snapshot) => {
        if (!active) return;
        const list = snapshot.docs.map((d) =>
          mapDocToAgendaEvento(d.data() as Record<string, unknown>)
        );
        list.sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));
        setRemoteAgendaCollection(list);
      },
      () => {
        // Sincronização principal já ativa em legalizedDocs
      }
    );

    const unsubSocorrosRota = onSnapshot(
      buildCollectionQuery('socorros_rota'),
      (snapshot) => {
        if (!active) return;
        const list = snapshot.docs.map((d) =>
          mapDocToSocorroRota(d.data() as Record<string, unknown>)
        );
        list.sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
        setRemoteSocorrosCollection(list);
      },
      () => {
        // Sincronização principal já ativa em legalizedDocs
      }
    );

    return () => {
      active = false;
      window.clearTimeout(hardFallbackTimeoutId);
      if (coreTimeoutId !== null) {
        window.clearTimeout(coreTimeoutId);
      }
      unsubVehicles();
      unsubDocs();
      unsubEvs();
      unsubPhotos();
      unsubLegalized();
      unsubCompliance();
      unsubMeta();
      unsubPlanosAcao();
      unsubAgendaEventos();
      unsubSocorrosRota();
    };
  }, [captureAsyncError]);

  useEffect(() => {
    if (!legalizedSnapshotLoaded || cloudSentinelReady || cloudMigrationStartedRef.current) {
      return;
    }
    cloudMigrationStartedRef.current = true;

    const currentCloudIds = new Set(legalizedDocsRef.current.map((d) => d.id));
    const docsToUpload: LegalizedDocumentRecord[] = [];
    const queueDoc = (docItem: LegalizedDocumentRecord) => {
      if (!currentCloudIds.has(docItem.id)) {
        currentCloudIds.add(docItem.id);
        docsToUpload.push(docItem);
      }
    };

    const existingSocorros = parseSocorrosFromCloudDocs(legalizedDocsRef.current);
    const localSocorros = loadLocalSocorrosRota();
    const socorrosToMigrate =
      existingSocorros.length > 0
        ? []
        : localSocorros.length > 0
          ? localSocorros
          : isSocorroUserEmptied()
            ? []
            : DEFAULT_SOCORROS_ROTA;
    for (const s of socorrosToMigrate) {
      queueDoc(socorroToCloudDoc(s));
    }

    for (const fc of loadLocalFocoClienteRecords()) {
      queueDoc(focoClienteToCloudDoc(fc));
    }
    for (const m of loadLocalManutencoes()) {
      queueDoc(manutencaoToCloudDoc(m));
    }
    for (const inv of loadLocalInventario()) {
      queueDoc(inventarioToCloudDoc(inv));
    }
    for (const dd of loadLocalDailyDemands()) {
      queueDoc(dailyDemandToCloudDoc(dd));
    }
    for (const dh of loadLocalDailyHistory()) {
      queueDoc(dailyHistoryToCloudDoc(dh));
    }
    for (const ag of loadLocalAgendaEventos()) {
      queueDoc(agendaEventoToCloudDoc(ag));
    }
    for (const np of loadSavedNotasPostadas()) {
      queueDoc(notaPostadaToCloudDoc(np));
    }
    for (const rev of loadPreventiveRevisions()) {
      queueDoc(preventiveRevisionToCloudDoc(rev));
    }
    for (const plt of loadPreventivePaleteiras()) {
      queueDoc(paleteiraToCloudDoc(plt));
    }

    queueDoc(
      configToCloudDoc(
        CLOUD_PREV_PERIODICITY_ID,
        loadPeriodicityConfig(),
        'Periodicidade Plano Preventivo 2.2.3.4.5'
      )
    );
    queueDoc(
      configToCloudDoc(CLOUD_CAMERAS_CONFIG_ID, loadLocalCameraConfig(), 'Câmeras da frota')
    );
    queueDoc(
      configToCloudDoc(CLOUD_USERS_CONFIG_ID, loadRegisteredUsers(), 'Usuários cadastrados')
    );
    queueDoc(
      configToCloudDoc(
        CLOUD_AGENDA_PREFS_ID,
        {
          soundEnabled: localAgendaSoundEnabled,
          dismissedSigs: localDismissedAgendaSigs,
          completedLog: loadLocalAgendaCompletedLog(),
        } satisfies CloudAgendaPrefs,
        'Preferências e histórico da Agenda'
      )
    );
    queueDoc(
      configToCloudDoc(
        CLOUD_NOTAS_ALIASES_ID,
        loadLocalNotasAliases(),
        'Apelidos de fornecedores (Notas Postadas)'
      )
    );
    queueDoc(
      configToCloudDoc(
        CLOUD_MOTOS_GESTAO_ID,
        loadLocalMotosData(),
        'Gestão de Manutenção das Motos RN'
      )
    );
    queueDoc(
      configToCloudDoc(
        CLOUD_GESTAO_DOCUMENTOS_ID,
        loadLocalGestaoDocumentos(),
        'Gestão de Documentos da Frota'
      )
    );
    queueDoc(
      configToCloudDoc(
        CLOUD_SEED_SENTINEL_ID,
        { migratedAtIso: new Date().toISOString(), version: 1 },
        'Workspace Cloud Sync v1'
      )
    );

    const ts = nowTimestamp();
    setLastUpdated(ts);
    void batchSaveCloudRecords(legalizedDocsRef.current, docsToUpload, ts).catch(captureAsyncError);
  }, [
    legalizedSnapshotLoaded,
    cloudSentinelReady,
    localAgendaSoundEnabled,
    localDismissedAgendaSigs,
    captureAsyncError,
  ]);

  useEffect(() => {
    if (
      !complianceSnapshotLoaded ||
      currentUserRole !== 'usuario' ||
      compliance2026SeedStartedRef.current
    ) {
      return;
    }
    const seedFlagKey = 'pb_compliance_2026_jan_dez_v1';
    try {
      if (window.localStorage.getItem(seedFlagKey) === '1') {
        compliance2026SeedStartedRef.current = true;
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    compliance2026SeedStartedRef.current = true;
    const existingKeys = new Set(
      complianceChecks.map(
        (r) => `${r.month}::${String(r.plate ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase()}`
      )
    );
    const missing = INITIAL_COMPLIANCE_CHECKS.filter(
      (item) =>
        !existingKeys.has(
          `${item.month}::${item.plate.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`
        )
    );

    if (missing.length === 0) {
      try {
        window.localStorage.setItem(seedFlagKey, '1');
      } catch {
        // Ignore storage access errors
      }
      return;
    }

    const ts = nowTimestamp();
    setLastUpdated(ts);
    void addComplianceChecksInFirestore(missing, SHARED_WORKSPACE_ID, ts)
      .then(() => {
        try {
          window.localStorage.setItem(seedFlagKey, '1');
        } catch {
          // Ignore storage access errors
        }
      })
      .catch((err) => {
        compliance2026SeedStartedRef.current = false;
        captureAsyncError(err);
      });
  }, [complianceSnapshotLoaded, currentUserRole, complianceChecks, captureAsyncError]);

  useEffect(() => {
    if (
      !legalizedSnapshotLoaded ||
      cloudFuelSeedSentinelReady ||
      fuelCloudMigrationStartedRef.current
    ) {
      return;
    }
    fuelCloudMigrationStartedRef.current = true;

    const currentCloudIds = new Set(legalizedDocsRef.current.map((d) => d.id));
    const existingFuel = parseCombustivelFromCloudDocs(legalizedDocsRef.current);
    const localFuel = loadLocalAbastecimentos();
    const fuelToMigrate =
      existingFuel.length > 0
        ? []
        : localFuel.length > 0
          ? localFuel
          : isCombustivelUserEmptied()
            ? []
            : DEFAULT_ABASTECIMENTOS;

    const docsToUpload: LegalizedDocumentRecord[] = [];
    for (const rec of fuelToMigrate) {
      const cloudDoc = combustivelToCloudDoc(rec);
      if (!currentCloudIds.has(cloudDoc.id)) {
        currentCloudIds.add(cloudDoc.id);
        docsToUpload.push(cloudDoc);
      }
    }
    docsToUpload.push(
      configToCloudDoc(
        CLOUD_FUEL_SEED_SENTINEL_ID,
        { migratedAtIso: new Date().toISOString(), version: 1 },
        'Combustível Cloud Sync v1'
      )
    );

    const ts = nowTimestamp();
    setLastUpdated(ts);
    void batchSaveCloudRecords(legalizedDocsRef.current, docsToUpload, ts).catch(captureAsyncError);
  }, [legalizedSnapshotLoaded, cloudFuelSeedSentinelReady, captureAsyncError]);

  useEffect(() => {
    if (
      !legalizedSnapshotLoaded ||
      cloudFuelDecCleanupDone ||
      fuelDecCleanupStartedRef.current
    ) {
      return;
    }
    fuelDecCleanupStartedRef.current = true;

    const currentCloudFuel = parseCombustivelFromCloudDocs(legalizedDocsRef.current);
    const decRecords = currentCloudFuel.filter((r) => r.occurredDate.startsWith('2026-12'));
    const decDocIds = new Set<string>();
    for (const r of decRecords) {
      const cleanId = sanitizeFirestoreId(r.id);
      decDocIds.add(
        cleanId.startsWith(COMBUSTIVEL_ID_PREFIX)
          ? cleanId
          : `${COMBUSTIVEL_ID_PREFIX}${cleanId}`.slice(0, 120)
      );
    }
    for (const d of legalizedDocsRef.current) {
      if (d.folder === 'ABASTECIMENTO COMBUSTÍVEL' && d.referenceDate?.startsWith('2026-12')) {
        decDocIds.add(d.id);
      }
    }

    const localFuel = loadLocalAbastecimentos();
    const cleanedLocal = localFuel.filter((r) => !r.occurredDate.startsWith('2026-12'));
    if (cleanedLocal.length !== localFuel.length) {
      setLocalAbastecimentos(cleanedLocal);
      saveLocalAbastecimentos(cleanedLocal);
    }

    const sentinelDoc = configToCloudDoc(
      CLOUD_FUEL_DEC_CLEANUP_ID,
      { cleanedAtIso: new Date().toISOString(), deletedCount: decDocIds.size },
      'Limpeza automática de registros inexistentes de Dezembro/2026'
    );

    const ts = nowTimestamp();
    if (decDocIds.size > 0) {
      setLastUpdated(ts);
    }
    void batchSyncLegalizedDocsInFirestore(
      legalizedDocsRef.current,
      [sentinelDoc],
      Array.from(decDocIds),
      SHARED_WORKSPACE_ID,
      ts
    ).catch(captureAsyncError);
  }, [legalizedSnapshotLoaded, cloudFuelDecCleanupDone, captureAsyncError]);

  const legalized111Docs = useMemo(
    () =>
      legalizedDocs.filter(
        (d) =>
          d.folder !== 'LAUDO DE VIGILÂNCIA SANITÁRIA' &&
          d.folder !== 'PADRÕES DE EQUIPAMENTOS' &&
          d.folder !== 'PADRÕES VISUAIS' &&
          d.folder !== 'CHECK DE SEGURANÇA' &&
          d.folder !== 'BLITZ DE ENTREGA' &&
          d.folder !== 'BLITZ DE PUXADA' &&
          d.folder !== 'BLITZ EMPILHADEIRA' &&
          d.folder !== 'CAMINHÕES' &&
          d.folder !== 'PUXADA' &&
          d.folder !== 'MELHORIA PROGRESSIVA' &&
          d.folder !== 'ESTRATIFICAÇÃO PROBLEMAS' &&
          d.folder !== 'DTO' &&
          d.folder !== 'POLÍTICA DE PEÇAS E REPOSIÇÕES' &&
          d.folder !== 'IC IV PEÇAS' &&
          d.folder !== 'PADRÃO MANUTENÇÃO CORRETIVA' &&
          d.folder !== 'PADRÃO MANUTENÇÃO PREVENTIVA' &&
          d.folder !== 'PADRÃO SOCORRO EM ROTA' &&
          d.folder !== 'BLOQUEIO DOCUMENTAL' &&
          d.folder !== 'CONFORMIDADE DOCUMENTAL' &&
          d.folder !== 'PLANO FORA DO PADRÃO' &&
          d.folder !== 'CHECKLIST ATIVOS' &&
          d.folder !== 'SOCORRO EM ROTA' &&
          d.folder !== 'FOCO CLIENTE' &&
          d.folder !== 'MANUTENÇÕES' &&
          d.folder !== 'DEMANDAS DIÁRIAS' &&
          d.folder !== 'HISTÓRICO DIÁRIO' &&
          d.folder !== 'AGENDA EVENTOS' &&
          d.folder !== 'NOTAS POSTADAS' &&
          d.folder !== 'PLANO PREVENTIVO REVISÕES' &&
          d.folder !== 'PLANO PREVENTIVO PALETEIRAS' &&
          d.folder !== 'ABASTECIMENTO COMBUSTÍVEL' &&
          d.folder !== 'INVENTÁRIO' &&
          d.folder !== 'WORKSPACE CONFIG'
      ),
    [legalizedDocs]
  );

  const bloqueioDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'BLOQUEIO DOCUMENTAL'),
    [legalizedDocs]
  );

  const conformidadeDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'CONFORMIDADE DOCUMENTAL'),
    [legalizedDocs]
  );

  const planoForaPadraoDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PLANO FORA DO PADRÃO'),
    [legalizedDocs]
  );

  const parsedBlockRecords = useMemo(
    () => parseVehicleBlockRecords(bloqueioDocs),
    [bloqueioDocs]
  );

  const sanitaryLaudoDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'LAUDO DE VIGILÂNCIA SANITÁRIA'),
    [legalizedDocs]
  );

  const equipmentStandardDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PADRÕES DE EQUIPAMENTOS'),
    [legalizedDocs]
  );

  const visualStandardDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PADRÕES VISUAIS'),
    [legalizedDocs]
  );

  const safetyCheckDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'CHECK DE SEGURANÇA'),
    [legalizedDocs]
  );

  const blitzEntregaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'BLITZ DE ENTREGA'),
    [legalizedDocs]
  );

  const blitzPuxadaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'BLITZ DE PUXADA'),
    [legalizedDocs]
  );

  const blitzEmpilhadeiraDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'BLITZ EMPILHADEIRA'),
    [legalizedDocs]
  );

  const caminhoesDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'CAMINHÕES'),
    [legalizedDocs]
  );

  const puxadaCheckDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PUXADA'),
    [legalizedDocs]
  );

  const melhoriaProgressivaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'MELHORIA PROGRESSIVA'),
    [legalizedDocs]
  );

  const estratificacaoDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'ESTRATIFICAÇÃO PROBLEMAS'),
    [legalizedDocs]
  );

  const checklistAtivosDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'CHECKLIST ATIVOS'),
    [legalizedDocs]
  );

  const updatedAssetChecklistCount = useMemo(
    () =>
      parseUpdatedAssetCatalog(checklistAtivosDocs).filter((item) => item.active !== false)
        .length,
    [checklistAtivosDocs]
  );

  const dtoDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'DTO'),
    [legalizedDocs]
  );

  const politicaPecasDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'POLÍTICA DE PEÇAS E REPOSIÇÕES'),
    [legalizedDocs]
  );

  const icIvPecasDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'IC IV PEÇAS'),
    [legalizedDocs]
  );

  const padraoManutencaoCorretivaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PADRÃO MANUTENÇÃO CORRETIVA'),
    [legalizedDocs]
  );

  const padraoManutencaoPreventivaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PADRÃO MANUTENÇÃO PREVENTIVA'),
    [legalizedDocs]
  );

  const padraoSocorroRotaDocs = useMemo(
    () => legalizedDocs.filter((d) => d.folder === 'PADRÃO SOCORRO EM ROTA'),
    [legalizedDocs]
  );

  const dtoCount = useMemo(() => parseDtoRecords(dtoDocs).length, [dtoDocs]);

  const vehicles: VehicleFirestoreDoc[] = useMemo(() => {
    return rawVehicles.map((v) => {
      const customPhoto = remotePhotoByVehicleId[v.id];
      return {
        ...v,
        photoUrl: resolveVehiclePhoto(v.plate, v.category, customPhoto || v.photoUrl),
      };
    });
  }, [rawVehicles, remotePhotoByVehicleId]);

  const problemStratificationCount = useMemo(
    () =>
      collectStratifiedProblems({
        vehicles,
        blitzEntregaDocs,
        blitzPuxadaDocs,
        blitzEmpilhadeiraDocs,
        caminhoesDocs,
        puxadaCheckDocs,
        estratificacaoDocs,
        includeHistoricalBase: true,
      }).length,
    [
      vehicles,
      blitzEntregaDocs,
      blitzPuxadaDocs,
      blitzEmpilhadeiraDocs,
      caminhoesDocs,
      puxadaCheckDocs,
      estratificacaoDocs,
    ]
  );

  const qualityIvPct = useMemo(
    () =>
      computeQualityIvAnalysis({
        vehicles,
        complianceChecks,
        safetyCheckDocs,
        visualStandardDocs,
        blitzEntregaDocs,
        blitzPuxadaDocs,
        blitzEmpilhadeiraDocs,
        caminhoesDocs,
        puxadaCheckDocs,
        estratificacaoDocs,
      }).ivScorePct,
    [
      vehicles,
      complianceChecks,
      safetyCheckDocs,
      visualStandardDocs,
      blitzEntregaDocs,
      blitzPuxadaDocs,
      blitzEmpilhadeiraDocs,
      caminhoesDocs,
      puxadaCheckDocs,
      estratificacaoDocs,
    ]
  );

  const repairIvPct = useMemo(
    () =>
      computeRepairIvAnalysis({
        vehicles,
        blitzEntregaDocs,
        blitzPuxadaDocs,
        blitzEmpilhadeiraDocs,
        caminhoesDocs,
        puxadaCheckDocs,
        estratificacaoDocs,
      }).ivReparoPct,
    [
      vehicles,
      blitzEntregaDocs,
      blitzPuxadaDocs,
      blitzEmpilhadeiraDocs,
      caminhoesDocs,
      puxadaCheckDocs,
      estratificacaoDocs,
    ]
  );

  useEffect(() => {
    if (vehicles.length === 0) {
      if (selectedVehicleId !== '') setSelectedVehicleId('');
      return;
    }
    const stillExists = vehicles.some((v) => v.id === selectedVehicleId);
    if (!stillExists) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  const handleSaveVehicle = (
    vehicle: Vehicle,
    isEdit: boolean,
    docStatusChoice?: 'Em Dia' | 'Vencido'
  ) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const existingVeh = rawVehicles.find((v) => v.id === vehicle.id);
    const existingEv = evidences.find((e) => e.vehicleId === vehicle.id);
    if (!isEdit) {
      setSelectedVehicleId(vehicle.id);
    }

    const initialDocStatus: DocumentStatus =
      docStatusChoice === 'Vencido' ? 'Vencido' : 'Regular';

    void saveVehicleBundle(
      vehicle,
      SHARED_WORKSPACE_ID,
      isEdit,
      existingVeh,
      documents,
      existingEv,
      ts,
      initialDocStatus
    )
      .then(() => {
        if (!isEdit || !docStatusChoice) return;
        const targetEmDia = docStatusChoice === 'Em Dia';
        const cleanPlate = vehicle.plate.trim().toUpperCase();
        const matchingDocs = documents.filter(
          (d) =>
            d.vehicleId === vehicle.id ||
            d.plate.trim().toUpperCase() === cleanPlate
        );
        const needsSync = targetEmDia
          ? matchingDocs.some((d) => d.status !== 'Regular')
          : !matchingDocs.some((d) => d.status === 'Vencido');
        if (!needsSync) return;
        const vehDoc: VehicleFirestoreDoc = existingVeh ?? {
          ...vehicle,
          ownerId: SHARED_WORKSPACE_ID,
        };
        return setVehicleDocsStatusInFirestore(
          vehDoc,
          targetEmDia,
          documents,
          SHARED_WORKSPACE_ID,
          ts,
          false
        );
      })
      .catch(captureAsyncError);
  };

  const handleToggleVehicleDocStatus = (vehicle: Vehicle, nextEmDia: boolean) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const existingVeh = rawVehicles.find((v) => v.id === vehicle.id);
    const targetVeh: VehicleFirestoreDoc = existingVeh ?? {
      ...vehicle,
      ownerId: SHARED_WORKSPACE_ID,
    };

    void setVehicleDocsStatusInFirestore(
      targetVeh,
      nextEmDia,
      documents,
      SHARED_WORKSPACE_ID,
      ts,
      true
    ).catch(captureAsyncError);
  };

  const handleImportVehicles = (imported: Vehicle[], mode: 'merge' | 'replace') => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void importFleetToFirestore(
      imported,
      mode,
      SHARED_WORKSPACE_ID,
      rawVehicles,
      documents,
      evidences,
      ts
    )
      .then((firstId) => {
        if (firstId && (mode === 'replace' || !selectedVehicleId)) {
          setSelectedVehicleId(firstId);
        }
      })
      .catch(captureAsyncError);
  };

  const handleDeleteVehicle = (vehicleId: string) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const hasEv = evidences.some((e) => e.vehicleId === vehicleId);
    const hasPhoto = Boolean(remotePhotoByVehicleId[vehicleId]);

    void deleteVehicleBundle(
      vehicleId,
      documents,
      hasEv,
      hasPhoto,
      SHARED_WORKSPACE_ID,
      ts
    ).catch(captureAsyncError);
  };

  const handleToggleVehicleStatus = (vehicleId: string) => {
    if (!guardWrite()) return;
    const target = rawVehicles.find((v) => v.id === vehicleId);
    if (!target) return;
    if (target.status === 'Parado') {
      const activeBlock = parsedBlockRecords.find(
        (b) =>
          b.blockStatus === 'Bloqueado' &&
          (b.vehicleId === target.id ||
            b.plate.toUpperCase() === target.plate.toUpperCase())
      );
      if (activeBlock) {
        setReadOnlyNotice(
          `Veículo ${target.plate} bloqueado por ${activeBlock.docType} (${activeBlock.reason}). Regularize na aba Bloqueio de Veículos.`
        );
        return;
      }
    }
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void toggleVehicleStatusInFirestore(target, SHARED_WORKSPACE_ID, ts).catch(captureAsyncError);
  };

  const handleLockVehicle = ({
    record,
    vehicle,
    reason,
    docType,
  }: LockVehiclePayload) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const target = rawVehicles.find((v) => v.id === vehicle.id);

    void addLegalizedDocInFirestore(record, SHARED_WORKSPACE_ID, ts).catch(captureAsyncError);
    if (target) {
      void setVehicleLockStatusInFirestore(
        target,
        true,
        `Bloqueado (${reason}: ${docType})`,
        SHARED_WORKSPACE_ID,
        ts
      ).catch(captureAsyncError);
    }
  };

  const handleMarkBlockAlertRegular = (alert: ExpiredFleetAlert) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    const cleanPlate = alert.plate.trim().toUpperCase();
    const existingDoc =
      (alert.documentRecordId
        ? documents.find((d) => d.id === alert.documentRecordId)
        : undefined) ??
      documents.find(
        (d) =>
          (d.vehicleId === alert.vehicleId ||
            d.plate.trim().toUpperCase() === cleanPlate) &&
          d.type.toLowerCase() === alert.docType.toLowerCase()
      );

    if (existingDoc) {
      void updateDocumentInFirestore(
        existingDoc.id,
        'Regular',
        existingDoc.expiryDate,
        SHARED_WORKSPACE_ID,
        ts
      ).catch(captureAsyncError);
      return;
    }

    const targetVehicle = rawVehicles.find((v) => v.id === alert.vehicleId);
    const docOwnerId = targetVehicle?.ownerId || SHARED_WORKSPACE_ID;
    const allowedDocTypes: DocumentType[] = [
      'CRLV',
      'IPVA',
      'Cronotacógrafo',
      'ANTT',
      'Alvará Vigilância Sanitária',
      'Extintor',
    ];
    const resolvedType: DocumentType = allowedDocTypes.includes(
      alert.docType as DocumentType
    )
      ? (alert.docType as DocumentType)
      : 'CRLV';

    const newDoc: VehicleDocumentRecord = {
      id: `doc-${Date.now()}`,
      vehicleId: alert.vehicleId,
      plate: cleanPlate || 'SEM-PLACA',
      model: alert.model || targetVehicle?.manufacturerModel || 'Não informado',
      sector: targetVehicle?.sector ?? 'Distribuição',
      type: resolvedType,
      status: 'Regular',
      expiryDate: alert.expiryDate || '-',
      protocol: `REG-${cleanPlate.replace(/[^A-Z0-9]/g, '')}`,
      responsible: 'Gestão Brejo',
    };

    void addDocumentInFirestore(newDoc, docOwnerId, ts).catch(captureAsyncError);
  };

  const handleUnlockVehicle = ({
    block,
    existingDoc,
    regularizedNotes,
    regularizedAt,
    newExpiryDate,
    fileName,
    fileType,
    fileSize,
    fileDataUrl,
  }: UnlockVehiclePayload) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    const updatedNotes = serializeVehicleBlockNotes({
      blockStatus: 'Regularizado',
      reason: block.reason,
      docType: block.docType,
      protocol: block.protocol,
      responsible: block.responsible,
      observation: block.observation,
      regularizedAt,
      regularizedNotes,
      vehicleId: block.vehicleId,
    });

    const patch: Partial<LegalizedDocumentRecord> = {
      notes: updatedNotes,
      expiryDate: newExpiryDate ?? existingDoc.expiryDate,
    };
    if (fileDataUrl) {
      patch.fileName = fileName;
      patch.fileType = fileType;
      patch.fileSize = fileSize;
      patch.fileDataUrl = fileDataUrl;
    }

    const existingLegalized = legalizedDocs.find((d) => d.id === existingDoc.id);
    if (existingLegalized) {
      void updateLegalizedDocInFirestore(
        existingLegalized,
        patch,
        SHARED_WORKSPACE_ID,
        ts
      ).catch(captureAsyncError);
    }

    // Update matching expired/expiring VehicleDocumentRecord if found
    const matchingDocRecord = documents.find(
      (d) =>
        d.plate.toUpperCase() === block.plate.toUpperCase() &&
        d.type.toLowerCase() === block.docType.toLowerCase() &&
        d.status !== 'Regular'
    );
    if (matchingDocRecord) {
      void updateDocumentInFirestore(
        matchingDocRecord.id,
        'Regular',
        newExpiryDate || matchingDocRecord.expiryDate,
        SHARED_WORKSPACE_ID,
        ts
      ).catch(captureAsyncError);
    }

    const remainingActive = parsedBlockRecords.find(
      (b) =>
        b.id !== block.id &&
        b.blockStatus === 'Bloqueado' &&
        (b.vehicleId === block.vehicleId ||
          b.plate.toUpperCase() === block.plate.toUpperCase())
    );
    const target = rawVehicles.find(
      (v) =>
        v.id === block.vehicleId ||
        v.plate.toUpperCase() === block.plate.toUpperCase()
    );
    if (target) {
      if (remainingActive) {
        void setVehicleLockStatusInFirestore(
          target,
          true,
          `Bloqueado (${remainingActive.reason}: ${remainingActive.docType})`,
          SHARED_WORKSPACE_ID,
          ts
        ).catch(captureAsyncError);
      } else {
        void setVehicleLockStatusInFirestore(
          target,
          false,
          'Ativo',
          SHARED_WORKSPACE_ID,
          ts
        ).catch(captureAsyncError);
      }
    }
  };

  const handleDeleteBlockRecord = (block: {
    id: string;
    vehicleId: string;
    plate: string;
    blockStatus: 'Bloqueado' | 'Regularizado';
  }) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const existing = legalizedDocs.find((d) => d.id === block.id);
    void deleteLegalizedDocInFirestore(
      block.id,
      SHARED_WORKSPACE_ID,
      ts,
      existing?.rawFileDataUrl
    ).catch(captureAsyncError);

    if (block.blockStatus === 'Bloqueado') {
      const remainingActive = parsedBlockRecords.find(
        (b) =>
          b.id !== block.id &&
          b.blockStatus === 'Bloqueado' &&
          (b.vehicleId === block.vehicleId ||
            b.plate.toUpperCase() === block.plate.toUpperCase())
      );
      const target = rawVehicles.find(
        (v) =>
          v.id === block.vehicleId ||
          v.plate.toUpperCase() === block.plate.toUpperCase()
      );
      if (target && !remainingActive) {
        void setVehicleLockStatusInFirestore(
          target,
          false,
          'Ativo',
          SHARED_WORKSPACE_ID,
          ts
        ).catch(captureAsyncError);
      }
    }
  };

  const handleUpdateVehiclePhoto = (vehicleId: string, photoUrl: string) => {
    if (!guardWrite()) return;
    const target = rawVehicles.find((v) => v.id === vehicleId);
    if (!target || !photoUrl.startsWith('data:')) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void saveVehiclePhotoInFirestore(target, photoUrl, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleToggleChecklistItem = (vehicleId: string, key: ChecklistKey) => {
    if (!guardWrite()) return;
    const target = rawVehicles.find((v) => v.id === vehicleId);
    if (!target) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const nextChecklist = {
      ...target.checklist,
      [key]: !target.checklist[key],
    };

    void updateVehicleChecklistInFirestore(target, nextChecklist, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleMarkAllChecklist = (vehicleId: string, value: boolean) => {
    if (!guardWrite()) return;
    const target = rawVehicles.find((v) => v.id === vehicleId);
    if (!target) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const nextChecklist = {
      ...target.checklist,
      ...Object.fromEntries(
        getChecklistItemsForCategory(target.category).map((item) => [item.key, value])
      ),
    } as Vehicle['checklist'];

    void updateVehicleChecklistInFirestore(target, nextChecklist, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateDocument = (
    docId: string,
    status: DocumentStatus,
    expiryDate: string
  ) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void updateDocumentInFirestore(docId, status, expiryDate, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleAddDocument = (docRecord: VehicleDocumentRecord) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const targetVehicle = rawVehicles.find((v) => v.id === docRecord.vehicleId);
    const docOwnerId = targetVehicle?.ownerId || SHARED_WORKSPACE_ID;

    void addDocumentInFirestore(docRecord, docOwnerId, ts).catch(captureAsyncError);
  };

  const handleToggleEvidenceField = (
    vehicleId: string,
    field: 'crlv' | 'cnt' | 'antt',
    fileName?: string,
    filePayload?: EvidenceUploadedFilePayload
  ) => {
    if (!guardWrite()) return;
    const target = evidences.find((e) => e.vehicleId === vehicleId);
    if (!target) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void toggleEvidenceFieldInFirestore(target, field, fileName, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );

    if (filePayload?.fileDataUrl) {
      const folder: LegalizedFolderName =
        field === 'crlv' ? 'CRLV' : field === 'cnt' ? 'CRONOTACÓGRAFOS' : 'ANTT';
      const vehicle = rawVehicles.find((v) => v.id === vehicleId);
      const subfolder: CrlvSubfolderName | '' =
        folder === 'CRLV'
          ? vehicle?.sector === 'Puxada' ||
            vehicle?.category === 'Carga Semi-Reboque' ||
            vehicle?.category === 'Tração Caminhão Trator'
            ? 'PUXADA'
            : vehicle?.category === 'Frota Leve'
              ? 'FROTA LEVE'
              : 'ENTREGA'
          : '';
      const prefix = folder === 'CRLV' ? 'crlv-' : folder === 'CRONOTACÓGRAFOS' ? 'cnt-' : 'antt-';
      const legalRecord: LegalizedDocumentRecord = {
        id: `${prefix}ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        folder,
        subfolder,
        fileName: filePayload.fileName,
        fileType: filePayload.fileType,
        fileSize: filePayload.fileSize,
        plate: target.plate,
        expiryDate: '',
        referenceDate: new Date().toLocaleDateString('pt-BR'),
        notes: 'Anexado via Matriz de Evidências',
        uploadedAt: ts,
        fileDataUrl: filePayload.fileDataUrl,
      };
      void addLegalizedDocInFirestore(legalRecord, SHARED_WORKSPACE_ID, ts).catch(
        captureAsyncError
      );
    }
  };

  const handleClearAllData = () => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    setSelectedVehicleId('');

    void clearAllFleetInFirestore(
      SHARED_WORKSPACE_ID,
      rawVehicles.map((v) => v.id),
      documents.map((d) => d.id),
      evidences.map((e) => e.vehicleId),
      ts,
      true
    ).catch(captureAsyncError);
  };

  const handleLoadDefaultFleet = () => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void loadDefaultFleetToFirestore(
      SHARED_WORKSPACE_ID,
      ts,
      rawVehicles,
      documents,
      evidences
    ).catch(captureAsyncError);
  };

  const handleUpdateLegalizedDoc = (id: string, patch: Partial<LegalizedDocumentRecord>) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const existing = legalizedDocs.find((d) => d.id === id);
    if (!existing) return;

    void updateLegalizedDocInFirestore(existing, patch, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleAddLegalizedDocs = (items: LegalizedDocumentRecord[]) => {
    if (!guardWrite()) return;
    const baseName = (name: string) =>
      name
        .replace(/\.[^.]+$/, '')
        .trim()
        .toLowerCase();

    const remainingToAdd: LegalizedDocumentRecord[] = [];
    for (const item of items) {
      const pendingMatch = legalizedDocs.find(
        (existing) =>
          existing.folder === item.folder &&
          !existing.fileDataUrl &&
          baseName(existing.fileName) === baseName(item.fileName)
      );
      if (pendingMatch) {
        handleUpdateLegalizedDoc(pendingMatch.id, {
          fileName: item.fileName,
          fileType: item.fileType,
          fileSize: item.fileSize,
          fileDataUrl: item.fileDataUrl,
          uploadedAt: item.uploadedAt,
          notes:
            pendingMatch.notes.includes('clique em Anexar') ? item.notes : pendingMatch.notes,
        });
      } else {
        remainingToAdd.push(item);
      }
    }

    if (remainingToAdd.length === 0) return;

    const ts = nowTimestamp();
    setLastUpdated(ts);

    for (const item of remainingToAdd) {
      void addLegalizedDocInFirestore(item, SHARED_WORKSPACE_ID, ts).catch(captureAsyncError);
    }
  };

  const handleDeleteLegalizedDoc = (id: string) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const existing = legalizedDocs.find((d) => d.id === id);

    void deleteLegalizedDocInFirestore(
      id,
      SHARED_WORKSPACE_ID,
      ts,
      existing?.rawFileDataUrl
    ).catch(captureAsyncError);
  };

  const handleAddComplianceChecks = (items: ComplianceCheckRecord[]) => {
    if (!guardWrite()) return;
    if (items.length === 0) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void addComplianceChecksInFirestore(items, SHARED_WORKSPACE_ID, ts).catch(captureAsyncError);
  };

  const handleUpdateComplianceCheck = (
    id: string,
    patch: Partial<ComplianceCheckRecord>
  ) => {
    if (!guardWrite()) return;
    const existing = complianceChecks.find((r) => r.id === id);
    if (!existing) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void updateComplianceCheckInFirestore(existing, patch, SHARED_WORKSPACE_ID, ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteComplianceCheck = (id: string) => {
    if (!guardWrite()) return;
    const ts = nowTimestamp();
    setLastUpdated(ts);

    void deleteComplianceCheckInFirestore(id, SHARED_WORKSPACE_ID, ts).catch(captureAsyncError);
  };

  const handleAddUser = (user: RegisteredUser) => {
    if (!guardWrite()) return;
    const nextUsers = [...registeredUsers, user];
    setLocalRegisteredUsers(nextUsers);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(CLOUD_USERS_CONFIG_ID, nextUsers, 'Usuários cadastrados'),
      ts
    ).catch(captureAsyncError);
  };

  const handleDeleteUser = (matricula: string) => {
    if (!guardWrite()) return;
    const nextUsers = registeredUsers.filter(
      (u) =>
        u.isSystemDefault ||
        u.matricula.trim().toUpperCase() !== matricula.trim().toUpperCase()
    );
    setLocalRegisteredUsers(nextUsers);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(CLOUD_USERS_CONFIG_ID, nextUsers, 'Usuários cadastrados'),
      ts
    ).catch(captureAsyncError);
  };

  const handleSwitchRole = (
    role: 'usuario' | 'visita',
    name?: string,
    matricula?: string
  ) => {
    if (sessionBaseRole !== 'usuario') return;
    setCurrentUserRole(role);
    if (name) setCurrentUserName(name);
    if (matricula) setCurrentUserMatricula(matricula);
    if (role === 'visita') {
      setModalOpen(false);
      setImportModalOpen(false);
    }
  };

  const autoAgendaEventos = useMemo(
    () =>
      buildAutoAgendaEventos({
        gestaoDocumentosRows,
        vehicleBlocks: parsedBlockRecords,
        notasPostadas,
        nowMs: agendaNowMs,
      }),
    [gestaoDocumentosRows, parsedBlockRecords, notasPostadas, agendaNowMs]
  );

  const allAgendaEventos = useMemo(
    () => [...autoAgendaEventos, ...agendaEventos],
    [autoAgendaEventos, agendaEventos]
  );

  const agendaOnlyAlertsSummary = useMemo(
    () => summarizeAgendaAlerts(allAgendaEventos, agendaNowMs),
    [allAgendaEventos, agendaNowMs]
  );

  const dailyOnlyAlertsSummary = useMemo(() => {
    const virtualDailyEventos = buildTodayDailyVirtualEventos(dailyDemands, agendaNowMs);
    return summarizeAgendaAlerts(virtualDailyEventos, agendaNowMs);
  }, [dailyDemands, agendaNowMs]);

  const dailyPendingTodayCount = useMemo(() => {
    const todayIso = getLocalIsoDate(new Date(agendaNowMs));
    return dailyDemands.filter((d) => !d.completedDates.includes(todayIso)).length;
  }, [dailyDemands, agendaNowMs]);

  const agendaAlertsSummary = useMemo(() => {
    const virtualDailyEventos = buildTodayDailyVirtualEventos(dailyDemands, agendaNowMs);
    return summarizeAgendaAlerts([...allAgendaEventos, ...virtualDailyEventos], agendaNowMs);
  }, [allAgendaEventos, dailyDemands, agendaNowMs]);

  const visibleAgendaBannerAlerts = useMemo(
    () =>
      agendaAlertsSummary.activeAlerts.filter(
        ({ evaluation }) =>
          evaluation.alertSignature && !dismissedAgendaSigs.includes(evaluation.alertSignature)
      ),
    [agendaAlertsSummary.activeAlerts, dismissedAgendaSigs]
  );

  useEffect(() => {
    const activeSigs = agendaAlertsSummary.activeAlerts
      .map((item) => item.evaluation.alertSignature)
      .filter((sig): sig is string => Boolean(sig));

    if (!agendaInitialTickRef.current) {
      agendaInitialTickRef.current = true;
      activeSigs.forEach((sig) => seenAgendaAlertSigsRef.current.add(sig));
      return;
    }

    let hasNewTrigger = false;
    for (const sig of activeSigs) {
      if (!seenAgendaAlertSigsRef.current.has(sig)) {
        seenAgendaAlertSigsRef.current.add(sig);
        hasNewTrigger = true;
      }
    }

    if (hasNewTrigger && isLoggedIn && agendaSoundEnabled) {
      playSoftAgendaChime();
    }
  }, [agendaAlertsSummary.activeAlerts, isLoggedIn, agendaSoundEnabled]);

  const saveAgendaPrefsToCloud = useCallback(
    (nextPrefs: CloudAgendaPrefs) => {
      const ts = nowTimestamp();
      setLastUpdated(ts);
      void saveCloudRecord(
        legalizedDocsRef.current,
        configToCloudDoc(CLOUD_AGENDA_PREFS_ID, nextPrefs, 'Preferências e histórico da Agenda'),
        ts
      ).catch(captureAsyncError);
    },
    [captureAsyncError]
  );

  const handleToggleAgendaSound = () => {
    const nextSound = !agendaSoundEnabled;
    setLocalAgendaSoundEnabled(nextSound);
    saveAgendaPrefsToCloud({
      soundEnabled: nextSound,
      dismissedSigs: dismissedAgendaSigs,
      completedLog: agendaCompletedLog,
    });
  };

  const handleUpdateAgendaCompletedLog = (nextLog: Record<string, string>) => {
    setLocalAgendaCompletedLog(nextLog);
    saveAgendaPrefsToCloud({
      soundEnabled: agendaSoundEnabled,
      dismissedSigs: dismissedAgendaSigs,
      completedLog: nextLog,
    });
  };

  const handleDismissAgendaSigs = (sigs: string[]) => {
    const nextSigs = Array.from(new Set([...dismissedAgendaSigs, ...sigs])).slice(-60);
    setLocalDismissedAgendaSigs(nextSigs);
    saveAgendaPrefsToCloud({
      soundEnabled: agendaSoundEnabled,
      dismissedSigs: nextSigs,
      completedLog: agendaCompletedLog,
    });
  };

  const handleCreateAgendaEvento = async (draft: AgendaEventoDraft) => {
    if (!guardWrite()) return;
    const id = `ag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record: AgendaEventoRecord = {
      ...draft,
      id,
      ownerId: SHARED_WORKSPACE_ID,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    setLocalAgendaEventos((prev) => {
      const next = [...prev, record].sort((a, b) =>
        `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`)
      );
      saveLocalAgendaEventos(next);
      return next;
    });

    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, agendaEventoToCloudDoc(record), ts);
  };

  const handleUpdateAgendaEvento = async (id: string, draft: AgendaEventoDraft) => {
    if (!guardWrite()) return;
    const existing = agendaEventos.find((e) => e.id === id);
    const updated: AgendaEventoRecord = {
      ...(existing ?? {
        id,
        ownerId: SHARED_WORKSPACE_ID,
        createdAtIso: new Date().toISOString(),
      }),
      ...draft,
      id,
      ownerId: SHARED_WORKSPACE_ID,
      updatedAtIso: new Date().toISOString(),
    };

    setLocalAgendaEventos((prev) => {
      const next = prev
        .map((item) => (item.id === id ? updated : item))
        .sort((a, b) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`));
      saveLocalAgendaEventos(next);
      return next;
    });

    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, agendaEventoToCloudDoc(updated), ts);
  };

  const handleDeleteAgendaEvento = async (id: string) => {
    if (!guardWrite()) return;
    setLocalAgendaEventos((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalAgendaEventos(next);
      return next;
    });
    setRemoteAgendaCollection((prev) => prev.filter((item) => item.id !== id));

    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(AGENDA_EVENTOS_ID_PREFIX)
      ? cleanId
      : `${AGENDA_EVENTOS_ID_PREFIX}${cleanId}`.slice(0, 120);
    await removeCloudRecord(legalizedDocsRef.current, cloudId, ts);
    void deleteAgendaEventoInFirestore(id).catch(() => {
      // Remoção na coleção legada é opcional
    });
  };

  const handleCreateDailyDemand = (draft: AgendaDemandaDiariaDraft) => {
    if (!guardWrite()) return;
    const record = createDailyDemandRecord(draft);
    setLocalDailyDemands((prev) => {
      const next = [...prev, record].sort((a, b) => a.hora.localeCompare(b.hora));
      saveLocalDailyDemands(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, dailyDemandToCloudDoc(record), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateDailyDemand = (id: string, draft: AgendaDemandaDiariaDraft) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    const validHoraFim =
      draft.horaFim && draft.horaFim >= draft.hora ? draft.horaFim : draft.hora;
    const existing = dailyDemands.find((d) => d.id === id);
    if (!existing) return;
    const updated: AgendaDemandaDiariaRecord = {
      ...existing,
      titulo: draft.titulo.trim() || existing.titulo,
      descricao: draft.descricao.trim(),
      hora: draft.hora,
      horaFim: validHoraFim,
      alertasAntesMinutos: draft.alertasAntesMinutos,
      categoria: draft.categoria,
      updatedAtIso: nowIso,
    };

    setLocalDailyDemands((prev) => {
      const next = prev
        .map((item) => (item.id === id ? updated : item))
        .sort((a, b) => a.hora.localeCompare(b.hora));
      saveLocalDailyDemands(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, dailyDemandToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteDailyDemand = (id: string) => {
    if (!guardWrite()) return;
    setLocalDailyDemands((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalDailyDemands(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(DEMANDAS_DIARIAS_ID_PREFIX)
      ? cleanId
      : `${DEMANDAS_DIARIAS_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleToggleDailyDemandToday = (demand: AgendaDemandaDiariaRecord) => {
    if (!guardWrite()) return;
    const nowDate = new Date();
    const todayIso = getLocalIsoDate(new Date(agendaNowMs));
    const alreadyDoneToday = demand.completedDates.includes(todayIso);
    const nowIso = nowDate.toISOString();
    const endTime = demand.horaFim && demand.horaFim >= demand.hora ? demand.horaFim : demand.hora;
    const endDt = parseEventDateTime(todayIso, endTime);
    const withinInterval = endDt ? nowDate.getTime() <= endDt.getTime() : true;

    const updatedDemand: AgendaDemandaDiariaRecord = {
      ...demand,
      completedDates: alreadyDoneToday
        ? demand.completedDates.filter((d) => d !== todayIso)
        : Array.from(new Set([...demand.completedDates, todayIso])).sort(),
      updatedAtIso: nowIso,
    };

    setLocalDailyDemands((prev) => {
      const next = prev.map((item) => (item.id === demand.id ? updatedDemand : item));
      saveLocalDailyDemands(next);
      return next;
    });

    const historyEntryId = `${demand.id}:${todayIso}`;
    const historyEntry: AgendaDemandaConclusaoRecord | null = alreadyDoneToday
      ? null
      : {
          id: historyEntryId,
          demandId: demand.id,
          titulo: demand.titulo,
          descricao: demand.descricao,
          categoria: demand.categoria,
          horaProgramada: formatTimeRangeLabel(demand.hora, endTime),
          horaInicioProgramada: demand.hora,
          horaFimProgramada: endTime,
          withinInterval,
          dateIso: todayIso,
          completedAtIso: nowIso,
        };

    setLocalDailyHistory((prev) => {
      const next = historyEntry
        ? [historyEntry, ...prev.filter((h) => h.id !== historyEntryId)]
        : prev.filter((h) => h.id !== historyEntryId);
      saveLocalDailyHistory(next);
      return next;
    });

    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      dailyDemandToCloudDoc(updatedDemand),
      ts
    ).catch(captureAsyncError);
    if (historyEntry) {
      void saveCloudRecord(
        legalizedDocsRef.current,
        dailyHistoryToCloudDoc(historyEntry),
        ts,
        true
      ).catch(captureAsyncError);
    } else {
      void removeCloudRecord(
        legalizedDocsRef.current,
        dailyHistoryCloudId(historyEntryId),
        ts
      ).catch(captureAsyncError);
    }
  };

  const handleDeleteDailyHistoryItem = (historyId: string) => {
    if (!guardWrite()) return;
    setLocalDailyHistory((prev) => {
      const next = prev.filter((h) => h.id !== historyId);
      saveLocalDailyHistory(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void removeCloudRecord(
      legalizedDocsRef.current,
      dailyHistoryCloudId(historyId),
      ts
    ).catch(captureAsyncError);
  };

  const manutencoesPendingCount = useMemo(
    () => manutencoes.filter((m) => m.status !== 'Concluída').length,
    [manutencoes]
  );

  const handleCreateManutencao = (draft: ManutencaoSolicitacaoDraft) => {
    if (!guardWrite()) return;
    const created = createManutencaoRecord(draft);
    setLocalManutencoes((prev) => {
      const next = [created, ...prev];
      saveLocalManutencoes(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, manutencaoToCloudDoc(created), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateManutencao = (id: string, draft: ManutencaoSolicitacaoDraft) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    const existing = manutencoes.find((m) => m.id === id);
    if (!existing) return;
    const updated: ManutencaoSolicitacaoRecord = {
      ...existing,
      ...draft,
      updatedAtIso: nowIso,
    };
    setLocalManutencoes((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveLocalManutencoes(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, manutencaoToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteManutencao = (id: string) => {
    if (!guardWrite()) return;
    setLocalManutencoes((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalManutencoes(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(MANUTENCOES_ID_PREFIX)
      ? cleanId
      : `${MANUTENCOES_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleChangeManutencaoStatus = (
    id: string,
    nextStatus: ManutencaoSolicitacaoStatus
  ) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    const existing = manutencoes.find((m) => m.id === id);
    if (!existing) return;
    const updated: ManutencaoSolicitacaoRecord = {
      ...existing,
      status: nextStatus,
      updatedAtIso: nowIso,
      completedAtIso: nextStatus === 'Concluída' ? nowIso : undefined,
    };
    setLocalManutencoes((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveLocalManutencoes(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, manutencaoToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleCreateInventarioItem = (draft: InventarioItemDraft) => {
    if (!guardWrite()) return;
    const created = createInventarioItemRecord(draft);
    setLocalInventario((prev) => {
      const next = [created, ...prev];
      saveLocalInventario(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, inventarioToCloudDoc(created), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateInventarioItem = (id: string, draft: InventarioItemDraft) => {
    if (!guardWrite()) return;
    const existing = inventarioItems.find((item) => item.id === id);
    if (!existing) return;
    const updated: InventarioItemRecord = {
      ...existing,
      ...draft,
      updatedAtIso: new Date().toISOString(),
    };
    setLocalInventario((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveLocalInventario(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, inventarioToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteInventarioItem = (id: string) => {
    if (!guardWrite()) return;
    setLocalInventario((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalInventario(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(INVENTARIO_ID_PREFIX)
      ? cleanId
      : `${INVENTARIO_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleAdjustInventarioQuantidade = (id: string, nextQuantidade: number) => {
    if (!guardWrite()) return;
    const existing = inventarioItems.find((item) => item.id === id);
    if (!existing) return;
    const clamped = Math.max(0, Math.round(nextQuantidade));
    if (existing.quantidade === clamped) return;
    const updated: InventarioItemRecord = {
      ...existing,
      quantidade: clamped,
      updatedAtIso: new Date().toISOString(),
    };
    setLocalInventario((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveLocalInventario(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, inventarioToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const persistMotosData = (nextData: MotosWorkspaceData) => {
    setLocalMotosData(nextData);
    saveLocalMotosData(nextData);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(
        CLOUD_MOTOS_GESTAO_ID,
        nextData,
        `Gestão Motos (${nextData.records.length} reg.)`
      ),
      ts
    ).catch(captureAsyncError);
  };

  const handleSaveGestaoDocumentos = (nextRows: GestaoDocumentoRow[]) => {
    if (!guardWrite()) return;
    setLocalGestaoDocumentos(nextRows);
    saveLocalGestaoDocumentos(nextRows);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(
        CLOUD_GESTAO_DOCUMENTOS_ID,
        nextRows,
        `Gestão Documentos (${nextRows.length} placas)`
      ),
      ts
    ).catch(captureAsyncError);
  };

  const handleCreateMotoRecord = (draft: MotoManutencaoDraft) => {
    if (!guardWrite()) return;
    const created = createMotoManutencaoRecord(draft);
    persistMotosData({
      ...motosData,
      records: [created, ...motosData.records],
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleUpdateMotoRecord = (id: string, draft: MotoManutencaoDraft) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    persistMotosData({
      ...motosData,
      records: motosData.records.map((r) =>
        r.id === id
          ? {
              ...r,
              motorista: draft.motorista.trim(),
              placa: draft.placa.trim().toUpperCase(),
              tipoServico: draft.tipoServico,
              dataServico: draft.dataServico,
              kmTroca: draft.kmTroca,
              kmProximaRevisao: draft.kmProximaRevisao,
              kmAtual: draft.kmAtual,
              observacoes: draft.observacoes.trim(),
              updatedAtIso: nowIso,
            }
          : r
      ),
      updatedAtIso: nowIso,
    });
  };

  const handleDeleteMotoRecord = (id: string) => {
    if (!guardWrite()) return;
    persistMotosData({
      ...motosData,
      records: motosData.records.filter((r) => r.id !== id),
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleImportMotoData = (
    importedRecords: MotoManutencaoRecord[],
    importedMotoristas: MotoMotoristaItem[],
    mode: 'merge' | 'replace'
  ) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    const nextRecords =
      mode === 'replace' ? importedRecords : [...importedRecords, ...motosData.records];

    const existingMap = new Map<string, MotoMotoristaItem>();
    if (mode === 'merge') {
      for (const m of motosData.motoristas) {
        existingMap.set(`${m.motorista.toLowerCase()}__${m.placa.toUpperCase()}`, m);
      }
    }
    for (const m of importedMotoristas) {
      const k = `${m.motorista.toLowerCase()}__${m.placa.toUpperCase()}`;
      if (!existingMap.has(k)) {
        existingMap.set(k, m);
      }
    }

    persistMotosData({
      records: nextRecords,
      motoristas: Array.from(existingMap.values()),
      updatedAtIso: nowIso,
    });
  };

  const handleSaveMotoMotoristas = (nextMotoristas: MotoMotoristaItem[]) => {
    if (!guardWrite()) return;
    persistMotosData({
      ...motosData,
      motoristas: nextMotoristas,
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleClearMotosRecords = () => {
    if (!guardWrite()) return;
    persistMotosData({
      ...motosData,
      records: [],
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleCreateSocorroRota = async (draft: SocorroEmRotaDraft) => {
    if (!guardWrite()) return;
    const id = `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record: SocorroEmRotaRecord = {
      ...draft,
      id,
      ownerId: SHARED_WORKSPACE_ID,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    markSocorroUserEmptied(false);
    setLocalSocorrosRota((prev) => {
      const next = [record, ...prev].sort((a, b) =>
        b.occurredDate.localeCompare(a.occurredDate)
      );
      saveLocalSocorrosRota(next);
      return next;
    });

    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, socorroToCloudDoc(record), ts);
  };

  const handleUpdateSocorroRota = async (id: string, draft: SocorroEmRotaDraft) => {
    if (!guardWrite()) return;
    const existing = socorrosRota.find((s) => s.id === id);
    const updated: SocorroEmRotaRecord = {
      ...(existing ?? {
        id,
        ownerId: SHARED_WORKSPACE_ID,
        createdAtIso: new Date().toISOString(),
      }),
      ...draft,
      id,
      ownerId: SHARED_WORKSPACE_ID,
      updatedAtIso: new Date().toISOString(),
    };

    setLocalSocorrosRota((prev) => {
      const next = prev
        .map((item) => (item.id === id ? updated : item))
        .sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
      saveLocalSocorrosRota(next);
      return next;
    });

    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, socorroToCloudDoc(updated), ts);
  };

  const handleDeleteSocorroRota = async (id: string) => {
    if (!guardWrite()) return;
    const remainingCount = socorrosRota.filter((item) => item.id !== id).length;
    if (remainingCount === 0) {
      markSocorroUserEmptied(true);
    }

    setLocalSocorrosRota((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalSocorrosRota(next);
      return next;
    });
    setRemoteSocorrosCollection((prev) => prev.filter((item) => item.id !== id));

    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(SOCORRO_ROTA_ID_PREFIX)
      ? cleanId
      : `${SOCORRO_ROTA_ID_PREFIX}${cleanId}`.slice(0, 120);
    await removeCloudRecord(legalizedDocsRef.current, cloudId, ts);
    void deleteSocorroRotaInFirestore(id).catch(() => {
      // Remoção na coleção legada é opcional
    });
  };

  const handleCreateFocoCliente = (draft: FocoClienteDraft) => {
    if (!guardWrite()) return;
    const created = createFocoClienteRecord(draft);
    setLocalFocoCliente((prev) => {
      const next = [created, ...prev];
      saveLocalFocoClienteRecords(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, focoClienteToCloudDoc(created), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateFocoCliente = (id: string, draft: FocoClienteDraft) => {
    if (!guardWrite()) return;
    const nowIso = new Date().toISOString();
    const existing = focoClienteRecords.find((f) => f.id === id);
    if (!existing) return;
    const updated: FocoClienteRecord = {
      ...existing,
      ...draft,
      updatedAtIso: nowIso,
    };
    setLocalFocoCliente((prev) => {
      const next = prev.map((item) => (item.id === id ? updated : item));
      saveLocalFocoClienteRecords(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, focoClienteToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteFocoCliente = (id: string) => {
    if (!guardWrite()) return;
    setLocalFocoCliente((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalFocoClienteRecords(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(FOCO_CLIENTE_ID_PREFIX)
      ? cleanId
      : `${FOCO_CLIENTE_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleCreateAbastecimento = async (draft: AbastecimentoDraft) => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura. Altere para usuário operador para salvar.');
    }
    const created = createAbastecimentoRecord(draft);
    markCombustivelUserEmptied(false);
    setLocalAbastecimentos((prev) => {
      const next = [created, ...prev].sort((a, b) =>
        b.occurredDate.localeCompare(a.occurredDate)
      );
      saveLocalAbastecimentos(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, combustivelToCloudDoc(created), ts);
  };

  const handleUpdateAbastecimento = async (id: string, draft: AbastecimentoDraft) => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura. Altere para usuário operador para editar.');
    }
    const existing = abastecimentos.find((a) => a.id === id);
    const updated: AbastecimentoRecord = {
      ...(existing ?? {
        id,
        ownerId: SHARED_WORKSPACE_ID,
        createdAtIso: new Date().toISOString(),
      }),
      ...draft,
      id,
      ownerId: SHARED_WORKSPACE_ID,
      plate: draft.plate.trim().toUpperCase(),
      updatedAtIso: new Date().toISOString(),
    };
    setLocalAbastecimentos((prev) => {
      const next = prev
        .map((item) => (item.id === id ? updated : item))
        .sort((a, b) => b.occurredDate.localeCompare(a.occurredDate));
      saveLocalAbastecimentos(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(legalizedDocsRef.current, combustivelToCloudDoc(updated), ts);
  };

  const handleDeleteAbastecimento = async (id: string) => {
    if (!guardWrite()) return;
    const remainingCount = abastecimentos.filter((item) => item.id !== id).length;
    if (remainingCount === 0) {
      markCombustivelUserEmptied(true);
    }
    setLocalAbastecimentos((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveLocalAbastecimentos(next);
      return next;
    });
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(COMBUSTIVEL_ID_PREFIX)
      ? cleanId
      : `${COMBUSTIVEL_ID_PREFIX}${cleanId}`.slice(0, 120);
    await removeCloudRecord(legalizedDocsRef.current, cloudId, ts);
  };

  const handleImportAbastecimentos = async (
    importedRecords: AbastecimentoRecord[],
    mode: FuelImportMode,
    onProgress?: (pct: number) => void
  ) => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura. Altere para usuário operador para importar.');
    }
    if (importedRecords.length === 0) return;

    markCombustivelUserEmptied(false);
    const normalizedImported = importedRecords.map((rec) => ({
      ...rec,
      ownerId: SHARED_WORKSPACE_ID,
      plate: rec.plate.trim().toUpperCase(),
    }));

    const toCloudId = (rawId: string) => {
      const cleanId = sanitizeFirestoreId(rawId);
      return cleanId.startsWith(COMBUSTIVEL_ID_PREFIX)
        ? cleanId
        : `${COMBUSTIVEL_ID_PREFIX}${cleanId}`.slice(0, 120);
    };

    let nextAll: AbastecimentoRecord[] = [];
    let recordsToSave: AbastecimentoRecord[] = [];
    let idsToDelete: string[] = [];

    if (mode === 'replace') {
      const existingFuelDocIds = new Set<string>();
      for (const d of legalizedDocsRef.current) {
        if (d.folder === 'ABASTECIMENTO COMBUSTÍVEL' || d.id.startsWith(COMBUSTIVEL_ID_PREFIX)) {
          existingFuelDocIds.add(d.id);
        }
      }
      for (const prevRec of abastecimentos) {
        existingFuelDocIds.add(toCloudId(prevRec.id));
      }

      const incomingCloudIds = new Set(normalizedImported.map((rec) => toCloudId(rec.id)));
      idsToDelete = Array.from(existingFuelDocIds).filter((id) => !incomingCloudIds.has(id));
      recordsToSave = normalizedImported;
      nextAll = [...normalizedImported].sort((a, b) =>
        b.occurredDate.localeCompare(a.occurredDate)
      );
    } else if (mode === 'replace-months') {
      const importedMonths = new Set(
        normalizedImported.map((rec) => rec.occurredDate.slice(0, 7))
      );
      const incomingCloudIds = new Set(normalizedImported.map((rec) => toCloudId(rec.id)));
      const deleteSet = new Set<string>();

      for (const prevRec of abastecimentos) {
        if (importedMonths.has(prevRec.occurredDate.slice(0, 7))) {
          const cid = toCloudId(prevRec.id);
          if (!incomingCloudIds.has(cid)) deleteSet.add(cid);
        }
      }
      for (const cloudRec of parseCombustivelFromCloudDocs(legalizedDocsRef.current)) {
        if (importedMonths.has(cloudRec.occurredDate.slice(0, 7))) {
          const cid = toCloudId(cloudRec.id);
          if (!incomingCloudIds.has(cid)) deleteSet.add(cid);
        }
      }
      for (const d of legalizedDocsRef.current) {
        if (
          d.folder === 'ABASTECIMENTO COMBUSTÍVEL' &&
          d.referenceDate &&
          importedMonths.has(d.referenceDate.slice(0, 7)) &&
          !incomingCloudIds.has(d.id)
        ) {
          deleteSet.add(d.id);
        }
      }

      const keptOtherMonths = abastecimentos.filter(
        (rec) => !importedMonths.has(rec.occurredDate.slice(0, 7))
      );
      idsToDelete = Array.from(deleteSet);
      recordsToSave = normalizedImported;
      nextAll = [...normalizedImported, ...keptOtherMonths].sort((a, b) =>
        b.occurredDate.localeCompare(a.occurredDate)
      );
    } else {
      const fingerprintOf = (r: AbastecimentoRecord) =>
        `${r.plate.trim().toUpperCase()}|${r.occurredDate}|${(r.numeroDocumento ?? '').trim().toUpperCase()}|${r.litros.toFixed(2)}|${r.valorLiquido.toFixed(2)}|${r.kmAtual}|${r.driverName.trim().toUpperCase()}`;
      const seen = new Set(abastecimentos.map(fingerprintOf));
      const novel: AbastecimentoRecord[] = [];
      for (const rec of normalizedImported) {
        const fp = fingerprintOf(rec);
        if (!seen.has(fp)) {
          seen.add(fp);
          novel.push(rec);
        }
      }
      recordsToSave = novel;
      nextAll = [...novel, ...abastecimentos].sort((a, b) =>
        b.occurredDate.localeCompare(a.occurredDate)
      );
    }

    setLocalAbastecimentos(nextAll);
    saveLocalAbastecimentos(nextAll);

    const ts = nowTimestamp();
    setLastUpdated(ts);
    await batchSyncFuelCloudRecords(
      legalizedDocsRef.current,
      recordsToSave,
      idsToDelete,
      ts,
      onProgress
    );
  };

  const handleBulkDeleteAbastecimentos = async (ids: string[]) => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura. Altere para usuário operador para excluir.');
    }
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const remaining = abastecimentos.filter((item) => !idSet.has(item.id));
    if (remaining.length === 0) {
      markCombustivelUserEmptied(true);
    }
    setLocalAbastecimentos(remaining);
    saveLocalAbastecimentos(remaining);

    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cloudIdsToDelete = Array.from(
      new Set(
        ids.map((id) => {
          const cleanId = sanitizeFirestoreId(id);
          return cleanId.startsWith(COMBUSTIVEL_ID_PREFIX)
            ? cleanId
            : `${COMBUSTIVEL_ID_PREFIX}${cleanId}`.slice(0, 120);
        })
      )
    );
    await batchSyncFuelCloudRecords(legalizedDocsRef.current, [], cloudIdsToDelete, ts);
  };

  const handleCreateNotaPostada = (record: NotaPostadaRecord) => {
    if (!guardWrite()) return;
    setLocalNotasPostadas((prev) => [record, ...prev]);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, notaPostadaToCloudDoc(record), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdateNotaPostada = (record: NotaPostadaRecord) => {
    if (!guardWrite()) return;
    setLocalNotasPostadas((prev) =>
      prev.map((item) => (item.id === record.id ? record : item))
    );
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, notaPostadaToCloudDoc(record), ts).catch(
      captureAsyncError
    );
  };

  const handleToggleNotaPostadaPaid = (id: string) => {
    if (!guardWrite()) return;
    const existing = notasPostadas.find((n) => n.id === id);
    if (!existing) return;
    const updated: NotaPostadaRecord = { ...existing, pago: !existing.pago };
    setLocalNotasPostadas((prev) => prev.map((item) => (item.id === id ? updated : item)));
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, notaPostadaToCloudDoc(updated), ts).catch(
      captureAsyncError
    );
  };

  const handleDeleteNotaPostada = (id: string) => {
    if (!guardWrite()) return;
    setLocalNotasPostadas((prev) => prev.filter((item) => item.id !== id));
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(NOTAS_POSTADAS_ID_PREFIX)
      ? cleanId
      : `${NOTAS_POSTADAS_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleSaveNotaAlias = useCallback(
    (fullName: string, alias: string) => {
      if (!fullName || !alias) return;
      if (notasAliases[fullName] === alias) return;
      const nextAliases = { ...notasAliases, [fullName]: alias };
      setLocalNotasAliases(nextAliases);
      const ts = nowTimestamp();
      setLastUpdated(ts);
      void saveCloudRecord(
        legalizedDocsRef.current,
        configToCloudDoc(
          CLOUD_NOTAS_ALIASES_ID,
          nextAliases,
          'Apelidos de fornecedores (Notas Postadas)'
        ),
        ts,
        true
      ).catch(captureAsyncError);
    },
    [notasAliases, captureAsyncError]
  );

  const handleSaveManutencaoCorretivaImport = async (
    fileName: string,
    records: InteractiveOsRecord[]
  ) => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura.');
    }
    const payload: CloudManutencaoCorretivaImport = {
      fileName,
      importedAtIso: new Date().toISOString(),
      records,
    };
    const ts = nowTimestamp();
    setLastUpdated(ts);
    await saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(
        CLOUD_MANUTENCAO_CORRETIVA_IMPORT_ID,
        payload,
        `Planilha Corretiva: ${fileName} (${records.length} OS)`
      ),
      ts,
      true
    );
  };

  const handleClearManutencaoCorretivaImport = async () => {
    if (!guardWrite()) {
      throw new Error('Modo Visita: somente leitura.');
    }
    const ts = nowTimestamp();
    setLastUpdated(ts);
    await removeCloudRecord(
      legalizedDocsRef.current,
      CLOUD_MANUTENCAO_CORRETIVA_IMPORT_ID,
      ts
    );
  };

  const handleAddPreventiveRevision = (rev: PreventiveMaintenanceRecord) => {
    if (!guardWrite()) return;
    const cleanId = sanitizeFirestoreId(rev.id);
    const normalizedId = cleanId.startsWith(PLANO_PREV_REVISOES_ID_PREFIX)
      ? cleanId
      : `${PLANO_PREV_REVISOES_ID_PREFIX}${cleanId}`.slice(0, 120);
    const normalized: PreventiveMaintenanceRecord = { ...rev, id: normalizedId };
    setLocalPreventiveRevisions((prev) => [normalized, ...prev]);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      preventiveRevisionToCloudDoc(normalized),
      ts
    ).catch(captureAsyncError);
  };

  const handleDeletePreventiveRevision = (id: string) => {
    if (!guardWrite()) return;
    setLocalPreventiveRevisions((prev) => prev.filter((r) => r.id !== id));
    const ts = nowTimestamp();
    setLastUpdated(ts);
    const cleanId = sanitizeFirestoreId(id);
    const cloudId = cleanId.startsWith(PLANO_PREV_REVISOES_ID_PREFIX)
      ? cleanId
      : `${PLANO_PREV_REVISOES_ID_PREFIX}${cleanId}`.slice(0, 120);
    void removeCloudRecord(legalizedDocsRef.current, cloudId, ts).catch(captureAsyncError);
  };

  const handleAddPreventivePaleteira = (item: PreventivePaleteiraAsset) => {
    if (!guardWrite()) return;
    const cleanId = sanitizeFirestoreId(item.id);
    const normalizedId = cleanId.startsWith(PLANO_PREV_PALETEIRAS_ID_PREFIX)
      ? cleanId
      : `${PLANO_PREV_PALETEIRAS_ID_PREFIX}${cleanId}`.slice(0, 120);
    const normalized: PreventivePaleteiraAsset = { ...item, id: normalizedId };
    setLocalPreventivePaleteiras((prev) => [...prev, normalized]);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, paleteiraToCloudDoc(normalized), ts).catch(
      captureAsyncError
    );
  };

  const handleUpdatePreventivePaleteira = (item: PreventivePaleteiraAsset) => {
    if (!guardWrite()) return;
    const cleanId = sanitizeFirestoreId(item.id);
    const normalizedId = cleanId.startsWith(PLANO_PREV_PALETEIRAS_ID_PREFIX)
      ? cleanId
      : `${PLANO_PREV_PALETEIRAS_ID_PREFIX}${cleanId}`.slice(0, 120);
    const normalized: PreventivePaleteiraAsset = { ...item, id: normalizedId };
    setLocalPreventivePaleteiras((prev) =>
      prev.map((p) => (p.id === item.id || p.id === normalizedId ? normalized : p))
    );
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(legalizedDocsRef.current, paleteiraToCloudDoc(normalized), ts).catch(
      captureAsyncError
    );
  };

  const handleSavePreventivePeriodicity = (cfg: PreventivePeriodicityConfig) => {
    if (!guardWrite()) return;
    setLocalPreventivePeriodicity(cfg);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(
        CLOUD_PREV_PERIODICITY_ID,
        cfg,
        'Periodicidade Plano Preventivo 2.2.3.4.5'
      ),
      ts
    ).catch(captureAsyncError);
  };

  const handleChangeCameraStatus = (vehicleId: string, nextStatus: 'online' | 'offline') => {
    if (!guardWrite()) return;
    const nextCfg: CloudCameraConfig = {
      ...cameraConfig,
      statusByVehicle: {
        ...cameraConfig.statusByVehicle,
        [vehicleId]: nextStatus,
      },
    };
    setLocalCameraConfig(nextCfg);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(CLOUD_CAMERAS_CONFIG_ID, nextCfg, 'Câmeras da frota'),
      ts
    ).catch(captureAsyncError);
  };

  const handleChangeCameraCount = (vehicleId: string, nextCount: number) => {
    if (!guardWrite()) return;
    const nextCfg: CloudCameraConfig = {
      ...cameraConfig,
      countByVehicle: {
        ...cameraConfig.countByVehicle,
        [vehicleId]: nextCount,
      },
    };
    setLocalCameraConfig(nextCfg);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(CLOUD_CAMERAS_CONFIG_ID, nextCfg, 'Câmeras da frota'),
      ts
    ).catch(captureAsyncError);
  };

  const handleChangeCameraTriCheck = (vehicleId: string, nextCheck: CameraTriCheckState) => {
    if (!guardWrite()) return;
    const nextCfg: CloudCameraConfig = {
      ...cameraConfig,
      triCheckByVehicle: {
        ...(cameraConfig.triCheckByVehicle ?? {}),
        [vehicleId]: nextCheck,
      },
    };
    setLocalCameraConfig(nextCfg);
    const ts = nowTimestamp();
    setLastUpdated(ts);
    void saveCloudRecord(
      legalizedDocsRef.current,
      configToCloudDoc(CLOUD_CAMERAS_CONFIG_ID, nextCfg, 'Câmeras da frota'),
      ts
    ).catch(captureAsyncError);
  };

  const handleLogout = () => {
    setSettingsModalOpen(false);
    setModalOpen(false);
    setImportModalOpen(false);
    setIsLoggedIn(false);
  };

  if (!isLoggedIn) {
    return (
      <LoginScreen
        users={registeredUsers}
        onLogin={(user) => {
          setSessionBaseRole(user.role);
          setCurrentUserRole(user.role);
          setCurrentUserName(user.name);
          setCurrentUserMatricula(user.matricula);
          setSettingsModalOpen(false);
          setReadOnlyNotice(null);
          setIsLoggedIn(true);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#EEF3F9] text-slate-900">
        <Sidebar
          activeSection={activeSection}
          onSelectSection={(sec) => {
            if (sec === 'bloco-1') setBloco1Group(null);
            if (sec === 'bloco-2') setBloco2Group(null);
            if (sec === 'bloco-3') setBloco3Group(null);
            setActiveSection(sec);
          }}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onLogout={handleLogout}
          onOpenSettings={() => setSettingsModalOpen(true)}
          notasAlertCount={{
            dueToday: notasDueSummary.dueTodayCount,
            overdue: notasDueSummary.overdueCount,
          }}
          agendaAlertCount={{
            active: agendaOnlyAlertsSummary.activeCount,
            overdue: agendaOnlyAlertsSummary.overdueCount,
          }}
          dailyAlertCount={{
            pendingToday: dailyPendingTodayCount,
            urgent: dailyOnlyAlertsSummary.activeCount + dailyOnlyAlertsSummary.overdueCount,
          }}
          manutencoesPendingCount={manutencoesPendingCount}
          motosAlertCount={motosAlertCount}
        />

        <div className="flex-1 min-w-0 flex flex-col">
        <HeaderBar
          activeSection={activeSection}
          lastUpdated={lastUpdated}
          onSelectSection={setActiveSection}
          onToggleMenu={() => setMobileMenuOpen(true)}
          userRole={currentUserRole}
        />

        <main className="flex-1 flex flex-col px-4 py-2.5 sm:px-5 sm:py-2.5 w-full">
          {firestoreLoaded &&
            visibleAgendaBannerAlerts.length > 0 &&
            activeSection !== 'agenda' &&
            activeSection !== 'demandas-diarias' && (
              <div
                role="alert"
                className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-xs no-print"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-amber-950 min-w-0">
                    <span className="font-bold">
                      Agenda e Demandas ({visibleAgendaBannerAlerts.length}{' '}
                      {visibleAgendaBannerAlerts.length === 1 ? 'alerta ativo' : 'alertas ativos'}):
                    </span>{' '}
                    <span className="text-amber-900">
                      {visibleAgendaBannerAlerts
                        .slice(0, 2)
                        .map(
                          ({ evento, evaluation }) =>
                            `${evento.titulo} (${evento.hora} · ${evaluation.countdownLabel})`
                        )
                        .join(' | ')}
                      {visibleAgendaBannerAlerts.length > 2
                        ? ` +${visibleAgendaBannerAlerts.length - 2}`
                        : ''}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-auto">
                  {visibleAgendaBannerAlerts.some(({ evento }) => !evento.id.startsWith('daily:')) && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('agenda')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Abrir Agenda
                    </button>
                  )}
                  {visibleAgendaBannerAlerts.some(({ evento }) => evento.id.startsWith('daily:')) && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('demandas-diarias')}
                      className="px-3 py-1.5 rounded-lg bg-[#0231cc] hover:bg-[#012499] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Abrir Demandas Diárias
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const sigs = visibleAgendaBannerAlerts
                        .map((item) => item.evaluation.alertSignature)
                        .filter((s): s is string => Boolean(s));
                      handleDismissAgendaSigs(sigs);
                    }}
                    aria-label="Silenciar alertas atuais"
                    className="p-1.5 rounded-lg text-amber-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          {firestoreLoaded &&
            notasDueSummary.dueTodayCount > 0 &&
            activeSection !== 'notas-postadas' &&
            !dismissedDueBanner && (
              <div
                role="alert"
                className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-xs no-print"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="text-xs text-amber-950 min-w-0">
                    <span className="font-bold">
                      Alerta de Vencimento: {notasDueSummary.dueTodayCount}{' '}
                      {notasDueSummary.dueTodayCount === 1
                        ? 'nota vence hoje e está para vencer!'
                        : 'notas vencem hoje e estão para vencer!'}
                    </span>{' '}
                    <span className="text-amber-900">
                      (
                      {notasDueSummary.dueTodayItems
                        .slice(0, 3)
                        .map((n) => `${n.fornecedor} · ${n.tipo} ${n.numero} · R$ ${n.valor}`)
                        .join(' | ')}
                      {notasDueSummary.dueTodayCount > 3
                        ? ` +${notasDueSummary.dueTodayCount - 3}`
                        : ''}
                      )
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setActiveSection('notas-postadas')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Abrir Notas Postadas
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedDueBanner(true)}
                    aria-label="Dispensar aviso"
                    className="p-1.5 rounded-lg text-amber-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          {!firestoreLoaded ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-2xl bg-white border border-slate-200/90 p-10 min-h-[360px] text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="relative w-24 h-24 flex items-center justify-center mb-4">
                <div className="absolute inset-0 rounded-full border-[3.5px] border-blue-100" />
                <div className="absolute inset-0 rounded-full border-[3.5px] border-[#2455F5] border-t-transparent animate-spin" />
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#0231cc] via-[#0231cc] to-[#2455F5] flex items-center justify-center shadow-[0_6px_18px_rgba(2,49,204,0.28)]">
                  <PauBrasilTreeMark className="w-9 h-9 drop-shadow-sm" />
                </div>
              </div>
              <div className="text-sm tracking-[0.16em] text-[#0231cc] leading-none">
                <span className="font-light">PAU</span>
                <span className="font-extrabold">BRASIL</span>
              </div>
              <p className="text-xs font-medium text-slate-500 mt-2">
                Carregando dados do banco de dados...
              </p>
            </div>
          ) : (
            <>
              {activeSection === 'bloco-1' && (
                <Bloco1HubView
                  onSelectSection={setActiveSection}
                  vehiclesCount={vehicles.length}
                  gestaoDocumentosCount={gestaoDocumentosRows.length}
                  complianceCount={complianceChecks.length}
                  visualStandardsCount={visualStandardDocs.length}
                  safetyChecksCount={
                    safetyCheckDocs.length > 0
                      ? safetyCheckDocs.length
                      : SAFETY_CHECK_SEED_ROWS.length
                  }
                  outOfStandardPlanCount={planoForaPadraoDocs.length}
                  progressiveImprovementCount={melhoriaProgressivaDocs.length}
                  problemStratificationCount={problemStratificationCount}
                  updatedAssetChecklistCount={updatedAssetChecklistCount}
                  qualityIvPct={qualityIvPct}
                  repairIvPct={repairIvPct}
                  dtoCount={dtoCount}
                  activeGroup={bloco1Group}
                  onSelectGroup={setBloco1Group}
                />
              )}

              {activeSection === 'bloco-2' && (
                <Bloco2HubView
                  onSelectSection={setActiveSection}
                  activeGroup={bloco2Group}
                  onSelectGroup={setBloco2Group}
                />
              )}

              {activeSection === 'bloco-3' && (
                <Bloco3HubView
                  onSelectSection={setActiveSection}
                  activeGroup={bloco3Group}
                  onSelectGroup={setBloco3Group}
                />
              )}

              {activeSection === 'bloco-4' && (
                <Bloco4HubView
                  onSelectSection={setActiveSection}
                />
              )}

              {activeSection === 'ferramentas' && (
                <FerramentasHubView
                  onSelectSection={setActiveSection}
                  planosCount={planosAcao.length}
                  notasCount={notasPostadas.length}
                  notasAlertCount={{
                    dueToday: notasDueSummary.dueTodayCount,
                    overdue: notasDueSummary.overdueCount,
                  }}
                  agendaAlertCount={{
                    active: agendaOnlyAlertsSummary.activeCount,
                    overdue: agendaOnlyAlertsSummary.overdueCount,
                  }}
                  dailyAlertCount={{
                    pendingToday: dailyPendingTodayCount,
                    urgent:
                      dailyOnlyAlertsSummary.activeCount + dailyOnlyAlertsSummary.overdueCount,
                  }}
                  manutencoesPendingCount={manutencoesPendingCount}
                  inventarioCount={inventarioItems.length}
                  motosCount={motosData.records.length}
                  motosAlertCount={motosAlertCount}
                />
              )}

              {activeSection === 'plano-acao' && (
                <PlanoAcaoView
                  planos={planosAcao}
                  vehicles={vehicles}
                  firestoreError={planosAcaoError}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'notas-postadas' && (
                <NotasPostadasView
                  records={notasPostadas}
                  aliases={notasAliases}
                  onCreateRecord={handleCreateNotaPostada}
                  onUpdateRecord={handleUpdateNotaPostada}
                  onTogglePaidRecord={handleToggleNotaPostadaPaid}
                  onDeleteRecord={handleDeleteNotaPostada}
                  onSaveAlias={handleSaveNotaAlias}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'agenda' && (
                <AgendaView
                  eventos={allAgendaEventos}
                  nowMs={agendaNowMs}
                  soundEnabled={agendaSoundEnabled}
                  onToggleSound={handleToggleAgendaSound}
                  onCreateEvento={handleCreateAgendaEvento}
                  onUpdateEvento={handleUpdateAgendaEvento}
                  onDeleteEvento={handleDeleteAgendaEvento}
                  completedLog={agendaCompletedLog}
                  onUpdateCompletedLog={handleUpdateAgendaCompletedLog}
                  onNavigateSection={setActiveSection}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'demandas-diarias' && (
                <DailyDemandsView
                  dailyDemands={dailyDemands}
                  dailyHistory={dailyHistory}
                  nowMs={agendaNowMs}
                  soundEnabled={agendaSoundEnabled}
                  onToggleSound={handleToggleAgendaSound}
                  onCreateDailyDemand={handleCreateDailyDemand}
                  onUpdateDailyDemand={handleUpdateDailyDemand}
                  onDeleteDailyDemand={handleDeleteDailyDemand}
                  onToggleDailyDemandToday={handleToggleDailyDemandToday}
                  onDeleteDailyHistoryItem={handleDeleteDailyHistoryItem}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'manutencoes' && (
                <ManutencoesView
                  vehicles={vehicles}
                  manutencoes={manutencoes}
                  onCreateManutencao={handleCreateManutencao}
                  onUpdateManutencao={handleUpdateManutencao}
                  onDeleteManutencao={handleDeleteManutencao}
                  onChangeStatus={handleChangeManutencaoStatus}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'inventario' && (
                <InventarioView
                  items={inventarioItems}
                  onCreateItem={handleCreateInventarioItem}
                  onUpdateItem={handleUpdateInventarioItem}
                  onDeleteItem={handleDeleteInventarioItem}
                  onAdjustQuantidade={handleAdjustInventarioQuantidade}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'gestao-motos' && (
                <GestaoMotosView
                  records={motosData.records}
                  motoristas={motosData.motoristas}
                  onCreateRecord={handleCreateMotoRecord}
                  onUpdateRecord={handleUpdateMotoRecord}
                  onDeleteRecord={handleDeleteMotoRecord}
                  onImportData={handleImportMotoData}
                  onSaveMotoristas={handleSaveMotoMotoristas}
                  onClearAllRecords={handleClearMotosRecords}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'gestao-documentos' && (
                <GestaoDocumentosView
                  rows={gestaoDocumentosRows}
                  onSaveRows={handleSaveGestaoDocumentos}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'documentos-legalizados' && (
                <LegalizedDocumentsView
                  records={legalized111Docs}
                  vehicles={vehicles}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'processo-garantia' && (
                <ProcessGuaranteeView />
              )}

              {activeSection === 'laudo-vigilancia' && (
                <SanitaryLaudoView
                  records={sanitaryLaudoDocs}
                  vehicles={vehicles}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'check-conformidade' && (
                <ComplianceCheckView
                  records={complianceChecks}
                  vehicles={vehicles}
                  onAddRecords={handleAddComplianceChecks}
                  onUpdateRecord={handleUpdateComplianceCheck}
                  onDeleteRecord={handleDeleteComplianceCheck}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'padroes-equipamentos' && (
                <EquipmentStandardsView
                  records={equipmentStandardDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'padroes-visuais' && (
                <VisualStandardsView
                  records={visualStandardDocs}
                  vehicles={vehicles}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'lista-requisitos' && (
                <QualitySafetyRequirementsView
                  records={safetyCheckDocs}
                  blitzRecords={blitzEntregaDocs}
                  blitzPuxadaRecords={blitzPuxadaDocs}
                  blitzEmpilhadeiraRecords={blitzEmpilhadeiraDocs}
                  caminhoesRecords={caminhoesDocs}
                  puxadaCheckRecords={puxadaCheckDocs}
                  vehicles={vehicles}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'plano-acao-fora-padrao' && (
                <OutOfStandardActionPlanView
                  vehicles={vehicles}
                  planDocs={planoForaPadraoDocs}
                  visualStandardDocs={visualStandardDocs}
                  blitzEntregaDocs={blitzEntregaDocs}
                  blitzPuxadaDocs={blitzPuxadaDocs}
                  blitzEmpilhadeiraDocs={blitzEmpilhadeiraDocs}
                  caminhoesDocs={caminhoesDocs}
                  puxadaCheckDocs={puxadaCheckDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'melhoria-progressiva' && (
                <EquipmentStandardsView
                  records={melhoriaProgressivaDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  folder="MELHORIA PROGRESSIVA"
                  idPrefix="mp-"
                  headerTitle="1.3 · Item 2 — MELHORIA PROGRESSIVA"
                  headerSubtitle="Bloco 1 · Parte 1.3 · Item 2 — DPO Pilar Frota: Padrão Gestão de Checklists e documentos oficiais"
                  modalHeaderTitle="Anexar Documento — 1.3 · Item 2 — Melhoria Progressiva"
                  dropHeadline="Arraste e solte o arquivo Word (.docx) ou PDF aqui para salvar em 1.3 · Item 2 — MELHORIA PROGRESSIVA"
                  emptyTitle="Nenhum documento anexado em 1.3 · Item 2 — Melhoria Progressiva"
                  summaryAriaLabel="Resumo de Melhoria Progressiva"
                  defaultNotesPlaceholder="Ex.: DPO - Pilar Frota - Padrão Gestão de Checklists..."
                />
              )}

              {activeSection === 'politica-pecas' && (
                <EquipmentStandardsView
                  records={politicaPecasDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  folder="POLÍTICA DE PEÇAS E REPOSIÇÕES"
                  idPrefix="ppr-"
                  headerTitle="2.4 · Item 1 — POLÍTICA DE PEÇAS E REPOSIÇÕES"
                  headerSubtitle="Bloco 2 · Parte 2.4 · Item 1 — Política padrão de peças e reposições e documentos técnicos da frota (Word / PDF)"
                  modalHeaderTitle="Anexar Documento — 2.4 · Item 1 — Política de Peças e Reposições"
                  dropHeadline="Arraste e solte o arquivo Word (.docx) ou PDF aqui para salvar em 2.4 · Item 1 — POLÍTICA DE PEÇAS E REPOSIÇÕES"
                  emptyTitle="Nenhum documento anexado em 2.4 · Item 1 — Política de Peças e Reposições"
                  summaryAriaLabel="Resumo da Política de Peças e Reposições"
                  defaultNotesPlaceholder="Ex.: Política padrão de peças e reposições da frota..."
                />
              )}

              {activeSection === 'politica-inventario' && (
                <PoliticaInventarioView />
              )}

              {activeSection === 'ic-iv-pecas' && (
                <IcIvPecasView
                  records={icIvPecasDocs}
                  vehicles={vehicles}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'padrao-manutencao-corretiva' && (
                <EquipmentStandardsView
                  records={padraoManutencaoCorretivaDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  folder="PADRÃO MANUTENÇÃO CORRETIVA"
                  idPrefix="pmc-"
                  headerTitle="2.1.1 — PADRÃO DE MANUTENÇÃO CORRETIVA"
                  headerSubtitle="Bloco 2 · 2.1.1 — Padrões de manutenção corretiva definidos (Entrega e Puxada / Armazém — Word / PDF)"
                  modalHeaderTitle="Anexar Documento — 2.1.1 — Padrão de Manutenção Corretiva"
                  dropHeadline="Arraste e solte os arquivos Word (.docx) ou PDF aqui para salvar em 2.1.1 — PADRÃO DE MANUTENÇÃO CORRETIVA"
                  emptyTitle="Nenhum documento anexado em 2.1.1 — Padrão de Manutenção Corretiva"
                  summaryAriaLabel="Resumo do Padrão de Manutenção Corretiva"
                  defaultNotesPlaceholder="Ex.: DPO - Pilar Frota - Padrão Manutenção Corretiva (Entrega e Puxada / Armazém)..."
                />
              )}

              {activeSection === 'padrao-manutencao-preventiva' && (
                <EquipmentStandardsView
                  records={padraoManutencaoPreventivaDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  folder="PADRÃO MANUTENÇÃO PREVENTIVA"
                  idPrefix="pmp-"
                  headerTitle="2.2.1 — PADRÃO DE MANUTENÇÃO PREVENTIVA"
                  headerSubtitle="Bloco 2 · 2.2.1 — Padrões de manutenção preventiva definidos para a frota (Word / PDF)"
                  modalHeaderTitle="Anexar Documento — 2.2.1 — Padrão de Manutenção Preventiva"
                  dropHeadline="Arraste e solte os arquivos Word (.docx) ou PDF aqui para salvar em 2.2.1 — PADRÃO DE MANUTENÇÃO PREVENTIVA"
                  emptyTitle="Nenhum documento anexado em 2.2.1 — Padrão de Manutenção Preventiva"
                  summaryAriaLabel="Resumo do Padrão de Manutenção Preventiva"
                  defaultNotesPlaceholder="Ex.: DPO - Pilar Frota - Padrão de Manutenção Preventiva..."
                />
              )}

              {activeSection === 'padrao-socorro-rota' && (
                <EquipmentStandardsView
                  records={padraoSocorroRotaDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  folder="PADRÃO SOCORRO EM ROTA"
                  idPrefix="psr-"
                  headerTitle="2.3.1 — PADRÃO SOCORRO EM ROTA"
                  headerSubtitle="Bloco 2 · 2.3.1 — Padrão oficial de socorro em rota e atendimento emergencial da frota (Word / PDF)"
                  modalHeaderTitle="Anexar Documento — 2.3.1 — Padrão Socorro em Rota"
                  dropHeadline="Arraste e solte os arquivos Word (.docx) ou PDF aqui para salvar em 2.3.1 — PADRÃO SOCORRO EM ROTA"
                  emptyTitle="Nenhum documento anexado em 2.3.1 — Padrão Socorro em Rota"
                  summaryAriaLabel="Resumo do Padrão Socorro em Rota"
                  defaultNotesPlaceholder="Ex.: DPO - Pilar Frota - Padrão de Socorro em Rota..."
                />
              )}

              {activeSection === 'manutencoes-sistema-frota' && (
                <ManutencoesSistemaFrotaView
                  planos={planosAcao}
                  vehicles={vehicles}
                  persistedImport={cloudManutencaoCorretivaImport}
                  onSaveImportedSheet={handleSaveManutencaoCorretivaImport}
                  onClearImportedSheet={handleClearManutencaoCorretivaImport}
                  firestoreError={planosAcaoError}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'pasta-p-preventiva' && (
                <PastaPPreventivaView onSelectSection={setActiveSection} />
              )}

              {activeSection === 'plano-manutencao-preventiva-digital' && (
                <PlanoManutencaoDigitalView
                  vehicles={vehicles}
                  manutencoes={manutencoes}
                  revisions={preventiveRevisions}
                  paleteiras={preventivePaleteiras}
                  periodicity={preventivePeriodicity}
                  onAddRevision={handleAddPreventiveRevision}
                  onDeleteRevision={handleDeletePreventiveRevision}
                  onAddPaleteira={handleAddPreventivePaleteira}
                  onUpdatePaleteira={handleUpdatePreventivePaleteira}
                  onSavePeriodicity={handleSavePreventivePeriodicity}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'acompanhamento-socorro-rota' && (
                <SocorroEmRotaView
                  vehicles={vehicles}
                  records={socorrosRota}
                  onCreateRecord={handleCreateSocorroRota}
                  onUpdateRecord={handleUpdateSocorroRota}
                  onDeleteRecord={handleDeleteSocorroRota}
                  lastUpdated={lastUpdated}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'foco-cliente' && (
                <FocoClienteView
                  vehicles={vehicles}
                  records={focoClienteRecords}
                  onCreateRecord={handleCreateFocoCliente}
                  onUpdateRecord={handleUpdateFocoCliente}
                  onDeleteRecord={handleDeleteFocoCliente}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'acompanhamento-combustivel' && (
                <AcompanhamentoCombustivelView
                  vehicles={vehicles}
                  records={abastecimentos}
                  onCreateRecord={handleCreateAbastecimento}
                  onUpdateRecord={handleUpdateAbastecimento}
                  onDeleteRecord={handleDeleteAbastecimento}
                  onBulkDeleteRecords={handleBulkDeleteAbastecimentos}
                  onImportRecords={handleImportAbastecimentos}
                  lastUpdated={lastUpdated}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'controle-orcamento-custos' && (
                <ControleOrcamentoCustosView
                  vehicles={vehicles}
                  persistedImport={cloudManutencaoCorretivaImport}
                  onOpenManutencoes2123={() => setActiveSection('manutencoes-sistema-frota')}
                />
              )}

              {activeSection === 'estratificacao-problemas' && (
                <ProblemStratificationView
                  vehicles={vehicles}
                  blitzEntregaDocs={blitzEntregaDocs}
                  blitzPuxadaDocs={blitzPuxadaDocs}
                  blitzEmpilhadeiraDocs={blitzEmpilhadeiraDocs}
                  caminhoesDocs={caminhoesDocs}
                  puxadaCheckDocs={puxadaCheckDocs}
                  estratificacaoDocs={estratificacaoDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'checklist-atualizado-ativos' && (
                <UpdatedAssetChecklistView
                  vehicles={vehicles}
                  checklistDocs={checklistAtivosDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'qualidade-iv' && (
                <QualityIvView
                  vehicles={vehicles}
                  complianceChecks={complianceChecks}
                  safetyCheckDocs={safetyCheckDocs}
                  visualStandardDocs={visualStandardDocs}
                  blitzEntregaDocs={blitzEntregaDocs}
                  blitzPuxadaDocs={blitzPuxadaDocs}
                  blitzEmpilhadeiraDocs={blitzEmpilhadeiraDocs}
                  caminhoesDocs={caminhoesDocs}
                  puxadaCheckDocs={puxadaCheckDocs}
                  estratificacaoDocs={estratificacaoDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                />
              )}

              {activeSection === 'tempo-reparo-iv' && (
                <RepairIvView
                  vehicles={vehicles}
                  blitzEntregaDocs={blitzEntregaDocs}
                  blitzPuxadaDocs={blitzPuxadaDocs}
                  blitzEmpilhadeiraDocs={blitzEmpilhadeiraDocs}
                  caminhoesDocs={caminhoesDocs}
                  puxadaCheckDocs={puxadaCheckDocs}
                  estratificacaoDocs={estratificacaoDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                />
              )}

              {activeSection === 'dto' && (
                <DtoView
                  vehicles={vehicles}
                  dtoDocs={dtoDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                />
              )}

              {activeSection === 'descarte-oleo-pneu' && <WasteOilTireView />}

              {activeSection === 'conformidade-documental' && (
                <DocumentConformityView
                  vehicles={vehicles}
                  documents={documents}
                  complianceChecks={complianceChecks}
                  blockRecords={parsedBlockRecords}
                  conformityDocs={conformidadeDocs}
                  onAddRecords={handleAddLegalizedDocs}
                  onUpdateRecord={handleUpdateLegalizedDoc}
                  onDeleteRecord={handleDeleteLegalizedDoc}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'visao-geral' && (
                <OverviewView
                  vehicles={vehicles}
                  documents={documents}
                  evidences={evidences}
                  filters={filters}
                  selectedVehicleId={selectedVehicleId}
                  onFiltersChange={setFilters}
                  onSelectVehicle={setSelectedVehicleId}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onNavigate={setActiveSection}
                  onEditVehicle={(v) => {
                    if (!guardWrite()) return;
                    setEditingVehicle(v);
                    setModalOpen(true);
                  }}
                  onUpdateVehiclePhoto={handleUpdateVehiclePhoto}
                  onAddVehicle={() => {
                    if (!guardWrite()) return;
                    setEditingVehicle(null);
                    setModalOpen(true);
                  }}
                  onOpenImportModal={() => {
                    if (!guardWrite()) return;
                    setImportModalOpen(true);
                  }}
                  onLoadDefaultFleet={handleLoadDefaultFleet}
                  cameraStatusByVehicle={cameraConfig.statusByVehicle}
                  cameraCountByVehicle={cameraConfig.countByVehicle}
                  cameraTriCheckByVehicle={cameraConfig.triCheckByVehicle}
                  onChangeCameraStatus={handleChangeCameraStatus}
                  onChangeCameraCount={handleChangeCameraCount}
                  onChangeCameraTriCheck={handleChangeCameraTriCheck}
                  onToggleDocStatus={handleToggleVehicleDocStatus}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'cadastro' && (
                <FleetRegistryView
                  vehicles={vehicles}
                  onAddVehicle={() => {
                    if (!guardWrite()) return;
                    setEditingVehicle(null);
                    setModalOpen(true);
                  }}
                  onImportPlanilha={() => {
                    if (!guardWrite()) return;
                    setImportModalOpen(true);
                  }}
                  onLoadDefaultFleet={handleLoadDefaultFleet}
                  onClearAllFleet={handleClearAllData}
                  onEditVehicle={(v) => {
                    if (!guardWrite()) return;
                    setEditingVehicle(v);
                    setModalOpen(true);
                  }}
                  onDeleteVehicle={handleDeleteVehicle}
                  onToggleStatus={handleToggleVehicleStatus}
                  onInspectVehicle={(id) => {
                    setSelectedVehicleId(id);
                    setActiveSection('visao-geral');
                  }}
                />
              )}

              {activeSection === 'bloqueios' && (
                <VehicleBlockView
                  vehicles={vehicles}
                  documents={documents}
                  blockDocs={bloqueioDocs}
                  onLockVehicle={handleLockVehicle}
                  onUnlockVehicle={handleUnlockVehicle}
                  onDeleteBlockRecord={handleDeleteBlockRecord}
                  onMarkAlertRegular={handleMarkBlockAlertRegular}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'documentos' && (
                <DocumentsView
                  documents={documents}
                  vehicles={vehicles}
                  onUpdateDocument={handleUpdateDocument}
                  onAddDocument={handleAddDocument}
                />
              )}

              {activeSection === 'evidencias' && (
                <EvidencesView
                  evidences={evidences}
                  onToggleEvidenceField={handleToggleEvidenceField}
                  readOnly={currentUserRole === 'visita'}
                  onReadOnlyBlocked={() => {
                    guardWrite();
                  }}
                />
              )}

              {activeSection === 'checklists' && (
                <ChecklistsView
                  vehicles={vehicles}
                  selectedVehicleId={selectedVehicleId}
                  onSelectVehicle={setSelectedVehicleId}
                  onToggleChecklistItem={handleToggleChecklistItem}
                  onMarkAllChecklist={handleMarkAllChecklist}
                />
              )}
            </>
          )}
        </main>
        </div>

      <VehicleModal
        isOpen={modalOpen}
        editingVehicle={editingVehicle}
        documents={documents}
        onClose={() => {
          setModalOpen(false);
          setEditingVehicle(null);
        }}
        onSave={handleSaveVehicle}
      />

      <ImportFleetModal
        isOpen={importModalOpen}
        existingCount={vehicles.length}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleImportVehicles}
      />

      <UserSettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        users={registeredUsers}
        onAddUser={handleAddUser}
        onDeleteUser={handleDeleteUser}
        currentRole={currentUserRole}
        sessionBaseRole={sessionBaseRole}
        currentUserName={currentUserName}
        currentUserMatricula={currentUserMatricula}
        onSwitchRole={handleSwitchRole}
        onLogout={handleLogout}
      />

      {readOnlyNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[80] flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-lg"
        >
          <Lock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{readOnlyNotice}</span>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
