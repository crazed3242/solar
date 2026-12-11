import React, { useState, useEffect } from 'react';
import {
  Plus,
  AlertTriangle,
  Search,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { PartInventory, InventoryTransaction } from '../types';
import { api } from '../services/api';
import { formatCurrency, formatPHTDateTime } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';

export const InventoryView: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'manager' || currentUser?.role === 'admin';

  const [parts, setParts] = useState<PartInventory[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Receive Stock Modal
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [receiveData, setReceiveData] = useState({
    part_id: 1,
    quantity: 10,
    unit_cost: 0,
    notes: 'Restocking shipment received from supplier',
  });

  // Adjust Stock Modal
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustData, setAdjustData] = useState({
    part_id: 1,
    new_quantity: 0,
    notes: 'Physical count audit reconciliation',
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [invRes, txRes] = await Promise.all([
        api.getInventory(),
        api.getInventoryTransactions(),
      ]);
      setParts(invRes.parts);
      setLowStockCount(invRes.lowStockCount);
      setTransactions(txRes);
    } catch (err) {
      console.error('Failed to load inventory data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleReceiveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parts.length === 0) {
      setModalError('No spare parts exist in inventory yet.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      await api.receiveInventory({
        ...receiveData,
        performed_by_id: currentUser?.id || 1,
      });
      setShowReceiveModal(false);
      await fetchData();
      setActionSuccess(`Successfully received ${receiveData.quantity} unit(s). Updated stock balance.`);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setModalError(err.message || 'Failed to receive stock');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parts.length === 0) {
      setModalError('No spare parts exist in inventory yet.');
      return;
    }
    setSubmitting(true);
    setModalError(null);
    try {
      await api.adjustInventory({
        ...adjustData,
        performed_by_id: currentUser?.id || 1,
      });
      setShowAdjustModal(false);
      await fetchData();
      setActionSuccess('Inventory stock count successfully adjusted.');
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setModalError(err.message || 'Failed to adjust stock');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredParts = parts.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.part_code.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            Spare Parts & Inventory
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            {isAdmin
              ? 'Real-time tracking of solar spare parts, fuses, surge arrestors, inverter fans, stock receipts, and work order issues.'
              : 'Look up available solar spare parts, bins, fuses, cables, and current warehouse stock levels.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchData}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {isAdmin && (
            <>
              <button
                disabled={parts.length === 0}
                title={parts.length === 0 ? 'No spare parts available in catalog' : 'Receive stock shipment'}
                onClick={() => {
                  setModalError(null);
                  if (parts.length > 0) {
                    setReceiveData({
                      part_id: parts[0].id,
                      quantity: 10,
                      unit_cost: parts[0].unit_cost,
                      notes: 'Stock received from supplier',
                    });
                  }
                  setShowReceiveModal(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Receive Stock
              </button>

              <button
                disabled={parts.length === 0}
                title={parts.length === 0 ? 'No spare parts available in catalog' : 'Audit or adjust physical stock'}
                onClick={() => {
                  setModalError(null);
                  if (parts.length > 0) {
                    setAdjustData({
                      part_id: parts[0].id,
                      new_quantity: parts[0].quantity_on_hand,
                      notes: 'Physical audit adjustment',
                    });
                  }
                  setShowAdjustModal(true);
                }}
                className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-40 disabled:cursor-not-allowed text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Audit / Adjust Stock
              </button>
            </>
          )}
        </div>
      </div>

      {/* Success Notification */}
      {actionSuccess && (
        <div className="px-4 py-3 rounded-xl bg-[#EEF8F2] dark:bg-[#13291D] border border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8] text-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionSuccess}</span>
        </div>
      )}

      {/* Low Stock Warning Banner */}
      {lowStockCount > 0 && (
        <div className="p-4 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#B42318] dark:text-[#FCA5A5] shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Low Stock Warning: {lowStockCount} critical spare part{lowStockCount > 1 ? 's' : ''} below minimum threshold
            </div>
            <p className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] mt-0.5">
              {isAdmin
                ? 'Reorder parts immediately to avoid equipment downtime and maintenance delays.'
                : 'Notify plant admin or materials coordinator if you require these parts for field repairs.'}
            </p>
          </div>
        </div>
      )}

      {/* Search & Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search part name, code, category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
          />
        </div>

        {isAdmin ? (
          <span className="text-[#5C5A54] dark:text-[#B4AFA6] text-xs">
            Total Inventory Value:{' '}
            <strong className="font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8]">
              {formatCurrency(parts.reduce((sum, p) => sum + p.quantity_on_hand * p.unit_cost, 0))}
            </strong>
          </span>
        ) : (
          <span className="text-[#5C5A54] dark:text-[#B4AFA6] text-xs tabular-nums">
            Cataloged Parts: <strong className="text-[#191815] dark:text-[#F3F1EB]">{filteredParts.length}</strong> items
          </span>
        )}
      </div>

      {/* Parts Catalog Table */}
      <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
            <tr>
              <th className="px-4 py-3">Part Code</th>
              <th className="px-4 py-3">Description & Category</th>
              <th className="px-4 py-3">Location Bin</th>
              <th className="px-4 py-3 text-right">Available Stock</th>
              <th className="px-4 py-3 text-right">Min Threshold</th>
              {isAdmin && <th className="px-4 py-3 text-right">Unit Cost</th>}
              {isAdmin && <th className="px-4 py-3 text-right">Valuation</th>}
              <th className="px-4 py-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 6} className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                  Loading spare parts inventory...
                </td>
              </tr>
            ) : filteredParts.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 6} className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                  No spare parts match your search.
                </td>
              </tr>
            ) : (
              filteredParts.map((p) => {
                const isLow = p.quantity_on_hand <= p.min_threshold;
                return (
                  <tr key={p.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                    <td className="px-4 py-3.5 font-mono text-[#B45309] dark:text-[#F5B041] font-medium whitespace-nowrap">{p.part_code}</td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{p.name}</div>
                      <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-0.5">{p.category}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#5C5A54] dark:text-[#B4AFA6]">{p.location_bin || 'Warehouse'}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold">
                      <span className={isLow ? 'text-[#B42318] dark:text-[#FCA5A5]' : 'text-[#191815] dark:text-[#F3F1EB]'}>
                        {p.quantity_on_hand} {p.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#85827A] dark:text-[#8C877E]">{p.min_threshold} {p.unit}</td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6]">{formatCurrency(p.unit_cost)}</td>
                    )}
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-medium">
                        {formatCurrency(p.quantity_on_hand * p.unit_cost)}
                      </td>
                    )}
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      {p.quantity_on_hand <= 0 ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525]">
                          Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
                          Low Stock
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border border-[#C5E8D4] dark:border-[#1F4A33]">
                          Adequate
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Inventory Transactions Log (Admin/Manager Only) */}
      {isAdmin && (
        <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824]">
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Recent Inventory Transactions
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                <tr>
                  <th className="px-4 py-3">Timestamp (PHT)</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Part</th>
                  <th className="px-4 py-3 text-right">Quantity</th>
                  <th className="px-4 py-3 text-right">Total Cost</th>
                  <th className="px-4 py-3">Work Order / Notes</th>
                  <th className="px-4 py-3">Performed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
                      No inventory movements recorded yet. Parts issued or received during work orders will be logged here.
                    </td>
                  </tr>
                ) : (
                  transactions.slice(0, 15).map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623]">
                      <td className="px-4 py-3 font-mono tabular-nums text-[#85827A] dark:text-[#8C877E] whitespace-nowrap">{formatPHTDateTime(tx.created_at)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                            tx.transaction_type === 'received'
                              ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8]'
                              : tx.transaction_type === 'issued'
                                ? 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966]'
                                : 'bg-[#F5F2FF] dark:bg-[#23193A] text-[#5B21B6] dark:text-[#C4B5FD]'
                          }`}
                        >
                          {tx.transaction_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#191815] dark:text-[#F3F1EB] font-medium">{tx.part_code} · {tx.part_name}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#191815] dark:text-[#F3F1EB]">{tx.quantity}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8] font-medium">{formatCurrency(tx.total_cost)}</td>
                      <td className="px-4 py-3 text-[#5C5A54] dark:text-[#B4AFA6]">{tx.work_order_code ? `WO #${tx.work_order_code}` : tx.notes}</td>
                      <td className="px-4 py-3 text-[#5C5A54] dark:text-[#B4AFA6]">{tx.performed_by_name}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Receive Stock Modal */}
      {showReceiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl p-6 text-xs text-[#191815] dark:text-[#F3F1EB] space-y-4">
            <h3 className="font-serif font-semibold text-xl">Receive Spare Parts Stock</h3>
            {modalError && (
              <div className="p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
                {modalError}
              </div>
            )}
            <form onSubmit={handleReceiveStock} className="space-y-4">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Select Part</label>
                <select
                  value={receiveData.part_id}
                  onChange={(e) => {
                    const pid = Number(e.target.value);
                    const part = parts.find((p) => p.id === pid);
                    setReceiveData({
                      ...receiveData,
                      part_id: pid,
                      unit_cost: part ? part.unit_cost : 0,
                    });
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                >
                  {parts.map((p) => (
                    <option key={p.id} value={p.id}>{p.part_code} - {p.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Quantity Received</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={receiveData.quantity}
                    onChange={(e) => setReceiveData({ ...receiveData, quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Unit Cost ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={receiveData.unit_cost}
                    onChange={(e) => setReceiveData({ ...receiveData, unit_cost: Math.max(0, parseFloat(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Notes</label>
                <input
                  type="text"
                  value={receiveData.notes}
                  onChange={(e) => setReceiveData({ ...receiveData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReceiveModal(false)}
                  disabled={submitting}
                  className="px-4 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] font-medium rounded-lg text-white dark:text-[#191815] flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Committing...</span>
                    </>
                  ) : (
                    'Commit Receipt'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl p-6 text-xs text-[#191815] dark:text-[#F3F1EB] space-y-4">
            <h3 className="font-serif font-semibold text-xl">Adjust Physical Inventory Count</h3>
            {modalError && (
              <div className="p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
                {modalError}
              </div>
            )}
            <form onSubmit={handleAdjustStock} className="space-y-4">
              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Select Part</label>
                <select
                  value={adjustData.part_id}
                  onChange={(e) => {
                    const pid = Number(e.target.value);
                    const part = parts.find((p) => p.id === pid);
                    setAdjustData({
                      ...adjustData,
                      part_id: pid,
                      new_quantity: part ? part.quantity_on_hand : 0,
                    });
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                >
                  {parts.map((p) => (
                    <option key={p.id} value={p.id}>{p.part_code} - {p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">New Physical Stock Count</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={adjustData.new_quantity}
                  onChange={(e) => setAdjustData({ ...adjustData, new_quantity: Math.max(0, parseInt(e.target.value) || 0) })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Reason for Adjustment</label>
                <input
                  type="text"
                  required
                  value={adjustData.notes}
                  onChange={(e) => setAdjustData({ ...adjustData, notes: e.target.value })}
                  placeholder="e.g. End of month physical audit reconciliation"
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustModal(false)}
                  disabled={submitting}
                  className="px-4 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium rounded-lg flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    'Confirm Adjustment'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
