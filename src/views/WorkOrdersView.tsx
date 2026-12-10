import React, { useState, useEffect } from 'react';
import {
  Plus,
  Filter,
  Search,
  Wrench,
  Clock,
  User,
  ShieldAlert,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  RefreshCw,
  LayoutList,
  Kanban,
  Trash2,
  Users,
  UserPlus,
  UserMinus
} from 'lucide-react';
import { WorkOrder, isEmployeeRole, isSiteEngineerRole, isDispatcherRole } from '../types';
import { api } from '../services/api';
import { formatPHTDate, getStatusBadge, getPriorityBadge } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

interface WorkOrdersViewProps {
  onSelectWorkOrder: (woId: number) => void;
  onCreateWorkOrder: () => void;
  refreshKey?: number;
}

export const WorkOrdersView: React.FC<WorkOrdersViewProps> = ({
  onSelectWorkOrder,
  onCreateWorkOrder,
  refreshKey = 0,
}) => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const isManager = currentUser?.role === 'manager';
  const isSiteEngineer = isSiteEngineerRole(currentUser?.role);
  const canDispatch = isDispatcherRole(currentUser?.role);
  const isEmployee = isEmployeeRole(currentUser?.role);

  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const fetchWorkOrders = async () => {
    setLoading(true);
    try {
      const isUnassigned = statusFilter === 'unassigned';
      const data = await api.getWorkOrders({
        status: statusFilter !== 'all' && !isUnassigned ? statusFilter : undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        unassigned: isUnassigned ? true : undefined,
        search: search || undefined,
      });
      setWorkOrders(data);
    } catch (err) {
      console.error('Failed to fetch work orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkOrders();
  }, [statusFilter, typeFilter, search, refreshKey]);

  const handleDeleteWorkOrder = async (e: React.MouseEvent, wo: WorkOrder) => {
    e.stopPropagation();
    setFeedback(null);
    try {
      await api.deleteWorkOrder(wo.id);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Deleted work order ${wo.work_order_code}.` });
      await fetchWorkOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete work order' });
    }
  };

  const handleJoinCrew = async (e: React.MouseEvent, wo: WorkOrder) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    try {
      await api.addWorkOrderCollaborator(wo.id, currentUser.id, currentUser.id, 'Joined active repair crew');
      setFeedback({ type: 'success', message: `You joined the repair crew on ${wo.work_order_code}.` });
      await fetchWorkOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to join repair crew' });
    }
  };

  const handleLeaveCrew = async (e: React.MouseEvent, wo: WorkOrder) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    try {
      await api.removeWorkOrderCollaborator(wo.id, currentUser.id, currentUser.id);
      setFeedback({ type: 'success', message: `You left the repair crew on ${wo.work_order_code}.` });
      await fetchWorkOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to leave repair crew' });
    }
  };

  const handleAcceptWorkOrder = async (e: React.MouseEvent, wo: WorkOrder) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    setAcceptingId(wo.id);
    try {
      await api.acceptWorkOrder(wo.id, currentUser.id);
      setFeedback({ type: 'success', message: `Accepted repair job ${wo.work_order_code}.` });
      await fetchWorkOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to accept work order' });
    } finally {
      setAcceptingId(null);
    }
  };

  const kanbanColumns = [
    { id: 'open', label: 'Open', color: 'border-slate-500' },
    { id: 'assigned', label: 'Assigned', color: 'border-blue-500' },
    { id: 'in_progress', label: 'In Progress', color: 'border-amber-500' },
    { id: 'completed_pending_review', label: 'Pending Review', color: 'border-orange-500' },
    { id: 'approved', label: 'Approved', color: 'border-emerald-500' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-slate-100 tracking-tight">
              {isSiteEngineer
                ? 'Work Orders & Task Dispatch'
                : isManager
                  ? 'Live Work Monitor & Oversight'
                  : 'Maintenance Work Orders & Crews'}
            </h2>
            {isSiteEngineer && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold">
                Site Engineer Dispatch
              </span>
            )}
            {isManager && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                Manager Oversight
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {isSiteEngineer
              ? 'Create, prioritize, and dispatch corrective & preventive work orders to solar field crews.'
              : isManager
                ? 'Observe live worker assignments, repair crew collaboration, progress status, and maintenance reviews.'
                : 'Accept open plant requests, collaborate with fellow workers in group repairs, and track job progress.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex items-center p-1 bg-slate-800 rounded-lg border border-slate-700">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md ${viewMode === 'table' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'}`}
              title="Table View"
            >
              <LayoutList className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded-md ${viewMode === 'kanban' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'}`}
              title="Kanban Board View"
            >
              <Kanban className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={fetchWorkOrders}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {canDispatch && (
            <button
              onClick={onCreateWorkOrder}
              className={`px-3.5 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer ${
                isSiteEngineer
                  ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30'
              }`}
            >
              <Plus className="w-4 h-4" /> {isSiteEngineer ? 'Create & Dispatch Work Order' : 'Create Work Order'}
            </button>
          )}
        </div>
      </div>

      {/* Filter Ribbon */}
      <div className="p-4 rounded-2xl bg-slate-850 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search code, equipment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 text-xs w-52 focus:outline-hidden focus:border-amber-500"
            />
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 text-xs"
          >
            <option value="all">All Types</option>
            <option value="corrective">Corrective</option>
            <option value="preventive">Preventive</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="unassigned">⚡ Open Area Requests (Broadcasted)</option>
            <option value="open">Open</option>
            <option value="assigned">Assigned</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="in_progress">In Progress</option>
            <option value="on_hold">On Hold</option>
            <option value="completed_pending_review">Pending Review</option>
            <option value="revision_required">Revision Required</option>
            <option value="approved">Approved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        <span className="text-slate-400 font-mono text-xs">
          Showing <strong className="text-slate-100">{workOrders.length}</strong> work orders
        </span>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-[11px] font-mono opacity-80 hover:opacity-100 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content: Table or Kanban */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 text-xs">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-400" />
          Loading work orders...
        </div>
      ) : workOrders.length === 0 ? (
        <div className="p-16 rounded-2xl bg-slate-850 border border-dashed border-slate-800 text-center text-slate-400 text-xs space-y-3">
          {statusFilter !== 'all' || typeFilter !== 'all' || search.trim() !== '' ? (
            <>
              <p>No work orders match your current search or filter selection.</p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setTypeFilter('all');
                  setSearch('');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 border border-slate-700 font-semibold text-xs cursor-pointer"
              >
                Clear Filters
              </button>
            </>
          ) : canDispatch ? (
            <p>
              No work orders in the system yet. Click{' '}
              <strong className="text-amber-400 font-semibold">
                {isSiteEngineer ? '+ Create & Dispatch Work Order' : '+ Create Work Order'}
              </strong>{' '}
              above to log your first maintenance job.
            </p>
          ) : (
            <p>No maintenance work orders have been dispatched yet.</p>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-2xl bg-slate-850 border border-slate-800 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 text-[10px] uppercase font-mono text-slate-400 border-b border-slate-800">
              <tr>
                <th className="p-3.5">Code</th>
                <th className="p-3.5">Type & Priority</th>
                <th className="p-3.5">Target Solar Asset</th>
                <th className="p-3.5">Problem / Scope</th>
                <th className="p-3.5">Assigned Tech</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Due Date</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {workOrders.map((wo) => {
                const statusBadge = getStatusBadge(wo.status);
                const priorityBadge = getPriorityBadge(wo.priority);

                return (
                  <tr
                    key={wo.id}
                    onClick={() => onSelectWorkOrder(wo.id)}
                    className="hover:bg-slate-800/50 transition-colors cursor-pointer group"
                  >
                    <td className="p-3.5 font-mono text-amber-400 font-bold group-hover:underline">
                      {wo.work_order_code}
                    </td>

                    <td className="p-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          wo.type === 'corrective' ? 'bg-rose-500/20 text-rose-400' : 'bg-blue-500/20 text-blue-400'
                        }`}>
                          {wo.type}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-mono ${priorityBadge.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${priorityBadge.dot}`} />
                          {priorityBadge.label}
                        </span>
                      </div>
                    </td>

                    <td className="p-3.5">
                      <div className="font-semibold text-slate-200">{wo.equipment_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {wo.asset_id} • {wo.plant_section}
                      </div>
                    </td>

                    <td className="p-3.5 max-w-xs">
                      <p className="text-slate-300 line-clamp-1 text-xs">
                        {wo.problem_description}
                      </p>
                    </td>

                    <td className="p-3.5 font-mono">
                      {wo.technician_name ? (
                        <div className="space-y-0.5">
                          <span className="text-slate-200 font-medium block">{wo.technician_name}</span>
                          {wo.collaborators && wo.collaborators.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold">
                              <Users className="w-3 h-3" /> +{wo.collaborators.length} crew
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">Unassigned</span>
                      )}
                    </td>

                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                        {statusBadge.label}
                      </span>
                    </td>

                    <td className="p-3.5 font-mono text-slate-400 text-[11px]">
                      {formatPHTDate(wo.due_date)}
                    </td>

                    <td className="p-3.5 text-right font-mono">
                      <div className="inline-flex items-center justify-end gap-2">
                        {isEmployee &&
                        !['approved', 'closed', 'cancelled'].includes(wo.status) &&
                        (!wo.assigned_technician_id || wo.status === 'open') ? (
                          <button
                            disabled={acceptingId === wo.id}
                            onClick={(e) => handleAcceptWorkOrder(e, wo)}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-[11px] shadow-xs transition-colors cursor-pointer"
                          >
                            {acceptingId === wo.id ? 'Accepting...' : 'Accept'}
                          </button>
                        ) : isEmployee &&
                          currentUser &&
                          wo.assigned_technician_id &&
                          wo.assigned_technician_id !== currentUser.id &&
                          !(wo.collaborators || []).some((c) => c.technician_id === currentUser.id) &&
                          ['assigned', 'acknowledged', 'in_progress', 'on_hold'].includes(wo.status) ? (
                          <button
                            onClick={(e) => handleJoinCrew(e, wo)}
                            className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" /> Join Crew
                          </button>
                        ) : isEmployee &&
                          currentUser &&
                          wo.assigned_technician_id !== currentUser.id &&
                          (wo.collaborators || []).some((c) => c.technician_id === currentUser.id) &&
                          ['assigned', 'acknowledged', 'in_progress', 'on_hold'].includes(wo.status) ? (
                          <button
                            onClick={(e) => handleLeaveCrew(e, wo)}
                            className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-bold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" /> Leave Crew
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-400 group-hover:text-amber-300">
                            Open <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        )}

                        {isAdmin && (
                          confirmDeleteId === wo.id ? (
                            <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={(e) => handleDeleteWorkOrder(e, wo)}
                                className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[10px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(wo.id);
                              }}
                              title="Delete Work Order"
                              className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Kanban Board View */
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {kanbanColumns.map((col) => {
            const items = workOrders.filter((w) => {
              if (col.id === 'open') return ['open'].includes(w.status);
              if (col.id === 'assigned') return ['assigned', 'acknowledged'].includes(w.status);
              if (col.id === 'in_progress') return ['in_progress', 'on_hold', 'revision_required'].includes(w.status);
              if (col.id === 'completed_pending_review') return ['completed_pending_review'].includes(w.status);
              if (col.id === 'approved') return ['approved', 'closed'].includes(w.status);
              return false;
            });

            return (
              <div key={col.id} className="p-3 rounded-2xl bg-slate-850 border border-slate-800 space-y-2.5">
                <div className={`flex items-center justify-between pb-2 border-b-2 ${col.color}`}>
                  <span className="font-bold text-xs text-slate-200">{col.label}</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono bg-slate-800 text-slate-400">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-0.5">
                  {items.map((wo) => (
                    <div
                      key={wo.id}
                      onClick={() => onSelectWorkOrder(wo.id)}
                      className="p-3 rounded-xl bg-slate-900 border border-slate-750 hover:border-amber-500/50 transition-all cursor-pointer space-y-2 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-amber-400 font-bold">{wo.work_order_code}</span>
                        <span className={`uppercase font-bold ${
                          wo.priority === 'critical' ? 'text-rose-400' : 'text-slate-400'
                        }`}>
                          {wo.priority}
                        </span>
                      </div>

                      <div className="font-semibold text-slate-200 line-clamp-1">{wo.equipment_name}</div>
                      <p className="text-slate-400 text-[11px] line-clamp-2">{wo.problem_description}</p>

                      <div className="flex items-center justify-between text-[10px] font-mono pt-1 border-t border-slate-800 text-slate-400">
                        <span className="flex items-center gap-1">
                          {wo.technician_name ? wo.technician_name.split(' ')[0] : 'Unassigned'}
                          {wo.collaborators && wo.collaborators.length > 0 && (
                            <span className="text-cyan-400 font-bold">+{wo.collaborators.length}</span>
                          )}
                        </span>
                        <span>{formatPHTDate(wo.due_date)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
