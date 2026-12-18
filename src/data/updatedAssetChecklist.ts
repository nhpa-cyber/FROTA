import {
  AssetChecklistCategory,
  AssetChecklistModalType,
  BlitzItemStatus,
  ComplianceMonth,
  LegalizedDocumentRecord,
  UpdatedAssetChecklistItemDef,
  UpdatedAssetInspectionEntry,
  Vehicle,
} from '../types/fleet';
import { BLITZ_MONTHS, getCurrentComplianceMonth } from './blitzEntregaSeed';

export const ASSET_CHECKLIST_CATEGORIES: AssetChecklistCategory[] = [
  'Lasers & Luzes de Segregação',
  'Câmeras, Sensores & Telemetria',
  'Segurança Ativa & Bloqueios',
  'Iluminação LED & Energia',
];

export const ASSET_CHECKLIST_MODALS: AssetChecklistModalType[] = [
  'Entrega (Caminhão)',
  'Puxada (Carreta/Cavalo)',
  'Armazém (Empilhadeira)',
  'Frota Leve',
];

export const ASSET_CHECKLIST_INSP_MIME =
  'application/vnd.pb-asset-checklist-insp+json';
export const ASSET_CHECKLIST_ITEM_MIME =
  'application/vnd.pb-asset-checklist-item+json';

export const DEFAULT_UPDATED_ASSET_ITEMS: UpdatedAssetChecklistItemDef[] = [
  // 1. Lasers & Luzes de Segregação
  {
    id: 'ua_las_01',
    code: '1.1',
    category: 'Lasers & Luzes de Segregação',
    name: 'Laser / Luz de Segregação Traseira (Red Zone)',
    description:
      'Projeção luminosa traseira delimitando distância segura de aproximação em manobras e pátio.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_las_02',
    code: '1.2',
    category: 'Lasers & Luzes de Segregação',
    name: 'Lasers Laterais de Segregação (Esquerda e Direita)',
    description:
      'Linhas laser ou faixa luminosa vermelha nas laterais para evitar atropelamento em corredor e descarga.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_las_03',
    code: '1.3',
    category: 'Lasers & Luzes de Segregação',
    name: 'Blue Spot Dianteiro / Traseiro (Projetor Azul)',
    description:
      'Projetor LED azul no chão indicando trajetória e aproximação de empilhadeira em cruzamentos.',
    modals: ['Armazém (Empilhadeira)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_las_04',
    code: '1.4',
    category: 'Lasers & Luzes de Segregação',
    name: 'Luzes de Segregação de Pátio / Cortina Luminosa de Doca',
    description:
      'Feixe visível em baixa luminosidade para segregação pedestre x equipamento durante carga e descarga.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_las_05',
    code: '1.5',
    category: 'Lasers & Luzes de Segregação',
    name: 'Giroflex / Sinalizador Estroboscópico LED Alta Visibilidade',
    description:
      'Sinalização rotativa ou estroboscópica no teto/topo operante e sem trincas ou falha elétrica.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Grave',
    active: true,
  },

  // 2. Câmeras, Sensores & Telemetria
  {
    id: 'ua_cam_01',
    code: '2.1',
    category: 'Câmeras, Sensores & Telemetria',
    name: 'Câmera de Ré com Monitor / Tela na Cabine',
    description:
      'Imagem nítida automática ao engatar a ré, sem atraso, borrão ou cabo rompido.',
    modals: [
      'Entrega (Caminhão)',
      'Puxada (Carreta/Cavalo)',
      'Armazém (Empilhadeira)',
      'Frota Leve',
    ],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_cam_02',
    code: '2.2',
    category: 'Câmeras, Sensores & Telemetria',
    name: 'Sensor Ultrassônico de Ré / Alerta de Obstáculo',
    description:
      'Sensores traseiros ativos com aviso sonoro/visual progressivo ao se aproximar de docas ou obstáculos.',
    modals: ['Entrega (Caminhão)', 'Frota Leve', 'Armazém (Empilhadeira)'],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_cam_03',
    code: '2.3',
    category: 'Câmeras, Sensores & Telemetria',
    name: 'Câmera de Ponto Cego / Lateral ou 360°',
    description:
      'Cobertura visual das laterais e zona cega do baú/sider integrada ao monitor interno.',
    modals: ['Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_cam_04',
    code: '2.4',
    category: 'Câmeras, Sensores & Telemetria',
    name: 'Câmera Interna / Sensor de Fadiga & Telemetria (Veltec)',
    description:
      'Módulo de telemetria e monitoramento de direção sem obstrução de lente, LED ativo e gravação online.',
    modals: ['Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)', 'Frota Leve'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_cam_05',
    code: '2.5',
    category: 'Câmeras, Sensores & Telemetria',
    name: 'Alarme Sonoro de Ré / Aproximação Inteligente',
    description:
      'Sinal sonoro automático acionado na marcha ré com volume audível no pátio e área de entrega.',
    modals: [
      'Entrega (Caminhão)',
      'Puxada (Carreta/Cavalo)',
      'Armazém (Empilhadeira)',
      'Frota Leve',
    ],
    severity: 'Bloqueio Imediato',
    active: true,
  },

  // 3. Segurança Ativa & Bloqueios
  {
    id: 'ua_seg_01',
    code: '3.1',
    category: 'Segurança Ativa & Bloqueios',
    name: 'Bloqueio Eletrônico / Intertravamento de Cinto na Partida',
    description:
      'Sensor de cinto conectado impedindo operação insegura ou disparando alerta sonoro imediato.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_seg_02',
    code: '3.2',
    category: 'Segurança Ativa & Bloqueios',
    name: 'Sensor de Presença no Assento (Homem-Morto)',
    description:
      'Interrupção automática da tração/elevação quando o operador deixa o assento da empilhadeira.',
    modals: ['Armazém (Empilhadeira)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_seg_03',
    code: '3.3',
    category: 'Segurança Ativa & Bloqueios',
    name: 'Limitador Eletrônico de Velocidade (Pátio / Operação)',
    description:
      'Parametrização ativa conforme padrão de segurança da unidade (sem bypass ou adulteração).',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_seg_04',
    code: '3.4',
    category: 'Segurança Ativa & Bloqueios',
    name: 'Alarme / Trava de Freio de Estacionamento (Porta Aberta)',
    description:
      'Alerta sonoro caso a porta abra sem freio estacionário acionado ou falha no acionamento.',
    modals: ['Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)', 'Armazém (Empilhadeira)'],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_seg_05',
    code: '3.5',
    category: 'Segurança Ativa & Bloqueios',
    name: 'Controle de Acesso por Crachá / RFID do Condutor',
    description:
      'Leitor RFID operando normalmente para liberar partida apenas para operador/motorista habilitado.',
    modals: ['Armazém (Empilhadeira)', 'Entrega (Caminhão)'],
    severity: 'Grave',
    active: true,
  },

  // 4. Iluminação LED & Energia
  {
    id: 'ua_led_01',
    code: '4.1',
    category: 'Iluminação LED & Energia',
    name: 'Faroletes Auxiliares LED (Frente e Ré)',
    description:
      'Conjunto de iluminação LED dianteiro e traseiro de trabalho com foco íntegro e sem oscilação.',
    modals: [
      'Armazém (Empilhadeira)',
      'Entrega (Caminhão)',
      'Puxada (Carreta/Cavalo)',
      'Frota Leve',
    ],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_led_02',
    code: '4.2',
    category: 'Iluminação LED & Energia',
    name: 'Iluminação Interna em LED do Baú / Sider',
    description:
      'Fitas/luminárias LED no compartimento de carga garantindo visibilidade segura em entregas noturnas.',
    modals: ['Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Leve/Médio',
    active: true,
  },
  {
    id: 'ua_led_03',
    code: '4.3',
    category: 'Iluminação LED & Energia',
    name: 'Proteção de Bateria, Chave Geral e Chicotes Sem Exposição',
    description:
      'Tampa protetora íntegra, chave geral acessível e chicotes elétricos dos novos ativos isolados.',
    modals: [
      'Entrega (Caminhão)',
      'Puxada (Carreta/Cavalo)',
      'Armazém (Empilhadeira)',
      'Frota Leve',
    ],
    severity: 'Bloqueio Imediato',
    active: true,
  },
  {
    id: 'ua_led_04',
    code: '4.4',
    category: 'Iluminação LED & Energia',
    name: 'Calços de Roda / Kit Ergonomia e Antiderrapante em Plataforma',
    description:
      'Calços disponíveis, plataforma retrátil com piso antiderrapante íntegro e trava firme.',
    modals: ['Entrega (Caminhão)', 'Puxada (Carreta/Cavalo)'],
    severity: 'Grave',
    active: true,
  },
  {
    id: 'ua_led_05',
    code: '4.5',
    category: 'Iluminação LED & Energia',
    name: 'Sensor / Indicador de Calibragem e Milimetragem de Pneus',
    description:
      'Verificação de calibragem, sulco acima de 1,6 mm e sensores/tampas de válvula operantes.',
    modals: [
      'Entrega (Caminhão)',
      'Puxada (Carreta/Cavalo)',
      'Frota Leve',
      'Armazém (Empilhadeira)',
    ],
    severity: 'Grave',
    active: true,
  },
];

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function inferAssetChecklistModal(vehicle?: Vehicle): AssetChecklistModalType {
  if (!vehicle) return 'Entrega (Caminhão)';
  if (vehicle.category === 'Empilhadeira' || vehicle.sector === 'Armazém') {
    return 'Armazém (Empilhadeira)';
  }
  if (
    vehicle.sector === 'Puxada' ||
    vehicle.category === 'Carga Semi-Reboque' ||
    vehicle.category === 'Tração Caminhão Trator'
  ) {
    return 'Puxada (Carreta/Cavalo)';
  }
  if (vehicle.category === 'Frota Leve' || vehicle.sector === 'Vendas') {
    return 'Frota Leve';
  }
  return 'Entrega (Caminhão)';
}

export function computeUpdatedAssetInspectionStats(
  itemsList: UpdatedAssetChecklistItemDef[],
  itemsMap: Record<string, BlitzItemStatus>
): {
  percentual: number;
  okCount: number;
  nokCount: number;
  naCount: number;
} {
  let okCount = 0;
  let nokCount = 0;
  let naCount = 0;
  for (const def of itemsList) {
    const st = itemsMap[def.id];
    if (st === 'OK') okCount += 1;
    else if (st === 'NOK') nokCount += 1;
    else if (st === 'NA') naCount += 1;
  }
  const applicable = okCount + nokCount;
  const percentual = applicable === 0 ? 100 : Math.round((okCount / applicable) * 100);
  return { percentual, okCount, nokCount, naCount };
}

export function buildUpdatedAssetItemRecord(
  item: UpdatedAssetChecklistItemDef,
  nowDate = new Date().toLocaleDateString('pt-BR')
): LegalizedDocumentRecord {
  const safeId =
    item.id && item.id.startsWith('caa-itm-')
      ? item.id
      : `caa-itm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const payload: UpdatedAssetChecklistItemDef = {
    ...item,
    id: safeId,
    isCustom: true,
    active: item.active !== false,
  };
  const serialized = `data:${ASSET_CHECKLIST_ITEM_MIME};base64,${encodeUtf8Base64(
    JSON.stringify(payload)
  )}`;

  return {
    id: safeId,
    folder: 'CHECKLIST ATIVOS',
    subfolder: '',
    fileName: `ITEM_${payload.code || 'CUSTOM'}_${payload.name}`.slice(0, 120),
    fileType: ASSET_CHECKLIST_ITEM_MIME,
    fileSize: serialized.length,
    plate: 'CATALOGO',
    expiryDate: payload.active !== false ? 'ATIVO' : 'INATIVO',
    referenceDate: nowDate,
    notes: `${payload.category} · ${payload.severity} · ${payload.name}`.slice(0, 500),
    uploadedAt: nowDate,
    fileDataUrl: serialized,
  };
}

export function parseUpdatedAssetCatalog(
  docs: LegalizedDocumentRecord[]
): UpdatedAssetChecklistItemDef[] {
  const customItems: UpdatedAssetChecklistItemDef[] = [];
  const disabledIds = new Set<string>();

  for (const d of docs) {
    if (d.folder !== 'CHECKLIST ATIVOS') continue;
    if (d.id.startsWith('caa-tog-') && d.expiryDate === 'INATIVO' && d.plate) {
      disabledIds.add(d.plate.toLowerCase());
      continue;
    }
    if (!d.id.startsWith('caa-itm-') || !d.fileDataUrl?.startsWith('data:')) {
      continue;
    }
    const commaIdx = d.fileDataUrl.indexOf(',');
    if (commaIdx === -1) continue;
    try {
      const raw = d.fileDataUrl.slice(commaIdx + 1);
      const json = d.fileDataUrl.slice(0, commaIdx).includes(';base64')
        ? decodeUtf8Base64(raw)
        : decodeURIComponent(raw);
      const parsed = JSON.parse(json) as Partial<UpdatedAssetChecklistItemDef>;
      if (!parsed.name) continue;
      const category = ASSET_CHECKLIST_CATEGORIES.includes(
        parsed.category as AssetChecklistCategory
      )
        ? (parsed.category as AssetChecklistCategory)
        : 'Lasers & Luzes de Segregação';
      const severity =
        parsed.severity === 'Bloqueio Imediato' ||
        parsed.severity === 'Grave' ||
        parsed.severity === 'Leve/Médio'
          ? parsed.severity
          : 'Grave';
      const modals: AssetChecklistModalType[] = Array.isArray(parsed.modals)
        ? parsed.modals.filter((m): m is AssetChecklistModalType =>
            ASSET_CHECKLIST_MODALS.includes(m as AssetChecklistModalType)
          )
        : ['Entrega (Caminhão)'];

      customItems.push({
        id: d.id,
        code: String(parsed.code || `C.${customItems.length + 1}`),
        category,
        name: String(parsed.name),
        description: String(parsed.description || ''),
        modals: modals.length > 0 ? modals : ['Entrega (Caminhão)'],
        severity,
        isCustom: true,
        active: d.expiryDate !== 'INATIVO' && parsed.active !== false,
      });
    } catch {
      // ignore invalid item payload
    }
  }

  const defaults = DEFAULT_UPDATED_ASSET_ITEMS.map((item) => ({
    ...item,
    active: !disabledIds.has(item.id.toLowerCase()),
  }));

  return [...defaults, ...customItems];
}

export function buildUpdatedAssetInspectionRecord(
  entry: UpdatedAssetInspectionEntry,
  nowDate = new Date().toLocaleDateString('pt-BR')
): LegalizedDocumentRecord {
  const plateClean = entry.plate.trim().toUpperCase() || 'SEM-PLACA';
  const safeId =
    entry.id && entry.id.startsWith('caa-chk-')
      ? entry.id
      : `caa-chk-${plateClean.replace(/[^A-Z0-9]/g, '').toLowerCase()}-${Date.now().toString(36)}`;

  const payload: UpdatedAssetInspectionEntry = {
    ...entry,
    id: safeId,
    plate: plateClean,
  };
  const serialized = `data:${ASSET_CHECKLIST_INSP_MIME};base64,${encodeUtf8Base64(
    JSON.stringify(payload)
  )}`;

  return {
    id: safeId,
    folder: 'CHECKLIST ATIVOS',
    subfolder: '',
    fileName: `CHK_ATIVOS_${plateClean}_${payload.month}`.slice(0, 120),
    fileType: ASSET_CHECKLIST_INSP_MIME,
    fileSize: serialized.length,
    plate: plateClean.slice(0, 20),
    expiryDate: payload.month,
    referenceDate: payload.inspectionDate.slice(0, 40),
    notes: `${payload.percentual}% (${payload.nokCount} NOK) · ${payload.modal} · ${payload.inspector}`.slice(
      0,
      500
    ),
    uploadedAt: nowDate,
    fileDataUrl: serialized,
  };
}

export function parseUpdatedAssetInspections(
  docs: LegalizedDocumentRecord[],
  catalogItems: UpdatedAssetChecklistItemDef[]
): UpdatedAssetInspectionEntry[] {
  const validMonths = new Set<ComplianceMonth>(BLITZ_MONTHS.map((m) => m.month));
  const out: UpdatedAssetInspectionEntry[] = [];

  for (const d of docs) {
    if (d.folder !== 'CHECKLIST ATIVOS' || !d.id.startsWith('caa-chk-')) continue;
    if (!d.fileDataUrl?.startsWith('data:')) continue;
    const commaIdx = d.fileDataUrl.indexOf(',');
    if (commaIdx === -1) continue;
    try {
      const raw = d.fileDataUrl.slice(commaIdx + 1);
      const json = d.fileDataUrl.slice(0, commaIdx).includes(';base64')
        ? decodeUtf8Base64(raw)
        : decodeURIComponent(raw);
      const parsed = JSON.parse(json) as Partial<UpdatedAssetInspectionEntry>;
      if (!parsed.plate) continue;

      const items: Record<string, BlitzItemStatus> = {};
      if (parsed.items && typeof parsed.items === 'object') {
        for (const [k, v] of Object.entries(parsed.items)) {
          if (v === 'OK' || v === 'NOK' || v === 'NA') {
            items[k] = v;
          }
        }
      }

      const modal = ASSET_CHECKLIST_MODALS.includes(
        parsed.modal as AssetChecklistModalType
      )
        ? (parsed.modal as AssetChecklistModalType)
        : 'Entrega (Caminhão)';

      const applicableCatalog = catalogItems.filter(
        (c) => c.active !== false && c.modals.includes(modal)
      );
      const stats = computeUpdatedAssetInspectionStats(
        applicableCatalog.length > 0 ? applicableCatalog : catalogItems,
        items
      );

      out.push({
        id: d.id,
        plate: String(parsed.plate).toUpperCase().trim(),
        modal,
        month: validMonths.has(parsed.month as ComplianceMonth)
          ? (parsed.month as ComplianceMonth)
          : getCurrentComplianceMonth(),
        inspectionDate: String(parsed.inspectionDate || d.referenceDate || ''),
        inspector: String(parsed.inspector || 'Liderança Frota'),
        generalNotes: String(parsed.generalNotes || ''),
        items,
        itemNotes:
          parsed.itemNotes && typeof parsed.itemNotes === 'object'
            ? (parsed.itemNotes as Record<string, string>)
            : {},
        percentual:
          typeof parsed.percentual === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.percentual)))
            : stats.percentual,
        okCount:
          typeof parsed.okCount === 'number' ? parsed.okCount : stats.okCount,
        nokCount:
          typeof parsed.nokCount === 'number' ? parsed.nokCount : stats.nokCount,
        naCount:
          typeof parsed.naCount === 'number' ? parsed.naCount : stats.naCount,
      });
    } catch {
      // ignore invalid record
    }
  }

  return out;
}
