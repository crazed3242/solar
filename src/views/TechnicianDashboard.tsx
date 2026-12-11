import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Clock,
  CheckCircle2,
  RotateCcw,
  Calendar,
  Cpu,
  MapPin,
  Zap,
  Users,
  UserPlus,
  UserMinus,
  Flag,
} from 'lucide-react';
import { WorkOrder, isMaintenanceTypeConfirmed, getMaintenanceTypeLabel } from '../types';
import { api } from '../services/api';
import { formatPHTDate, getStatusBadge, getPriorityBadge } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

interface TechnicianDashboardProps {
  onSelectWorkOrder: (woId: number) => void;
  onSubmitReport: (wo: WorkOrder) => void;
  onNavigate?: (tab: string) => void;
  refreshKey?: number;
}

export const TechnicianDashboard: React.FC<TechnicianDashboardProps> = ({
  onSelectWorkOrder,
  onSubmitReport,
  onNavigate,
  refreshKey = 0,
}) => {
  const { currentUser } = useAuth();
  const [assignedOrders, setAssignedOrders] = useState<WorkOrder[]>([]);
  const [openRequests, setOpenRequests] = useState<WorkOrder[]>([]);
  const [joinableCrews, setJoinableCrews] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [leavingId, setLeavingId] = useState<number | null>(null);
  const [busyWoId, setBusyWoId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchMyOrders = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const allOrders = await api.getWorkOrders();

      const myOrders = allOrders.filter(
        (wo) =>
          wo.assigned_technician_id === currentUser.id ||
          (wo.collaborators || []).some((c) => c.technician_id === currentUser.id)
      );
      const unassignedOrders = allOrders.filter(
        (wo) =>
          (!wo.assigned_technician_id || wo.status === 'open') &&
          !['approved', 'closed', 'cancelled'].includes(wo.status)
      );
      const activeCrewCandidates = allOrders.filter(
        (wo) =>
          ['assigned', 'acknowledged', 'in_progress', 'on_hold'].includes(wo.status) &&
          wo.assigned_technician_id &&
          wo.assigned_technician_id !== currentUser.id &&
          !(wo.collaborators || []).some((c) => c.technician_id === currentUser.id)
      );

      setAssignedOrders(myOrders);
      setOpenRequests(unassignedOrders);
      setJoinableCrews(activeCrewCandidates);
    } catch (err) {
      console.error('Failed to load technician orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyOrders();
  }, [currentUser, refreshKey]);

  const needAck = assignedOrders.filter((w) => w.status === 'assigned');
  const inProgress = assignedOrders.filter((w) =>
    ['acknowledged', 'in_progress', 'on_hold', 'revision_required'].includes(w.status)
  );
  const needRevision = assignedOrders.filter((w) => w.status === 'revision_required');
  const completed = assignedOrders.filter((w) => ['completed_pending_review', 'approved', 'closed'].includes(w.status));

  const handleAcceptRequest = async (woId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    try {
      setAcceptingId(woId);
      await api.acceptWorkOrder(woId, currentUser.id);
      setFeedback({ type: 'success', message: 'Repair job claimed! Click "Add Crew" anytime to pull in fellow workers.' });
      await fetchMyOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to accept work order' });
    } finally {
      setAcceptingId(null);
    }
  };

  const handleJoinCrew = async (wo: WorkOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    try {
      setJoiningId(wo.id);
      await api.addWorkOrderCollaborator(wo.id, currentUser.id, currentUser.id);
      setFeedback({
        type: 'success',
        message: `You joined ${wo.technician_name || 'the lead worker'}'s crew on ${wo.work_order_code}.`,
      });
      await fetchMyOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to join repair crew' });
    } finally {
      setJoiningId(null);
    }
  };

  const handleLeaveCrew = async (wo: WorkOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    try {
      setLeavingId(wo.id);
      await api.removeWorkOrderCollaborator(wo.id, currentUser.id, currentUser.id);
      setFeedback({
        type: 'success',
        message: `You left the repair crew on ${wo.work_order_code}.`,
      });
      await fetchMyOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to leave repair crew' });
    } finally {
      setLeavingId(null);
    }
  };

  const handleAcknowledge = async (woId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    setBusyWoId(woId);
    try {
      await api.acknowledgeAssignment(woId, currentUser.id);
      setFeedback({ type: 'success', message: 'Assignment acknowledged. You can start work when ready.' });
      await fetchMyOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to acknowledge assignment' });
    } finally {
      setBusyWoId(null);
    }
  };

  const handleStartWork = async (woId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) return;
    setFeedback(null);
    setBusyWoId(woId);
    try {
      await api.startWork(woId, currentUser.id);
      setFeedback({ type: 'success', message: 'Work status updated to In Progress.' });
      await fetchMyOrders();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to start work' });
    } finally {
      setBusyWoId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <p className="text-xs font-mono text-[#85827A] dark:text-[#8C877E] mb-1">
            {currentUser?.employee_id} · {currentUser?.department}
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#191815] dark:text-[#F3F1EB]">
            Welcome, {currentUser?.full_name}
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Track assigned solar maintenance jobs, claim open plant requests, and collaborate with field crews.
          </p>
        </div>

        {onNavigate && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('daily_activity')}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium border border-[#DFDDD5] dark:border-[#3A3731] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" />
              Daily Activity Log
            </button>
            <button
              onClick={() => onNavigate('equipment')}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium border border-[#DFDDD5] dark:border-[#3A3731] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Cpu className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" />
              Equipment Registry
            </button>
            <button
              onClick={() => onNavigate('issue_reports')}
              className="px-3.5 py-2 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] text-xs font-medium border border-[#F5C6C4] dark:border-[#522525] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5" />
              Report Plant Issue
            </button>
          </div>
        )}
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

      {/* Field Operational Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Open Plant Requests</span>
            <Zap className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {openRequests.length}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Available to claim</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Active Crew Jobs</span>
            <Wrench className="w-4 h-4 text-[#1E4E8C] dark:text-[#93C5FD]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {inProgress.length}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Lead & team repairs</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">Awaiting Ack</span>
            <Clock className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {needAck.length}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Direct assignments</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <div className="flex items-center justify-between text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="font-medium">My Completed</span>
            <CheckCircle2 className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" />
          </div>
          <div className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 tabular-nums">
            {completed.length}
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">Submitted & approved</p>
        </div>
      </div>

      {/* Revision Required Alert */}
      {needRevision.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <RotateCcw className="w-4 h-4 text-[#B42318] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                {needRevision.length} maintenance report{needRevision.length > 1 ? 's' : ''} returned for revision
              </div>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
                Review reviewer notes, adjust findings or attach required photos, and re-submit.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {needRevision.map((revWo) => (
              <button
                key={revWo.id}
                onClick={() => onSubmitReport(revWo)}
                className="px-3.5 py-2 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                Revise #{revWo.work_order_code}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Open Area Repair & Maintenance Requests Pool */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Open Plant Area Requests ({openRequests.length})
            </h2>
            <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
              Accept a task to lead it, then pull in teammates for group repairs.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">Loading requests...</div>
        ) : openRequests.length === 0 ? (
          <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            No open repair requests broadcasted right now. All area tasks have been claimed.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-[#EFECE6] dark:bg-[#2A2824]">
            {openRequests.map((wo) => {
              const priorityBadge = getPriorityBadge(wo.priority);
              const isClaiming = acceptingId === wo.id;
              return (
                <div
                  key={wo.id}
                  onClick={() => onSelectWorkOrder(wo.id)}
                  className="p-5 bg-white dark:bg-[#22211E] hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</span>
                      {(() => {
                        const confirmed = isMaintenanceTypeConfirmed(wo);
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                              !confirmed
                                ? 'bg-[#F3F2EE] dark:bg-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] border-[#DFDDD5] dark:border-[#3A3731]'
                                : wo.type === 'corrective'
                                  ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                                  : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
                            }`}
                          >
                            {getMaintenanceTypeLabel(wo)}
                          </span>
                        );
                      })()}
                    </div>

                    <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>

                    <div className="flex items-center gap-1.5 text-xs text-[#85827A] dark:text-[#8C877E]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{wo.plant_section}</span>
                    </div>

                    <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] line-clamp-2 leading-relaxed">
                      {wo.problem_description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${priorityBadge.text}`}>
                      {priorityBadge.label} priority
                    </span>
                    <button
                      disabled={isClaiming}
                      onClick={(e) => handleAcceptRequest(wo.id, e)}
                      className="px-3 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {isClaiming ? (
                        <>
                          <Clock className="w-3.5 h-3.5 animate-spin" /> Claiming...
                        </>
                      ) : (
                        <>
                          <Zap className="w-3.5 h-3.5 text-[#F5B041]" /> Accept & Start
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Team Up: Active Field Repairs Available to Join */}
      {joinableCrews.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824]">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Team Up — Active Field Repairs ({joinableCrews.length})
            </h2>
            <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
              Join a fellow worker&apos;s ongoing solar panel repair to collaborate as a group crew.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-[#EFECE6] dark:bg-[#2A2824]">
            {joinableCrews.map((wo) => {
              const statusBadge = getStatusBadge(wo.status);
              const crewSize = 1 + (wo.collaborators?.length || 0);
              const isJoining = joiningId === wo.id;
              return (
                <div
                  key={wo.id}
                  onClick={() => onSelectWorkOrder(wo.id)}
                  className="p-5 bg-white dark:bg-[#22211E] hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                        {statusBadge.label}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>
                    <div className="text-xs text-[#85827A] dark:text-[#8C877E] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{wo.plant_section}</span>
                    </div>
                    <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
                      Lead: <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">{wo.technician_name}</span> · Crew: {crewSize}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between">
                    <span className="text-xs text-[#85827A] dark:text-[#8C877E]">Click card to inspect</span>
                    <button
                      disabled={isJoining}
                      onClick={(e) => handleJoinCrew(wo, e)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] font-medium text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {isJoining ? 'Joining...' : 'Join Crew'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Sections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 1: Jobs Needing Acknowledgment */}
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Awaiting Acknowledgment ({needAck.length})
            </h2>
          </div>

          {needAck.length === 0 ? (
            <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
              All assigned maintenance tasks have been acknowledged.
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {needAck.map((wo) => {
                const priorityBadge = getPriorityBadge(wo.priority);
                const isLead = wo.assigned_technician_id === currentUser?.id;
                const extraCrew = wo.collaborators?.length || 0;
                return (
                  <div
                    key={wo.id}
                    className="p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</span>
                        <span className="text-xs text-[#85827A] dark:text-[#8C877E]">·</span>
                        <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6]">{getMaintenanceTypeLabel(wo)}</span>
                        <span className="text-xs text-[#85827A] dark:text-[#8C877E]">·</span>
                        <span className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB]">
                          {isLead ? 'Lead' : 'Crew Member'}
                          {extraCrew > 0 ? ` (+${extraCrew})` : ''}
                        </span>
                      </div>
                      <span className={`text-xs font-medium ${priorityBadge.text}`}>
                        {priorityBadge.label}
                      </span>
                    </div>

                    <div className="font-semibold text-sm text-[#191815] dark:text-[#F3F1EB]">
                      {wo.equipment_name} <span className="font-mono text-xs font-normal text-[#85827A] dark:text-[#8C877E]">({wo.asset_id})</span>
                    </div>
                    <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] line-clamp-2 leading-relaxed">{wo.problem_description}</p>

                    <div className="flex items-center justify-between pt-2 gap-2 flex-wrap">
                      <span className="text-xs font-mono text-[#85827A] dark:text-[#8C877E]">Due {formatPHTDate(wo.due_date)}</span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder(wo.id)}
                          className="px-2.5 py-1.5 rounded-lg border font-medium text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border-[#DFDDD5] dark:border-[#3A3731]"
                        >
                          <UserPlus className="w-3 h-3" />
                          Add Crew
                        </button>
                        {!isLead && (
                          <button
                            disabled={leavingId === wo.id}
                            onClick={(e) => handleLeaveCrew(wo, e)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <UserMinus className="w-3 h-3" />
                            {leavingId === wo.id ? 'Leaving...' : 'Leave Crew'}
                          </button>
                        )}
                        <button
                          disabled={busyWoId === wo.id}
                          onClick={(e) => handleAcknowledge(wo.id, e)}
                          className="px-3 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-xs cursor-pointer whitespace-nowrap"
                        >
                          {busyWoId === wo.id ? 'Updating...' : 'Acknowledge Job'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Ongoing Work Orders */}
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Ongoing Execution ({inProgress.length})
            </h2>
          </div>

          {inProgress.length === 0 ? (
            <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
              No maintenance work currently in progress.
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {inProgress.map((wo) => {
                const statusBadge = getStatusBadge(wo.status);
                const isLead = wo.assigned_technician_id === currentUser?.id;
                const extraCrew = wo.collaborators?.length || 0;
                return (
                  <div
                    key={wo.id}
                    className="p-5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</span>
                        <span className="text-xs text-[#85827A] dark:text-[#8C877E]">·</span>
                        <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6]">
                          {isLead ? 'Lead' : 'Crew Member'}
                        </span>
                        {extraCrew > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs text-[#1E4E8C] dark:text-[#93C5FD] font-medium">
                            <Users className="w-3 h-3" /> +{extraCrew}
                          </span>
                        )}
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                        {statusBadge.label}
                      </span>
                    </div>

                    <div className="font-semibold text-sm text-[#191815] dark:text-[#F3F1EB]">{wo.equipment_name}</div>
                    <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] line-clamp-1">{wo.problem_description}</p>

                    <div className="flex items-center justify-between pt-2 gap-2 flex-wrap">
                      <span className="text-xs text-[#85827A] dark:text-[#8C877E]">{wo.plant_section}</span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder(wo.id)}
                          className="px-2.5 py-1.5 rounded-lg border font-medium text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border-[#DFDDD5] dark:border-[#3A3731]"
                        >
                          <UserPlus className="w-3 h-3" />
                          Add Crew
                        </button>
                        {!isLead && (
                          <button
                            disabled={leavingId === wo.id}
                            onClick={(e) => handleLeaveCrew(wo, e)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <UserMinus className="w-3 h-3" />
                            {leavingId === wo.id ? 'Leaving...' : 'Leave Crew'}
                          </button>
                        )}
                        {['acknowledged', 'on_hold'].includes(wo.status) && (
                          <button
                            disabled={busyWoId === wo.id}
                            onClick={(e) => handleStartWork(wo.id, e)}
                            className="px-3 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-xs cursor-pointer whitespace-nowrap"
                          >
                            {busyWoId === wo.id
                              ? 'Starting...'
                              : wo.status === 'on_hold'
                                ? 'Resume Work'
                                : 'Start Work'}
                          </button>
                        )}
                        {wo.status === 'in_progress' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSubmitReport(wo);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#156B3E] hover:bg-[#115933] text-white font-medium text-xs cursor-pointer whitespace-nowrap"
                          >
                            Complete & Send Report
                          </button>
                        )}
                        {wo.status === 'revision_required' && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSubmitReport(wo);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs cursor-pointer whitespace-nowrap"
                          >
                            Revise & Resubmit
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Completed Jobs History */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824]">
          <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
            Completed & Submitted Jobs ({completed.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-5 py-3">Work Order</th>
                <th className="px-5 py-3">Equipment</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Labor Hours</th>
                <th className="px-5 py-3">Approval Status</th>
                <th className="px-5 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {completed.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                    No completed or submitted work orders yet.
                  </td>
                </tr>
              ) : (
                completed.map((wo) => {
                  const statusBadge = getStatusBadge(wo.status);
                  return (
                    <tr
                      key={wo.id}
                      onClick={() => onSelectWorkOrder(wo.id)}
                      className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5 font-mono font-medium text-[#B45309] dark:text-[#F5B041]">{wo.work_order_code}</td>
                      <td className="px-5 py-3.5 text-[#191815] dark:text-[#F3F1EB] font-medium">{wo.equipment_name}</td>
                      <td className="px-5 py-3.5 text-[#5C5A54] dark:text-[#B4AFA6]">{getMaintenanceTypeLabel(wo)}</td>
                      <td className="px-5 py-3.5 font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">{wo.labor_hours || 0} hrs</td>
                      <td className="px-5 py-3.5">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium text-[#191815] dark:text-[#F3F1EB]">View →</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
