import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Wrench,
  Clock,
  History,
  ChevronRight,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Equipment, EquipmentCategory } from '../types';
import { api } from '../services/api';
import { formatPHTDate, getEquipmentStatusBadge, getPHTDateString } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

interface EquipmentViewProps {
  onSelectEquipment: (equipmentId: number) => void;
  onCreateWorkOrderForAsset?: (equipmentId: number) => void;
  refreshKey?: number;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({
  onSelectEquipment,
  onCreateWorkOrderForAsset,
  refreshKey,
}) => {
  const { currentUser } = useAuth();
  const isAdminOnly = currentUser?.role === 'admin';
  const canManageEquipment =
    currentUser?.role === 'manager' || currentUser?.role === 'site_engineer' || currentUser?.role === 'admin';

  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Add Equipment Modal
  const createDefaultAssetForm = () => ({
    asset_id: '',
    name: '',
    category: 'Central Inverter' as EquipmentCategory,
    manufacturer: '',
    model: '',
    serial_number: '',
    installation_date: getPHTDateString(0),
    plant_section: 'Block A Array',
    location_description: '',
    rated_capacity: '',
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newAsset, setNewAsset] = useState(createDefaultAssetForm);

  const fetchEquipment = async () => {
    setLoading(true);
    try {
      const data = await api.getEquipment({
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search || undefined,
      });
      setEquipmentList(data);
    } catch (err) {
      console.error('Failed to fetch equipment:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEquipment();
  }, [categoryFilter, statusFilter, search, refreshKey]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setFeedback(null);
    setCreating(true);
    try {
      await api.createEquipment(newAsset);
      setShowAddModal(false);
      setFeedback({ type: 'success', message: `Registered asset ${newAsset.asset_id} (${newAsset.name}).` });
      setNewAsset(createDefaultAssetForm());
      fetchEquipment();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create asset');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteAsset = async (e: React.MouseEvent, eq: Equipment) => {
    e.stopPropagation();
    setFeedback(null);
    try {
      await api.deleteEquipment(eq.id);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Deleted equipment ${eq.asset_id} (${eq.name}).` });
      fetchEquipment();
    } catch (err: any) {
      setConfirmDeleteId(null);
      setFeedback({ type: 'error', message: err.message || 'Failed to delete asset' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Solar Equipment & Asset Registry
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Centralized registry for PV modules, inverters, transformers, combiner boxes, and complete repair histories.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchEquipment}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {canManageEquipment && (
            <button
              onClick={() => {
                setCreateError(null);
                setShowAddModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Register New Asset
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
              : 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search asset ID, name, section..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs w-60 focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] cursor-pointer"
          >
            <option value="all">All Categories</option>
            <option value="Central Inverter">Central Inverter</option>
            <option value="Solar PV Array">Solar PV Array</option>
            <option value="Step-Up Transformer">Step-Up Transformer</option>
            <option value="Combiner Box">Combiner Box</option>
            <option value="Medium Voltage Switchgear">MV Switchgear</option>
            <option value="Solar Tracker Motor">Tracker Motor</option>
            <option value="Weather & Pyranometer Station">Weather Station</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6] cursor-pointer"
          >
            <option value="all">All Operational Statuses</option>
            <option value="operational">Operational</option>
            <option value="under_maintenance">Under Maintenance</option>
            <option value="faulty">Faulty</option>
            <option value="decommissioned">Decommissioned</option>
          </select>
        </div>

        <span className="text-[#85827A] dark:text-[#8C877E] text-xs tabular-nums">
          Showing <strong className="text-[#191815] dark:text-[#F3F1EB]">{equipmentList.length}</strong> solar assets
        </span>
      </div>

      {/* Equipment Cards Grid */}
      {loading ? (
        <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
          Loading solar assets...
        </div>
      ) : equipmentList.length === 0 ? (
        <div className="p-14 rounded-2xl bg-white dark:bg-[#22211E] border border-dashed border-[#DFDDD5] dark:border-[#3A3731] text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          No equipment matches the search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {equipmentList.map((eq) => {
            const statusBadge = getEquipmentStatusBadge(eq.operational_status);

            return (
              <div
                key={eq.id}
                onClick={() => onSelectEquipment(eq.id)}
                className="p-5 rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] hover:border-[#B8B4A8] dark:hover:border-[#5C5850] transition-colors cursor-pointer space-y-4 shadow-[0_1px_2px_rgba(25,24,21,0.03)] group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#B45309] dark:text-[#F5B041]">
                      {eq.asset_id}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 ${statusBadge.bg} ${statusBadge.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                      {statusBadge.label}
                    </span>
                  </div>

                  <h3 className="font-semibold text-[#191815] dark:text-[#F3F1EB] text-base mt-2 group-hover:text-[#B45309] dark:group-hover:text-[#F5B041] transition-colors">
                    {eq.name}
                  </h3>

                  <div className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
                    {eq.category} · {eq.plant_section}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#85827A] dark:text-[#8C877E]">Rated Capacity</span>
                      <span className="text-[#191815] dark:text-[#F3F1EB] font-mono tabular-nums font-medium">{eq.rated_capacity || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#85827A] dark:text-[#8C877E]">Recorded Failures</span>
                      <span className={`font-mono tabular-nums font-medium ${eq.failure_count > 0 ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#5C5A54] dark:text-[#B4AFA6]'}`}>
                        {eq.failure_count} breakdown{eq.failure_count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#85827A] dark:text-[#8C877E]">Last Maintenance</span>
                      <span className="text-[#5C5A54] dark:text-[#B4AFA6] font-mono tabular-nums">{formatPHTDate(eq.last_maintenance_date) || 'None'}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#85827A] dark:text-[#8C877E] flex items-center gap-1">
                    <History className="w-3.5 h-3.5" /> Repair History
                  </span>
                  <div className="flex items-center gap-2">
                    {canManageEquipment && onCreateWorkOrderForAsset && eq.operational_status !== 'decommissioned' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCreateWorkOrderForAsset(eq.id);
                        }}
                        title="Create Work Order for this equipment"
                        className="px-2 py-1 rounded-md bg-[#FAF9F6] dark:bg-[#1D1C19] hover:bg-[#EFECE6] dark:hover:bg-[#2E2C28] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] font-medium text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Wrench className="w-3 h-3" /> + Work Order
                      </button>
                    )}
                    {isAdminOnly &&
                      (confirmDeleteId === eq.id ? (
                        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={(e) => handleDeleteAsset(e, eq)}
                            className="px-2 py-1 rounded-md bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-[11px] cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded-md bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-[11px] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(eq.id);
                          }}
                          title="Delete Equipment"
                          className="p-1 rounded-md text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    <span className="text-[#191815] dark:text-[#F3F1EB] font-medium group-hover:text-[#B45309] dark:group-hover:text-[#F5B041] flex items-center gap-0.5 whitespace-nowrap">
                      Timeline <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Equipment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
          <div className="w-full max-w-xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl p-6 text-xs text-[#191815] dark:text-[#F3F1EB] space-y-4">
            <h3 className="font-serif font-semibold text-xl text-[#191815] dark:text-[#F3F1EB]">Register Solar Power Plant Asset</h3>
            {createError && (
              <div className="p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
                {createError}
              </div>
            )}
            <form onSubmit={handleCreateAsset} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Asset ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EQ-INV-003"
                    value={newAsset.asset_id}
                    onChange={(e) => setNewAsset({ ...newAsset, asset_id: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Category *</label>
                  <select
                    value={newAsset.category}
                    onChange={(e) => setNewAsset({ ...newAsset, category: e.target.value as EquipmentCategory })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  >
                    <option value="Central Inverter">Central Inverter</option>
                    <option value="Solar PV Array">Solar PV Array</option>
                    <option value="Step-Up Transformer">Step-Up Transformer</option>
                    <option value="Combiner Box">Combiner Box</option>
                    <option value="Medium Voltage Switchgear">MV Switchgear</option>
                    <option value="Solar Tracker Motor">Solar Tracker Motor</option>
                    <option value="Weather & Pyranometer Station">Weather Station</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Equipment Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Central Inverter Unit 03"
                  value={newAsset.name}
                  onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Plant Section *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Inverter Station 3"
                    value={newAsset.plant_section}
                    onChange={(e) => setNewAsset({ ...newAsset, plant_section: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Rated Capacity</label>
                  <input
                    type="text"
                    placeholder="e.g. 2,500 kW"
                    value={newAsset.rated_capacity}
                    onChange={(e) => setNewAsset({ ...newAsset, rated_capacity: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex justify-end gap-2">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => {
                    setShowAddModal(false);
                    setCreateError(null);
                  }}
                  className="px-4 py-2 bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] font-medium disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium rounded-lg cursor-pointer"
                >
                  {creating ? 'Saving...' : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
