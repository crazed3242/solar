import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Lock,
  UserX,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Clock,
  Settings,
  Eye,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AuditLogItem, IssueReport, User, SystemConfig } from '../types';
import { formatPHTDateTime } from '../utils/formatters';

interface SecurityViewProps {
  onNavigate?: (tab: string) => void;
}

export const SecurityView: React.FC<SecurityViewProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [confirmClearSec, setConfirmClearSec] = useState(false);
  const [confirmDeleteIssueId, setConfirmDeleteIssueId] = useState<number | null>(null);

  const loadSecurityData = async () => {
    setLoading(true);
    try {
      const [lRes, iRes, uRes, cRes] = await Promise.all([
        api.getAuditLogs({ limit: 200 }).catch(() => []),
        api.getIssueReports({ forRole: 'admin' }).catch(() => []),
        api.getUsers().catch(() => []),
        api.getSystemConfig().catch(() => null),
      ]);
      setLogs(lRes);
      setIssues(iRes);
      setUsers(uRes);
      setConfig(cRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSecurityData();
  }, []);

  const threshold = config?.failed_login_alert_threshold ?? 3;

  const securityEvents = useMemo(() => {
    return logs.filter(
      (l) =>
        l.action === 'FAILED_LOGIN' ||
        l.action === 'UNAUTHORIZED_ACCESS' ||
        l.entity_type === 'security' ||
        l.action.startsWith('DELETE_')
    );
  }, [logs]);

  const failedLogins = useMemo(
    () => logs.filter((l) => l.action === 'FAILED_LOGIN'),
    [logs]
  );

  const unauthorizedEvents = useMemo(
    () => logs.filter((l) => l.action === 'UNAUTHORIZED_ACCESS'),
    [logs]
  );

  // Group failed logins by user_email/identifier to flag brute-force or suspicious patterns
  const suspiciousIdentifiers = useMemo(() => {
    const map = new Map<
      string,
      {
        identifier: string;
        attempts: number;
        lastSeen: string;
        linkedUser?: User;
      }
    >();

    for (const ev of [...failedLogins, ...unauthorizedEvents]) {
      const key = (ev.user_email || 'unknown').toLowerCase();
      const existing = map.get(key);
      const linked = users.find(
        (u) =>
          u.email.toLowerCase() === key ||
          u.employee_id.toLowerCase() === key ||
          (ev.user_id && u.id === ev.user_id)
      );
      if (existing) {
        existing.attempts += 1;
        if (!existing.linkedUser && linked) existing.linkedUser = linked;
      } else {
        map.set(key, {
          identifier: ev.user_email || 'unknown',
          attempts: 1,
          lastSeen: ev.created_at,
          linkedUser: linked,
        });
      }
    }

    return Array.from(map.values())
      .filter((entry) => entry.attempts >= threshold || (entry.linkedUser && entry.linkedUser.status !== 'active'))
      .sort((a, b) => b.attempts - a.attempts);
  }, [failedLogins, unauthorizedEvents, users, threshold]);

  const openReportedContent = useMemo(() => {
    return issues.filter((i) => {
      if (severityFilter !== 'all' && i.severity !== severityFilter) return false;
      return true;
    });
  }, [issues, severityFilter]);

  const handleDeactivateUser = async (user: User) => {
    if (user.role === 'admin') {
      setFeedback({ type: 'error', message: 'System Administrator accounts cannot be locked out from here.' });
      return;
    }
    setBusyKey(`lock-${user.id}`);
    setFeedback(null);
    try {
      await api.updateUserStatus(user.id, 'deactivated');
      await loadSecurityData();
      setFeedback({
        type: 'success',
        message: `Deactivated account for ${user.full_name} (${user.email}) to block further access.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to deactivate account.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleResolveIssue = async (issueId: number, status: 'under_review' | 'resolved' | 'dismissed') => {
    if (!currentUser) return;
    setBusyKey(`iss-${issueId}`);
    setFeedback(null);
    try {
      await api.updateIssueReportStatus(
        issueId,
        status,
        currentUser.id,
        status === 'resolved'
          ? 'Reviewed and resolved via Admin Security Center.'
          : status === 'dismissed'
            ? 'Dismissed after security review.'
            : 'Under security investigation.'
      );
      await loadSecurityData();
      setFeedback({ type: 'success', message: `Reported content status updated to ${status.replace(/_/g, ' ')}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update reported content.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteIssue = async (issueId: number) => {
    setBusyKey(`del-iss-${issueId}`);
    setFeedback(null);
    try {
      await api.deleteIssueReport(issueId);
      setConfirmDeleteIssueId(null);
      await loadSecurityData();
      setFeedback({ type: 'success', message: 'Removed reported content record.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete reported content.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearSecurityAlerts = async () => {
    setBusyKey('clear-sec');
    setFeedback(null);
    try {
      await Promise.all([
        api.clearAuditLogs('FAILED_LOGIN'),
        api.clearAuditLogs('UNAUTHORIZED_ACCESS'),
      ]);
      setConfirmClearSec(false);
      await loadSecurityData();
      setFeedback({ type: 'success', message: 'Cleared acknowledged failed-login and unauthorized-access alerts.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to clear security events.' });
    } finally {
      setBusyKey(null);
    }
  };

  const parseReason = (details?: string): string => {
    if (!details) return '—';
    try {
      const obj = JSON.parse(details);
      return obj.reason || obj.identifier || details;
    } catch {
      return details;
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
        Scanning security logs and reported content...
      </div>
    );
  }

  const unresolvedIssuesCount = issues.filter((i) => i.status === 'open' || i.status === 'under_review').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Security & Access Protection
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Manage reported content, monitor suspicious login patterns, and respond to unauthorized access attempts.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              onClick={() => onNavigate('system_management')}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" /> Threshold ({threshold})
            </button>
          )}
          <button
            onClick={loadSecurityData}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Security KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Failed Login Attempts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {failedLogins.length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Unauthorized Access Blocks</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B42318] dark:text-[#FCA5A5]">
            {unauthorizedEvents.length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Flagged Suspicious Accounts</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309] dark:text-[#F5B041]">
            {suspiciousIdentifiers.length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="text-xs text-[#85827A] dark:text-[#8C877E]">Open Reported Content</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {unresolvedIssuesCount}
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

      {/* Active Policy Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div className="inline-flex items-center gap-2 text-[#156B3E] dark:text-[#6EE7A8] font-medium">
            <ShieldCheck className="w-4 h-4" />
            Admin-Only Account Provisioning Active
          </div>
          <div className="inline-flex items-center gap-2 text-[#5C5A54] dark:text-[#B4AFA6]">
            <Lock className="w-3.5 h-3.5 text-[#85827A]" />
            Bcrypt Password Verification Enforced
          </div>
          <div className="text-[#5C5A54] dark:text-[#B4AFA6] font-mono tabular-nums">
            Alert Threshold: {threshold} failed attempt{threshold > 1 ? 's' : ''}
          </div>
        </div>
      </div>

      {/* Flagged Suspicious Activity */}
      {suspiciousIdentifiers.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#F5C6C4] dark:border-[#522525] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#FDF2F2] dark:bg-[#2D1616] border-b border-[#F5C6C4] dark:border-[#522525] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B42318] dark:text-[#FCA5A5]">
              <ShieldAlert className="w-4 h-4" />
              Flagged Suspicious Access Patterns ({suspiciousIdentifiers.length})
            </div>
            <span className="text-[11px] text-[#B42318]/80 dark:text-[#FCA5A5]/80">
              Threshold: {threshold}+ failed or blocked attempts
            </span>
          </div>
          <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
            {suspiciousIdentifiers.map((item) => (
              <div key={item.identifier} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                    <span className="font-mono">{item.identifier}</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] font-mono tabular-nums text-[11px]">
                      {item.attempts} attempts
                    </span>
                  </div>
                  <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-0.5">
                    Last attempt: {formatPHTDateTime(item.lastSeen)}
                    {item.linkedUser ? ` · Linked account: ${item.linkedUser.full_name} (${item.linkedUser.status})` : ' · Unregistered identifier'}
                  </div>
                </div>

                {item.linkedUser && item.linkedUser.status === 'active' && item.linkedUser.role !== 'admin' && (
                  <button
                    onClick={() => handleDeactivateUser(item.linkedUser!)}
                    disabled={busyKey !== null}
                    className="px-3 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" /> Deactivate Account
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unauthorized Access & Security Events Feed */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Suspicious Activities & Unauthorized Access Log
            </h2>
            <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
              Failed sign-ins, blocked access to inactive accounts, and sensitive deletions
            </p>
          </div>

          {(failedLogins.length > 0 || unauthorizedEvents.length > 0) && (
            confirmClearSec ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#B42318] dark:text-[#FCA5A5] font-medium">Clear auth alerts?</span>
                <button
                  onClick={handleClearSecurityAlerts}
                  disabled={busyKey !== null}
                  className="px-2.5 py-1 rounded-md bg-[#B42318] text-white font-medium cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClearSec(false)}
                  className="px-2.5 py-1 rounded-md border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClearSec(true)}
                className="px-3 py-1.5 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#B42318] dark:hover:text-[#FCA5A5] cursor-pointer"
              >
                Clear Auth Alerts
              </button>
            )
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-4 py-2.5">Timestamp (PHT)</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">Account / Identifier</th>
                <th className="px-4 py-2.5">Reason / Details</th>
                <th className="px-4 py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {securityEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#85827A] dark:text-[#8C877E]">
                    No suspicious activities or unauthorized access events recorded.
                  </td>
                </tr>
              ) : (
                securityEvents.slice(0, 40).map((ev) => {
                  const isHigh = ev.action === 'UNAUTHORIZED_ACCESS' || ev.action === 'FAILED_LOGIN';
                  return (
                    <tr key={ev.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623]">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] whitespace-nowrap">
                        {formatPHTDateTime(ev.created_at)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            isHigh
                              ? 'text-[#B42318] dark:text-[#FCA5A5]'
                              : 'text-[#B45309] dark:text-[#F5B041]'
                          }`}
                        >
                          {ev.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#191815] dark:text-[#F3F1EB]">
                        {ev.user_email}
                      </td>
                      <td className="px-4 py-2.5 text-[#5C5A54] dark:text-[#B4AFA6] max-w-sm truncate">
                        {parseReason(ev.details_json)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-[#85827A] dark:text-[#8C877E]">
                        {ev.ip_address || 'Browser Client'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reported Content & Escalation Triage */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Reported Content & Safety Escalations
            </h2>
            <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
              Triage employee-reported issues, safety concerns, and misconduct alerts
            </p>
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
          {openReportedContent.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#85827A] dark:text-[#8C877E]">
              No reported content entries match the selected filter.
            </div>
          ) : (
            openReportedContent.map((issue) => (
              <div key={issue.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                      {issue.report_code}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-md capitalize ${
                        issue.severity === 'critical' || issue.severity === 'high'
                          ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]'
                          : 'bg-[#F4F3EF] dark:bg-[#2A2825] text-[#5C5A54] dark:text-[#B4AFA6]'
                      }`}
                    >
                      {issue.severity}
                    </span>
                    <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] capitalize">
                      {issue.category.replace(/_/g, ' ')} · {issue.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB] mt-1">
                    {issue.title}
                  </div>
                  <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 line-clamp-2">
                    {issue.description}
                  </p>
                  <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
                    Reported by {issue.reporter_name || 'Employee'}
                    {issue.reported_user_name ? ` against ${issue.reported_user_name}` : ''} · {formatPHTDateTime(issue.created_at)}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {issue.status === 'open' && (
                    <button
                      onClick={() => handleResolveIssue(issue.id, 'under_review')}
                      disabled={busyKey !== null}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium text-[#191815] dark:text-[#F3F1EB] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Investigate
                    </button>
                  )}
                  {(issue.status === 'open' || issue.status === 'under_review') && (
                    <button
                      onClick={() => handleResolveIssue(issue.id, 'resolved')}
                      disabled={busyKey !== null}
                      className="px-2.5 py-1.5 rounded-lg bg-[#156B3E] hover:bg-[#115732] text-white text-xs font-medium cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                  {confirmDeleteIssueId === issue.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => handleDeleteIssue(issue.id)}
                        disabled={busyKey !== null}
                        className="px-2 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] text-white text-xs font-medium cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setConfirmDeleteIssueId(null)}
                        className="px-2 py-1 rounded-md border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteIssueId(issue.id)}
                      disabled={busyKey !== null}
                      className="p-1.5 rounded-lg text-[#85827A] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] cursor-pointer"
                      title="Delete reported content"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
