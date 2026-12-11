import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  AlertTriangle,
  FileText,
  ShieldAlert,
  Clock,
  Save,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DailyActivityItem,
  IssueReport,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
} from '../types';
import { formatPHTDateTime } from '../utils/formatters';

type ContentTab = 'all' | 'maintenance_reports' | 'issue_reports';

const ISSUE_CATEGORIES: Array<{ value: IssueCategory; label: string }> = [
  { value: 'conflicting_instructions', label: 'Conflicting Instructions' },
  { value: 'assignment_error', label: 'Assignment Error' },
  { value: 'coordination_issue', label: 'Coordination Issue' },
  { value: 'safety_concern', label: 'Safety Concern' },
  { value: 'communication_gap', label: 'Communication Gap' },
  { value: 'other', label: 'Other' },
];

export const ContentManagementView: React.FC = () => {
  const { currentUser } = useAuth();

  const [activeType, setActiveType] = useState<ContentTab>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [reports, setReports] = useState<DailyActivityItem[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);

  // Inline editing states
  const [editingReportId, setEditingReportId] = useState<number | null>(null);
  const [reportDraft, setReportDraft] = useState({
    identified_problem: '',
    inspection_findings: '',
    root_cause: '',
    repair_procedures: '',
    final_result: '',
    follow_up_recommendations: '',
  });

  const [editingIssueId, setEditingIssueId] = useState<number | null>(null);
  const [issueDraft, setIssueDraft] = useState<{
    title: string;
    description: string;
    category: IssueCategory;
    severity: IssueSeverity;
  }>({
    title: '',
    description: '',
    category: 'other',
    severity: 'medium',
  });

  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [revisionNoteTarget, setRevisionNoteTarget] = useState<number | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const loadContent = async () => {
    setLoading(true);
    try {
      const [repRes, issRes] = await Promise.all([
        api.getDailyActivity().catch(() => ({ activities: [], summary: { totalRecords: 0, totalLaborHours: 0, completedCount: 0, pendingReviewCount: 0 } })),
        api.getIssueReports({ forRole: 'admin' }).catch(() => []),
      ]);
      setReports(repRes.activities || []);
      setIssues(issRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContent();
  }, []);

  const filteredReports = useMemo(() => {
    if (activeType === 'issue_reports') return [];
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter === 'pending' && r.work_order_status !== 'completed_pending_review') return false;
      if (statusFilter === 'approved' && !['approved', 'closed'].includes(r.work_order_status)) return false;
      if (statusFilter === 'needs_action' && r.work_order_status !== 'revision_required') return false;
      if (!q) return true;
      return (
        r.work_order_code.toLowerCase().includes(q) ||
        r.technician_name.toLowerCase().includes(q) ||
        (r.equipment_name || '').toLowerCase().includes(q) ||
        r.identified_problem.toLowerCase().includes(q) ||
        r.final_result.toLowerCase().includes(q)
      );
    });
  }, [reports, activeType, statusFilter, search]);

  const filteredIssues = useMemo(() => {
    if (activeType === 'maintenance_reports') return [];
    const q = search.trim().toLowerCase();
    return issues.filter((i) => {
      if (statusFilter === 'pending' && i.status !== 'open' && i.status !== 'under_review') return false;
      if (statusFilter === 'approved' && i.status !== 'resolved') return false;
      if (statusFilter === 'needs_action' && i.status !== 'dismissed') return false;
      if (!q) return true;
      return (
        i.report_code.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        (i.reporter_name || '').toLowerCase().includes(q)
      );
    });
  }, [issues, activeType, statusFilter, search]);

  const startEditReport = (r: DailyActivityItem) => {
    setEditingReportId(r.report_id);
    setReportDraft({
      identified_problem: r.identified_problem || '',
      inspection_findings: r.inspection_findings || '',
      root_cause: r.root_cause || '',
      repair_procedures: r.repair_procedures || '',
      final_result: r.final_result || '',
      follow_up_recommendations: r.follow_up_recommendations || '',
    });
  };

  const handleSaveReport = async (reportId: number) => {
    if (!currentUser) return;
    setBusyKey(`rep-save-${reportId}`);
    setFeedback(null);
    try {
      await api.updateMaintenanceReportContent(reportId, reportDraft, {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
      });
      setEditingReportId(null);
      await loadContent();
      setFeedback({ type: 'success', message: 'Updated maintenance report content.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save maintenance report.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewReport = async (workOrderId: number, action: 'approved' | 'revision_required', comments?: string) => {
    if (!currentUser) return;
    setBusyKey(`rep-rev-${workOrderId}`);
    setFeedback(null);
    try {
      await api.reviewReport(workOrderId, currentUser.id, action, comments);
      setRevisionNoteTarget(null);
      setRevisionNote('');
      await loadContent();
      setFeedback({
        type: 'success',
        message: action === 'approved' ? 'Maintenance report approved.' : 'Returned report for revision.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update report status.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteReport = async (reportId: number, workOrderId: number) => {
    if (!currentUser) return;
    setBusyKey(`rep-del-${reportId}`);
    setFeedback(null);
    try {
      await api.deleteMaintenanceReport(reportId, workOrderId, {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
      });
      setConfirmDeleteKey(null);
      await loadContent();
      setFeedback({ type: 'success', message: 'Deleted submitted maintenance report.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete maintenance report.' });
    } finally {
      setBusyKey(null);
    }
  };

  const startEditIssue = (issue: IssueReport) => {
    setEditingIssueId(issue.id);
    setIssueDraft({
      title: issue.title,
      description: issue.description,
      category: issue.category,
      severity: issue.severity,
    });
  };

  const handleSaveIssue = async (issueId: number) => {
    if (!currentUser) return;
    setBusyKey(`iss-save-${issueId}`);
    setFeedback(null);
    try {
      await api.updateIssueReportContent(issueId, issueDraft, {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
      });
      setEditingIssueId(null);
      await loadContent();
      setFeedback({ type: 'success', message: 'Updated issue report content.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update issue report.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateIssueStatus = async (issueId: number, status: IssueStatus) => {
    if (!currentUser) return;
    setBusyKey(`iss-st-${issueId}`);
    setFeedback(null);
    try {
      await api.updateIssueReportStatus(
        issueId,
        status,
        currentUser.id,
        status === 'resolved' ? 'Reviewed and approved by System Administrator.' : undefined
      );
      await loadContent();
      setFeedback({ type: 'success', message: `Marked issue report as ${status.replace(/_/g, ' ')}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update issue status.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteIssue = async (issueId: number) => {
    setBusyKey(`iss-del-${issueId}`);
    setFeedback(null);
    try {
      await api.deleteIssueReport(issueId);
      setConfirmDeleteKey(null);
      await loadContent();
      setFeedback({ type: 'success', message: 'Deleted issue report.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete issue report.' });
    } finally {
      setBusyKey(null);
    }
  };

  const pendingReportsCount = reports.filter((r) => r.work_order_status === 'completed_pending_review').length;
  const openIssuesCount = issues.filter((i) => i.status === 'open' || i.status === 'under_review').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Content Management
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Review, edit, approve, or delete user-submitted maintenance reports and employee issue reports.
          </p>
        </div>

        <button
          onClick={loadContent}
          className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Total Submissions</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {reports.length + issues.length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Pending Report Reviews</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309] dark:text-[#F5B041]">
            {pendingReportsCount}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Open Issue Submissions</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B42318] dark:text-[#FCA5A5]">
            {openIssuesCount}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Approved & Resolved</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#156B3E] dark:text-[#6EE7A8]">
            {reports.filter((r) => ['approved', 'closed'].includes(r.work_order_status)).length +
              issues.filter((i) => i.status === 'resolved').length}
          </div>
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
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-xs underline underline-offset-2 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-lg bg-[#F3F2EE] dark:bg-[#141311] border border-[#E6E4DD] dark:border-[#302E2A]">
          {[
            { id: 'all', label: `All Content (${reports.length + issues.length})` },
            { id: 'maintenance_reports', label: `Maintenance Reports (${reports.length})` },
            { id: 'issue_reports', label: `Issue Reports (${issues.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveType(tab.id as ContentTab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeType === tab.id
                  ? 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] shadow-[0_1px_2px_rgba(25,24,21,0.05)]'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-[#85827A] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, author, content..."
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review / Open</option>
            <option value="approved">Approved / Resolved</option>
            <option value="needs_action">Revision / Dismissed</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
          Loading submitted content...
        </div>
      ) : filteredReports.length === 0 && filteredIssues.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] text-center">
          <p className="text-sm font-medium text-[#191815] dark:text-[#F3F1EB]">No submitted content matches your filters.</p>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1">
            Submitted field maintenance reports and employee issue reports appear here for review and moderation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Maintenance Reports Moderation List */}
          {filteredReports.map((rep) => {
            const isEditing = editingReportId === rep.report_id;
            const deleteKey = `rep-${rep.report_id}`;
            const statusText = rep.work_order_status.replace(/_/g, ' ');
            const isPending = rep.work_order_status === 'completed_pending_review';
            const isApproved = ['approved', 'closed'].includes(rep.work_order_status);

            return (
              <article
                key={deleteKey}
                className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#EFECE6] dark:border-[#2A2824]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#F4F3EF] dark:bg-[#2A2825] text-[#5C5A54] dark:text-[#B4AFA6]">
                        <FileText className="w-3 h-3" /> Maintenance Report
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                        {rep.work_order_code}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md capitalize ${
                          isApproved
                            ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8]'
                            : isPending
                              ? 'bg-[#FEF5E7] dark:bg-[#332412] text-[#B45309] dark:text-[#F5B041]'
                              : 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]'
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1.5">
                      Submitted by <strong className="text-[#191815] dark:text-[#F3F1EB]">{rep.technician_name}</strong> ({rep.technician_employee_id}) · {formatPHTDateTime(rep.submitted_at)} · {rep.equipment_name}
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {!isEditing && isPending && (
                      <>
                        <button
                          onClick={() => handleReviewReport(rep.work_order_id, 'approved', 'Approved via Content Management')}
                          disabled={busyKey !== null}
                          className="px-3 py-1.5 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => {
                            setRevisionNoteTarget(revisionNoteTarget === rep.work_order_id ? null : rep.work_order_id);
                            setRevisionNote('');
                          }}
                          disabled={busyKey !== null}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#FEF5E7] dark:hover:bg-[#332412] text-[#B45309] dark:text-[#F5B041] border border-[#F5D6A7] dark:border-[#593D1B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Request Revision
                        </button>
                      </>
                    )}

                    {!isEditing && (
                      <button
                        onClick={() => startEditReport(rep)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                    )}

                    {confirmDeleteKey === deleteKey ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleDeleteReport(rep.report_id, rep.work_order_id)}
                          disabled={busyKey !== null}
                          className="px-2.5 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white text-xs font-medium cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteKey(deleteKey)}
                        className="p-1.5 rounded-lg text-[#85827A] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                        title="Delete submitted report"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Revision Comment Bar */}
                {revisionNoteTarget === rep.work_order_id && (
                  <div className="mt-3.5 p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      placeholder="Explain what needs to be revised before resubmitting..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB] focus:outline-none"
                    />
                    <button
                      onClick={() =>
                        handleReviewReport(
                          rep.work_order_id,
                          'revision_required',
                          revisionNote.trim() || 'Please revise and resubmit report details.'
                        )
                      }
                      disabled={busyKey !== null}
                      className="px-3 py-1.5 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      Send Revision Request
                    </button>
                  </div>
                )}

                {isEditing ? (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Identified Problem
                        </label>
                        <textarea
                          rows={2}
                          value={reportDraft.identified_problem}
                          onChange={(e) => setReportDraft({ ...reportDraft, identified_problem: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Root Cause
                        </label>
                        <textarea
                          rows={2}
                          value={reportDraft.root_cause}
                          onChange={(e) => setReportDraft({ ...reportDraft, root_cause: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Inspection Findings
                        </label>
                        <textarea
                          rows={2}
                          value={reportDraft.inspection_findings}
                          onChange={(e) => setReportDraft({ ...reportDraft, inspection_findings: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Repair Procedures
                        </label>
                        <textarea
                          rows={2}
                          value={reportDraft.repair_procedures}
                          onChange={(e) => setReportDraft({ ...reportDraft, repair_procedures: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Final Result
                        </label>
                        <input
                          type="text"
                          value={reportDraft.final_result}
                          onChange={(e) => setReportDraft({ ...reportDraft, final_result: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Follow-Up Recommendations
                        </label>
                        <input
                          type="text"
                          value={reportDraft.follow_up_recommendations}
                          onChange={(e) => setReportDraft({ ...reportDraft, follow_up_recommendations: e.target.value })}
                          placeholder="Optional follow-up maintenance notes"
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleSaveReport(rep.report_id)}
                        disabled={busyKey !== null}
                        className="px-3.5 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Save Changes
                      </button>
                      <button
                        onClick={() => setEditingReportId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3.5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mb-0.5">Identified Problem</div>
                      <p className="text-[#191815] dark:text-[#F3F1EB] leading-relaxed">{rep.identified_problem || '—'}</p>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mb-0.5">Root Cause & Repair</div>
                      <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
                        {rep.root_cause || '—'} {rep.repair_procedures ? `· ${rep.repair_procedures}` : ''}
                      </p>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mb-0.5">Final Result</div>
                      <p className="text-[#191815] dark:text-[#F3F1EB] font-medium leading-relaxed">{rep.final_result || '—'}</p>
                      {rep.follow_up_recommendations && (
                        <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
                          Follow-up: {rep.follow_up_recommendations}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {rep.attachments && rep.attachments.length > 0 && (
                  <div className="mt-3.5 pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#85827A] inline-flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5" /> {rep.attachments.length} attachment{rep.attachments.length > 1 ? 's' : ''}:
                    </span>
                    {rep.attachments.map((att) => (
                      <button
                        key={att.id}
                        onClick={() => setLightboxImage(att.file_data)}
                        className="w-10 h-10 rounded-lg overflow-hidden border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer"
                        title={att.file_name}
                      >
                        <img src={att.file_data} alt={att.file_name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}

          {/* Employee Issue Reports Moderation List */}
          {filteredIssues.map((issue) => {
            const isEditing = editingIssueId === issue.id;
            const deleteKey = `iss-${issue.id}`;
            const isOpen = issue.status === 'open' || issue.status === 'under_review';

            return (
              <article
                key={deleteKey}
                className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#EFECE6] dark:border-[#2A2824]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]">
                        <ShieldAlert className="w-3 h-3" /> Issue Report
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                        {issue.report_code}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#F4F3EF] dark:bg-[#2A2825] text-[#5C5A54] dark:text-[#B4AFA6] capitalize">
                        {issue.severity} · {issue.category.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md capitalize ${
                          issue.status === 'resolved'
                            ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8]'
                            : isOpen
                              ? 'bg-[#FEF5E7] dark:bg-[#332412] text-[#B45309] dark:text-[#F5B041]'
                              : 'bg-[#F4F3EF] dark:bg-[#2A2825] text-[#85827A]'
                        }`}
                      >
                        {issue.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1.5">
                      Submitted by <strong className="text-[#191815] dark:text-[#F3F1EB]">{issue.reporter_name || 'Employee'}</strong>
                      {issue.reported_user_name ? ` · Regarding ${issue.reported_user_name}` : ''} · {formatPHTDateTime(issue.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isEditing && isOpen && (
                      <>
                        <button
                          onClick={() => handleUpdateIssueStatus(issue.id, 'resolved')}
                          disabled={busyKey !== null}
                          className="px-3 py-1.5 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Resolve
                        </button>
                        <button
                          onClick={() => handleUpdateIssueStatus(issue.id, 'dismissed')}
                          disabled={busyKey !== null}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </>
                    )}

                    {!isEditing && (
                      <button
                        onClick={() => startEditIssue(issue)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                    )}

                    {confirmDeleteKey === deleteKey ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleDeleteIssue(issue.id)}
                          disabled={busyKey !== null}
                          className="px-2.5 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white text-xs font-medium cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteKey(deleteKey)}
                        className="p-1.5 rounded-lg text-[#85827A] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                        title="Delete issue report"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-1">
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Title
                        </label>
                        <input
                          type="text"
                          value={issueDraft.title}
                          onChange={(e) => setIssueDraft({ ...issueDraft, title: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Category
                        </label>
                        <select
                          value={issueDraft.category}
                          onChange={(e) => setIssueDraft({ ...issueDraft, category: e.target.value as IssueCategory })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        >
                          {ISSUE_CATEGORIES.map((c) => (
                            <option key={c.value} value={c.value}>{c.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                          Severity
                        </label>
                        <select
                          value={issueDraft.severity}
                          onChange={(e) => setIssueDraft({ ...issueDraft, severity: e.target.value as IssueSeverity })}
                          className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5A54] dark:text-[#B4AFA6] mb-1">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={issueDraft.description}
                        onChange={(e) => setIssueDraft({ ...issueDraft, description: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSaveIssue(issue.id)}
                        disabled={busyKey !== null}
                        className="px-3.5 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Save Changes
                      </button>
                      <button
                        onClick={() => setEditingIssueId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3.5">
                    <h3 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">{issue.title}</h3>
                    <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-1 leading-relaxed">
                      {issue.description}
                    </p>
                    {issue.attachments && issue.attachments.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {issue.attachments.map((att, idx) => (
                          <button
                            key={idx}
                            onClick={() => setLightboxImage(att.file_data)}
                            className="w-12 h-12 rounded-lg overflow-hidden border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer"
                            title={att.file_name}
                          >
                            <img src={att.file_data} alt={att.file_name} className="w-full h-full object-cover" />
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

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 p-1.5 rounded-full bg-white text-[#191815] shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={lightboxImage} alt="Submission evidence" className="max-h-[82vh] rounded-xl object-contain" />
          </div>
        </div>
      )}
    </div>
  );
};
