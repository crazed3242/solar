import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Package,
  Search,
  CheckCircle2,
  X,
  Calendar,
  Receipt,
  Download,
  FileDown,
  Layers,
} from 'lucide-react';
import { InventoryTransaction, WorkOrder } from '../types';
import { formatCurrency, formatPHTDate, formatPHTDateTime, getStatusBadge } from '../utils/formatters';

export interface SparePartConsumptionRow {
  part_code: string;
  name: string;
  category: string;
  unit: string;
  unit_cost: number;
  quantity_on_hand: number;
  min_threshold: number;
  total_units_consumed: number;
  total_spend: number;
  last_consumed_at?: string | null;
}

interface ManagerSparePartsSectionProps {
  partsConsumption: SparePartConsumptionRow[];
  inventoryTransactions: InventoryTransaction[];
  workOrders: WorkOrder[];
  managerName: string;
  onSelectWorkOrder?: (woId: number) => void;
  onNavigateInventory?: () => void;
}

interface CombinedReceiptPartLine {
  part_code: string;
  part_name: string;
  unit: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  issuanceCount: number;
}

interface IssuancePass {
  passNumber: number;
  label: string;
  timestamp: string;
  performedBy: string;
  totalUnits: number;
  items: InventoryTransaction[];
}

interface WorkOrderReceipt {
  workOrderId: number;
  workOrderCode: string;
  receiptNumber: string;
  title: string;
  equipmentName: string;
  assetId: string;
  status: string;
  completedAt: string;
  completedDateIso: string;
  consumedByNames: string[];
  combinedParts: CombinedReceiptPartLine[];
  rawTransactions: InventoryTransaction[];
  issuancePasses: IssuancePass[];
  hasRevisionsCombined: boolean;
  totalUnits: number;
  totalCost: number;
}

const toPHTIsoDate = (dateInput?: string | null): string => {
  if (!dateInput) return '';
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    return y && m && day ? `${y}-${m}-${day}` : '';
  } catch {
    return '';
  }
};

const formatPHTTimeOnly = (dateInput?: string | null): string => {
  if (!dateInput) return '—';
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '—';
    return (
      new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d) + ' PHT'
    );
  } catch {
    return '—';
  }
};

const formatPHTFullDateTime = (dateInput?: string | null): string => {
  if (!dateInput) return '—';
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '—';
    return (
      new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: 'long',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d) + ' PHT'
    );
  } catch {
    return '—';
  }
};

export const ManagerSparePartsSection: React.FC<ManagerSparePartsSectionProps> = ({
  partsConsumption,
  inventoryTransactions,
  workOrders,
  managerName,
  onSelectWorkOrder,
  onNavigateInventory,
}) => {
  const [viewMode, setViewMode] = useState<'receipts' | 'summary' | 'log'>('receipts');
  const [onlyConsumed, setOnlyConsumed] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedReceiptWoId, setSelectedReceiptWoId] = useState<number | null>(null);
  const [pdfToast, setPdfToast] = useState<string | null>(null);

  const hasDateFilter = Boolean(startDate || endDate);

  const dateRangeLabel = useMemo(() => {
    if (startDate && endDate) return `${startDate} to ${endDate}`;
    if (startDate) return `From ${startDate}`;
    if (endDate) return `Up to ${endDate}`;
    return 'All Dates';
  }, [startDate, endDate]);

  const workOrderById = useMemo(() => {
    const map = new Map<number, WorkOrder>();
    for (const wo of workOrders) {
      map.set(wo.id, wo);
    }
    return map;
  }, [workOrders]);

  // All spare parts actually consumed by Utilities (transaction_type === 'issued' and quantity > 0)
  const consumedTransactions = useMemo(
    () =>
      inventoryTransactions.filter(
        (t) => t.transaction_type === 'issued' && (Number(t.quantity) || 0) > 0
      ),
    [inventoryTransactions]
  );

  // Build ONE receipt per Work Order that actually consumed >= 1 spare part.
  // Work orders with 0 parts consumed are NEVER given a receipt.
  // Parts added during initial submission + any revisions for the same work order are combined into that single receipt.
  const allWorkOrderReceipts = useMemo<WorkOrderReceipt[]>(() => {
    const txnsByWo = new Map<number, InventoryTransaction[]>();
    for (const txn of consumedTransactions) {
      if (!txn.work_order_id) continue;
      const list = txnsByWo.get(txn.work_order_id) || [];
      list.push(txn);
      txnsByWo.set(txn.work_order_id, list);
    }

    const receipts: WorkOrderReceipt[] = [];
    for (const [woId, txns] of txnsByWo.entries()) {
      const chronological = [...txns].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const totalUnits = chronological.reduce((sum, t) => sum + (Number(t.quantity) || 0), 0);
      if (totalUnits <= 0) continue; // Never generate a receipt if 0 parts consumed

      const totalCost = chronological.reduce((sum, t) => sum + (Number(t.total_cost) || 0), 0);
      const wo = workOrderById.get(woId);
      const latestTxn = chronological[chronological.length - 1];
      const workOrderCode = wo?.work_order_code || latestTxn.work_order_code || `WO-${woId}`;
      const completedAt = wo?.actual_completion || latestTxn.created_at;
      const completedDateIso = toPHTIsoDate(completedAt) || toPHTIsoDate(latestTxn.created_at);

      // Combine all parts consumed across initial submission + revisions by part_code
      const partMap = new Map<string, CombinedReceiptPartLine>();
      for (const t of chronological) {
        const key = t.part_code || String(t.part_id);
        const qty = Number(t.quantity) || 0;
        const cost = Number(t.total_cost) || 0;
        const existing = partMap.get(key);
        if (existing) {
          existing.quantity += qty;
          existing.total_cost += cost;
          existing.issuanceCount += 1;
        } else {
          partMap.set(key, {
            part_code: t.part_code || `PART-${t.part_id}`,
            part_name: t.part_name || 'Spare Part',
            unit: t.unit || 'pcs',
            quantity: qty,
            unit_cost: Number(t.unit_cost) || 0,
            total_cost: cost,
            issuanceCount: 1,
          });
        }
      }

      // Detect separate submission passes (e.g. Initial Submission + Revision Submission(s))
      // Transactions recorded within 90 seconds of each other belong to the same submission batch
      const passes: IssuancePass[] = [];
      for (const t of chronological) {
        const tsMs = new Date(t.created_at).getTime();
        const lastPass = passes[passes.length - 1];
        const lastMs = lastPass ? new Date(lastPass.timestamp).getTime() : 0;
        if (lastPass && Math.abs(tsMs - lastMs) <= 90_000) {
          lastPass.items.push(t);
          lastPass.totalUnits += Number(t.quantity) || 0;
          lastPass.timestamp = t.created_at;
        } else {
          const passNum = passes.length + 1;
          passes.push({
            passNumber: passNum,
            label: passNum === 1 ? 'Initial Submission' : `Revision #${passNum - 1}`,
            timestamp: t.created_at,
            performedBy: t.performed_by_name || wo?.technician_name || 'Utilities',
            totalUnits: Number(t.quantity) || 0,
            items: [t],
          });
        }
      }

      const workerSet = new Set<string>();
      for (const t of chronological) {
        if (t.performed_by_name) workerSet.add(t.performed_by_name);
      }
      if (workerSet.size === 0 && wo?.technician_name) {
        workerSet.add(wo.technician_name);
      }

      receipts.push({
        workOrderId: woId,
        workOrderCode,
        receiptNumber: `RCP-${workOrderCode}`,
        title: wo?.problem_description || `Maintenance Work (${workOrderCode})`,
        equipmentName: wo?.equipment_name || 'Plant Equipment',
        assetId: wo?.asset_id || '—',
        status: wo?.status || 'completed_pending_review',
        completedAt,
        completedDateIso,
        consumedByNames: Array.from(workerSet),
        combinedParts: Array.from(partMap.values()).sort((a, b) => b.quantity - a.quantity),
        rawTransactions: [...chronological].reverse(),
        issuancePasses: passes,
        hasRevisionsCombined: passes.length > 1,
        totalUnits,
        totalCost,
      });
    }

    // Sort newest completed/consumed work order first
    return receipts.sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  }, [consumedTransactions, workOrderById]);

  // Apply date range & search filters to Per-Work-Order Receipts
  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allWorkOrderReceipts.filter((r) => {
      if (hasDateFilter) {
        if (!r.completedDateIso) return false;
        if (startDate && r.completedDateIso < startDate) return false;
        if (endDate && r.completedDateIso > endDate) return false;
      }
      if (!q) return true;
      return (
        r.workOrderCode.toLowerCase().includes(q) ||
        r.receiptNumber.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.equipmentName.toLowerCase().includes(q) ||
        r.assetId.toLowerCase().includes(q) ||
        r.consumedByNames.some((n) => n.toLowerCase().includes(q)) ||
        r.combinedParts.some(
          (p) =>
            p.part_code.toLowerCase().includes(q) ||
            p.part_name.toLowerCase().includes(q)
        )
      );
    });
  }, [allWorkOrderReceipts, hasDateFilter, startDate, endDate, searchQuery]);

  // Keep selected work order receipt synced to a valid available receipt
  useEffect(() => {
    if (filteredReceipts.length === 0) {
      setSelectedReceiptWoId(null);
      return;
    }
    const stillExists = filteredReceipts.some((r) => r.workOrderId === selectedReceiptWoId);
    if (!stillExists) {
      setSelectedReceiptWoId(filteredReceipts[0].workOrderId);
    }
  }, [filteredReceipts, selectedReceiptWoId]);

  const activeReceipt = useMemo(
    () => filteredReceipts.find((r) => r.workOrderId === selectedReceiptWoId) || null,
    [filteredReceipts, selectedReceiptWoId]
  );

  // Date-filtered transactions for Summary by Part and All Entries tabs
  const dateFilteredTransactions = useMemo(() => {
    if (!hasDateFilter) return consumedTransactions;
    return consumedTransactions.filter((t) => {
      const wo = t.work_order_id ? workOrderById.get(t.work_order_id) : undefined;
      const effectiveDate = toPHTIsoDate(wo?.actual_completion || t.created_at);
      if (!effectiveDate) return false;
      if (startDate && effectiveDate < startDate) return false;
      if (endDate && effectiveDate > endDate) return false;
      return true;
    });
  }, [consumedTransactions, hasDateFilter, startDate, endDate, workOrderById]);

  // Summary by Part
  const effectivePartsSummary = useMemo(() => {
    const txnsByPartCode = new Map<string, InventoryTransaction[]>();
    for (const txn of dateFilteredTransactions) {
      const key = txn.part_code || '';
      if (!key) continue;
      const list = txnsByPartCode.get(key) || [];
      list.push(txn);
      txnsByPartCode.set(key, list);
    }

    return partsConsumption
      .map((part) => {
        const partTxns = txnsByPartCode.get(part.part_code) || [];
        const latestTxnDate =
          partTxns
            .map((t) => t.created_at)
            .filter(Boolean)
            .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

        if (hasDateFilter) {
          const periodUnits = partTxns.reduce((sum, t) => sum + (Number(t.quantity) || 0), 0);
          const periodSpend = partTxns.reduce((sum, t) => sum + (Number(t.total_cost) || 0), 0);
          return {
            ...part,
            total_units_consumed: periodUnits,
            total_spend: periodSpend,
            last_consumed_at: latestTxnDate,
          };
        }

        return {
          ...part,
          last_consumed_at: part.last_consumed_at || latestTxnDate,
        };
      })
      .sort((a, b) => (Number(b.total_units_consumed) || 0) - (Number(a.total_units_consumed) || 0));
  }, [partsConsumption, dateFilteredTransactions, hasDateFilter]);

  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectivePartsSummary.filter((p) => {
      if (onlyConsumed && (Number(p.total_units_consumed) || 0) <= 0) return false;
      if (!q) return true;
      return (
        p.part_code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [effectivePartsSummary, onlyConsumed, searchQuery]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dateFilteredTransactions;
    return dateFilteredTransactions.filter(
      (t) =>
        (t.part_code || '').toLowerCase().includes(q) ||
        (t.part_name || '').toLowerCase().includes(q) ||
        (t.work_order_code || '').toLowerCase().includes(q) ||
        (t.performed_by_name || '').toLowerCase().includes(q) ||
        formatPHTDate(t.created_at).toLowerCase().includes(q)
    );
  }, [dateFilteredTransactions, searchQuery]);

  const totals = useMemo(() => {
    const totalUnits = effectivePartsSummary.reduce(
      (sum, p) => sum + (Number(p.total_units_consumed) || 0),
      0
    );
    const totalSpend = effectivePartsSummary.reduce(
      (sum, p) => sum + (Number(p.total_spend) || 0),
      0
    );
    const lowStockCount = effectivePartsSummary.filter(
      (p) => (Number(p.quantity_on_hand) || 0) <= (Number(p.min_threshold) || 0)
    ).length;
    return { totalUnits, totalSpend, lowStockCount };
  }, [effectivePartsSummary]);

  const showToast = (msg: string) => {
    setPdfToast(msg);
  };

  // Direct PDF Export: Single Work Order Receipt (ONLY the parts consumed by that single work order, combined across revisions)
  const handleDownloadWorkOrderReceiptPDF = (receipt: WorkOrderReceipt) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(25, 24, 21);
    doc.text('KIRAHON SOLAR POWER PLANT', 40, 44);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(92, 90, 84);
    doc.text('Work Order Spare Parts Consumption Receipt', 40, 61);

    doc.setDrawColor(230, 228, 221);
    doc.line(40, 72, pageWidth - 40, 72);

    // Receipt Metadata (2 columns)
    doc.setFontSize(9);
    doc.setTextColor(25, 24, 21);
    doc.setFont('helvetica', 'bold');
    doc.text('Receipt No.:', 40, 92);
    doc.text('Work Order:', 40, 108);
    doc.text('Equipment:', 40, 124);
    doc.text('Work Title:', 40, 140);

    doc.setFont('helvetica', 'normal');
    doc.text(receipt.receiptNumber, 110, 92);
    doc.text(receipt.workOrderCode, 110, 108);
    doc.text(`${receipt.equipmentName} (${receipt.assetId})`, 110, 124);
    const titleLines = doc.splitTextToSize(receipt.title, 200);
    doc.text(titleLines[0] || receipt.title, 110, 140);

    doc.setFont('helvetica', 'bold');
    doc.text('Completed:', 330, 92);
    doc.text('Consumed By:', 330, 108);
    doc.text('Prepared By:', 330, 124);
    doc.text('Exported:', 330, 140);

    doc.setFont('helvetica', 'normal');
    doc.text(formatPHTDateTime(receipt.completedAt), 400, 92);
    doc.text(receipt.consumedByNames.join(', ') || 'Utilities', 400, 108);
    doc.text(managerName || 'Operations Manager', 400, 124);
    doc.text(formatPHTDateTime(new Date().toISOString()), 400, 140);

    let tableStartY = 162;
    if (receipt.hasRevisionsCombined) {
      doc.setFillColor(254, 247, 236);
      doc.setDrawColor(244, 217, 176);
      doc.roundedRect(40, 152, pageWidth - 80, 22, 4, 4, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(154, 78, 11);
      doc.text(
        `Combined Receipt: Includes all spare parts consumed across ${receipt.issuancePasses.length} submissions (initial report + revision).`,
        48,
        166
      );
      tableStartY = 186;
    }

    // Combined Itemized Parts Table (ONLY this work order's parts)
    autoTable(doc, {
      startY: tableStartY,
      head: [['Part Code', 'Spare Part Name', 'Quantity Consumed', 'Unit Cost', 'Line Total']],
      body: [
        ...receipt.combinedParts.map((p) => [
          p.part_code,
          p.part_name,
          `${p.quantity} ${p.unit}`,
          formatCurrency(p.unit_cost),
          formatCurrency(p.total_cost),
        ]),
        [
          'WORK ORDER TOTAL',
          `${receipt.combinedParts.length} unique part(s)`,
          `${receipt.totalUnits} unit(s)`,
          '',
          formatCurrency(receipt.totalCost),
        ],
      ],
      styles: { fontSize: 9, cellPadding: 6, textColor: [25, 24, 21] },
      headStyles: { fillColor: [25, 24, 21], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === receipt.combinedParts.length) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = [245, 244, 240];
        }
      },
    });

    // If revisions were combined, include submission pass breakdown below for audit clarity
    if (receipt.hasRevisionsCombined) {
      const afterMainY = ((doc as any).lastAutoTable?.finalY || tableStartY + 120) + 22;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(25, 24, 21);
      doc.text('Combined Submission Breakdown (Initial + Revision)', 40, afterMainY);

      autoTable(doc, {
        startY: afterMainY + 8,
        head: [['Submission', 'Date & Time (PHT)', 'Consumed By', 'Items Added']],
        body: receipt.issuancePasses.map((pass) => [
          pass.label,
          formatPHTDateTime(pass.timestamp),
          pass.performedBy,
          pass.items.map((it) => `${it.part_code} (${it.quantity} ${it.unit})`).join(', '),
        ]),
        styles: { fontSize: 8.5, cellPadding: 5, textColor: [60, 58, 54] },
        headStyles: { fillColor: [92, 90, 84], textColor: [255, 255, 255] },
      });
    }

    const safeCode = receipt.workOrderCode.replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `Parts_Receipt_${safeCode}.pdf`;
    doc.save(filename);
    showToast(`Downloaded PDF receipt: ${filename}`);
  };

  // Direct PDF Export: Complete Spare Parts Consumed Report (Per-Work Receipts + Part Summary)
  const handleExportFullReportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const todayIso = toPHTIsoDate(new Date().toISOString()) || new Date().toISOString().slice(0, 10);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(25, 24, 21);
    doc.text('KIRAHON SOLAR POWER PLANT — SPARE PARTS CONSUMED REPORT', 40, 42);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(92, 90, 84);
    doc.text(
      `Period: ${dateRangeLabel}   |   Work Orders with Parts Consumed: ${filteredReceipts.length}   |   Total Units Consumed: ${totals.totalUnits}   |   Total Spend: ${formatCurrency(totals.totalSpend)}`,
      40,
      60
    );
    doc.text(
      `Prepared By: ${managerName || 'Operations Manager'}   |   Generated: ${formatPHTDateTime(new Date().toISOString())}`,
      40,
      74
    );

    // Section 1: Per-Work-Order Receipts (only work orders that actually consumed parts)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(25, 24, 21);
    doc.text(`1. Work Order Spare Parts Receipts (${filteredReceipts.length})`, 40, 98);

    if (filteredReceipts.length > 0) {
      autoTable(doc, {
        startY: 106,
        head: [
          [
            'Receipt No.',
            'Completed Date & Time (PHT)',
            'Work Order',
            'Equipment',
            'Parts Consumed (Combined per Work)',
            'Consumed By',
            'Total Units',
            'Total Cost',
          ],
        ],
        body: [
          ...filteredReceipts.map((r) => [
            r.receiptNumber,
            formatPHTDateTime(r.completedAt),
            r.workOrderCode,
            `${r.equipmentName} (${r.assetId})`,
            r.combinedParts
              .map((p) => `${p.part_name} (${p.quantity} ${p.unit})`)
              .join('; ') + (r.hasRevisionsCombined ? ' [Includes Revision]' : ''),
            r.consumedByNames.join(', ') || 'Utilities',
            String(r.totalUnits),
            formatCurrency(r.totalCost),
          ]),
          [
            'TOTAL',
            `${filteredReceipts.length} work order receipt(s)`,
            '',
            '',
            '',
            '',
            String(filteredReceipts.reduce((s, r) => s + r.totalUnits, 0)),
            formatCurrency(filteredReceipts.reduce((s, r) => s + r.totalCost, 0)),
          ],
        ],
        styles: { fontSize: 8, cellPadding: 4.5, textColor: [25, 24, 21] },
        headStyles: { fillColor: [25, 24, 21], textColor: [255, 255, 255] },
        columnStyles: {
          6: { halign: 'right' },
          7: { halign: 'right' },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.row.index === filteredReceipts.length) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [245, 244, 240];
          }
        },
      });
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(133, 130, 122);
      doc.text('No spare parts were consumed by any work order in the selected period.', 40, 118);
    }

    // Section 2: Summary by Spare Part
    const summaryParts = filteredParts.length > 0 ? filteredParts : effectivePartsSummary;
    const afterReceiptsY = ((doc as any).lastAutoTable?.finalY || 130) + 26;
    const pageHeight = doc.internal.pageSize.getHeight();
    let section2Y = afterReceiptsY;
    if (section2Y > pageHeight - 140) {
      doc.addPage();
      section2Y = 44;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(25, 24, 21);
    doc.text(`2. Spare Parts Inventory & Consumption Summary (${summaryParts.length})`, 40, section2Y);

    autoTable(doc, {
      startY: section2Y + 8,
      head: [
        [
          'Part Code',
          'Spare Part',
          'Category',
          'Units Consumed',
          'Last Consumed (PHT)',
          'Remaining Stock',
          'Unit Cost',
          'Total Spend',
          'Stock Status',
        ],
      ],
      body: summaryParts.map((p) => {
        const onHand = Number(p.quantity_on_hand) || 0;
        const minThresh = Number(p.min_threshold) || 0;
        const status = onHand === 0 ? 'Out of Stock' : onHand <= minThresh ? 'Low Stock' : 'In Stock';
        return [
          p.part_code,
          p.name,
          p.category,
          `${Number(p.total_units_consumed) || 0} ${p.unit}`,
          p.last_consumed_at ? formatPHTDateTime(p.last_consumed_at) : '—',
          `${onHand} ${p.unit}`,
          formatCurrency(p.unit_cost),
          formatCurrency(p.total_spend),
          status,
        ];
      }),
      styles: { fontSize: 8, cellPadding: 4.5, textColor: [25, 24, 21] },
      headStyles: { fillColor: [25, 24, 21], textColor: [255, 255, 255] },
      columnStyles: {
        3: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
      },
    });

    const rangeSlug =
      startDate && endDate
        ? `${startDate}_to_${endDate}`
        : startDate
          ? `from_${startDate}`
          : endDate
            ? `until_${endDate}`
            : todayIso;
    const filename = `Spare_Parts_Consumed_Report_${rangeSlug}.pdf`;
    doc.save(filename);
    showToast(`Downloaded PDF report: ${filename}`);
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)] overflow-hidden">
      {/* Header & Direct PDF Export */}
      <div className="px-6 py-4 border-b border-[#EFECE6] dark:border-[#2A2824] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#B45309] dark:text-[#F5B041]" />
            <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
              Spare Parts Consumed
            </h2>
          </div>
          <p className="text-xs text-[#85827A] dark:text-[#8C877E] mt-0.5">
            One itemized receipt per work order that consumed spare parts (combining initial and revision usage). Export directly to PDF anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportFullReportPDF}
            disabled={effectivePartsSummary.length === 0 && filteredReceipts.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* PDF Download Confirmation */}
      {pdfToast && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-xl bg-[#EEF8F2] dark:bg-[#13291D] border border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8] text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-medium">{pdfToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setPdfToast(null)}
            className="opacity-80 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss confirmation"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFECE6] dark:divide-[#2A2824] border-b border-[#EFECE6] dark:border-[#2A2824] bg-[#FAF9F6]/70 dark:bg-[#1D1C19]/60">
        <div className="px-6 py-3.5">
          <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
            Total Units Consumed {hasDateFilter ? '(Filtered)' : ''}
          </div>
          <div className="font-serif text-xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-0.5 tabular-nums">
            {totals.totalUnits}
          </div>
        </div>
        <div className="px-6 py-3.5">
          <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
            Work Order Receipts
          </div>
          <div className="font-serif text-xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-0.5 tabular-nums">
            {filteredReceipts.length}{' '}
            <span className="text-xs font-sans font-normal text-[#85827A]">
              {filteredReceipts.length === 1 ? 'work order' : 'work orders'}
            </span>
          </div>
        </div>
        <div className="px-6 py-3.5">
          <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
            Total Spare Parts Spend
          </div>
          <div className="font-serif text-xl font-semibold text-[#191815] dark:text-[#F3F1EB] mt-0.5 tabular-nums">
            {formatCurrency(totals.totalSpend)}
          </div>
        </div>
        <div className="px-6 py-3.5">
          <div className="text-[11px] font-medium text-[#85827A] dark:text-[#8C877E]">
            Low-Stock Alerts
          </div>
          <div
            className={`font-serif text-xl font-semibold mt-0.5 tabular-nums ${
              totals.lowStockCount > 0
                ? 'text-[#B42318] dark:text-[#FCA5A5]'
                : 'text-[#156B3E] dark:text-[#6EE7A8]'
            }`}
          >
            {totals.lowStockCount}
          </div>
        </div>
      </div>

      {/* Controls Bar (View Toggle, Date Range Filter, Search) */}
      <div className="px-6 py-3 border-b border-[#EFECE6] dark:border-[#2A2824] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-lg border border-[#DFDDD5] dark:border-[#3A3731] bg-[#FAF9F6] dark:bg-[#1D1C19] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('receipts')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                viewMode === 'receipts'
                  ? 'bg-white dark:bg-[#2A2824] text-[#191815] dark:text-[#F3F1EB] shadow-xs'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Work Order Receipts ({filteredReceipts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                viewMode === 'summary'
                  ? 'bg-white dark:bg-[#2A2824] text-[#191815] dark:text-[#F3F1EB] shadow-xs'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
            >
              Summary by Part ({effectivePartsSummary.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('log')}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                viewMode === 'log'
                  ? 'bg-white dark:bg-[#2A2824] text-[#191815] dark:text-[#F3F1EB] shadow-xs'
                  : 'text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB]'
              }`}
            >
              All Entries ({dateFilteredTransactions.length})
            </button>
          </div>

          {viewMode === 'summary' && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer select-none ml-1">
              <input
                type="checkbox"
                checked={onlyConsumed}
                onChange={(e) => setOnlyConsumed(e.target.checked)}
                className="rounded border-[#DFDDD5] dark:border-[#3A3731] accent-[#191815] dark:accent-[#F3F1EB]"
              />
              <span>Consumed only</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Range Filter */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#DFDDD5] dark:border-[#3A3731] text-xs">
            <Calendar className="w-3.5 h-3.5 text-[#85827A] shrink-0" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Filter from date"
              className="bg-transparent text-xs text-[#191815] dark:text-[#F3F1EB] focus:outline-none"
            />
            <span className="text-[#85827A]">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Filter to date"
              className="bg-transparent text-xs text-[#191815] dark:text-[#F3F1EB] focus:outline-none"
            />
            {hasDateFilter && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="ml-1 text-[11px] font-medium text-[#B45309] dark:text-[#F5B041] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#85827A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                viewMode === 'receipts'
                  ? 'Search WO, equipment, part...'
                  : viewMode === 'summary'
                    ? 'Filter part code or name...'
                    : 'Filter work order, worker, part...'
              }
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#DFDDD5] dark:border-[#3A3731] text-xs text-[#191815] dark:text-[#F3F1EB] placeholder:text-[#85827A] focus:outline-none focus:border-[#191815] dark:focus:border-[#F3F1EB]"
            />
          </div>

          {onNavigateInventory && (
            <button
              type="button"
              onClick={onNavigateInventory}
              className="text-xs font-medium text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] whitespace-nowrap cursor-pointer"
            >
              Manage Stock →
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'receipts' ? (
        filteredReceipts.length === 0 ? (
          <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            {hasDateFilter || searchQuery.trim()
              ? 'No work order spare parts receipts match your filter.'
              : 'No work order receipts yet. A receipt is created automatically whenever Utilities consumes at least one spare part on a work order (work orders with no parts used do not generate receipts).'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#EFECE6] dark:divide-[#2A2824]">
            {/* Left: Selectable Per-Work-Order Receipts List */}
            <div className="lg:col-span-4 bg-[#FAF9F6]/60 dark:bg-[#1D1C19]/50">
              <div className="px-4 py-3 border-b border-[#EFECE6] dark:border-[#2A2824] flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#85827A] dark:text-[#8C877E]">
                  Work Order Receipts ({filteredReceipts.length})
                </span>
              </div>
              <div className="divide-y divide-[#EFECE6] dark:divide-[#2A2824] max-h-[580px] overflow-y-auto">
                {filteredReceipts.map((receipt) => {
                  const isSelected = activeReceipt?.workOrderId === receipt.workOrderId;
                  return (
                    <button
                      key={receipt.workOrderId}
                      type="button"
                      onClick={() => setSelectedReceiptWoId(receipt.workOrderId)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-white dark:bg-[#22211E] border-l-2 border-l-[#B45309] dark:border-l-[#F5B041]'
                          : 'hover:bg-white/70 dark:hover:bg-[#262421]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-semibold text-xs text-[#191815] dark:text-[#F3F1EB]">
                            {receipt.workOrderCode}
                          </span>
                          {receipt.hasRevisionsCombined && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
                              Revised
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] truncate">
                          {receipt.equipmentName}
                        </div>
                        <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E] tabular-nums">
                          {formatPHTDateTime(receipt.completedAt)}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-mono font-semibold text-[#191815] dark:text-[#F3F1EB]">
                          {formatCurrency(receipt.totalCost)}
                        </div>
                        <div className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
                          {receipt.totalUnits} {receipt.totalUnits === 1 ? 'part' : 'parts'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Official Itemized Per-Work-Order Receipt */}
            <div className="lg:col-span-8 p-6 space-y-5">
              {activeReceipt && (() => {
                const statusBadge = getStatusBadge(activeReceipt.status);
                return (
                  <>
                    {/* Receipt Top Slip Header */}
                    <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#E6E4DD] dark:border-[#302E2A] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wide text-[#B45309] dark:text-[#F5B041] font-semibold">
                            <Receipt className="w-3.5 h-3.5" />
                            <span>{activeReceipt.receiptNumber}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
                          >
                            {statusBadge.label}
                          </span>
                          {activeReceipt.hasRevisionsCombined && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
                              <Layers className="w-3 h-3" />
                              Combined across {activeReceipt.issuancePasses.length} submissions
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {onSelectWorkOrder ? (
                            <button
                              type="button"
                              onClick={() => onSelectWorkOrder(activeReceipt.workOrderId)}
                              className="font-serif text-xl font-semibold text-[#191815] dark:text-[#F3F1EB] hover:text-[#B45309] dark:hover:text-[#F5B041] hover:underline cursor-pointer text-left"
                            >
                              {activeReceipt.workOrderCode} — {activeReceipt.equipmentName}
                            </button>
                          ) : (
                            <h3 className="font-serif text-xl font-semibold text-[#191815] dark:text-[#F3F1EB]">
                              {activeReceipt.workOrderCode} — {activeReceipt.equipmentName}
                            </h3>
                          )}
                        </div>

                        <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] space-y-0.5">
                          <div>
                            Completed:{' '}
                            <strong className="font-mono text-[#191815] dark:text-[#F3F1EB]">
                              {formatPHTFullDateTime(activeReceipt.completedAt)}
                            </strong>
                          </div>
                          <div>
                            Asset ID:{' '}
                            <span className="font-mono text-[#191815] dark:text-[#F3F1EB]">
                              {activeReceipt.assetId}
                            </span>{' '}
                            · Consumed By:{' '}
                            <span className="text-[#191815] dark:text-[#F3F1EB] font-medium">
                              {activeReceipt.consumedByNames.join(', ') || 'Utilities'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadWorkOrderReceiptPDF(activeReceipt)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF Receipt</span>
                        </button>
                      </div>
                    </div>

                    {/* Itemized Combined Parts Table for THIS Work Order Only */}
                    <div className="rounded-xl border border-[#E6E4DD] dark:border-[#302E2A] overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                            <tr>
                              <th className="px-4 py-2.5">Part Code</th>
                              <th className="px-4 py-2.5">Spare Part</th>
                              <th className="px-4 py-2.5 text-right">Qty Consumed</th>
                              <th className="px-4 py-2.5 text-right">Unit Cost</th>
                              <th className="px-4 py-2.5 text-right">Line Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                            {activeReceipt.combinedParts.map((item) => (
                              <tr key={item.part_code} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623]">
                                <td className="px-4 py-2.5 font-mono font-medium text-[#B45309] dark:text-[#F5B041] whitespace-nowrap">
                                  {item.part_code}
                                </td>
                                <td className="px-4 py-2.5">
                                  <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">
                                    {item.part_name}
                                  </div>
                                  {item.issuanceCount > 1 && (
                                    <div className="text-[10px] text-[#9A4E0B] dark:text-[#F6B966]">
                                      Combined from {item.issuanceCount} issuances (initial + revision)
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums whitespace-nowrap">
                                  {item.quantity} {item.unit}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono text-[#5C5A54] dark:text-[#B4AFA6] tabular-nums whitespace-nowrap">
                                  {formatCurrency(item.unit_cost)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums whitespace-nowrap">
                                  {formatCurrency(item.total_cost)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-[#FAF9F6] dark:bg-[#1D1C19] border-t border-[#E6E4DD] dark:border-[#302E2A] font-semibold">
                            <tr>
                              <td colSpan={2} className="px-4 py-3 text-[#191815] dark:text-[#F3F1EB]">
                                Work Order Receipt Total ({activeReceipt.workOrderCode})
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB]">
                                {activeReceipt.totalUnits} {activeReceipt.totalUnits === 1 ? 'unit' : 'units'}
                              </td>
                              <td className="px-4 py-3" />
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#156B3E] dark:text-[#6EE7A8]">
                                {formatCurrency(activeReceipt.totalCost)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* Combined Submission History (shown whenever parts were added during revision) */}
                    {activeReceipt.hasRevisionsCombined && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-[#5C5A54] dark:text-[#B4AFA6]">
                          Combined Submission History (Initial + Revision Parts Merged Above)
                        </h4>
                        <div className="space-y-2">
                          {activeReceipt.issuancePasses.map((pass) => (
                            <div
                              key={pass.passNumber}
                              className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1D1C19] border border-[#EFECE6] dark:border-[#2A2824] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-[#191815] dark:text-[#F3F1EB]">
                                    {pass.label}
                                  </span>
                                  <span className="text-[11px] text-[#85827A] dark:text-[#8C877E]">
                                    by {pass.performedBy}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#5C5A54] dark:text-[#B4AFA6]">
                                  {pass.items
                                    .map((it) => `${it.part_name} (${it.quantity} ${it.unit})`)
                                    .join(', ')}
                                </div>
                              </div>
                              <div className="text-right shrink-0 font-mono text-[11px] text-[#85827A] dark:text-[#8C877E] tabular-nums">
                                {formatPHTDateTime(pass.timestamp)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        )
      ) : viewMode === 'summary' ? (
        filteredParts.length === 0 ? (
          <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
            {onlyConsumed
              ? 'No spare parts were consumed in this date range. Uncheck "Consumed only" or clear the date filter to view all registered spare parts.'
              : 'No spare parts match your filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
                <tr>
                  <th className="px-5 py-3">Part Code</th>
                  <th className="px-5 py-3">Spare Part &amp; Category</th>
                  <th className="px-5 py-3 text-right">Units Consumed</th>
                  <th className="px-5 py-3">Last Consumed Date</th>
                  <th className="px-5 py-3 text-right">Remaining Stock</th>
                  <th className="px-5 py-3 text-right">Unit Cost</th>
                  <th className="px-5 py-3 text-right">Total Spend</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
                {filteredParts.map((part) => {
                  const consumed = Number(part.total_units_consumed) || 0;
                  const onHand = Number(part.quantity_on_hand) || 0;
                  const minThresh = Number(part.min_threshold) || 0;
                  const isOut = onHand === 0;
                  const isLow = !isOut && onHand <= minThresh;

                  return (
                    <tr
                      key={part.part_code}
                      className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors"
                    >
                      <td className="px-5 py-3 font-mono font-medium text-[#B45309] dark:text-[#F5B041] whitespace-nowrap">
                        {part.part_code}
                      </td>
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{part.name}</div>
                        <div className="text-[11px] text-[#85827A] dark:text-[#8C877E]">{part.category}</div>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            consumed > 0
                              ? 'font-semibold text-[#191815] dark:text-[#F3F1EB]'
                              : 'text-[#85827A] dark:text-[#8C877E]'
                          }
                        >
                          {consumed} {part.unit}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-[#5C5A54] dark:text-[#B4AFA6] whitespace-nowrap tabular-nums">
                        {part.last_consumed_at ? (
                          <div>
                            <div className="text-[#191815] dark:text-[#F3F1EB] font-medium">
                              {formatPHTDate(part.last_consumed_at)}
                            </div>
                            <div className="text-[10px] text-[#85827A] dark:text-[#8C877E]">
                              {formatPHTTimeOnly(part.last_consumed_at)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#85827A] dark:text-[#8C877E]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6] whitespace-nowrap">
                        {onHand} {part.unit}
                        <span className="text-[10px] text-[#85827A] block">Min: {minThresh}</span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-[#5C5A54] dark:text-[#B4AFA6] whitespace-nowrap">
                        {formatCurrency(part.unit_cost)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium text-[#191815] dark:text-[#F3F1EB] whitespace-nowrap">
                        {formatCurrency(part.total_spend)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {isOut ? (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525]">
                            Out of Stock
                          </span>
                        ) : isLow ? (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border border-[#F4D9B0] dark:border-[#4D3418]">
                            Low Stock
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border border-[#C5E8D4] dark:border-[#1F4A33]">
                            In Stock
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : filteredLogs.length === 0 ? (
        <div className="p-10 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          {hasDateFilter || searchQuery.trim()
            ? 'No spare part consumption entries match your filter.'
            : 'No spare part consumption entries recorded yet. When Utilities submit maintenance reports with parts used, each entry appears here.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-5 py-3">Date &amp; Time Consumed</th>
                <th className="px-5 py-3">Work Order</th>
                <th className="px-5 py-3">Spare Part</th>
                <th className="px-5 py-3 text-right">Qty Consumed</th>
                <th className="px-5 py-3 text-right">Total Cost</th>
                <th className="px-5 py-3">Consumed By (Utilities)</th>
                <th className="px-5 py-3 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                  <td className="px-5 py-3 font-mono whitespace-nowrap tabular-nums">
                    <div className="text-[#191815] dark:text-[#F3F1EB] font-medium">
                      {formatPHTDate(log.created_at)}
                    </div>
                    <div className="text-[10px] text-[#85827A] dark:text-[#8C877E]">
                      {formatPHTTimeOnly(log.created_at)}
                    </div>
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap">
                    {log.work_order_id && onSelectWorkOrder ? (
                      <button
                        type="button"
                        onClick={() => onSelectWorkOrder(log.work_order_id!)}
                        className="font-mono font-medium text-[#B45309] dark:text-[#F5B041] hover:underline cursor-pointer"
                      >
                        {log.work_order_code || `WO-${log.work_order_id}`}
                      </button>
                    ) : (
                      <span className="font-mono text-[#85827A]">{log.work_order_code || '—'}</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{log.part_name}</div>
                    <div className="text-[11px] font-mono text-[#85827A] dark:text-[#8C877E]">{log.part_code}</div>
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-[#191815] dark:text-[#F3F1EB] tabular-nums whitespace-nowrap">
                    {log.quantity} {log.unit}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-[#191815] dark:text-[#F3F1EB] whitespace-nowrap">
                    {formatCurrency(log.total_cost)}
                  </td>
                  <td className="px-5 py-3 text-[#5C5A54] dark:text-[#B4AFA6]">
                    {log.performed_by_name || '—'}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    {log.work_order_id && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReceiptWoId(log.work_order_id!);
                          setViewMode('receipts');
                        }}
                        className="text-[11px] font-medium text-[#B45309] dark:text-[#F5B041] hover:underline cursor-pointer"
                      >
                        View Work Receipt →
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
