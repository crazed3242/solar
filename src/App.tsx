import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { AdminDashboard } from './views/AdminDashboard';
import { AdminMonitoringView } from './views/AdminMonitoringView';
import { ContentManagementView } from './views/ContentManagementView';
import { SecurityView } from './views/SecurityView';
import { SystemManagementView } from './views/SystemManagementView';
import { TechnicianDashboard } from './views/TechnicianDashboard';
import { WorkOrdersView } from './views/WorkOrdersView';
import { DailyActivityView } from './views/DailyActivityView';
import { EquipmentView } from './views/EquipmentView';
import { InventoryView } from './views/InventoryView';
import { ManagerSparePartsView } from './views/ManagerSparePartsView';
import { ReportsView } from './views/ReportsView';
import { UsersView } from './views/UsersView';
import { AuditTrailView } from './views/AuditTrailView';
import { AcidComplianceView } from './views/AcidComplianceView';
import { IssueReportsView } from './views/IssueReportsView';
import { LoginPage } from './views/LoginPage';
import { Megaphone, Wrench, X } from 'lucide-react';

// Modals
import { WorkOrderDetailModal } from './components/WorkOrderDetailModal';
import { ReportSubmissionModal } from './components/ReportSubmissionModal';
import { CreateWorkOrderModal } from './components/CreateWorkOrderModal';
import { AdminReviewModal } from './components/AdminReviewModal';
import { AssignTechnicianModal } from './components/AssignTechnicianModal';
import { EquipmentHistoryModal } from './components/EquipmentHistoryModal';
import { SupabaseModal } from './components/SupabaseModal';
import {
  WorkOrder,
  NotificationItem,
  SystemAnnouncement,
  SystemConfig,
  isAdminRole,
  isManagerRole,
  isSiteEngineerRole,
  isEmployeeRole,
  getRoleLabel,
} from './types';
import { api } from './services/api';

const AppContent: React.FC = () => {
  const { currentUser, isLoading } = useAuth();
  const isAdmin = isAdminRole(currentUser?.role);
  const isManager = isManagerRole(currentUser?.role);
  const isSiteEngineer = isSiteEngineerRole(currentUser?.role);

  // Navigation State
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);

  // Sync default tab when user role changes and enforce role permissions
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'admin') {
        const allowedAdminTabs = [
          'dashboard',
          'users',
          'content_management',
          'security',
          'reports',
          'system_management',
          'audit',
          'acid_compliance',
        ];
        setActiveTab((prev) => (allowedAdminTabs.includes(prev) ? prev : 'dashboard'));
      } else if (currentUser.role === 'site_engineer') {
        const allowedEngineerTabs = ['dashboard', 'work_orders', 'daily_activity', 'equipment', 'issue_reports'];
        setActiveTab((prev) => (allowedEngineerTabs.includes(prev) ? prev : 'dashboard'));
      } else if (currentUser.role === 'manager') {
        const allowedManagerTabs = ['dashboard', 'work_orders', 'daily_activity', 'equipment', 'inventory', 'spare_parts_consumed', 'issue_reports'];
        setActiveTab((prev) => (allowedManagerTabs.includes(prev) ? prev : 'dashboard'));
      } else {
        const allowedEmployeeTabs = ['tech_dashboard', 'tech_work_orders', 'daily_activity', 'equipment', 'issue_reports'];
        setActiveTab((prev) => (allowedEmployeeTabs.includes(prev) ? prev : 'tech_dashboard'));
      }
    }
  }, [currentUser?.role]);

  // Modals & announcements state
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<WorkOrder | null>(null);
  const [showCreateWO, setShowCreateWO] = useState<boolean>(false);
  const [createWOEquipmentId, setCreateWOEquipmentId] = useState<number | undefined>(undefined);
  const [reportingWO, setReportingWO] = useState<WorkOrder | null>(null);
  const [reviewingWO, setReviewingWO] = useState<WorkOrder | null>(null);
  const [assigningWO, setAssigningWO] = useState<WorkOrder | null>(null);
  const [historyEquipId, setHistoryEquipId] = useState<number | null>(null);
  const [showSupabaseModal, setShowSupabaseModal] = useState<boolean>(false);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [announcementRefresh, setAnnouncementRefresh] = useState<number>(0);
  const [systemConfig, setSystemConfig] = useState<SystemConfig | null>(null);
  const [configRefresh, setConfigRefresh] = useState<number>(0);

  useEffect(() => {
    if (!currentUser) return;
    api.getAnnouncements().then(setAnnouncements).catch(() => setAnnouncements([]));
  }, [currentUser?.id, announcementRefresh]);

  useEffect(() => {
    if (!currentUser) return;
    api.getSystemConfig().then(setSystemConfig).catch(() => setSystemConfig(null));
  }, [currentUser?.id, configRefresh]);

  const visibleAnnouncements = announcements.filter((a) => {
    if (!a.is_active || dismissedAnnIds.includes(a.id)) return false;
    if (a.audience === 'all' || isAdmin) return true;
    if (a.audience === 'employee' && isEmployeeRole(currentUser?.role)) return true;
    return a.audience === currentUser?.role;
  });

  // Track latest work-order modal open request so closing the modal cancels any in-flight fetch
  const modalRequestIdRef = useRef<number>(0);

  const closeWorkOrderDetailModal = () => {
    modalRequestIdRef.current += 1;
    setSelectedWorkOrder(null);
  };

  // Load single work order details for modal
  const openWorkOrderDetail = async (woId: number) => {
    const requestId = ++modalRequestIdRef.current;
    try {
      const wo = await api.getWorkOrder(woId);
      if (modalRequestIdRef.current !== requestId) return;
      setSelectedWorkOrder(wo);
    } catch (err: any) {
      if (modalRequestIdRef.current !== requestId) return;
      const isNotFound =
        err?.code === 'NOT_FOUND' ||
        err?.code === 'PGRST116' ||
        /not found/i.test(String(err?.message || ''));
      if (isNotFound) {
        setSelectedWorkOrder(null);
        setRefreshTrigger((n) => n + 1);
        setActionFeedback({
          type: 'error',
          message: 'This work order no longer exists or was deleted. The list has been refreshed.',
        });
        return;
      }
      console.error('Failed to load work order details:', err);
      setActionFeedback({ type: 'error', message: err?.message || 'Failed to load work order details.' });
    }
  };

  // Navigate to the right destination when clicking a notification
  const handleNotificationClick = (n: NotificationItem) => {
    const text = `${n.title || ''} ${n.message || ''}`.toLowerCase();

    // 1. Field Issue Reports
    if (text.includes('issue report') || /\biss-\d+/i.test(text) || /\bir-\d+/i.test(text)) {
      setActiveTab(isAdmin ? 'content_management' : 'issue_reports');
      return;
    }

    // 2. Inventory / Low Stock alerts
    if (n.type === 'inventory' || text.includes('low stock') || text.includes('inventory')) {
      if (isManager) {
        setActiveTab('inventory');
      } else if (isAdmin) {
        setActiveTab('reports');
      } else {
        setActiveTab(isEmployeeRole(currentUser?.role) ? 'tech_dashboard' : 'dashboard');
      }
      return;
    }

    // 3. Work Order-linked notifications (assignments, crew updates, reports, approvals, revisions)
    if (n.work_order_id) {
      if (isAdmin) {
        setActiveTab('content_management');
      } else if (isEmployeeRole(currentUser?.role)) {
        setActiveTab('tech_work_orders');
      } else {
        setActiveTab('work_orders');
      }
      openWorkOrderDetail(n.work_order_id);
      return;
    }

    // 4. Equipment-linked notifications
    if (n.equipment_id) {
      if (isAdmin) {
        setActiveTab('reports');
      } else {
        setActiveTab('equipment');
        setHistoryEquipId(n.equipment_id);
      }
      return;
    }

    // 5. General fallback by role and content
    if (isAdmin) {
      if (text.includes('security') || text.includes('suspicious') || text.includes('unauthorized')) {
        setActiveTab('security');
      } else if (text.includes('user') || text.includes('account')) {
        setActiveTab('users');
      } else {
        setActiveTab('dashboard');
      }
    } else if (isEmployeeRole(currentUser?.role)) {
      setActiveTab('tech_dashboard');
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleModalAction = (action: string, wo: WorkOrder) => {
    closeWorkOrderDetailModal();
    setActionFeedback(null);
    if (action === 'submit_report') {
      setReportingWO(wo);
    } else if (action === 'review') {
      setReviewingWO(wo);
    } else if (action === 'assign') {
      setAssigningWO(wo);
    } else if (action === 'accept') {
      if (currentUser) {
        api.acceptWorkOrder(wo.id, currentUser.id).then(() => {
          setRefreshTrigger((n) => n + 1);
          openWorkOrderDetail(wo.id);
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to accept work order' }));
      }
    } else if (action === 'acknowledge') {
      if (currentUser) {
        api.acknowledgeAssignment(wo.id, currentUser.id).then(() => {
          setRefreshTrigger((n) => n + 1);
          openWorkOrderDetail(wo.id);
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to acknowledge assignment' }));
      }
    } else if (action === 'start') {
      if (currentUser) {
        api.startWork(wo.id, currentUser.id).then(() => {
          setRefreshTrigger((n) => n + 1);
          openWorkOrderDetail(wo.id);
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to start work' }));
      }
    } else if (action === 'hold') {
      if (currentUser) {
        api.holdWork(wo.id, currentUser.id, 'Awaiting components or field clearance').then(() => {
          setRefreshTrigger((n) => n + 1);
          openWorkOrderDetail(wo.id);
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to put work on hold' }));
      }
    } else if (action === 'close') {
      if (currentUser) {
        api.closeWorkOrder(wo.id, currentUser.id, 'Work order verified and completed').then(() => {
          setRefreshTrigger((n) => n + 1);
          setActionFeedback({
            type: 'success',
            message: `Work order ${wo.work_order_code} has been verified and closed.`,
          });
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to close work order' }));
      }
    } else if (action === 'unassign') {
      if (currentUser) {
        api.unassignWorkOrder(wo.id, currentUser.id, `Assignment removed by ${currentUser.full_name} (${getRoleLabel(currentUser.role)})`).then(() => {
          setRefreshTrigger((n) => n + 1);
          setActionFeedback({ type: 'success', message: `Removed employee assignment from ${wo.work_order_code}.` });
          openWorkOrderDetail(wo.id);
        }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to remove assignment' }));
      }
    } else if (action === 'delete') {
      api.deleteWorkOrder(wo.id).then(() => {
        setRefreshTrigger((n) => n + 1);
        setActionFeedback({ type: 'success', message: `Deleted work order ${wo.work_order_code}.` });
      }).catch((err: any) => setActionFeedback({ type: 'error', message: err.message || 'Failed to delete work order' }));
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#1A1917] flex items-center justify-center text-[#5C5A54] dark:text-[#B4AFA6] text-sm">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 border-2 border-[#191815] dark:border-[#F3F1EB] border-t-transparent rounded-full animate-spin" />
          <span>Loading Solar Panel Power Plant MMS...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#1A1917] text-[#191815] dark:text-[#F3F1EB] flex flex-col font-sans">
      {/* Header */}
      <Header
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        onNavigate={(tab) => setActiveTab(tab)}
        onNotificationClick={handleNotificationClick}
        onOpenSupabase={() => setShowSupabaseModal(true)}
        siteName={systemConfig?.site_name}
        facilityLocation={systemConfig?.facility_location}
      />

      <div className="flex-1 flex">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onTabChange={(tab) => setActiveTab(tab)}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          siteName={systemConfig?.site_name}
          facilityLocation={systemConfig?.facility_location}
        />

        {/* Main Workspace Area */}
        <main className="flex-1 px-5 py-6 lg:px-10 lg:py-8 overflow-y-auto max-w-[1360px] mx-auto w-full">
          {systemConfig?.maintenance_mode && (
            <div className="mb-5 px-4 py-3 rounded-xl border bg-[#FEF5E7] dark:bg-[#332412] border-[#F5D6A7] dark:border-[#593D1B] text-[#9A4E0B] dark:text-[#F6B966] text-xs flex items-center gap-2.5">
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <div>
                <span className="font-semibold">Scheduled Maintenance Mode Active: </span>
                <span>
                  System updates are currently in progress. Please save ongoing work or contact {systemConfig.support_email || 'your System Administrator'}.
                </span>
              </div>
            </div>
          )}

          {visibleAnnouncements.length > 0 && (
            <div className="mb-5 space-y-2">
              {visibleAnnouncements.slice(0, 2).map((ann) => (
                <div
                  key={ann.id}
                  className={`px-4 py-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                    ann.priority === 'urgent'
                      ? 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
                      : ann.priority === 'notice'
                        ? 'bg-[#FEF5E7] dark:bg-[#332412] border-[#F5D6A7] dark:border-[#593D1B] text-[#9A4E0B] dark:text-[#F6B966]'
                        : 'bg-white dark:bg-[#22211E] border-[#E6E4DD] dark:border-[#302E2A] text-[#191815] dark:text-[#F3F1EB]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-semibold">{ann.title}: </span>
                      <span className="opacity-90">{ann.message}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setDismissedAnnIds((prev) => [...prev, ann.id])}
                    className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                    title="Dismiss announcement"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {actionFeedback && (
            <div
              className={`mb-6 px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                actionFeedback.type === 'success'
                  ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
                  : 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
              }`}
            >
              <span className="font-medium">{actionFeedback.message}</span>
              <button
                onClick={() => setActionFeedback(null)}
                className="text-xs font-medium opacity-80 hover:opacity-100 underline underline-offset-2 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && isAdmin && (
            <AdminMonitoringView
              onNavigate={(tab) => setActiveTab(tab)}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'dashboard' && (isManager || isSiteEngineer) && (
            <AdminDashboard
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              onCreateWorkOrder={() => setShowCreateWO(true)}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'tech_dashboard' && (
            <TechnicianDashboard
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              onSubmitReport={(wo) => setReportingWO(wo)}
              refreshKey={refreshTrigger}
            />
          )}

          {(activeTab === 'work_orders' || activeTab === 'tech_work_orders') && !isAdmin && (
            <WorkOrdersView
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              onCreateWorkOrder={() => setShowCreateWO(true)}
              onWorkOrderDeleted={(deletedId) => {
                setSelectedWorkOrder((prev) => (prev?.id === deletedId ? null : prev));
                setReportingWO((prev) => (prev?.id === deletedId ? null : prev));
                setReviewingWO((prev) => (prev?.id === deletedId ? null : prev));
                setAssigningWO((prev) => (prev?.id === deletedId ? null : prev));
                setRefreshTrigger((n) => n + 1);
              }}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'daily_activity' && !isAdmin && (
            <DailyActivityView
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'equipment' && !isAdmin && (
            <EquipmentView
              onSelectEquipment={(id) => setHistoryEquipId(id)}
              onCreateWorkOrderForAsset={(id) => {
                setCreateWOEquipmentId(id);
                setShowCreateWO(true);
              }}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'inventory' && isManager && <InventoryView />}

          {activeTab === 'spare_parts_consumed' && isManager && (
            <ManagerSparePartsView
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'issue_reports' && !isAdmin && (
            <IssueReportsView
              onSelectWorkOrder={(id) => openWorkOrderDetail(id)}
              onWorkOrderCreated={() => setRefreshTrigger((n) => n + 1)}
              refreshKey={refreshTrigger}
            />
          )}

          {activeTab === 'content_management' && isAdmin && <ContentManagementView />}

          {activeTab === 'security' && isAdmin && (
            <SecurityView onNavigate={(tab) => setActiveTab(tab)} />
          )}

          {activeTab === 'system_management' && isAdmin && (
            <SystemManagementView
              onNavigate={(tab) => setActiveTab(tab)}
              onAnnouncementsChanged={() => setAnnouncementRefresh((n) => n + 1)}
              onConfigChanged={() => setConfigRefresh((n) => n + 1)}
            />
          )}

          {activeTab === 'reports' && isAdmin && <ReportsView />}

          {activeTab === 'users' && isAdmin && <UsersView />}

          {activeTab === 'audit' && isAdmin && <AuditTrailView />}

          {activeTab === 'acid_compliance' && isAdmin && <AcidComplianceView />}
        </main>
      </div>

      {/* Global Modals */}
      {selectedWorkOrder && (
        <WorkOrderDetailModal
          workOrder={selectedWorkOrder}
          onClose={closeWorkOrderDetailModal}
          onAction={handleModalAction}
          onRefreshWorkOrder={(woId) => {
            setRefreshTrigger((n) => n + 1);
            openWorkOrderDetail(woId);
          }}
        />
      )}

      {showCreateWO && (
        <CreateWorkOrderModal
          initialEquipmentId={createWOEquipmentId}
          onClose={() => {
            setShowCreateWO(false);
            setCreateWOEquipmentId(undefined);
          }}
          onSuccess={() => {
            setShowCreateWO(false);
            setCreateWOEquipmentId(undefined);
            setRefreshTrigger((n) => n + 1);
            setActiveTab('work_orders');
          }}
        />
      )}

      {reportingWO && (
        <ReportSubmissionModal
          workOrder={reportingWO}
          onClose={() => setReportingWO(null)}
          onSuccess={() => {
            setReportingWO(null);
            setRefreshTrigger((n) => n + 1);
            openWorkOrderDetail(reportingWO.id);
          }}
        />
      )}

      {reviewingWO && (
        <AdminReviewModal
          workOrder={reviewingWO}
          onClose={() => setReviewingWO(null)}
          onSuccess={() => {
            setReviewingWO(null);
            setRefreshTrigger((n) => n + 1);
            openWorkOrderDetail(reviewingWO.id);
          }}
        />
      )}

      {assigningWO && (
        <AssignTechnicianModal
          workOrder={assigningWO}
          onClose={() => setAssigningWO(null)}
          onSuccess={() => {
            setAssigningWO(null);
            setRefreshTrigger((n) => n + 1);
            openWorkOrderDetail(assigningWO.id);
          }}
        />
      )}

      {historyEquipId !== null && (
        <EquipmentHistoryModal
          equipmentId={historyEquipId}
          onClose={() => setHistoryEquipId(null)}
          onSelectWorkOrder={(id) => {
            setHistoryEquipId(null);
            openWorkOrderDetail(id);
          }}
        />
      )}

      <SupabaseModal
        isOpen={showSupabaseModal}
        onClose={() => setShowSupabaseModal(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
