import React, { useState, useEffect } from 'react';
import {
  X,
  User as UserIcon,
  Users,
  UserPlus,
  UserX,
  Wrench,
  AlertCircle,
  CheckCircle2,
  History,
  Image as ImageIcon,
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
  isMaintenanceTypeConfirmed,
  getMaintenanceTypeLabel,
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
  const typeConfirmed = isMaintenanceTypeConfirmed(workOrder);
  const typeLabel = getMaintenanceTypeLabel(workOrder);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div className="flex items-start gap-3">
            <div className={`p-2 rounded-xl border mt-0.5 ${
              !typeConfirmed
                ? 'bg-[#F3F2EE] dark:bg-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] border-[#DFDDD5] dark:border-[#3A3731]'
                : workOrder.type === 'corrective'
                  ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                  : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
            }`}>
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-base sm:text-lg font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums">
                  {workOrder.work_order_code}
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                  !typeConfirmed
                    ? 'bg-[#F3F2EE] dark:bg-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] border-[#DFDDD5] dark:border-[#3A3731]'
                    : workOrder.type === 'corrective'
                      ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                      : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
                }`}>
                  {typeLabel}
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
                Asset: <span className="text-[#191815] dark:text-[#F3F1EB] font-medium">{workOrder.equipment_name}</span>{' '}
                <span className="font-mono text-[#85827A] dark:text-[#8C877E]">({workOrder.asset_id})</span>
                {workOrder.created_by_name && (
                  <span className="ml-2 text-[#85827A] dark:text-[#8C877E]">
                    · Dispatched by <span className="text-[#191815] dark:text-[#F3F1EB] font-medium">{workOrder.created_by_name}</span>
                    {workOrder.created_by_role ? ` (${getRoleLabel(workOrder.created_by_role)})` : ''}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Top Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
            <div>
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] block font-medium">Priority</span>
              <span className={`inline-flex items-center gap-1.5 font-semibold text-xs ${priorityBadge.text} mt-1`}>
                <span className={`w-1.5 h-1.5 rounded-full ${priorityBadge.dot}`} />
                {priorityBadge.label}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] block font-medium">Location / Section</span>
              <span className="text-[#191815] dark:text-[#F3F1EB] font-medium block truncate mt-1">{workOrder.plant_section}</span>
            </div>
            <div>
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] block font-medium">Lead Worker</span>
              <span className="text-[#191815] dark:text-[#F3F1EB] font-medium block truncate mt-1">
                {workOrder.technician_name || 'Unassigned'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] block font-medium">Due Date (PHT)</span>
              <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums block mt-1">{formatPHTDate(workOrder.due_date)}</span>
            </div>
          </div>

          {/* Repair Crew & Group Collaboration Panel */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Repair Crew &amp; Group Collaboration
                {workOrder.assigned_technician_id && (
                  <span className="px-2 py-0.5 rounded-md bg-[#F3F2EE] dark:bg-[#191815] border border-[#E6E4DD] dark:border-[#302E2A] text-[#5C5A54] dark:text-[#B4AFA6] font-mono text-[11px] font-medium tabular-nums">
                    {1 + collaborators.length} {1 + collaborators.length === 1 ? 'Worker' : 'Workers'}
                  </span>
                )}
              </h4>

              {canSelfJoinCrew && (
                <button
                  type="button"
                  disabled={crewBusy}
                  onClick={() => currentUser && handleAddTeammate(currentUser.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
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
                  className="px-3 py-1.5 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FBE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  {crewBusy ? 'Leaving...' : 'Leave Repair Crew'}
                </button>
              )}
            </div>

            {crewFeedback && (
              <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                crewFeedback.type === 'success'
                  ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
                  : 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
              }`}>
                <span>{crewFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setCrewFeedback(null)}
                  className="text-[11px] font-medium underline underline-offset-2 opacity-80 hover:opacity-100 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] space-y-3">
              {!workOrder.assigned_technician_id ? (
                <p className="text-[#5C5A54] dark:text-[#B4AFA6] text-xs leading-relaxed">
                  No lead worker assigned yet. Once a worker accepts this assignment or a Site Engineer dispatches it, teammates can be pulled in for group repair.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {/* Lead Technician Chip */}
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
                      <UserIcon className="w-3.5 h-3.5 text-[#9A4E0B] dark:text-[#F6B966]" />
                      <div>
                        <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">{workOrder.technician_name}</span>
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] text-[#9A4E0B] dark:text-[#F6B966] font-mono text-[10px] uppercase font-medium">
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
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]"
                        >
                          <Users className="w-3.5 h-3.5 text-[#1E4E8C] dark:text-[#93C5FD]" />
                          <div>
                            <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">
                              {collab.technician_name || `Worker #${collab.technician_id}`}
                            </span>
                            {collab.technician_employee_id && (
                              <span className="ml-1 text-[11px] font-mono text-[#85827A] dark:text-[#8C877E]">
                                ({collab.technician_employee_id})
                              </span>
                            )}
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#EFF5FF] dark:bg-[#142238] border border-[#C9DDFB] dark:border-[#243D63] text-[#1E4E8C] dark:text-[#93C5FD] font-mono text-[10px] uppercase font-medium">
                              Crew
                            </span>
                          </div>
                          {canRemove && (
                            <button
                              type="button"
                              disabled={crewBusy}
                              onClick={() => handleRemoveCollaborator(collab.technician_id)}
                              title={collab.technician_id === currentUser?.id ? 'Leave crew' : 'Remove teammate'}
                              className="p-0.5 rounded text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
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
                    <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex flex-col sm:flex-row sm:items-center gap-2">
                      <select
                        value={selectedTeammateId}
                        onChange={(e) => setSelectedTeammateId(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                      >
                        <option value="">
                          {eligibleTeammates.length === 0
                            ? 'All active field workers are already on this crew'
                            : 'Pull in a fellow worker to collaborate on this repair...'}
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
                        className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-40 text-white dark:text-[#191815] font-medium text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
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
          <div className="space-y-2.5">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#9A4E0B] dark:text-[#F6B966]" /> Problem &amp; Operational Context
            </h4>
            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] space-y-3">
              <div>
                <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] block">Problem Description / Objective</span>
                <p className="text-[#191815] dark:text-[#F3F1EB] mt-1 text-xs leading-relaxed">{workOrder.problem_description}</p>
              </div>
              {workOrder.operational_impact && (
                <div className="pt-2.5 border-t border-[#EFECE6] dark:border-[#2A2824]">
                  <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] block mb-1.5">Operational Impact</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-medium ${
                      workOrder.operational_impact.includes('Full Equipment Shutdown')
                        ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                        : workOrder.operational_impact.includes('Section Offline')
                          ? 'bg-[#FEF5E7] dark:bg-[#332412] text-[#9A4E0B] dark:text-[#F6B966] border-[#F5D6A7] dark:border-[#593D1B]'
                          : workOrder.operational_impact.includes('Reduced Output')
                            ? 'bg-[#FEF9EC] dark:bg-[#2B2212] text-[#B45309] dark:text-[#F5B041] border-[#F4DFB0] dark:border-[#4D3A18]'
                            : workOrder.operational_impact.includes('No Power Impact')
                              ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]'
                              : 'bg-white dark:bg-[#22211E] text-[#5C5A54] dark:text-[#B4AFA6] border-[#DFDDD5] dark:border-[#3A3731]'
                    }`}
                  >
                    {workOrder.operational_impact}
                  </span>
                </div>
              )}
              {workOrder.instructions && (
                <div className="pt-2.5 border-t border-[#EFECE6] dark:border-[#2A2824]">
                  <span className="text-[11px] font-medium text-[#1E4E8C] dark:text-[#93C5FD] block">Instructions &amp; Safety Notice</span>
                  <p className="text-[#5C5A54] dark:text-[#B4AFA6] mt-1 text-xs leading-relaxed">{workOrder.instructions}</p>
                </div>
              )}
            </div>
          </div>

          {/* Maintenance Report Details if Available */}
          {workOrder.report && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" /> Technician Maintenance Report Findings
                </h4>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                  workOrder.type === 'corrective'
                    ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                    : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
                }`}>
                  Utilities Classified: {typeLabel}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#C5E8D4] dark:border-[#1F4A33] space-y-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pb-3 border-b border-[#EFECE6] dark:border-[#2A2824]">
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Work Date</span>
                    <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums font-medium mt-0.5 block">
                      {formatPHTDate(workOrder.report.work_date)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Time Range</span>
                    <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums font-medium mt-0.5 block">
                      {workOrder.report.start_time} – {workOrder.report.end_time}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Total Labor Hours</span>
                    <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums font-semibold mt-0.5 block">
                      {workOrder.report.total_labor_hours} hrs
                    </span>
                  </div>
                  <div>
                    <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Equipment Restored?</span>
                    <span className={`font-semibold mt-0.5 block ${workOrder.report.equipment_restored ? 'text-[#156B3E] dark:text-[#6EE7A8]' : 'text-[#B42318] dark:text-[#FCA5A5]'}`}>
                      {workOrder.report.equipment_restored ? 'Yes (Operational)' : 'No (Pending)'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] block mb-1">Root Cause</span>
                    <p className="text-[#191815] dark:text-[#F3F1EB] leading-relaxed bg-white dark:bg-[#22211E] p-3 rounded-lg border border-[#EFECE6] dark:border-[#2A2824]">
                      {workOrder.report.root_cause || 'Not specified'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] block mb-1">Repair Procedures &amp; Actions</span>
                    <p className="text-[#191815] dark:text-[#F3F1EB] leading-relaxed bg-white dark:bg-[#22211E] p-3 rounded-lg border border-[#EFECE6] dark:border-[#2A2824] whitespace-pre-line">
                      {workOrder.report.repair_procedures || workOrder.report.actions_performed || 'None listed'}
                    </p>
                  </div>
                </div>

                {workOrder.report.follow_up_recommendations && (
                  <div>
                    <span className="text-[11px] font-medium text-[#9A4E0B] dark:text-[#F6B966] block mb-1">Follow-up Recommendations</span>
                    <p className="text-[#191815] dark:text-[#F3F1EB] leading-relaxed bg-white dark:bg-[#22211E] p-3 rounded-lg border border-[#EFECE6] dark:border-[#2A2824]">
                      {workOrder.report.follow_up_recommendations}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Attachments (Before & After Photos) */}
          {workOrder.attachments && workOrder.attachments.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Visual Verification &amp; Inspection Photos ({workOrder.attachments.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {workOrder.attachments.map((att, idx) => (
                  <div key={att.id || idx} className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="uppercase font-mono font-semibold text-[#9A4E0B] dark:text-[#F6B966]">
                        {(att.file_category || 'photo').replace('_', ' ')}
                      </span>
                      <span className="text-[#85827A] dark:text-[#8C877E] font-mono truncate max-w-[200px]">{att.file_name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name, category: att.file_category || 'photo' })}
                      className="group relative w-full rounded-lg overflow-hidden border border-[#E6E4DD] dark:border-[#302E2A] bg-[#191815] flex items-center justify-center cursor-zoom-in"
                    >
                      <img src={att.file_data} alt={att.file_name} className="w-full h-auto max-h-56 object-contain" />
                      <div className="absolute inset-0 bg-[#191815]/0 group-hover:bg-[#191815]/40 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-md bg-white/95 dark:bg-[#22211E]/95 border border-[#E6E4DD] dark:border-[#302E2A] text-[#191815] dark:text-[#F3F1EB] text-[11px] font-medium flex items-center gap-1 shadow-sm">
                          <ZoomIn className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" /> Click to enlarge
                        </span>
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parts Consumed (combined across initial submission and any revisions) */}
          {workOrder.partsUsed && workOrder.partsUsed.length > 0 && (() => {
            const combinedPartsMap = new Map<
              string,
              {
                part_code: string;
                part_name: string;
                unit: string;
                quantity_used: number;
                unit_cost: number;
                total_cost: number;
                entriesCount: number;
              }
            >();
            for (const p of workOrder.partsUsed) {
              const qty = Number(p.quantity_used) || 0;
              const cost = Number(p.total_cost) || 0;
              if (qty <= 0) continue;
              const key = p.part_code || String(p.part_id);
              const existing = combinedPartsMap.get(key);
              if (existing) {
                existing.quantity_used += qty;
                existing.total_cost += cost;
                existing.entriesCount += 1;
              } else {
                combinedPartsMap.set(key, {
                  part_code: p.part_code,
                  part_name: p.part_name,
                  unit: p.unit,
                  quantity_used: qty,
                  unit_cost: Number(p.unit_cost) || 0,
                  total_cost: cost,
                  entriesCount: 1,
                });
              }
            }
            const combinedParts = Array.from(combinedPartsMap.values());
            if (combinedParts.length === 0) return null;
            const combinedTotalCost = combinedParts.reduce((s, p) => s + p.total_cost, 0);
            const hasCombinedDuplicates = combinedParts.some((p) => p.entriesCount > 1);

            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                    <Wrench className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Spare Parts Issued &amp; Consumed
                  </h4>
                  {hasCombinedDuplicates && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
                      Combined across revisions
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto rounded-xl border border-[#E6E4DD] dark:border-[#302E2A]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                      <tr>
                        <th className="px-3 py-2.5">Part Code</th>
                        <th className="px-3 py-2.5">Part Name</th>
                        <th className="px-3 py-2.5 text-right">Quantity</th>
                        {(isAdmin || isManager) && <th className="px-3 py-2.5 text-right">Unit Cost</th>}
                        {(isAdmin || isManager) && <th className="px-3 py-2.5 text-right">Total Cost</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] bg-white dark:bg-[#22211E]">
                      {combinedParts.map((p) => (
                        <tr key={p.part_code} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623]">
                          <td className="px-3 py-2.5 font-mono text-[#191815] dark:text-[#F3F1EB] font-medium">{p.part_code}</td>
                          <td className="px-3 py-2.5 text-[#5C5A54] dark:text-[#B4AFA6]">{p.part_name}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB]">
                            {p.quantity_used} {p.unit}
                          </td>
                          {(isAdmin || isManager) && (
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">
                              {formatCurrency(p.unit_cost)}
                            </td>
                          )}
                          {(isAdmin || isManager) && (
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-semibold">
                              {formatCurrency(p.total_cost)}
                            </td>
                          )}
                        </tr>
                      ))}
                      {(isAdmin || isManager) && (
                        <tr className="bg-[#FAF9F6] dark:bg-[#1D1C19] font-semibold">
                          <td colSpan={4} className="px-3 py-2.5 text-right text-[#5C5A54] dark:text-[#B4AFA6]">Total Parts Cost</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8]">
                            {formatCurrency(combinedTotalCost || workOrder.parts_cost)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Timestamped Status History */}
          {workOrder.statusHistory && workOrder.statusHistory.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <History className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Audit Trail &amp; Status Lifecycle Transitions
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {workOrder.statusHistory.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] flex items-start justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[#85827A] dark:text-[#8C877E] uppercase text-[10px]">{h.from_status || 'INIT'}</span>
                        <ArrowRight className="w-3 h-3 text-[#9B978F] dark:text-[#78746C]" />
                        <span className="font-mono text-[#191815] dark:text-[#F3F1EB] font-semibold uppercase text-[10px]">{h.to_status}</span>
                        <span className="text-[#5C5A54] dark:text-[#B4AFA6]">· by {h.changed_by_name}</span>
                      </div>
                      {h.notes && <p className="text-[#5C5A54] dark:text-[#B4AFA6] mt-1 text-xs leading-relaxed">{h.notes}</p>}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] shrink-0">
                      {formatPHTDateTime(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer with Role-Specific Workflow Actions */}
        <div className="px-6 py-3.5 bg-[#FAF9F6] dark:bg-[#1D1C19] border-t border-[#EFECE6] dark:border-[#2A2824] flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            Status: <span className={`font-semibold ${statusBadge.text}`}>{statusBadge.label}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Employee / Technician Crew Actions */}
            {isEmployee && (
              <>
                {!['approved', 'closed', 'cancelled'].includes(workOrder.status) &&
                  (workOrder.status === 'open' || !workOrder.assigned_technician_id) && (
                  <button
                    onClick={() => onAction && onAction('accept', workOrder)}
                    className="px-4 py-2 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    Accept &amp; Claim This Repair Job
                  </button>
                )}

                {workOrder.status === 'assigned' && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('acknowledge', workOrder)}
                    className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs cursor-pointer transition-colors"
                  >
                    Acknowledge Assignment
                  </button>
                )}

                {['acknowledged', 'on_hold'].includes(workOrder.status) && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('start', workOrder)}
                    className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs cursor-pointer transition-colors"
                  >
                    Start Maintenance Work
                  </button>
                )}

                {workOrder.status === 'in_progress' && isCrewMember && (
                  <>
                    <button
                      onClick={() => onAction && onAction('hold', workOrder)}
                      className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer transition-colors"
                    >
                      Put On Hold
                    </button>
                    <button
                      onClick={() => onAction && onAction('submit_report', workOrder)}
                      className="px-3.5 py-2 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white font-medium text-xs cursor-pointer transition-colors"
                    >
                      Complete &amp; Send Report →
                    </button>
                  </>
                )}

                {workOrder.status === 'revision_required' && isCrewMember && (
                  <button
                    onClick={() => onAction && onAction('submit_report', workOrder)}
                    className="px-3.5 py-2 rounded-lg bg-[#B42318] hover:bg-[#961D14] text-white font-medium text-xs cursor-pointer transition-colors"
                  >
                    Revise &amp; Resubmit Report
                  </button>
                )}

                {canSelfLeaveCrew && (
                  <button
                    type="button"
                    disabled={crewBusy}
                    onClick={() => currentUser && handleRemoveCollaborator(currentUser.id)}
                    className="px-3 py-2 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FBE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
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
                className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs cursor-pointer transition-colors"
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
                    className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs cursor-pointer transition-colors"
                  >
                    Review &amp; Approve Report
                  </button>
                )}

                {workOrder.status === 'approved' && (
                  <button
                    onClick={() => onAction && onAction('close', workOrder)}
                    className="px-3.5 py-2 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white font-medium text-xs cursor-pointer transition-colors"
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
                    <div className="inline-flex items-center gap-1.5 bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] rounded-lg px-2.5 py-1 text-xs">
                      <span className="text-[#9A4E0B] dark:text-[#F6B966] font-medium text-[11px]">Remove assignment?</span>
                      <button
                        onClick={() => {
                          setConfirmAdminAction(null);
                          onAction && onAction('unassign', workOrder);
                        }}
                        className="px-2 py-0.5 rounded bg-[#9A4E0B] hover:bg-[#7D3E08] text-white font-medium text-[11px] cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setConfirmAdminAction(null)}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmAdminAction('unassign')}
                      className="px-3 py-2 rounded-lg bg-[#FEF7EC] dark:bg-[#2B1F11] hover:bg-[#FDEFD9] dark:hover:bg-[#3B2A16] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418] font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <UserMinus className="w-3.5 h-3.5" /> Remove Assignment
                    </button>
                  )
                )}

                {confirmAdminAction === 'delete' ? (
                  <div className="inline-flex items-center gap-1.5 bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] rounded-lg px-2.5 py-1 text-xs">
                    <span className="text-[#B42318] dark:text-[#FCA5A5] font-medium text-[11px]">Delete work order?</span>
                    <button
                      onClick={() => {
                        setConfirmAdminAction(null);
                        onAction && onAction('delete', workOrder);
                      }}
                      className="px-2 py-0.5 rounded bg-[#B42318] hover:bg-[#961D14] text-white font-medium text-[11px] cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setConfirmAdminAction(null)}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmAdminAction('delete')}
                    className="px-3 py-2 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FBE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Work Order
                  </button>
                )}
              </>
            )}

          </div>
        </div>
      </div>

      {/* Fullscreen Photo Preview Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-[#191815]/80 dark:bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="uppercase font-semibold text-[#9A4E0B] dark:text-[#F6B966]">{previewImage.category.replace('_', ' ')}</span>
                <span className="text-[#85827A] dark:text-[#8C877E]">·</span>
                <span className="text-[#191815] dark:text-[#F3F1EB] truncate max-w-md">{previewImage.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage.src}
                  download={previewImage.name}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 border border-[#DFDDD5] dark:border-[#3A3731]"
                >
                  <Download className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#191815] flex items-center justify-center max-h-[80vh] overflow-auto">
              <img src={previewImage.src} alt={previewImage.name} className="max-w-full max-h-[72vh] object-contain rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
