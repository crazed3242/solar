import React, { useState, useEffect } from 'react';
import {
  FileDown,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import {
  OPERATIONAL_IMPACT_OPTIONS,
  isMaintenanceTypeConfirmed,
  getMaintenanceTypeLabel,
} from '../types';
import { exportReportToPDF, exportReportToExcel } from '../utils/exportUtils';
import { formatCurrency, formatPHTDate, formatPHTDateTime, getPHTDateString } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

export const ReportsView: React.FC = () => {
  const { currentUser } = useAuth();
  const [selectedReportId, setSelectedReportId] = useState<string>('daily_activity');
  const [loading, setLoading] = useState<boolean>(true);
  const [reportData, setReportData] = useState<any>(null);
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const reportTypes = [
    { id: 'daily_activity', name: '1. Daily Technician Activity Report', desc: 'Who repaired what on each day, procedures, parts, and approval status' },
    { id: 'tech_performance', name: '2. Technician Workload & Performance Report', desc: 'Assigned jobs, completion rates, hours worked, and avg durations' },
    { id: 'corrective_maint', name: '3. Corrective Maintenance Report', desc: 'Breakdowns, symptoms, root causes, corrective actions, and restore times' },
    { id: 'pm_compliance', name: '4. Preventive Maintenance Compliance Report', desc: 'Scheduled vs completed inspections, compliance rate, and findings' },
    { id: 'repair_history', name: '5. Equipment Repair History Report', desc: 'Chronological repair log for all solar power plant assets' },
    { id: 'failure_frequency', name: '6. Equipment Failure Frequency Report', desc: 'MTBF, breakdown count, and recurring failure hotspots' },
    { id: 'downtime_report', name: '7. Equipment Downtime Report', desc: 'Total outage hours and failure counts across plant assets' },
    { id: 'parts_consumption', name: '8. Spare Parts Consumption Report', desc: 'Materials used in work orders, stock usage rate, and part expenditures' },
    { id: 'maintenance_cost', name: '9. Maintenance Cost Report (Labor + Parts)', desc: 'Total financial breakdown of technician labor hours and replacement parts' },
    { id: 'overdue_maint', name: '10. Overdue Maintenance Report', desc: 'Preventive tasks and corrective repairs past target due dates' },
    { id: 'wo_status_summary', name: '11. Work Order Status Lifecycle Report', desc: 'Pipeline distribution from open to completed and approved' },
    { id: 'audit_trail', name: '12. System Audit Trail & Accountability Report', desc: 'Authorized status transitions, part deductions, and admin sign-offs' },
    { id: 'operational_impact_summary', name: '13. Operational Impact Summary Report', desc: 'Work orders, downtime hours, and maintenance cost grouped by impact level' },
  ];

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [repRes, woRes, actRes, auditRes] = await Promise.all([
        api.getReportsData(),
        api.getWorkOrders(),
        api.getDailyActivity(),
        api.getAuditLogs({ limit: 100 }),
      ]);
      setReportData(repRes);
      setWorkOrders(woRes);
      setActivities(actRes.activities);
      setAuditLogs(auditRes);
    } catch (err) {
      console.error('Failed to load reports data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const getReportPayload = () => {
    const today = getPHTDateString(0);

    switch (selectedReportId) {
      case 'daily_activity':
        return {
          title: 'Daily Technician Maintenance Activity Report',
          columns: [
            { header: 'Technician', dataKey: 'technician_name' },
            { header: 'Work Date', dataKey: 'work_date' },
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Equipment', dataKey: 'equipment_name' },
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Labor (hrs)', dataKey: 'total_labor_hours' },
            { header: 'Status', dataKey: 'work_order_status' },
            { header: 'Repair Result', dataKey: 'final_result' },
          ],
          rows: activities,
        };

      case 'tech_performance':
        return {
          title: 'Technician Workload and Performance Report',
          columns: [
            { header: 'Employee ID', dataKey: 'employee_id' },
            { header: 'Technician Name', dataKey: 'full_name' },
            { header: 'Total Assigned', dataKey: 'total_assigned' },
            { header: 'Approved Jobs', dataKey: 'approved_jobs' },
            { header: 'In Progress', dataKey: 'in_progress_jobs' },
            { header: 'Hours Logged', dataKey: 'total_hours_logged' },
            { header: 'Avg Repair Duration', dataKey: 'avg_repair_duration' },
          ],
          rows: (reportData?.techPerformance || []).map((t: any) => ({
            ...t,
            avg_repair_duration: t.avg_repair_duration ? `${Number(t.avg_repair_duration).toFixed(1)} hrs` : '—',
          })),
        };

      case 'corrective_maint':
        return {
          title: 'Corrective Maintenance & Failure Analysis Report',
          columns: [
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Equipment', dataKey: 'equipment_name' },
            { header: 'Section', dataKey: 'plant_section' },
            { header: 'Priority', dataKey: 'priority' },
            { header: 'Operational Impact', dataKey: 'operational_impact_fmt' },
            { header: 'Technician', dataKey: 'technician_name' },
            { header: 'Root Cause', dataKey: 'root_cause_confirmed' },
            { header: 'Downtime (hrs)', dataKey: 'downtime_hours' },
            { header: 'Total Cost', dataKey: 'total_cost_formatted' },
            { header: 'Status', dataKey: 'status' },
          ],
          rows: workOrders
            .filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'corrective')
            .map((w) => ({
              ...w,
              operational_impact_fmt: w.operational_impact || 'Unspecified',
              technician_name: w.technician_name || 'Unassigned',
              root_cause_confirmed: w.root_cause_confirmed || 'Investigation ongoing',
              total_cost_formatted: formatCurrency(w.total_cost || 0),
            })),
        };

      case 'pm_compliance':
        return {
          title: 'Preventive Maintenance Compliance Report',
          columns: [
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Equipment Name', dataKey: 'equipment_name' },
            { header: 'Section', dataKey: 'plant_section' },
            { header: 'Scheduled Date', dataKey: 'scheduled_date' },
            { header: 'Due Date', dataKey: 'due_date' },
            { header: 'Assigned Worker', dataKey: 'technician_name' },
            { header: 'Status', dataKey: 'status' },
          ],
          rows: workOrders
            .filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'preventive')
            .map((w) => ({
              ...w,
              technician_name: w.technician_name || 'Unassigned',
              scheduled_date: w.scheduled_date || '—',
              due_date: w.due_date || '—',
            })),
        };

      case 'repair_history':
        return {
          title: 'Equipment Repair History Report',
          columns: [
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Equipment', dataKey: 'equipment_name' },
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Type', dataKey: 'type_label' },
            { header: 'Technician', dataKey: 'technician_name' },
            { header: 'Date', dataKey: 'created_at_fmt' },
            { header: 'Total Cost', dataKey: 'total_cost_fmt' },
            { header: 'Status', dataKey: 'status' },
          ],
          rows: workOrders.map((w) => ({
            ...w,
            type_label: getMaintenanceTypeLabel(w),
            created_at_fmt: formatPHTDate(w.created_at),
            total_cost_fmt: formatCurrency(w.total_cost || 0),
            technician_name: w.technician_name || 'Unassigned',
          })),
        };

      case 'failure_frequency':
        return {
          title: 'Equipment Failure Frequency & MTBF Hotspots',
          columns: [
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Equipment Name', dataKey: 'name' },
            { header: 'Category', dataKey: 'category' },
            { header: 'Status', dataKey: 'operational_status' },
            { header: 'Total Breakdowns', dataKey: 'corrective_count' },
            { header: 'Total Downtime', dataKey: 'total_downtime_hours' },
            { header: 'Total Spend', dataKey: 'total_cost_fmt' },
          ],
          rows: (reportData?.equipFailures || []).map((e: any) => ({
            ...e,
            total_cost_fmt: formatCurrency(e.total_maintenance_cost || 0),
          })),
        };

      case 'downtime_report':
        return {
          title: 'Solar Equipment Downtime & Outage Hours Report',
          columns: [
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Equipment Name', dataKey: 'name' },
            { header: 'Category', dataKey: 'category' },
            { header: 'Recorded Outage Hours', dataKey: 'total_downtime_hours' },
            { header: 'Failure Count', dataKey: 'total_failures' },
            { header: 'Current Status', dataKey: 'operational_status' },
          ],
          rows: reportData?.equipFailures || [],
        };

      case 'parts_consumption':
        return {
          title: 'Spare Parts Consumption & Expenditure Report',
          columns: [
            { header: 'Part Code', dataKey: 'part_code' },
            { header: 'Part Name', dataKey: 'name' },
            { header: 'Category', dataKey: 'category' },
            { header: 'Current Stock', dataKey: 'quantity_on_hand' },
            { header: 'Total Consumed', dataKey: 'total_units_consumed' },
            { header: 'Unit Cost', dataKey: 'unit_cost_fmt' },
            { header: 'Total Spend', dataKey: 'total_spend_fmt' },
          ],
          rows: (reportData?.partsConsumption || []).map((p: any) => ({
            ...p,
            unit_cost_fmt: formatCurrency(p.unit_cost),
            total_spend_fmt: formatCurrency(p.total_spend || 0),
          })),
        };

      case 'maintenance_cost':
        return {
          title: 'Maintenance Cost Report (Labor Hours + Spare Parts)',
          columns: [
            { header: 'Work Order Code', dataKey: 'work_order_code' },
            { header: 'Type', dataKey: 'type_label' },
            { header: 'Equipment', dataKey: 'equipment_name' },
            { header: 'Technician', dataKey: 'technician_name' },
            { header: 'Labor Hours', dataKey: 'labor_hours' },
            { header: 'Labor Cost ($50/hr)', dataKey: 'labor_cost_fmt' },
            { header: 'Parts Cost', dataKey: 'parts_cost_fmt' },
            { header: 'Grand Total Cost', dataKey: 'total_cost_fmt' },
          ],
          rows: workOrders.map((w) => ({
            ...w,
            type_label: getMaintenanceTypeLabel(w),
            labor_cost_fmt: formatCurrency(w.labor_cost || 0),
            parts_cost_fmt: formatCurrency(w.parts_cost || 0),
            total_cost_fmt: formatCurrency(w.total_cost || 0),
            technician_name: w.technician_name || 'Unassigned',
          })),
        };

      case 'overdue_maint':
        return {
          title: 'Overdue Work Orders & Critical Backlog Report',
          columns: [
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Asset ID', dataKey: 'asset_id' },
            { header: 'Equipment Name', dataKey: 'equipment_name' },
            { header: 'Due Date', dataKey: 'due_date' },
            { header: 'Assigned Worker', dataKey: 'technician_name' },
            { header: 'Status', dataKey: 'status_label' },
          ],
          rows: workOrders
            .filter((w) => w.due_date && w.due_date < today && !['approved', 'closed', 'cancelled'].includes(w.status))
            .map((w) => ({
              ...w,
              technician_name: w.technician_name || 'Unassigned',
              status_label: 'OVERDUE',
            })),
        };

      case 'wo_status_summary':
        return {
          title: 'Work Order Status Lifecycle Distribution Report',
          columns: [
            { header: 'Work Order', dataKey: 'work_order_code' },
            { header: 'Type', dataKey: 'type_label' },
            { header: 'Priority', dataKey: 'priority' },
            { header: 'Operational Impact', dataKey: 'operational_impact_fmt' },
            { header: 'Equipment', dataKey: 'equipment_name' },
            { header: 'Technician', dataKey: 'technician_name' },
            { header: 'Created Date', dataKey: 'created_at_fmt' },
            { header: 'Current Lifecycle Status', dataKey: 'status' },
          ],
          rows: workOrders.map((w) => ({
            ...w,
            type_label: getMaintenanceTypeLabel(w),
            operational_impact_fmt: w.operational_impact || 'Unspecified',
            created_at_fmt: formatPHTDate(w.created_at),
            technician_name: w.technician_name || 'Unassigned',
          })),
        };

      case 'operational_impact_summary': {
        const standardSet = new Set<string>(OPERATIONAL_IMPACT_OPTIONS);
        const totalCount = workOrders.length;
        const groupedRows = OPERATIONAL_IMPACT_OPTIONS.map((level) => {
          const matched = workOrders.filter((w) => w.operational_impact === level);
          const corrective = matched.filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'corrective').length;
          const preventive = matched.filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'preventive').length;
          const pending = matched.filter((w) => !isMaintenanceTypeConfirmed(w)).length;
          const downtime = matched.reduce((acc, w) => acc + (Number(w.downtime_hours) || 0), 0);
          const cost = matched.reduce((acc, w) => acc + (Number(w.total_cost) || 0), 0);
          const share = totalCount > 0 ? `${Math.round((matched.length / totalCount) * 100)}%` : '0%';
          return {
            impact_level: level,
            work_order_count: matched.length,
            share_pct: share,
            corrective_count: corrective,
            preventive_count: preventive,
            pending_count: pending,
            downtime_hours: Number(downtime.toFixed(1)),
            total_cost_fmt: formatCurrency(cost),
          };
        });

        const legacyOrOther = workOrders.filter((w) => !w.operational_impact || !standardSet.has(w.operational_impact));
        if (legacyOrOther.length > 0) {
          const downtime = legacyOrOther.reduce((acc, w) => acc + (Number(w.downtime_hours) || 0), 0);
          const cost = legacyOrOther.reduce((acc, w) => acc + (Number(w.total_cost) || 0), 0);
          groupedRows.push({
            impact_level: 'Other / Unspecified' as any,
            work_order_count: legacyOrOther.length,
            share_pct: totalCount > 0 ? `${Math.round((legacyOrOther.length / totalCount) * 100)}%` : '0%',
            corrective_count: legacyOrOther.filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'corrective').length,
            preventive_count: legacyOrOther.filter((w) => isMaintenanceTypeConfirmed(w) && w.type === 'preventive').length,
            pending_count: legacyOrOther.filter((w) => !isMaintenanceTypeConfirmed(w)).length,
            downtime_hours: Number(downtime.toFixed(1)),
            total_cost_fmt: formatCurrency(cost),
          });
        }

        return {
          title: 'Work Orders by Operational Impact Summary Report',
          columns: [
            { header: 'Operational Impact Level', dataKey: 'impact_level' },
            { header: 'Work Orders', dataKey: 'work_order_count' },
            { header: 'Share', dataKey: 'share_pct' },
            { header: 'Corrective', dataKey: 'corrective_count' },
            { header: 'Preventive', dataKey: 'preventive_count' },
            { header: 'Pending Type', dataKey: 'pending_count' },
            { header: 'Total Downtime (hrs)', dataKey: 'downtime_hours' },
            { header: 'Total Maintenance Cost', dataKey: 'total_cost_fmt' },
          ],
          rows: groupedRows,
        };
      }

      case 'audit_trail':
      default:
        return {
          title: 'System Audit Trail & Accountability Log Report',
          columns: [
            { header: 'Timestamp (PHT)', dataKey: 'created_at_fmt' },
            { header: 'Action', dataKey: 'action' },
            { header: 'User Email', dataKey: 'user_email' },
            { header: 'Role', dataKey: 'user_role' },
            { header: 'Entity Type', dataKey: 'entity_type' },
            { header: 'Entity ID', dataKey: 'entity_id' },
            { header: 'IP Address', dataKey: 'ip_address' },
          ],
          rows: auditLogs.map((l) => ({
            ...l,
            created_at_fmt: formatPHTDateTime(l.created_at),
          })),
        };
    }
  };

  const payload = getReportPayload();

  const handleExportPDF = () => {
    exportReportToPDF(payload.title, payload.columns, payload.rows, {
      generatedBy: currentUser?.full_name,
    });
  };

  const handleExportExcel = () => {
    exportReportToExcel(payload.title, payload.columns, payload.rows);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Reports & Operational Analytics
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Audit-ready reports with real-time database persistence and instant PDF or Excel export.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchAllData}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handleExportPDF}
            disabled={loading || payload.rows.length === 0}
            title={payload.rows.length === 0 ? 'No records available to export' : 'Export report to PDF'}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-40 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-[#B42318] dark:text-[#FCA5A5]" /> Export PDF
          </button>
          <button
            onClick={handleExportExcel}
            disabled={loading || payload.rows.length === 0}
            title={payload.rows.length === 0 ? 'No records available to export' : 'Export report to Excel'}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-40 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-[#156B3E] dark:text-[#6EE7A8]" /> Export Excel
          </button>
        </div>
      </div>

      {/* Report Selector Grid */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] space-y-3">
        <div className="text-xs font-medium text-[#85827A] dark:text-[#8C877E]">
          Select Standard Maintenance Report
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {reportTypes.map((rep) => {
            const isSelected = selectedReportId === rep.id;
            return (
              <button
                key={rep.id}
                onClick={() => setSelectedReportId(rep.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#191815] dark:bg-[#F3F1EB] border-[#191815] dark:border-[#F3F1EB] text-white dark:text-[#191815]'
                    : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] hover:border-[#D5D2C8] dark:hover:border-[#4A463F] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
                }`}
              >
                <div className={`font-semibold text-xs truncate ${isSelected ? 'text-white dark:text-[#191815]' : 'text-[#191815] dark:text-[#F3F1EB]'}`}>
                  {rep.name}
                </div>
                <div className={`text-[11px] mt-1 line-clamp-1 ${isSelected ? 'text-white/75 dark:text-[#5C5A54]' : 'text-[#85827A] dark:text-[#8C877E]'}`}>
                  {rep.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Report Data Table Preview */}
      <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-3 flex-wrap">
          <div>
            <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] block">Active Report Preview</span>
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">{payload.title}</h2>
          </div>
          <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums">
            Total Records: <strong className="font-mono text-[#191815] dark:text-[#F3F1EB]">{payload.rows.length}</strong>
          </div>
        </div>

        {loading ? (
          <div className="p-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
            Querying report data from database...
          </div>
        ) : payload.rows.length === 0 ? (
          <div className="p-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            No records found for this report.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                <tr>
                  {payload.columns.map((col, idx) => (
                    <th key={idx} className="px-4 py-3 whitespace-nowrap">{col.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] tabular-nums">
                {payload.rows.slice(0, 50).map((row: any, rIdx: number) => (
                  <tr key={rIdx} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                    {payload.columns.map((col, cIdx) => {
                      const val = row[col.dataKey];
                      return (
                        <td key={cIdx} className="px-4 py-3 whitespace-nowrap text-[#191815] dark:text-[#F3F1EB]">
                          {val === null || val === undefined ? '—' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {payload.rows.length > 50 && (
              <div className="px-5 py-3 text-center text-[#85827A] dark:text-[#8C877E] text-xs border-t border-[#EFECE6] dark:border-[#2A2824]">
                Showing preview of first 50 records. Export to PDF or Excel to view complete dataset ({payload.rows.length} total).
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
