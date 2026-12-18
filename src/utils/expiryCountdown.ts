export interface DaysToExpiryInfo {
  label: string;
  badgeClass: string;
  diffDays: number;
}

export function parseExpiryDate(raw: string): Date | null {
  const s = (raw || '').trim();
  if (!s) return null;

  const br = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(s);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]) - 1;
    const year = Number(br[3]);
    const d = new Date(year, month, day);
    if (d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  }

  const iso = /^(\d{4})[/-](\d{2})[/-](\d{2})$/.exec(s);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    const d = new Date(year, month, day);
    if (d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) {
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  }

  return null;
}

export function getDaysToExpiryInfo(expiryDate: string): DaysToExpiryInfo | null {
  const target = parseExpiryDate(expiryDate);
  if (!target) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return {
      diffDays,
      label: `Vencido há ${abs} ${abs === 1 ? 'dia' : 'dias'}`,
      badgeClass: 'bg-red-100 text-red-800 border-red-200',
    };
  }

  if (diffDays === 0) {
    return {
      diffDays,
      label: 'Vence hoje',
      badgeClass: 'bg-red-100 text-red-800 border-red-200',
    };
  }

  if (diffDays <= 30) {
    return {
      diffDays,
      label: `${diffDays} ${diffDays === 1 ? 'dia' : 'dias'}`,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    };
  }

  return {
    diffDays,
    label: `${diffDays} dias`,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
}
