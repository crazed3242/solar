import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  Search,
  Send,
  Trash2,
  UserCheck,
  Wrench,
  Filter,
  MessageSquare,
  Camera,
  Image as ImageIcon,
  X,
  ZoomIn,
  Download,
} from 'lucide-react';
import {
  IssueReport,
  IssueAttachment,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  User,
  WorkOrder,
  isAdminRole,
  isManagerRole,
  isSiteEngineerRole,
  isEmployeeRole,
  getRoleLabel,
  ISSUE_CATEGORY_OPTIONS,
  getIssueCategoryLabel,
} from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatPHTDateTime } from '../utils/formatters';
import { CreateWorkOrderModal } from '../components/CreateWorkOrderModal';

interface IssueReportsViewProps {
  onSelectWorkOrder?: (woId: number) => void;
  onWorkOrderCreated?: () => void;
  refreshKey?: number;
}

const SEVERITY_OPTIONS: Array<{ value: IssueSeverity; label: string; badge: string }> = [
  { value: 'low', label: 'Low', badge: 'bg-[#F4F3EF] dark:bg-[#282623] text-[#57544D] dark:text-[#C7C3BA] border-[#E2E0D8] dark:border-[#36342F]' },
  { value: 'medium', label: 'Medium', badge: 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]' },
  { value: 'high', label: 'High', badge: 'bg-[#FFF4EB] dark:bg-[#2E1A11] text-[#9A3412] dark:text-[#FDBA8C] border-[#F8D0B3] dark:border-[#522D1C]' },
  { value: 'critical', label: 'Critical', badge: 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]' },
];

const STATUS_META: Record<IssueStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]' },
  under_review: { label: 'Under Review', badge: 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]' },
  resolved: { label: 'Resolved', badge: 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]' },
  dismissed: { label: 'Dismissed', badge: 'bg-[#F3F2EE] dark:bg-[#191815] text-[#716E67] dark:text-[#9E9990] border-[#E0DED6] dark:border-[#383631]' },
};

const getSeverityBadge = (severity: string): string => {
  return SEVERITY_OPTIONS.find((s) => s.value === severity)?.badge || SEVERITY_OPTIONS[1].badge;
};

export const IssueReportsView: React.FC<IssueReportsViewProps> = ({
  onSelectWorkOrder,
  onWorkOrderCreated,
  refreshKey = 0,
}) => {
  const { currentUser } = useAuth();
  const isAdmin = isAdminRole(currentUser?.role);
  const isManager = isManagerRole(currentUser?.role);
  const isSiteEngineer = isSiteEngineerRole(currentUser?.role);
  const isEmployee = isEmployeeRole(currentUser?.role);
  const canBrowseQueue = isAdmin || isManager || isSiteEngineer;

  const [reports, setReports] = useState<IssueReport[]>([]);
  const [targetUsers, setTargetUsers] = useState<User[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Employee submission form state
  const [reportedUserId, setReportedUserId] = useState<string>('');
  const [workOrderId, setWorkOrderId] = useState<string>('');
  const [category, setCategory] = useState<IssueCategory>('conflicting_instructions');
  const [severity, setSeverity] = useState<IssueSeverity>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<IssueAttachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);

  // Manager / Site Engineer triage & work order dispatch state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [activeReviewId, setActiveReviewId] = useState<number | null>(null);
  const [reviewStatus, setReviewStatus] = useState<IssueStatus>('under_review');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [assigningIssue, setAssigningIssue] = useState<IssueReport | null>(null);

  const loadData = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const reportFilters = isEmployee
        ? { reporterId: currentUser.id }
        : isManager
          ? { forRole: 'manager' }
          : isSiteEngineer
            ? { forRole: 'site_engineer' }
            : undefined;

      const [fetchedReports, allUsers, allWos] = await Promise.all([
        api.getIssueReports(reportFilters).catch(() => []),
        isEmployee ? api.getUsers().catch(() => []) : Promise.resolve([]),
        isEmployee ? api.getWorkOrders().catch(() => []) : Promise.resolve([]),
      ]);

      setReports(fetchedReports);
      if (isEmployee) {
        const eligibleTargets = allUsers.filter(
          (u) => u.status === 'active' && (u.role === 'site_engineer' || u.role === 'manager')
        );
        setTargetUsers(eligibleTargets);
        setWorkOrders(allWos.slice(0, 50));
      }
    } catch (err) {
      console.error('Failed to load issue reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser?.id, currentUser?.role, refreshKey]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const remainingSlots = 4 - attachments.length;
    if (remainingSlots <= 0) {
      setFeedback({ type: 'error', message: 'You can attach up to 4 pictures per issue report.' });
      e.target.value = '';
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    for (const file of filesToProcess) {
      if (!allowedMimeTypes.includes(file.type)) {
        setFeedback({ type: 'error', message: `"${file.name}" is not a supported image. Use JPG, PNG, WEBP, or GIF.` });
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        setFeedback({ type: 'error', message: `"${file.name}" exceeds the 4MB per-photo limit.` });
        continue;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(result)) return;
        setAttachments((prev) => {
          if (prev.length >= 4) return prev;
          return [
            ...prev,
            {
              file_name: file.name,
              file_type: file.type,
              file_data: result,
              file_size: file.size,
            },
          ];
        });
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleRemovePhoto = (index: number) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !isEmployee) return;
    setFeedback(null);

    if (!reportedUserId) {
      setFeedback({ type: 'error', message: 'Please select the Site Engineer or Manager to submit this report to.' });
      return;
    }
    if (!title.trim() || !description.trim()) {
      setFeedback({ type: 'error', message: 'Please provide both a short summary title and detailed description.' });
      return;
    }

    const selectedRecipient = targetUsers.find((u) => String(u.id) === String(reportedUserId));

    setSubmitting(true);
    try {
      const created = await api.createIssueReport({
        reporter_id: currentUser.id,
        reported_user_id: Number(reportedUserId),
        work_order_id: workOrderId ? Number(workOrderId) : null,
        category,
        severity,
        title: title.trim(),
        description: description.trim(),
        attachments,
      });
      setTitle('');
      setDescription('');
      setAttachments([]);
      setWorkOrderId('');
      setReportedUserId('');
      setCategory('conflicting_instructions');
      setSeverity('medium');
      setFeedback({
        type: 'success',
        message: `Issue report ${created.report_code} submitted successfully to ${
          selectedRecipient ? `${selectedRecipient.full_name} (${getRoleLabel(selectedRecipient.role)})` : 'the selected supervisor'
        }.`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to submit issue report' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReview = (report: IssueReport) => {
    setActiveReviewId(report.id);
    setReviewStatus(report.status === 'open' ? 'under_review' : report.status);
    setResolutionNotes(report.resolution_notes || '');
  };

  const handleSaveReview = async (reportId: number) => {
    if (!currentUser) return;
    setUpdatingId(reportId);
    setFeedback(null);
    try {
      await api.updateIssueReportStatus(reportId, reviewStatus, currentUser.id, resolutionNotes.trim() || undefined);
      setActiveReviewId(null);
      setFeedback({ type: 'success', message: 'Issue report status and resolution notes updated.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update report status' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteReport = async (reportId: number) => {
    setUpdatingId(reportId);
    setFeedback(null);
    try {
      await api.deleteIssueReport(reportId);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: 'Issue report permanently deleted.' });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete issue report' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleWorkOrderAssignedFromIssue = async (created?: { id: number; work_order_code: string }) => {
    const issue = assigningIssue;
    setAssigningIssue(null);
    if (!issue || !currentUser || !created) {
      await loadData();
      onWorkOrderCreated?.();
      return;
    }

    try {
      const nextStatus: IssueStatus = issue.status === 'open' ? 'under_review' : issue.status;
      const notePrefix = `Work Order ${created.work_order_code} created and assigned.`;
      const combinedNotes = issue.resolution_notes
        ? `${issue.resolution_notes}\n${notePrefix}`
        : notePrefix;
      await api.updateIssueReportStatus(issue.id, nextStatus, currentUser.id, combinedNotes, created.id);
      setFeedback({
        type: 'success',
        message: `Assigned Work Order ${created.work_order_code} for issue ${issue.report_code}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'success',
        message: `Work Order ${created.work_order_code} created, though linking status note failed: ${err?.message || ''}`.trim(),
      });
    } finally {
      await loadData();
      onWorkOrderCreated?.();
    }
  };

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${r.report_code} ${r.title} ${r.description} ${getIssueCategoryLabel(r.category)} ${r.reporter_name || ''} ${r.reported_user_name || ''} ${r.work_order_code || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, severityFilter, categoryFilter, searchTerm]);

  const stats = useMemo(() => {
    return {
      total: reports.length,
      open: reports.filter((r) => r.status === 'open').length,
      underReview: reports.filter((r) => r.status === 'under_review').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
      highCritical: reports.filter((r) => ['high', 'critical'].includes(r.severity) && !['resolved', 'dismissed'].includes(r.status)).length,
    };
  }, [reports]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            {isEmployee
              ? 'Report a Plant / Field Issue'
              : isSiteEngineer
                ? 'Field Issue Reports'
                : isManager
                  ? 'Field Issue Reports'
                  : 'Plant Issue Reports'}
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1 max-w-2xl">
            {isEmployee
              ? 'Report solar panel problems, signal or telemetry faults, inverter issues, or safety hazards to a Site Engineer or Operations Manager so a maintenance work order can be assigned.'
              : isSiteEngineer
                ? 'Review solar plant and signal issues reported by utilities and dispatch maintenance work orders directly.'
                : isManager
                  ? 'Review solar plant and signal issues reported by utilities to Operations Managers and Site Engineers, and assign maintenance work orders.'
                  : 'Review and manage solar plant field issues reported by utilities to Site Engineers and Operations Managers.'}
          </p>
        </div>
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
          <button
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {canBrowseQueue && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
            <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Open Reports</span>
            <span className="font-serif text-3xl font-semibold text-[#B42318] dark:text-[#FCA5A5] mt-1.5 block">{stats.open}</span>
            <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Awaiting triage</span>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
            <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Under Review</span>
            <span className="font-serif text-3xl font-semibold text-[#9A4E0B] dark:text-[#F6B966] mt-1.5 block">{stats.underReview}</span>
            <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Active investigation</span>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
            <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">High / Critical Open</span>
            <span className="font-serif text-3xl font-semibold text-[#9A3412] dark:text-[#FDBA8C] mt-1.5 block">{stats.highCritical}</span>
            <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Priority escalations</span>
          </div>
          <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
            <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Resolved</span>
            <span className="font-serif text-3xl font-semibold text-[#156B3E] dark:text-[#6EE7A8] mt-1.5 block">{stats.resolved}</span>
            <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Total reports: {stats.total}</span>
          </div>
        </div>
      )}

      {/* Employee Report Submission Form */}
      {isEmployee && (
        <form onSubmit={handleSubmitReport} className="p-6 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-[#EFECE6] dark:border-[#2A2824]">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Submit New Issue Report
            </h2>
            <span className="text-xs text-[#85827A] dark:text-[#8C877E]">Logged securely in Audit Trail</span>
          </div>

          {targetUsers.length === 0 && !loading && (
            <div className="p-3.5 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] text-[#9A4E0B] dark:text-[#F6B966] text-xs">
              No active Site Engineer or Manager accounts are currently registered. Once an Admin approves a Site Engineer or Manager account, they will appear here for selection.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
                Report To (Site Engineer / Manager) *
              </label>
              <select
                value={reportedUserId}
                onChange={(e) => setReportedUserId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              >
                <option value="">-- Select Site Engineer or Manager --</option>
                {targetUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} — {getRoleLabel(u.role)} ({u.employee_id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
                Related Work Order (Optional)
              </label>
              <select
                value={workOrderId}
                onChange={(e) => setWorkOrderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              >
                <option value="">-- Not tied to a specific work order --</option>
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.work_order_code} — {wo.equipment_name || 'Equipment'} ({wo.plant_section})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
                Issue Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              >
                {ISSUE_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
                {ISSUE_CATEGORY_OPTIONS.find((c) => c.value === category)?.hint}
              </p>
            </div>

            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
                Severity Level *
              </label>
              <div className="grid grid-cols-4 gap-2">
                {SEVERITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSeverity(opt.value)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      severity === opt.value
                        ? opt.badge + ' ring-1 ring-[#191815]/20 dark:ring-[#F3F1EB]/25 font-semibold'
                        : 'bg-white dark:bg-[#22211E] border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="text-xs">
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
              Issue Summary / Affected Solar Asset *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              required
              placeholder="e.g., Signal lost on Inverter INV-02 / String 4 solar panel output drop"
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <div className="text-xs">
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">
              Problem Details & Plant Location *
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              required
              placeholder="Describe the signal fault, solar panel damage, inverter alarm, exact block/string location, and any safety concerns..."
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] resize-y"
            />
          </div>

          {/* Picture / Evidence Upload */}
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-[#5C5A54] dark:text-[#B4AFA6] font-medium flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" /> Attach Pictures / Evidence (Optional, up to 4)
              </label>
              <label
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  attachments.length >= 4
                    ? 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#E6E4DD] dark:border-[#302E2A] text-[#9B978F] dark:text-[#78746C] cursor-not-allowed'
                    : 'bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] cursor-pointer'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {attachments.length >= 4 ? 'Max 4 Photos Reached' : 'Add Picture'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  disabled={attachments.length >= 4}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            {attachments.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {attachments.map((att, idx) => (
                  <div
                    key={`${att.file_name}-${idx}`}
                    className="relative group rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name })}
                      className="block w-full h-24 bg-[#191815] cursor-zoom-in"
                    >
                      <img
                        src={att.file_data}
                        alt={att.file_name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      title="Remove picture"
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#191815]/80 dark:bg-black/85 hover:bg-[#B42318] text-white transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="px-2 py-1 text-[11px] font-mono text-[#5C5A54] dark:text-[#B4AFA6] truncate border-t border-[#EFECE6] dark:border-[#2A2824]">
                      {att.file_name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-[#EFECE6] dark:border-[#2A2824]">
            <button
              type="submit"
              disabled={submitting || targetUsers.length === 0}
              className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Submitting Report...' : 'Submit Issue Report'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      {canBrowseQueue && (
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search code, utility worker, recipient, work order..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] hidden sm:block" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="under_review">Under Review</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Categories</option>
              {ISSUE_CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Reports Feed */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums">
            {isEmployee
              ? `My Submitted Issue Reports (${filteredReports.length})`
              : isSiteEngineer
                ? `Site Engineer Issue Reports (${filteredReports.length})`
                : `Reported Issues Queue (${filteredReports.length})`}
          </h2>
          {canBrowseQueue && (searchTerm || statusFilter !== 'all' || severityFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setSeverityFilter('all');
                setCategoryFilter('all');
              }}
              className="text-xs font-medium text-[#B45309] dark:text-[#F5B041] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-12 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
            Loading issue reports...
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="p-12 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            {isEmployee
              ? 'You have not submitted any issue reports yet.'
              : isSiteEngineer && reports.length === 0
                ? 'No utility issue reports have been submitted to Site Engineers yet.'
                : isManager && reports.length === 0
                  ? 'No utility issue reports have been submitted yet.'
                  : 'No issue reports match the selected filters.'}
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
            {filteredReports.map((report) => {
              const statusMeta = STATUS_META[report.status] || STATUS_META.open;
              const isEditing = activeReviewId === report.id;
              const targetIsEngineer = report.reported_user_role === 'site_engineer';

              return (
                <article key={report.id} className="p-6 space-y-4 text-xs">
                  {/* Top Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#B45309] dark:text-[#F5B041]">{report.report_code}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${getSeverityBadge(report.severity)}`}>
                          {report.severity}
                        </span>
                        <span className="text-[#85827A] dark:text-[#8C877E]">·</span>
                        <span className="text-[#5C5A54] dark:text-[#B4AFA6] font-medium">
                          {getIssueCategoryLabel(report.category)}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#191815] dark:text-[#F3F1EB]">{report.title}</h3>
                    </div>

                    <div className="text-right font-mono tabular-nums text-[11px] text-[#85827A] dark:text-[#8C877E]">
                      <div>Submitted: {formatPHTDateTime(report.created_at)}</div>
                      {report.resolved_at && (
                        <div className="text-[#156B3E] dark:text-[#6EE7A8] mt-0.5">
                          Updated: {formatPHTDateTime(report.resolved_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Metadata Strip */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] text-xs">
                    <div>
                      <span className="text-[#85827A] dark:text-[#8C877E]">Reported by: </span>
                      <span className="text-[#191815] dark:text-[#F3F1EB] font-medium">{report.reporter_name || 'Employee'}</span>
                      {report.reporter_employee_id && (
                        <span className="text-[#85827A] dark:text-[#8C877E] font-mono ml-1">({report.reporter_employee_id})</span>
                      )}
                    </div>

                    <span className="text-[#DFDDD5] dark:text-[#3A3731]">|</span>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[#85827A] dark:text-[#8C877E]">Reported to: </span>
                      <span className="text-[#191815] dark:text-[#F3F1EB] font-medium">{report.reported_user_name || 'Supervisor'}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${
                          targetIsEngineer
                            ? 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD]'
                            : 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8]'
                        }`}
                      >
                        {getRoleLabel(report.reported_user_role)}
                      </span>
                    </div>

                    {report.work_order_id && report.work_order_code && (
                      <>
                        <span className="text-[#DFDDD5] dark:text-[#3A3731]">|</span>
                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder && onSelectWorkOrder(report.work_order_id!)}
                          className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B041] hover:underline font-mono font-medium cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" /> {report.work_order_code}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-sm text-[#191815] dark:text-[#F3F1EB] leading-relaxed whitespace-pre-line">
                    {report.description}
                  </p>

                  {/* Attached Evidence Photos */}
                  {report.attachments && report.attachments.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" /> Attached pictures ({report.attachments.length})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {report.attachments.map((att, idx) => (
                          <button
                            key={`${report.id}-img-${idx}`}
                            type="button"
                            onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name })}
                            className="group relative rounded-xl overflow-hidden border border-[#DFDDD5] dark:border-[#3A3731] bg-[#191815] h-24 flex items-center justify-center cursor-zoom-in"
                          >
                            <img
                              src={att.file_data}
                              alt={att.file_name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-[#191815]/0 group-hover:bg-[#191815]/45 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-md bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] text-[11px] font-medium inline-flex items-center gap-1">
                                <ZoomIn className="w-3 h-3" /> View
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Resolution Notes */}
                  {report.resolution_notes && !isEditing && (
                    <div className="p-3.5 rounded-xl bg-[#EEF8F2] dark:bg-[#13291D] border border-[#C5E8D4] dark:border-[#1F4A33] space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#156B3E] dark:text-[#6EE7A8]">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Resolution notes {report.resolved_by_name ? `— ${report.resolved_by_name}` : ''}
                      </div>
                      <p className="text-[#191815] dark:text-[#F3F1EB] text-xs leading-relaxed">{report.resolution_notes}</p>
                    </div>
                  )}

                  {/* Admin / Manager / Site Engineer Triage Actions */}
                  {(isAdmin || isManager || isSiteEngineer) && (
                    <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824]">
                      {isEditing ? (
                        <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#E6E4DD] dark:border-[#302E2A] space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                                Update Status
                              </label>
                              <select
                                value={reviewStatus}
                                onChange={(e) => setReviewStatus(e.target.value as IssueStatus)}
                                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs"
                              >
                                <option value="open">Open</option>
                                <option value="under_review">Under Review</option>
                                <option value="resolved">Resolved</option>
                                <option value="dismissed">Dismissed</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                                Resolution / Action Notes
                              </label>
                              <input
                                type="text"
                                value={resolutionNotes}
                                onChange={(e) => setResolutionNotes(e.target.value)}
                                placeholder="Document corrective action, clarification given, or outcome..."
                                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveReviewId(null)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === report.id}
                              onClick={() => handleSaveReview(report.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {updatingId === report.id ? 'Saving...' : 'Save Review'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {(isManager || isSiteEngineer) && !report.work_order_id && (
                              <button
                                type="button"
                                onClick={() => setAssigningIssue(report)}
                                className="px-3.5 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <Wrench className="w-3.5 h-3.5" /> Assign Work Order
                              </button>
                            )}
                            {report.work_order_id && report.work_order_code && (
                              <button
                                type="button"
                                onClick={() => onSelectWorkOrder && onSelectWorkOrder(report.work_order_id!)}
                                className="px-3 py-1.5 rounded-lg bg-[#FEF7EC] dark:bg-[#2B1F11] hover:bg-[#FDECD2] dark:hover:bg-[#3A2916] border border-[#F4D9B0] dark:border-[#4D3418] text-[#9A4E0B] dark:text-[#F6B966] font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <Wrench className="w-3.5 h-3.5" /> View Assigned Work Order ({report.work_order_code})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenReview(report)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5 text-[#5C5A54] dark:text-[#B4AFA6]" /> Update Status / Add Resolution
                            </button>
                          </div>

                          {isAdmin &&
                            (confirmDeleteId === report.id ? (
                              <div className="inline-flex items-center gap-1.5 bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] rounded-lg px-2.5 py-1">
                                <span className="text-[#B42318] dark:text-[#FCA5A5] font-medium text-xs">Delete report?</span>
                                <button
                                  type="button"
                                  disabled={updatingId === report.id}
                                  onClick={() => handleDeleteReport(report.id)}
                                  className="px-2 py-0.5 rounded bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(report.id)}
                                className="px-2.5 py-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] text-xs flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Fullscreen Picture Preview Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-[60] bg-[#191815]/80 dark:bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <ImageIcon className="w-4 h-4 text-[#85827A] dark:text-[#8C877E] shrink-0" />
                <span className="text-[#191815] dark:text-[#F3F1EB] font-medium truncate">{previewImage.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewImage.src}
                  download={previewImage.name}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 border border-[#DFDDD5] dark:border-[#3A3731]"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImage(null)}
                  className="p-1.5 rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#191815] flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={previewImage.src}
                alt={previewImage.name}
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
      {assigningIssue && (
        <CreateWorkOrderModal
          initialProblemDescription={`[${assigningIssue.report_code}] ${assigningIssue.title}\n\n${assigningIssue.description}`}
          initialPriority={assigningIssue.severity}
          sourceIssueReport={{
            id: assigningIssue.id,
            report_code: assigningIssue.report_code,
            title: assigningIssue.title,
          }}
          onClose={() => setAssigningIssue(null)}
          onSuccess={handleWorkOrderAssignedFromIssue}
        />
      )}
    </div>
  );
};
