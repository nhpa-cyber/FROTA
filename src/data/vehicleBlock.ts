import {
  DocumentBlockReason,
  LegalizedDocumentRecord,
  Vehicle,
  VehicleBlockRecord,
  VehicleDocumentRecord,
} from '../types/fleet';

export const BLOCK_DOC_TYPES = [
  'CRLV',
  'ANTT',
  'Cronotacógrafo',
  'IPVA',
  'Alvará Vigilância Sanitária',
  'Extintor',
  'Outro',
] as const;

interface CompactBlockNotes {
  st: 'B' | 'R';
  rs: DocumentBlockReason;
  dt: string;
  pr?: string;
  rp?: string;
  ob?: string;
  ra?: string;
  rn?: string;
  vid?: string;
}

const utf8Encoder = new TextEncoder();

function trimStr(val: unknown, maxLen: number): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function serializeVehicleBlockNotes(data: {
  blockStatus: 'Bloqueado' | 'Regularizado';
  reason: DocumentBlockReason;
  docType: string;
  protocol?: string;
  responsible?: string;
  observation?: string;
  regularizedAt?: string;
  regularizedNotes?: string;
  vehicleId?: string;
}): string {
  const payload: CompactBlockNotes = {
    st: data.blockStatus === 'Regularizado' ? 'R' : 'B',
    rs:
      data.reason === 'Perdido' || data.reason === 'Roubado'
        ? data.reason
        : 'Vencido',
    dt: trimStr(data.docType || 'CRLV', 32) || 'CRLV',
  };

  const pr = trimStr(data.protocol, 40);
  const rp = trimStr(data.responsible, 40);
  let ob = trimStr(data.observation, 110);
  const ra = trimStr(data.regularizedAt, 20);
  let rn = trimStr(data.regularizedNotes, 110);
  const vid = trimStr(data.vehicleId, 48);

  if (pr) payload.pr = pr;
  if (rp) payload.rp = rp;
  if (ob) payload.ob = ob;
  if (ra) payload.ra = ra;
  if (rn) payload.rn = rn;
  if (vid) payload.vid = vid;

  let json = JSON.stringify(payload);
  while (utf8Encoder.encode(json).length > 480 && (ob.length > 10 || rn.length > 10)) {
    if (ob.length >= rn.length && ob.length > 10) {
      ob = ob.slice(0, Math.max(10, ob.length - 15));
      payload.ob = ob;
    } else if (rn.length > 10) {
      rn = rn.slice(0, Math.max(10, rn.length - 15));
      payload.rn = rn;
    }
    json = JSON.stringify(payload);
  }
  return json;
}

export function parseVehicleBlockRecord(
  doc: LegalizedDocumentRecord
): VehicleBlockRecord {
  let parsed: Partial<CompactBlockNotes> = {};
  try {
    if (doc.notes && doc.notes.trim().startsWith('{')) {
      parsed = JSON.parse(doc.notes) as Partial<CompactBlockNotes>;
    }
  } catch {
    parsed = {};
  }

  const reason: DocumentBlockReason =
    parsed.rs === 'Perdido' || parsed.rs === 'Roubado' ? parsed.rs : 'Vencido';
  const blockStatus = parsed.st === 'R' ? 'Regularizado' : 'Bloqueado';

  return {
    id: doc.id,
    vehicleId: parsed.vid || '',
    plate: doc.plate || 'SEM-PLACA',
    docType: parsed.dt || 'CRLV',
    reason,
    blockStatus,
    protocol: parsed.pr || '',
    responsible: parsed.rp || '',
    observation: parsed.ob || '',
    blockedAt: doc.referenceDate || doc.uploadedAt || '',
    regularizedAt: parsed.ra || '',
    regularizedNotes: parsed.rn || '',
    fileName: doc.fileName,
    fileType: doc.fileType,
    fileDataUrl: doc.fileDataUrl,
  };
}

export function parseVehicleBlockRecords(
  docs: LegalizedDocumentRecord[]
): VehicleBlockRecord[] {
  return docs
    .map(parseVehicleBlockRecord)
    .sort((a, b) => {
      if (a.blockStatus !== b.blockStatus) {
        return a.blockStatus === 'Bloqueado' ? -1 : 1;
      }
      return b.id.localeCompare(a.id);
    });
}

function parseBrOrIsoDate(raw: string): Date | null {
  const s = (raw || '').trim();
  if (!s) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (br) {
    const d = new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export interface ExpiredFleetAlert {
  key: string;
  vehicleId: string;
  plate: string;
  model: string;
  sector: string;
  docType: string;
  expiryDate: string;
  documentRecordId?: string;
}

export function detectExpiredFleetDocs(
  vehicles: Vehicle[],
  documents: VehicleDocumentRecord[],
  activeBlocks: VehicleBlockRecord[]
): ExpiredFleetAlert[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const blockedKeys = new Set(
    activeBlocks
      .filter((b) => b.blockStatus === 'Bloqueado')
      .map((b) => `${b.plate.toUpperCase()}::${b.docType.toLowerCase()}`)
  );

  const alerts = new Map<string, ExpiredFleetAlert>();
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const vehicleByPlate = new Map(vehicles.map((v) => [v.plate.toUpperCase(), v]));
  const docsByPairKey = new Map<string, VehicleDocumentRecord>();
  const docsByPlate = new Map<string, VehicleDocumentRecord[]>();

  for (const d of documents) {
    const plate = d.plate.toUpperCase();
    const pairKey = `${plate}::${d.type.toLowerCase()}`;
    if (!docsByPairKey.has(pairKey)) {
      docsByPairKey.set(pairKey, d);
    }
    const list = docsByPlate.get(plate) ?? [];
    list.push(d);
    docsByPlate.set(plate, list);

    if (d.status !== 'Vencido') continue;
    if (blockedKeys.has(pairKey) || alerts.has(pairKey)) continue;
    const veh = vehicleById.get(d.vehicleId) || vehicleByPlate.get(plate);
    if (!veh) continue;

    alerts.set(pairKey, {
      key: pairKey,
      vehicleId: veh.id,
      plate: veh.plate,
      model: veh.manufacturerModel || veh.model,
      sector: veh.sector,
      docType: d.type,
      expiryDate: d.expiryDate || 'Vencido',
      documentRecordId: d.id,
    });
  }

  const expiryMapFields: Array<{
    field: keyof Vehicle['expiryDates'];
    docType: string;
  }> = [
    { field: 'crlv', docType: 'CRLV' },
    { field: 'antt', docType: 'ANTT' },
    { field: 'cronotacografo', docType: 'Cronotacógrafo' },
    { field: 'ipva', docType: 'IPVA' },
    { field: 'alvaraSanitario', docType: 'Alvará Vigilância Sanitária' },
    { field: 'extintor', docType: 'Extintor' },
  ];

  for (const veh of vehicles) {
    const plate = veh.plate.toUpperCase();
    const vehDocs = docsByPlate.get(plate) ?? [];
    const vehicleMarkedEmDia =
      veh.finalStatus?.trim().toLowerCase() === 'em dia' ||
      (vehDocs.length > 0 && vehDocs.every((d) => d.status === 'Regular'));
    if (vehicleMarkedEmDia) continue;

    for (const { field, docType } of expiryMapFields) {
      const rawDate = veh.expiryDates?.[field] || '';
      const parsedDate = parseBrOrIsoDate(rawDate);
      if (!parsedDate || parsedDate >= today) continue;
      const pairKey = `${plate}::${docType.toLowerCase()}`;
      const existingDoc = docsByPairKey.get(pairKey);
      if (existingDoc && existingDoc.status !== 'Vencido') continue;
      if (blockedKeys.has(pairKey) || alerts.has(pairKey)) continue;
      alerts.set(pairKey, {
        key: pairKey,
        vehicleId: veh.id,
        plate: veh.plate,
        model: veh.manufacturerModel || veh.model,
        sector: veh.sector,
        docType,
        expiryDate: rawDate,
      });
    }
  }

  return Array.from(alerts.values()).sort((a, b) => a.plate.localeCompare(b.plate));
}
