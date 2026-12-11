import React, { useState, useEffect } from 'react';
import {
  X,
  Cpu,
  History,
  Package,
  AlertTriangle
} from 'lucide-react';
import { Equipment, WorkOrder } from '../types';
import { api } from '../services/api';
import { formatPHTDate, formatCurrency, getEquipmentStatusBadge } from '../utils/formatters';

interface EquipmentHistoryModalProps {
  equipmentId: number;
  onClose: () => void;
  onSelectWorkOrder?: (woId: number) => void;
}

export const EquipmentHistoryModal: React.FC<EquipmentHistoryModalProps> = ({
  equipmentId,
  onClose,
  onSelectWorkOrder,
}) => {
  const [data, setData] = useState<{
    equipment: Equipment;
    workOrders: WorkOrder[];
    partsUsed: any[];
    totalRepairs: number;
    totalDowntime: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getEquipmentHistory(equipmentId);
        if (active) setData(res);
      } catch (err: any) {
        console.error('Failed to load equipment history:', err);
        if (active) setError(err?.message || 'Failed to load asset maintenance history.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [equipmentId]);

  if (loading) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-6 py-4 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] text-[#5C5A54] dark:text-[#B4AFA6] text-xs shadow-xl flex items-center gap-3"
        >
          <span className="w-2 h-2 rounded-full bg-[#191815] dark:bg-[#F3F1EB] animate-pulse" />
          <span>Loading asset maintenance history...</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel loading"
            className="p-1 rounded-md text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-xl space-y-4 text-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[#B42318] dark:text-[#FCA5A5]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-serif text-base font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Unable to Load Asset History
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[#5C5A54] dark:text-[#B4AFA6] leading-relaxed">
            {error || 'The maintenance history for this equipment could not be retrieved.'}
          </p>
          <div className="flex justify-end pt-2 border-t border-[#EFECE6] dark:border-[#2A2824]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { equipment, workOrders, partsUsed, totalDowntime } = data;
  const statusBadge = getEquipmentStatusBadge(equipment.operational_status);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-white dark:bg-[#22211E] text-[#191815] dark:text-[#F3F1EB] border border-[#E6E4DD] dark:border-[#302E2A]">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                  {equipment.name}
                </h3>
                <span className="px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-white dark:bg-[#22211E] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#E6E4DD] dark:border-[#302E2A]">
                  {equipment.asset_id}
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 border border-[#E6E4DD] dark:border-[#302E2A] ${statusBadge.bg} ${statusBadge.text}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                  {statusBadge.label}
                </span>
              </div>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
                {equipment.category} · {equipment.plant_section} ({equipment.location_description})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Key Metric Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-medium block">Total Recorded Failures</span>
              <span className="font-serif text-2xl font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums mt-1 block">
                {equipment.failure_count}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-medium block">Cumulative Downtime</span>
              <span className="font-serif text-2xl font-semibold text-[#B42318] dark:text-[#FCA5A5] tabular-nums mt-1 block">
                {totalDowntime} <span className="text-sm font-sans font-normal text-[#85827A] dark:text-[#8C877E]">hrs</span>
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-medium block">Last Maintenance</span>
              <span className="text-xs font-mono tabular-nums font-semibold text-[#191815] dark:text-[#F3F1EB] mt-2 block">
                {formatPHTDate(equipment.last_maintenance_date) || 'None recorded'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] font-medium block">Next PM Due (PHT)</span>
              <span className="text-xs font-mono tabular-nums font-semibold text-[#1E4E8C] dark:text-[#93C5FD] mt-2 block">
                {formatPHTDate(equipment.next_pm_date) || 'Scheduled'}
              </span>
            </div>
          </div>

          {/* Technical Specifications */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] space-y-3">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Asset Engineering Specifications
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Manufacturer</span>
                <span className="text-[#191815] dark:text-[#F3F1EB] font-medium mt-0.5 block">{equipment.manufacturer || '—'}</span>
              </div>
              <div>
                <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Model</span>
                <span className="text-[#191815] dark:text-[#F3F1EB] font-mono mt-0.5 block">{equipment.model || '—'}</span>
              </div>
              <div>
                <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Serial Number</span>
                <span className="text-[#191815] dark:text-[#F3F1EB] font-mono mt-0.5 block">{equipment.serial_number || '—'}</span>
              </div>
              <div>
                <span className="text-[#85827A] dark:text-[#8C877E] block text-[11px] font-medium">Rated Capacity</span>
                <span className="text-[#9A4E0B] dark:text-[#F6B966] font-mono font-semibold mt-0.5 block">{equipment.rated_capacity || '—'}</span>
              </div>
            </div>
          </div>

          {/* Work Orders Timeline */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
              <History className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Complete Maintenance &amp; Repair History Timeline
            </h4>

            {workOrders.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center text-[#85827A] dark:text-[#8C877E]">
                No recorded maintenance jobs for this equipment asset yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {workOrders.map((wo) => (
                  <div
                    key={wo.id}
                    onClick={() => onSelectWorkOrder && onSelectWorkOrder(wo.id)}
                    className="p-4 rounded-xl bg-white dark:bg-[#22211E] hover:bg-[#FAF9F6] dark:hover:bg-[#282623] border border-[#E6E4DD] dark:border-[#302E2A] transition-colors cursor-pointer space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[#191815] dark:text-[#F3F1EB] font-semibold text-xs">
                          {wo.work_order_code}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium uppercase border ${
                          wo.type === 'corrective'
                            ? 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                            : 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]'
                        }`}>
                          {wo.type}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[#F3F2EE] dark:bg-[#191815] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#E6E4DD] dark:border-[#302E2A] uppercase">
                          {wo.status}
                        </span>
                      </div>

                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] flex items-center gap-3">
                        <span>Technician: <strong className="text-[#191815] dark:text-[#F3F1EB] font-medium">{wo.technician_name || 'Unassigned'}</strong></span>
                        <span className="font-mono tabular-nums">{formatPHTDate(wo.created_at)}</span>
                      </div>
                    </div>

                    <p className="text-[#5C5A54] dark:text-[#B4AFA6] text-xs leading-relaxed">
                      {wo.problem_description}
                    </p>

                    {wo.repair_procedures && (
                      <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] text-[11px] font-mono text-[#5C5A54] dark:text-[#B4AFA6]">
                        <span className="text-[#85827A] dark:text-[#8C877E] text-[10px] uppercase block mb-0.5">Repair Action</span>
                        {wo.repair_procedures}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums pt-2 text-[#85827A] dark:text-[#8C877E] border-t border-[#EFECE6] dark:border-[#2A2824]">
                      <span>Labor: {wo.labor_hours || 0} hrs</span>
                      <span>Downtime: {wo.downtime_hours || 0} hrs</span>
                      <span>Total Cost: <strong className="text-[#156B3E] dark:text-[#6EE7A8] font-semibold">{formatCurrency(wo.total_cost || 0)}</strong></span>
                      <span className="font-sans font-medium text-[#191815] dark:text-[#F3F1EB] hover:underline">View Full Details →</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historical Parts Replaced */}
          {partsUsed.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Historical Replaced Parts &amp; Consumables
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[#E6E4DD] dark:border-[#302E2A]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                    <tr>
                      <th className="px-3 py-2.5">Date (PHT)</th>
                      <th className="px-3 py-2.5">Work Order</th>
                      <th className="px-3 py-2.5">Part Code</th>
                      <th className="px-3 py-2.5">Part Name</th>
                      <th className="px-3 py-2.5 text-right">Quantity</th>
                      <th className="px-3 py-2.5 text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] bg-white dark:bg-[#22211E]">
                    {partsUsed.map((p, idx) => (
                      <tr key={idx} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623]">
                        <td className="px-3 py-2.5 font-mono tabular-nums text-[#85827A] dark:text-[#8C877E]">{formatPHTDate(p.issued_at)}</td>
                        <td className="px-3 py-2.5 font-mono font-medium text-[#191815] dark:text-[#F3F1EB]">{p.work_order_code}</td>
                        <td className="px-3 py-2.5 font-mono text-[#5C5A54] dark:text-[#B4AFA6]">{p.part_code}</td>
                        <td className="px-3 py-2.5 text-[#191815] dark:text-[#F3F1EB]">{p.part_name}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB]">{p.quantity_used}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-medium">
                          {formatCurrency(p.total_cost)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#FAF9F6] dark:bg-[#1D1C19] border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer transition-colors"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
};
