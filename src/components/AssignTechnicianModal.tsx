import React, { useState, useEffect } from 'react';
import { X, UserCheck } from 'lucide-react';
import { WorkOrder, User, isEmployeeRole } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

interface AssignTechnicianModalProps {
  workOrder: WorkOrder;
  onClose: () => void;
  onSuccess: () => void;
}

export const AssignTechnicianModal: React.FC<AssignTechnicianModalProps> = ({
  workOrder,
  onClose,
  onSuccess,
}) => {
  const { currentUser } = useAuth();
  const [technicians, setTechnicians] = useState<User[]>([]);
  const [selectedTechId, setSelectedTechId] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadTechs() {
      try {
        const users = await api.getUsers();
        const techList = users.filter((u) => isEmployeeRole(u.role) && u.status === 'active');
        setTechnicians(techList);
        if (techList.length > 0) setSelectedTechId(techList[0].id);
      } catch (err: any) {
        setError(err?.message || 'Failed to load active field employees.');
      }
    }
    loadTechs();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTechId) {
      setError('Please select a technician');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      await api.assignTechnician(workOrder.id, Number(selectedTechId), currentUser?.id || 1, notes);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Assignment failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
      <div className="relative w-full max-w-md bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border border-[#C9DDFB] dark:border-[#243D63]">
              <UserCheck className="w-4 h-4" />
            </div>
            <h3 className="font-serif font-semibold text-base text-[#191815] dark:text-[#F3F1EB]">Assign Maintenance Technician</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824]">
            <div className="text-[#85827A] dark:text-[#8C877E] text-[11px] font-medium">Work Order</div>
            <div className="text-[#191815] dark:text-[#F3F1EB] font-mono font-semibold mt-0.5">{workOrder.work_order_code}</div>
            <div className="text-[#5C5A54] dark:text-[#B4AFA6] mt-1 truncate">{workOrder.problem_description}</div>
          </div>

          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Select Technician *</label>
            <select
              value={selectedTechId}
              disabled={technicians.length === 0}
              onChange={(e) => setSelectedTechId(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] disabled:opacity-60"
            >
              {technicians.length === 0 ? (
                <option value="">-- No active field employees available --</option>
              ) : (
                technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.employee_id} · {t.active_workload || 0} active jobs)
                  </option>
                ))
              )}
            </select>
            {technicians.length === 0 && (
              <p className="text-[11px] text-[#9A4E0B] dark:text-[#F6B966] mt-1">
                Activate or add at least one field employee account before assigning this job.
              </p>
            )}
          </div>

          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">Assignment Notes / Instructions</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Please prioritize today before 14:00 peak solar irradiance..."
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs border border-[#DFDDD5] dark:border-[#3A3731] cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !selectedTechId || technicians.length === 0}
              className="px-5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-[#191815] font-medium text-xs transition-colors cursor-pointer"
            >
              {loading ? 'Assigning...' : 'Assign Job'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
