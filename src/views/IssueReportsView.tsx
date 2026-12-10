import React, { useState, useEffect, useMemo } from 'react';
import {
  Flag,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Send,
  Trash2,
  UserCheck,
  ShieldAlert,
  Wrench,
  Filter,
  MessageSquare,
  XCircle,
  Camera,
  Image as ImageIcon,
  X,
  ZoomIn,
  Download,
  Eye,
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
} from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatPHTDateTime } from '../utils/formatters';

interface IssueReportsViewProps {
  onSelectWorkOrder?: (woId: number) => void;
}

const CATEGORY_OPTIONS: Array<{ value: IssueCategory; label: string; hint: string }> = [
  { value: 'conflicting_instructions', label: 'Conflicting Instructions', hint: 'Contradictory directives between Site Engineers or Managers' },
  { value: 'assignment_error', label: 'Assignment Error', hint: 'Wrong equipment, duplicate dispatch, or mismatched skill/location' },
  { value: 'coordination_issue', label: 'Coordination Issue', hint: 'Scheduling overlap, unclear crew handoff, or dispatch bottleneck' },
  { value: 'safety_concern', label: 'Safety Concern', hint: 'Missing lockout/tagout clearance or unsafe field instruction' },
  { value: 'communication_gap', label: 'Communication Gap', hint: 'Missing specifications, uncommunicated priority changes, or delayed updates' },
  { value: 'other', label: 'Other Operational Issue', hint: 'Any other error or concern involving supervisors or dispatchers' },
];

const SEVERITY_OPTIONS: Array<{ value: IssueSeverity; label: string; badge: string }> = [
  { value: 'low', label: 'Low', badge: 'bg-slate-700/60 text-slate-300 border-slate-600' },
  { value: 'medium', label: 'Medium', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  { value: 'high', label: 'High', badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40' },
  { value: 'critical', label: 'Critical', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
];

const STATUS_META: Record<IssueStatus, { label: string; badge: string }> = {
  open: { label: 'Open', badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
  under_review: { label: 'Under Review', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  resolved: { label: 'Resolved', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  dismissed: { label: 'Dismissed', badge: 'bg-slate-700/50 text-slate-400 border-slate-600' },
};

const getCategoryLabel = (category: string): string => {
  return CATEGORY_OPTIONS.find((c) => c.value === category)?.label || category.replace(/_/g, ' ');
};

const getSeverityBadge = (severity: string): string => {
  return SEVERITY_OPTIONS.find((s) => s.value === severity)?.badge || SEVERITY_OPTIONS[1].badge;
};

export const IssueReportsView: React.FC<IssueReportsViewProps> = ({ onSelectWorkOrder }) => {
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

  // Admin / Manager filters & triage state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [activeReviewId, setActiveReviewId] = useState<number | null>(null);
  const [reviewStatus, setReviewStatus] = useState<IssueStatus>('under_review');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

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
  }, [currentUser?.id, currentUser?.role]);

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
      setFeedback({ type: 'error', message: 'Please select the Site Engineer or Manager involved in this issue.' });
      return;
    }
    if (!title.trim() || !description.trim()) {
      setFeedback({ type: 'error', message: 'Please provide both a short summary title and detailed description.' });
      return;
    }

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
        message: `Issue report ${created.report_code} submitted successfully. Administrators have been notified for review.`,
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

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${r.report_code} ${r.title} ${r.description} ${r.reporter_name || ''} ${r.reported_user_name || ''} ${r.work_order_code || ''}`.toLowerCase();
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
      {/* Header Banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${
            isEmployee
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
              : isSiteEngineer
                ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                : isManager
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
          }`}>
            <Flag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100">
              {isEmployee
                ? 'Report an Issue or Error'
                : isSiteEngineer
                  ? 'Site Engineer Issue Reports (Read-Only)'
                  : isManager
                    ? 'Site Engineer Coordination Issues'
                    : 'Employee Issue & Error Reports'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 max-w-2xl">
              {isEmployee
                ? 'Report conflicting instructions, assignment errors, coordination issues, or safety concerns involving Site Engineers or Operations Managers directly for review.'
                : isSiteEngineer
                  ? 'Strict read-only view of field worker reports involving Site Engineers. Status triage and resolution are handled independently by Operations Managers and System Administrators.'
                  : isManager
                    ? 'Monitor and resolve field worker reports involving Site Engineer dispatch or coordination. Reports targeting Managers are routed confidentially to System Administrators.'
                    : 'Review, triage, and resolve issues or errors reported by field employees involving Site Engineers and Operations Managers.'}
            </p>
          </div>
        </div>

        {isSiteEngineer && (
          <span className="px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 text-xs font-mono font-semibold inline-flex items-center gap-1.5 shrink-0 self-start md:self-center">
            <Eye className="w-3.5 h-3.5" /> Read-Only Access
          </span>
        )}
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
        }`}>
          <span>{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-[11px] font-mono opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip for Admin, Manager & Site Engineer */}
      {canBrowseQueue && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
          <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Open Reports</span>
            <span className="text-2xl font-bold text-rose-400 mt-1 block">{stats.open}</span>
            <span className="text-[10px] text-slate-500">Awaiting triage</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Under Review</span>
            <span className="text-2xl font-bold text-amber-400 mt-1 block">{stats.underReview}</span>
            <span className="text-[10px] text-slate-500">Active investigation</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">High / Critical Open</span>
            <span className="text-2xl font-bold text-orange-400 mt-1 block">{stats.highCritical}</span>
            <span className="text-[10px] text-slate-500">Priority escalations</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-850 border border-slate-800">
            <span className="text-[10px] text-slate-400 uppercase block">Resolved</span>
            <span className="text-2xl font-bold text-emerald-400 mt-1 block">{stats.resolved}</span>
            <span className="text-[10px] text-slate-500">Total reports: {stats.total}</span>
          </div>
        </div>
      )}

      {/* Employee Report Submission Form */}
      {isEmployee && (
        <form onSubmit={handleSubmitReport} className="p-5 rounded-2xl bg-slate-850 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" /> Submit New Issue / Error Report
            </h3>
            <span className="text-[10px] font-mono text-slate-400">
              Logged securely in Audit Trail
            </span>
          </div>

          {targetUsers.length === 0 && !loading && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
              No active Site Engineer or Manager accounts are currently registered. Once an Admin approves a Site Engineer or Manager account, they will appear here for selection.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Person Involved (Site Engineer / Manager) *
              </label>
              <select
                value={reportedUserId}
                onChange={(e) => setReportedUserId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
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
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Related Work Order (Optional)
              </label>
              <select
                value={workOrderId}
                onChange={(e) => setWorkOrderId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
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
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Issue Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                {CATEGORY_OPTIONS.find((c) => c.value === category)?.hint}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
                Severity Level *
              </label>
              <div className="grid grid-cols-4 gap-2">
                {SEVERITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSeverity(opt.value)}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      severity === opt.value
                        ? opt.badge + ' ring-1 ring-white/30'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Issue Summary / Subject *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              required
              placeholder="e.g., Conflicting lock-out instruction on Inverter INV-02 dispatch"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase text-slate-400 mb-1">
              Detailed Description of the Error or Coordination Issue *
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              required
              placeholder="Explain what happened, which instructions or assignments conflicted, and any operational or safety impact..."
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-rose-500 resize-y"
            />
          </div>

          {/* Picture / Evidence Upload */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 text-cyan-400" /> Attach Pictures / Evidence (Optional, up to 4)
              </label>
              <label
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  attachments.length >= 4
                    ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-300 cursor-pointer'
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {attachments.map((att, idx) => (
                  <div
                    key={`${att.file_name}-${idx}`}
                    className="relative group rounded-xl bg-slate-900 border border-slate-700 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name })}
                      className="block w-full h-24 bg-slate-950 cursor-zoom-in"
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
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-slate-950/85 hover:bg-rose-600 text-slate-200 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <div className="px-2 py-1 text-[10px] font-mono text-slate-400 truncate border-t border-slate-800">
                      {att.file_name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || targetUsers.length === 0}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Submitting Report...' : 'Submit Issue Report'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar (Admin, Manager & Site Engineer) */}
      {canBrowseQueue && (
        <div className="p-4 rounded-xl bg-slate-850 border border-slate-800 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search code, employee, Site Engineer, work order..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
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
              className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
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
              className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs"
            >
              <option value="all">All Categories</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Reports Feed */}
      <div className="p-5 rounded-2xl bg-slate-850 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2 tabular-nums">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            {isEmployee
              ? `My Submitted Issue Reports (${filteredReports.length})`
              : isSiteEngineer
                ? `Site Engineer Issue Reports Queue (${filteredReports.length})`
                : `Reported Issues Queue (${filteredReports.length})`}
          </h3>
          {canBrowseQueue && (searchTerm || statusFilter !== 'all' || severityFilter !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setSeverityFilter('all');
                setCategoryFilter('all');
              }}
              className="text-[11px] font-mono text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-10 text-center text-slate-400 text-xs">
            <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-amber-400" />
            Loading issue reports...
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-500 text-xs">
            {isEmployee
              ? 'You have not submitted any issue reports yet.'
              : isSiteEngineer && reports.length === 0
                ? 'No field worker issue reports involving Site Engineers have been filed.'
                : 'No issue reports match the selected filters.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((report) => {
              const statusMeta = STATUS_META[report.status] || STATUS_META.open;
              const isEditing = activeReviewId === report.id;
              const targetIsEngineer = report.reported_user_role === 'site_engineer';

              return (
                <div
                  key={report.id}
                  className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3 text-xs"
                >
                  {/* Top Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-amber-400">{report.report_code}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold border ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold border ${getSeverityBadge(report.severity)}`}>
                          {report.severity}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 border border-slate-700">
                          {getCategoryLabel(report.category)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-100">{report.title}</h4>
                    </div>

                    <div className="text-right font-mono text-[10px] text-slate-500">
                      <div>Submitted: {formatPHTDateTime(report.created_at)}</div>
                      {report.resolved_at && (
                        <div className="text-emerald-400 mt-0.5">
                          Updated: {formatPHTDateTime(report.resolved_at)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Metadata Strip: Reporter -> Reported Person + Optional Work Order */}
                  <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 text-[11px]">
                    <div>
                      <span className="text-slate-500">Reported By: </span>
                      <span className="text-slate-200 font-semibold">{report.reporter_name || 'Employee'}</span>
                      {report.reporter_employee_id && (
                        <span className="text-slate-500 font-mono ml-1">({report.reporter_employee_id})</span>
                      )}
                    </div>

                    <span className="text-slate-600">•</span>

                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500">Involves: </span>
                      <span className="text-slate-100 font-semibold">{report.reported_user_name || 'Supervisor'}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase font-bold ${
                        targetIsEngineer
                          ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}>
                        {getRoleLabel(report.reported_user_role)}
                      </span>
                    </div>

                    {report.work_order_id && report.work_order_code && (
                      <>
                        <span className="text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={() => onSelectWorkOrder && onSelectWorkOrder(report.work_order_id!)}
                          className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-mono cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" /> {report.work_order_code}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Description */}
                  <p className="text-slate-300 leading-relaxed whitespace-pre-line">
                    {report.description}
                  </p>

                  {/* Attached Evidence Photos */}
                  {report.attachments && report.attachments.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-mono uppercase text-cyan-400 font-bold flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" /> Attached Pictures ({report.attachments.length})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {report.attachments.map((att, idx) => (
                          <button
                            key={`${report.id}-img-${idx}`}
                            type="button"
                            onClick={() => setPreviewImage({ src: att.file_data, name: att.file_name })}
                            className="group relative rounded-lg overflow-hidden border border-slate-700/80 bg-slate-950 h-24 flex items-center justify-center cursor-zoom-in"
                          >
                            <img
                              src={att.file_data}
                              alt={att.file_name}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/45 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700 text-slate-100 text-[10px] font-mono inline-flex items-center gap-1">
                                <ZoomIn className="w-3 h-3 text-cyan-400" /> View
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Resolution Notes Display */}
                  {report.resolution_notes && !isEditing && (
                    <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-emerald-400 font-bold">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Resolution / Review Notes {report.resolved_by_name ? `— by ${report.resolved_by_name}` : ''}
                      </div>
                      <p className="text-slate-200 text-xs">{report.resolution_notes}</p>
                    </div>
                  )}

                  {/* Admin / Manager Triage Actions */}
                  {(isAdmin || isManager) && (
                    <div className="pt-2 border-t border-slate-800/80">
                      {isEditing ? (
                        <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-700 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                                Update Status
                              </label>
                              <select
                                value={reviewStatus}
                                onChange={(e) => setReviewStatus(e.target.value as IssueStatus)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                              >
                                <option value="open">Open</option>
                                <option value="under_review">Under Review</option>
                                <option value="resolved">Resolved</option>
                                <option value="dismissed">Dismissed</option>
                              </select>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                                Resolution / Action Notes
                              </label>
                              <input
                                type="text"
                                value={resolutionNotes}
                                onChange={(e) => setResolutionNotes(e.target.value)}
                                placeholder="Document corrective action, clarification given, or outcome..."
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveReviewId(null)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === report.id}
                              onClick={() => handleSaveReview(report.id)}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {updatingId === report.id ? 'Saving...' : 'Save Review'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenReview(report)}
                              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Update Status / Add Resolution
                            </button>
                          </div>

                          {isAdmin && (
                            confirmDeleteId === report.id ? (
                              <div className="inline-flex items-center gap-1.5 bg-rose-950/60 border border-rose-500/40 rounded-lg px-2.5 py-1">
                                <span className="text-rose-200 font-mono text-[11px]">Delete report?</span>
                                <button
                                  type="button"
                                  disabled={updatingId === report.id}
                                  onClick={() => handleDeleteReport(report.id)}
                                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(report.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Picture Preview Lightbox */}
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
              <div className="flex items-center gap-2 text-xs font-mono min-w-0">
                <ImageIcon className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-slate-200 truncate">{previewImage.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={previewImage.src}
                alt={previewImage.name}
                className="max-w-full max-h-[72vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
