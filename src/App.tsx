import React, { useState, useEffect } from 'react';
import { WorkEntry, KpiIndicator, AgendaItem, AgendaStatus, CalendarNote, Department, TaskStatus, ChecklistItem } from './types/kpi';
import { storageService } from './services/storage';
import { firebaseDataService } from './services/firebase';
import { isWorkEntryInMonth, getCurrentMonthString } from './utils/kpiCalculations';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { WorkLogView } from './components/WorkLogView';
import { KpiMonthlyView } from './components/KpiMonthlyView';
import { AgendaView } from './components/AgendaView';
import { CalendarView } from './components/CalendarView';
import { ReportView } from './components/ReportView';
import { ChecklistView } from './components/ChecklistView';
import { WorkEntryModal } from './components/WorkEntryModal';
import { KpiIndicatorModal } from './components/KpiIndicatorModal';
import { AgendaModal } from './components/AgendaModal';
import { CalendarNoteModal } from './components/CalendarNoteModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BottomNav } from './components/BottomNav';

export default function App() {
  const isClosingModalRef = React.useRef(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'catatan' | 'kpi' | 'agenda' | 'kalender' | 'laporan' | 'checklist'>('dashboard');
  const [selectedDepartment, setSelectedDepartment] = useState<'Semua' | Department>('Semua');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthString());
  const [catatanStatusFilter, setCatatanStatusFilter] = useState<'Semua' | TaskStatus>('Semua');
  const [catatanKpiFilter, setCatatanKpiFilter] = useState<{ namaIndikator: string; bidang: Department } | null>(null);
  const [showDeadlineOnly, setShowDeadlineOnly] = useState<boolean>(false);

  // Data State
  const [workEntries, setWorkEntries] = useState<WorkEntry[]>([]);
  const [kpiIndicators, setKpiIndicators] = useState<KpiIndicator[]>([]);
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [calendarNotes, setCalendarNotes] = useState<CalendarNote[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);

  const selectedMonthRef = React.useRef(selectedMonth);
  selectedMonthRef.current = selectedMonth;
  const workEntriesRef = React.useRef(workEntries);
  workEntriesRef.current = workEntries;
  const isKpiSyncedRef = React.useRef(false);
  const seenKpiMonthsRef = React.useRef<Set<string>>(new Set());

  // Modal States
  const [isWorkModalOpen, setIsWorkModalOpen] = useState(false);
  const [editingWorkEntry, setEditingWorkEntry] = useState<WorkEntry | null>(null);

  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [editingKpiIndicator, setEditingKpiIndicator] = useState<KpiIndicator | null>(null);
  const [kpiModalDept, setKpiModalDept] = useState<Department>('Humas');

  const [isAgendaModalOpen, setIsAgendaModalOpen] = useState(false);
  const [editingAgenda, setEditingAgenda] = useState<AgendaItem | null>(null);

  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<CalendarNote | null>(null);
  const [noteModalDate, setNoteModalDate] = useState<string | undefined>(undefined);

  // Sync state with browser History API so mobile/browser Back button returns to previous screen/modal
  useEffect(() => {
    if (!window.history.state) {
      window.history.replaceState({ activeTab: 'dashboard', modal: null }, '');
    }

    const handlePopState = (e: PopStateEvent) => {
      if (e.state) {
        if (e.state.activeTab) {
          setActiveTab(e.state.activeTab);
        }
        setIsWorkModalOpen(e.state.modal === 'work');
        setIsKpiModalOpen(e.state.modal === 'kpi');
        setIsAgendaModalOpen(e.state.modal === 'agenda');
        setIsNoteModalOpen(e.state.modal === 'note');
      } else {
        setActiveTab('dashboard');
        setIsWorkModalOpen(false);
        setIsKpiModalOpen(false);
        setIsAgendaModalOpen(false);
        setIsNoteModalOpen(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const changeTab = (tab: 'dashboard' | 'catatan' | 'kpi' | 'agenda' | 'kalender' | 'laporan' | 'checklist') => {
    if (activeTab !== tab || isWorkModalOpen || isKpiModalOpen || isAgendaModalOpen || isNoteModalOpen) {
      setActiveTab(tab);
      setIsWorkModalOpen(false);
      setIsKpiModalOpen(false);
      setIsAgendaModalOpen(false);
      setIsNoteModalOpen(false);
      window.history.pushState({ activeTab: tab, modal: null }, '');
    }
  };

  const openNoteModal = (date?: string, note?: CalendarNote | null) => {
    setEditingNote(note || null);
    setNoteModalDate(date);
    setIsNoteModalOpen(true);
    window.history.pushState({ activeTab, modal: 'note' }, '');
  };

  const closeNoteModal = () => {
    setIsNoteModalOpen(false);
    setEditingNote(null);
    setNoteModalDate(undefined);
    if (window.history.state?.modal === 'note') {
      window.history.replaceState({ activeTab, modal: null }, '');
    }
  };

  const openWorkModal = (entry?: WorkEntry | null) => {
    setEditingWorkEntry(entry || null);
    setIsWorkModalOpen(true);
    window.history.pushState({ activeTab, modal: 'work' }, '');
  };

  const closeWorkModal = () => {
    setIsWorkModalOpen(false);
    setEditingWorkEntry(null);
    if (window.history.state?.modal === 'work') {
      window.history.replaceState({ activeTab, modal: null }, '');
    }
  };

  const openKpiModal = (dept: Department, ind?: KpiIndicator | null) => {
    setEditingKpiIndicator(ind || null);
    setKpiModalDept(dept);
    setIsKpiModalOpen(true);
    window.history.pushState({ activeTab: 'kpi', modal: 'kpi' }, '');
  };

  const closeKpiModal = () => {
    setIsKpiModalOpen(false);
    setEditingKpiIndicator(null);
    if (window.history.state?.modal === 'kpi') {
      window.history.replaceState({ activeTab, modal: null }, '');
    }
  };

  const openAgendaModal = (item?: AgendaItem | null) => {
    setEditingAgenda(item || null);
    setIsAgendaModalOpen(true);
    window.history.pushState({ activeTab, modal: 'agenda' }, '');
  };

  const closeAgendaModal = () => {
    setIsAgendaModalOpen(false);
    setEditingAgenda(null);
    if (window.history.state?.modal === 'agenda') {
      window.history.replaceState({ activeTab, modal: null }, '');
    }
  };

  const handleNavigateToCatatanWithStatus = (filter: 'Semua' | TaskStatus) => {
    setCatatanStatusFilter(filter);
    setCatatanKpiFilter(null);
    setShowDeadlineOnly(false);
    changeTab('catatan');
  };

  const handleNavigateToDeadline = () => {
    setShowDeadlineOnly(true);
    setCatatanKpiFilter(null);
    setCatatanStatusFilter('Semua');
    changeTab('catatan');
  };

  const handleViewKpiWorks = (indicator: KpiIndicator) => {
    setCatatanKpiFilter({
      namaIndikator: indicator.namaIndikator,
      bidang: indicator.bidang,
    });
    setCatatanStatusFilter('Selesai');
    setShowDeadlineOnly(false);
    changeTab('catatan');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Load initial data & subscribe to real-time Firestore updates
  useEffect(() => {
    // Initial local cache load
    const initialEntries = storageService.getWorkEntries();
    const initialIndicators = storageService.getCachedKpiIndicators();
    const initialAgendas = storageService.getAgendaItems();
    const initialNotes = storageService.getCalendarNotes();
    const initialChecklists = storageService.getChecklistItems();
    setWorkEntries(initialEntries);
    setKpiIndicators(initialIndicators);
    setAgendaItems(initialAgendas);
    setCalendarNotes(initialNotes);
    setChecklistItems(initialChecklists);

    // Realtime Firestore listeners across all devices
    let isInitialWorkSync = true;
    const unsubscribeWork = firebaseDataService.subscribeWorkEntries((fsEntries) => {
      if (fsEntries && fsEntries.length > 0) {
        setWorkEntries(fsEntries);
        storageService.saveWorkEntries(fsEntries);
      } else if (isInitialWorkSync) {
        // If Firestore is empty on first boot, seed initial entries to Firestore
        const localEntries = storageService.getWorkEntries();
        if (localEntries.length > 0) {
          localEntries.forEach((item) => firebaseDataService.saveWorkEntry(item));
        }
      } else {
        setWorkEntries([]);
        storageService.saveWorkEntries([]);
      }
      isInitialWorkSync = false;
    });

    let isInitialKpiSync = true;
    const unsubscribeKpi = firebaseDataService.subscribeKpiIndicators((fsIndicators, meta) => {
      if (meta.fromCache && (!fsIndicators || fsIndicators.length === 0)) {
        return;
      }

      if (!meta.fromCache) {
        isKpiSyncedRef.current = true;
      }

      const activeMonth = selectedMonthRef.current || getCurrentMonthString();

      if (fsIndicators && fsIndicators.length > 0) {
        const deduped = storageService.syncKpiIndicatorsFromFirestore(
          fsIndicators,
          !meta.fromCache
        );
        deduped.forEach((ind) => {
          if (ind.periodeBulan) {
            seenKpiMonthsRef.current.add(ind.periodeBulan);
          }
        });

        if (
          !meta.fromCache &&
          !deduped.some((ind) => ind.periodeBulan === activeMonth) &&
          !seenKpiMonthsRef.current.has(activeMonth)
        ) {
          const populated = storageService.ensureKpiIndicatorsForMonth(
            activeMonth,
            workEntriesRef.current.length > 0 ? workEntriesRef.current : undefined,
            deduped
          );
          seenKpiMonthsRef.current.add(activeMonth);
          setKpiIndicators(populated);
        } else {
          setKpiIndicators(deduped);
        }
        isInitialKpiSync = false;
      } else if (!meta.fromCache && isInitialKpiSync) {
        const seeded = storageService.seedInitialKpiIndicators(
          activeMonth,
          workEntriesRef.current.length > 0 ? workEntriesRef.current : undefined
        );
        seenKpiMonthsRef.current.add(activeMonth);
        setKpiIndicators(seeded);
        isInitialKpiSync = false;
      } else if (!meta.fromCache) {
        storageService.saveKpiIndicators([]);
        setKpiIndicators([]);
        isInitialKpiSync = false;
      }
    });

    let isInitialAgendaSync = true;
    const unsubscribeAgenda = firebaseDataService.subscribeAgendaItems((fsAgendas) => {
      if (fsAgendas && fsAgendas.length > 0) {
        setAgendaItems(fsAgendas);
        storageService.saveAgendaItems(fsAgendas);
      } else if (isInitialAgendaSync) {
        const localAgendas = storageService.getAgendaItems();
        if (localAgendas.length > 0) {
          localAgendas.forEach((ag) => firebaseDataService.saveAgendaItem(ag));
        }
      }
      isInitialAgendaSync = false;
    });

    let isInitialNoteSync = true;
    const unsubscribeNotes = firebaseDataService.subscribeCalendarNotes((fsNotes) => {
      if (fsNotes && fsNotes.length > 0) {
        setCalendarNotes(fsNotes);
        storageService.saveCalendarNotes(fsNotes);
      } else if (isInitialNoteSync) {
        const localNotes = storageService.getCalendarNotes();
        if (localNotes.length > 0) {
          localNotes.forEach((n) => firebaseDataService.saveCalendarNote(n));
        }
      } else {
        setCalendarNotes([]);
        storageService.saveCalendarNotes([]);
      }
      isInitialNoteSync = false;
    });

    let isInitialChecklistSync = true;
    const unsubscribeChecklists = firebaseDataService.subscribeChecklistItems((fsItems) => {
      if (fsItems && fsItems.length > 0) {
        setChecklistItems(fsItems);
        storageService.saveChecklistItems(fsItems);
      } else if (isInitialChecklistSync) {
        const localItems = storageService.getChecklistItems();
        if (localItems.length > 0) {
          localItems.forEach((item) => firebaseDataService.saveChecklistItem(item));
        }
      } else {
        setChecklistItems([]);
        storageService.saveChecklistItems([]);
      }
      isInitialChecklistSync = false;
    });

    return () => {
      unsubscribeWork();
      unsubscribeKpi();
      unsubscribeAgenda();
      unsubscribeNotes();
      unsubscribeChecklists();
    };
  }, []);

  // Whenever selectedMonth changes (after Firestore sync), ensure KPI indicators exist for that month
  useEffect(() => {
    if (selectedMonth && isKpiSyncedRef.current) {
      const current = storageService.getKpiIndicators();
      if (
        !current.some((ind) => ind.periodeBulan === selectedMonth) &&
        !seenKpiMonthsRef.current.has(selectedMonth)
      ) {
        const synced = storageService.ensureKpiIndicatorsForMonth(
          selectedMonth,
          workEntriesRef.current.length > 0 ? workEntriesRef.current : undefined,
          current
        );
        seenKpiMonthsRef.current.add(selectedMonth);
        setKpiIndicators(synced);
      }
    }
  }, [selectedMonth]);

  // Handler: Work Entry Save (Add or Edit)
  const handleSaveWorkEntry = (
    data: Omit<WorkEntry, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      storageService.updateWorkEntry(editingId, data);
    } else {
      storageService.addWorkEntry(data);
    }
    const currentEntries = storageService.getWorkEntries();
    setWorkEntries([...currentEntries]);

    // Auto-update KPI indicator realisasi for linked tasks
    const syncedIndicators = storageService.recalculateKpiRealisasi(currentEntries);
    setKpiIndicators(syncedIndicators);

    // If entry date belongs to a different month than currently selected, switch month to view it
    const entryMonth = (data.tanggalMasuk || data.tanggal || '').substring(0, 7);
    if (entryMonth && entryMonth !== selectedMonth) {
      setSelectedMonth(entryMonth);
    }

    closeWorkModal();
  };

  // Handler: Work Entry Status Change
  const handleStatusChange = (id: string, newStatus: TaskStatus) => {
    let persentase = 50;
    if (newStatus === 'Selesai') persentase = 100;
    if (newStatus === 'Belum dikerjakan') persentase = 0;

    storageService.updateWorkEntry(id, { status: newStatus, persentase });
    const currentEntries = storageService.getWorkEntries();
    setWorkEntries([...currentEntries]);

    // Auto-update KPI indicator realisasi when task status changes to Selesai
    const syncedIndicators = storageService.recalculateKpiRealisasi(currentEntries);
    setKpiIndicators(syncedIndicators);
  };

  // Handler: Work Entry Delete
  const handleDeleteWorkEntry = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus catatan pekerjaan ini?')) {
      storageService.deleteWorkEntry(id);
      const currentEntries = storageService.getWorkEntries();
      setWorkEntries([...currentEntries]);

      // Auto-update KPI indicator realisasi upon task deletion
      const syncedIndicators = storageService.recalculateKpiRealisasi(currentEntries);
      setKpiIndicators(syncedIndicators);
    }
  };

  // Handler: KPI Indicator Save (Add or Edit)
  const handleSaveKpiIndicator = (
    data: Omit<KpiIndicator, 'id'>,
    editingId?: string
  ) => {
    if (editingId) {
      storageService.updateKpiIndicator(editingId, data);
    } else {
      storageService.addKpiIndicator(data);
    }
    setKpiIndicators([...storageService.getKpiIndicators()]);
    // Ensure active screen remains on KPI
    setActiveTab('kpi');
    if (data.periodeBulan && data.periodeBulan !== selectedMonth) {
      setSelectedMonth(data.periodeBulan);
    }
    closeKpiModal();
  };

  // Handler: KPI Indicator Quick Update Realisasi
  const handleQuickUpdateRealisasi = (id: string, newRealisasi: number) => {
    storageService.updateKpiIndicator(id, { realisasi: newRealisasi });
    setKpiIndicators([...storageService.getKpiIndicators()]);
  };

  // Handler: KPI Indicator Delete
  const handleDeleteKpiIndicator = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus indikator KPI ini?')) {
      storageService.deleteKpiIndicator(id);
      setKpiIndicators([...storageService.getKpiIndicators()]);
    }
  };

  // Handler: Agenda Save (Add or Edit)
  const handleSaveAgenda = (
    data: Omit<AgendaItem, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      storageService.updateAgendaItem(editingId, data);
    } else {
      storageService.addAgendaItem(data);
    }
    setAgendaItems([...storageService.getAgendaItems()]);
    closeAgendaModal();
  };

  // Handler: Agenda Delete
  const handleDeleteAgenda = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus agenda kegiatan ini?')) {
      storageService.deleteAgendaItem(id);
      setAgendaItems([...storageService.getAgendaItems()]);
    }
  };

  // Handler: Agenda Quick Status Change
  const handleQuickStatusAgenda = (id: string, newStatus: AgendaStatus) => {
    storageService.updateAgendaItem(id, { status: newStatus });
    setAgendaItems([...storageService.getAgendaItems()]);
  };

  // Handler: Calendar Note Save (Add or Edit)
  const handleSaveCalendarNote = (
    data: Omit<CalendarNote, 'id' | 'createdAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      storageService.updateCalendarNote(editingId, data);
    } else {
      storageService.addCalendarNote(data);
    }
    setCalendarNotes([...storageService.getCalendarNotes()]);
    closeNoteModal();
  };

  // Handler: Calendar Note Delete
  const handleDeleteCalendarNote = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus catatan/memo ini?')) {
      storageService.deleteCalendarNote(id);
      setCalendarNotes([...storageService.getCalendarNotes()]);
    }
  };

  // Handler: Toggle Calendar Note Completion
  const handleToggleCompleteNote = (id: string) => {
    storageService.toggleNoteCompletion(id);
    setCalendarNotes([...storageService.getCalendarNotes()]);
  };

  // Handler: Toggle Calendar Note Pin
  const handleTogglePinNote = (id: string) => {
    storageService.toggleNotePin(id);
    setCalendarNotes([...storageService.getCalendarNotes()]);
  };

  // Handler: Checklist Item Save (Add)
  const handleSaveChecklistItem = (
    data: Omit<ChecklistItem, 'id' | 'createdAt'>
  ) => {
    storageService.addChecklistItem(data);
    setChecklistItems([...storageService.getChecklistItems()]);
  };

  // Handler: Checklist Batch Save (Add Multiple Items)
  const handleSaveChecklistItems = (
    items: Omit<ChecklistItem, 'id' | 'createdAt'>[]
  ) => {
    storageService.addChecklistItems(items);
    setChecklistItems([...storageService.getChecklistItems()]);
  };

  // Handler: Checklist Item Update
  const handleUpdateChecklistItem = (id: string, updated: Partial<ChecklistItem>) => {
    storageService.updateChecklistItem(id, updated);
    setChecklistItems([...storageService.getChecklistItems()]);
  };

  // Handler: Checklist Activity Group Update
  const handleUpdateChecklistGroup = (ids: string[], updated: Partial<ChecklistItem>) => {
    storageService.updateChecklistGroup(ids, updated);
    setChecklistItems([...storageService.getChecklistItems()]);
  };

  // Handler: Checklist Item Delete
  const handleDeleteChecklistItem = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus item checklist ini?')) {
      storageService.deleteChecklistItem(id);
      setChecklistItems([...storageService.getChecklistItems()]);
    }
  };

  // Handler: Checklist Activity Group Delete
  const handleDeleteChecklistGroup = (activityName: string, ids: string[]) => {
    if (
      window.confirm(
        `Apakah Anda yakin ingin menghapus seluruh daftar checklist untuk kegiatan "${activityName}" (${ids.length} item)?`
      )
    ) {
      storageService.deleteChecklistGroup(ids);
      setChecklistItems([...storageService.getChecklistItems()]);
    }
  };

  // Handler: Toggle Checklist Item Completion
  const handleToggleChecklistItem = (id: string) => {
    storageService.toggleChecklistItem(id);
    setChecklistItems([...storageService.getChecklistItems()]);
  };

  // Handler: Reset Data
  const handleResetData = () => {
    if (
      window.confirm(
        'Apakah Anda yakin ingin memuat ulang sampel data awal Humas & IT Parabek? Seluruh perubahan lokal dan Firestore akan dikembalikan ke data default.'
      )
    ) {
      storageService.resetAllToDefault();
      setWorkEntries([...storageService.getWorkEntries()]);
      setKpiIndicators([...storageService.getKpiIndicators()]);
      setAgendaItems([...storageService.getAgendaItems()]);
      setCalendarNotes([...storageService.getCalendarNotes()]);
      setChecklistItems([...storageService.getChecklistItems()]);
    }
  };

  const todayStr = new Date().toISOString().substring(0, 10);
  const deadlineCount = workEntries.filter((entry) => {
    if (entry.status === 'Selesai') return false;
    const inMonth = !selectedMonth || isWorkEntryInMonth(entry, selectedMonth);
    const inDept = selectedDepartment === 'Semua' || entry.bidang === selectedDepartment;
    return inMonth && inDept && !!entry.tanggalAcara && entry.tanggalAcara <= todayStr;
  }).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* Navigation Header */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={changeTab}
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        deadlineCount={deadlineCount}
        onNavigateToDeadline={handleNavigateToDeadline}
        onOpenAddModal={() => openWorkModal(null)}
        onResetData={handleResetData}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 lg:px-10 pt-3 sm:pt-6 pb-28 md:pb-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            workEntries={workEntries}
            kpiIndicators={kpiIndicators}
            agendaItems={agendaItems}
            selectedMonth={selectedMonth}
            selectedDepartment={selectedDepartment}
            onNavigateTab={(tab) => changeTab(tab)}
            onNavigateToCatatanWithStatus={handleNavigateToCatatanWithStatus}
            onOpenAddModal={() => openWorkModal(null)}
            onQuickUpdateStatus={handleStatusChange}
          />
        )}

        {activeTab === 'catatan' && (
          <WorkLogView
            workEntries={workEntries}
            selectedMonth={selectedMonth}
            selectedDepartment={selectedDepartment}
            statusFilter={catatanStatusFilter}
            setStatusFilter={setCatatanStatusFilter}
            kpiFilter={catatanKpiFilter}
            setKpiFilter={setCatatanKpiFilter}
            onBackToKpi={() => {
              setCatatanKpiFilter(null);
              changeTab('kpi');
            }}
            showDeadlineOnly={showDeadlineOnly}
            setShowDeadlineOnly={setShowDeadlineOnly}
            onAddEntry={() => openWorkModal(null)}
            onEditEntry={(entry) => openWorkModal(entry)}
            onDeleteEntry={handleDeleteWorkEntry}
            onStatusChange={handleStatusChange}
          />
        )}

        {activeTab === 'kpi' && (
          <KpiMonthlyView
            kpiIndicators={kpiIndicators}
            workEntries={workEntries}
            selectedMonth={selectedMonth}
            selectedDepartment={selectedDepartment}
            onAddIndicator={(dept) => openKpiModal(dept, null)}
            onEditIndicator={(ind) => openKpiModal(ind.bidang, ind)}
            onDeleteIndicator={handleDeleteKpiIndicator}
            onQuickUpdateRealisasi={handleQuickUpdateRealisasi}
            onViewIndicatorWorks={handleViewKpiWorks}
          />
        )}

        {activeTab === 'agenda' && (
          <AgendaView
            agendaItems={agendaItems}
            selectedMonth={selectedMonth}
            selectedDepartment={selectedDepartment}
            onAddAgenda={() => openAgendaModal(null)}
            onEditAgenda={(item) => openAgendaModal(item)}
            onDeleteAgenda={handleDeleteAgenda}
            onQuickStatusChange={handleQuickStatusAgenda}
          />
        )}

        {activeTab === 'kalender' && (
          <CalendarView
            calendarNotes={calendarNotes}
            agendaItems={agendaItems}
            selectedMonth={selectedMonth}
            setSelectedMonth={setSelectedMonth}
            selectedDepartment={selectedDepartment}
            onAddNote={(date) => openNoteModal(date, null)}
            onEditNote={(note) => openNoteModal(note.tanggal, note)}
            onDeleteNote={handleDeleteCalendarNote}
            onToggleComplete={handleToggleCompleteNote}
            onTogglePin={handleTogglePinNote}
            onAddAgenda={() => openAgendaModal(null)}
            onNavigateToCatatan={() => changeTab('catatan')}
          />
        )}

        {activeTab === 'checklist' && (
          <ChecklistView
            checklistItems={checklistItems}
            onAdd={handleSaveChecklistItem}
            onAddMany={handleSaveChecklistItems}
            onUpdate={handleUpdateChecklistItem}
            onUpdateGroup={handleUpdateChecklistGroup}
            onToggle={handleToggleChecklistItem}
            onDelete={handleDeleteChecklistItem}
            onDeleteGroup={handleDeleteChecklistGroup}
          />
        )}

        {activeTab === 'laporan' && (
          <ReportView
            workEntries={workEntries}
            kpiIndicators={kpiIndicators}
            selectedMonth={selectedMonth}
            selectedDepartment={selectedDepartment}
          />
        )}
      </main>

      {/* Footer (No print) */}
      <footer className="no-print bg-white border-t border-slate-200 py-4 mt-auto">
        <div className="max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-10 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            © {new Date().getFullYear()} Pondok Pesantren Sumatera Thawalib Parabek · Bagian Humas & IT
          </span>
          <span className="text-[11px] text-emerald-700 font-medium flex items-center justify-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
            Terhubung dengan Firebase Cloud Firestore
          </span>
        </div>
      </footer>

      {/* Work Entry Modal */}
      <WorkEntryModal
        isOpen={isWorkModalOpen}
        onClose={closeWorkModal}
        onSave={handleSaveWorkEntry}
        editingEntry={editingWorkEntry}
        defaultDepartment={selectedDepartment === 'Semua' ? 'Humas' : selectedDepartment}
        defaultMonth={selectedMonth}
        kpiIndicators={kpiIndicators}
      />

      {/* KPI Indicator Modal */}
      <KpiIndicatorModal
        isOpen={isKpiModalOpen}
        onClose={closeKpiModal}
        onSave={handleSaveKpiIndicator}
        editingIndicator={editingKpiIndicator}
        defaultDepartment={kpiModalDept}
        defaultMonth={selectedMonth}
      />

      {/* Agenda Modal */}
      <AgendaModal
        isOpen={isAgendaModalOpen}
        onClose={closeAgendaModal}
        onSave={handleSaveAgenda}
        editingAgenda={editingAgenda}
        defaultDepartment={selectedDepartment === 'Semua' ? 'Humas' : selectedDepartment}
        defaultDate={selectedMonth ? `${selectedMonth}-01` : undefined}
      />

      {/* Calendar Note Modal */}
      <CalendarNoteModal
        isOpen={isNoteModalOpen}
        onClose={closeNoteModal}
        onSave={handleSaveCalendarNote}
        editingNote={editingNote}
        defaultDate={noteModalDate}
        defaultDepartment={selectedDepartment === 'Semua' ? 'Semua' : selectedDepartment}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />

      {/* Sticky Bottom Navigation Bar on Mobile */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={changeTab}
        deadlineCount={deadlineCount}
      />
    </div>
  );
}

