import { SHARED_WORKSPACE_ID } from '../firebase';
import {
  AbastecimentoDraft,
  AbastecimentoRecord,
  CombustivelAnomaliaTipo,
  CombustivelTipo,
  CombustivelUnidadeNegocio,
} from '../types/fleet';

export const COMBUSTIVEL_LOCAL_STORAGE_KEY = 'pb_abastecimentos_v1';
export const COMBUSTIVEL_SEEDED_STORAGE_KEY = 'pb_abastecimentos_seeded_v1';
export const COMBUSTIVEL_EMPTIED_STORAGE_KEY = 'pb_abastecimentos_emptied_v1';

export const COMBUSTIVEL_UNIDADES: CombustivelUnidadeNegocio[] = [
  'Distribuição',
  'Vendas',
  'Logística',
];

export const COMBUSTIVEL_TIPOS: CombustivelTipo[] = [
  'Diesel S10',
  'Diesel S500',
  'Gasolina',
  'Etanol',
  'Arla 32',
];

export const COMBUSTIVEL_ANOMALIAS: CombustivelAnomaliaTipo[] = [
  'Consumo acima do permitido',
  'Abastecimento sem tanque cheio',
  'Preço elevado por litro',
  'Litros acima da capacidade',
  'Hodômetro inconsistente',
];

export const FLEET_EFFICIENCY_META_PCT = 95;

export const DEFAULT_ABASTECIMENTOS: AbastecimentoRecord[] = [
  // Junho - Agosto 2026 (Base comparativa do período anterior)
  {
    id: 'cmb-seed-01',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-1',
    plate: 'OXO0532',
    fleetNumber: '1',
    vehicleModel: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    unidadeNegocio: 'Distribuição',
    driverName: 'João Silva',
    occurredDate: '2026-07-14',
    tipoCombustivel: 'Diesel S10',
    litros: 3420,
    valorBruto: 21150,
    valorLiquido: 20340,
    kmAtual: 235120,
    kmPercorridos: 27360,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 640,
    economiaEstimada: 810,
    anomalias: ['Preço elevado por litro'],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Abastecimento mensal consolidado da rota Brejo / Distribuição.',
    createdAtIso: '2026-07-14T16:00:00.000Z',
    updatedAtIso: '2026-07-14T16:00:00.000Z',
  },
  {
    id: 'cmb-seed-02',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-17',
    plate: 'RLU3F59',
    fleetNumber: '45',
    vehicleModel: 'SCANIA/R450 A6X2',
    unidadeNegocio: 'Logística',
    driverName: 'Carlos Souza',
    occurredDate: '2026-08-18',
    tipoCombustivel: 'Diesel S10',
    litros: 6850,
    valorBruto: 42300,
    valorLiquido: 40650,
    kmAtual: 862400,
    kmPercorridos: 54115,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1120,
    economiaEstimada: 1650,
    anomalias: ['Consumo acima do permitido'],
    posto: 'Rede Graal / BR-230',
    observacoes: 'Puxada intermunicipal João Pessoa / Campina Grande.',
    createdAtIso: '2026-08-18T18:10:00.000Z',
    updatedAtIso: '2026-08-18T18:10:00.000Z',
  },
  {
    id: 'cmb-seed-03',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-27',
    plate: 'SLC4B62',
    fleetNumber: 'N/A',
    vehicleModel: 'CHEVROLET ONIX 10MT HB',
    unidadeNegocio: 'Vendas',
    driverName: 'Lucas Mendes',
    occurredDate: '2026-08-22',
    tipoCombustivel: 'Gasolina',
    litros: 1840,
    valorBruto: 11420,
    valorLiquido: 10980,
    kmAtual: 78100,
    kmPercorridos: 19320,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 210,
    economiaEstimada: 440,
    anomalias: [],
    posto: 'Posto Express Brejo',
    observacoes: 'Frota comercial de visitas comerciais.',
    createdAtIso: '2026-08-22T11:30:00.000Z',
    updatedAtIso: '2026-08-22T11:30:00.000Z',
  },

  // Setembro 2026
  {
    id: 'cmb-seed-04',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-1',
    plate: 'OXO0532',
    fleetNumber: '1',
    vehicleModel: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    unidadeNegocio: 'Distribuição',
    driverName: 'João Silva',
    occurredDate: '2026-09-08',
    tipoCombustivel: 'Diesel S10',
    litros: 8250,
    valorBruto: 51480,
    valorLiquido: 48750,
    kmAtual: 239400,
    kmPercorridos: 69300,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1450,
    economiaEstimada: 2730,
    anomalias: ['Consumo acima do permitido'],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Rota intensa com aclives na região do Brejo.',
    createdAtIso: '2026-09-08T14:20:00.000Z',
    updatedAtIso: '2026-09-08T14:20:00.000Z',
  },
  {
    id: 'cmb-seed-05',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-4',
    plate: 'NPR2601',
    fleetNumber: '7',
    vehicleModel: 'VOLKSWAGEN VW/17.250 CNC',
    unidadeNegocio: 'Distribuição',
    driverName: 'Marcos Oliveira',
    occurredDate: '2026-09-14',
    tipoCombustivel: 'Diesel S10',
    litros: 7520,
    valorBruto: 47200,
    valorLiquido: 45200,
    kmAtual: 465200,
    kmPercorridos: 62416,
    consumoIdealKmL: 10.0,
    tanqueCheio: false,
    prejuizoEstimado: 1620,
    economiaEstimada: 2000,
    anomalias: ['Abastecimento sem tanque cheio', 'Consumo acima do permitido'],
    posto: 'Posto Rodoparaíba',
    observacoes: 'Parcial realizado em trânsito sem completar tanque.',
    createdAtIso: '2026-09-14T15:10:00.000Z',
    updatedAtIso: '2026-09-14T15:10:00.000Z',
  },
  {
    id: 'cmb-seed-06',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-28',
    plate: 'TPA6C30',
    fleetNumber: 'N/A',
    vehicleModel: 'VOLKSWAGEM VW/ POLO TRACK MA',
    unidadeNegocio: 'Vendas',
    driverName: 'Lucas Mendes',
    occurredDate: '2026-09-19',
    tipoCombustivel: 'Gasolina',
    litros: 6900,
    valorBruto: 43120,
    valorLiquido: 41300,
    kmAtual: 24800,
    kmPercorridos: 57960,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 780,
    economiaEstimada: 1820,
    anomalias: ['Preço elevado por litro'],
    posto: 'Posto Guarabira Centro',
    observacoes: 'Consolidação frota comercial Setembro.',
    createdAtIso: '2026-09-19T09:40:00.000Z',
    updatedAtIso: '2026-09-19T09:40:00.000Z',
  },
  {
    id: 'cmb-seed-07',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-17',
    plate: 'RLU3F59',
    fleetNumber: '45',
    vehicleModel: 'SCANIA/R450 A6X2',
    unidadeNegocio: 'Logística',
    driverName: 'Carlos Souza',
    occurredDate: '2026-09-23',
    tipoCombustivel: 'Diesel S10',
    litros: 6480,
    valorBruto: 40500,
    valorLiquido: 38900,
    kmAtual: 869800,
    kmPercorridos: 52488,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1180,
    economiaEstimada: 1600,
    anomalias: ['Hodômetro inconsistente'],
    posto: 'Auto Posto BR-230',
    observacoes: 'Operação puxada de fábrica para CD Brejo.',
    createdAtIso: '2026-09-23T17:20:00.000Z',
    updatedAtIso: '2026-09-23T17:20:00.000Z',
  },
  {
    id: 'cmb-seed-08',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-5',
    plate: 'SLB4A26',
    fleetNumber: '11',
    vehicleModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P',
    unidadeNegocio: 'Distribuição',
    driverName: 'Antônio Ferreira',
    occurredDate: '2026-09-28',
    tipoCombustivel: 'Diesel S10',
    litros: 6150,
    valorBruto: 38200,
    valorLiquido: 36750,
    kmAtual: 46100,
    kmPercorridos: 51045,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 890,
    economiaEstimada: 1450,
    anomalias: ['Litros acima da capacidade'],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Ajuste de leitura em bomba na virada de turno.',
    createdAtIso: '2026-09-28T13:55:00.000Z',
    updatedAtIso: '2026-09-28T13:55:00.000Z',
  },

  // Outubro 2026
  {
    id: 'cmb-seed-09',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-2',
    plate: 'OXO0542',
    fleetNumber: '2',
    vehicleModel: 'VOLKSWAGEN VW/13.160 DRC 6X2',
    unidadeNegocio: 'Distribuição',
    driverName: 'João Silva',
    occurredDate: '2026-10-06',
    tipoCombustivel: 'Diesel S10',
    litros: 9120,
    valorBruto: 56400,
    valorLiquido: 54100,
    kmAtual: 230900,
    kmPercorridos: 72960,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1560,
    economiaEstimada: 2300,
    anomalias: ['Consumo acima do permitido'],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Operação de entrega com carga completa.',
    createdAtIso: '2026-10-06T12:10:00.000Z',
    updatedAtIso: '2026-10-06T12:10:00.000Z',
  },
  {
    id: 'cmb-seed-10',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-6',
    plate: 'QSK7D92',
    fleetNumber: '12',
    vehicleModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P',
    unidadeNegocio: 'Distribuição',
    driverName: 'Antônio Ferreira',
    occurredDate: '2026-10-12',
    tipoCombustivel: 'Diesel S10',
    litros: 8890,
    valorBruto: 55200,
    valorLiquido: 52900,
    kmAtual: 47800,
    kmPercorridos: 72009,
    consumoIdealKmL: 10.0,
    tanqueCheio: false,
    prejuizoEstimado: 1840,
    economiaEstimada: 2300,
    anomalias: ['Abastecimento sem tanque cheio', 'Preço elevado por litro'],
    posto: 'Posto Santa Helena',
    observacoes: 'Diferença de tarifa no posto externo.',
    createdAtIso: '2026-10-12T15:45:00.000Z',
    updatedAtIso: '2026-10-12T15:45:00.000Z',
  },
  {
    id: 'cmb-seed-11',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-29',
    plate: 'TPA6C40',
    fleetNumber: 'N/A',
    vehicleModel: 'VOLKSWAGEM VW/ POLO TRACK MA',
    unidadeNegocio: 'Vendas',
    driverName: 'Roberto Lima',
    occurredDate: '2026-10-18',
    tipoCombustivel: 'Gasolina',
    litros: 15200,
    valorBruto: 94200,
    valorLiquido: 90400,
    kmAtual: 29100,
    kmPercorridos: 121600,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1920,
    economiaEstimada: 3800,
    anomalias: ['Preço elevado por litro', 'Consumo acima do permitido'],
    posto: 'Posto Guarabira Centro',
    observacoes: 'Consolidação equipes de vendas em campanha.',
    createdAtIso: '2026-10-18T10:25:00.000Z',
    updatedAtIso: '2026-10-18T10:25:00.000Z',
  },
  {
    id: 'cmb-seed-12',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-18',
    plate: 'RLT5J44',
    fleetNumber: '46',
    vehicleModel: 'VOLVO/FH 460 6X2T',
    unidadeNegocio: 'Logística',
    driverName: 'Francisco Costa',
    occurredDate: '2026-10-25',
    tipoCombustivel: 'Diesel S10',
    litros: 10980,
    valorBruto: 68100,
    valorLiquido: 65400,
    kmAtual: 753400,
    kmPercorridos: 86742,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 2100,
    economiaEstimada: 2700,
    anomalias: ['Litros acima da capacidade', 'Abastecimento sem tanque cheio'],
    posto: 'Auto Posto BR-230',
    observacoes: 'Abastecimento conjunto cavalo + reservatório auxiliar.',
    createdAtIso: '2026-10-25T19:05:00.000Z',
    updatedAtIso: '2026-10-25T19:05:00.000Z',
  },

  // Novembro 2026
  {
    id: 'cmb-seed-13',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-8',
    plate: 'RLW0C17',
    fleetNumber: '17',
    vehicleModel: 'VOLKSWAGEN VW/11.180 DRC 4X2',
    unidadeNegocio: 'Distribuição',
    driverName: 'Ricardo Almeida',
    occurredDate: '2026-11-05',
    tipoCombustivel: 'Diesel S10',
    litros: 9650,
    valorBruto: 59800,
    valorLiquido: 57400,
    kmAtual: 162100,
    kmPercorridos: 79130,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1320,
    economiaEstimada: 2400,
    anomalias: ['Consumo acima do permitido'],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Rota urbana Guarabira e cidades vizinhas.',
    createdAtIso: '2026-11-05T11:30:00.000Z',
    updatedAtIso: '2026-11-05T11:30:00.000Z',
  },
  {
    id: 'cmb-seed-14',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-31',
    plate: 'UST6E78',
    fleetNumber: 'N/A',
    vehicleModel: 'FIAT/STRADA FREEDOM CD13',
    unidadeNegocio: 'Vendas',
    driverName: 'Felipe Souza',
    occurredDate: '2026-11-11',
    tipoCombustivel: 'Gasolina',
    litros: 17100,
    valorBruto: 106400,
    valorLiquido: 102200,
    kmAtual: 2890,
    kmPercorridos: 140220,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1480,
    economiaEstimada: 4200,
    anomalias: ['Hodômetro inconsistente'],
    posto: 'Posto Express Brejo',
    observacoes: 'Negociação de rebate mensal com bandeira local.',
    createdAtIso: '2026-11-11T14:15:00.000Z',
    updatedAtIso: '2026-11-11T14:15:00.000Z',
  },
  {
    id: 'cmb-seed-15',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-19',
    plate: 'RLT5J54',
    fleetNumber: '47',
    vehicleModel: 'VOLVO/FH 460 6X2T',
    unidadeNegocio: 'Logística',
    driverName: 'Carlos Souza',
    occurredDate: '2026-11-18',
    tipoCombustivel: 'Diesel S10',
    litros: 11240,
    valorBruto: 69900,
    valorLiquido: 67100,
    kmAtual: 671241,
    kmPercorridos: 89920,
    consumoIdealKmL: 10.0,
    tanqueCheio: false,
    prejuizoEstimado: 1960,
    economiaEstimada: 2800,
    anomalias: ['Abastecimento sem tanque cheio', 'Consumo acima do permitido'],
    posto: 'Rede Graal / BR-230',
    observacoes: 'Puxada noturna com carga pesada.',
    createdAtIso: '2026-11-18T21:40:00.000Z',
    updatedAtIso: '2026-11-18T21:40:00.000Z',
  },
  {
    id: 'cmb-seed-16',
    ownerId: SHARED_WORKSPACE_ID,
    vehicleId: 'veh-7',
    plate: 'SLB4A56',
    fleetNumber: '13',
    vehicleModel: 'VOLKSWAGEN VW/18.210 CRM 4X2 4P',
    unidadeNegocio: 'Distribuição',
    driverName: 'Marcos Oliveira',
    occurredDate: '2026-11-26',
    tipoCombustivel: 'Diesel S10',
    litros: 7940,
    valorBruto: 49300,
    valorLiquido: 47200,
    kmAtual: 46681,
    kmPercorridos: 63520,
    consumoIdealKmL: 10.0,
    tanqueCheio: true,
    prejuizoEstimado: 1100,
    economiaEstimada: 2100,
    anomalias: [],
    posto: 'Posto São Cristóvão - Guarabira',
    observacoes: 'Desempenho dentro da meta de eficiência operacional.',
    createdAtIso: '2026-11-26T16:50:00.000Z',
    updatedAtIso: '2026-11-26T16:50:00.000Z',
  },
];

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCurrencyCompactBrl(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const num = abs / 1_000_000;
    return `${sign}R$ ${num.toLocaleString('pt-BR', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })} mi`;
  }
  if (abs >= 1_000) {
    const num = abs / 1_000;
    return `${sign}R$ ${num.toLocaleString('pt-BR', {
      minimumFractionDigits: abs >= 10_000 ? 0 : 1,
      maximumFractionDigits: abs >= 10_000 ? 0 : 1,
    })} mil`;
  }
  return `${sign}R$ ${abs.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function isCombustivelUserEmptied(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(COMBUSTIVEL_EMPTIED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCombustivelUserEmptied(emptied: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (emptied) {
      window.localStorage.setItem(COMBUSTIVEL_EMPTIED_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(COMBUSTIVEL_EMPTIED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

const VALID_TIPOS = new Set<CombustivelTipo>(COMBUSTIVEL_TIPOS);
const VALID_ANOMALIAS = new Set<CombustivelAnomaliaTipo>(COMBUSTIVEL_ANOMALIAS);

export function createAbastecimentoRecord(draft: AbastecimentoDraft): AbastecimentoRecord {
  const nowIso = new Date().toISOString();
  const safeNum = (v: number | undefined) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
  return {
    ...draft,
    id: `cmb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ownerId: SHARED_WORKSPACE_ID,
    plate: draft.plate.trim().toUpperCase(),
    unidadeNegocio: draft.unidadeNegocio.trim() || 'Distribuição',
    litros: safeNum(draft.litros),
    valorBruto: safeNum(draft.valorBruto),
    valorLiquido: safeNum(draft.valorLiquido),
    kmAtual: Math.max(0, Math.round(draft.kmAtual)),
    kmPercorridos: safeNum(draft.kmPercorridos),
    consumoIdealKmL: safeNum(draft.consumoIdealKmL) || 10,
    prejuizoEstimado: safeNum(draft.prejuizoEstimado),
    economiaEstimada: safeNum(draft.economiaEstimada),
    anomalias: Array.from(new Set(draft.anomalias.filter((a) => VALID_ANOMALIAS.has(a)))),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function loadLocalAbastecimentos(): AbastecimentoRecord[] {
  if (typeof window === 'undefined') return DEFAULT_ABASTECIMENTOS;
  try {
    const seeded = window.localStorage.getItem(COMBUSTIVEL_SEEDED_STORAGE_KEY) === '1';
    const raw = window.localStorage.getItem(COMBUSTIVEL_LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const list: AbastecimentoRecord[] = Array.isArray(parsed)
      ? parsed
          .map((item): AbastecimentoRecord | null => {
            if (!item || typeof item !== 'object') return null;
            const r = item as Record<string, unknown>;
            const id = String(r.id ?? '');
            if (!id) return null;
            const anomaliasRaw = Array.isArray(r.anomalias) ? r.anomalias : [];
            const rawUnidade = String(r.unidadeNegocio ?? '').trim();
            return {
              id,
              ownerId: String(r.ownerId ?? SHARED_WORKSPACE_ID),
              vehicleId: String(r.vehicleId ?? ''),
              plate: String(r.plate ?? '').toUpperCase(),
              fleetNumber: String(r.fleetNumber ?? ''),
              vehicleModel: String(r.vehicleModel ?? ''),
              unidadeNegocio: rawUnidade || 'Distribuição',
              driverName: String(r.driverName ?? ''),
              occurredDate:
                typeof r.occurredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.occurredDate)
                  ? r.occurredDate
                  : '2026-11-01',
              tipoCombustivel: VALID_TIPOS.has(r.tipoCombustivel as CombustivelTipo)
                ? (r.tipoCombustivel as CombustivelTipo)
                : 'Diesel S10',
              litros: Math.max(0, Number(r.litros) || 0),
              valorBruto: Math.max(0, Number(r.valorBruto) || 0),
              valorLiquido: Math.max(0, Number(r.valorLiquido) || 0),
              kmAtual: Math.max(0, Math.round(Number(r.kmAtual) || 0)),
              kmPercorridos: Math.max(0, Number(r.kmPercorridos) || 0),
              consumoIdealKmL: Math.max(0.1, Number(r.consumoIdealKmL) || 10),
              tanqueCheio: Boolean(r.tanqueCheio ?? true),
              prejuizoEstimado: Math.max(0, Number(r.prejuizoEstimado) || 0),
              economiaEstimada: Math.max(0, Number(r.economiaEstimada) || 0),
              anomalias: anomaliasRaw.filter((a): a is CombustivelAnomaliaTipo =>
                VALID_ANOMALIAS.has(a as CombustivelAnomaliaTipo)
              ),
              posto: String(r.posto ?? ''),
              observacoes: String(r.observacoes ?? ''),
              status: typeof r.status === 'string' ? r.status : undefined,
              numeroDocumento: typeof r.numeroDocumento === 'string' ? r.numeroDocumento : undefined,
              tipoVeiculo: typeof r.tipoVeiculo === 'string' ? r.tipoVeiculo : undefined,
              fabricante: typeof r.fabricante === 'string' ? r.fabricante : undefined,
              modelo: typeof r.modelo === 'string' ? r.modelo : undefined,
              anoVeiculo: typeof r.anoVeiculo === 'string' ? r.anoVeiculo : undefined,
              valorUnitarioBruto:
                typeof r.valorUnitarioBruto === 'number' ? r.valorUnitarioBruto : undefined,
              valorUnitarioLiquido:
                typeof r.valorUnitarioLiquido === 'number' ? r.valorUnitarioLiquido : undefined,
              mediaInformadaKmL:
                typeof r.mediaInformadaKmL === 'number' ? r.mediaInformadaKmL : undefined,
              custoPorKm: typeof r.custoPorKm === 'number' ? r.custoPorKm : undefined,
              centroResultadoNivel1:
                typeof r.centroResultadoNivel1 === 'string' ? r.centroResultadoNivel1 : undefined,
              centroResultadoNivel2:
                typeof r.centroResultadoNivel2 === 'string' ? r.centroResultadoNivel2 : undefined,
              createdAtIso: String(r.createdAtIso ?? new Date().toISOString()),
              updatedAtIso: String(r.updatedAtIso ?? new Date().toISOString()),
            };
          })
          .filter((r): r is AbastecimentoRecord => Boolean(r))
      : [];

    if (!seeded && list.length === 0 && !isCombustivelUserEmptied()) {
      window.localStorage.setItem(COMBUSTIVEL_SEEDED_STORAGE_KEY, '1');
      saveLocalAbastecimentos(DEFAULT_ABASTECIMENTOS);
      return DEFAULT_ABASTECIMENTOS;
    }
    return list;
  } catch {
    return DEFAULT_ABASTECIMENTOS;
  }
}

export function saveLocalAbastecimentos(list: AbastecimentoRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMBUSTIVEL_LOCAL_STORAGE_KEY, JSON.stringify(list));
    window.localStorage.setItem(COMBUSTIVEL_SEEDED_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}
