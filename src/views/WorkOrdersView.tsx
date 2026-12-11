import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Clock,
  ChevronRight,
  RefreshCw,
  LayoutList,
  Kanban,
  Trash2,
  Users,
  UserPlus,
  UserMinus,
} from 'lucide-react';
import {
  WorkOrder,
  isEmployeeRole,
  isSiteEngineerRole,
  isDispatcherRole,
  isMaintenanceTypeConfirmed,
  getMaintenanceTypeLabel,
} from '../types';
import { api } from '../services/api';
import { formatPHTDate, getStatusBadge, getPriorityBadge } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

interface WorkOrdersViewProps {
  onSelectWorkOrder: (woId: number) => void;
  onCreateWorkOrder: () => void;
  onWorkOrderDeleted?: (woId: number) => void;
  refreshKey?: number;
}

export const WorkOrdersView: React.FC<WorkOrdersViewProps> = ({
  onSelectWorkOrder,
  onCreateWorkOrder,
  onWorkOrderDeleted,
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
  const [deletingId, setDeletingId] = useState<number | null>(null);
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
        unassigned: isUnassigned ? true : undefined,
        search: search || undefined,
      });
      const filteredData = data.filter((wo) => {
        if (typeFilter === 'all') return true;
        const confirmed = isMaintenanceTypeConfirmed(wo);
        if (typeFilter === 'pending') return !confirmed;
        return confirmed && wo.type === typeFilter;
      });
      setWorkOrders(filteredData);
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
    if (deletingId === wo.id) return;
    setFeedback(null);
    setDeletingId(wo.id);
    try {
      await api.deleteWorkOrder(wo.id);
      setWorkOrders((prev) => prev.filter((item) => item.id !== wo.id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Deleted work order ${wo.work_order_code}.` });
      onWorkOrderDeleted?.(wo.id);
      await fetchWorkOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete work order' });
    } finally {
      setDeletingId(null);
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
    { id: 'open', label: 'Open', dot: 'bg-[#85827A]' },
    { id: 'assigned', label: 'Assigned', dot: 'bg-[#1E4E8C]' },
    { id: 'in_progress', label: 'In Progress', dot: 'bg-[#B45309]' },
    { id: 'completed_pending_review', label: 'Pending Review', dot: 'bg-[#C2410C]' },
    { id: 'approved', label: 'Approved', dot: 'bg-[#156B3E]' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            {isSiteEngineer
              ? 'Work Orders & Task Dispatch'
              : isManager
                ? 'Live Work Monitor & Oversight'
                : 'Maintenance Work Orders & Crews'}
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            {isSiteEngineer
              ? 'Create, prioritize, and dispatch plant maintenance work orders to solar field crews.'
              : isManager
                ? 'Observe live worker assignments, repair crew collaboration, progress status, and maintenance reviews.'
                : 'Accept open plant requests, collaborate with fellow workers in group repairs, and track job progress.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* View toggle */}
          <div className="flex items-center p-0.5 bg-[#EFECE6] dark:bg-[#2A2824] rounded-lg">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] shadow-[0_1px_2px_rgba(25,24,21,0.06)]'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
              title="Table View"
            >
              <LayoutList className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] shadow-[0_1px_2px_rgba(25,24,21,0.06)]'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
              title="Kanban Board View"
            >
              <Kanban className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={fetchWorkOrders}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {canDispatch && (
            <button
              onClick={onCreateWorkOrder}
              className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> {isSiteEngineer ? 'Create & Dispatch Work Order' : 'Create Work Order'}
            </button>
          )}
        </div>
      </div>

      {/* Filter Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search code, equipment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs w-56 focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="pending">Pending Utilities</option>
            <option value="corrective">Corrective</option>
            <option value="preventive">Preventive</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="unassigned">Open Area Requests (Broadcasted)</option>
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

        <span className="text-[#85827A] dark:text-[#8C877E] text-xs tabular-nums">
          Showing <strong className="text-[#191815] dark:text-[#F3F1EB]">{workOrders.length}</strong> work orders
        </span>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
              : 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content: Table or Kanban */}
      {loading ? (
        <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
          Loading work orders...
        </div>
      ) : workOrders.length === 0 ? (
        <div className="p-14 rounded-2xl bg-white dark:bg-[#22211E] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center text-[#5C5A54] dark:text-[#B4AFA6] text-sm space-y-3">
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
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] font-medium text-xs cursor-pointer"
              >
                Clear Filters
              </button>
            </>
          ) : canDispatch ? (
            <p>
              No work orders in the system yet. Click{' '}
              <strong className="text-[#191815] dark:text-[#F3F1EB] font-semibold">
                {isSiteEngineer ? 'Create & Dispatch Work Order' : 'Create Work Order'}
              </strong>{' '}
              above to log your first maintenance job.
            </p>
          ) : (
            <p>No maintenance work orders have been dispatched yet.</p>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Type & Priority</th>
                <th className="px-4 py-3">Target Solar Asset</th>
                <th className="px-4 py-3">Problem / Scope</th>
                <th className="px-4 py-3">Assigned Tech</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {workOrders.map((wo) => {
                const statusBadge = getStatusBadge(wo.status);
                const priorityBadge = getPriorityBadge(wo.priority);

                return (
                  <tr
                    key={wo.id}
                    onClick={() => {
                      if (deletingId === wo.id || confirmDeleteId === wo.id) return;
                      onSelectWorkOrder(wo.id);
                    }}
                    className={`hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer group ${
                      deletingId === wo.id ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <td className="px-4 py-3.5 font-mono text-[#B45309] dark:text-[#F5B041] font-medium group-hover:underline whitespace-nowrap">
                      {wo.work_order_code}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {(() => {
                          const confirmed = isMaintenanceTypeConfirmed(wo);
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                                !confirmed
                                  ? 'bg-[#F3F2EE] dark:bg-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731]'
                                  : wo.type === 'corrective'
                                    ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]'
                                    : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD]'
                              }`}
                            >
                              {getMaintenanceTypeLabel(wo)}
                            </span>
                          );
                        })()}
                        <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${priorityBadge.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${priorityBadge.dot}`} />
                          {priorityBadge.label}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-mono mt-0.5">
                        {wo.asset_id} · {wo.plant_section}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="text-[#5C5A54] dark:text-[#B4AFA6] line-clamp-1">{wo.problem_description}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      {wo.technician_name ? (
                        <div className="space-y-1">
                          <span className="text-[#191815] dark:text-[#F3F1EB] font-medium block">{wo.technician_name}</span>
                          {wo.collaborators && wo.collaborators.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border border-[#C9DDFB] dark:border-[#243D63]">
                              <Users className="w-3 h-3" /> +{wo.collaborators.length} crew
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#85827A] dark:text-[#8C877E] italic">Unassigned</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                        {statusBadge.label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6] whitespace-nowrap">
                      {formatPHTDate(wo.due_date)}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {isEmployee &&
                        !['approved', 'closed', 'cancelled'].includes(wo.status) &&
                        (!wo.assigned_technician_id || wo.status === 'open') ? (
                          <button
                            disabled={acceptingId === wo.id}
                            onClick={(e) => handleAcceptWorkOrder(e, wo)}
                            className="px-2.5 py-1 rounded-md bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-xs transition-colors cursor-pointer"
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
                            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] font-medium text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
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
                            className="px-2.5 py-1 rounded-md bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" /> Leave Crew
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] group-hover:text-[#191815] dark:group-hover:text-[#F3F1EB]">
                            Open <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        )}

                        {isAdmin &&
                          (confirmDeleteId === wo.id ? (
                            <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                disabled={deletingId === wo.id}
                                onClick={(e) => handleDeleteWorkOrder(e, wo)}
                                className="px-2 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] disabled:opacity-50 text-white font-medium text-[11px] cursor-pointer"
                              >
                                {deletingId === wo.id ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === wo.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded-md bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] disabled:opacity-50 text-[11px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={deletingId === wo.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(wo.id);
                              }}
                              title="Delete Work Order"
                              className="p-1.5 rounded-md text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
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
              <div key={col.id} className="p-3 rounded-2xl bg-[#F3F2EE] dark:bg-[#191815] border border-[#E6E4DD] dark:border-[#302E2A] space-y-2.5">
                <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[#E2E0D8] dark:border-[#36342F]">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                    <span className="font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">{col.label}</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#85827A] dark:text-[#8C877E]">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-0.5">
                  {items.map((wo) => (
                    <div
                      key={wo.id}
                      onClick={() => onSelectWorkOrder(wo.id)}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#B8B4A8] dark:hover:border-[#5C5850] transition-colors cursor-pointer space-y-2 text-xs shadow-[0_1px_2px_rgba(25,24,21,0.03)]"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[#B45309] dark:text-[#F5B041] font-medium">{wo.work_order_code}</span>
                        <span className={`capitalize font-sans font-medium ${
                          wo.priority === 'critical' ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#85827A] dark:text-[#8C877E]'
                        }`}>
                          {wo.priority}
                        </span>
                      </div>

                      <div className="font-semibold text-[#191815] dark:text-[#F3F1EB] line-clamp-1">{wo.equipment_name}</div>
                      <p className="text-[#5C5A54] dark:text-[#B4AFA6] text-[11px] line-clamp-2 leading-relaxed">{wo.problem_description}</p>

                      <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#EFECE6] dark:border-[#2A2824] text-[#85827A] dark:text-[#8C877E]">
                        <span className="flex items-center gap-1 truncate">
                          {wo.technician_name ? wo.technician_name.split(' ')[0] : 'Unassigned'}
                          {wo.collaborators && wo.collaborators.length > 0 && (
                            <span className="text-[#1E4E8C] dark:text-[#93C5FD] font-medium">+{wo.collaborators.length}</span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">{formatPHTDate(wo.due_date)}</span>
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
