import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Wrench,
  Clock,
  AlertTriangle,
  DollarSign,
  CalendarCheck,
  CheckCircle2,
  Users,
  ShieldAlert,
  ArrowRight,
  DatabaseZap,
  TrendingUp,
  Sparkles,
  Zap,
  Plus,
  RotateCcw,
  Compass,
  Eye,
  Flag,
  MapPin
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
      <div className="p-16 text-center text-slate-400 text-xs">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-400" />
        Loading Solar Plant Operations Data...
      </div>
    );
  }

  const { kpis, techPerformance, equipFailures } = reportsData;
  const openDispatchQueue = allWorkOrders.filter((w) => w.status === 'open');
  const activeFieldOrders = allWorkOrders.filter((w) =>
    ['assigned', 'acknowledged', 'in_progress', 'on_hold'].includes(w.status)
  );

  return (
    <div className="space-y-6">
      {/* Top Banner / Role-Distinct Command Header */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 rounded-xl border flex items-center justify-center font-bold shrink-0 ${
            isSiteEngineer
              ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
              : isManager
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
          }`}>
            {isSiteEngineer ? <Compass className="w-7 h-7" /> : isManager ? <Eye className="w-7 h-7" /> : <Zap className="w-7 h-7" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-slate-100">
                {isSiteEngineer
                  ? 'Site Engineer Dispatch Console'
                  : isManager
                    ? 'Operations Manager Oversight'
                    : 'Admin Security & Plant Command'}
              </h2>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-semibold">
                KIRAHON, MISAMIS ORIENTAL
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isSiteEngineer
                ? 'Create, assign, and dispatch solar maintenance work orders & preventive schedules to field workers'
                : isManager
                  ? 'Observe live active repairs and collaborative crews, review submitted reports, and monitor spare parts'
                  : 'Approve pending user accounts, triage employee issue reports, inspect audit logs, and govern plant operations'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                onClick={() => onNavigate('audit')}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-emerald-400" /> Who Logged In / Audit Logs
              </button>
              <button
                onClick={() => onNavigate('acid_compliance')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <DatabaseZap className="w-3.5 h-3.5 text-amber-400" /> ACID Verification Suite
              </button>
              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs">
                  <span className="text-rose-200 font-mono text-[11px]">Clear works & logs? (Keeps accounts & inventory)</span>
                  <button
                    onClick={handleResetSystem}
                    disabled={resetting}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                  >
                    {resetting ? 'Clearing...' : 'Confirm'}
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmReset(true)}
                  disabled={resetting}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-700/50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Clear all work orders, assignments, reports, and logs while keeping all accounts and inventory"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin text-rose-400' : 'text-slate-400'}`} />
                  Clear Work Data
                </button>
              )}
            </>
          )}

          {isSiteEngineer && (
            <>
              <button
                onClick={() => onNavigate('preventive')}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <CalendarCheck className="w-3.5 h-3.5 text-indigo-400" /> PM Schedules
              </button>
              <button
                onClick={onCreateWorkOrder}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create & Dispatch Work Order
              </button>
            </>
          )}

          {isManager && (
            <>
              <button
                onClick={() => onNavigate('issue_reports')}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5 text-rose-400" /> Coordination Issues
              </button>
              <button
                onClick={() => onNavigate('inventory')}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                Spare Parts Inventory →
              </button>
            </>
          )}
        </div>
      </div>

      {resetSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between">
          <span>{resetSuccess}</span>
          <button onClick={() => setResetSuccess(null)} className="font-mono text-[11px] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {resetError && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center justify-between">
          <span>{resetError}</span>
          <button onClick={() => setResetError(null)} className="font-mono text-[11px] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Pending Account Approvals Alert Banner (Admin Only) */}
      {isAdmin && pendingAccountsCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-amber-300">
                {pendingAccountsCount} New Account{pendingAccountsCount > 1 ? 's' : ''} Waiting for Admin Approval
              </span>
              <p className="text-slate-300 mt-0.5">
                New Employee, Site Engineer, and Manager sign-ups cannot log in until approved under User Management.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('users')}
            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 transition-colors cursor-pointer"
          >
            Review Pending Accounts →
          </button>
        </div>
      )}

      {/* Open Employee Issue Reports Alert Banner (Admin & Manager) */}
      {(isAdmin || isManager) && openIssues.length > 0 && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-rose-300">
                {openIssues.length} Open Employee Issue Report{openIssues.length > 1 ? 's' : ''} Requiring Attention
              </span>
              <p className="text-slate-300 mt-0.5">
                {isManager
                  ? 'Field workers reported dispatch or coordination errors involving Site Engineers.'
                  : 'Field workers reported conflicting instructions, assignment errors, or coordination issues.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('issue_reports')}
            className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shrink-0 transition-colors cursor-pointer"
          >
            Open Issue Reports →
          </button>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-mono text-slate-400">Total Registered Equipment</span>
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-slate-100 mt-1">{kpis.totalEquipment} Assets</div>
          <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">Inverters, PV Arrays, HV Transformers</span>
        </div>

        <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-mono text-slate-400">Active Work Orders</span>
            <Wrench className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{kpis.openWorkOrders + kpis.ongoingRepairs}</div>
          <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
            {kpis.ongoingRepairs} in progress • {kpis.openWorkOrders} open/assigned
          </span>
        </div>

        <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-mono text-slate-400">Critical Alarms</span>
            <ShieldAlert className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{kpis.criticalFailures}</div>
          <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">Immediate attention required</span>
        </div>

        <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-mono text-slate-400">
              {isSiteEngineer ? 'Unassigned Queue' : isManager ? 'Active Field Crews' : 'Maintenance Spend'}
            </span>
            {isSiteEngineer ? (
              <Compass className="w-4 h-4 text-indigo-400" />
            ) : isManager ? (
              <Users className="w-4 h-4 text-emerald-400" />
            ) : (
              <DollarSign className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div className={`text-2xl font-bold mt-1 ${isSiteEngineer ? 'text-indigo-400' : 'text-emerald-400'}`}>
            {isSiteEngineer
              ? `${openDispatchQueue.length} Open`
              : isManager
                ? `${activeFieldOrders.length} Active`
                : formatCurrency(kpis.grandTotalCost)}
          </div>
          <span className="text-[10px] text-slate-500 font-mono mt-0.5 block">
            {isSiteEngineer
              ? 'Ready to assign to field workers'
              : isManager
                ? 'Live jobs currently in execution'
                : 'Labor + Issued Spare Parts'}
          </span>
        </div>
      </div>

      {/* Site Engineer Dispatch Queue */}
      {isSiteEngineer && (
        <div className="p-5 rounded-2xl bg-slate-850 border border-indigo-500/30 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-xs uppercase tracking-wider text-indigo-300 flex items-center gap-2">
              <Compass className="w-4 h-4 text-indigo-400" /> Unassigned & Pending Dispatch Queue ({openDispatchQueue.length})
            </h3>
            <button
              onClick={() => onNavigate('work_orders')}
              className="text-indigo-400 hover:text-indigo-300 text-xs font-mono font-medium cursor-pointer"
            >
              Open Full Dispatch Board →
            </button>
          </div>
          {openDispatchQueue.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
              All work orders are currently assigned or completed. Click &ldquo;Create &amp; Dispatch Work Order&rdquo; to issue a new task.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {openDispatchQueue.slice(0, 6).map((wo) => {
                const pBadge = getPriorityBadge(wo.priority);
                return (
                  <div
                    key={wo.id}
                    onClick={() => onSelectWorkOrder(wo.id)}
                    className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-indigo-500/50 transition-colors cursor-pointer space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-amber-400">{wo.work_order_code}</span>
                      <span className={`text-[10px] font-mono font-bold ${pBadge.text}`}>{pBadge.label}</span>
                    </div>
                    <div className="font-semibold text-slate-100">{wo.equipment_name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-indigo-400 shrink-0" />
                      <span className="truncate">{wo.plant_section}</span>
                    </div>
                    <p className="text-slate-400 line-clamp-2">{wo.problem_description}</p>
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono text-indigo-300">
                      <span>Unassigned</span>
                      <span>Click to Assign →</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Manager Live Field Operations & Collaborative Crews Monitor */}
      {isManager && (
        <div className="p-5 rounded-2xl bg-slate-850 border border-emerald-500/30 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                <Eye className="w-4 h-4 text-emerald-400" /> Live Active Field Work & Repair Crews Monitor ({activeFieldOrders.length})
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Real-time visibility into what field workers and collaborative crews are actively working on across the plant.
              </p>
            </div>
            <button
              onClick={() => onNavigate('work_orders')}
              className="text-emerald-400 hover:text-emerald-300 text-xs font-mono font-medium cursor-pointer"
            >
              Open Live Work Monitor →
            </button>
          </div>

          {activeFieldOrders.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
              No active field repairs in progress right now. Dispatched tasks from Site Engineers will appear here live.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-[10px] uppercase font-mono text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="p-3">Work Order</th>
                    <th className="p-3">Equipment & Section</th>
                    <th className="p-3">Dispatched By</th>
                    <th className="p-3">Active Worker & Crew</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {activeFieldOrders.map((wo) => {
                    const sBadge = getStatusBadge(wo.status);
                    const collabs = wo.collaborators || [];
                    return (
                      <tr
                        key={wo.id}
                        onClick={() => onSelectWorkOrder(wo.id)}
                        className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <td className="p-3 font-mono font-bold text-amber-400">{wo.work_order_code}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-100">{wo.equipment_name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{wo.plant_section}</div>
                        </td>
                        <td className="p-3">
                          <div className="text-slate-200">{wo.created_by_name || '—'}</div>
                          {wo.created_by_role && (
                            <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                              wo.created_by_role === 'site_engineer'
                                ? 'bg-indigo-500/20 text-indigo-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}>
                              {getRoleLabel(wo.created_by_role)}
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-100">{wo.technician_name || 'Unassigned'}</div>
                          {collabs.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {collabs.map((c) => (
                                <span
                                  key={c.id || c.technician_id}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                                >
                                  + {c.technician_name || `Worker #${c.technician_id}`}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${sBadge.bg} ${sBadge.text} ${sBadge.border}`}>
                            {sBadge.label}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-emerald-400">Observe →</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Admin Recent User Logins Card */}
      {isAdmin && (
        <div className="p-5 rounded-2xl bg-slate-850 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" /> Recent Account Logins
            </h3>
            <button
              onClick={() => onNavigate('audit')}
              className="text-emerald-400 hover:text-emerald-300 text-xs font-mono font-medium flex items-center gap-1 cursor-pointer"
            >
              View Full Login & Audit Trail →
            </button>
          </div>
          {recentLogins.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-900/40 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
              No login records captured yet. New sign-ins will appear here automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {recentLogins.map((log) => {
                let parsed: any = {};
                try {
                  parsed = log.details_json ? JSON.parse(log.details_json) : {};
                } catch {}
                return (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 truncate">
                        {parsed.full_name || log.user_email}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {log.user_email}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        log.user_role === 'admin'
                          ? 'bg-amber-500/20 text-amber-400'
                          : log.user_role === 'manager'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : log.user_role === 'site_engineer'
                              ? 'bg-indigo-500/20 text-indigo-300'
                              : 'bg-cyan-500/20 text-cyan-400'
                      }`}>
                        {log.user_role === 'technician' ? 'employee' : log.user_role === 'site_engineer' ? 'site engineer' : log.user_role}
                      </span>
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        {formatPHTDateTime(log.created_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Pending Review Alerts Banner (Admin & Manager) */}
      {(isAdmin || isManager) && pendingApprovals.length > 0 && (
        <div className="p-4 rounded-xl bg-orange-500/10 border border-orange-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-orange-300">
                {pendingApprovals.length} Maintenance Report{pendingApprovals.length > 1 ? 's' : ''} Awaiting Oversight Approval
              </span>
              <p className="text-slate-400 mt-0.5">
                Field crews completed on-site repairs and submitted reports with parts used and photos.
              </p>
            </div>
          </div>
          <button
            onClick={() => onSelectWorkOrder(pendingApprovals[0].id)}
            className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs shrink-0 transition-colors cursor-pointer"
          >
            Review Report ({pendingApprovals[0].work_order_code}) →
          </button>
        </div>
      )}

      {/* Split Section: Technician Workload vs Critical Failures */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Technician Workload & Performance */}
        <div className="p-5 rounded-2xl bg-slate-850 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" /> Technician Daily Workloads & Completed Jobs
            </h3>
            <button
              onClick={() => onNavigate('daily_activity')}
              className="text-amber-400 hover:text-amber-300 text-xs font-mono font-medium flex items-center gap-1"
            >
              Daily Activity Monitor →
            </button>
          </div>

          <div className="space-y-3">
            {techPerformance.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-900/40 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
                No technicians registered yet. Field staff can register via Employee Sign Up.
              </div>
            ) : (
              techPerformance.map((tech: any) => {
                const activeCount = tech.in_progress_jobs || 0;
                const maxScale = 5;
                const pct = Math.min(100, Math.round((activeCount / maxScale) * 100));

                return (
                  <div key={tech.id} className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-slate-100">{tech.full_name}</span>
                        <span className="text-[10px] font-mono text-slate-400 ml-2">({tech.employee_id})</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-300">
                        <strong className="text-amber-400">{tech.in_progress_jobs}</strong> in progress • <strong className="text-emerald-400">{tech.approved_jobs}</strong> completed
                      </div>
                    </div>

                    {/* Workload Progress Bar */}
                    <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          pct > 75 ? 'bg-rose-500' : pct > 40 ? 'bg-amber-500' : 'bg-cyan-500'
                        }`}
                        style={{ width: `${Math.max(10, pct)}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-[10px] font-mono text-slate-500">
                      <span>Total Hours Logged: {tech.total_hours_logged || 0} hrs</span>
                      <span>Avg Duration: {tech.avg_repair_duration ? Number(tech.avg_repair_duration).toFixed(1) : '—'} hrs</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Highest Maintenance Equipment & Failures */}
        <div className="p-5 rounded-2xl bg-slate-850 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-400" /> Equipment Maintenance Frequency & Downtime
            </h3>
            <button
              onClick={() => onNavigate('equipment')}
              className="text-amber-400 hover:text-amber-300 text-xs font-mono font-medium flex items-center gap-1"
            >
              View All Assets →
            </button>
          </div>

          <div className="space-y-2.5">
            {equipFailures.every((eq: any) => (eq.total_failures || 0) === 0) ? (
              <div className="p-6 rounded-xl bg-slate-900/40 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
                All solar power plant equipment operating normally. Zero breakdowns recorded.
              </div>
            ) : (
              equipFailures.slice(0, 4).map((eq: any) => (
                <div
                  key={eq.id}
                  onClick={() => onNavigate('equipment')}
                  className="p-3 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 transition-colors cursor-pointer flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-100">{eq.name}</span>
                      <span className="font-mono text-[10px] text-amber-400">{eq.asset_id}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                      {eq.category} • {eq.corrective_count} Corrective / {eq.preventive_count} Preventive
                    </div>
                  </div>

                  <div className="text-right font-mono">
                    <div className="text-rose-400 font-bold">{eq.total_downtime_hours} hrs downtime</div>
                    <div className="text-[10px] text-slate-400">{formatCurrency(eq.total_maintenance_cost)} spent</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
