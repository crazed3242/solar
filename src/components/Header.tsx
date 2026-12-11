import React, { useState, useEffect, useRef } from 'react';
import {
  Sun,
  Moon,
  Bell,
  Clock,
  ShieldCheck,
  Wrench,
  UserCheck,
  ChevronDown,
  LogOut,
  Database,
  Compass,
  Menu,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatPHTDateTime } from '../utils/formatters';
import { NotificationItem } from '../types';

interface HeaderProps {
  onToggleSidebar?: () => void;
  onNavigate?: (tab: string) => void;
  onNotificationClick?: (notification: NotificationItem) => void;
  onOpenSupabase?: () => void;
  siteName?: string;
  facilityLocation?: string;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  onNotificationClick,
  onOpenSupabase,
  siteName,
  facilityLocation,
}) => {
  const {
    currentUser,
    notifications,
    unreadNotifsCount,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [currentTime, setCurrentTime] = useState<string>('');
  const [showNotifMenu, setShowNotifMenu] = useState<boolean>(false);
  const [showUserMenu, setShowUserMenu] = useState<boolean>(false);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setShowNotifMenu(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Live PHT Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const phtString = new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        weekday: 'short',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(now);
      setCurrentTime(phtString + ' PHT');
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const roleBadgeClass =
    currentUser?.role === 'admin'
      ? 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]'
      : currentUser?.role === 'manager'
        ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]'
        : currentUser?.role === 'site_engineer'
          ? 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
          : 'bg-[#F4F3EF] dark:bg-[#2A2825] text-[#57544D] dark:text-[#C7C3BA] border-[#E2E0D8] dark:border-[#3D3A35]';

  const roleLabelShort =
    currentUser?.role === 'admin'
      ? 'Admin'
      : currentUser?.role === 'manager'
        ? 'Manager'
        : currentUser?.role === 'site_engineer'
          ? 'Site Engineer'
          : 'Employee';

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#FAF9F6]/90 dark:bg-[#1A1917]/90 backdrop-blur-md border-b border-[#E6E4DD] dark:border-[#302E2A] px-4 lg:px-6 flex items-center justify-between gap-4">
      {/* Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-1.5 rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2C2A27] transition-colors cursor-pointer"
          aria-label="Toggle Navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#191815] dark:bg-[#2A2825] border border-transparent dark:border-[#3A3731] text-[#FAF9F6] flex items-center justify-center shrink-0">
            <Sun className="w-4 h-4 text-[#F5B041]" />
          </div>
          <div className="min-w-0">
            <div className="font-serif font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight text-base leading-none truncate">
              {siteName || 'Solar Panel Power Plant'}
            </div>
            <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] hidden sm:block mt-0.5 truncate">
              {facilityLocation || 'Kirahon, Misamis Oriental'} · Maintenance Management
            </p>
          </div>
        </div>
      </div>

      {/* Center: Quiet PHT Clock */}
      <div className="hidden xl:flex items-center gap-2 text-xs font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6] bg-[#F3F2EE] dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] px-3 py-1 rounded-full">
        <Clock className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" />
        <span>{currentTime}</span>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Supabase Integration Button (Admin Only) */}
        {currentUser?.role === 'admin' && (
          <button
            onClick={onOpenSupabase}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#E2E0D8] dark:border-[#36342F] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            title="Supabase Backend Settings & Schema"
          >
            <Database className="w-3.5 h-3.5 text-[#156B3E] dark:text-[#6EE7A8]" />
            <span className="hidden sm:inline">Supabase</span>
          </button>
        )}

        {/* Dark Mode Toggle (Icon-only, beside Notifications) */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#E2E0D8] dark:border-[#36342F] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-[#F5B041]" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifMenuRef}>
          <button
            onClick={() => {
              setShowNotifMenu((prev) => !prev);
              setShowUserMenu(false);
            }}
            className="relative p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#E2E0D8] dark:border-[#36342F] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] transition-colors cursor-pointer"
            title="System Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#B42318] text-[10px] font-semibold text-white tabular-nums">
                {unreadNotifsCount}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_12px_32px_rgba(25,24,21,0.1)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.5)] z-50 overflow-hidden text-[#191815] dark:text-[#F3F1EB]">
              <div className="flex items-center justify-between px-4 py-3 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
                <span className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB]">
                  Notifications ({notifications.length})
                </span>
                {unreadNotifsCount > 0 && (
                  <button
                    onClick={() => markAllNotificationsRead()}
                    className="text-xs font-medium text-[#B45309] dark:text-[#F6B966] hover:text-[#92400E] dark:hover:text-[#FCD38D] hover:underline cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#85827A] dark:text-[#8C877E]">
                    No active notifications.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.is_read) {
                          markNotificationRead(n.id);
                        }
                        setShowNotifMenu(false);
                        onNotificationClick?.(n);
                      }}
                      className={`px-4 py-3 text-xs transition-colors cursor-pointer hover:bg-[#FAF9F6] dark:hover:bg-[#292723] ${
                        !n.is_read ? 'bg-[#FEF7EC]/50 dark:bg-[#2B1F11]/60' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[#191815] dark:text-[#F3F1EB]">{n.title}</span>
                        {!n.is_read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] dark:bg-[#F5B041] shrink-0 mt-1.5" />
                        )}
                      </div>
                      <p className="text-[#5C5A54] dark:text-[#B4AFA6] mt-1 leading-relaxed">{n.message}</p>
                      <div className="flex items-center justify-between gap-2 mt-1.5">
                        <span className="text-[11px] font-mono tabular-nums text-[#85827A] dark:text-[#8C877E]">
                          {formatPHTDateTime(n.created_at)}
                        </span>
                        <span className="text-[11px] font-medium text-[#B45309] dark:text-[#F6B966]">
                          Open →
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Account Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => {
              setShowUserMenu((prev) => !prev);
              setShowNotifMenu(false);
            }}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#E2E0D8] dark:border-[#36342F] transition-colors text-left cursor-pointer"
          >
            <div className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${roleBadgeClass}`}>
              {currentUser?.role === 'admin' ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : currentUser?.role === 'manager' ? (
                <UserCheck className="w-3.5 h-3.5" />
              ) : currentUser?.role === 'site_engineer' ? (
                <Compass className="w-3.5 h-3.5" />
              ) : (
                <Wrench className="w-3.5 h-3.5" />
              )}
            </div>
            <div className="hidden sm:block leading-tight">
              <div className="text-xs font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-1 whitespace-nowrap">
                <span>{currentUser?.full_name || 'Loading...'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" />
              </div>
              <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] flex items-center gap-1.5 whitespace-nowrap">
                <span>{roleLabelShort}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{currentUser?.employee_id}</span>
              </div>
            </div>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_12px_32px_rgba(25,24,21,0.1)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.5)] z-50 p-4 text-[#191815] dark:text-[#F3F1EB]">
              <div className="pb-3 border-b border-[#EFECE6] dark:border-[#2A2824]">
                <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
                  Signed in account
                </div>
                <div className="font-serif font-semibold text-base text-[#191815] dark:text-[#F3F1EB] mt-0.5">
                  {currentUser?.full_name}
                </div>
                <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 truncate">
                  {currentUser?.email}
                </div>
              </div>

              <div className="py-3 space-y-2 text-xs border-b border-[#EFECE6] dark:border-[#2A2824]">
                <div className="flex justify-between items-center">
                  <span className="text-[#85827A] dark:text-[#8C877E]">Role</span>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${roleBadgeClass}`}>
                    {currentUser?.role === 'admin'
                      ? 'System Administrator'
                      : currentUser?.role === 'manager'
                        ? 'Operations Manager'
                        : currentUser?.role === 'site_engineer'
                          ? 'Site Engineer'
                          : 'Field Employee'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#85827A] dark:text-[#8C877E]">Employee ID</span>
                  <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums font-medium">{currentUser?.employee_id}</span>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <span className="text-[#85827A] dark:text-[#8C877E] shrink-0">Department</span>
                  <span className="text-[#191815] dark:text-[#F3F1EB] truncate">{currentUser?.department}</span>
                </div>
              </div>

              <div className="pt-3">
                <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] leading-relaxed mb-2.5">
                  To access another account, sign out first.
                </p>
                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
