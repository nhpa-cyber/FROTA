import { FocoClienteDraft, FocoClienteRecord } from '../types/fleet';
import { getLocalIsoDate } from '../utils/agendaAlerts';

export const FOCO_CLIENTE_STORAGE_KEY = 'pb_foco_cliente_records_v1';

const DEFAULT_CLIENTE_RECORDS: FocoClienteRecord[] = [
  {
    id: 'fc-1',
    plate: 'OXO0532',
    fleetNumber: '1',
    vehicleModel: 'VOLKSWAGEN VW/13.160 DRC',
    clientName: 'Supermercado Central Guarabira',
    region: 'Distribuição',
    deliveryDate: '2026-12-08',
    satisfaction: 'Excelente',
    onTime: true,
    notes: 'Entrega pontual realizada sem avarias e com validação digital.',
    responsible: 'João Silva',
    createdAtIso: '2026-12-08T09:30:00.000Z',
    updatedAtIso: '2026-12-08T09:30:00.000Z',
  },
  {
    id: 'fc-2',
    plate: 'NPR2601',
    fleetNumber: '7',
    vehicleModel: 'VOLKSWAGEN VW/17.250 CNC',
    clientName: 'Atacado São Sebastião',
    region: 'Distribuição',
    deliveryDate: '2026-12-09',
    satisfaction: 'Bom',
    onTime: true,
    notes: 'Cliente elogiou a presteza do motorista e organização da carga.',
    responsible: 'Marcos Oliveira',
    createdAtIso: '2026-12-09T14:15:00.000Z',
    updatedAtIso: '2026-12-09T14:15:00.000Z',
  },
  {
    id: 'fc-3',
    plate: 'SLB4A26',
    fleetNumber: '11',
    vehicleModel: 'VOLKSWAGEN VW/18.210 CRM',
    clientName: 'Mercadinho Boa Vista',
    region: 'Puxada',
    deliveryDate: '2026-12-10',
    satisfaction: 'Excelente',
    onTime: true,
    notes: 'Transferência de estoque concluída rigorosamente dentro da janela.',
    responsible: 'Carlos Souza',
    createdAtIso: '2026-12-10T08:00:00.000Z',
    updatedAtIso: '2026-12-10T08:00:00.000Z',
  },
];

export function loadLocalFocoClienteRecords(): FocoClienteRecord[] {
  if (typeof window === 'undefined') return DEFAULT_CLIENTE_RECORDS;
  try {
    const raw = window.localStorage.getItem(FOCO_CLIENTE_STORAGE_KEY);
    if (!raw) {
      saveLocalFocoClienteRecords(DEFAULT_CLIENTE_RECORDS);
      return DEFAULT_CLIENTE_RECORDS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CLIENTE_RECORDS;
    return parsed as FocoClienteRecord[];
  } catch {
    return DEFAULT_CLIENTE_RECORDS;
  }
}

export function saveLocalFocoClienteRecords(records: FocoClienteRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FOCO_CLIENTE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors
  }
}

export function createFocoClienteRecord(draft: FocoClienteDraft): FocoClienteRecord {
  const nowIso = new Date().toISOString();
  const id = `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    plate: draft.plate.trim().toUpperCase(),
    fleetNumber: draft.fleetNumber.trim(),
    vehicleModel: draft.vehicleModel.trim(),
    clientName: draft.clientName.trim() || 'Cliente não informado',
    region: draft.region.trim() || 'Distribuição',
    deliveryDate: /^\d{4}-\d{2}-\d{2}$/.test(draft.deliveryDate.trim())
      ? draft.deliveryDate.trim()
      : getLocalIsoDate(),
    satisfaction: draft.satisfaction,
    onTime: Boolean(draft.onTime),
    notes: draft.notes.trim(),
    responsible: draft.responsible.trim() || 'Gestor Frota',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}
