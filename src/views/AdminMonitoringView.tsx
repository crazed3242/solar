import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Activity,
  FileCheck2,
  ShieldAlert,
  RefreshCw,
  ArrowUpRight,
  Clock,
  Megaphone,
  Settings,
  FileBarChart,
  History,
  UserCheck,
  UserX,
  Lock,
} from 'lucide-react';
import { api } from '../services/api';
import {
  User,
  AuditLogItem,
  IssueReport,
  DailyActivityItem,
  SystemAnnouncement,
  SystemConfig,
  getRoleLabel,
} from '../types';
import { formatPHTDateTime } from '../utils/formatters';

interface AdminMonitoringViewProps {
  onNavigate: (tab: string) => void;
  refreshKey?: number;
}

export const AdminMonitoringView: React.FC<AdminMonitoringViewProps> = ({
  onNavigate,
  refreshKey = 0,
}) => {
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [submittedReports, setSubmittedReports] = useState<DailyActivityItem[]>([]);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [uRes, lRes, iRes, aRes, annRes, cfgRes] = await Promise.all([
        api.getUsers().catch(() => []),
        api.getAuditLogs({ limit: 150 }).catch(() => []),
        api.getIssueReports({ forRole: 'admin' }).catch(() => []),
        api.getDailyActivity().catch(() => ({ activities: [], summary: { totalRecords: 0, totalLaborHours: 0, completedCount: 0, pendingReviewCount: 0 } })),
        api.getAnnouncements().catch(() => []),
        api.getSystemConfig().catch(() => null),
      ]);
      setUsers(uRes);
      setLogs(lRes);
      setIssues(iRes);
      setSubmittedReports(aRes.activities || []);
      setAnnouncements(annRes);
      setConfig(cfgRes);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  const metrics = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active').length;
    const pendingUsers = users.filter((u) => u.status === 'pending').length;
    const deactivatedUsers = users.filter((u) => u.status === 'deactivated').length;

    const now = Date.now();
    const last24hLogs = logs.filter((l) => {
      const ts = new Date(l.created_at).getTime();
      return !Number.isNaN(ts) && now - ts <= 24 * 60 * 60 * 1000;
    });
    const loginCount = logs.filter((l) => l.action === 'USER_LOGIN').length;
    const securityAlerts = logs.filter((l) =>
      l.action === 'FAILED_LOGIN' || l.action === 'UNAUTHORIZED_ACCESS'
    ).length;

    const pendingReports = submittedReports.filter((r) => r.work_order_status === 'completed_pending_review').length;
    const openIssues = issues.filter((i) => i.status === 'open' || i.status === 'under_review').length;
    const activeAnnouncements = announcements.filter((a) => a.is_active).length;

    return {
      totalUsers: users.length,
      activeUsers,
      pendingUsers,
      deactivatedUsers,
      totalEvents: logs.length,
      events24h: last24hLogs.length,
      loginCount,
      securityAlerts,
      pendingContent: pendingReports + openIssues,
      pendingReports,
      openIssues,
      activeAnnouncements,
    };
  }, [users, logs, issues, submittedReports, announcements]);

  const roleBreakdown = useMemo(() => {
    const groups = [
      { key: 'admin', label: 'System Administrators', count: users.filter((u) => u.role === 'admin').length },
      { key: 'manager', label: 'Operations Managers', count: users.filter((u) => u.role === 'manager').length },
      { key: 'site_engineer', label: 'Site Engineers', count: users.filter((u) => u.role === 'site_engineer').length },
      { key: 'employee', label: 'Field Employees', count: users.filter((u) => u.role === 'employee' || u.role === 'technician').length },
    ];
    const maxCount = Math.max(1, ...groups.map((g) => g.count));
    return groups.map((g) => ({ ...g, pct: Math.round((g.count / maxCount) * 100) }));
  }, [users]);

  const interactionBreakdown = useMemo(() => {
    const categories = [
      {
        label: 'Sign-In Sessions',
        count: logs.filter((l) => l.action === 'USER_LOGIN').length,
      },
      {
        label: 'Content & Reports',
        count: logs.filter((l) =>
          l.action.includes('REPORT') || l.action.includes('CONTENT') || l.action.includes('ISSUE')
        ).length,
      },
      {
        label: 'User & Access Admin',
        count: logs.filter((l) =>
          l.entity_type === 'users' && l.action !== 'USER_LOGIN'
        ).length,
      },
      {
        label: 'Security Events',
        count: logs.filter((l) =>
          l.action === 'FAILED_LOGIN' || l.action === 'UNAUTHORIZED_ACCESS' || l.entity_type === 'security'
        ).length,
      },
      {
        label: 'System Configuration',
        count: logs.filter((l) => l.entity_type === 'system').length,
      },
    ];
    const maxCount = Math.max(1, ...categories.map((c) => c.count));
    return categories.map((c) => ({ ...c, pct: Math.round((c.count / maxCount) * 100) }));
  }, [logs]);

  if (loading) {
    return (
      <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
        Loading platform monitoring metrics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            System Monitoring & Governance
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Monitor platform activity, account statistics, user interactions, and governance queues for {config?.site_name || 'Kirahon Solar Facility MMS'}.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {config?.maintenance_mode && (
            <span className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#FEF5E7] dark:bg-[#332412] text-[#B45309] dark:text-[#F5B041] border border-[#F5D6A7] dark:border-[#593D1B]">
              Maintenance Mode On
            </span>
          )}
          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          onClick={() => onNavigate('users')}
          className="text-left p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#C9C5BA] dark:hover:border-[#4A463E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#85827A] dark:text-[#8C877E]">
            <span>Total User Accounts</span>
            <Users className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {metrics.totalUsers}
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11px] text-[#5C5A54] dark:text-[#B4AFA6]">
            <span className="inline-flex items-center gap-1 text-[#156B3E] dark:text-[#6EE7A8]">
              <UserCheck className="w-3 h-3" /> {metrics.activeUsers} active
            </span>
            {metrics.pendingUsers > 0 && (
              <span className="text-[#B45309] dark:text-[#F5B041]">{metrics.pendingUsers} pending</span>
            )}
            {metrics.deactivatedUsers > 0 && (
              <span className="inline-flex items-center gap-1 text-[#85827A]">
                <UserX className="w-3 h-3" /> {metrics.deactivatedUsers} disabled
              </span>
            )}
          </div>
        </button>

        <button
          onClick={() => onNavigate('audit')}
          className="text-left p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#C9C5BA] dark:hover:border-[#4A463E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#85827A] dark:text-[#8C877E]">
            <span>Recorded Interactions</span>
            <Activity className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {metrics.totalEvents}
          </div>
          <div className="mt-2 text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums">
            {metrics.events24h} in last 24h · {metrics.loginCount} sign-ins
          </div>
        </button>

        <button
          onClick={() => onNavigate('content_management')}
          className="text-left p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#C9C5BA] dark:hover:border-[#4A463E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#85827A] dark:text-[#8C877E]">
            <span>Pending Content Review</span>
            <FileCheck2 className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {metrics.pendingContent}
          </div>
          <div className="mt-2 text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums">
            {metrics.pendingReports} field reports · {metrics.openIssues} issue reports
          </div>
        </button>

        <button
          onClick={() => onNavigate('security')}
          className="text-left p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#C9C5BA] dark:hover:border-[#4A463E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#85827A] dark:text-[#8C877E]">
            <span>Security & Access Alerts</span>
            <ShieldAlert className={`w-4 h-4 ${metrics.securityAlerts > 0 ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#156B3E] dark:text-[#6EE7A8]'}`} />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#191815] dark:text-[#F3F1EB]">
            {metrics.securityAlerts}
          </div>
          <div className="mt-2 text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums">
            {metrics.securityAlerts === 0
              ? 'No unauthorized access attempts logged'
              : 'Failed logins & blocked access attempts'}
          </div>
        </button>
      </div>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Account Distribution */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                User Distribution by Role
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Provisioned plant accounts across governance and operational roles
              </p>
            </div>
            <button
              onClick={() => onNavigate('users')}
              className="text-xs font-medium text-[#B45309] dark:text-[#F5B041] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Manage Users <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5">
            {roleBreakdown.map((item) => (
              <div key={item.key}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">{item.label}</span>
                  <span className="font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F3F2EE] dark:bg-[#2B2926] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#191815] dark:bg-[#F5B041] transition-all duration-300"
                    style={{ width: `${Math.max(item.count > 0 ? 6 : 0, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Platform Interaction Breakdown */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Website Activity & Interaction Mix
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Recent logged events grouped by governance domain
              </p>
            </div>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-[#B45309] dark:text-[#F5B041] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Full Activity Logs <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5">
            {interactionBreakdown.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-[#191815] dark:text-[#F3F1EB]">{item.label}</span>
                  <span className="font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F3F2EE] dark:bg-[#2B2926] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#B45309] dark:bg-[#D97706] transition-all duration-300"
                    style={{ width: `${Math.max(item.count > 0 ? 6 : 0, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Split: Live Interactions Table + Governance Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent Interactions Stream */}
        <section className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Recent User & Administrator Activity
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Latest platform interactions recorded in real time
              </p>
            </div>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#85827A] dark:text-[#8C877E]">
                      No platform interactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.slice(0, 10).map((log) => {
                    const isSec = log.action === 'FAILED_LOGIN' || log.action === 'UNAUTHORIZED_ACCESS';
                    return (
                      <tr key={log.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] whitespace-nowrap">
                          {formatPHTDateTime(log.created_at)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[#191815] dark:text-[#F3F1EB] truncate max-w-[180px]">
                            {log.user_email}
                          </div>
                          <div className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
                            {getRoleLabel(log.user_role)}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`font-mono text-[11px] font-medium ${
                              isSec
                                ? 'text-[#B42318] dark:text-[#FCA5A5]'
                                : 'text-[#B45309] dark:text-[#F5B041]'
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] whitespace-nowrap">
                          {log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Governance Modules & Active Announcements */}
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Administration Controls
            </h2>
            <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
              Quick access to every administrator responsibility
            </p>

            <div className="mt-4 divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {[
                { id: 'users', label: 'User Management', desc: 'Create, approve, deactivate, or delete accounts', icon: Users },
                { id: 'content_management', label: 'Content Management', desc: 'Review, edit, approve, or remove submissions', icon: FileCheck2 },
                { id: 'security', label: 'Security Center', desc: 'Suspicious logins, unauthorized access & account protection', icon: Lock },
                { id: 'reports', label: 'System Reports', desc: 'Generate exports and inspect facility records', icon: FileBarChart },
                { id: 'system_management', label: 'System Management', desc: 'Settings, categories, announcements & resets', icon: Settings },
                { id: 'audit', label: 'Activity Logs', desc: 'Full history of user and admin transactions', icon: History },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#B45309] dark:text-[#F5B041] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] truncate">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#85827A] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#191815] dark:text-[#F3F1EB] inline-flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F5B041]" />
                Active Announcements
              </span>
              <span className="font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">
                {metrics.activeAnnouncements}
              </span>
            </div>
            <p className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
              {metrics.activeAnnouncements === 0
                ? 'No active broadcasts. Publish notices from System Management.'
                : `${metrics.activeAnnouncements} active notice${metrics.activeAnnouncements > 1 ? 's' : ''} currently visible to staff.`}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
