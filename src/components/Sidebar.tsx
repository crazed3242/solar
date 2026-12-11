import React from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Cpu,
  Package,
  FileBarChart,
  Users,
  History,
  ShieldAlert,
  CalendarDays,
  MapPin,
  Activity,
  FileCheck2,
  Settings,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  isOpen: boolean;
  onClose: () => void;
  siteName?: string;
  facilityLocation?: string;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  isOpen,
  onClose,
  siteName,
  facilityLocation,
}) => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const isManager = currentUser?.role === 'manager';
  const isSiteEngineer = currentUser?.role === 'site_engineer';

  const adminNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Monitoring', icon: Activity },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'content_management', label: 'Content Management', icon: FileCheck2 },
    { id: 'security', label: 'Security', icon: ShieldAlert },
    { id: 'reports', label: 'Reports', icon: FileBarChart },
    { id: 'system_management', label: 'System Management', icon: Settings },
    { id: 'audit', label: 'Activity Logs', icon: History },
  ];

  const siteEngineerNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Site Engineer Dispatch', icon: LayoutDashboard },
    { id: 'work_orders', label: 'Work Orders & Dispatch', icon: ClipboardList },
    { id: 'daily_activity', label: 'Daily Activity Monitor', icon: CalendarDays },
    { id: 'equipment', label: 'Equipment & History', icon: Cpu },
    { id: 'issue_reports', label: 'Issue Reports', icon: ShieldAlert },
  ];

  const managerNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Manager Oversight', icon: LayoutDashboard },
    { id: 'work_orders', label: 'Live Work Monitor', icon: ClipboardList },
    { id: 'daily_activity', label: 'Daily Activity Monitor', icon: CalendarDays },
    { id: 'inventory', label: 'Spare Parts & Inventory', icon: Package },
    { id: 'spare_parts_consumed', label: 'Spare Parts Consumed', icon: Receipt },
    { id: 'equipment', label: 'Equipment & History', icon: Cpu },
    { id: 'issue_reports', label: 'Coordination Issues', icon: ShieldAlert },
  ];

  const employeeNavItems: NavItem[] = [
    { id: 'tech_dashboard', label: 'My Field Dashboard', icon: LayoutDashboard },
    { id: 'tech_work_orders', label: 'Work Orders & Crews', icon: ClipboardList },
    { id: 'daily_activity', label: 'Daily Activity Log', icon: CalendarDays },
    { id: 'equipment', label: 'Equipment Registry', icon: Cpu },
    { id: 'issue_reports', label: 'Report an Issue', icon: ShieldAlert },
  ];

  const navItems = isAdmin
    ? adminNavItems
    : isSiteEngineer
      ? siteEngineerNavItems
      : isManager
        ? managerNavItems
        : employeeNavItems;

  const environmentLabel = isAdmin
    ? 'Admin Console'
    : isSiteEngineer
      ? 'Site Engineering'
      : isManager
        ? 'Operations Management'
        : 'Field Operations';

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#191815]/30 dark:bg-black/60 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 lg:top-14 left-0 z-40 h-full lg:h-[calc(100vh-3.5rem)] w-64 bg-[#F3F2EE] dark:bg-[#141311] border-r border-[#E6E4DD] dark:border-[#302E2A] transition-transform duration-200 ease-out flex flex-col justify-between shrink-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-3.5 flex-1 overflow-y-auto">
          <div className="px-3 pt-1 pb-2.5">
            <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
              Workspace
            </div>
            <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB] mt-0.5">
              {environmentLabel}
            </div>
          </div>

          <nav className="space-y-0.5 mt-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onTabChange(item.id);
                    onClose();
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors cursor-pointer text-left ${
                    isActive
                      ? 'bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] font-semibold border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.04)]'
                      : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EAE8E1] dark:hover:bg-[#1F1E1B] border border-transparent font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#B45309] dark:text-[#F5B041]' : 'text-[#85827A] dark:text-[#8C877E]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quiet Plant Footer */}
        <div className="px-4 py-3.5 border-t border-[#E6E4DD] dark:border-[#302E2A]">
          <div className="flex items-start gap-2 text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
            <MapPin className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] shrink-0 mt-0.5" />
            <div className="leading-snug min-w-0">
              <div className="font-medium text-[#191815] dark:text-[#F3F1EB] truncate">
                {siteName || 'Kirahon Solar Facility'}
              </div>
              <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] truncate">
                {facilityLocation || 'Misamis Oriental, PH'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
