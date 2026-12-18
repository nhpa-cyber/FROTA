import {
  ChecklistDefinition,
  ChecklistKey,
  Company,
  DocumentStatus,
  DocumentType,
  Driver,
  Sector,
  Vehicle,
  VehicleCategory,
  VehicleDocumentRecord,
  VehicleEvidenceRecord,
  VehicleStatus,
} from '../types/fleet';

export function normalizeAssetUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/assets/') || url.startsWith('/src/assets/')) {
    return `.${url}`;
  }
  return url;
}

export const VEHICLE_PHOTOS: Record<VehicleCategory, string> = {
  'Caminhão': './src/assets/images/truck_heavy_fleet_1795264288033.jpg',
  'Carga Semi-Reboque': './src/assets/images/truck_heavy_fleet_1795264288033.jpg',
  'Empilhadeira': './src/assets/images/forklift_warehouse_fleet_1795264288674.jpg',
  'Frota Leve': './src/assets/images/pickup_light_fleet_1795264288385.jpg',
  'Tração Caminhão Trator': './src/assets/images/truck_heavy_fleet_1795264288033.jpg',
};

export const PLATE_PHOTOS: Record<string, string> = {
  NPR2601: './assets/aistudio/LATERAL_NPR2601_1c9ba03f.jpeg',
  OXO0532: './assets/aistudio/LATERAL_OXO0532_4fa1d8bb.jpeg',
  OXO0542: './assets/aistudio/LATERAL_OXO0542_ce861979.jpeg',
  OXO0782: './assets/aistudio/LATERAL_OXO0782_a8235e7e.jpeg',
  QSK7D92: './assets/aistudio/LATERAL_QSK7D92_928a914d.jpeg',
  RLU4H49: './assets/aistudio/RLU4H49_314cb24e.jpg',
  RLW0C17: './assets/aistudio/LATERAL_RLW0C17_d8abdb6c.jpeg',
  SLB3J76: './assets/aistudio/LATERAL_SLB3J76_3a3a2c78.jpeg',
  SLB4A26: './assets/aistudio/LATERAL_SLB4A26_6a807cb5.jpeg',
  SLB4A56: './assets/aistudio/LATERAL_SLB4A56_9515828e.jpeg',
  TOU7F39: './assets/aistudio/TOU7F39_4191f85c.jpeg',
  TOZ8B20: './assets/aistudio/LATERAL_TOZ8B20_641b08d0.jpeg',
  TOZ8B50: './assets/aistudio/LATERAL_TOZ8B50_453e611f.jpeg',
};

const DEFAULT_PHOTO_SET = new Set(Object.values(VEHICLE_PHOTOS));

export function resolveVehiclePhoto(
  plate: string,
  category: VehicleCategory,
  currentPhotoUrl?: string
): string {
  const norm = plate.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const normalizedCurrent = currentPhotoUrl ? normalizeAssetUrl(currentPhotoUrl) : '';
  if (normalizedCurrent && !DEFAULT_PHOTO_SET.has(normalizedCurrent)) {
    return normalizedCurrent;
  }
  if (PLATE_PHOTOS[norm]) {
    return PLATE_PHOTOS[norm];
  }
  return VEHICLE_PHOTOS[category];
}

export const CHECKLIST_ITEMS: ChecklistDefinition[] = [
  { key: 'macaco', label: 'Macaco' },
  { key: 'chaveRoda', label: 'Chave de roda' },
  { key: 'caboForca', label: 'Cabo de força' },
  { key: 'pinoCambao', label: 'Pino cambão' },
  { key: 'triangulo', label: 'Triângulo' },
  { key: 'extintor', label: 'Extintor' },
  { key: 'cones', label: 'Cone' },
  { key: 'tacografo', label: 'Tacógrafo' },
  { key: 'step', label: 'Step' },
  { key: 'pneus', label: 'Pneus' },
  { key: 'plataforma', label: 'Plataforma' },
  { key: 'estribo', label: 'Estribo' },
  { key: 'kitErgonomico', label: 'Kit Ergonômico' },
  { key: 'sensorCinto', label: 'Sensor de cinto' },
  { key: 'cofre', label: 'Cofre' },
];

export const CHECKLIST_ITEMS_BY_CATEGORY: Record<VehicleCategory, ChecklistDefinition[]> = {
  'Caminhão': CHECKLIST_ITEMS,
  'Tração Caminhão Trator': [
    { key: 'macaco', label: 'Macaco' },
    { key: 'chaveRoda', label: 'Chave de roda' },
    { key: 'caboForca', label: 'Cabo de força' },
    { key: 'pinoCambao', label: 'Pino cambão / Quinta roda' },
    { key: 'triangulo', label: 'Triângulo' },
    { key: 'extintor', label: 'Extintor' },
    { key: 'cones', label: 'Cone' },
    { key: 'tacografo', label: 'Tacógrafo' },
    { key: 'step', label: 'Step' },
    { key: 'pneus', label: 'Pneus' },
    { key: 'estribo', label: 'Estribo' },
    { key: 'kitErgonomico', label: 'Kit Ergonômico' },
    { key: 'sensorCinto', label: 'Sensor de cinto' },
  ],
  'Carga Semi-Reboque': [
    { key: 'pinoCambao', label: 'Pino rei / Engate' },
    { key: 'triangulo', label: 'Triângulo / Refletivos' },
    { key: 'cones', label: 'Cone' },
    { key: 'step', label: 'Step' },
    { key: 'pneus', label: 'Pneus' },
    { key: 'plataforma', label: 'Plataforma / Assoalho' },
    { key: 'estribo', label: 'Estribo / Anticiclista' },
  ],
  'Frota Leve': [
    { key: 'macaco', label: 'Macaco' },
    { key: 'chaveRoda', label: 'Chave de roda' },
    { key: 'triangulo', label: 'Triângulo' },
    { key: 'extintor', label: 'Extintor' },
    { key: 'cones', label: 'Cone' },
    { key: 'step', label: 'Step' },
    { key: 'pneus', label: 'Pneus' },
    { key: 'kitErgonomico', label: 'Kit Ergonômico' },
    { key: 'sensorCinto', label: 'Cinto / Sensor de cinto' },
  ],
  'Empilhadeira': [
    { key: 'extintor', label: 'Extintor' },
    { key: 'pneus', label: 'Pneus e rodas' },
    { key: 'sensorCinto', label: 'Cinto / Sensor de cinto' },
    { key: 'kitErgonomico', label: 'Assento / Kit ergonômico' },
    { key: 'cones', label: 'Cones de sinalização' },
  ],
};

export function getChecklistItemsForCategory(
  category: VehicleCategory
): ChecklistDefinition[] {
  return CHECKLIST_ITEMS_BY_CATEGORY[category] ?? CHECKLIST_ITEMS;
}

export const CATEGORY_META: Record<
  VehicleCategory,
  { label: string; pluralLabel: string; color: string }
> = {
  'Caminhão': { label: 'Caminhão', pluralLabel: 'Caminhão', color: '#0B63CE' },
  'Carga Semi-Reboque': {
    label: 'Carga Semi-Reboque',
    pluralLabel: 'Carga Semi-Reboque',
    color: '#7C4DFF',
  },
  'Empilhadeira': {
    label: 'Empilhadeira',
    pluralLabel: 'Empilhadeira',
    color: '#EAB308',
  },
  'Frota Leve': { label: 'Frota Leve', pluralLabel: 'Frota Leve', color: '#00A8C6' },
  'Tração Caminhão Trator': {
    label: 'Tração Caminhão Trator',
    pluralLabel: 'Tração Caminhão Trator',
    color: '#199A4E',
  },
};

export const SECTOR_META: Record<Sector, { color: string }> = {
  'Distribuição': { color: '#0B63CE' },
  'Vendas': { color: '#199A4E' },
  'Puxada': { color: '#EE740B' },
  'Armazém': { color: '#8E54E9' },
  'Marketing': { color: '#00A8C6' },
};

export const DOCUMENT_TYPES: DocumentType[] = [
  'CRLV',
  'IPVA',
  'Cronotacógrafo',
  'ANTT',
  'Alvará Vigilância Sanitária',
  'Extintor',
];

function createDefaultChecklist(allChecked = true): Record<ChecklistKey, boolean> {
  return {
    macaco: allChecked,
    chaveRoda: allChecked,
    caboForca: allChecked,
    pinoCambao: allChecked,
    triangulo: allChecked,
    extintor: allChecked,
    cofre: allChecked,
    tacografo: allChecked,
    step: allChecked,
    plataforma: allChecked,
    estribo: allChecked,
    kitErgonomico: allChecked,
    sensorCinto: allChecked,
    cones: allChecked,
    pneus: allChecked,
  };
}

interface VehicleBlueprint {
  plate: string;
  fleetNumber: string;
  category: VehicleCategory;
  sector: Sector;
  company: Company;
  status: VehicleStatus;
  manufacturerModel: string;
  yearFab: number;
  yearMod: number;
  kmOrHours: number;
  unit?: 'km' | 'h';
  ownership?: 'Próprio' | 'Terceiro';
  hbFrota?: boolean;
  renavam?: string;
  chassi?: string;
  tankCapacity?: string;
  cargoCapacity?: string;
  fuelType?: string;
  fipeValue?: number;
  currentValue?: number;
  crlv?: string;
  ipva?: string;
  crono?: string;
  periodBucket?: '30d' | '6m' | '12m';
}

const BLUEPRINTS: VehicleBlueprint[] = [
  // Caminhões (Distribuição - 16)
  { plate: 'OXO0532', fleetNumber: '1', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/13.160 DRC 6X2', yearFab: 2014, yearMod: 2014, kmOrHours: 244594, periodBucket: '30d' },
  { plate: 'OXO0542', fleetNumber: '2', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/13.160 DRC 6X2', yearFab: 2014, yearMod: 2014, kmOrHours: 234785, periodBucket: '30d' },
  { plate: 'OXO0782', fleetNumber: '4', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/17.190 WORKER', yearFab: 2014, yearMod: 2014, kmOrHours: 206881, periodBucket: '30d' },
  { plate: 'NPR2601', fleetNumber: '7', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/17.250 CNC', yearFab: 2012, yearMod: 2012, kmOrHours: 473165, periodBucket: '30d' },
  { plate: 'SLB4A26', fleetNumber: '11', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2023, yearMod: 2024, kmOrHours: 49276, periodBucket: '30d' },
  { plate: 'QSK7D92', fleetNumber: '12', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2023, yearMod: 2024, kmOrHours: 49425, periodBucket: '30d' },
  { plate: 'SLB4A56', fleetNumber: '13', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2023, yearMod: 2024, kmOrHours: 46681, periodBucket: '30d' },
  { plate: 'RLW0C17', fleetNumber: '17', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/11.180 DRC 4X2', yearFab: 2020, yearMod: 2021, kmOrHours: 163633, periodBucket: '6m' },
  { plate: 'SLB3J76', fleetNumber: '18', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2023, yearMod: 2024, kmOrHours: 50583, periodBucket: '30d' },
  { plate: 'OXO0552', fleetNumber: '24', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/10.160 DRC 4X2', yearFab: 2014, yearMod: 2014, kmOrHours: 276817, periodBucket: '6m' },
  { plate: 'TOU7F39', fleetNumber: '33', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'Não informado', yearFab: 2024, yearMod: 2024, kmOrHours: 0, periodBucket: '30d' },
  { plate: 'TOZ8B50', fleetNumber: '35', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2024, yearMod: 2024, kmOrHours: 42711, periodBucket: '30d' },
  { plate: 'TOZ8B20', fleetNumber: '39', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P', yearFab: 2024, yearMod: 2024, kmOrHours: 44174, periodBucket: '30d' },
  { plate: 'RLU4H49', fleetNumber: '54', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/13.160 DRC 6X2', yearFab: 2020, yearMod: 2021, kmOrHours: 177240, periodBucket: '6m' },
  { plate: 'RLR8G79', fleetNumber: '55', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEN VW/13.180 DRC 6X2', yearFab: 2020, yearMod: 2021, kmOrHours: 183352, periodBucket: '6m' },
  { plate: 'QFG1259', fleetNumber: '59', category: 'Caminhão', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'Não informado', yearFab: 2020, yearMod: 2020, kmOrHours: 0, periodBucket: '6m' },

  // Cavalos Mecânicos (Puxada - 3)
  { plate: 'RLU3F59', fleetNumber: '45', category: 'Tração Caminhão Trator', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'SCANIA/R450 A6X2', yearFab: 2020, yearMod: 2021, kmOrHours: 880792, periodBucket: '6m' },
  { plate: 'RLT5J44', fleetNumber: '46', category: 'Tração Caminhão Trator', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLVO/FH 460 6X2T', yearFab: 2020, yearMod: 2021, kmOrHours: 759986, periodBucket: '6m' },
  { plate: 'RLT5J54', fleetNumber: '47', category: 'Tração Caminhão Trator', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLVO/FH 460 6X2T', yearFab: 2020, yearMod: 2021, kmOrHours: 671241, periodBucket: '6m' },

  // Carretas (Puxada - 3)
  { plate: 'MOM7962', fleetNumber: 'N/A', category: 'Carga Semi-Reboque', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'SR/RANDONSP SRFG LO', yearFab: 2016, yearMod: 2016, kmOrHours: 0, periodBucket: '12m' },
  { plate: 'NPT1753', fleetNumber: 'N/A', category: 'Carga Semi-Reboque', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'SR/RANDONSP SRFG LO', yearFab: 2016, yearMod: 2016, kmOrHours: 0, periodBucket: '12m' },
  { plate: 'OFH7150', fleetNumber: 'N/A', category: 'Carga Semi-Reboque', sector: 'Puxada', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'SR/RANDONSP SRFG LO', yearFab: 2016, yearMod: 2016, kmOrHours: 0, periodBucket: '12m' },

  // Empilhadeiras (Armazém - 2)
  { plate: 'EMP0008', fleetNumber: '8', category: 'Empilhadeira', sector: 'Armazém', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'HELI CPD25', yearFab: 2022, yearMod: 2022, kmOrHours: 4274, unit: 'h', periodBucket: '30d' },
  { plate: 'EMP0016', fleetNumber: '16', category: 'Empilhadeira', sector: 'Armazém', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'HELI CPD25', yearFab: 2022, yearMod: 2022, kmOrHours: 4014, unit: 'h', periodBucket: '30d' },

  // Frota Leve (Distribuição & Vendas - 7)
  { plate: 'PFG4163', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'CHEVROLET CELTA 1.0 L LT', yearFab: 2015, yearMod: 2015, kmOrHours: 320401, periodBucket: '12m' },
  { plate: 'QSK6I01', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Vendas', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'BYD DOOLPHIN MINI GL5EV', yearFab: 2025, yearMod: 2025, kmOrHours: 6596, fuelType: 'Elétrico', periodBucket: '30d' },
  { plate: 'SLC4B62', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Vendas', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'CHEVROLET ONIX 10MT HB', yearFab: 2023, yearMod: 2023, kmOrHours: 81583, periodBucket: '6m' },
  { plate: 'TPA6C30', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Vendas', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEM VW/ POLO TRACK MA', yearFab: 2024, yearMod: 2025, kmOrHours: 0, periodBucket: '30d' },
  { plate: 'TPA6C40', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Vendas', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'VOLKSWAGEM VW/ POLO TRACK MA', yearFab: 2024, yearMod: 2025, kmOrHours: 0, periodBucket: '30d' },
  { plate: 'TPA6D10', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'FIAT/STRADA FREEDOM CD13', yearFab: 2024, yearMod: 2025, kmOrHours: 0, periodBucket: '30d' },
  { plate: 'UST6E78', fleetNumber: 'N/A', category: 'Frota Leve', sector: 'Distribuição', company: 'Pau Brasil Brejo', status: 'Ativo', manufacturerModel: 'FIAT/STRADA FREEDOM CD13', yearFab: 2025, yearMod: 2025, kmOrHours: 2890, periodBucket: '30d' },
];

function defaultsByCategory(cat: VehicleCategory) {
  switch (cat) {
    case 'Caminhão':
      return {
        tank: '300 L',
        cargo: '14.000 kg',
        fuel: 'Diesel',
        fipe: 320000,
        current: 308000,
      };
    case 'Tração Caminhão Trator':
      return {
        tank: '700 L',
        cargo: '45.000 kg',
        fuel: 'Diesel',
        fipe: 540000,
        current: 525000,
      };
    case 'Carga Semi-Reboque':
      return {
        tank: 'Não aplicável',
        cargo: '36.000 kg',
        fuel: 'Semirreboque',
        fipe: 185000,
        current: 178000,
      };
    case 'Frota Leve':
      return {
        tank: '55 L',
        cargo: '750 kg',
        fuel: 'Flex',
        fipe: 115000,
        current: 110000,
      };
    case 'Empilhadeira':
      return {
        tank: 'Bateria / Elétrica',
        cargo: '2.500 kg',
        fuel: 'Elétrica',
        fipe: 145000,
        current: 138000,
      };
  }
}

export const INITIAL_VEHICLES: Vehicle[] = BLUEPRINTS.map((bp, idx) => {
  const catDef = defaultsByCategory(bp.category);
  const checklist = createDefaultChecklist(true);
  if (bp.status === 'Parado') {
    checklist.extintor = false;
    checklist.pneus = false;
  }
  const [manufacturer, ...modelParts] = bp.manufacturerModel.split(' ');
  const model = modelParts.join(' ') || bp.manufacturerModel;
  const ageYears = Math.max(0, 2026 - bp.yearFab);
  return {
    id: `veh-${idx + 1}`,
    plate: bp.plate,
    fleetNumber: bp.fleetNumber,
    typeCode: bp.category.slice(0, 3).toUpperCase(),
    category: bp.category,
    sector: bp.sector,
    company: bp.company,
    status: bp.status,
    manufacturer,
    model,
    manufacturerModel: bp.manufacturerModel,
    axles: bp.category === 'Caminhão' || bp.category === 'Carga Semi-Reboque' ? '3' : '2',
    yearFab: bp.yearFab,
    yearMod: bp.yearMod,
    color: 'Branco',
    logoBrand: 'Sim',
    operationYear: String(bp.yearMod),
    kmOrHours: bp.kmOrHours,
    unit: bp.unit ?? 'km',
    bodywork:
      bp.category === 'Caminhão'
        ? 'Baú'
        : bp.category === 'Carga Semi-Reboque'
          ? 'Sider'
          : 'Padrão',
    tare: bp.category === 'Caminhão' ? '8.500 kg' : '1.200 kg',
    pbt: bp.category === 'Caminhão' ? '23.000 kg' : '2.500 kg',
    ownership: bp.ownership ?? 'Próprio',
    hbFrota: bp.hbFrota ?? true,
    renavam: bp.renavam ?? `0${String(1000000000 + idx * 73819).slice(0, 10)}`,
    chassi: bp.chassi ?? `9BM9580748B${String(100000 + idx * 1423).slice(0, 6)}`,
    extinguisherSerial: `EXT-${1000 + idx}`,
    tankCapacity: bp.tankCapacity ?? catDef.tank,
    capacityPallets: bp.category === 'Caminhão' ? '12' : '0',
    cargoCapacity: bp.cargoCapacity ?? catDef.cargo,
    fuelType: bp.fuelType ?? catDef.fuel,
    status2: bp.status,
    fipeValue: bp.fipeValue ?? catDef.fipe,
    currentValue: bp.currentValue ?? catDef.current,
    fipeCode: `005${String(100 + idx)}-4`,
    fleetAgeYears: String(ageYears),
    replacementTermYears: '8',
    replacementTermKmHours: bp.unit === 'h' ? '12.000 h' : '500.000 km',
    expectedReplacementMonthYear: `12/${bp.yearFab + 8}`,
    purchaseYear: String(bp.yearFab),
    fleetAgeYearMonths: `${ageYears}a 0m`,
    finalStatus: bp.status === 'Ativo' ? 'Dentro do Prazo' : 'Em Manutenção',
    expiryDates: {
      crlv: bp.crlv ?? '15/12/2026',
      ipva: bp.ipva ?? '31/01/2027',
      antt: '18/04/2027',
      cnt: '10/05/2027',
      alvaraSanitario: '18/06/2027',
      extintor: '04/12/2026',
      cronotacografo:
        bp.crono ??
        (bp.category === 'Caminhão' || bp.category === 'Tração Caminhão Trator'
          ? '20/01/2027'
          : 'Não aplicável'),
    },
    checklist,
    photoUrl: resolveVehiclePhoto(bp.plate, bp.category, VEHICLE_PHOTOS[bp.category]),
    periodBucket: bp.periodBucket ?? '12m',
    lastUpdated: '21/11/2026',
  };
});

export const INITIAL_DOCUMENTS: VehicleDocumentRecord[] = [
  {
    id: 'doc-1',
    vehicleId: 'veh-1',
    plate: 'OXO0532',
    model: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    sector: 'Distribuição',
    type: 'CRLV',
    status: 'Regular',
    expiryDate: '15/12/2026',
    protocol: 'CRLV-2026-99102',
    responsible: 'João Silva',
  },
  {
    id: 'doc-2',
    vehicleId: 'veh-26',
    plate: 'QSK6I01',
    model: 'BYD DOOLPHIN MINI GL5EV',
    sector: 'Vendas',
    type: 'IPVA',
    status: 'A vencer',
    expiryDate: '29/11/2026',
    protocol: 'IPVA-2026-44021',
    responsible: 'João Silva',
  },
  {
    id: 'doc-3',
    vehicleId: 'veh-1',
    plate: 'OXO0532',
    model: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    sector: 'Distribuição',
    type: 'Cronotacógrafo',
    status: 'Regular',
    expiryDate: '20/01/2027',
    protocol: 'INM-8823190',
    responsible: 'Marcos Oliveira',
  },
  {
    id: 'doc-4',
    vehicleId: 'veh-17',
    plate: 'RLU3F59',
    model: 'SCANIA/R450 A6X2',
    sector: 'Puxada',
    type: 'ANTT',
    status: 'Vencido',
    expiryDate: '12/11/2026',
    protocol: 'RNTRC-0049218',
    responsible: 'Carlos Souza',
  },
  {
    id: 'doc-5',
    vehicleId: 'veh-20',
    plate: 'MOM7962',
    model: 'SR/RANDONSP SRFG LO',
    sector: 'Puxada',
    type: 'Alvará Vigilância Sanitária',
    status: 'Regular',
    expiryDate: '18/06/2027',
    protocol: 'VS-BRJ-2026-119',
    responsible: 'Marcos Oliveira',
  },
  {
    id: 'doc-6',
    vehicleId: 'veh-31',
    plate: 'UST6E78',
    model: 'FIAT/STRADA FREEDOM CD13',
    sector: 'Distribuição',
    type: 'Extintor',
    status: 'A vencer',
    expiryDate: '04/12/2026',
    protocol: 'EXT-BRJ-7712',
    responsible: 'Ricardo Almeida',
  },
  ...INITIAL_VEHICLES.slice(1, 22).flatMap((v, idx): VehicleDocumentRecord[] => {
    const statusPool: DocumentStatus[] = ['Regular', 'Regular', 'Regular', 'A vencer', 'Vencido'];
    const st = statusPool[idx % statusPool.length];
    return [
      {
        id: `doc-ext-${idx}-crlv`,
        vehicleId: v.id,
        plate: v.plate,
        model: v.manufacturerModel,
        sector: v.sector,
        type: 'CRLV',
        status: st === 'Vencido' ? 'A vencer' : 'Regular',
        expiryDate: st === 'Vencido' ? '05/12/2026' : '22/03/2027',
        protocol: `CRLV-${202600 + idx}`,
        responsible: 'Operação Brejo',
      },
      {
        id: `doc-ext-${idx}-antt`,
        vehicleId: v.id,
        plate: v.plate,
        model: v.manufacturerModel,
        sector: v.sector,
        type: idx % 2 === 0 ? 'ANTT' : 'Cronotacógrafo',
        status: idx === 11 ? 'Vencido' : idx % 4 === 0 ? 'A vencer' : 'Regular',
        expiryDate: idx === 11 ? '08/11/2026' : idx % 4 === 0 ? '02/12/2026' : '14/05/2027',
        protocol: `DOC-${88100 + idx}`,
        responsible: 'Operação Brejo',
      },
    ];
  }),
];

export const INITIAL_EVIDENCES: VehicleEvidenceRecord[] = INITIAL_VEHICLES.map((v, idx) => {
  const isPending = v.plate === 'TOU7F39' || v.plate === 'QFG1259' || v.plate === 'PFG4163';
  return {
    vehicleId: v.id,
    plate: v.plate,
    model: v.manufacturerModel,
    sector: v.sector,
    crlv: true,
    cnt: idx !== 16,
    antt: !isPending,
    crlvFile: `CRLV_${v.plate}_2026.pdf`,
    cntFile: idx !== 16 ? `CNT_${v.plate}.pdf` : undefined,
    anttFile: !isPending ? `ANTT_${v.plate}.pdf` : undefined,
    updatedAt: '21/11/2026',
  };
});

export const INITIAL_DRIVERS: Driver[] = [
  {
    id: 'drv-1',
    name: 'João Silva',
    cnh: '04918273645',
    cnhCategory: 'AE',
    cnhExpiry: '14/08/2028',
    phone: '(98) 99124-3310',
    sector: 'Distribuição',
    assignedPlates: ['OXO0532', 'OXO0542'],
    status: 'Ativo',
  },
  {
    id: 'drv-2',
    name: 'Carlos Souza',
    cnh: '05829104756',
    cnhCategory: 'E',
    cnhExpiry: '22/04/2027',
    phone: '(98) 98841-9021',
    sector: 'Puxada',
    assignedPlates: ['RLU3F59'],
    status: 'Ativo',
  },
  {
    id: 'drv-3',
    name: 'Marcos Oliveira',
    cnh: '06738291045',
    cnhCategory: 'E',
    cnhExpiry: '10/11/2027',
    phone: '(98) 99201-4478',
    sector: 'Distribuição',
    assignedPlates: ['NPR2601', 'SLB4A26'],
    status: 'Ativo',
  },
  {
    id: 'drv-4',
    name: 'Ricardo Almeida',
    cnh: '07819283746',
    cnhCategory: 'AB',
    cnhExpiry: '05/03/2029',
    phone: '(98) 99178-2214',
    sector: 'Distribuição',
    assignedPlates: ['UST6E78'],
    status: 'Ativo',
  },
  {
    id: 'drv-5',
    name: 'Antônio Ferreira',
    cnh: '08192837465',
    cnhCategory: 'D',
    cnhExpiry: '19/09/2027',
    phone: '(98) 98412-5580',
    sector: 'Distribuição',
    assignedPlates: ['QSK7D92', 'SLB4A56'],
    status: 'Ativo',
  },
  {
    id: 'drv-6',
    name: 'Lucas Mendes',
    cnh: '09283746510',
    cnhCategory: 'B',
    cnhExpiry: '11/01/2028',
    phone: '(98) 99310-7743',
    sector: 'Vendas',
    assignedPlates: ['QSK6I01', 'SLC4B62'],
    status: 'Ativo',
  },
  {
    id: 'drv-7',
    name: 'Francisco Costa',
    cnh: '01928374659',
    cnhCategory: 'E',
    cnhExpiry: '30/06/2027',
    phone: '(98) 98755-1209',
    sector: 'Puxada',
    assignedPlates: ['RLT5J44', 'NPT1753'],
    status: 'Ativo',
  },
  {
    id: 'drv-8',
    name: 'Rafael Lima',
    cnh: '03847561920',
    cnhCategory: 'B',
    cnhExpiry: '15/12/2026',
    phone: '(98) 99104-6632',
    sector: 'Armazém',
    assignedPlates: ['EMP0008', 'EMP0016'],
    status: 'Ativo',
  },
];
