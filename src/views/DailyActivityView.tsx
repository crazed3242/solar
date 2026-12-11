import React, { useState, useEffect } from 'react';
import {
  Clock,
  User,
  Package,
  Image as ImageIcon,
  CheckCircle2,
  FileDown,
  Filter,
  RefreshCw,
  ArrowRight,
  X,
} from 'lucide-react';
import { DailyActivityItem, User as UserType, Equipment, isEmployeeRole } from '../types';
import { api } from '../services/api';
import { formatPHTDate, formatPHTDateTime, formatCurrency, getStatusBadge, getPHTDateString } from '../utils/formatters';
import { exportReportToPDF, exportReportToExcel } from '../utils/exportUtils';
import { useAuth } from '../context/AuthContext';

interface DailyActivityViewProps {
  onSelectWorkOrder?: (woId: number) => void;
  refreshKey?: number;
}

export const DailyActivityView: React.FC<DailyActivityViewProps> = ({ onSelectWorkOrder, refreshKey }) => {
  const { currentUser } = useAuth();
  const isAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'manager' || currentUser?.role === 'site_engineer';

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTechId, setSelectedTechId] = useState<string>(
    isAdmin ? 'all' : (currentUser ? String(currentUser.id) : 'all')
  );
  const [selectedEquipId, setSelectedEquipId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  useEffect(() => {
    if (!isAdmin && currentUser) {
      setSelectedTechId(String(currentUser.id));
    }
  }, [isAdmin, currentUser]);

  const [activities, setActivities] = useState<DailyActivityItem[]>([]);
  const [summary, setSummary] = useState<{
    totalRecords: number;
    totalLaborHours: number;
    completedCount: number;
    pendingReviewCount: number;
  }>({ totalRecords: 0, totalLaborHours: 0, completedCount: 0, pendingReviewCount: 0 });

  const [technicians, setTechnicians] = useState<UserType[]>([]);
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; name: string; category: string } | null>(null);

  const todayPht = getPHTDateString(0);
  const yesterdayPht = getPHTDateString(1);

  const setQuickDate = (daysAgo: number) => {
    setSelectedDate(getPHTDateString(daysAgo));
  };

  useEffect(() => {
    async function loadMetadata() {
      try {
        const [users, equips] = await Promise.all([api.getUsers(), api.getEquipment()]);
        setTechnicians(users.filter((u) => isEmployeeRole(u.role)));
        setEquipmentList(equips);
      } catch (err) {
        console.error('Failed to load activity filters:', err);
      }
    }
    loadMetadata();
  }, []);

  const fetchActivities = async () => {
    setLoading(true);
    try {
      const res = await api.getDailyActivity({
        date: selectedDate || undefined,
        technicianId: selectedTechId,
        equipmentId: selectedEquipId,
        type: selectedType,
        status: selectedStatus,
      });
      setActivities(res.activities);
      setSummary(res.summary);
    } catch (err) {
      console.error('Failed to fetch daily activities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivities();
  }, [selectedDate, selectedTechId, selectedEquipId, selectedType, selectedStatus, refreshKey]);

  const handleExportPDF = () => {
    const columns = [
      { header: 'Technician', dataKey: 'technician_name' },
      { header: 'Date', dataKey: 'work_date' },
      { header: 'Work Order', dataKey: 'work_order_code' },
      { header: 'Equipment', dataKey: 'equipment_name' },
      { header: 'Type', dataKey: 'maintenance_type' },
      { header: 'Labor (hrs)', dataKey: 'total_labor_hours' },
      { header: 'Status', dataKey: 'work_order_status' },
      { header: 'Result', dataKey: 'final_result' },
    ];
    exportReportToPDF(
      'Daily Technician Maintenance Activity Report',
      columns,
      activities,
      {
        dateRange: selectedDate || 'All Recorded Dates',
        generatedBy: currentUser?.full_name,
      }
    );
  };

  const handleExportExcel = () => {
    const columns = [
      { header: 'Technician', dataKey: 'technician_name' },
      { header: 'Employee ID', dataKey: 'technician_employee_id' },
      { header: 'Work Date', dataKey: 'work_date' },
      { header: 'Work Order Code', dataKey: 'work_order_code' },
      { header: 'Equipment Name', dataKey: 'equipment_name' },
      { header: 'Asset ID', dataKey: 'asset_id' },
      { header: 'Maintenance Type', dataKey: 'maintenance_type' },
      { header: 'Start Time', dataKey: 'start_time' },
      { header: 'End Time', dataKey: 'end_time' },
      { header: 'Total Labor Hours', dataKey: 'total_labor_hours' },
      { header: 'Identified Problem', dataKey: 'identified_problem' },
      { header: 'Repair Procedures', dataKey: 'repair_procedures' },
      { header: 'Final Result', dataKey: 'final_result' },
      { header: 'Work Order Status', dataKey: 'work_order_status' },
    ];
    exportReportToExcel('Daily_Technician_Activity_Report', columns, activities);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            {isAdmin ? 'Daily Maintenance Activity' : 'My Daily Activity Log'}
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            {isAdmin
              ? 'Review who performed maintenance on any date, equipment serviced, parts consumed, and sign-off status.'
              : 'Review your logged maintenance actions, submitted work order reports, labor hours, and sign-offs.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchActivities}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handleExportPDF}
            disabled={loading || activities.length === 0}
            title={activities.length === 0 ? 'No activity records to export' : 'Export activity log to PDF'}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-40 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-[#B42318] dark:text-[#FCA5A5]" /> Export PDF
          </button>
          <button
            onClick={handleExportExcel}
            disabled={loading || activities.length === 0}
            title={activities.length === 0 ? 'No activity records to export' : 'Export activity log to Excel'}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-40 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-[#156B3E] dark:text-[#6EE7A8]" /> Export Excel
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] space-y-4 shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] flex items-center gap-1.5 mr-1">
            <Filter className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" /> Date (PHT):
          </span>
          <button
            onClick={() => setSelectedDate('')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              selectedDate === ''
                ? 'bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815]'
                : 'bg-[#F4F3EF] dark:bg-[#282623] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
            }`}
          >
            All Dates
          </button>
          <button
            onClick={() => setQuickDate(0)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              selectedDate === todayPht
                ? 'bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815]'
                : 'bg-[#F4F3EF] dark:bg-[#282623] hover:bg-[#EAE8E1] dark:hover:bg-[#2E2C28] text-[#191815] dark:text-[#F3F1EB]'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => setQuickDate(1)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              selectedDate === yesterdayPht
                ? 'bg-[#191815] dark:bg-[#F3F1EB] text-white dark:text-[#191815]'
                : 'bg-[#F4F3EF] dark:bg-[#282623] hover:bg-[#EAE8E1] dark:hover:bg-[#2E2C28] text-[#191815] dark:text-[#F3F1EB]'
            }`}
          >
            Yesterday
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] text-xs">
          {isAdmin ? (
            <div>
              <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Technician</label>
              <select
                value={selectedTechId}
                onChange={(e) => setSelectedTechId(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              >
                <option value="all">All Technicians</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.employee_id})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Technician (Self)</label>
              <div className="px-3 py-2 bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#E6E4DD] dark:border-[#302E2A] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono text-xs truncate">
                {currentUser?.full_name} ({currentUser?.employee_id})
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Equipment Asset</label>
            <select
              value={selectedEquipId}
              onChange={(e) => setSelectedEquipId(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Equipment</option>
              {equipmentList.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.asset_id} - {eq.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Maintenance Type</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Types</option>
              <option value="corrective">Corrective</option>
              <option value="preventive">Preventive</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Approval Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              <option value="all">All Statuses</option>
              <option value="approved">Approved & Completed</option>
              <option value="completed_pending_review">Pending Admin Review</option>
              <option value="in_progress">In Progress</option>
              <option value="revision_required">Revision Required</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Total Activity Logs</span>
          <span className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-1.5 block tabular-nums">{summary.totalRecords}</span>
          <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Recorded maintenance actions</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Total Labor Hours</span>
          <span className="font-serif text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-1.5 block tabular-nums">{summary.totalLaborHours} hrs</span>
          <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Man-hours on chosen period</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Formally Approved</span>
          <span className="font-serif text-3xl font-semibold text-[#156B3E] dark:text-[#6EE7A8] mt-1.5 block tabular-nums">{summary.completedCount}</span>
          <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Signed off by Plant Admin</span>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <span className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] block">Awaiting Review</span>
          <span className="font-serif text-3xl font-semibold text-[#9A4E0B] dark:text-[#F6B966] mt-1.5 block tabular-nums">{summary.pendingReviewCount}</span>
          <span className="text-xs text-[#85827A] dark:text-[#8C877E] mt-1 block">Submitted reports in queue</span>
        </div>
      </div>

      {/* Daily Activity Feed */}
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
            Loading maintenance activity records...
          </div>
        ) : activities.length === 0 ? (
          <div className="p-14 rounded-2xl bg-white dark:bg-[#22211E] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            No maintenance activities recorded yet. When field technicians complete and submit work order reports, their daily activity timeline will appear here.
          </div>
        ) : (
          activities.map((act) => {
            const statusBadge = getStatusBadge(act.work_order_status);
            return (
              <article
                key={act.report_id}
                className="p-6 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-5"
              >
                {/* Top Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFECE6] dark:border-[#2A2824]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#F4F3EF] dark:bg-[#282623] border border-[#E2E0D8] dark:border-[#36342F] text-[#5C5A54] dark:text-[#B4AFA6] flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-[#191815] dark:text-[#F3F1EB] text-sm">{act.technician_name}</span>
                        <span className="text-xs font-mono text-[#85827A] dark:text-[#8C877E]">{act.technician_employee_id}</span>
                      </div>
                      <div className="text-xs text-[#85827A] dark:text-[#8C877E] font-mono tabular-nums flex items-center gap-2 mt-0.5 flex-wrap">
                        <Clock className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" />
                        <span className="text-[#5C5A54] dark:text-[#B4AFA6] font-medium">{formatPHTDate(act.work_date)}</span>
                        <span>·</span>
                        <span>{act.start_time} – {act.end_time} ({act.total_labor_hours} hrs)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => onSelectWorkOrder && onSelectWorkOrder(act.work_order_id)}
                      className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041] hover:underline cursor-pointer"
                    >
                      {act.work_order_code}
                    </button>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                        act.maintenance_type === 'corrective'
                          ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5]'
                          : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD]'
                      }`}
                    >
                      {act.maintenance_type}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}>
                      {statusBadge.label}
                    </span>
                  </div>
                </div>

                {/* Equipment & Problem */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
                    <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">Equipment serviced</div>
                    <div className="text-[#191815] dark:text-[#F3F1EB] font-semibold text-sm mt-1">{act.equipment_name}</div>
                    <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] font-mono mt-0.5">
                      {act.asset_id} · {act.plant_section}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
                    <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">Reported problem / symptoms</div>
                    <p className="text-[#191815] dark:text-[#F3F1EB] mt-1 text-xs leading-relaxed line-clamp-2">
                      {act.identified_problem}
                    </p>
                  </div>
                </div>

                {/* Work Performed & Root Cause */}
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1.5">
                      Work performed & repair procedures
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] text-xs text-[#191815] dark:text-[#F3F1EB] whitespace-pre-line leading-relaxed">
                      {act.repair_procedures || act.actions_performed}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div>
                      <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">Confirmed root cause</span>
                      <p className="text-[#191815] dark:text-[#F3F1EB] text-xs mt-1 leading-relaxed">{act.root_cause}</p>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">Final result & operational status</span>
                      <p className="text-[#156B3E] dark:text-[#6EE7A8] font-medium text-xs mt-1 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> {act.final_result}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Parts Used & Photos */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] text-xs">
                  <div>
                    <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] flex items-center gap-1.5 mb-2">
                      <Package className="w-3.5 h-3.5" /> Parts & materials consumed
                    </span>
                    {act.parts && act.parts.length > 0 ? (() => {
                      const combinedMap = new Map<string, { part_code: string; part_name: string; unit: string; quantity_used: number; total_cost: number }>();
                      for (const p of act.parts) {
                        const qty = Number(p.quantity_used) || 0;
                        const cost = Number(p.total_cost) || 0;
                        if (qty <= 0) continue;
                        const key = p.part_code || p.part_name;
                        const existing = combinedMap.get(key);
                        if (existing) {
                          existing.quantity_used += qty;
                          existing.total_cost += cost;
                        } else {
                          combinedMap.set(key, {
                            part_code: p.part_code,
                            part_name: p.part_name,
                            unit: p.unit,
                            quantity_used: qty,
                            total_cost: cost,
                          });
                        }
                      }
                      const combinedParts = Array.from(combinedMap.values());
                      return (
                        <div className="space-y-1.5">
                          {combinedParts.map((p) => (
                            <div key={p.part_code || p.part_name} className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
                              <span className="text-[#191815] dark:text-[#F3F1EB]">{p.part_code} · {p.part_name}</span>
                              <span className="font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-medium">
                                {p.quantity_used} {p.unit}
                                {isAdmin && ` (${formatCurrency(p.total_cost)})`}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })() : (
                      <span className="text-[#85827A] dark:text-[#8C877E]">No spare parts consumed for this task.</span>
                    )}
                  </div>

                  <div>
                    <span className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] flex items-center gap-1.5 mb-2">
                      <ImageIcon className="w-3.5 h-3.5" /> Verification photos
                    </span>
                    {act.attachments && act.attachments.length > 0 ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        {act.attachments.map((att, idx) => (
                          <button
                            key={att.id || idx}
                            type="button"
                            onClick={() => setPreviewPhoto({ src: att.file_data, name: att.file_name, category: att.file_category || 'photo' })}
                            className="relative group rounded-lg overflow-hidden border border-[#DFDDD5] dark:border-[#3A3731] hover:border-[#191815] dark:hover:border-[#B4AFA6] bg-[#191815] w-24 h-16 shrink-0 transition-colors cursor-zoom-in"
                            title={`Click to enlarge ${att.file_name}`}
                          >
                            <img src={att.file_data} alt={att.file_name} className="w-full h-full object-cover" />
                            <span className="absolute bottom-0 inset-x-0 bg-[#191815]/75 text-[9px] text-center text-white truncate px-1 py-0.5 capitalize">
                              {(att.file_category || 'photo').replace('_', ' ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[#85827A] dark:text-[#8C877E]">No photos attached.</span>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] text-xs">
                  <span className="text-[#85827A] dark:text-[#8C877E] font-mono tabular-nums">
                    Submitted: {formatPHTDateTime(act.submitted_at)}
                  </span>
                  <button
                    onClick={() => onSelectWorkOrder && onSelectWorkOrder(act.work_order_id)}
                    className="text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    Open Work Order {act.work_order_code} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Photo Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#191815]/80 dark:bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824] text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="capitalize font-semibold text-[#B45309] dark:text-[#F5B041]">{previewPhoto.category.replace('_', ' ')}</span>
                <span className="text-[#85827A] dark:text-[#8C877E]">·</span>
                <span className="text-[#191815] dark:text-[#F3F1EB] truncate">{previewPhoto.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1 rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#191815] flex items-center justify-center max-h-[80vh]">
              <img src={previewPhoto.src} alt={previewPhoto.name} className="max-w-full max-h-[72vh] object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
