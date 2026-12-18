export type VehicleCategory =
  | 'Caminhão'
  | 'Carga Semi-Reboque'
  | 'Empilhadeira'
  | 'Frota Leve'
  | 'Tração Caminhão Trator';

export type Sector =
  | 'Distribuição'
  | 'Vendas'
  | 'Puxada'
  | 'Armazém'
  | 'Marketing';

export type Company =
  | 'Pau Brasil Matriz'
  | 'Pau Brasil Brejo'
  | 'Terceirizados';

export type VehicleStatus = 'Ativo' | 'Parado';

export type OwnershipType = 'Próprio' | 'Terceiro';

export type DocumentStatus = 'Regular' | 'A vencer' | 'Vencido';

export type DocumentType =
  | 'CRLV'
  | 'IPVA'
  | 'Cronotacógrafo'
  | 'ANTT'
  | 'Alvará Vigilância Sanitária'
  | 'Extintor';

export type ChecklistKey =
  | 'macaco'
  | 'chaveRoda'
  | 'caboForca'
  | 'pinoCambao'
  | 'triangulo'
  | 'extintor'
  | 'cofre'
  | 'tacografo'
  | 'step'
  | 'plataforma'
  | 'estribo'
  | 'kitErgonomico'
  | 'sensorCinto'
  | 'cones'
  | 'pneus';

export interface ChecklistDefinition {
  key: ChecklistKey;
  label: string;
}

export interface VehicleDocumentRecord {
  id: string;
  vehicleId: string;
  plate: string;
  model: string;
  sector: Sector;
  type: DocumentType;
  status: DocumentStatus;
  expiryDate: string; // DD/MM/YYYY
  protocol: string;
  responsible: string;
}

export interface VehicleEvidenceRecord {
  vehicleId: string;
  plate: string;
  model: string;
  sector: Sector;
  crlv: boolean;
  cnt: boolean;
  antt: boolean;
  crlvFile?: string;
  cntFile?: string;
  anttFile?: string;
  updatedAt: string;
}

export interface Vehicle {
  id: string;
  plate: string;
  fleetNumber: string;
  typeCode: string;
  category: VehicleCategory;
  sector: Sector;
  company: Company;
  status: VehicleStatus;
  manufacturer: string;
  model: string;
  manufacturerModel: string;
  axles: string;
  yearFab: number;
  yearMod: number;
  color: string;
  logoBrand: string;
  operationYear: string;
  kmOrHours: number;
  unit: 'km' | 'h';
  bodywork: string;
  tare: string;
  pbt: string;
  ownership: OwnershipType;
  hbFrota: boolean;
  renavam: string;
  chassi: string;
  extinguisherSerial: string;
  tankCapacity: string;
  capacityPallets: string;
  cargoCapacity: string;
  fuelType: string;
  status2: string;
  fipeValue: number;
  currentValue: number;
  fipeCode: string;
  fleetAgeYears: string;
  replacementTermYears: string;
  replacementTermKmHours: string;
  expectedReplacementMonthYear: string;
  purchaseYear: string;
  fleetAgeYearMonths: string;
  finalStatus: string;
  expiryDates: {
    crlv: string;
    ipva: string;
    antt: string;
    cnt: string;
    alvaraSanitario: string;
    extintor: string;
    cronotacografo: string;
  };
  checklist: Record<ChecklistKey, boolean>;
  photoUrl: string;
  periodBucket: '30d' | '6m' | '12m';
  lastUpdated: string;
}

export interface Driver {
  id: string;
  name: string;
  cnh: string;
  cnhCategory: 'A' | 'B' | 'C' | 'D' | 'E' | 'AB' | 'AE';
  cnhExpiry: string;
  phone: string;
  sector: Sector;
  assignedPlates: string[];
  status: 'Ativo' | 'Férias' | 'Afastado';
}

export type LegalizedFolderName =
  | 'ANTT'
  | 'CONTRATO DE LOCAÇÃO VEICULAR'
  | 'CRLV'
  | 'CRONOTACÓGRAFOS'
  | 'LAUDO DE VIGILÂNCIA SANITÁRIA'
  | 'PADRÕES DE EQUIPAMENTOS'
  | 'PADRÕES VISUAIS'
  | 'CHECK DE SEGURANÇA'
  | 'BLITZ DE ENTREGA'
  | 'BLITZ DE PUXADA'
  | 'BLITZ EMPILHADEIRA'
  | 'CAMINHÕES'
  | 'PUXADA'
  | 'MELHORIA PROGRESSIVA'
  | 'ESTRATIFICAÇÃO PROBLEMAS'
  | 'DTO'
  | 'RECIBOS'
  | 'POLÍTICA DE PEÇAS E REPOSIÇÕES'
  | 'IC IV PEÇAS'
  | 'PADRÃO MANUTENÇÃO CORRETIVA'
  | 'PADRÃO MANUTENÇÃO PREVENTIVA'
  | 'PADRÃO SOCORRO EM ROTA'
  | 'BLOQUEIO DOCUMENTAL'
  | 'CONFORMIDADE DOCUMENTAL'
  | 'PLANO FORA DO PADRÃO'
  | 'CHECKLIST ATIVOS'
  | 'SOCORRO EM ROTA'
  | 'FOCO CLIENTE'
  | 'MANUTENÇÕES'
  | 'DEMANDAS DIÁRIAS'
  | 'HISTÓRICO DIÁRIO'
  | 'AGENDA EVENTOS'
  | 'NOTAS POSTADAS'
  | 'PLANO PREVENTIVO REVISÕES'
  | 'PLANO PREVENTIVO PALETEIRAS'
  | 'ABASTECIMENTO COMBUSTÍVEL'
  | 'INVENTÁRIO'
  | 'WORKSPACE CONFIG';

export type BlitzKind = 'entrega' | 'puxada' | 'empilhadeira';

export type BlitzItemStatus = 'OK' | 'NOK' | 'NA';

export type BlitzZoneKey =
  | 'cabine'
  | 'frente'
  | 'bau'
  | 'traseira'
  | 'pneus'
  | 'eletrica'
  | 'torre'
  | 'sinalizacao';

export interface BlitzZoneDef {
  key: BlitzZoneKey;
  label: string;
  shortLabel: string;
}

export interface BlitzChecklistItemDef {
  id: string;
  zone: BlitzZoneKey;
  label: string;
}

export type BlitzEntregaItemDef = BlitzChecklistItemDef;

export interface BlitzInspectionPayload {
  id: string;
  displayId: string;
  mes: ComplianceMonth;
  criador: string;
  data: string;
  hora: string;
  percentual: number;
  mapa: string;
  placa: string;
  nome: string;
  cpf: string;
  momento?: StratifiedProblemMoment;
  items: Record<string, BlitzItemStatus>;
}

export type BlitzEntregaPayload = BlitzInspectionPayload;

export type CaminhoesZoneKey =
  | 'cabine'
  | 'frontal'
  | 'bau'
  | 'traseira'
  | 'pneus'
  | 'extras';

export interface CaminhoesCheckColumnDef {
  id: string;
  zone: CaminhoesZoneKey;
  tipo: string;
  item: string;
  classificacao: string;
  gravidade: string;
}

export interface CaminhoesCheckPayload {
  id: string;
  mes: ComplianceMonth;
  placa: string;
  data: string;
  responsavel: string;
  percentual: number;
  momento?: StratifiedProblemMoment;
  items: Record<string, BlitzItemStatus>;
}

export type PuxadaZoneKey =
  | 'cabine'
  | 'frontal'
  | 'sider'
  | 'plataforma'
  | 'traseira'
  | 'pneus'
  | 'extras';

export interface PuxadaCheckColumnDef {
  id: string;
  zone: PuxadaZoneKey;
  tipo: string;
  item: string;
  classificacao: string;
  gravidade: string;
}

export interface PuxadaCheckPayload {
  id: string;
  mes: ComplianceMonth;
  placa: string;
  data: string;
  responsavel: string;
  percentual: number;
  momento?: StratifiedProblemMoment;
  items: Record<string, BlitzItemStatus>;
}

export type SafetyCheckOperation = 'ENTREGA' | 'PUXADA' | 'ARMAZÉM';

export type SafetyCheckMonthKey =
  | 'jan'
  | 'fev'
  | 'mar'
  | 'abr'
  | 'mai'
  | 'jun'
  | 'jul'
  | 'ago'
  | 'set'
  | 'out'
  | 'nov'
  | 'dez';

export interface SafetyCheckRowPayload {
  id: string;
  operation: SafetyCheckOperation;
  unit: string;
  plate: string;
  months: Partial<Record<SafetyCheckMonthKey, number | null>>;
  notes?: string;
}

export type CrlvSubfolderName = 'ENTREGA' | 'FROTA LEVE' | 'PUXADA';

export type VisualStandardScope = 'frota' | 'equipamentos';

export type VisualCheckStatus = 'CONFORME' | 'BLOQUEIO' | 'NA';

export interface VisualChecklistItemDef {
  id: string;
  order: number;
  name: string;
  application: string;
  severity: 'SEGURANÇA – BLOQUEIO' | 'QUALIDADE – BLOQUEIO';
  anomaly: string;
  imageUrl?: string;
}

export interface VisualCheckItemResponse {
  status: VisualCheckStatus;
  note?: string;
}

export interface VisualValidationPayload {
  scope: VisualStandardScope;
  assetLabel: string;
  modalType: string;
  inspector: string;
  validatedAt: string;
  generalNotes?: string;
  items: Record<string, VisualCheckItemResponse>;
}

export interface LegalizedDocumentRecord {
  id: string;
  folder: LegalizedFolderName;
  subfolder?: CrlvSubfolderName | '';
  fileName: string;
  fileType: string;
  fileSize: number;
  plate: string;
  expiryDate: string;
  referenceDate: string;
  notes: string;
  uploadedAt: string;
  fileDataUrl?: string;
}

export type ComplianceDocStatus = 'OK' | 'NOK' | 'N/A';

export type ComplianceOperation = 'ENTREGA' | 'PUXADA' | 'FROTA LEVE';

export type ComplianceMonth =
  | 'JANEIRO'
  | 'FEVEREIRO'
  | 'MARÇO'
  | 'ABRIL'
  | 'MAIO'
  | 'JUNHO'
  | 'JULHO'
  | 'AGOSTO'
  | 'SETEMBRO'
  | 'OUTUBRO'
  | 'NOVEMBRO'
  | 'DEZEMBRO';

export interface ComplianceCheckRecord {
  id: string;
  month: ComplianceMonth;
  operation: ComplianceOperation;
  checkDate: string; // DD/MM/YYYY
  unit: string;
  plate: string;
  crlvAno: ComplianceDocStatus;
  cronotacografo: ComplianceDocStatus;
  antt: ComplianceDocStatus;
  contratoLocacao: ComplianceDocStatus;
  notes: string;
}

export type NavSection =
  | 'bloco-1'
  | 'bloco-2'
  | 'bloco-3'
  | 'bloco-4'
  | 'ferramentas'
  | 'plano-acao'
  | 'notas-postadas'
  | 'agenda'
  | 'demandas-diarias'
  | 'manutencoes'
  | 'gestao-motos'
  | 'documentos-legalizados'
  | 'processo-garantia'
  | 'laudo-vigilancia'
  | 'check-conformidade'
  | 'padroes-equipamentos'
  | 'padroes-visuais'
  | 'lista-requisitos'
  | 'melhoria-progressiva'
  | 'estratificacao-problemas'
  | 'qualidade-iv'
  | 'tempo-reparo-iv'
  | 'dto'
  | 'visao-geral'
  | 'cadastro'
  | 'bloqueios'
  | 'documentos'
  | 'evidencias'
  | 'checklists'
  | 'politica-pecas'
  | 'politica-inventario'
  | 'ic-iv-pecas'
  | 'padrao-manutencao-corretiva'
  | 'padrao-manutencao-preventiva'
  | 'pasta-p-preventiva'
  | 'plano-manutencao-preventiva-digital'
  | 'padrao-socorro-rota'
  | 'acompanhamento-socorro-rota'
  | 'manutencoes-sistema-frota'
  | 'conformidade-documental'
  | 'plano-acao-fora-padrao'
  | 'checklist-atualizado-ativos'
  | 'descarte-oleo-pneu'
  | 'foco-cliente'
  | 'acompanhamento-combustivel'
  | 'controle-orcamento-custos'
  | 'inventario'
  | 'gestao-documentos';

export type ManagementToolType =
  | 'PDCA'
  | '5W2H'
  | 'Ishikawa (6M)'
  | '5 Porquês'
  | 'Matriz GUT';

export type ConformityReviewStatus = 'Em andamento' | 'Concluída' | 'Validada DPO';

export interface DocumentConformitySnapshot {
  id: string;
  month: ComplianceMonth;
  referenceDate: string;
  totalChecked: number;
  nonCompliantCount: number;
  nonConformityPct: number;
  mainDriverDoc: string;
  notes: string;
  source: 'manual' | 'auto';
}

export interface DocumentConformityReview {
  id: string;
  month: ComplianceMonth;
  reviewDate: string;
  tool: ManagementToolType;
  focusDoc: string;
  ncPctAtReview: string;
  responsible: string;
  status: ConformityReviewStatus;
  rootCause: string;
  actionPlan: string;
  verificationResult: string;
  fileName?: string;
  fileType?: string;
  fileDataUrl?: string;
}

export interface DocumentConformityConfig {
  id?: string;
  targetMaxNcPct: number;
  ownerName: string;
}

export type OutOfStandardOrigin =
  | '1.2 · Item 2 (Padrões Visuais)'
  | '1.2 · Item 3 (Blitz / Check)'
  | '1.2 · Item 1 (Equipamentos)'
  | 'Outro (1.2)';

export type OutOfStandardSeverity = 'Bloqueio Imediato' | 'Grave' | 'Leve/Médio';

export type OutOfStandardPlanStatus =
  | 'Em aberto'
  | 'Em andamento'
  | 'Concluído'
  | 'Cancelado';

export interface OutOfStandardActionPlan {
  id: string;
  plate: string;
  origin: OutOfStandardOrigin;
  severity: OutOfStandardSeverity;
  status: OutOfStandardPlanStatus;
  itemOutOfStandard: string;
  rootCause: string;
  correctiveAction: string;
  responsible: string;
  dueDate: string; // DD/MM/YYYY
  completedAt: string;
  createdAt: string;
  linkedKey?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileDataUrl?: string;
}

export interface DetectedOutOfStandardItem {
  key: string;
  plate: string;
  sourceLabel: string;
  origin: OutOfStandardOrigin;
  itemName: string;
  detail: string;
  severity: OutOfStandardSeverity;
  date: string;
  linkedPlan?: OutOfStandardActionPlan;
}

export type AssetChecklistCategory =
  | 'Lasers & Luzes de Segregação'
  | 'Câmeras, Sensores & Telemetria'
  | 'Segurança Ativa & Bloqueios'
  | 'Iluminação LED & Energia';

export type AssetChecklistModalType =
  | 'Entrega (Caminhão)'
  | 'Puxada (Carreta/Cavalo)'
  | 'Armazém (Empilhadeira)'
  | 'Frota Leve';

export interface UpdatedAssetChecklistItemDef {
  id: string;
  code: string;
  category: AssetChecklistCategory;
  name: string;
  description: string;
  modals: AssetChecklistModalType[];
  severity: 'Bloqueio Imediato' | 'Grave' | 'Leve/Médio';
  isCustom?: boolean;
  active?: boolean;
}

export interface UpdatedAssetInspectionEntry {
  id: string;
  plate: string;
  modal: AssetChecklistModalType;
  month: ComplianceMonth;
  inspectionDate: string;
  inspector: string;
  generalNotes: string;
  items: Record<string, BlitzItemStatus>;
  itemNotes?: Record<string, string>;
  percentual: number;
  okCount: number;
  nokCount: number;
  naCount: number;
}

export type DocumentBlockReason = 'Vencido' | 'Perdido' | 'Roubado';

export type VehicleBlockStatus = 'Bloqueado' | 'Regularizado';

export interface VehicleBlockRecord {
  id: string;
  vehicleId: string;
  plate: string;
  docType: string;
  reason: DocumentBlockReason;
  blockStatus: VehicleBlockStatus;
  protocol: string;
  responsible: string;
  observation: string;
  blockedAt: string;
  regularizedAt: string;
  regularizedNotes: string;
  fileName?: string;
  fileType?: string;
  fileDataUrl?: string;
}

export interface SistemaManutencaoRecord {
  id: string;
  razaoSocial: string;
  nome: string;
  numeroOs: string;
  emissaoOs: string;
  detalhamentoConclusaoOs: string;
  unidadeNegocio: string;
  tipoParada: string;
  placa: string;
  numeroFrota: string;
  fabricanteVeiculo: string;
  modeloVeiculo: string;
  afericaoAbertura: string;
  statusOs: string;
  dataEncerramento: string;
  afericaoEncerramento: string;
  tipoExecucao: string;
  prazoConclusao: string;
  diasEmAtraso: string;
  fornecedor: string;
  numeroServico: string;
  sequencia: string;
  componente: string;
  servico: string;
  statusServico: string;
  executorServico: string;
  detalhamento: string;
  numeroChecklist: string;
  observacaoChecklist: string;
  docDespesa: string;
  numeroDocDespesa: string;
  serieDocDespesa: string;
  emissaoDespesa: string;
  competencia: string;
  produtoServico: string;
  quantidade: string;
  valorUnitario: string;
  valorTotal: string;
  statusIntegracao: string;
  prioridade: string;
}

export type TipoManutencaoPlano =
  | 'Corretiva'
  | 'Preventiva'
  | 'Preditiva'
  | 'Socorro em rota'
  | 'Pneus'
  | 'Checklist NOK'
  | 'Outros';

export type StatusAcao5W2H = 'Concluída' | 'Em andamento' | 'Planejada';

export type StatusPlanoGeral = 'Em andamento' | 'Concluído' | 'Atrasado';

export interface Acao5W2H {
  o_que: string;
  por_que: string;
  como: string;
  responsavel: string;
  onde: string;
  inicio: string; // AAAA-MM-DD
  termino: string; // AAAA-MM-DD ou ''
  custo: string;
  status: StatusAcao5W2H;
}

export interface PlanoAcaoGenerated {
  titulo: string;
  problema: string;
  causa_raiz: string;
  acoes: Acao5W2H[];
  acao_preventiva: string;
  indicador_acompanhamento: string;
  resultado_esperado: string;
}

export interface PlanoAcaoDraft extends PlanoAcaoGenerated {
  veiculo: string;
  tipoManutencao: TipoManutencaoPlano;
  dataInicio: string; // AAAA-MM-DD
  dataTermino: string; // AAAA-MM-DD ou ''
  descricaoServico: string;
  fotoEvidencia?: string; // data URL base64 comprimida
  fotoNome?: string;
}

export interface PlanoAcaoRecord extends PlanoAcaoDraft {
  id: string;
  ownerId: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type StratifiedProblemCriticality = 'IMEDIATA' | 'ALTA' | 'MÉDIA';

export type StratifiedProblemEquipment =
  | 'Caminhão'
  | 'Cavalo Mecânico'
  | 'Empilhadeira';

export type StratifiedProblemCostCenter = 'Entrega' | 'Puxada' | 'Armazém';

export type StratifiedProblemMoment = 'Saída' | 'Retorno';

export type StratifiedProblemCategory = 'Segurança' | 'Qualidade';

export type StratifiedMonthShort =
  | 'JAN'
  | 'FEV'
  | 'MAR'
  | 'ABR'
  | 'MAI'
  | 'JUN'
  | 'JUL'
  | 'AGO'
  | 'SET'
  | 'OUT'
  | 'NOV'
  | 'DEZ';

export interface StratifiedProblemRecord {
  id: string;
  sourceKind: 'blitz' | 'mensal' | 'manual' | 'seed';
  sourceLabel: string;
  isEditable: boolean;
  month: StratifiedMonthShort;
  date: string;
  plate: string;
  equipment: StratifiedProblemEquipment;
  costCenter: StratifiedProblemCostCenter;
  driverOrOperator: string;
  occurrenceType: string;
  itemName: string;
  category: StratifiedProblemCategory;
  criticality: StratifiedProblemCriticality;
  moment: StratifiedProblemMoment;
  resolutionDays: number;
  resolved: boolean;
  details: string;
}

export type AgendaCategoria =
  | 'Operacional'
  | 'Manutenção'
  | 'Reunião'
  | 'Vencimento'
  | 'Outro';

export interface AgendaEventoDraft {
  titulo: string;
  descricao: string;
  data: string; // YYYY-MM-DD
  hora: string; // HH:MM
  alertasAntesMinutos: number[]; // ex.: [15, 60, 1440]
  categoria: AgendaCategoria;
  concluido: boolean;
}

export interface AgendaEventoRecord extends AgendaEventoDraft {
  id: string;
  ownerId: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface AgendaDemandaDiariaDraft {
  titulo: string;
  descricao: string;
  hora: string; // HH:MM (início do intervalo)
  horaFim: string; // HH:MM (fim / prazo do intervalo)
  alertasAntesMinutos: number[];
  categoria: AgendaCategoria;
}

export interface AgendaDemandaDiariaRecord extends AgendaDemandaDiariaDraft {
  id: string;
  completedDates: string[]; // ['YYYY-MM-DD', ...]
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AgendaDemandaConclusaoRecord {
  id: string; // `${demandId}:${dateIso}`
  demandId: string;
  titulo: string;
  descricao: string;
  categoria: AgendaCategoria;
  horaProgramada: string;
  horaInicioProgramada?: string;
  horaFimProgramada?: string;
  withinInterval?: boolean;
  dateIso: string; // YYYY-MM-DD
  completedAtIso: string; // ISO timestamp
}

export type ManutencaoSolicitacaoTipo =
  | 'Corretiva'
  | 'Preventiva'
  | 'Preditiva'
  | 'Elétrica'
  | 'Pneumática / Freios'
  | 'Pneus'
  | 'Baú / Carroceria'
  | 'Outros';

export type ManutencaoSolicitacaoPrioridade = 'Urgente' | 'Alta' | 'Normal';

export type ManutencaoSolicitacaoStatus = 'Pendente' | 'Em Execução' | 'Concluída';

export interface ManutencaoFotoItem {
  id: string;
  dataUrl: string;
  fileName: string;
  addedAtIso: string;
}

export interface ManutencaoSolicitacaoDraft {
  vehicleId: string;
  plate: string;
  fleetNumber: string;
  vehicleModel: string;
  vehicleCategory: string;
  vehicleSector: string;
  titulo: string;
  descricao: string;
  tipo: ManutencaoSolicitacaoTipo;
  prioridade: ManutencaoSolicitacaoPrioridade;
  dataPrevista: string; // YYYY-MM-DD ou ''
  responsavel: string;
  fotos: ManutencaoFotoItem[];
  status: ManutencaoSolicitacaoStatus;
}

export interface ManutencaoSolicitacaoRecord extends ManutencaoSolicitacaoDraft {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
}

export type PreventiveGroupKey =
  | 'Distribuição'
  | 'Puxada'
  | 'Empilhadeiras'
  | 'Paleteiras';

export type PreventiveAssetStatus = 'Em dia' | 'Próximo' | 'Vencido';

export type PreventiveCriterionSource =
  | 'KM'
  | 'Horas'
  | 'Legislação'
  | 'Fabricante'
  | 'Histórico';

export interface PreventiveGroupCycleRule {
  kmPlano: number; // 0 = não se aplica
  horasPlano: number; // 0 = não se aplica
  legislacaoMeses: number; // 0 = não se aplica (prazo legal/normativo)
  fabricanteKm: number; // 0 = não se aplica
  fabricanteHoras: number; // 0 = não se aplica
  fabricanteMeses: number; // 0 = não se aplica
  historicoKm: number; // 0 = não se aplica
  historicoHoras: number; // 0 = não se aplica
  historicoMeses: number; // 0 = não se aplica
  useObservedHistory: boolean; // considera menor intervalo observado no histórico real
}

export interface PreventivePaleteiraAsset {
  id: string;
  code: string; // Ex: PLT001
  model: string;
  sector: string;
  status: 'Ativo' | 'Parado';
  lastRevisionDate: string; // YYYY-MM-DD ou ''
}

export interface PreventiveMaintenanceRecord {
  id: string;
  assetId: string;
  plate: string;
  group: PreventiveGroupKey;
  assetType: string;
  revisionDate: string; // YYYY-MM-DD
  meterReading: number; // km ou horas no momento da revisão
  meterUnit: 'km' | 'h' | 'meses';
  nextDueMeter?: number;
  nextDueDate?: string; // YYYY-MM-DD
  strictestCriterion?: PreventiveCriterionSource;
  services: string[];
  executor: string;
  notes: string;
  createdAtIso: string;
}

export interface PreventivePeriodicityConfig {
  groups: Record<PreventiveGroupKey, PreventiveGroupCycleRule>;
}

export type SocorroCategoria = 'Mecânica' | 'Elétrica' | 'Pneus' | 'Outros';

export interface SocorroEmRotaDraft {
  vehicleId: string;
  plate: string;
  fleetNumber: string;
  vehicleModel: string;
  region: string;
  driverName: string;
  occurredDate: string; // YYYY-MM-DD
  categoria: SocorroCategoria;
  defeito: string;
  causaRaiz: string;
  chegadaMinutos: number;
  atendimentoMinutos: number;
  custoTotal: number;
  distanciaKm: number;
  volumeDevolvidoHl: number;
  clientesNaoAtendidos: number;
  observacoes: string;
}

export interface SocorroEmRotaRecord extends SocorroEmRotaDraft {
  id: string;
  ownerId?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface DashboardFilters {
  period: '12m' | '6m' | '30d' | 'all';
  company: 'Todas' | Company;
  sector: 'Todos' | Sector;
  category: 'Todos' | VehicleCategory;
  status: 'Todos' | VehicleStatus;
  search: string;
}

export type FocoClienteSatisfaction = 'Excelente' | 'Bom' | 'Regular' | 'Insatisfeito';

export interface FocoClienteDraft {
  plate: string;
  fleetNumber: string;
  vehicleModel: string;
  clientName: string;
  region: string;
  deliveryDate: string; // YYYY-MM-DD
  satisfaction: FocoClienteSatisfaction;
  onTime: boolean;
  notes: string;
  responsible: string;
}

export interface FocoClienteRecord extends FocoClienteDraft {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type CombustivelUnidadeNegocio = string;

export type CombustivelTipo = 'Diesel S10' | 'Diesel S500' | 'Gasolina' | 'Etanol' | 'Arla 32';

export type CombustivelAnomaliaTipo =
  | 'Consumo acima do permitido'
  | 'Abastecimento sem tanque cheio'
  | 'Preço elevado por litro'
  | 'Litros acima da capacidade'
  | 'Hodômetro inconsistente';

export interface AbastecimentoDraft {
  vehicleId: string;
  plate: string;
  fleetNumber: string;
  vehicleModel: string;
  unidadeNegocio: CombustivelUnidadeNegocio;
  driverName: string;
  occurredDate: string; // YYYY-MM-DD
  tipoCombustivel: CombustivelTipo;
  litros: number;
  valorBruto: number;
  valorLiquido: number;
  kmAtual: number;
  kmPercorridos: number;
  consumoIdealKmL: number;
  tanqueCheio: boolean;
  prejuizoEstimado: number;
  economiaEstimada: number;
  anomalias: CombustivelAnomaliaTipo[];
  posto: string;
  observacoes: string;
  // Campos adicionais do relatório de abastecimento (27 colunas)
  status?: string;
  numeroDocumento?: string;
  tipoVeiculo?: string;
  fabricante?: string;
  modelo?: string;
  anoVeiculo?: string;
  valorUnitarioBruto?: number;
  valorUnitarioLiquido?: number;
  mediaInformadaKmL?: number;
  custoPorKm?: number;
  centroResultadoNivel1?: string;
  centroResultadoNivel2?: string;
}

export interface AbastecimentoRecord extends AbastecimentoDraft {
  id: string;
  ownerId?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type InventarioCategoria =
  | 'Peças Mecânicas'
  | 'Pneus e Rodas'
  | 'Elétrica e Iluminação'
  | 'Lubrificantes e Fluidos'
  | 'Ferramentas'
  | 'EPI e Segurança'
  | 'Carroceria e Baú'
  | 'Outros';

export type InventarioUnidade = 'un' | 'cx' | 'kit' | 'par' | 'L' | 'kg' | 'm';

export interface InventarioItemDraft {
  fotoDataUrl: string;
  fotoFileName: string;
  descricao: string;
  categoria: InventarioCategoria;
  codigo: string;
  localizacao: string;
  quantidade: number;
  unidade: InventarioUnidade;
  estoqueMinimo: number;
  observacoes: string;
}

export interface InventarioItemRecord extends InventarioItemDraft {
  id: string;
  ownerId?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type MotoServiceType =
  | 'Troca de Óleo'
  | 'Revisão'
  | 'Pneu Traseiro'
  | 'Kit Tração'
  | 'Caixa de Direção'
  | 'Pneu Dianteiro'
  | 'Pastilhas de Freio'
  | 'Bateria'
  | 'Outros Serviços';

export interface MotoManutencaoDraft {
  motorista: string;
  placa: string;
  tipoServico: MotoServiceType;
  dataServico: string; // YYYY-MM-DD ou ''
  kmTroca: number | null;
  kmProximaRevisao: number | null;
  kmAtual: number | null;
  observacoes: string;
}

export interface MotoManutencaoRecord extends MotoManutencaoDraft {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MotoMotoristaItem {
  id: string;
  motorista: string;
  placa: string;
  modelo: string;
  ativo: boolean;
}

export interface MotosWorkspaceData {
  records: MotoManutencaoRecord[];
  motoristas: MotoMotoristaItem[];
  updatedAtIso: string;
}

export type GestaoChecklistStatus = 'OK' | 'NOK' | 'N/A';

export type GestaoChecklistKey =
  | 'macaco'
  | 'chaveRoda'
  | 'caboForca'
  | 'pinoCambao'
  | 'triangulo'
  | 'extintor'
  | 'cone'
  | 'tacografo'
  | 'step'
  | 'pneus'
  | 'plataforma'
  | 'estribo'
  | 'kitErgonomico'
  | 'sensorCinto';

export interface GestaoDocumentoRow {
  id: string;
  placa: string;
  empresa: string;
  numeroFrota: string;
  codTipo: string;
  statusOperacional: string;
  setor: string;
  tipo: string;
  modelo: string;
  numeroEixos: string;
  proprioOuTerceiro: string;
  fabricante: string;
  anoFabricacao: string;
  anoModelo: string;
  cor: string;
  logomarca: string;
  anoOperacao: string;
  kmHorasAtual: number;
  carroceria: string;
  tara: string;
  pbt: string;
  renavam: string;
  chassis: string;
  vencimentoCrlv: string;
  vencimentoIpva: string;
  vencimentoCnt: string;
  vencimentoAlvaraSanitario: string;
  vencimentoExtintor: string;
  numeroSerieExtintor: string;
  valorTabelaFipeNovo: number;
  valorAtual: number;
  capacidadeTanqueComb: string;
  combustivel: string;
  capacidadePallets: string;
  capacidadeCaixasPeso: string;
  status2: string;
  checklist: Record<GestaoChecklistKey, GestaoChecklistStatus>;
  idadeFrotaAnos: string;
  prazoTrocaAnos: string;
  prazoTrocaKmHora: string;
  mesAnoPrevistoTroca: string;
  anoCompra: string;
  idadeFrotaAnoMeses: string;
  codFipe: string;
  statusFinal: 'Liberado' | 'Bloqueado' | string;
}


