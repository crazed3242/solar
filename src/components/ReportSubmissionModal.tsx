import React, { useState, useEffect } from 'react';
import {
  X,
  Clock,
  Wrench,
  Package,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Image as ImageIcon,
  ShieldAlert,
  Calendar
} from 'lucide-react';
import { WorkOrder, PartInventory, MaintenanceType, isMaintenanceTypeConfirmed } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, getPHTDateString } from '../utils/formatters';

function escapeXml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface ReportSubmissionModalProps {
  workOrder: WorkOrder;
  onClose: () => void;
  onSuccess: () => void;
}

export const ReportSubmissionModal: React.FC<ReportSubmissionModalProps> = ({
  workOrder,
  onClose,
  onSuccess,
}) => {
  const { currentUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Available Inventory Parts
  const [inventoryList, setInventoryList] = useState<PartInventory[]>([]);

  // Form State
  const todayStr = getPHTDateString(0);
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType | ''>(
    isMaintenanceTypeConfirmed(workOrder) ? workOrder.type : ''
  );
  const [workDate, setWorkDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('13:30');
  const [totalLaborHours, setTotalLaborHours] = useState('5.0');
  const [identifiedProblem, setIdentifiedProblem] = useState(workOrder.problem_description || '');
  const [inspectionFindings, setInspectionFindings] = useState('');
  const [rootCause, setRootCause] = useState(workOrder.root_cause_confirmed || '');
  const [repairProcedures, setRepairProcedures] = useState('');
  const [finalResult, setFinalResult] = useState('Equipment tested and fully functional. Operational grid export restored.');
  const [equipmentRestored, setEquipmentRestored] = useState(true);
  const [restorationTime, setRestorationTime] = useState(`${todayStr} 13:30:00`);
  const [downtimeHours, setDowntimeHours] = useState('4.5');
  const [defectsDiscovered, setDefectsDiscovered] = useState('');
  const [followUpRecommendations, setFollowUpRecommendations] = useState('');

  // Selected Parts
  const [selectedParts, setSelectedParts] = useState<Array<{ part_id: number; quantity_used: number }>>([]);

  // Photos
  const [attachments, setAttachments] = useState<Array<{
    file_name: string;
    file_type: string;
    file_category: 'before_photo' | 'after_photo' | 'document' | 'thermal_scan';
    file_data: string;
    file_size: number;
  }>>([]);

  const [isRevisionPrefilled, setIsRevisionPrefilled] = useState(false);
  const [previouslyConsumedParts, setPreviouslyConsumedParts] = useState<
    Array<{
      part_id: number;
      part_code: string;
      part_name: string;
      unit: string;
      quantity_used: number;
      unit_cost: number;
      total_cost: number;
    }>
  >([]);

  // Load Inventory and pre-populate existing report fields & previously consumed parts if revising
  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      try {
        const shouldFetchDetail =
          workOrder.status === 'revision_required' &&
          (!workOrder.report || !Array.isArray(workOrder.partsUsed));
        const [invRes, detailedWo] = await Promise.all([
          api.getInventory(),
          shouldFetchDetail ? api.getWorkOrder(workOrder.id).catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setInventoryList(invRes.parts);

        const rawPrevParts =
          (Array.isArray(workOrder.partsUsed) && workOrder.partsUsed.length > 0
            ? workOrder.partsUsed
            : detailedWo?.partsUsed) || [];
        if (rawPrevParts.length > 0) {
          const combinedMap = new Map<
            string,
            {
              part_id: number;
              part_code: string;
              part_name: string;
              unit: string;
              quantity_used: number;
              unit_cost: number;
              total_cost: number;
            }
          >();
          for (const p of rawPrevParts) {
            const key = p.part_code || String(p.part_id);
            const qty = Number(p.quantity_used) || 0;
            const cost = Number(p.total_cost) || 0;
            if (qty <= 0) continue;
            const existing = combinedMap.get(key);
            if (existing) {
              existing.quantity_used += qty;
              existing.total_cost += cost;
            } else {
              combinedMap.set(key, {
                part_id: p.part_id,
                part_code: p.part_code,
                part_name: p.part_name,
                unit: p.unit,
                quantity_used: qty,
                unit_cost: Number(p.unit_cost) || 0,
                total_cost: cost,
              });
            }
          }
          setPreviouslyConsumedParts(Array.from(combinedMap.values()));
        } else {
          setPreviouslyConsumedParts([]);
        }

        const existingReport = workOrder.report || detailedWo?.report;
        if (existingReport) {
          if (workOrder.type === 'corrective' || workOrder.type === 'preventive') {
            setMaintenanceType(workOrder.type);
          }
          if (existingReport.work_date) setWorkDate(existingReport.work_date);
          if (existingReport.start_time) setStartTime(existingReport.start_time);
          if (existingReport.end_time) setEndTime(existingReport.end_time);
          if (existingReport.total_labor_hours !== undefined && existingReport.total_labor_hours !== null) {
            setTotalLaborHours(String(existingReport.total_labor_hours));
          }
          if (existingReport.identified_problem) setIdentifiedProblem(existingReport.identified_problem);
          if (existingReport.inspection_findings) setInspectionFindings(existingReport.inspection_findings);
          if (existingReport.root_cause) setRootCause(existingReport.root_cause);
          if (existingReport.repair_procedures || existingReport.actions_performed) {
            setRepairProcedures(existingReport.repair_procedures || existingReport.actions_performed || '');
          }
          if (existingReport.final_result) setFinalResult(existingReport.final_result);
          if (existingReport.equipment_restored !== undefined && existingReport.equipment_restored !== null) {
            setEquipmentRestored(Boolean(existingReport.equipment_restored));
          }
          if (existingReport.restoration_time) setRestorationTime(existingReport.restoration_time);
          if (existingReport.downtime_hours !== undefined && existingReport.downtime_hours !== null) {
            setDowntimeHours(String(existingReport.downtime_hours));
          }
          if (existingReport.defects_discovered) setDefectsDiscovered(existingReport.defects_discovered);
          if (existingReport.follow_up_recommendations) setFollowUpRecommendations(existingReport.follow_up_recommendations);
          setIsRevisionPrefilled(true);
        }
      } catch (err) {
        console.error('Failed to load initial report form data:', err);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, [workOrder.id]);

  // Recalculate hours when start/end change (supports overnight shifts)
  const handleTimeChange = (start: string, end: string) => {
    setStartTime(start);
    setEndTime(end);
    try {
      const [sh, sm] = start.split(':').map(Number);
      const [eh, em] = end.split(':').map(Number);
      if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return;
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      const diffMin = endMin >= startMin ? endMin - startMin : (24 * 60 - startMin) + endMin;
      if (diffMin > 0) {
        setTotalLaborHours((diffMin / 60).toFixed(2));
      }
    } catch {
      // ignore
    }
  };

  const inStockParts = inventoryList.filter((p) => Number(p.quantity_on_hand) > 0);

  // Add Part Row (only allows in-stock parts)
  const handleAddPart = () => {
    if (inStockParts.length === 0) {
      setError('All spare parts in inventory are currently out of stock and cannot be selected.');
      return;
    }
    const alreadyPicked = new Set(selectedParts.map((sp) => sp.part_id));
    const preferred = inStockParts.find((p) => !alreadyPicked.has(p.id)) || inStockParts[0];
    setSelectedParts([...selectedParts, { part_id: preferred.id, quantity_used: 1 }]);
  };

  const handleUpdatePart = (index: number, part_id: number, quantity_used: number) => {
    const targetPart = inventoryList.find((p) => p.id === part_id);
    if (!targetPart || Number(targetPart.quantity_on_hand) <= 0) {
      setError(`"${targetPart?.name || 'Selected part'}" is out of stock and cannot be selected.`);
      return;
    }
    const maxAllowed = Math.max(1, Number(targetPart.quantity_on_hand));
    const safeQty = Math.max(1, Math.min(quantity_used, maxAllowed));
    const updated = [...selectedParts];
    updated[index] = { part_id, quantity_used: safeQty };
    setSelectedParts(updated);
  };

  const handleRemovePart = (index: number) => {
    setSelectedParts(selectedParts.filter((_, idx) => idx !== index));
  };

  // Quick Preset Sample Photos
  const handleAddPresetPhoto = (type: 'before' | 'after') => {
    const safeEquipName = escapeXml(workOrder.equipment_name || 'Solar Asset');
    const safeAssetId = escapeXml(workOrder.asset_id || 'ASSET');

    if (type === 'before') {
      const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#1E1B4B"/><rect x="40" y="40" width="520" height="320" rx="8" fill="#312E81" stroke="#EF4444" stroke-width="4"/><circle cx="300" cy="200" r="45" fill="#DC2626" opacity="0.9"/><text x="60" y="80" fill="#F87171" font-family="monospace" font-weight="bold" font-size="18">FAULT INSPECTION: PRE-REPAIR HOTSPOT</text><text x="60" y="110" fill="#E2E8F0" font-family="sans-serif" font-size="14">Asset: ${safeEquipName} (${safeAssetId})</text><text x="60" y="340" fill="#FCA5A5" font-family="sans-serif" font-size="13">Status: HIGH ELECTRICAL RESISTANCE DETECTED (88.4°C)</text></svg>`;
      const svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg)}`;
      setAttachments((prev) => [
        ...prev,
        {
          file_name: `${workOrder.asset_id}_BeforeRepair_Hotspot.svg`,
          file_type: 'image/svg+xml',
          file_category: 'before_photo',
          file_data: svg,
          file_size: 1024,
        },
      ]);
    } else {
      const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#0F172A"/><rect x="40" y="40" width="520" height="320" rx="8" fill="#1E293B" stroke="#10B981" stroke-width="4"/><circle cx="300" cy="200" r="30" fill="#0284C7" opacity="0.5"/><circle cx="300" cy="200" r="15" fill="#10B981"/><text x="60" y="80" fill="#34D399" font-family="monospace" font-weight="bold" font-size="18">VERIFICATION: POST-REPAIR RESTORATION</text><text x="60" y="110" fill="#E2E8F0" font-family="sans-serif" font-size="14">Asset: ${safeEquipName} (${safeAssetId})</text><text x="60" y="340" fill="#86EFAC" font-family="sans-serif" font-size="13">Status: BALANCED TEMPERATURE (34.1°C) - NORMAL OPERATION</text></svg>`;
      const svg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg)}`;
      setAttachments((prev) => [
        ...prev,
        {
          file_name: `${workOrder.asset_id}_AfterRepair_Restored.svg`,
          file_type: 'image/svg+xml',
          file_category: 'after_photo',
          file_data: svg,
          file_size: 1024,
        },
      ]);
    }
  };

  // Custom File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, category: 'before_photo' | 'after_photo' | 'document') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('Uploaded photo must be under 5MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setAttachments((prev) => [
        ...prev,
        {
          file_name: file.name,
          file_type: file.type || 'image/jpeg',
          file_category: category,
          file_data: base64,
          file_size: file.size,
        },
      ]);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate spare parts stock before submitting
    if (selectedParts.length > 0) {
      const requestedTotals = new Map<number, number>();
      for (const item of selectedParts) {
        const part = inventoryList.find((p) => p.id === item.part_id);
        if (!part) {
          setError('One of the selected spare parts could not be found in inventory.');
          return;
        }
        if (Number(part.quantity_on_hand) <= 0) {
          setError(`"${part.name}" (${part.part_code}) is out of stock and cannot be selected.`);
          return;
        }
        requestedTotals.set(part.id, (requestedTotals.get(part.id) || 0) + Number(item.quantity_used || 0));
      }

      for (const [partId, totalQty] of requestedTotals.entries()) {
        const part = inventoryList.find((p) => p.id === partId);
        if (part && totalQty > Number(part.quantity_on_hand)) {
          setError(
            `Insufficient stock for "${part.name}": requested ${totalQty} ${part.unit}, but only ${part.quantity_on_hand} ${part.unit} available.`
          );
          return;
        }
      }
    }

    if (!maintenanceType) {
      setError('Please select the Maintenance Type performed (Corrective or Preventive) before submitting.');
      return;
    }

    const parsedLabor = parseFloat(totalLaborHours);
    const parsedDowntime = parseFloat(downtimeHours || '0');
    if (Number.isNaN(parsedLabor) || parsedLabor < 0) {
      setError('Total labor hours must be 0 or greater.');
      return;
    }
    if (Number.isNaN(parsedDowntime) || parsedDowntime < 0) {
      setError('Equipment downtime hours must be 0 or greater.');
      return;
    }

    setLoading(true);

    try {
      await api.submitMaintenanceReport(workOrder.id, {
        technician_id: currentUser?.id,
        maintenance_type: maintenanceType,
        work_date: workDate,
        start_time: startTime,
        end_time: endTime,
        total_labor_hours: Math.max(0, parsedLabor),
        identified_problem: identifiedProblem,
        inspection_findings: inspectionFindings || 'Inspected per standard procedures',
        root_cause: rootCause || 'Mechanical/Thermal wear and tear',
        repair_procedures: repairProcedures,
        actions_performed: repairProcedures,
        final_result: finalResult,
        equipment_restored: equipmentRestored ? 1 : 0,
        restoration_time: restorationTime,
        downtime_hours: Math.max(0, parsedDowntime),
        defects_discovered: defectsDiscovered || null,
        follow_up_recommendations: followUpRecommendations || null,
        parts_used: selectedParts,
        attachments,
      });

      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Failed to submit maintenance report');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Submit Maintenance Report
              </h3>
              <span className="px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] text-[#5C5A54] dark:text-[#B4AFA6]">
                {workOrder.work_order_code}
              </span>
            </div>
            <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
              Equipment: <strong className="text-[#191815] dark:text-[#F3F1EB] font-medium">{workOrder.equipment_name}</strong>{' '}
              <span className="font-mono text-[#85827A] dark:text-[#8C877E]">({workOrder.asset_id})</span> · {workOrder.plant_section}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isRevisionPrefilled && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] text-[#9A4E0B] dark:text-[#F6B966] text-xs">
            Your previous report details have been pre-filled for revision. Only add spare parts or photos below if they are additional items not already logged.
          </div>
        )}

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B42318] dark:text-[#FCA5A5]" />
            <span>{error}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Section 0: Maintenance Type Classification (Confirmed by Utilities on Site) */}
          <div className="space-y-2.5">
            <div>
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#9A4E0B] dark:text-[#F6B966]" /> Maintenance Type Performed *
              </h4>
              <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-0.5">
                Classify the actual maintenance performed on-site after inspecting the equipment.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMaintenanceType('corrective');
                  setError(null);
                }}
                className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  maintenanceType === 'corrective'
                    ? 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] ring-1 ring-[#B42318]/25'
                    : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] hover:border-[#DFDDD5] dark:hover:border-[#4A463F]'
                }`}
              >
                <ShieldAlert
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    maintenanceType === 'corrective' ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#85827A] dark:text-[#8C877E]'
                  }`}
                />
                <div>
                  <div className="font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">Corrective Maintenance</div>
                  <div className="text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 leading-snug">
                    Equipment breakdown, fault alarm, part replacement, or unexpected repair
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMaintenanceType('preventive');
                  setError(null);
                }}
                className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  maintenanceType === 'preventive'
                    ? 'bg-[#EFF5FF] dark:bg-[#142238] border-[#C9DDFB] dark:border-[#243D63] text-[#1E4E8C] dark:text-[#93C5FD] ring-1 ring-[#1E4E8C]/25'
                    : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] hover:border-[#DFDDD5] dark:hover:border-[#4A463F]'
                }`}
              >
                <Calendar
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    maintenanceType === 'preventive' ? 'text-[#1E4E8C] dark:text-[#93C5FD]' : 'text-[#85827A] dark:text-[#8C877E]'
                  }`}
                />
                <div>
                  <div className="font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">Preventive Maintenance</div>
                  <div className="text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 leading-snug">
                    Routine inspection, panel/terminal cleaning, tightening, thermal scan, or servicing
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Section 1: Work Schedule & Labor Hours */}
          <div className="space-y-2.5">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Work Date, Shift Times &amp; Labor Hours
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">Work Date (PHT) *</label>
                <input
                  type="date"
                  required
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">Start Time *</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => handleTimeChange(e.target.value, endTime)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">End Time *</label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => handleTimeChange(startTime, e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">Total Labor (Hours) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.25"
                  required
                  value={totalLaborHours}
                  onChange={(e) => setTotalLaborHours(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-semibold focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Findings, Root Cause & Repair Procedures */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
              <Wrench className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Maintenance Findings &amp; Procedures
            </h4>

            <div className="space-y-3">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                  Identified Problem &amp; Symptoms *
                </label>
                <input
                  type="text"
                  required
                  value={identifiedProblem}
                  onChange={(e) => setIdentifiedProblem(e.target.value)}
                  placeholder="e.g. Blown 1500V DC fuse on String 8, high contact resistance heating"
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                    Inspection Findings *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={inspectionFindings}
                    onChange={(e) => setInspectionFindings(e.target.value)}
                    placeholder="Describe initial physical, thermal, or electrical findings..."
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                    Confirmed Root Cause *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    placeholder="Specific failure mechanism (e.g. torque relaxation on terminal clamp)..."
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                  Repair Procedures Performed &amp; Corrective Actions *
                </label>
                <textarea
                  rows={4}
                  required
                  value={repairProcedures}
                  onChange={(e) => setRepairProcedures(e.target.value)}
                  placeholder="Step-by-step procedures: (1) LOTO applied, (2) Replaced fuse, (3) Torqued to 4.5 Nm, (4) Megger insulation test..."
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Spare Parts Usage (ACID Transaction - Deducts Stock) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Spare Parts Consumed (Inventory Deduction)
              </h4>
              <button
                type="button"
                onClick={handleAddPart}
                disabled={inStockParts.length === 0}
                title={inStockParts.length === 0 ? 'All parts are currently out of stock' : 'Add an in-stock spare part'}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-45 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs flex items-center gap-1.5 font-medium cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> {inStockParts.length === 0 ? 'No Stock Available' : 'Add Part'}
              </button>
            </div>

            {previouslyConsumedParts.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#9A4E0B] dark:text-[#F6B966]">
                    Already Consumed on This Work Order ({previouslyConsumedParts.reduce((s, p) => s + p.quantity_used, 0)} unit
                    {previouslyConsumedParts.reduce((s, p) => s + p.quantity_used, 0) === 1 ? '' : 's'})
                  </span>
                  <span className="text-[11px] text-[#9A4E0B]/90 dark:text-[#F6B966]/90">
                    Any additional parts added below will be combined automatically
                  </span>
                </div>
                <div className="divide-y divide-[#F4D9B0]/60 dark:divide-[#4D3418]/70 text-xs">
                  {previouslyConsumedParts.map((part) => (
                    <div key={part.part_code || part.part_id} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-[#191815] dark:text-[#F3F1EB]">{part.part_code}</span>
                        <span className="text-[#5C5A54] dark:text-[#B4AFA6]"> — {part.part_name}</span>
                      </div>
                      <span className="font-mono font-semibold text-[#191815] dark:text-[#F3F1EB] shrink-0 tabular-nums">
                        {part.quantity_used} {part.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedParts.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center text-[#85827A] dark:text-[#8C877E] text-xs">
                {inventoryList.length > 0 && inStockParts.length === 0
                  ? 'All spare parts in inventory are currently out of stock and cannot be selected.'
                  : previouslyConsumedParts.length > 0
                    ? 'No additional spare parts added for this revision. Click "Add Part" only if extra parts were used.'
                    : 'No spare parts used for this maintenance task. Click "Add Part" if parts were replaced.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedParts.map((item, idx) => {
                  const part = inventoryList.find((p) => p.id === item.part_id);
                  const isOutOfStock = !part || Number(part.quantity_on_hand) <= 0;
                  const isStockInsufficient = part ? item.quantity_used > part.quantity_on_hand : false;

                  return (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row items-center gap-3 ${
                        isOutOfStock || isStockInsufficient
                          ? 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525]'
                          : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824]'
                      }`}
                    >
                      <div className="flex-1 w-full">
                        <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">
                          Select Part (Out-of-stock items disabled)
                        </label>
                        <select
                          value={item.part_id}
                          onChange={(e) => handleUpdatePart(idx, Number(e.target.value), item.quantity_used)}
                          className="w-full px-2.5 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                        >
                          {inventoryList.map((p) => {
                            const outOfStock = Number(p.quantity_on_hand) <= 0;
                            return (
                              <option key={p.id} value={p.id} disabled={outOfStock}>
                                {p.part_code} - {p.name}{' '}
                                {outOfStock
                                  ? `(Out of Stock — 0 ${p.unit})`
                                  : `(Stock: ${p.quantity_on_hand} ${p.unit}${currentUser?.role === 'admin' ? ` @ ${formatCurrency(p.unit_cost)}` : ''})`}
                              </option>
                            );
                          })}
                        </select>
                        {(isOutOfStock || isStockInsufficient) && (
                          <span className="text-[11px] text-[#B42318] dark:text-[#FCA5A5] font-medium mt-1 block">
                            {isOutOfStock
                              ? 'Out of stock — select an available part or remove this row.'
                              : `Exceeds available stock (${part?.quantity_on_hand} ${part?.unit} on hand).`}
                          </span>
                        )}
                      </div>

                      <div className="w-full sm:w-28">
                        <label className="block text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] mb-1">Quantity</label>
                        <input
                          type="number"
                          min="1"
                          max={part && part.quantity_on_hand > 0 ? part.quantity_on_hand : 1}
                          disabled={isOutOfStock}
                          value={item.quantity_used}
                          onChange={(e) => handleUpdatePart(idx, item.part_id, Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full px-2.5 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono tabular-nums focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] disabled:opacity-50"
                        />
                      </div>

                      <div className="w-full sm:w-28 text-right">
                        {currentUser?.role === 'admin' ? (
                          <>
                            <span className="block text-[11px] text-[#85827A] dark:text-[#8C877E]">Subtotal</span>
                            <span className="font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-semibold">
                              {part ? formatCurrency(part.unit_cost * item.quantity_used) : '$0.00'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="block text-[11px] text-[#85827A] dark:text-[#8C877E]">Bin Location</span>
                            <span className="text-[#191815] dark:text-[#F3F1EB] font-medium text-xs truncate block">
                              {part?.location_bin || 'Warehouse'}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemovePart(idx)}
                        className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: Testing Verification, Restoration & Downtime */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#156B3E] dark:text-[#6EE7A8]" /> Operational Restoration &amp; Downtime
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">
                  Equipment Restored to Service?
                </label>
                <div className="flex items-center gap-4 mt-2">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[#191815] dark:text-[#F3F1EB]">
                    <input
                      type="radio"
                      name="restored"
                      checked={equipmentRestored}
                      onChange={() => setEquipmentRestored(true)}
                      className="accent-[#191815] dark:accent-[#F3F1EB]"
                    />
                    <span>Yes (Operational)</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer text-[#191815] dark:text-[#F3F1EB]">
                    <input
                      type="radio"
                      name="restored"
                      checked={!equipmentRestored}
                      onChange={() => setEquipmentRestored(false)}
                      className="accent-[#191815] dark:accent-[#F3F1EB]"
                    />
                    <span>No (Fault persists)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">
                  Equipment Downtime (Hours)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={downtimeHours}
                  onChange={(e) => setDowntimeHours(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono tabular-nums focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-[11px] mb-1">
                  Restoration Date &amp; Time
                </label>
                <input
                  type="text"
                  value={restorationTime}
                  onChange={(e) => setRestorationTime(e.target.value)}
                  placeholder="YYYY-MM-DD HH:MM:SS"
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs font-mono tabular-nums focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                  Additional Defects Discovered During Maintenance
                </label>
                <textarea
                  rows={2}
                  value={defectsDiscovered}
                  onChange={(e) => setDefectsDiscovered(e.target.value)}
                  placeholder="Any other defective components found (e.g. cracked conduit, worn seal)..."
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                  Follow-up Recommendations
                </label>
                <textarea
                  rows={2}
                  value={followUpRecommendations}
                  onChange={(e) => setFollowUpRecommendations(e.target.value)}
                  placeholder="Recommended preventive intervals or replacement parts to reorder..."
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>
            </div>
          </div>

          {/* Section 6: Photo Verification Attachments */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-serif text-sm font-semibold text-[#191815] dark:text-[#F3F1EB] flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#5C5A54] dark:text-[#B4AFA6]" /> Photo &amp; Thermal Verification Attachments
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddPresetPhoto('before')}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731] text-[11px] font-medium cursor-pointer transition-colors"
                >
                  + Add IR Hotspot Scan (Before)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPresetPhoto('after')}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] border border-[#DFDDD5] dark:border-[#3A3731] text-[11px] font-medium cursor-pointer transition-colors"
                >
                  + Add Restored Scan (After)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Custom File Upload Option */}
              <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] flex flex-col items-center justify-center text-center">
                <Upload className="w-5 h-5 text-[#85827A] dark:text-[#8C877E] mb-1.5" />
                <span className="text-xs font-medium text-[#191815] dark:text-[#F3F1EB]">Upload Site Photo from Device</span>
                <span className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-0.5">JPG, PNG, or SVG under 5MB</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e, 'after_photo')}
                  className="mt-2.5 text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border file:border-[#DFDDD5] dark:file:border-[#3A3731] file:bg-white dark:file:bg-[#2A2824] file:text-[#191815] dark:file:text-[#F3F1EB] file:font-medium file:cursor-pointer"
                />
              </div>

              {/* Uploaded List */}
              {attachments.map((att, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={att.file_data}
                      alt={att.file_name}
                      className="w-12 h-10 object-cover rounded-lg border border-[#E6E4DD] dark:border-[#302E2A] shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block font-medium text-[#191815] dark:text-[#F3F1EB] text-xs truncate max-w-[180px]">
                        {att.file_name}
                      </span>
                      <span className="text-[10px] text-[#9A4E0B] dark:text-[#F6B966] uppercase font-mono font-medium">
                        {att.file_category.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachments(attachments.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Submit Bar */}
          <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
              Submission triggers atomic inventory deduction and moves work order to Manager Review queue.
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer transition-colors"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-lg bg-[#156B3E] hover:bg-[#115732] disabled:opacity-50 text-white font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {loading ? 'Committing Transaction...' : 'Submit Report for Review'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
