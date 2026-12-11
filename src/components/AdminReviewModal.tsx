import React, { useState } from 'react';
import { X, CheckCircle2, RotateCcw, ShieldCheck, Image as ImageIcon } from 'lucide-react';
import { WorkOrder } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/formatters';

interface AdminReviewModalProps {
  workOrder: WorkOrder;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminReviewModal: React.FC<AdminReviewModalProps> = ({
  workOrder,
  onClose,
  onSuccess,
}) => {
  const { currentUser } = useAuth();
  const [action, setAction] = useState<'approved' | 'revision_required'>('approved');
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewSrc, setPreviewSrc] = useState<{ src: string; name: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !['admin', 'manager'].includes(currentUser.role)) {
      setError('Only managers or administrators can approve or request revisions.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      await api.reviewReport(workOrder.id, currentUser.id, action, comments);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Review action failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl flex flex-col text-[#191815] dark:text-[#F3F1EB] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-lg text-[#191815] dark:text-[#F3F1EB]">Review Maintenance Report</h3>
              <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6]">
                Work Order: <span className="font-mono font-medium text-[#191815] dark:text-[#F3F1EB]">{workOrder.work_order_code}</span>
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

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Summary info */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] space-y-2">
            <div className="flex justify-between gap-2">
              <span className="text-[#85827A] dark:text-[#8C877E]">Technician</span>
              <span className="text-[#191815] dark:text-[#F3F1EB] font-semibold">{workOrder.technician_name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85827A] dark:text-[#8C877E]">Equipment</span>
              <span className="text-[#191815] dark:text-[#F3F1EB] text-right">
                {workOrder.equipment_name} <span className="font-mono text-[#85827A] dark:text-[#8C877E]">({workOrder.asset_id})</span>
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85827A] dark:text-[#8C877E]">Labor Hours / Cost</span>
              <span className="font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB]">
                {workOrder.labor_hours} hrs ({formatCurrency(workOrder.labor_cost)})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#85827A] dark:text-[#8C877E]">Parts Cost</span>
              <span className="font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-medium">
                {formatCurrency(workOrder.parts_cost)}
              </span>
            </div>
            <div className="flex justify-between gap-2 border-t border-[#EFECE6] dark:border-[#2A2824] pt-2 mt-1">
              <span className="text-[#191815] dark:text-[#F3F1EB] font-semibold">Total Work Order Cost</span>
              <span className="font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB] font-bold">
                {formatCurrency(workOrder.total_cost)}
              </span>
            </div>
          </div>

          {/* Attached Photos Preview */}
          {workOrder.attachments && workOrder.attachments.length > 0 && (
            <div>
              <label className="text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1.5 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E]" /> Attached Verification Photos ({workOrder.attachments.length})
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {workOrder.attachments.map((att, idx) => (
                  <button
                    key={att.id || idx}
                    type="button"
                    onClick={() => setPreviewSrc({ src: att.file_data, name: att.file_name })}
                    className="relative rounded-lg overflow-hidden border border-[#E6E4DD] dark:border-[#302E2A] bg-[#191815] w-24 h-16 shrink-0 hover:border-[#191815] dark:hover:border-[#B4AFA6] transition-colors cursor-zoom-in"
                    title={`Click to view ${att.file_name}`}
                  >
                    <img src={att.file_data} alt={att.file_name} className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-[#191815]/80 dark:bg-black/85 text-[9px] text-center font-mono text-white truncate px-1 py-0.5">
                      {(att.file_category || 'photo').replace('_', ' ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action Choice */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1.5">Admin Determination *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAction('approved')}
                className={`p-3.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                  action === 'approved'
                    ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
                    : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] hover:border-[#DFDDD5] dark:hover:border-[#4A463F]'
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 mt-0.5 shrink-0 ${action === 'approved' ? 'text-[#156B3E] dark:text-[#6EE7A8]' : 'text-[#85827A] dark:text-[#8C877E]'}`} />
                <div>
                  <div className="font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">Approve Report</div>
                  <div className="text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 leading-snug">
                    Validates repair quality. Updates equipment status back to "Operational".
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAction('revision_required')}
                className={`p-3.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                  action === 'revision_required'
                    ? 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
                    : 'bg-[#FAF9F6] dark:bg-[#1D1C19] border-[#EFECE6] dark:border-[#2A2824] text-[#5C5A54] dark:text-[#B4AFA6] hover:border-[#DFDDD5] dark:hover:border-[#4A463F]'
                }`}
              >
                <RotateCcw className={`w-4 h-4 mt-0.5 shrink-0 ${action === 'revision_required' ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#85827A] dark:text-[#8C877E]'}`} />
                <div>
                  <div className="font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">Revision Required</div>
                  <div className="text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5 leading-snug">
                    Returns report to technician for missing photos, torque specs, or details.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Comments */}
          <div>
            <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium text-xs mb-1">
              Admin Review Comments &amp; Inspection Feedback *
            </label>
            <textarea
              required
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder={
                action === 'approved'
                  ? 'e.g. Verified thermal scan and megger insulation tests meet grid interconnection standards. Approved.'
                  : 'e.g. Please attach after-repair thermal photo and specify torque wrench calibration number.'
              }
              className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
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
              disabled={loading}
              className={`px-5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                action === 'approved'
                  ? 'bg-[#156B3E] hover:bg-[#115732] text-white'
                  : 'bg-[#B42318] hover:bg-[#961D14] text-white'
              }`}
            >
              {loading ? 'Processing...' : action === 'approved' ? 'Confirm Approval' : 'Return for Revision'}
            </button>
          </div>
        </form>
      </div>

      {previewSrc && (
        <div
          className="fixed inset-0 z-[60] bg-[#191815]/80 dark:bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewSrc(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 bg-[#FAF9F6] dark:bg-[#1D1C19] border-b border-[#EFECE6] dark:border-[#2A2824] text-xs font-mono">
              <span className="text-[#191815] dark:text-[#F3F1EB] truncate">{previewSrc.name}</span>
              <button
                type="button"
                onClick={() => setPreviewSrc(null)}
                className="p-1.5 rounded-lg text-[#85827A] dark:text-[#8C877E] hover:text-[#191815] dark:hover:text-[#F3F1EB] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#191815] flex items-center justify-center max-h-[80vh]">
              <img src={previewSrc.src} alt={previewSrc.name} className="max-w-full max-h-[70vh] object-contain rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
