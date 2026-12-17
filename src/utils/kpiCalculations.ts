import { KpiIndicator, WorkEntry, Department, DepartmentSummary } from '../types/kpi';

export function calculateIndicatorAchievement(indicator: KpiIndicator): {
  rawPercentage: number;
  cappedPercentage: number;
  weightedScore: number;
} {
  const target = Math.max(0.0001, indicator.target); // prevent divide by zero
  const realisasi = Math.max(0, indicator.realisasi);
  const rawPercentage = (realisasi / target) * 100;
  const cappedPercentage = Math.min(100, rawPercentage);

  return {
    rawPercentage,
    cappedPercentage,
    weightedScore: cappedPercentage,
  };
}

export function doesWorkEntryMatchKpi(
  entry: WorkEntry,
  indicatorName: string,
  indicatorBidang?: Department
): boolean {
  if (indicatorBidang && entry.bidang !== indicatorBidang) {
    return false;
  }
  const indName = indicatorName.trim().toLowerCase();
  if (!indName) return false;
  return (
    (!!entry.indikatorKpi && entry.indikatorKpi.trim().toLowerCase() === indName) ||
    (!!entry.namaPekerjaan && entry.namaPekerjaan.toLowerCase().includes(indName))
  );
}

/**
 * Determines whether a work entry belongs to or carries over to the selected month.
 * Rule: "semua pekerjaan yang belum selesai maka berlanjut ke bulan selanjutnya"
 * - If status !== 'Selesai': it started on or before selectedMonth (startMonth <= selectedMonth),
 *   so it continues to every month until it is finished!
 * - If status === 'Selesai': it belongs to the month it was finished in (finishMonth === selectedMonth),
 *   or if no finish date recorded, started in selectedMonth (startMonth === selectedMonth).
 */
export function isWorkEntryInMonth(entry: WorkEntry, selectedMonth: string): boolean {
  if (!selectedMonth) return true;

  const startMonth = (entry.tanggalMulai || entry.tanggalMasuk || entry.tanggal || '').substring(0, 7);
  const finishMonth = entry.tanggalSelesai ? entry.tanggalSelesai.substring(0, 7) : '';

  // Cannot appear before it was started/created
  if (startMonth && startMonth > selectedMonth) {
    return false;
  }

  // If not completed yet: carries over to all months on or after startMonth
  if (entry.status !== 'Selesai') {
    return true;
  }

  // If completed:
  // Appears in the month it was completed (finishMonth === selectedMonth)
  // Or if started in this month
  if (finishMonth) {
    return finishMonth === selectedMonth || startMonth === selectedMonth;
  }

  return startMonth === selectedMonth;
}

export function getDepartmentEffectiveIndicators(
  bidang: Department,
  indicators: KpiIndicator[],
  workEntries: WorkEntry[],
  periodeBulan: string
): KpiIndicator[] {
  let deptIndicators = indicators.filter(
    (i) => i.bidang === bidang && i.periodeBulan === periodeBulan
  );

  // If no indicators exist specifically for this month, fallback to department indicator templates
  if (deptIndicators.length === 0) {
    const seenNames = new Set<string>();
    indicators
      .filter((i) => i.bidang === bidang)
      .forEach((i) => {
        const clean = i.namaIndikator.trim().toLowerCase();
        if (!seenNames.has(clean)) {
          seenNames.add(clean);
          deptIndicators.push({
            ...i,
            periodeBulan,
            realisasi: 0,
          });
        }
      });
  }

  return deptIndicators.map((ind) => {
    if (!workEntries || workEntries.length === 0) return ind;
    const completedCount = workEntries.filter((e) => {
      const isDone = e.status === 'Selesai';
      return (
        isDone &&
        doesWorkEntryMatchKpi(e, ind.namaIndikator, ind.bidang) &&
        isWorkEntryInMonth(e, periodeBulan)
      );
    }).length;

    return {
      ...ind,
      realisasi: Math.max(completedCount, ind.realisasi || 0),
    };
  });
}

export function calculateDepartmentKpiScore(
  bidang: Department,
  indicators: KpiIndicator[],
  workEntries: WorkEntry[],
  periodeBulan: string
): number {
  const effectiveIndicators = getDepartmentEffectiveIndicators(bidang, indicators, workEntries, periodeBulan);
  if (effectiveIndicators.length === 0) return 0;

  const totalScore = effectiveIndicators.reduce(
    (acc, ind) => acc + calculateIndicatorAchievement(ind).cappedPercentage,
    0
  );

  return Number((totalScore / effectiveIndicators.length).toFixed(2));
}

export function calculateDepartmentSummary(
  bidang: Department,
  indicators: KpiIndicator[],
  workEntries: WorkEntry[],
  periodeBulan: string
): DepartmentSummary {
  const deptEntries = workEntries.filter((entry) => {
    return entry.bidang === bidang && isWorkEntryInMonth(entry, periodeBulan);
  });

  const totalPekerjaan = deptEntries.length;
  const pekerjaanSelesai = deptEntries.filter((e) => e.status === 'Selesai').length;
  const pekerjaanProses = deptEntries.filter((e) => e.status === 'Proses').length;
  const pekerjaanBelum = deptEntries.filter((e) => e.status === 'Belum dikerjakan').length;

  const persentasePekerjaanSelesai = totalPekerjaan > 0 ? Number(((pekerjaanSelesai / totalPekerjaan) * 100).toFixed(1)) : 0;
  const nilaiKpi = calculateDepartmentKpiScore(bidang, indicators, workEntries, periodeBulan);

  return {
    bidang,
    totalPekerjaan,
    pekerjaanSelesai,
    pekerjaanProses,
    pekerjaanBelum,
    nilaiKpi,
    persentasePekerjaanSelesai,
    totalBobot: 100,
  };
}

export function formatMonthLabel(monthString: string): string {
  if (!monthString) return '';
  const [year, month] = monthString.split('-');
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const mIndex = parseInt(month, 10) - 1;
  return `${months[mIndex] || month} ${year}`;
}

export function formatDateIndo(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const mIndex = parseInt(month, 10) - 1;
  return `${parseInt(day, 10)} ${months[mIndex] || month} ${year}`;
}

export function getKpiStatusBadge(score: number): {
  label: string;
  bgClass: string;
  textClass: string;
  badgeClass: string;
} {
  if (score >= 90) {
    return {
      label: 'SANGAT BAIK',
      bgClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      textClass: 'text-emerald-700',
      badgeClass: 'bg-emerald-600 text-white',
    };
  } else if (score >= 75) {
    return {
      label: 'BAIK',
      bgClass: 'bg-green-50 text-green-700 border-green-200',
      textClass: 'text-green-700',
      badgeClass: 'bg-green-600 text-white',
    };
  } else if (score >= 60) {
    return {
      label: 'CUKUP',
      bgClass: 'bg-amber-50 text-amber-700 border-amber-200',
      textClass: 'text-amber-700',
      badgeClass: 'bg-amber-500 text-white',
    };
  } else {
    return {
      label: 'PERLU EVALUASI',
      bgClass: 'bg-rose-50 text-rose-700 border-rose-200',
      textClass: 'text-rose-700',
      badgeClass: 'bg-rose-600 text-white',
    };
  }
}

export function getCurrentMonthString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getCurrentDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

