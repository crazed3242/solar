import React, { useEffect, useState } from 'react';
import { Clock, RefreshCw, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { InventoryTransaction, WorkOrder } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  ManagerSparePartsSection,
  SparePartConsumptionRow,
} from '../components/ManagerSparePartsSection';

interface ManagerSparePartsViewProps {
  onNavigate: (tab: string) => void;
  onSelectWorkOrder: (woId: number) => void;
  refreshKey?: number;
}

export const ManagerSparePartsView: React.FC<ManagerSparePartsViewProps> = ({
  onNavigate,
  onSelectWorkOrder,
  refreshKey = 0,
}) => {
  const { currentUser } = useAuth();
  const [partsConsumption, setPartsConsumption] = useState<SparePartConsumptionRow[]>([]);
  const [inventoryTransactions, setInventoryTransactions] = useState<InventoryTransaction[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const [repRes, invTxns, woRes] = await Promise.all([
        api.getReportsData().catch(() => null),
        api.getInventoryTransactions().catch(() => []),
        api.getWorkOrders().catch(() => []),
      ]);
      setPartsConsumption(Array.isArray(repRes?.partsConsumption) ? repRes.partsConsumption : []);
      setInventoryTransactions(Array.isArray(invTxns) ? invTxns : []);
      setWorkOrders(Array.isArray(woRes) ? woRes : []);
    } catch (err) {
      console.error('Failed to load spare parts consumption data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  if (loading) {
    return (
      <div className="py-20 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
        <Clock className="w-5 h-5 animate-spin mx-auto mb-2.5 text-[#191815] dark:text-[#F3F1EB]" />
        Loading spare parts consumption data...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <p className="text-xs font-medium text-[#85827A] dark:text-[#8C877E] mb-1">
            Kirahon, Misamis Oriental
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#191815] dark:text-[#F3F1EB]">
            Spare Parts Consumed
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1.5 max-w-2xl">
            Review itemized spare parts receipts per completed work order (including combined revision parts), monitor remaining stock, and export directly to PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] text-[#191815] dark:text-[#F3F1EB] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Spare Parts &amp; Inventory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <ManagerSparePartsSection
        partsConsumption={partsConsumption}
        inventoryTransactions={inventoryTransactions}
        workOrders={workOrders}
        managerName={currentUser?.full_name || 'Operations Manager'}
        onSelectWorkOrder={onSelectWorkOrder}
        onNavigateInventory={() => onNavigate('inventory')}
      />
    </div>
  );
};
