import React, { useState, useEffect } from 'react';
import {
  Settings,
  Tags,
  Megaphone,
  DatabaseZap,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RotateCcw,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../services/api';
import { DEFAULT_SYSTEM_CONFIG } from '../services/supabaseService';
import { useAuth } from '../context/AuthContext';
import {
  SystemConfig,
  SystemAnnouncement,
  AnnouncementPriority,
  AnnouncementAudience,
} from '../types';
import { formatPHTDateTime } from '../utils/formatters';

interface SystemManagementViewProps {
  onNavigate?: (tab: string) => void;
  onAnnouncementsChanged?: () => void;
  onConfigChanged?: () => void;
}

type SystemSubTab = 'settings' | 'categories' | 'announcements' | 'maintenance';

export const SystemManagementView: React.FC<SystemManagementViewProps> = ({
  onNavigate,
  onAnnouncementsChanged,
  onConfigChanged,
}) => {
  const { currentUser } = useAuth();
  const [subTab, setSubTab] = useState<SystemSubTab>('settings');
  const [config, setConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Category inputs
  const [newEquipCat, setNewEquipCat] = useState('');
  const [newIssueCat, setNewIssueCat] = useState('');
  const [newDept, setNewDept] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPriority, setAnnPriority] = useState<AnnouncementPriority>('info');
  const [annAudience, setAnnAudience] = useState<AnnouncementAudience>('all');

  // Reset confirmation
  const [confirmReset, setConfirmReset] = useState(false);

  const loadSystemData = async () => {
    setLoading(true);
    try {
      const [cfg, anns] = await Promise.all([
        api.getSystemConfig(),
        api.getAnnouncements(),
      ]);
      setConfig(cfg);
      setAnnouncements(anns);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSystemData();
  }, []);

  const actor = currentUser
    ? {
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
        full_name: currentUser.full_name,
      }
    : null;

  const handleSaveConfig = async (nextConfig: SystemConfig = config, successMsg = 'System settings saved successfully.') => {
    if (!actor) return;
    setSaving(true);
    setFeedback(null);
    try {
      const saved = await api.saveSystemConfig(nextConfig, actor);
      setConfig(saved);
      onConfigChanged?.();
      setFeedback({ type: 'success', message: successMsg });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (group: 'equipment' | 'issue_categories' | 'departments', rawValue: string) => {
    const val = rawValue.trim();
    if (!val) return;
    if (config.categories[group].some((item) => item.toLowerCase() === val.toLowerCase())) {
      setFeedback({ type: 'error', message: `"${val}" already exists in this category list.` });
      return;
    }
    const nextConfig: SystemConfig = {
      ...config,
      categories: {
        ...config.categories,
        [group]: [...config.categories[group], val],
      },
    };
    if (group === 'equipment') setNewEquipCat('');
    if (group === 'issue_categories') setNewIssueCat('');
    if (group === 'departments') setNewDept('');
    await handleSaveConfig(nextConfig, `Added "${val}" to categories.`);
  };

  const handleRemoveCategory = async (group: 'equipment' | 'issue_categories' | 'departments', itemToRemove: string) => {
    const nextConfig: SystemConfig = {
      ...config,
      categories: {
        ...config.categories,
        [group]: config.categories[group].filter((item) => item !== itemToRemove),
      },
    };
    await handleSaveConfig(nextConfig, `Removed "${itemToRemove}".`);
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    setSaving(true);
    setFeedback(null);
    try {
      const created = await api.createAnnouncement(
        {
          title: annTitle,
          message: annMessage,
          priority: annPriority,
          audience: annAudience,
          is_active: true,
        },
        actor
      );
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle('');
      setAnnMessage('');
      setAnnPriority('info');
      setAnnAudience('all');
      onAnnouncementsChanged?.();
      setFeedback({ type: 'success', message: `Published announcement "${created.title}".` });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to publish announcement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAnnouncement = async (ann: SystemAnnouncement) => {
    if (!actor) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.updateAnnouncement(ann.id, { is_active: !ann.is_active }, actor);
      setAnnouncements((prev) => prev.map((a) => (a.id === ann.id ? updated : a)));
      onAnnouncementsChanged?.();
      setFeedback({
        type: 'success',
        message: updated.is_active ? 'Announcement activated.' : 'Announcement hidden.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update announcement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!actor) return;
    setSaving(true);
    setFeedback(null);
    try {
      await api.deleteAnnouncement(id, actor);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      onAnnouncementsChanged?.();
      setFeedback({ type: 'success', message: 'Announcement deleted.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete announcement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetClean = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.resetSystemClean();
      setConfirmReset(false);
      setFeedback({ type: 'success', message: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Reset failed.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
        Loading system configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            System Management
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Manage website settings, system categories, staff announcements, and core platform configurations.
          </p>
        </div>

        {config.updated_at && (
          <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-mono">
            Last saved {formatPHTDateTime(config.updated_at)}
          </div>
        )}
      </div>

      {/* Sub-Navigation */}
      <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#F3F2EE] dark:bg-[#141311] border border-[#E6E4DD] dark:border-[#302E2A] gap-1">
        {[
          { id: 'settings', label: 'General Settings', icon: Settings },
          { id: 'categories', label: 'Categories', icon: Tags },
          { id: 'announcements', label: `Announcements (${announcements.filter((a) => a.is_active).length})`, icon: Megaphone },
          { id: 'maintenance', label: 'Data & Integrity', icon: DatabaseZap },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setSubTab(tab.id as SystemSubTab);
                setFeedback(null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] shadow-[0_1px_2px_rgba(25,24,21,0.05)]'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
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

      {/* TAB 1: GENERAL SETTINGS */}
      {subTab === 'settings' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSaveConfig(config);
          }}
          className="p-6 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Platform / Website Name
              </label>
              <input
                type="text"
                value={config.site_name}
                onChange={(e) => setConfig({ ...config, site_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Facility Location
              </label>
              <input
                type="text"
                value={config.facility_location}
                onChange={(e) => setConfig({ ...config, facility_location: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Administrator Support Email
              </label>
              <input
                type="email"
                value={config.support_email}
                onChange={(e) => setConfig({ ...config, support_email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Timezone Standard
              </label>
              <input
                type="text"
                value={config.timezone_label}
                onChange={(e) => setConfig({ ...config, timezone_label: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Standard Labor Rate (USD / Hour)
              </label>
              <input
                type="number"
                min={0}
                value={config.default_labor_rate}
                onChange={(e) => setConfig({ ...config, default_labor_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm font-mono text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1.5">
                Failed Login Security Alert Threshold
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={config.failed_login_alert_threshold}
                onChange={(e) => setConfig({ ...config, failed_login_alert_threshold: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-sm font-mono text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={config.maintenance_mode}
                onChange={(e) => setConfig({ ...config, maintenance_mode: e.target.checked })}
                className="mt-1 rounded border-[#DFDDD5]"
              />
              <div>
                <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                  System Maintenance Mode Banner
                </div>
                <div className="text-xs text-[#85827A] dark:text-[#8C877E]">
                  Display a system maintenance notice across the workspace during scheduled updates.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={true}
                disabled
                className="mt-1 rounded border-[#DFDDD5] opacity-60"
              />
              <div>
                <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                  Enforce Administrator-Only Account Provisioning
                </div>
                <div className="text-xs text-[#85827A] dark:text-[#8C877E]">
                  Public self-registration is locked off; only System Administrators may create staff accounts.
                </div>
              </div>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => handleSaveConfig(DEFAULT_SYSTEM_CONFIG, 'Restored default system settings.')}
              disabled={saving}
              className="px-3.5 py-2 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore Defaults
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#312F2A] dark:hover:bg-[#E0DDD5] text-white dark:text-[#191815] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: CATEGORIES */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {[
            {
              key: 'equipment' as const,
              title: 'Equipment Categories',
              subtitle: 'Asset classifications for the plant registry',
              value: newEquipCat,
              setValue: setNewEquipCat,
              placeholder: 'e.g. Substation Relay',
            },
            {
              key: 'issue_categories' as const,
              title: 'Issue Report Categories',
              subtitle: 'Labels for employee issue submissions',
              value: newIssueCat,
              setValue: setNewIssueCat,
              placeholder: 'e.g. Access Violation',
            },
            {
              key: 'departments' as const,
              title: 'Facility Departments',
              subtitle: 'Organizational units assigned to user profiles',
              value: newDept,
              setValue: setNewDept,
              placeholder: 'e.g. Grid Compliance',
            },
          ].map((col) => (
            <section
              key={col.key}
              className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] flex flex-col"
            >
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">{col.title}</h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">{col.subtitle}</p>

              <div className="mt-3.5 flex gap-2">
                <input
                  type="text"
                  value={col.value}
                  onChange={(e) => col.setValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCategory(col.key, col.value);
                    }
                  }}
                  placeholder={col.placeholder}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                />
                <button
                  type="button"
                  onClick={() => handleAddCategory(col.key, col.value)}
                  disabled={saving || !col.value.trim()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815] text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>

              <ul className="mt-4 divide-y divide-[#EFECE6] dark:divide-[#2A2824] flex-1">
                {config.categories[col.key].map((item) => (
                  <li key={item} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#191815] dark:text-[#F3F1EB] truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(col.key, item)}
                      disabled={saving}
                      className="p-1 rounded text-[#85827A] hover:text-[#B42318] dark:hover:text-[#FCA5A5] cursor-pointer"
                      title={`Remove ${item}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* TAB 3: ANNOUNCEMENTS */}
      {subTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Publish Form */}
          <form
            onSubmit={handleCreateAnnouncement}
            className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] space-y-4 self-start"
          >
            <div>
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Publish New Announcement
              </h2>
              <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Active announcements display directly at the top of targeted users' workspaces.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Scheduled Grid Outage Window"
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1">
                Message
              </label>
              <textarea
                rows={3}
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Write a concise update for facility staff..."
                className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1">
                  Priority
                </label>
                <select
                  value={annPriority}
                  onChange={(e) => setAnnPriority(e.target.value as AnnouncementPriority)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                >
                  <option value="info">Info</option>
                  <option value="notice">Notice</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#191815] dark:text-[#F3F1EB] mb-1">
                  Audience
                </label>
                <select
                  value={annAudience}
                  onChange={(e) => setAnnAudience(e.target.value as AnnouncementAudience)}
                  className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1A1917] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB]"
                >
                  <option value="all">All Staff</option>
                  <option value="site_engineer">Site Engineers</option>
                  <option value="manager">Operations Managers</option>
                  <option value="employee">Field Employees</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#312F2A] dark:hover:bg-[#E0DDD5] text-white dark:text-[#191815] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" /> {saving ? 'Publishing...' : 'Publish Announcement'}
            </button>
          </form>

          {/* Existing Announcements */}
          <div className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFECE6] dark:border-[#2A2824]">
              <h2 className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Published Announcements ({announcements.length})
              </h2>
            </div>

            {announcements.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#85827A] dark:text-[#8C877E]">
                No announcements published yet.
              </div>
            ) : (
              <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                {announcements.map((ann) => (
                  <div key={ann.id} className="p-4 sm:px-5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                          {ann.title}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md capitalize ${
                            ann.priority === 'urgent'
                              ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]'
                              : ann.priority === 'notice'
                                ? 'bg-[#FEF5E7] dark:bg-[#332412] text-[#B45309] dark:text-[#F5B041]'
                                : 'bg-[#F4F3EF] dark:bg-[#2A2825] text-[#5C5A54] dark:text-[#B4AFA6]'
                          }`}
                        >
                          {ann.priority}
                        </span>
                        <span className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
                          Audience: {ann.audience === 'all' ? 'All Staff' : ann.audience.replace(/_/g, ' ')}
                        </span>
                        {!ann.is_active && (
                          <span className="text-[11px] text-[#85827A] italic">Hidden</span>
                        )}
                      </div>
                      <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-1 leading-relaxed">
                        {ann.message}
                      </p>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
                        By {ann.created_by_name} · {formatPHTDateTime(ann.created_at)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleToggleAnnouncement(ann)}
                        disabled={saving}
                        className="p-1.5 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] cursor-pointer"
                        title={ann.is_active ? 'Hide announcement' : 'Activate announcement'}
                      >
                        {ann.is_active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        disabled={saving}
                        className="p-1.5 rounded-lg text-[#85827A] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] cursor-pointer"
                        title="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DATA & INTEGRITY */}
      {subTab === 'maintenance' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
                <DatabaseZap className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
                ACID Transaction Integrity Suite
              </div>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-1.5 leading-relaxed">
                Run live Atomicity, Consistency, Isolation, and Durability verification benchmarks against the database engine.
              </p>
            </div>
            {onNavigate && (
              <button
                onClick={() => onNavigate('acid_compliance')}
                className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815] text-xs font-semibold self-start cursor-pointer"
              >
                Open ACID Verification Suite
              </button>
            )}
          </section>

          <section className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#F5C6C4] dark:border-[#522525] flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#B42318] dark:text-[#FCA5A5]">
                <AlertTriangle className="w-4 h-4" />
                Reset Operational Records
              </div>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-1.5 leading-relaxed">
                Clears work orders, maintenance reports, issue reports, and activity logs while preserving user accounts, equipment registry, spare parts inventory, and system settings.
              </p>
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetClean}
                  disabled={saving}
                  className="px-3.5 py-2 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Resetting...' : 'Confirm Clean Reset'}
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmReset(true)}
                className="px-4 py-2 rounded-lg border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#2D1616] text-xs font-semibold self-start cursor-pointer"
              >
                Reset Operational Data
              </button>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
