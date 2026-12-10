import React, { useState, useEffect } from 'react';
import {
  X,
  Clock,
  MapPin,
  User as UserIcon,
  Users,
  UserPlus,
  UserX,
  Wrench,
  AlertCircle,
  CheckCircle2,
  Calendar,
  DollarSign,
  ShieldAlert,
  FileText,
  History,
  Image as ImageIcon,
  CheckSquare,
  AlertTriangle,
  ArrowRight,
  ZoomIn,
  Download,
  Trash2,
  UserMinus
} from 'lucide-react';
import {
  WorkOrder,
  User,
  isAdminRole,
  isManagerRole,
  isSiteEngineerRole,
  isEmployeeRole,
  getRoleLabel,
} from '../types';
import { formatPHTDateTime, formatPHTDate, formatCurrency, getStatusBadge, getPriorityBadge } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface WorkOrderDetailModalProps {
  workOrder: WorkOrder;
  onClose: () => void;
  onAction?: (action: string, wo: WorkOrder) => void;
  onRefreshWorkOrder?: (woId: number) => void;
}

export const WorkOrderDetailModal: React.FC<WorkOrderDetailModalProps> = ({
  workOrder,
  onClose,
  onAction,
  onRefreshWorkOrder,
}) => {
  const { currentUser } = useAuth();
  const isAdmin = isAdminRole(currentUser?.role);
  const isManager = isManagerRole(currentUser?.role);
  const isSiteEngineer = isSiteEngineerRole(currentUser?.role);
  const isEmployee = isEmployeeRole(currentUser?.role);

  const isAssignedTech = currentUser?.id === workOrder.assigned_technician_id;
  const collaborators = workOrder.collaborators || [];
  const isCollaborator = collaborators.some((c) => c.technician_id === currentUser?.id);
  const isCrewMember = isEmployee && (isAssignedTech || isCollaborator);
  const isEditableCrew = Boolean(
    workOrder.assigned_technician_id && !['approved', 'closed', 'cancelled'].includes(workOrder.status)
  );
  const canPullInWorkers = isEditableCrew && (isCrewMember || isSiteEngineer || isManager || isAdmin);
  const canSelfJoinCrew = isEditableCrew && isEmployee && !isAssignedTech && !isCollaborator;
  const canSelfLeaveCrew = isEditableCrew && isEmployee && isCollaborator && !isAssignedTech;

  const [previewImage, setPreviewImage] = useState<{ src: string; name: string; category: string } | null>(null);
  const [confirmAdminAction, setConfirmAdminAction] = useState<'unassign' | 'delete' | null>(null);
  const [availableWorkers, setAvailableWorkers] = useState<User[]>([]);
  const [selectedTeammateId, setSelectedTeammateId] = useState<string>('');
  const [crewBusy, setCrewBusy] = useState(false);
  const [crewFeedback, setCrewFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!canPullInWorkers) return;
    api.getUsers()
      .then((users) => {
        const activeEmps = users.filter((u) => u.status === 'active' && isEmployeeRole(u.role));
        setAvailableWorkers(activeEmps);
      })
      .catch(() => {});
  }, [canPullInWorkers, workOrder.id]);

  const eligibleTeammates = availableWorkers.filter(
    (w) =>
      w.id !== workOrder.assigned_technician_id &&
      !collaborators.some((c) => c.technician_id === w.id)
  );

  const handleAddTeammate = async (teammateId: number) => {
    if (!currentUser) return;
    setCrewBusy(true);
    setCrewFeedback(null);
    try {
      await api.addWorkOrderCollaborator(workOrder.id, teammateId, currentUser.id);
      setSelectedTeammateId('');
      setCrewFeedback({
        type: 'success',
        message: teammateId === currentUser.id
          ? 'You joined this repair crew. The assignment is now synced to your dashboard.'
          : 'Fellow worker added to the repair crew and notified.',
      });
      if (onRefreshWorkOrder) {
        onRefreshWorkOrder(workOrder.id);
      }
    } catch (err: any) {
      setCrewFeedback({ type: 'error', message: err.message || 'Failed to add teammate' });
    } finally {
      setCrewBusy(false);
    }
  };

  const handleRemoveCollaborator = async (technicianId: number) => {
    if (!currentUser) return;
    setCrewBusy(true);
    setCrewFeedback(null);
    try {
      await api.removeWorkOrderCollaborator(workOrder.id, technicianId, currentUser.id);
      setCrewFeedback({
        type: 'success',
        message:
          technicianId === currentUser.id
            ? 'You left this repair crew. The assignment has been removed from your active queue.'
            : 'Worker removed from the repair crew.',
      });
      if (onRefreshWorkOrder) {
        onRefreshWorkOrder(workOrder.id);
      }
    } catch (err: any) {
      setCrewFeedback({ type: 'error', message: err.message || 'Failed to remove teammate' });
    } finally {
      setCrewBusy(false);
    }
  };

  const statusBadge = getStatusBadge(workOrder.status);
  const priorityBadge = getPriorityBadge(workOrder.priority);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col text-slate-100 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-850 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${
              workOrder.type === 'corrective' ? 'bg-rose-500/10 text-rose-400' : 'bg-blue-500/10 text-blue-400'
            }`}>
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-base sm:text-lg font-bold text-amber-400">
                  {workOrder.work_order_code}
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${
                  workOrder.type === 'corrective' ? 'bg-rose-500/20 text-rose-400' : 'bg-blue-500/20 text-blue-400'
                }`}>
                  {workOrder.type}
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Asset: <span className="text-slate-200 font-semibold">{workOrder.equipment_name}</span> ({workOrder.asset_id})
                {workOrder.created_by_name && (
                  <span className="ml-2 text-slate-500">
                    • Dispatched by <span className="text-slate-300">{workOrder.created_by_name}</span>
                    {workOrder.created_by_role ? ` (${getRoleLabel(workOrder.created_by_role)})` : ''}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Top Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-800/50 border border-slate-700/60 font-mono">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Priority</span>
              <span className={`inline-flex items-center gap-1.5 font-bold ${priorityBadge.text} mt-0.5`}>
                <span className={`w-2 h-2 rounded-full ${priorityBadge.dot}`} />
                {priorityBadge.label}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Location / Section</span>
              <span className="text-slate-200 block truncate mt-0.5">{workOrder.plant_section}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Lead Worker</span>
              <span className="text-slate-200 block truncate mt-0.5">
                {workOrder.technician_name || 'Unassigned'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase">Due Date (PHT)</span>
              <span className="text-slate-200 block mt-0.5">{formatPHTDate(workOrder.due_date)}</span>
            </div>
          </div>

          {/* Repair Crew & Group Collaboration Panel */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-cyan-400" /> Repair Crew & Group Collaboration
                {workOrder.assigned_technician_id && (
                  <span className="ml-1 px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono text-[10px]">
                    {1 + collaborators.length} {1 + collaborators.length === 1 ? 'Worker' : 'Workers'}
                  </span>
                )}
              </h4>

              {canSelfJoinCrew && (
                <button
                  type="button"
                  disabled={crewBusy}
                  onClick={() => currentUser && handleAddTeammate(currentUser.id)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {crewBusy ? 'Joining...' : 'Join This Repair Crew'}
                </button>
              )}

              {canSelfLeaveCrew && (
                <button
                  type="button"
                  disabled={crewBusy}
                  onClick={() => currentUser && handleRemoveCollaborator(currentUser.id)}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  {crewBusy ? 'Leaving...' : 'Leave Repair Crew'}
                </button>
              )}
            </div>

            {crewFeedback && (
              <div className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                crewFeedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              }`}>
                <span>{crewFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setCrewFeedback(null)}
                  className="text-[10px] font-mono opacity-80 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-800/40 border border-slate-800 space-y-3">
              {!workOrder.assigned_technician_id ? (
                <p className="text-slate-400 text-xs">
                  No lead worker assigned yet. Once a worker accepts this assignment or a Site Engineer dispatches it, teammates can be pulled in for group repair.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {/* Lead Technician Chip */}
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30">
                      <UserIcon className="w-3.5 h-3.5 text-amber-400" />
                      <div>
                        <span className="font-semibold text-slate-100">{workOrder.technician_name}</span>
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[9px] uppercase font-bold">
                          Lead
                        </span>
                      </div>
                    </div>

                    {/* Collaborator Chips */}
                    {collaborators.map((collab) => {
                      const canRemove =
                        isEditableCrew &&
                        (isAssignedTech || isSiteEngineer || isManager || isAdmin || collab.technician_id === currentUser?.id);
                      return (
                        <div
                          key={collab.id || collab.technician_id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30"
                        >
                          <Users className="w-3.5 h-3.5 text-cyan-400" />
                          <div>
                            <span className="font-semibold text-slate-100">
                              {collab.technician_name || `Worker #${collab.technician_id}`}
                            </span>
                            {collab.technician_employee_id && (
                              <span className="ml-1 text-[10px] font-mono text-slate-400">
                                ({collab.technician_employee_id})
                              </span>
                            )}
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[9px] uppercase font-bold">
                              Crew
                            </span>
                          </div>
                          {canRemove && (
                            <button
                              type="button"
                              disabled={crewBusy}
                              onClick={() => handleRemoveCollaborator(collab.technician_id)}
                              title={collab.technician_id === currentUser?.id ? 'Leave crew' : 'Remove teammate'}
                              className="p-0.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Pull In Fellow Worker Control */}
                  {canPullInWorkers && (
                    <div className="pt-2.5 border-t border-slate-700/60 flex flex-col sm:flex-row sm:items-center gap-2">
                      <select
                        value={selectedTeammateId}
                        onChange={(e) => setSelectedTeammateId(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs focus:outline-none focus:border-cyan-500"
                      >
                        <option value="">
                          {eligibleTeammates.length === 0
                            ? 'All active field workers are already on this crew'
                            : '-- Pull in a fellow worker to collaborate on this repair --'}
                        </option>
                        {eligibleTeammates.map((worker) => (
                          <option key={worker.id} value={worker.id}>
                            {worker.full_name} ({worker.employee_id}) — {worker.department}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!selectedTeammateId || crewBusy}
                        onClick={() => selectedTeammateId && handleAddTeammate(Number(selectedTeammateId))}
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {crewBusy ? 'Adding...' : 'Pull In Worker'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Problem & Operational Impact */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-400" /> Problem & Operational Context
            </h4>
            <div className="p-3.5 rounded-xl bg-slate-800/40 border border-slate-800 space-y-2">
              <div>
                <span className="text-[10px] uppercase font-mono text-slate-400">Problem Description / Objective:</span>
                <p className="text-slate-200 mt-0.5 text-xs leading-relaxed">{workOrder.problem_description}</p>
              </div>
              {workOrder.operational_impact && (
                <div>
                  <span className="text-[10px] uppercase font-mono text-rose-400">Operational Impact:</span>
                  <p className="text-slate-300 mt-0.5 text-xs leading-relaxed">{workOrder.operational_impact}</p>
                </div>
              )}
              {workOrder.instructions && (
                <div>
                  <span className="text-[10px] uppercase font-mono text-cyan-400">Instructions & Safety Notice:</span>
                  <p className="text-slate-300 mt-0.5 text-xs leading-relaxed">{workOrder.instructions}</p>
                </div>
              )}
            </div>
          </div>

          {/* Maintenance Report Details if Available */}
          {workOrder.report && (
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Technician Maintenance Report Findings
              </h4>
              <div className="p-4 rounded-xl bg-slate-800/60 border border-emerald-500/20 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pb-3 border-b border-slate-700 font-mono">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Work Date</span>
                    <span className="text-slate-200 font-semibold">{formatPHTDate(workOrder.report.work_date)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Time Range</span>
                    <span className="text-slate-200 font-semibold">{workOrder.report.start_time} - {workOrder.report.end_time}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Total Labor Hours</span>
                    <span className="text-amber-400 font-bold">{workOrder.report.total_labor_hours} hrs</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Equipment Restored?</span>
                    <span className={workOrder.report.equipment_restored ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {workOrder.report.equipment_restored ? 'YES (Operational)' : 'NO (Pending)'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-slate-400">Root Cause:</span>
                    <p className="text-slate-200 mt-0.5 leading-relaxed bg-slate-900/60 p-2 rounded-lg border border-slate-800">
                      {workOrder.report.root_cause || 'Not specified'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono uppercase text-slate-400">Repair Procedures & Actions:</span>
                    <p className="text-slate-200 mt-0.5 leading-relaxed bg-slate-900/60 p-2 rounded-lg border border-slate-800 whitespace-pre-line">
                      {workOrder.report.repair_procedures || workOrder.report.actions_performed || 'None listed'}
                    </p>
                  </div>
                </div>

                {workOrder.report.follow_up_recommendations && (
                  <div>
                    <span className="text-[10px] font-mono uppercase text-amber-400">Follow-up Recommendations:</span>
                    <p className="text-slate-200 mt-0.5 bg-slate-900/60 p-2 rounded-lg border border-slate-800">
                      {workOrder.report.follow_up_recommendations}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Attachments (Before & After Photos) */}
          {workOrder.attachments && workOrder.attachments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-cyan-400" /> Visual Verification & Inspection Photos ({workOrder.attachments.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {workOrder.attachments.map((att, idx) => (
                  <div key={att.id || idx} className="p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/60 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="uppercase font-bold text-amber-400">{(att.file_category || 'photo').replace('_', ' ')}</span>
                      <span className="text-slate-400 truncate max-w-[180px]">{att.file_name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name, category: att.file_category || 'photo' })}
                      className="group relative w-full rounded-lg overflow-hidden border border-slate-700/80 bg-slate-950 flex items-center justify-center cursor-zoom-in"
                    >
                      <img src={att.file_data} alt={att.file_name} className="w-full h-auto max-h-56 object-contain" />
                      <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/40 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700 text-slate-100 text-[10px] font-mono flex items-center gap-1">
                          <ZoomIn className="w-3.5 h-3.5 text-cyan-400" /> Click to enlarge
                        </span>
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parts Consumed */}
          {workOrder.partsUsed && workOrder.partsUsed.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-emerald-400" /> Spare Parts Issued & Consumed
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/80 text-[10px] uppercase font-mono text-slate-400">
                    <tr>
                      <th className="p-2.5">Part Code</th>
                      <th className="p-2.5">Part Name</th>
                      <th className="p-2.5 text-right">Quantity</th>
                      {isAdmin && <th className="p-2.5 text-right">Unit Cost</th>}
                      {isAdmin && <th className="p-2.5 text-right">Total Cost</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono">
                    {workOrder.partsUsed.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        <td className="p-2.5 text-amber-400 font-semibold">{p.part_code}</td>
                        <td className="p-2.5 text-slate-200 font-sans">{p.part_name}</td>
                        <td className="p-2.5 text-right">{p.quantity_used} {p.unit}</td>
                        {isAdmin && <td className="p-2.5 text-right">{formatCurrency(p.unit_cost)}</td>}
                        {isAdmin && <td className="p-2.5 text-right text-emerald-400 font-bold">{formatCurrency(p.total_cost)}</td>}
                      </tr>
                    ))}
                    {isAdmin && (
                      <tr className="bg-slate-800/40 font-bold">
                        <td colSpan={4} className="p-2.5 text-right font-sans text-slate-300">Total Parts Cost:</td>
                        <td className="p-2.5 text-right text-emerald-400">{formatCurrency(workOrder.parts_cost)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Timestamped Status History */}
          {workOrder.statusHistory && workOrder.statusHistory.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <History className="w-4 h-4 text-purple-400" /> Audit Trail & Status Lifecycle Transitions
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {workOrder.statusHistory.map((h) => (
                  <div key={h.id} className="p-2.5 rounded-lg bg-slate-800/40 border border-slate-800 flex items-start justify-between text-[11px]">
                    <div>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-slate-400 uppercase text-[10px]">{h.from_status || 'INIT'}</span>
                        <ArrowRight className="w-3 h-3 text-slate-500" />
                        <span className="text-amber-400 font-bold uppercase text-[10px]">{h.to_status}</span>
                        <span className="text-slate-400 font-sans">• by {h.changed_by_name}</span>
                      </div>
                      {h.notes && <p className="text-slate-300 mt-1 text-xs">{h.notes}</p>}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {formatPHTDateTime(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer with Role-Specific Workflow Actions */}
        <div className="px-6 py-3.5 bg-slate-850 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-400 font-mono">
            Status: <span className={`font-bold ${statusBadge.text}`}>{statusBadge.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Employee / Technician Crew Actions */}
            {isEmployee && (
              <>
                {!['approved', 'closed', 'cancelled'].includes(workOrder.status) &&
                  (workOrder.status === 'open' || !workOrder.assigned_technician_id) && (
                  <button
                    onClick={() => onAction && onAction('accept', workOrder)}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    Accept & Claim This Repair Job
                  </button>
                )}

                {workOrder.status === 'assigned' && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('acknowledge', workOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-xs cursor-pointer"
                  >
                    Acknowledge Assignment
                  </button>
                )}

                {['acknowledged', 'on_hold'].includes(workOrder.status) && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('start', workOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs shadow-xs cursor-pointer"
                  >
                    Start Maintenance Work
                  </button>
                )}

                {workOrder.status === 'in_progress' && isCrewMember && (
                  <>
                    <button
                      onClick={() => onAction && onAction('hold', workOrder)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs border border-slate-700 cursor-pointer"
                    >
                      Put On Hold
                    </button>
                    <button
                      onClick={() => onAction && onAction('submit_report', workOrder)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs cursor-pointer"
                    >
                      Complete & Send Report →
                    </button>
                  </>
                )}

                {workOrder.status === 'revision_required' && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('submit_report', workOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-xs cursor-pointer"
                  >
                    Revise & Resubmit Report
                  </button>
                )}

                {canSelfLeaveCrew && (
                  <button
                    type="button"
                    disabled={crewBusy}
                    onClick={() => currentUser && handleRemoveCollaborator(currentUser.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    {crewBusy ? 'Leaving...' : 'Leave Crew'}
                  </button>
                )}
              </>
            )}

            {/* Site Engineer & Manager Dispatch Action */}
            {(isSiteEngineer || isManager) && workOrder.status === 'open' && (
              <button
                onClick={() => onAction && onAction('assign', workOrder)}
                className={`px-3.5 py-1.5 rounded-lg text-white font-semibold text-xs cursor-pointer ${
                  isSiteEngineer
                    ? 'bg-indigo-600 hover:bg-indigo-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                Assign Lead Employee
              </button>
            )}

            {/* Manager / Admin Oversight Review & Close Actions */}
            {(isManager || isAdmin) && (
              <>
                {workOrder.status === 'completed_pending_review' && (
                  <button
                    onClick={() => onAction && onAction('review', workOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md cursor-pointer"
                  >
                    Review & Approve Report
                  </button>
                )}

                {workOrder.status === 'approved' && (
                  <button
                    onClick={() => onAction && onAction('close', workOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs cursor-pointer"
                  >
                    Close Work Order
                  </button>
                )}
              </>
            )}

            {/* Admin Assignment Removal & Delete Controls */}
            {isAdmin && (
              <>
                {workOrder.assigned_technician_id && !['approved', 'closed'].includes(workOrder.status) && (
                  confirmAdminAction === 'unassign' ? (
                    <div className="inline-flex items-center gap-1.5 bg-amber-950/60 border border-amber-500/40 rounded-lg px-2.5 py-1 text-xs">
                      <span className="text-amber-200 font-mono text-[11px]">Remove assignment?</span>
                      <button
                        onClick={() => {
                          setConfirmAdminAction(null);
                          onAction && onAction('unassign', workOrder);
                        }}
                        className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setConfirmAdminAction(null)}
                        className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmAdminAction('unassign')}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" /> Remove Assignment
                    </button>
                  )
                )}

                {confirmAdminAction === 'delete' ? (
                  <div className="inline-flex items-center gap-1.5 bg-rose-950/60 border border-rose-500/40 rounded-lg px-2.5 py-1 text-xs">
                    <span className="text-rose-200 font-mono text-[11px]">Delete work order?</span>
                    <button
                      onClick={() => {
                        setConfirmAdminAction(null);
                        onAction && onAction('delete', workOrder);
                      }}
                      className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setConfirmAdminAction(null)}
                      className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmAdminAction('delete')}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Work Order
                  </button>
                )}
              </>
            )}

            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs border border-slate-700"
            >
              Close Window
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Photo Preview Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-slate-850 border-b border-slate-800">
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="uppercase font-bold text-amber-400">{previewImage.category.replace('_', ' ')}</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-200 truncate max-w-md">{previewImage.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage.src}
                  download={previewImage.name}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono flex items-center gap-1 border border-slate-700"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[80vh] overflow-auto">
              <img src={previewImage.src} alt={previewImage.name} className="max-w-full max-h-[72vh] object-contain rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
