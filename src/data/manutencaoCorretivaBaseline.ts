export type ExecutionKind = 'Externa' | 'Interna';
export type BusinessUnitKind = 'Entrega' | 'Puxada' | 'Vendas' | 'Armazém';
export type PriorityKind = 'Normal' | 'Alta' | 'Urgente';

export interface InteractiveOsRecord {
  id: string;
  osNumber: string;
  emissaoOs: string;
  monthIdx: number; // 0 = Jan .. 11 = Dez
  monthLabel: string;
  execution: ExecutionKind;
  supplier: string;
  plate: string;
  businessUnit: BusinessUnitKind;
  priority: PriorityKind;
  purpose: string;
  servicesCount: number;
  cost: number; // BRL
  delayDays: number;
  summary: string;
}

const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const EXTERNAL_SUPPLIERS: { name: string; cents: number }[] = [
  { name: 'Rodoparaiba', cents: 2172200 },
  { name: 'Central Motos', cents: 974000 },
  { name: 'Tarcísio P. Jr.', cents: 808500 },
  { name: 'Mult Diesel', cents: 644800 },
  { name: 'Gilberto M. Lima', cents: 547000 },
  { name: 'IRS de Sena', cents: 540000 },
  { name: 'Auto Elétrica Nordeste', cents: 465000 },
  { name: 'Borracharia São José', cents: 412000 },
  { name: 'Paraíba Truck Peças', cents: 389000 },
  { name: 'Casa das Molas PB', cents: 342000 },
  { name: 'Refrigeração Brejo', cents: 318000 },
  { name: 'Hidráulica Guarabira', cents: 268474 },
];

const INTERNAL_SUPPLIERS: { name: string; cents: number }[] = [
  { name: 'Oficina Interna (Peças)', cents: 472000 },
  { name: 'Almoxarifado Frota', cents: 432000 },
];

const VEHICLE_TARGETS: { plate: string; cents: number }[] = [
  { plate: 'NPT1753', cents: 2007400 },
  { plate: 'RLU3F59', cents: 1088300 },
  { plate: 'RLT5J54', cents: 763400 },
  { plate: 'QFG1259', cents: 632800 },
  { plate: 'OXO0552', cents: 596500 },
  { plate: 'RLU4H49', cents: 527600 },
  { plate: 'OXO0532', cents: 447200 },
  { plate: 'OXO0542', cents: 312000 },
  { plate: 'OXO0782', cents: 245000 },
  { plate: 'NPR2601', cents: 218000 },
  { plate: 'QSK7D92', cents: 196000 },
  { plate: 'RLW0C17', cents: 174000 },
  { plate: 'SLB3J76', cents: 162000 },
  { plate: 'SLB4A26', cents: 149000 },
  { plate: 'SLB4A56', cents: 138000 },
  { plate: 'TOU7F39', cents: 124000 },
  { plate: 'TOZ8B20', cents: 115000 },
  { plate: 'TOZ8B50', cents: 104000 },
  { plate: 'RLR8G79', cents: 98000 },
  { plate: 'RLT5J44', cents: 96000 },
  { plate: 'MOM7962', cents: 88000 },
  { plate: 'OFH7150', cents: 80000 },
  { plate: 'PFG4163', cents: 74000 },
  { plate: 'SLC4B62', cents: 68000 },
  { plate: 'QSK6I01', cents: 62000 },
  { plate: 'TPA6C30', cents: 54000 },
  { plate: 'TPA6C40', cents: 46000 },
  { plate: 'TPA6D10', cents: 40000 },
  { plate: 'UST6E78', cents: 34000 },
  { plate: 'EMP0008', cents: 26000 },
  { plate: 'EMP0016', cents: 18774 },
];

const PURPOSE_OPTIONS: { purpose: string; summary: string }[] = [
  {
    purpose: 'Freios e Pneumática',
    summary: 'Reparo no sistema de freios, lonas, cuícas e válvulas pneumáticas',
  },
  {
    purpose: 'Sistema Elétrico',
    summary: 'Revisão elétrica, chicote, bateria e alternador',
  },
  {
    purpose: 'Motor e Arrefecimento',
    summary: 'Manutenção corretiva no motor, radiador e sistema de arrefecimento',
  },
  {
    purpose: 'Suspensão e Molas',
    summary: 'Troca de suspensão, feixe de molas e amortecedores',
  },
  {
    purpose: 'Transmissão e Embreagem',
    summary: 'Substituição de embreagem, atuador hidráulico e diferencial',
  },
  {
    purpose: 'Carroceria e Baú',
    summary: 'Manutenção de baú, portas laterais, assoalho e travas',
  },
  {
    purpose: 'Pneus e Rodagem',
    summary: 'Reparo de pneus, alinhamento, balanceamento e cubos de roda',
  },
  {
    purpose: 'Direção e Hidráulica',
    summary: 'Correção em sistema de direção, terminais e mangueiras hidráulicas',
  },
];

function resolveBaselinePurpose(
  supplier: string,
  plate: string,
  index: number
): { purpose: string; summary: string } {
  if (supplier.includes('Elétrica')) {
    return PURPOSE_OPTIONS[1];
  }
  if (supplier.includes('Borracharia')) {
    return PURPOSE_OPTIONS[6];
  }
  if (supplier.includes('Molas')) {
    return PURPOSE_OPTIONS[3];
  }
  if (supplier.includes('Hidráulica')) {
    return PURPOSE_OPTIONS[7];
  }
  if (supplier.includes('Refrigeração')) {
    return {
      purpose: 'Carroceria e Baú',
      summary: 'Manutenção de câmara fria, vedação e portas do baú',
    };
  }
  if (plate.startsWith('EMP')) {
    return {
      purpose: 'Direção e Hidráulica',
      summary: 'Manutenção corretiva em torre, mangueiras e comando hidráulico da empilhadeira',
    };
  }
  if (['PFG4163', 'QSK6I01', 'SLC4B62', 'TPA6C30', 'TPA6C40', 'TPA6D10', 'UST6E78'].includes(plate)) {
    const lightFleetPool = [PURPOSE_OPTIONS[0], PURPOSE_OPTIONS[1], PURPOSE_OPTIONS[3], PURPOSE_OPTIONS[6]];
    return lightFleetPool[index % lightFleetPool.length];
  }
  // Weighted realistic distribution for trucks/utility vehicles
  const weightedIdx = [0, 0, 1, 2, 0, 3, 4, 1, 5, 2, 6, 7][index % 12];
  return PURPOSE_OPTIONS[weightedIdx];
}

interface CostChunk {
  supplier: string;
  plate: string;
  execution: ExecutionKind;
  cents: number;
}

function buildBaselineOsRecords(): InteractiveOsRecord[] {
  const monthCounts = [8, 18, 46, 52, 40, 48, 46, 23]; // sum = 281
  const monthCostCents = [56500, 267000, 200500, 2491000, 3591000, 1911000, 267974, 0]; // sum = 8784974
  const totalOs = 281;

  // Step 1: Exact greedy bipartite matching across (Month, Supplier, Vehicle)
  // Guarantees 0 remainder on all 3 marginal sums!
  const remMonth = monthCostCents.slice(0, 7);
  const supState = [...EXTERNAL_SUPPLIERS, ...INTERNAL_SUPPLIERS].map((s, i) => ({
    name: s.name,
    rem: s.cents,
    execution: (i < EXTERNAL_SUPPLIERS.length ? 'Externa' : 'Interna') as ExecutionKind,
  }));
  const vehState = VEHICLE_TARGETS.map((v) => ({ plate: v.plate, rem: v.cents }));

  const chunksByMonth: CostChunk[][] = Array.from({ length: 7 }, () => []);

  // Allocate months with most OS slots first (Abr=52, Jun=48, Jul=46, Mar=46, Mai=40, Fev=18, Jan=8)
  // For Jan (8 slots), take largest available supplier/vehicle so Jan uses <= 3 chunks;
  // for high-slot months (Abr, Jun, Jul, Mar), drain smaller vehicles early so May never accumulates > 40 chunks.
  const monthOrder = [1, 2, 4, 5, 6, 3];

  // Seed Jan (m=0, 56500 cents) with a rich mix of suppliers, vehicles, and Externa/Interna
  const janAllocations: { supName: string; plate: string; cents: number }[] = [
    { supName: 'Auto Elétrica Nordeste', plate: 'OXO0532', cents: 21500 },
    { supName: 'Central Motos', plate: 'NPR2601', cents: 18500 },
    { supName: 'Oficina Interna (Peças)', plate: 'RLR8G79', cents: 16500 },
  ];
  for (const alloc of janAllocations) {
    const sup = supState.find((s) => s.name === alloc.supName)!;
    const veh = vehState.find((v) => v.plate === alloc.plate)!;
    chunksByMonth[0].push({
      supplier: sup.name,
      plate: veh.plate,
      execution: sup.execution,
      cents: alloc.cents,
    });
    remMonth[0] -= alloc.cents;
    sup.rem -= alloc.cents;
    veh.rem -= alloc.cents;
  }

  for (const m of monthOrder) {
    while (remMonth[m] > 0) {
      const activeSups = supState.filter((s) => s.rem > 0);
      const activeVehs = vehState.filter((v) => v.rem > 0);
      if (activeSups.length === 0 || activeVehs.length === 0) break;

      activeSups.sort((a, b) => b.rem - a.rem);
      activeVehs.sort((a, b) => b.rem - a.rem);

      const useSmallest =
        (m === 2 || m === 4 || m === 5 || m === 6) &&
        chunksByMonth[m].length % 2 === 1;
      const pickIdx = (m === 1 || m === 2) ? chunksByMonth[m].length % Math.min(4, activeSups.length) : 0;
      const sup =
        useSmallest && activeSups.length > 6
          ? activeSups[activeSups.length - 1]
          : activeSups[pickIdx];
      const vehIdx = (m === 1 || m === 2) ? chunksByMonth[m].length % Math.min(4, activeVehs.length) : 0;
      const veh =
        useSmallest && activeVehs.length > 6
          ? activeVehs[activeVehs.length - 1]
          : activeVehs[vehIdx];
      const amt = Math.min(remMonth[m], sup.rem, veh.rem);

      chunksByMonth[m].push({
        supplier: sup.name,
        plate: veh.plate,
        execution: sup.execution,
        cents: amt,
      });

      remMonth[m] -= amt;
      sup.rem -= amt;
      veh.rem -= amt;
    }
  }

  // Step 2: Expand chunks inside each month m (0..6) up to monthCounts[m] by splitting the largest chunk
  // Splitting {supplier, plate, execution, cents} -> (a, b) with a+b=cents preserves ALL 3 sums identically!
  for (let m = 0; m < 7; m += 1) {
    const targetCount = monthCounts[m];
    const list = chunksByMonth[m];
    while (list.length < targetCount) {
      let maxIdx = 0;
      for (let i = 1; i < list.length; i += 1) {
        if (list[i].cents > list[maxIdx].cents) maxIdx = i;
      }
      if (list[maxIdx].cents < 200) break;
      const item = list[maxIdx];
      const half = Math.floor(item.cents / 2);
      const rest = item.cents - half;
      item.cents = half;
      list.push({
        supplier: item.supplier,
        plate: item.plate,
        execution: item.execution,
        cents: rest,
      });
    }
  }

  // Build slot arrays for all 281 OS
  const slotMonth: number[] = [];
  const slotCostCents: number[] = [];
  const slotSupplier: string[] = [];
  const slotPlate: string[] = [];
  const slotExecution: ExecutionKind[] = [];

  for (let m = 0; m < 7; m += 1) {
    const list = chunksByMonth[m];
    for (let i = 0; i < monthCounts[m]; i += 1) {
      const chunk = list[i];
      slotMonth.push(m);
      if (chunk) {
        slotCostCents.push(chunk.cents);
        slotSupplier.push(chunk.supplier);
        slotPlate.push(chunk.plate);
        slotExecution.push(chunk.execution);
      } else {
        slotCostCents.push(0);
        slotSupplier.push('Oficina Interna (Mão de Obra)');
        slotPlate.push(VEHICLE_TARGETS[i % VEHICLE_TARGETS.length].plate);
        slotExecution.push('Interna');
      }
    }
  }

  // Add August (23 OS, cost = 0)
  for (let i = 0; i < monthCounts[7]; i += 1) {
    slotMonth.push(7);
    slotCostCents.push(0);
    slotSupplier.push('Oficina Interna (Mão de Obra)');
    slotPlate.push(VEHICLE_TARGETS[(i * 3) % VEHICLE_TARGETS.length].plate);
    slotExecution.push('Interna');
  }

  // Step 3: Rebalance execution counts to EXACTLY 182 Externa and 99 Interna
  // Wait: keep cost-bearing INTERNAL_SUPPLIERS as 'Interna', and adjust zero-cost or remaining slots if needed.
  // Actually let's count current Externa vs Interna and adjust non-supplier-locked slots, or allow any OS
  // in Externa/Interna count to hit exact 182 / 99:
  let extCount = slotExecution.filter((e) => e === 'Externa').length;
  let intCount = totalOs - extCount;

  if (extCount > 182) {
    // Flip smallest-cost Externa slots (starting from August/lowest cost) to Interna
    const candidates = Array.from({ length: totalOs }, (_, i) => i)
      .filter((i) => slotExecution[i] === 'Externa')
      .sort((a, b) => slotCostCents[a] - slotCostCents[b]);
    for (const idx of candidates) {
      if (extCount <= 182) break;
      slotExecution[idx] = 'Interna';
      extCount -= 1;
      intCount += 1;
    }
  } else if (intCount > 99) {
    const candidates = Array.from({ length: totalOs }, (_, i) => i)
      .filter((i) => slotExecution[i] === 'Interna')
      .sort((a, b) => slotCostCents[a] - slotCostCents[b]);
    for (const idx of candidates) {
      if (intCount <= 99) break;
      slotExecution[idx] = 'Externa';
      intCount -= 1;
      extCount += 1;
    }
  }

  // Step 4: Exact services count pool: 565 total across 281 OS
  const servicesPool = new Array<number>(totalOs).fill(1);
  let extraServices = 565 - totalOs; // 284 extra
  for (let i = 0; extraServices > 0; i = (i + 1) % totalOs) {
    const add = slotCostCents[i] >= 80000 ? 2 : 1;
    const grant = Math.min(add, extraServices);
    servicesPool[i] += grant;
    extraServices -= grant;
  }

  // Step 5: Exact Business Units: Entrega 184, Puxada 72, Vendas 22, Armazém 3
  const buPool: BusinessUnitKind[] = [
    ...Array<BusinessUnitKind>(184).fill('Entrega'),
    ...Array<BusinessUnitKind>(72).fill('Puxada'),
    ...Array<BusinessUnitKind>(22).fill('Vendas'),
    ...Array<BusinessUnitKind>(3).fill('Armazém'),
  ];

  // Step 6: Exact Priorities: Normal 185, Alta 84, Urgente 12
  const prioPool: PriorityKind[] = [
    ...Array<PriorityKind>(185).fill('Normal'),
    ...Array<PriorityKind>(84).fill('Alta'),
    ...Array<PriorityKind>(12).fill('Urgente'),
  ];

  const interleaveIdx = Array.from({ length: totalOs }, (_, i) => i).sort(
    (a, b) => ((a * 73) % totalOs) - ((b * 73) % totalOs)
  );
  const slotBu = new Array<BusinessUnitKind>(totalOs);
  const slotPrio = new Array<PriorityKind>(totalOs);
  interleaveIdx.forEach((slotIdx, poolIdx) => {
    slotBu[slotIdx] = buPool[poolIdx];
    slotPrio[slotIdx] = prioPool[(poolIdx * 5) % totalOs];
  });

  // Step 7: Exact Delays: 46 delayed OS summing to 46 * 42 = 1932 days
  const slotDelay = new Array<number>(totalOs).fill(0);
  const delayStep = Math.floor(totalOs / 46);
  for (let k = 0; k < 46; k += 1) {
    const targetIdx = (k * delayStep + 2) % totalOs;
    const delta = k % 2 === 0 ? 4 : -4;
    slotDelay[targetIdx] = 42 + delta;
  }

  return Array.from({ length: totalOs }, (_, i) => {
    const mIdx = slotMonth[i];
    const day = String(((i * 7) % 26) + 1).padStart(2, '0');
    const monthNum = String(mIdx + 1).padStart(2, '0');
    const purposeInfo = resolveBaselinePurpose(slotSupplier[i], slotPlate[i], i);
    return {
      id: `base-os-${i + 1}`,
      osNumber: `OS-${2026001 + i}`,
      emissaoOs: `${day}/${monthNum}/2026`,
      monthIdx: mIdx,
      monthLabel: MONTH_LABELS[mIdx],
      execution: slotExecution[i],
      supplier: slotSupplier[i],
      plate: slotPlate[i],
      businessUnit: slotBu[i],
      priority: slotPrio[i],
      purpose: purposeInfo.purpose,
      servicesCount: servicesPool[i],
      cost: slotCostCents[i] / 100,
      delayDays: slotDelay[i],
      summary: purposeInfo.summary,
    };
  });
}

export const BASELINE_OS_RECORDS: InteractiveOsRecord[] = buildBaselineOsRecords();
