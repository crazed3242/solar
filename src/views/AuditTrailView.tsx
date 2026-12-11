import React, { useState, useEffect } from 'react';
import {
  Search,
  Clock,
  RefreshCw,
  User,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { AuditLogItem } from '../types';
import { api } from '../services/api';
import { formatPHTDateTime } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

export const AuditTrailView: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditLogs({
        entityType: entityFilter !== 'all' ? entityFilter : undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        limit: 150,
      });
      setLogs(data);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [entityFilter, actionFilter]);

  const handleDeleteLog = async (id: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.deleteAuditLog(id);
      setLogs((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Deleted audit entry #${id}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete audit log' });
    } finally {
      setBusy(false);
    }
  };

  const handleClearHistory = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const targetAction = actionFilter !== 'all' ? actionFilter : undefined;
      await api.clearAuditLogs(targetAction);
      setConfirmClearAll(false);
      await fetchLogs();
      setFeedback({
        type: 'success',
        message:
          targetAction === 'USER_LOGIN'
            ? 'Cleared login history logs.'
            : 'Cleared all audit history logs.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to clear audit history' });
    } finally {
      setBusy(false);
    }
  };

  const filteredLogs = logs.filter(
    (l) =>
      l.action.toLowerCase().includes(search.toLowerCase()) ||
      l.user_email.toLowerCase().includes(search.toLowerCase()) ||
      (l.details_json && l.details_json.toLowerCase().includes(search.toLowerCase())) ||
      (l.entity_id && l.entity_id.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Activity Logs
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Track actions performed by users and administrators across accounts, content moderation, security, and settings.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && logs.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-2 bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] rounded-lg px-3 py-1.5 text-xs">
                <span className="text-[#B42318] dark:text-[#FCA5A5] font-medium">
                  {actionFilter === 'USER_LOGIN' ? 'Clear login history?' : 'Clear all logs?'}
                </span>
                <button
                  onClick={handleClearHistory}
                  disabled={busy}
                  className="px-2.5 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 rounded-md bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClearAll(true)}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#B42318] dark:hover:text-[#FCA5A5] border border-[#DFDDD5] dark:border-[#3A3731] hover:border-[#F5C6C4] dark:hover:border-[#6B2E2E] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {actionFilter === 'USER_LOGIN' ? 'Clear Login History' : 'Clear Audit History'}
              </button>
            )
          )}

          <button
            onClick={fetchLogs}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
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
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search action, email, name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <button
            type="button"
            onClick={() => setActionFilter(actionFilter === 'USER_LOGIN' ? 'all' : 'USER_LOGIN')}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              actionFilter === 'USER_LOGIN'
                ? 'bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815] border-[#191815] dark:border-[#F3F1EB]'
                : 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] border-[#DFDDD5] dark:border-[#3A3731] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27]'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            {actionFilter === 'USER_LOGIN' ? 'Showing: User Logins' : 'User Logins'}
          </button>

          <button
            type="button"
            onClick={() => setActionFilter(actionFilter === 'FAILED_LOGIN' ? 'all' : 'FAILED_LOGIN')}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              actionFilter === 'FAILED_LOGIN'
                ? 'bg-[#B42318] text-white border-[#B42318]'
                : 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] border-[#DFDDD5] dark:border-[#3A3731] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {actionFilter === 'FAILED_LOGIN' ? 'Showing: Failed Logins' : 'Failed Logins'}
          </button>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
          >
            <option value="all">All Entity Types</option>
            <option value="users">users</option>
            <option value="security">security</option>
            <option value="maintenance_reports">maintenance_reports</option>
            <option value="issue_reports">issue_reports</option>
            <option value="system">system</option>
            <option value="work_orders">work_orders</option>
            <option value="equipment">equipment</option>
            <option value="parts_inventory">parts_inventory</option>
          </select>
        </div>

        <span className="text-[#85827A] dark:text-[#8C877E] text-xs tabular-nums">
          Showing <strong className="text-[#191815] dark:text-[#F3F1EB]">{filteredLogs.length}</strong> logged transactions
        </span>
      </div>

      {/* Audit Log Table */}
      {loading ? (
        <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
          Querying audit logs...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-4 py-3">Timestamp (PHT)</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Responsible User</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3">Details (JSON)</th>
                {isAdmin && <th className="px-4 py-3 text-right">Delete</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 6} className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                    No audit trail entries found for the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                    <td className="px-4 py-3 font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] whitespace-nowrap">
                      {formatPHTDateTime(log.created_at)}
                    </td>

                    <td className="px-4 py-3 font-mono font-medium text-[#B45309] dark:text-[#F5B041] whitespace-nowrap">
                      {log.action}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[#F4F3EF] dark:bg-[#282623] text-[#57544D] dark:text-[#C7C3BA] border border-[#E2E0D8] dark:border-[#36342F]">
                        {log.entity_type} {log.entity_id ? `#${log.entity_id}` : ''}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <div className="text-[#191815] dark:text-[#F3F1EB] font-medium">{log.user_email}</div>
                      <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] capitalize">{log.user_role}</span>
                    </td>

                    <td className="px-4 py-3 font-mono text-[#85827A] dark:text-[#8C877E] text-[11px]">
                      {log.ip_address || '127.0.0.1'}
                    </td>

                    <td className="px-4 py-3 max-w-md">
                      <div
                        className="text-[11px] font-mono text-[#5C5A54] dark:text-[#B4AFA6] truncate max-w-sm bg-[#FAF9F6] dark:bg-[#1D1C19] px-2.5 py-1 rounded-md border border-[#EFECE6] dark:border-[#2A2824]"
                        title={log.details_json || ''}
                      >
                        {log.details_json || '—'}
                      </div>
                    </td>

                    {isAdmin && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {confirmDeleteId === log.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleDeleteLog(log.id)}
                              disabled={busy}
                              className="px-2 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-[11px] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-md bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(log.id)}
                            disabled={busy}
                            title="Delete audit log entry"
                            className="p-1.5 rounded-md text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
