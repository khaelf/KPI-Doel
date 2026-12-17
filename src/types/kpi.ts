export type Department = 'Humas' | 'IT' | 'Umum';

export type TaskStatus = 'Belum dikerjakan' | 'Proses' | 'Selesai';

export interface WorkEntry {
  id: string;
  tanggalMasuk: string; // YYYY-MM-DD (Tanggal Permintaan/Masuk)
  tanggalMulai?: string; // YYYY-MM-DD (Tanggal Pengerjaan Dimulai)
  tanggalSelesai?: string; // YYYY-MM-DD (Tanggal Selesai)
  tanggalAcara?: string; // YYYY-MM-DD (Tanggal Pelaksanaan Acara / Deadline)
  jamMulai?: string; // HH:mm (Jam Mulai Pekerjaan)
  jamSelesai?: string; // HH:mm (Jam Selesai Pekerjaan)
  lokasi?: string; // Lokasi Pekerjaan
  jumlahRevisi?: number; // Jumlah revisi (0, 1, 2, dst)
  jamDeadline?: string; // HH:mm (Jam Batas Selesai)
  opsiPengingat?: string; // e.g. "1 hari sebelumnya"
  spesifikasiFormat?: string; // Spesifikasi / Ukuran Format (Desain Grafis)
  linkMasterFile?: string; // Link File Master / Cloud Storage (Desain Grafis)
  durasiPengerjaan?: string; // Durasi Pengerjaan Text
  tanggal?: string; // Fallback helper YYYY-MM-DD
  bidang: Department;
  namaPekerjaan: string;
  indikatorKpi?: string; // Indikator KPI terkait dari KPI bulanan
  targetHasil?: string; // Removed field, optional for backwards compatibility
  status: TaskStatus;
  persentase: number; // 0 - 100
  catatan?: string;
  createdAt: string;
}

export interface KpiIndicator {
  id: string;
  bidang: Department;
  namaIndikator: string;
  satuan: string; // e.g., 'Berita', 'Konten', 'Kegiatan', 'Laporan', '%', 'Perangkat'
  target: number;
  realisasi: number;
  bobot?: number; // optional, deprecated
  periodeBulan: string; // YYYY-MM
  updatedAt?: string;
}

export type AgendaStatus = 'Mendatang' | 'Berlangsung' | 'Selesai' | 'Dibatalkan';

export interface AgendaItem {
  id: string;
  judul: string;
  jenisJadwal?: '1hari' | 'rentang';
  tanggal: string; // YYYY-MM-DD (Tanggal / Tanggal Mulai)
  tanggalSelesaiAgenda?: string; // YYYY-MM-DD (Tanggal Selesai, for date range)
  waktuMulai?: string; // HH:mm
  waktuSelesai?: string; // HH:mm
  lokasi?: string;
  bidang: Department | 'Semua';
  penanggungJawab?: string;
  keterangan?: string;
  status: AgendaStatus;
  createdAt: string;
}

export interface DepartmentSummary {
  bidang: Department;
  totalPekerjaan: number;
  pekerjaanSelesai: number;
  pekerjaanProses: number;
  pekerjaanBelum: number;
  nilaiKpi: number; // overall % (0 - 100) based on KPI Indicator achievement
  persentasePekerjaanSelesai?: number;
  totalBobot?: number;
}

export type NoteCategory = 'Pengingat' | 'Penting' | 'Koordinasi' | 'Tugas' | 'Umum';
export type NoteColor = 'emerald' | 'blue' | 'amber' | 'rose' | 'purple';

export interface CalendarNote {
  id: string;
  tanggal: string; // YYYY-MM-DD
  tanggalSelesai?: string; // YYYY-MM-DD (Opsional)
  judul: string;
  isi?: string;
  lokasi?: string;
  waktu?: string; // HH:mm
  kategori: NoteCategory;
  warna: NoteColor;
  isPinned?: boolean;
  isCompleted?: boolean;
  bidang?: Department | 'Semua';
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  namaKegiatan?: string;
  tanggal?: string; // YYYY-MM-DD
  lokasi?: string;
  judul: string;
  selesai: boolean;
  bidang: Department | 'Semua';
  createdAt: string;
}


