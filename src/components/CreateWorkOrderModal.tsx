import React, { useState, useEffect } from 'react';
import { X, Wrench } from 'lucide-react';
import {
  Equipment,
  User,
  WorkOrderPriority,
  OPERATIONAL_IMPACT_OPTIONS,
  isEmployeeRole,
  isDispatcherRole,
} from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getPHTDateString } from '../utils/formatters';

interface CreateWorkOrderModalProps {
  onClose: () => void;
  onSuccess: (created?: { id: number; work_order_code: string }) => void;
  initialEquipmentId?: number;
  initialProblemDescription?: string;
  initialPriority?: WorkOrderPriority;
  sourceIssueReport?: { id: number; report_code: string; title: string };
}

export const CreateWorkOrderModal: React.FC<CreateWorkOrderModalProps> = ({
  onClose,
  onSuccess,
  initialEquipmentId,
  initialProblemDescription,
  initialPriority,
  sourceIssueReport,
}) => {
  const { currentUser } = useAuth();
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form
  const [equipmentId, setEquipmentId] = useState<number | ''>(initialEquipmentId || '');
  const [priority, setPriority] = useState<WorkOrderPriority>(initialPriority || 'medium');
  const [problemDescription, setProblemDescription] = useState(initialProblemDescription || '');
  const [operationalImpact, setOperationalImpact] = useState<string>(OPERATIONAL_IMPACT_OPTIONS[1]);
  const [plantSection, setPlantSection] = useState('');
  const [location, setLocation] = useState('');
  const [assignedTechnicianId, setAssignedTechnicianId] = useState<number | ''>('');
  const [scheduledDate, setScheduledDate] = useState(getPHTDateString(0));
  const [dueDate, setDueDate] = useState('');
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    async function loadData() {
      try {
        const [eqRes, usersRes] = await Promise.all([
          api.getEquipment(),
          api.getUsers(),
        ]);
        setEquipmentList(eqRes);
        setTechnicians(usersRes.filter((u) => isEmployeeRole(u.role) && u.status === 'active'));

        const availableEquipment = eqRes.filter((e) => e.operational_status !== 'decommissioned');
        if (initialEquipmentId) {
          const match = availableEquipment.find((e) => e.id === initialEquipmentId);
          if (match) {
            setEquipmentId(match.id);
            setPlantSection(match.plant_section);
            setLocation(match.location_description || '');
          } else if (availableEquipment.length > 0) {
            setEquipmentId(availableEquipment[0].id);
            setPlantSection(availableEquipment[0].plant_section);
            setLocation(availableEquipment[0].location_description || '');
          } else {
            setEquipmentId('');
          }
        } else if (availableEquipment.length > 0) {
          setEquipmentId(availableEquipment[0].id);
          setPlantSection(availableEquipment[0].plant_section);
          setLocation(availableEquipment[0].location_description || '');
        } else {
          setEquipmentId('');
        }
      } catch (err: any) {
        console.error('Failed to load modal data:', err);
        setError(err?.message || 'Failed to load equipment and technician options.');
      }
    }
    loadData();
  }, [initialEquipmentId]);

  const handleEquipmentChange = (id: number) => {
    setEquipmentId(id);
    const eq = equipmentList.find((e) => e.id === id);
    if (eq) {
      setPlantSection(eq.plant_section);
      setLocation(eq.location_description || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipmentId) {
      setError('Please select an operational equipment asset');
      return;
    }
    const selectedEq = equipmentList.find((eq) => eq.id === Number(equipmentId));
    if (selectedEq?.operational_status === 'decommissioned') {
      setError('Decommissioned equipment cannot be selected for new work orders.');
      return;
    }
    if (scheduledDate && dueDate && dueDate < scheduledDate) {
      setError('Target completion due date cannot be earlier than the scheduled date.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      const created = await api.createWorkOrder({
        equipment_id: equipmentId,
        problem_description: problemDescription,
        operational_impact: operationalImpact,
        plant_section: plantSection,
        location: location,
        assigned_technician_id: assignedTechnicianId || null,
        created_by_id: currentUser?.id || 1,
        priority,
        scheduled_date: scheduledDate || null,
        due_date: dueDate || null,
        instructions,
      });

      onSuccess(created);
    } catch (err: any) {
      setError(err.message || 'Failed to create work order');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px] overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl border bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-lg text-[#191815] dark:text-[#F3F1EB]">Create New Work Order</h3>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
                Dispatch a plant maintenance job — utilities classify Corrective vs. Preventive upon completion
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sourceIssueReport && (
          <div className="mx-6 mt-4 px-3.5 py-2.5 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] text-[#9A4E0B] dark:text-[#F6B966] text-xs">
            Creating maintenance assignment from field issue{' '}
            <span className="font-mono font-semibold">{sourceIssueReport.report_code}</span>: {sourceIssueReport.title}
          </div>
        )}

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
            {error}
          </div>
        )}

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs overflow-y-auto max-h-[75vh]">
          {/* Equipment Asset Picker */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Target Solar Equipment *</label>
            <select
              required
              value={equipmentId}
              onChange={(e) => handleEquipmentChange(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              {equipmentList.every((eq) => eq.operational_status === 'decommissioned') && (
                <option value="">-- No operational equipment available --</option>
              )}
              {equipmentList.map((eq) => {
                const isDecommissioned = eq.operational_status === 'decommissioned';
                return (
                  <option key={eq.id} value={eq.id} disabled={isDecommissioned}>
                    {eq.asset_id} — {eq.name} ({eq.category} · {eq.plant_section})
                    {isDecommissioned ? ' [Decommissioned — Unavailable]' : ''}
                  </option>
                );
              })}
            </select>
            {equipmentList.length > 0 && equipmentList.every((eq) => eq.operational_status === 'decommissioned') && (
              <p className="text-[11px] text-[#B42318] dark:text-[#FCA5A5] mt-1">
                All registered assets are decommissioned. Register or restore an asset before creating a work order.
              </p>
            )}
          </div>

          {/* Priority & Technician Assignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Job Priority Level *</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as WorkOrderPriority)}
                className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              >
                <option value="low">Low (Routine)</option>
                <option value="medium">Medium (Standard)</option>
                <option value="high">High (Elevated Output Loss)</option>
                <option value="critical">Critical (Immediate Hazard / Block Offline)</option>
              </select>
            </div>

            {isDispatcherRole(currentUser?.role) && (
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
                  Lead Worker Assignment (Optional)
                </label>
                <select
                  value={assignedTechnicianId}
                  onChange={(e) => setAssignedTechnicianId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                >
                  <option value="">Open Area Request (Any employee can accept)</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      Assign specifically to: {t.full_name} ({t.employee_id} · {t.active_workload || 0} active jobs)
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
                  {technicians.length === 0
                    ? 'No active field employees found. Job will be broadcasted as an Open Area Request.'
                    : assignedTechnicianId
                    ? 'This task will be directly assigned to the selected employee.'
                    : 'Broadcasts repair request to the area. Field employees can view and accept it.'}
                </p>
              </div>
            )}
          </div>

          {/* Problem Description */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
              Problem Description / Maintenance Objective *
            </label>
            <textarea
              required
              rows={3}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              placeholder="State the observed symptoms, alarm error code, or specific inspection goals..."
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          {/* Operational Impact */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
              Operational Impact *
            </label>
            <select
              required
              value={operationalImpact}
              onChange={(e) => setOperationalImpact(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            >
              {OPERATIONAL_IMPACT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-1">
              Classifies how this issue or task affects plant operation for tracking in Reports.
            </p>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Scheduled Date (PHT)</label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono tabular-nums focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              />
            </div>

            <div>
              <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Target Completion Due Date (PHT)</label>
              <input
                type="date"
                min={scheduledDate || undefined}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs font-mono tabular-nums focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
              />
            </div>
          </div>

          {/* Work Instructions & Safety */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
              Work Instructions &amp; Safety LOTO Guidelines
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Mandatory PPE, arc flash safety boundary, LOTO 1500V DC isolation switch..."
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          {/* Footer */}
          <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !equipmentId}
              className="px-5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-[#191815] font-medium text-xs transition-colors cursor-pointer"
            >
              {loading
                ? 'Submitting...'
                : assignedTechnicianId
                ? 'Dispatch Work Order to Technician'
                : 'Broadcast Repair Request to Area'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
