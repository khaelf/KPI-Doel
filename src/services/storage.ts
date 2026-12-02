import { WorkEntry, KpiIndicator, AgendaItem, CalendarNote, Department, ChecklistItem } from '../types/kpi';
import { INITIAL_WORK_ENTRIES, INITIAL_KPI_INDICATORS, INITIAL_AGENDA_ITEMS, INITIAL_CALENDAR_NOTES } from '../data/initialData';
import { firebaseDataService, testFirestoreConnection } from './firebase';
import { isWorkEntryInMonth } from '../utils/kpiCalculations';

const WORK_ENTRIES_KEY = 'parabek_kpi_work_entries_v1';
const KPI_INDICATORS_KEY = 'parabek_kpi_indicators_v5';
const AGENDA_ITEMS_KEY = 'parabek_kpi_agenda_items_v1';
const CALENDAR_NOTES_KEY = 'parabek_kpi_calendar_notes_v1';
const DELETED_KPI_KEY = 'parabek_kpi_deleted_indicators_v1';

// Verify firestore connection on load
testFirestoreConnection();

function buildDeterministicKpiId(
  bidang: Department,
  month: string,
  namaIndikator: string
): string {
  const slug =
    namaIndikator
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'item';
  return `ind-${bidang.toLowerCase()}-${month}-${slug}`;
}

function normalizeAndDedupeKpiList(list: KpiIndicator[]): {
  cleaned: KpiIndicator[];
  duplicateIds: string[];
} {
  const seenMap = new Map<string, KpiIndicator>();
  const duplicateIds: string[] = [];

  list.forEach((ind) => {
    if (!ind || !ind.bidang || !ind.namaIndikator || !ind.periodeBulan) return;

    const nameClean = ind.namaIndikator.trim();
    const uniqueKey = `${ind.bidang.toLowerCase()}:${nameClean.toLowerCase()}:${ind.periodeBulan}`;
    const normalized: KpiIndicator = {
      ...ind,
      namaIndikator: nameClean,
    };

    if (seenMap.has(uniqueKey)) {
      const existing = seenMap.get(uniqueKey)!;
      const existingTime = existing.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
      const incomingTime = normalized.updatedAt ? Date.parse(normalized.updatedAt) || 0 : 0;
      if (incomingTime > existingTime) {
        duplicateIds.push(existing.id);
        seenMap.set(uniqueKey, normalized);
      } else {
        duplicateIds.push(normalized.id);
      }
    } else {
      seenMap.set(uniqueKey, normalized);
    }
  });

  return {
    cleaned: Array.from(seenMap.values()),
    duplicateIds,
  };
}

export const storageService = {
  getDeletedKpiKeys(): string[] {
    try {
      const data = localStorage.getItem(DELETED_KPI_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  },

  addDeletedKpiKey(key: string): void {
    const list = this.getDeletedKpiKeys();
    if (!list.includes(key)) {
      list.push(key);
      localStorage.setItem(DELETED_KPI_KEY, JSON.stringify(list));
    }
  },

  removeDeletedKpiKey(key: string): void {
    const list = this.getDeletedKpiKeys().filter((k) => k !== key);
    localStorage.setItem(DELETED_KPI_KEY, JSON.stringify(list));
  },

  filterActiveKpiIndicators(indicators: KpiIndicator[]): KpiIndicator[] {
    return normalizeAndDedupeKpiList(indicators).cleaned;
  },

  getWorkEntries(): WorkEntry[] {
    try {
      const data = localStorage.getItem(WORK_ENTRIES_KEY);
      if (!data) {
        this.saveWorkEntries(INITIAL_WORK_ENTRIES);
        // Seed initial entries to Firestore
        INITIAL_WORK_ENTRIES.forEach((item) => firebaseDataService.saveWorkEntry(item));
        return INITIAL_WORK_ENTRIES;
      }
      return JSON.parse(data);
    } catch (e) {
      console.error('Error loading work entries from localStorage:', e);
      return INITIAL_WORK_ENTRIES;
    }
  },

  saveWorkEntries(entries: WorkEntry[]): void {
    try {
      localStorage.setItem(WORK_ENTRIES_KEY, JSON.stringify(entries));
    } catch (e) {
      console.error('Error saving work entries to localStorage:', e);
    }
  },

  addWorkEntry(entry: Omit<WorkEntry, 'id' | 'createdAt'>): WorkEntry {
    const entries = this.getWorkEntries();
    const newEntry: WorkEntry = {
      ...entry,
      id: 'w-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      createdAt: new Date().toISOString(),
    };
    entries.unshift(newEntry);
    this.saveWorkEntries(entries);

    // Sync to Firestore
    firebaseDataService.saveWorkEntry(newEntry);
    return newEntry;
  },

  updateWorkEntry(id: string, updated: Partial<WorkEntry>): WorkEntry | null {
    const entries = this.getWorkEntries();
    const index = entries.findIndex((item) => item.id === id);
    if (index === -1) return null;
    entries[index] = { ...entries[index], ...updated };
    this.saveWorkEntries(entries);

    // Sync update to Firestore
    firebaseDataService.updateWorkEntry(id, updated);
    return entries[index];
  },

  deleteWorkEntry(id: string): boolean {
    const entries = this.getWorkEntries();
    const filtered = entries.filter((item) => item.id !== id);
    if (filtered.length === entries.length) return false;
    this.saveWorkEntries(filtered);

    // Sync delete to Firestore
    firebaseDataService.deleteWorkEntry(id);
    return true;
  },

  getCachedKpiIndicators(): KpiIndicator[] {
    try {
      const data = localStorage.getItem(KPI_INDICATORS_KEY);
      if (!data) {
        return INITIAL_KPI_INDICATORS;
      }
      const parsed: KpiIndicator[] = JSON.parse(data);
      return normalizeAndDedupeKpiList(parsed).cleaned;
    } catch (e) {
      console.error('Error loading cached KPI indicators from localStorage:', e);
      return INITIAL_KPI_INDICATORS;
    }
  },

  getKpiIndicators(): KpiIndicator[] {
    try {
      const data = localStorage.getItem(KPI_INDICATORS_KEY);
      if (!data) {
        return INITIAL_KPI_INDICATORS;
      }
      const list: KpiIndicator[] = JSON.parse(data);
      const { cleaned } = normalizeAndDedupeKpiList(list);
      if (cleaned.length !== list.length) {
        this.saveKpiIndicators(cleaned);
      }
      return cleaned;
    } catch (e) {
      console.error('Error loading KPI indicators from localStorage:', e);
      return INITIAL_KPI_INDICATORS;
    }
  },

  syncKpiIndicatorsFromFirestore(
    fsIndicators: KpiIndicator[],
    cleanupDuplicates = false
  ): KpiIndicator[] {
    const { cleaned, duplicateIds } = normalizeAndDedupeKpiList(fsIndicators);
    this.saveKpiIndicators(cleaned);
    if (cleanupDuplicates && duplicateIds.length > 0) {
      duplicateIds.forEach((dupId) => firebaseDataService.deleteKpiIndicator(dupId));
    }
    return cleaned;
  },

  seedInitialKpiIndicators(month: string, allWorkEntries?: WorkEntry[]): KpiIndicator[] {
    const entries = allWorkEntries || this.getWorkEntries();
    const nowIso = new Date().toISOString();
    const seeded: KpiIndicator[] = INITIAL_KPI_INDICATORS.map((ind) => {
      const targetMonth = month || ind.periodeBulan;
      const indName = ind.namaIndikator.trim().toLowerCase();
      const completedCount = entries.filter((e) => {
        const isDeptMatch = e.bidang === ind.bidang;
        const isKpiMatch =
          (e.indikatorKpi && e.indikatorKpi.trim().toLowerCase() === indName) ||
          (e.namaPekerjaan && e.namaPekerjaan.toLowerCase().includes(indName));
        return isDeptMatch && isKpiMatch && e.status === 'Selesai' && isWorkEntryInMonth(e, targetMonth);
      }).length;
      return {
        ...ind,
        id:
          targetMonth === ind.periodeBulan
            ? ind.id
            : buildDeterministicKpiId(ind.bidang, targetMonth, ind.namaIndikator),
        periodeBulan: targetMonth,
        realisasi: completedCount,
        updatedAt: nowIso,
      };
    });
    this.saveKpiIndicators(seeded);
    seeded.forEach((ind) => firebaseDataService.saveKpiIndicator(ind));
    return seeded;
  },

  saveKpiIndicators(indicators: KpiIndicator[]): void {
    try {
      localStorage.setItem(KPI_INDICATORS_KEY, JSON.stringify(indicators));
    } catch (e) {
      console.error('Error saving KPI indicators to localStorage:', e);
    }
  },

  addKpiIndicator(indicator: Omit<KpiIndicator, 'id'>): KpiIndicator {
    const nameClean = indicator.namaIndikator.trim();
    const key = `${indicator.bidang.toLowerCase()}:${nameClean.toLowerCase()}`;
    this.removeDeletedKpiKey(key);

    const indicators = this.getKpiIndicators();
    const existingInMonth = indicators.find(
      (i) =>
        i.bidang === indicator.bidang &&
        i.namaIndikator.trim().toLowerCase() === nameClean.toLowerCase() &&
        i.periodeBulan === indicator.periodeBulan
    );
    const nowIso = new Date().toISOString();

    if (existingInMonth) {
      existingInMonth.target = indicator.target;
      existingInMonth.satuan = indicator.satuan;
      existingInMonth.realisasi = indicator.realisasi;
      existingInMonth.updatedAt = nowIso;
      this.saveKpiIndicators(indicators);
      firebaseDataService.updateKpiIndicator(existingInMonth.id, existingInMonth);
      return existingInMonth;
    }

    const newInd: KpiIndicator = {
      ...indicator,
      namaIndikator: nameClean,
      id: `ind-${indicator.bidang.toLowerCase()}-${indicator.periodeBulan}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      updatedAt: nowIso,
    };

    indicators.push(newInd);
    this.saveKpiIndicators(indicators);
    firebaseDataService.saveKpiIndicator(newInd);
    return newInd;
  },

  updateKpiIndicator(id: string, updated: Partial<KpiIndicator>): KpiIndicator | null {
    const indicators = this.getKpiIndicators();
    const index = indicators.findIndex((item) => item.id === id);
    const nowIso = new Date().toISOString();

    if (index === -1) {
      if (
        updated.bidang &&
        updated.namaIndikator &&
        updated.satuan !== undefined &&
        updated.target !== undefined &&
        updated.realisasi !== undefined &&
        updated.periodeBulan
      ) {
        const created: KpiIndicator = {
          id,
          bidang: updated.bidang,
          namaIndikator: updated.namaIndikator.trim(),
          satuan: updated.satuan,
          target: updated.target,
          realisasi: updated.realisasi,
          periodeBulan: updated.periodeBulan,
          updatedAt: nowIso,
        };
        indicators.push(created);
        this.saveKpiIndicators(indicators);
        firebaseDataService.saveKpiIndicator(created);
        return created;
      }
      return null;
    }

    const targetInd = indicators[index];
    const oldName = targetInd.namaIndikator.trim().toLowerCase();
    const oldBidang = targetInd.bidang;

    if (
      (updated.namaIndikator !== undefined || updated.satuan !== undefined) &&
      (!updated.bidang || updated.bidang === oldBidang)
    ) {
      const newNameClean =
        updated.namaIndikator !== undefined ? updated.namaIndikator.trim() : undefined;
      indicators.forEach((ind) => {
        if (
          ind.id !== id &&
          ind.bidang === oldBidang &&
          ind.namaIndikator.trim().toLowerCase() === oldName
        ) {
          if (newNameClean !== undefined) ind.namaIndikator = newNameClean;
          if (updated.satuan !== undefined) ind.satuan = updated.satuan;
          ind.updatedAt = nowIso;
          firebaseDataService.updateKpiIndicator(ind.id, {
            namaIndikator: ind.namaIndikator,
            satuan: ind.satuan,
            updatedAt: nowIso,
          });
        }
      });
    }

    indicators[index] = {
      ...indicators[index],
      ...updated,
      updatedAt: nowIso,
    };
    if (updated.namaIndikator !== undefined) {
      indicators[index].namaIndikator = updated.namaIndikator.trim();
    }
    this.saveKpiIndicators(indicators);

    firebaseDataService.updateKpiIndicator(id, indicators[index]);
    return indicators[index];
  },

  deleteKpiIndicator(id: string): boolean {
    const indicators = this.getKpiIndicators();
    const targetInd = indicators.find((item) => item.id === id);
    if (!targetInd) {
      firebaseDataService.deleteKpiIndicator(id);
      return false;
    }

    const nameToDelete = targetInd.namaIndikator.trim().toLowerCase();
    const bidangToDelete = targetInd.bidang;

    const toDelete = indicators.filter(
      (ind) => ind.bidang === bidangToDelete && ind.namaIndikator.trim().toLowerCase() === nameToDelete
    );
    const filtered = indicators.filter(
      (ind) => !(ind.bidang === bidangToDelete && ind.namaIndikator.trim().toLowerCase() === nameToDelete)
    );

    this.saveKpiIndicators(filtered);
    toDelete.forEach((ind) => firebaseDataService.deleteKpiIndicator(ind.id));
    return true;
  },

  ensureKpiIndicatorsForMonth(
    month: string,
    allWorkEntries?: WorkEntry[],
    sourceIndicators?: KpiIndicator[]
  ): KpiIndicator[] {
    if (!month) return sourceIndicators || this.getKpiIndicators();

    const indicators = sourceIndicators ? [...sourceIndicators] : [...this.getKpiIndicators()];

    // If this month already has indicators synced, keep them as-is without overwriting or resurrecting defaults
    if (indicators.some((i) => i.periodeBulan === month)) {
      return indicators;
    }

    const entries = allWorkEntries || this.getWorkEntries();
    const nowIso = new Date().toISOString();

    // Build template from the latest existing month in Firestore/storage, or fallback to INITIAL_KPI_INDICATORS if completely empty
    let templateList: Array<{
      bidang: Department;
      namaIndikator: string;
      satuan: string;
      target: number;
    }> = [];

    if (indicators.length > 0) {
      const months = Array.from(new Set(indicators.map((i) => i.periodeBulan))).sort().reverse();
      const latestMonth = months[0];
      const latestIndicators = indicators.filter((i) => i.periodeBulan === latestMonth);
      const seen = new Set<string>();
      latestIndicators.forEach((ind) => {
        const key = `${ind.bidang.toLowerCase()}:${ind.namaIndikator.trim().toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          templateList.push({
            bidang: ind.bidang,
            namaIndikator: ind.namaIndikator.trim(),
            satuan: ind.satuan,
            target: ind.target,
          });
        }
      });
    } else {
      templateList = INITIAL_KPI_INDICATORS.map((ind) => ({
        bidang: ind.bidang,
        namaIndikator: ind.namaIndikator.trim(),
        satuan: ind.satuan,
        target: ind.target,
      }));
    }

    const createdForMonth: KpiIndicator[] = [];
    templateList.forEach((tpl) => {
      const indName = tpl.namaIndikator.toLowerCase();
      const completedCount = entries.filter((e) => {
        const isDeptMatch = e.bidang === tpl.bidang;
        const isKpiMatch =
          (e.indikatorKpi && e.indikatorKpi.trim().toLowerCase() === indName) ||
          (e.namaPekerjaan && e.namaPekerjaan.toLowerCase().includes(indName));
        return isDeptMatch && isKpiMatch && e.status === 'Selesai' && isWorkEntryInMonth(e, month);
      }).length;

      const detId = buildDeterministicKpiId(tpl.bidang, month, tpl.namaIndikator);
      if (!indicators.some((i) => i.id === detId)) {
        const newInd: KpiIndicator = {
          id: detId,
          bidang: tpl.bidang,
          namaIndikator: tpl.namaIndikator,
          satuan: tpl.satuan,
          target: tpl.target,
          realisasi: completedCount,
          periodeBulan: month,
          updatedAt: nowIso,
        };
        indicators.push(newInd);
        createdForMonth.push(newInd);
      }
    });

    if (createdForMonth.length > 0) {
      this.saveKpiIndicators(indicators);
      createdForMonth.forEach((ind) => firebaseDataService.saveKpiIndicator(ind));
    }

    return indicators;
  },

  recalculateKpiRealisasi(allWorkEntries?: WorkEntry[]): KpiIndicator[] {
    const entries = allWorkEntries || this.getWorkEntries();
    const indicators = this.getKpiIndicators();
    let changed = false;

    const updatedIndicators = indicators.map((ind) => {
      const indName = ind.namaIndikator.trim().toLowerCase();
      // Find all completed work entries linked to this indicator for department and month
      const completedCount = entries.filter((e) => {
        const isDeptMatch = e.bidang === ind.bidang;
        const isKpiMatch =
          (e.indikatorKpi && e.indikatorKpi.trim().toLowerCase() === indName) ||
          (e.namaPekerjaan && e.namaPekerjaan.toLowerCase().includes(indName));
        const isDone = e.status === 'Selesai';
        return isDeptMatch && isKpiMatch && isDone && isWorkEntryInMonth(e, ind.periodeBulan);
      }).length;

      if (ind.realisasi !== completedCount) {
        changed = true;
        firebaseDataService.updateKpiIndicator(ind.id, { realisasi: completedCount });
        return { ...ind, realisasi: completedCount };
      }
      return ind;
    });

    if (changed) {
      this.saveKpiIndicators(updatedIndicators);
    }
    return updatedIndicators;
  },

  // --- Agenda Items Storage API ---
  getAgendaItems(): AgendaItem[] {
    try {
      const data = localStorage.getItem(AGENDA_ITEMS_KEY);
      if (!data) {
        this.saveAgendaItems(INITIAL_AGENDA_ITEMS);
        // Seed initial agenda items to Firestore
        INITIAL_AGENDA_ITEMS.forEach((ag) => firebaseDataService.saveAgendaItem(ag));
        return INITIAL_AGENDA_ITEMS;
      }
      return JSON.parse(data);
    } catch (e) {
      console.error('Error loading agenda items from localStorage:', e);
      return INITIAL_AGENDA_ITEMS;
    }
  },

  saveAgendaItems(items: AgendaItem[]): void {
    try {
      localStorage.setItem(AGENDA_ITEMS_KEY, JSON.stringify(items));
    } catch (e) {
      console.error('Error saving agenda items to localStorage:', e);
    }
  },

  addAgendaItem(item: Omit<AgendaItem, 'id' | 'createdAt'>): AgendaItem {
    const items = this.getAgendaItems();
    const newItem: AgendaItem = {
      ...item,
      id: 'ag-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      createdAt: new Date().toISOString(),
    };
    items.unshift(newItem);
    this.saveAgendaItems(items);

    // Sync to Firestore
    firebaseDataService.saveAgendaItem(newItem);
    return newItem;
  },

  updateAgendaItem(id: string, updated: Partial<AgendaItem>): AgendaItem | null {
    const items = this.getAgendaItems();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return null;
    items[index] = { ...items[index], ...updated };
    this.saveAgendaItems(items);

    // Sync update to Firestore
    firebaseDataService.updateAgendaItem(id, updated);
    return items[index];
  },

  deleteAgendaItem(id: string): boolean {
    const items = this.getAgendaItems();
    const filtered = items.filter((item) => item.id !== id);
    if (filtered.length === items.length) return false;
    this.saveAgendaItems(filtered);

    // Sync delete to Firestore
    firebaseDataService.deleteAgendaItem(id);
    return true;
  },

  // --- Calendar Notes Storage API ---
  getCalendarNotes(): CalendarNote[] {
    try {
      const data = localStorage.getItem(CALENDAR_NOTES_KEY);
      if (!data) {
        this.saveCalendarNotes(INITIAL_CALENDAR_NOTES);
        // Seed initial calendar notes to Firestore
        INITIAL_CALENDAR_NOTES.forEach((note) => firebaseDataService.saveCalendarNote(note));
        return INITIAL_CALENDAR_NOTES;
      }
      return JSON.parse(data);
    } catch (e) {
      console.error('Error loading calendar notes from localStorage:', e);
      return INITIAL_CALENDAR_NOTES;
    }
  },

  saveCalendarNotes(notes: CalendarNote[]): void {
    try {
      localStorage.setItem(CALENDAR_NOTES_KEY, JSON.stringify(notes));
    } catch (e) {
      console.error('Error saving calendar notes to localStorage:', e);
    }
  },

  addCalendarNote(note: Omit<CalendarNote, 'id' | 'createdAt'>): CalendarNote {
    const notes = this.getCalendarNotes();
    const newNote: CalendarNote = {
      ...note,
      id: 'note-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      createdAt: new Date().toISOString(),
    };
    notes.unshift(newNote);
    this.saveCalendarNotes(notes);

    // Sync to Firestore
    firebaseDataService.saveCalendarNote(newNote);
    return newNote;
  },

  updateCalendarNote(id: string, updated: Partial<CalendarNote>): CalendarNote | null {
    const notes = this.getCalendarNotes();
    const index = notes.findIndex((item) => item.id === id);
    if (index === -1) return null;
    notes[index] = { ...notes[index], ...updated };
    this.saveCalendarNotes(notes);

    // Sync update to Firestore
    firebaseDataService.updateCalendarNote(id, updated);
    return notes[index];
  },

  deleteCalendarNote(id: string): boolean {
    const notes = this.getCalendarNotes();
    const filtered = notes.filter((item) => item.id !== id);
    if (filtered.length === notes.length) return false;
    this.saveCalendarNotes(filtered);

    // Sync delete to Firestore
    firebaseDataService.deleteCalendarNote(id);
    return true;
  },

  toggleNoteCompletion(id: string): CalendarNote | null {
    const notes = this.getCalendarNotes();
    const target = notes.find((item) => item.id === id);
    if (!target) return null;
    target.isCompleted = !target.isCompleted;
    this.saveCalendarNotes(notes);
    firebaseDataService.updateCalendarNote(id, { isCompleted: target.isCompleted });
    return target;
  },

  toggleNotePin(id: string): CalendarNote | null {
    const notes = this.getCalendarNotes();
    const target = notes.find((item) => item.id === id);
    if (!target) return null;
    target.isPinned = !target.isPinned;
    this.saveCalendarNotes(notes);
    firebaseDataService.updateCalendarNote(id, { isPinned: target.isPinned });
    return target;
  },

  resetAllToDefault(): void {
    localStorage.removeItem(WORK_ENTRIES_KEY);
    localStorage.removeItem(KPI_INDICATORS_KEY);
    localStorage.removeItem(AGENDA_ITEMS_KEY);
    localStorage.removeItem(CALENDAR_NOTES_KEY);
    localStorage.removeItem(DELETED_KPI_KEY);
    this.saveWorkEntries(INITIAL_WORK_ENTRIES);
    this.saveKpiIndicators(INITIAL_KPI_INDICATORS);
    this.saveAgendaItems(INITIAL_AGENDA_ITEMS);
    this.saveCalendarNotes(INITIAL_CALENDAR_NOTES);

    // Seed Firestore
    INITIAL_WORK_ENTRIES.forEach((item) => firebaseDataService.saveWorkEntry(item));
    INITIAL_KPI_INDICATORS.forEach((ind) => firebaseDataService.saveKpiIndicator(ind));
    INITIAL_AGENDA_ITEMS.forEach((ag) => firebaseDataService.saveAgendaItem(ag));
    INITIAL_CALENDAR_NOTES.forEach((note) => firebaseDataService.saveCalendarNote(note));
  },

  // --- Checklist Items Storage API ---
  getChecklistItems(): ChecklistItem[] {
    try {
      const data = localStorage.getItem('parabek_kpi_checklist_items_v1');
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Error loading checklist items from localStorage:', e);
      return [];
    }
  },

  saveChecklistItems(items: ChecklistItem[]): void {
    try {
      localStorage.setItem('parabek_kpi_checklist_items_v1', JSON.stringify(items));
    } catch (e) {
      console.error('Error saving checklist items to localStorage:', e);
    }
  },

  addChecklistItem(item: Omit<ChecklistItem, 'id' | 'createdAt'>): ChecklistItem {
    const items = this.getChecklistItems();
    const newItem: ChecklistItem = {
      ...item,
      id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    items.push(newItem);
    this.saveChecklistItems(items);
    firebaseDataService.saveChecklistItem(newItem);
    return newItem;
  },

  addChecklistItems(itemsToAdd: Omit<ChecklistItem, 'id' | 'createdAt'>[]): ChecklistItem[] {
    if (itemsToAdd.length === 0) return [];
    const items = this.getChecklistItems();
    const baseTime = Date.now();
    const created: ChecklistItem[] = itemsToAdd.map((item, idx) => ({
      ...item,
      id: `cl-${baseTime}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date(baseTime + idx).toISOString(),
    }));
    items.push(...created);
    this.saveChecklistItems(items);
    created.forEach((newItem) => firebaseDataService.saveChecklistItem(newItem));
    return created;
  },

  updateChecklistItem(id: string, updated: Partial<ChecklistItem>): ChecklistItem | null {
    const items = this.getChecklistItems();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return null;
    items[index] = { ...items[index], ...updated };
    this.saveChecklistItems(items);
    firebaseDataService.updateChecklistItem(id, updated);
    return items[index];
  },

  updateChecklistGroup(ids: string[], updated: Partial<ChecklistItem>): ChecklistItem[] {
    if (ids.length === 0) return [];
    const idSet = new Set(ids);
    const items = this.getChecklistItems();
    const updatedItems: ChecklistItem[] = [];
    for (let i = 0; i < items.length; i++) {
      if (idSet.has(items[i].id)) {
        items[i] = { ...items[i], ...updated };
        updatedItems.push(items[i]);
      }
    }
    this.saveChecklistItems(items);
    updatedItems.forEach((item) => firebaseDataService.updateChecklistItem(item.id, updated));
    return updatedItems;
  },

  deleteChecklistItem(id: string): boolean {
    const items = this.getChecklistItems();
    const filtered = items.filter((item) => item.id !== id);
    if (filtered.length === items.length) return false;
    this.saveChecklistItems(filtered);
    firebaseDataService.deleteChecklistItem(id);
    return true;
  },

  deleteChecklistGroup(ids: string[]): boolean {
    if (ids.length === 0) return false;
    const idSet = new Set(ids);
    const items = this.getChecklistItems();
    const filtered = items.filter((item) => !idSet.has(item.id));
    if (filtered.length === items.length) return false;
    this.saveChecklistItems(filtered);
    ids.forEach((id) => firebaseDataService.deleteChecklistItem(id));
    return true;
  },

  toggleChecklistItem(id: string): ChecklistItem | null {
    const items = this.getChecklistItems();
    const target = items.find((item) => item.id === id);
    if (!target) return null;
    target.selesai = !target.selesai;
    this.saveChecklistItems(items);
    firebaseDataService.updateChecklistItem(id, { selesai: target.selesai });
    return target;
  },
};

