import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Wrench,
  Clock,
  DollarSign,
  CheckCircle2,
  Users,
  ShieldAlert,
  DatabaseZap,
  Plus,
  RotateCcw,
  Compass,
  Eye,
  Flag,
  MapPin,
  ArrowRight,
  Receipt,
} from 'lucide-react';
import { api } from '../services/api';
import { WorkOrder, AuditLogItem, IssueReport, isAdminRole, isManagerRole, isSiteEngineerRole, getRoleLabel } from '../types';
import { formatCurrency, formatPHTDateTime, getStatusBadge, getPriorityBadge } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
  onSelectWorkOrder: (woId: number) => void;
  onCreateWorkOrder: () => void;
  refreshKey?: number;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onNavigate,
  onSelectWorkOrder,
  onCreateWorkOrder,
  refreshKey = 0,
}) => {
  const { currentUser } = useAuth();
  const isAdmin = isAdminRole(currentUser?.role);
  const isManager = isManagerRole(currentUser?.role);
  const isSiteEngineer = isSiteEngineerRole(currentUser?.role);

  const [reportsData, setReportsData] = useState<any>(null);
  const [allWorkOrders, setAllWorkOrders] = useState<WorkOrder[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<WorkOrder[]>([]);
  const [recentLogins, setRecentLogins] = useState<AuditLogItem[]>([]);
  const [pendingAccountsCount, setPendingAccountsCount] = useState<number>(0);
  const [openIssues, setOpenIssues] = useState<IssueReport[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [resetting, setResetting] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const [repRes, wos, equips, loginLogs, allUsersList, issueList] = await Promise.all([
        api.getReportsData().catch(() => null),
        api.getWorkOrders().catch(() => []),
        api.getEquipment().catch(() => []),
        isAdmin ? api.getAuditLogs({ action: 'USER_LOGIN', limit: 6 }).catch(() => []) : Promise.resolve([]),
        isAdmin ? api.getUsers().catch(() => []) : Promise.resolve([]),
        isAdmin
          ? api.getIssueReports().catch(() => [])
          : isManager
            ? api.getIssueReports({ forRole: 'manager' }).catch(() => [])
            : isSiteEngineer
              ? api.getIssueReports({ forRole: 'site_engineer' }).catch(() => [])
              : Promise.resolve([]),
      ]);

      const safeRep = repRes && repRes.kpis ? repRes : {
        kpis: {
          totalEquipment: equips.length,
          openWorkOrders: wos.filter((w) => ['open', 'assigned'].includes(w.status)).length,
          ongoingRepairs: wos.filter((w) => ['acknowledged', 'in_progress', 'on_hold'].includes(w.status)).length,
          criticalFailures: wos.filter((w) => w.priority === 'critical' && !['approved', 'closed'].includes(w.status)).length,
          grandTotalCost: wos.reduce((acc, w) => acc + (Number(w.total_cost) || 0), 0),
        },
        techPerformance: [],
        equipFailures: [],
      };

      setReportsData(safeRep);
      setAllWorkOrders(wos);
      setPendingApprovals(wos.filter((w) => w.status === 'completed_pending_review'));
      setRecentLogins(loginLogs);
      setPendingAccountsCount(allUsersList.filter((u) => u.status === 'pending').length);
      setOpenIssues(issueList.filter((i) => ['open', 'under_review'].includes(i.status)));
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [isAdmin, isManager, isSiteEngineer, refreshKey]);

  const handleResetSystem = async () => {
    setResetError(null);
    setResetSuccess(null);
    setResetting(true);
    try {
      const res = await api.resetSystemClean();
      setConfirmReset(false);
      setResetSuccess(
        res?.message ||
          'Cleared all work orders, assignments, reports, and logs. All user accounts and inventories were kept.'
      );
      await loadDashboard();
    } catch (err: any) {
      setResetError(err.message || 'Failed to clear operational data');
    } finally {
      setResetting(false);
    }
  };

  if (loading || !reportsData) {
    return (
      <div className="py-20 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2.5 text-[#191815] dark:text-[#F3F1EB]" />
        Loading solar plant operations data...
      </div>
    );
  }

  const { kpis, techPerformance, equipFailures } = reportsData;
  const openDispatchQueue = allWorkOrders.filter((w) => w.status === 'open');
  const activeFieldOrders = allWorkOrders.filter((w) =>
    ['assigned', 'acknowledged', 'in_progress', 'on_hold'].includes(w.status)
  );

  return (
    <div className="space-y-8">
      {/* Editorial Command Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <p className="text-xs font-medium text-[#85827A] dark:text-[#8C877E] mb-1">
            Kirahon, Misamis Oriental
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#191815] dark:text-[#F3F1EB]">
            {isSiteEngineer
              ? 'Site Engineer Dispatch Console'
              : isManager
                ? 'Operations Manager Oversight'
                : 'Plant Command & Security'}
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1.5 max-w-2xl">
            {isSiteEngineer
              ? 'Create, assign, and dispatch solar maintenance work orders to field workers.'
              : isManager
                ? 'Observe live active repairs and collaborative crews, review submitted reports, and monitor spare parts.'
                : 'Approve pending accounts, triage employee issue reports, inspect audit logs, and govern plant operations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <>
              <button
                onClick={() => onNavigate('audit')}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" /> Login & Audit Logs
              </button>
              <button
                onClick={() => onNavigate('acid_compliance')}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <DatabaseZap className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F5B041]" /> ACID Verification
              </button>
              {confirmReset ? (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-xs">
                  <span className="text-[#B42318] dark:text-[#FCA5A5] font-medium">Clear works & logs?</span>
                  <button
                    onClick={handleResetSystem}
                    disabled={resetting}
                    className="px-2.5 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs cursor-pointer whitespace-nowrap"
                  >
                    {resetting ? 'Clearing...' : 'Confirm'}
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 rounded-md bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmReset(true)}
                  disabled={resetting}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#B42318] dark:hover:text-[#FCA5A5] border border-[#DFDDD5] dark:border-[#3A3731] hover:border-[#F5C6C4] dark:hover:border-[#6B2E2E] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="Clear all work orders, assignments, reports, and logs while keeping all accounts and inventory"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
                  Clear Work Data
                </button>
              )}
            </>
          )}

          {isSiteEngineer && (
            <button
              onClick={onCreateWorkOrder}
              className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Create & Dispatch Work Order
            </button>
          )}

          {isManager && (
            <>
              <button
                onClick={() => onNavigate('spare_parts_consumed')}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Receipt className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F5B041]" /> Spare Parts Consumed
              </button>
              <button
                onClick={() => onNavigate('issue_reports')}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5 text-[#B42318] dark:text-[#FCA5A5]" /> Coordination Issues
              </button>
              <button
                onClick={() => onNavigate('inventory')}
                className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Spare Parts Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {resetSuccess && (
        <div className="px-4 py-3 rounded-xl bg-[#EEF8F2] dark:bg-[#13291D] border border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8] text-sm flex items-center justify-between gap-3">
          <span>{resetSuccess}</span>
          <button onClick={() => setResetSuccess(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {resetError && (
        <div className="px-4 py-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-sm flex items-center justify-between gap-3">
          <span>{resetError}</span>
          <button onClick={() => setResetError(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Actionable Banners */}
      <div className="space-y-3">
        {/* Pending Account Approvals Alert Banner (Admin Only) */}
        {isAdmin && pendingAccountsCount > 0 && (
          <div className="p-4 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Users className="w-4 h-4 text-[#9A4E0B] dark:text-[#F6B966] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                  {pendingAccountsCount} new account{pendingAccountsCount > 1 ? 's' : ''} awaiting administrator approval
                </div>
                <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
                  Pending accounts cannot sign in until activated under User Management.
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('users')}
              className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap"
            >
              Review Accounts
            </button>
          </div>
        )}

        {/* Open Employee Issue Reports Alert Banner (Admin, Manager & Site Engineer Read-Only) */}
        {(isAdmin || isManager || isSiteEngineer) && openIssues.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Flag className="w-4 h-4 text-[#B42318] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums">
                  {openIssues.length} open employee issue report{openIssues.length > 1 ? 's' : ''}{' '}
                  {isSiteEngineer ? 'involving Site Engineers' : 'requiring attention'}
                </div>
                <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
                  {isSiteEngineer
                    ? 'Field personnel flagged dispatch or coordination issues involving Site Engineers (read-only view for awareness).'
                    : isManager
                      ? 'Field workers reported dispatch or coordination errors involving Site Engineers.'
                      : 'Field workers reported conflicting instructions, assignment errors, or coordination issues.'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('issue_reports')}
              className="px-3.5 py-2 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSiteEngineer ? 'View Issue Reports' : 'Open Issue Reports'}
            </button>
          </div>
        )}

        {/* Pending Review Alerts Banner (Admin & Manager) */}
        {(isAdmin || isManager) && pendingApprovals.length > 0 && (
          <div className="p-4 rounded-xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#B45309] dark:text-[#F5B041] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums">
                  {pendingApprovals.length} maintenance report{pendingApprovals.length > 1 ? 's' : ''} awaiting review
                </div>
                <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
                  Field crews completed on-site repairs and submitted reports with parts consumed and verification photos.
                </p>
              </div>
            </div>
            <button
              onClick={() => onSelectWorkOrder(pendingApprovals[0].id)}
              className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap"
            >
              Review {pendingApprovals[0].work_order_code}
            </button>
          </div>
        )}
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Registered Equipment</span>
            <Cpu className="w-4 h-4 text-[#85827A] dark:text-[#8C877E]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {kpis.totalEquipment}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Inverters, PV arrays, HV transformers</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Active Work Orders</span>
            <Wrench className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {kpis.openWorkOrders + kpis.ongoingRepairs}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 tabular-nums">
            {kpis.ongoingRepairs} in progress · {kpis.openWorkOrders} open or assigned
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Critical Alarms</span>
            <ShieldAlert className="w-4 h-4 text-[#B42318] dark:text-[#FCA5A5]" />
          </div>
          <div className={`font-serif text-3xl font-semibold mt-2 tabular-nums ${kpis.criticalFailures > 0 ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#191815] dark:text-[#F3F1EB]'}`}>
            {kpis.criticalFailures}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Immediate attention required</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">
              {isSiteEngineer ? 'Unassigned Queue' : isManager ? 'Active Field Crews' : 'Maintenance Spend'}
            </span>
            {isSiteEngineer ? (
              <Compass className="w-4 h-4 text-[#1E4E8C] dark:text-[#93C5FD]" />
            ) : isManager ? (
              <Eye className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" />
            ) : (
              <DollarSign className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" />
            )}
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {isSiteEngineer
              ? openDispatchQueue.length
              : isManager
                ? activeFieldOrders.length
                : formatCurrency(kpis.grandTotalCost)}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">
            {isSiteEngineer
              ? 'Ready to assign to field workers'
              : isManager
                ? 'Live jobs currently in execution'
                : 'Labor and issued spare parts'}
          </p>
        </div>
      </div>

      {/* Site Engineer Dispatch Queue */}
      {isSiteEngineer && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Unassigned Dispatch Queue ({openDispatchQueue.length})
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">Select any open work order to assign a lead technician.</p>
            </div>
            <button
              onClick={() => onNavigate('work_orders')}
              className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] flex items-center gap-1 transition-colors cursor-pointer"
            >
              Open Full Dispatch Board <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {openDispatchQueue.length === 0 ? (
            <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
              All work orders are currently assigned or completed. Click &ldquo;Create &amp; Dispatch Work Order&rdquo; to issue a new task.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-[#EFECE6] dark:bg-[#2A2824]">
              {openDispatchQueue.slice(0, 6).map((wo) => {
                const pBadge = getPriorityBadge(wo.priority);
                return (
                  <div
                    key={wo.id}
                    onClick={() => onSelectWorkOrder(wo.id)}
                    className="p-5 bg-white dark:bg-[#22211E] hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${pBadge.bg} ${pBadge.text}`}>
                          {pBadge.label}
                        </span>
                      </div>
                      <div className="font-semibold text-sm text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>
                      <div className="text-xs text-[#85827A] dark:text-[#8C877E] flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{wo.plant_section}</span>
                      </div>
                      <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] line-clamp-2 leading-relaxed">{wo.problem_description}</p>
                    </div>
                    <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between text-xs">
                      <span className="text-[#85827A] dark:text-[#8C877E]">Unassigned</span>
                      <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">Assign technician →</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Manager Live Field Operations & Collaborative Crews Monitor */}
      {isManager && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Active Field Work & Repair Crews ({activeFieldOrders.length})
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Real-time visibility into field workers and collaborative crews across the plant.
              </p>
            </div>
            <button
              onClick={() => onNavigate('work_orders')}
              className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] flex items-center gap-1 transition-colors cursor-pointer"
            >
              Open Live Work Monitor <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeFieldOrders.length === 0 ? (
            <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
              No active field repairs in progress right now. Dispatched tasks from Site Engineers will appear here live.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                  <tr>
                    <th className="px-5 py-3">Work Order</th>
                    <th className="px-5 py-3">Equipment & Section</th>
                    <th className="px-5 py-3">Dispatched By</th>
                    <th className="px-5 py-3">Active Worker & Crew</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                  {activeFieldOrders.map((wo) => {
                    const sBadge = getStatusBadge(wo.status);
                    const collabs = wo.collaborators || [];
                    return (
                      <tr
                        key={wo.id}
                        onClick={() => onSelectWorkOrder(wo.id)}
                        className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3.5 font-mono font-medium text-[#B45309] dark:text-[#F5B041] whitespace-nowrap">
                          {wo.work_order_code}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>
                          <div className="text-[11px] text-[#85827A] dark:text-[#8C877E]">{wo.plant_section}</div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="text-[#191815] dark:text-[#F3F1EB]">{wo.created_by_name || '—'}</div>
                          {wo.created_by_role && (
                            <span className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
                              {getRoleLabel(wo.created_by_role)}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{wo.technician_name || 'Unassigned'}</div>
                          {collabs.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {collabs.map((c) => (
                                <span
                                  key={c.id || c.technician_id}
                                  className="px-1.5 py-0.5 rounded text-[11px] bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border border-[#C9DDFB] dark:border-[#243D63]"
                                >
                                  + {c.technician_name || `Worker #${c.technician_id}`}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${sBadge.bg} ${sBadge.text} ${sBadge.border}`}>
                            {sBadge.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-[#191815] dark:text-[#F3F1EB] whitespace-nowrap">
                          Observe →
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Admin Recent User Logins */}
      {isAdmin && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Recent Account Logins
            </h2>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] flex items-center gap-1 transition-colors cursor-pointer"
            >
              Full Audit Trail <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentLogins.length === 0 ? (
            <div className="p-8 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
              No login records captured yet. New sign-ins will appear here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[#EFECE6] dark:bg-[#2A2824]">
              {recentLogins.map((log) => {
                let parsed: any = {};
                try {
                  parsed = log.details_json ? JSON.parse(log.details_json) : {};
                } catch {}
                return (
                  <div key={log.id} className="px-5 py-3.5 bg-white dark:bg-[#22211E] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-[#191815] dark:text-[#F3F1EB] truncate">
                        {parsed.full_name || log.user_email}
                      </div>
                      <div className="text-xs text-[#85827A] dark:text-[#8C877E] truncate">
                        {log.user_email}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-medium capitalize bg-[#F4F3EF] dark:bg-[#282623] text-[#57544D] dark:text-[#C7C3BA] border border-[#E2E0D8] dark:border-[#36342F]">
                        {log.user_role === 'technician' ? 'employee' : log.user_role === 'site_engineer' ? 'site engineer' : log.user_role}
                      </span>
                      <div className="text-[11px] font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] mt-1">
                        {formatPHTDateTime(log.created_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Split Section: Technician Workload vs Equipment Maintenance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Technician Workload & Performance */}
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Technician Workloads
            </h2>
            <button
              onClick={() => onNavigate('daily_activity')}
              className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] flex items-center gap-1 transition-colors cursor-pointer"
            >
              Daily Activity <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] flex-1">
            {techPerformance.length === 0 ? (
              <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                No technicians registered yet. Administrators can create staff accounts under User Management.
              </div>
            ) : (
              techPerformance.map((tech: any) => {
                const activeCount = tech.in_progress_jobs || 0;
                const maxScale = 5;
                const pct = Math.min(100, Math.round((activeCount / maxScale) * 100));

                return (
                  <div key={tech.id} className="px-6 py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium text-sm text-[#191815] dark:text-[#F3F1EB]">{tech.full_name}</span>
                        <span className="text-xs font-mono text-[#85827A] dark:text-[#8C877E] ml-2">{tech.employee_id}</span>
                      </div>
                      <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums shrink-0">
                        <strong className="text-[#9A4E0B] dark:text-[#F6B966]">{tech.in_progress_jobs}</strong> active ·{' '}
                        <strong className="text-[#156B3E] dark:text-[#6EE7A8]">{tech.approved_jobs}</strong> completed
                      </div>
                    </div>

                    <div className="w-full bg-[#EFECE6] dark:bg-[#2A2824] rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          pct > 75 ? 'bg-[#B42318]' : pct > 40 ? 'bg-[#B45309] dark:bg-[#F5B041]' : 'bg-[#191815] dark:bg-[#E5E1D8]'
                        }`}
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-xs text-[#85827A] dark:text-[#8C877E] tabular-nums">
                      <span>Logged: {tech.total_hours_logged || 0} hrs</span>
                      <span>Avg repair: {tech.avg_repair_duration ? Number(tech.avg_repair_duration).toFixed(1) : '—'} hrs</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Equipment Maintenance Frequency & Downtime */}
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Equipment Downtime & Spend
            </h2>
            <button
              onClick={() => onNavigate('equipment')}
              className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] flex items-center gap-1 transition-colors cursor-pointer"
            >
              All Assets <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] flex-1">
            {equipFailures.every((eq: any) => (eq.total_failures || 0) === 0) ? (
              <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                All solar power plant equipment operating normally. Zero breakdowns recorded.
              </div>
            ) : (
              equipFailures.slice(0, 5).map((eq: any) => (
                <div
                  key={eq.id}
                  onClick={() => onNavigate('equipment')}
                  className="px-6 py-4 hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-[#191815] dark:text-[#F3F1EB] truncate">{eq.name}</span>
                      <span className="font-mono text-xs text-[#85827A] dark:text-[#8C877E] shrink-0">{eq.asset_id}</span>
                    </div>
                    <div className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5 tabular-nums">
                      {eq.category} · {eq.corrective_count} corrective / {eq.preventive_count} preventive
                    </div>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <div className="text-xs font-semibold text-[#B42318] dark:text-[#FCA5A5] font-mono">
                      {eq.total_downtime_hours} hrs downtime
                    </div>
                    <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] font-mono mt-0.5">
                      {formatCurrency(eq.total_maintenance_cost)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
