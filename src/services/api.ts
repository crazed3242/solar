import { supabaseService, DEFAULT_SYSTEM_CONFIG } from './supabaseService';
import {
  User,
  Equipment,
  WorkOrder,
  PartInventory,
  InventoryTransaction,
  MaintenanceSchedule,
  ChecklistTemplate,
  NotificationItem,
  AuditLogItem,
  DailyActivityItem,
  ACIDTestResult,
  WorkOrderCollaborator,
  IssueReport,
  IssueAttachment,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  SystemConfig,
  SystemAnnouncement,
  AnnouncementPriority,
  AnnouncementAudience,
} from '../types';

async function parseJsonResponse<T = any>(res: Response, fallbackError: string): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data && typeof data === 'object' && 'error' in data && (data as any).error) || fallbackError);
  }
  return data as T;
}

export const api = {
  // Auth
  login: async (usernameOrEmail: string, password?: string): Promise<{ user: User }> => {
    // Try Supabase directly first
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.login(usernameOrEmail, password);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') {
        throw err;
      }
    }

    // Backend proxy fallback
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: usernameOrEmail,
        email: usernameOrEmail,
        password: password ?? '',
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Login failed');
    }
    return res.json();
  },

  switchDemoUser: async (_userId: number): Promise<{ user: User }> => {
    throw new Error('Direct account switching is disabled. Please log out first.');
  },

  getUsersList: async (): Promise<User[]> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.getUsersList();
      }
    } catch {}
    const res = await fetch('/api/auth/users-list');
    return parseJsonResponse<User[]>(res, 'Failed to load users list');
  },

  // Users
  getUsers: async (): Promise<User[]> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.getUsers();
      }
    } catch {}
    const res = await fetch('/api/users');
    return parseJsonResponse<User[]>(res, 'Failed to load users');
  },

  createUser: async (userData: any): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.createUser(userData);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create user');
    }
    return res.json();
  },

  updateUserStatus: async (userId: number, status: 'active' | 'pending' | 'deactivated'): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.updateUserStatus(userId, status);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/users/${userId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    return parseJsonResponse(res, 'Failed to update user status');
  },

  deleteUser: async (userId: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        await supabaseService.deleteUser(userId);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/users/${userId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete user');
    }
    return res.json();
  },

  // Equipment
  getEquipment: async (filters?: { category?: string; status?: string; search?: string }): Promise<Equipment[]> => {
    try {
      if (await supabaseService.isTableReady('equipment')) {
        return await supabaseService.getEquipment(filters);
      }
    } catch {}

    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    const res = await fetch(`/api/equipment?${params.toString()}`);
    return parseJsonResponse<Equipment[]>(res, 'Failed to load equipment');
  },

  getEquipmentHistory: async (id: number): Promise<{
    equipment: Equipment;
    workOrders: WorkOrder[];
    partsUsed: any[];
    totalRepairs: number;
    totalDowntime: number;
  }> => {
    try {
      if (await supabaseService.isTableReady('equipment')) {
        return await supabaseService.getEquipmentHistory(id);
      }
    } catch {}

    const res = await fetch(`/api/equipment/${id}/history`);
    return parseJsonResponse(res, 'Failed to load equipment maintenance history');
  },

  createEquipment: async (data: any): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('equipment')) {
        return await supabaseService.createEquipment(data);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/equipment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create equipment');
    }
    return res.json();
  },

  deleteEquipment: async (equipmentId: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('equipment')) {
        await supabaseService.deleteEquipment(equipmentId);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/equipment/${equipmentId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete equipment');
    }
    return res.json();
  },

  // Work Orders
  getWorkOrders: async (filters?: {
    status?: string;
    type?: string;
    technicianId?: number;
    equipmentId?: number;
    search?: string;
    unassigned?: boolean;
  }): Promise<WorkOrder[]> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.getWorkOrders(filters);
      }
    } catch {}

    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.type) params.append('type', filters.type);
    if (filters?.technicianId) params.append('technicianId', String(filters.technicianId));
    if (filters?.equipmentId) params.append('equipmentId', String(filters.equipmentId));
    if (filters?.search) params.append('search', filters.search);
    if (filters?.unassigned) params.append('unassigned', 'true');
    const res = await fetch(`/api/work-orders?${params.toString()}`);
    return parseJsonResponse<WorkOrder[]>(res, 'Failed to load work orders');
  },

  getWorkOrder: async (id: number): Promise<WorkOrder> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.getWorkOrder(id);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}`);
    if (!res.ok) {
      const notFoundErr = new Error('Work order not found') as Error & { code?: string };
      notFoundErr.code = res.status === 404 ? 'NOT_FOUND' : undefined;
      throw notFoundErr;
    }
    return res.json();
  },

  createWorkOrder: async (data: any): Promise<{ id: number; work_order_code: string }> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.createWorkOrder(data);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create work order');
    }
    return res.json();
  },

  assignTechnician: async (id: number, technician_id: number, assigned_by_id: number, notes?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.assignWorkOrder(id, technician_id, assigned_by_id, notes);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ technician_id, assigned_by_id, notes }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Assignment failed');
    }
    return res.json();
  },

  unassignWorkOrder: async (workOrderId: number, changedById: number, notes?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.unassignWorkOrder(workOrderId, changedById, notes);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${workOrderId}/unassign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ changed_by_id: changedById, notes }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to remove assignment');
    }
    return res.json();
  },

  deleteWorkOrder: async (workOrderId: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        await supabaseService.deleteWorkOrder(workOrderId);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${workOrderId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to delete work order');
    }
    return res.json();
  },

  acceptWorkOrder: async (id: number, technician_id: number): Promise<{ success: boolean; message?: string; work_order_code?: string }> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        await supabaseService.acceptWorkOrder(id, technician_id);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ technician_id }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to accept work order');
    }
    return res.json();
  },

  acknowledgeAssignment: async (id: number, technician_id: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.acknowledgeAssignment(id, technician_id);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/acknowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ technician_id }),
    });
    return parseJsonResponse(res, 'Acknowledgment failed');
  },

  startWork: async (id: number, technician_id: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.startWork(id, technician_id);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ technician_id }),
    });
    return parseJsonResponse(res, 'Failed to start work');
  },

  holdWork: async (id: number, user_id: number, reason: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.holdWork(id, user_id, reason);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/hold`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id, reason }),
    });
    return parseJsonResponse(res, 'Failed to place work order on hold');
  },

  submitMaintenanceReport: async (id: number, reportData: any): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.submitMaintenanceReport(id, reportData);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/submit-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reportData),
    });
    return parseJsonResponse(res, 'Failed to submit report');
  },

  reviewReport: async (id: number, reviewer_id: number, action: 'approved' | 'revision_required', review_comments?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.reviewReport(id, reviewer_id, action, review_comments);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewer_id, action, review_comments }),
    });
    return parseJsonResponse(res, 'Review failed');
  },

  closeWorkOrder: async (id: number, user_id: number, notes?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.closeWorkOrder(id, user_id, notes);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${id}/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id, notes }),
    });
    return parseJsonResponse(res, 'Failed to close work order');
  },

  // Daily Activity Monitoring
  getDailyActivity: async (filters?: {
    date?: string;
    technicianId?: string;
    equipmentId?: string;
    type?: string;
    status?: string;
    location?: string;
  }): Promise<{
    activities: DailyActivityItem[];
    summary: {
      totalRecords: number;
      totalLaborHours: number;
      completedCount: number;
      pendingReviewCount: number;
    };
  }> => {
    try {
      if (await supabaseService.isTableReady('maintenance_reports')) {
        return await supabaseService.getDailyActivity(filters);
      }
    } catch {}

    const params = new URLSearchParams();
    if (filters?.date) params.append('date', filters.date);
    if (filters?.technicianId) params.append('technicianId', filters.technicianId);
    if (filters?.equipmentId) params.append('equipmentId', filters.equipmentId);
    if (filters?.type) params.append('type', filters.type);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.location) params.append('location', filters.location);
    const res = await fetch(`/api/daily-activity?${params.toString()}`);
    return parseJsonResponse(res, 'Failed to load daily activity');
  },

  // Inventory
  getInventory: async (): Promise<{ parts: PartInventory[]; lowStockCount: number }> => {
    try {
      if (await supabaseService.isTableReady('parts_inventory')) {
        return await supabaseService.getInventory();
      }
    } catch {}

    const res = await fetch('/api/inventory');
    return parseJsonResponse(res, 'Failed to load inventory');
  },

  receiveInventory: async (data: { part_id: number; quantity: number; unit_cost?: number; performed_by_id: number; notes?: string }): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('parts_inventory')) {
        return await supabaseService.receiveInventory(data);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/inventory/receive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return parseJsonResponse(res, 'Failed to receive inventory');
  },

  adjustInventory: async (data: { part_id: number; new_quantity: number; performed_by_id: number; notes?: string }): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('parts_inventory')) {
        return await supabaseService.adjustInventory(data);
      }
    } catch (err: any) {
      if (err?.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return parseJsonResponse(res, 'Failed to adjust inventory');
  },

  getInventoryTransactions: async (): Promise<InventoryTransaction[]> => {
    try {
      if (await supabaseService.isTableReady('inventory_transactions')) {
        return await supabaseService.getInventoryTransactions();
      }
    } catch {}

    const res = await fetch('/api/inventory/transactions');
    return parseJsonResponse<InventoryTransaction[]>(res, 'Failed to load inventory transactions');
  },

  // Schedules & Checklists
  getSchedules: async (): Promise<MaintenanceSchedule[]> => {
    try {
      if (await supabaseService.isTableReady('maintenance_schedules')) {
        return await supabaseService.getSchedules();
      }
    } catch {}

    const res = await fetch('/api/schedules');
    return res.json();
  },

  createSchedule: async (data: any): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('maintenance_schedules')) {
        return await supabaseService.createSchedule(data);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.json();
  },

  generateDueWorkOrders: async (created_by_id: number): Promise<{ generatedCount: number; generatedCodes: string[] }> => {
    try {
      if (await supabaseService.isTableReady('maintenance_schedules')) {
        return await supabaseService.generateDueWorkOrders(created_by_id);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/schedules/generate-work-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ created_by_id }),
    });
    return res.json();
  },

  getChecklists: async (): Promise<ChecklistTemplate[]> => {
    try {
      if (await supabaseService.isTableReady('maintenance_checklists')) {
        return await supabaseService.getChecklists();
      }
    } catch {}

    const res = await fetch('/api/checklists');
    return res.json();
  },

  // Notifications
  getNotifications: async (userId?: number): Promise<NotificationItem[]> => {
    try {
      if (userId && (await supabaseService.isTableReady('notifications'))) {
        return await supabaseService.getNotifications(userId);
      }
    } catch {}

    const url = userId ? `/api/notifications?userId=${userId}` : '/api/notifications';
    const res = await fetch(url);
    return parseJsonResponse<NotificationItem[]>(res, 'Failed to load notifications');
  },

  markNotificationRead: async (id: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('notifications')) {
        await supabaseService.markNotificationRead(id);
        return { success: true };
      }
    } catch {}

    const res = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    return res.json();
  },

  markAllNotificationsRead: async (userId: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('notifications')) {
        await supabaseService.markAllNotificationsRead(userId);
        return { success: true };
      }
    } catch {}

    const res = await fetch('/api/notifications/mark-all-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return res.json();
  },

  // Audit Logs
  getAuditLogs: async (filters?: { entityType?: string; action?: string; limit?: number }): Promise<AuditLogItem[]> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.getAuditLogs(filters?.entityType, filters?.action, filters?.limit);
      }
    } catch {}

    const params = new URLSearchParams();
    if (filters?.entityType) params.append('entityType', filters.entityType);
    if (filters?.action) params.append('action', filters.action);
    if (filters?.limit) params.append('limit', String(filters.limit));
    const res = await fetch(`/api/audit-logs?${params.toString()}`);
    return parseJsonResponse<AuditLogItem[]>(res, 'Failed to load audit logs');
  },

  deleteAuditLog: async (id: number): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        await supabaseService.deleteAuditLog(id);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/audit-logs/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete audit log');
    return res.json();
  },

  clearAuditLogs: async (action?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        await supabaseService.clearAuditLogs(action);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const url = action && action !== 'all' ? `/api/audit-logs?action=${encodeURIComponent(action)}` : '/api/audit-logs';
    const res = await fetch(url, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to clear audit logs');
    return res.json();
  },

  // Reports
  getReportsData: async (startDate?: string, endDate?: string): Promise<any> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.getReportsData();
      }
    } catch {}

    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const res = await fetch(`/api/reports/data?${params.toString()}`);
    return parseJsonResponse(res, 'Failed to load reports data');
  },

  // ACID Tests
  runAcidTests: async (): Promise<{
    timestamp: string;
    allPassed: boolean;
    testResults: ACIDTestResult[];
  }> => {
    try {
      if (await supabaseService.isTableReady('parts_inventory')) {
        return await supabaseService.runAcidTests();
      }
    } catch {}

    const res = await fetch('/api/acid-tests/run', { method: 'POST' });
    return parseJsonResponse(res, 'Failed to run ACID compliance tests');
  },

  // Work Order Collaborators (Group Repairs)
  addWorkOrderCollaborator: async (
    workOrderId: number,
    technicianId: number,
    addedById: number,
    notes?: string
  ): Promise<WorkOrderCollaborator> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.addWorkOrderCollaborator(workOrderId, technicianId, addedById, notes);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/work-orders/${workOrderId}/collaborators`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ technician_id: technicianId, added_by_id: addedById, notes }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to add teammate to repair crew');
    }
    return res.json();
  },

  removeWorkOrderCollaborator: async (
    workOrderId: number,
    technicianId: number,
    removedById?: number
  ): Promise<{ success: boolean }> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        await supabaseService.removeWorkOrderCollaborator(workOrderId, technicianId, removedById);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const query = removedById ? `?removedById=${removedById}` : '';
    const res = await fetch(`/api/work-orders/${workOrderId}/collaborators/${technicianId}${query}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to remove collaborator');
    }
    return res.json();
  },

  // Employee Issue & Error Reports
  getIssueReports: async (filters?: {
    reporterId?: number;
    status?: string;
    severity?: string;
    category?: string;
    forRole?: string;
  }): Promise<IssueReport[]> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.getIssueReports(filters);
      }
    } catch {}

    const params = new URLSearchParams();
    if (filters?.reporterId) params.append('reporterId', String(filters.reporterId));
    if (filters?.status) params.append('status', filters.status);
    if (filters?.severity) params.append('severity', filters.severity);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.forRole) params.append('forRole', filters.forRole);
    const res = await fetch(`/api/issue-reports?${params.toString()}`);
    if (!res.ok) return [];
    return res.json();
  },

  createIssueReport: async (data: {
    reporter_id: number;
    reported_user_id: number;
    work_order_id?: number | null;
    category: IssueCategory;
    severity: IssueSeverity;
    title: string;
    description: string;
    attachments?: IssueAttachment[];
  }): Promise<IssueReport> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.createIssueReport(data);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/issue-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to submit issue report');
    }
    return res.json();
  },

  updateIssueReportStatus: async (
    id: number,
    status: IssueStatus,
    resolvedById: number,
    resolutionNotes?: string,
    workOrderId?: number | null
  ): Promise<IssueReport> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        return await supabaseService.updateIssueReportStatus(id, status, resolvedById, resolutionNotes, workOrderId);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/issue-reports/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        resolved_by_id: resolvedById,
        resolution_notes: resolutionNotes,
        work_order_id: workOrderId,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update issue report');
    }
    return res.json();
  },

  deleteIssueReport: async (id: number): Promise<{ success: boolean }> => {
    try {
      if (await supabaseService.isTableReady('users')) {
        await supabaseService.deleteIssueReport(id);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/issue-reports/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete issue report');
    }
    return res.json();
  },

  // Content Management
  updateMaintenanceReportContent: async (
    reportId: number,
    updates: {
      identified_problem: string;
      inspection_findings: string;
      root_cause: string;
      repair_procedures: string;
      final_result: string;
      follow_up_recommendations?: string;
    },
    actor: { id: number; email: string; role: string }
  ): Promise<{ success: boolean }> => {
    try {
      if (await supabaseService.isTableReady('maintenance_reports')) {
        await supabaseService.updateMaintenanceReportContent(reportId, updates, actor);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/maintenance-reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...updates, actor }),
    });
    return parseJsonResponse(res, 'Failed to update maintenance report');
  },

  deleteMaintenanceReport: async (
    reportId: number,
    workOrderId: number,
    actor: { id: number; email: string; role: string }
  ): Promise<{ success: boolean }> => {
    try {
      if (await supabaseService.isTableReady('maintenance_reports')) {
        await supabaseService.deleteMaintenanceReport(reportId, workOrderId, actor);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/maintenance-reports/${reportId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor }),
    });
    return parseJsonResponse(res, 'Failed to delete maintenance report');
  },

  updateIssueReportContent: async (
    reportId: number,
    updates: {
      title: string;
      description: string;
      category: IssueCategory;
      severity: IssueSeverity;
    },
    actor: { id: number; email: string; role: string }
  ): Promise<IssueReport> => {
    try {
      if (await supabaseService.isTableReady('issue_reports')) {
        return await supabaseService.updateIssueReportContent(reportId, updates, actor);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/issue-reports/${reportId}/content`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...updates, actor }),
    });
    return parseJsonResponse<IssueReport>(res, 'Failed to update issue report');
  },

  // System Management: Settings, Categories & Announcements
  getSystemConfig: async (): Promise<SystemConfig> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.getSystemConfig();
      }
    } catch {}
    try {
      const res = await fetch('/api/system/config');
      if (res.ok) {
        const data = await res.json();
        if (data) return { ...DEFAULT_SYSTEM_CONFIG, ...data, categories: { ...DEFAULT_SYSTEM_CONFIG.categories, ...(data.categories || {}) } };
      }
    } catch {}
    return { ...DEFAULT_SYSTEM_CONFIG, categories: { ...DEFAULT_SYSTEM_CONFIG.categories } };
  },

  saveSystemConfig: async (
    config: SystemConfig,
    actor: { id: number; email: string; role: string }
  ): Promise<SystemConfig> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.saveSystemConfig(config, actor);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/system/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config, actor }),
    });
    return parseJsonResponse<SystemConfig>(res, 'Failed to save system settings');
  },

  getAnnouncements: async (): Promise<SystemAnnouncement[]> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.getAnnouncements();
      }
    } catch {}
    try {
      const res = await fetch('/api/system/announcements');
      if (res.ok) return await res.json();
    } catch {}
    return [];
  },

  createAnnouncement: async (
    announcement: {
      title: string;
      message: string;
      priority: AnnouncementPriority;
      audience: AnnouncementAudience;
      is_active?: boolean;
    },
    actor: { id: number; email: string; role: string; full_name: string }
  ): Promise<SystemAnnouncement> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.createAnnouncement(announcement, actor);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/system/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ announcement, actor }),
    });
    return parseJsonResponse<SystemAnnouncement>(res, 'Failed to create announcement');
  },

  updateAnnouncement: async (
    id: string,
    updates: Partial<Pick<SystemAnnouncement, 'title' | 'message' | 'priority' | 'audience' | 'is_active'>>,
    actor: { id: number; email: string; role: string }
  ): Promise<SystemAnnouncement> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        return await supabaseService.updateAnnouncement(id, updates, actor);
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/system/announcements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates, actor }),
    });
    return parseJsonResponse<SystemAnnouncement>(res, 'Failed to update announcement');
  },

  deleteAnnouncement: async (
    id: string,
    actor: { id: number; email: string; role: string }
  ): Promise<{ success: boolean }> => {
    try {
      if (await supabaseService.isTableReady('audit_logs')) {
        await supabaseService.deleteAnnouncement(id, actor);
        return { success: true };
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch(`/api/system/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor }),
    });
    return parseJsonResponse(res, 'Failed to delete announcement');
  },

  // System Clean Reset
  resetSystemClean: async (): Promise<{ success: boolean; message: string }> => {
    try {
      if (await supabaseService.isTableReady('work_orders')) {
        return await supabaseService.resetSystemClean();
      }
    } catch (err: any) {
      if (err.code !== 'PGRST205') throw err;
    }

    const res = await fetch('/api/system/reset-clean', { method: 'POST' });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Reset failed');
    }
    return res.json();
  },
};
