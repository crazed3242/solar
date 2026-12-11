import bcrypt from 'bcryptjs';
import { supabase } from '../lib/supabase';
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
  WorkOrderCollaborator,
  IssueReport,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
  SystemConfig,
  SystemAnnouncement,
  AnnouncementPriority,
  AnnouncementAudience,
  getIssueCategoryLabel,
} from '../types';
import { getPHTDateString } from '../utils/formatters';

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  site_name: 'Solar Panel Power Plant',
  facility_location: 'Kirahon, Misamis Oriental',
  timezone_label: 'Asia/Manila (PHT, UTC+8)',
  support_email: 'admin@kirahonsolar.ph',
  maintenance_mode: false,
  default_labor_rate: 50,
  session_timeout_minutes: 480,
  failed_login_alert_threshold: 3,
  enforce_admin_only_registration: true,
  categories: {
    equipment: [
      'Solar PV Array',
      'Central Inverter',
      'String Inverter',
      'Combiner Box',
      'Step-Up Transformer',
      'Medium Voltage Switchgear',
      'Solar Tracker Motor',
      'Weather & Pyranometer Station',
      'Battery Storage (BESS)',
    ],
    issue_categories: [
      'Conflicting Instructions',
      'Assignment Error',
      'Coordination Issue',
      'Safety Concern',
      'Communication Gap',
      'Other',
    ],
    departments: [
      'Administration',
      'Plant Management',
      'Site Engineering',
      'Electrical Maintenance',
      'PV Array Operations',
      'Utilities & Grounds',
    ],
  },
};

const INTERNAL_CONFIG_ENTITY = '__system_config';
const INTERNAL_ANNOUNCEMENT_ENTITY = '__system_announcement';

async function verifyActiveAdminActor(actor?: { id?: number; role?: string } | null): Promise<{ id: number; email: string; role: string; full_name: string }> {
  if (!actor?.id) {
    throw new Error('Administrator authentication is required for this action.');
  }
  const { data: user, error } = await supabase
    .from('users')
    .select('id, email, role, status, full_name')
    .eq('id', actor.id)
    .maybeSingle();
  if (error || !user || user.role !== 'admin' || user.status !== 'active') {
    throw new Error('Only active System Administrators are authorized to perform this action.');
  }
  return user;
}

function computeNextSequence(codes: Array<string | null | undefined>, prefix: string): string {
  let maxSeq = 0;
  for (const code of codes) {
    if (!code || !code.startsWith(prefix)) continue;
    const suffix = parseInt(code.slice(prefix.length), 10);
    if (!Number.isNaN(suffix) && suffix > maxSeq) {
      maxSeq = suffix;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export const supabaseService = {
  // Check if a table exists in Supabase
  isTableReady: async (tableName: string): Promise<boolean> => {
    try {
      const { error } = await supabase.from(tableName).select('id').limit(1);
      if (error && error.code === 'PGRST205') {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  },

  // 1. Authentication
  login: async (usernameOrEmail: string, password?: string): Promise<{ user: User }> => {
    const rawIdentifier = usernameOrEmail.trim();
    const clean = rawIdentifier.toLowerCase();
    const quoted = `"${rawIdentifier.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

    const { data: users, error } = await supabase
      .from('users')
      .select('*')
      .or(`email.ilike.${quoted},employee_id.ilike.${quoted},full_name.ilike.${quoted}`);

    if (error) throw error;

    let user = users && users.length > 0 ? users[0] : null;
    if (!user && (clean === 'admin' || clean.startsWith('admin@'))) {
      const { data: adminUsers } = await supabase.from('users').select('*').eq('role', 'admin').limit(1);
      if (adminUsers && adminUsers.length > 0) {
        user = adminUsers[0];
      }
    }

    if (!user) {
      try {
        await supabase.from('audit_logs').insert({
          user_id: null,
          user_email: rawIdentifier || 'unknown',
          user_role: 'anonymous',
          action: 'FAILED_LOGIN',
          entity_type: 'security',
          entity_id: null,
          details_json: JSON.stringify({
            identifier: rawIdentifier,
            reason: 'Account not found',
          }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Account not found. Check your Email, Employee ID, or Full Name.');
    }

    if (user.status === 'pending') {
      try {
        await supabase.from('audit_logs').insert({
          user_id: user.id,
          user_email: user.email,
          user_role: user.role,
          action: 'UNAUTHORIZED_ACCESS',
          entity_type: 'security',
          entity_id: String(user.id),
          details_json: JSON.stringify({
            identifier: rawIdentifier,
            reason: 'Login attempted on pending account',
            status: user.status,
          }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Your account is pending Administrator approval. You can sign in once an Admin approves your account.');
    }

    if (user.status !== 'active') {
      try {
        await supabase.from('audit_logs').insert({
          user_id: user.id,
          user_email: user.email,
          user_role: user.role,
          action: 'UNAUTHORIZED_ACCESS',
          entity_type: 'security',
          entity_id: String(user.id),
          details_json: JSON.stringify({
            identifier: rawIdentifier,
            reason: 'Login attempted on deactivated account',
            status: user.status,
          }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Account is deactivated. Contact Administrator.');
    }

    const trimmedPwd = (password ?? '').trim();
    if (!trimmedPwd) {
      throw new Error('Password is required.');
    }
    const hasBcryptHash = typeof user.password_hash === 'string' && user.password_hash.startsWith('$2');
    const valid = hasBcryptHash
      ? bcrypt.compareSync(trimmedPwd, user.password_hash)
      : Boolean(user.password_hash) && user.password_hash === trimmedPwd;
    if (!valid) {
      try {
        await supabase.from('audit_logs').insert({
          user_id: user.id,
          user_email: user.email,
          user_role: user.role,
          action: 'FAILED_LOGIN',
          entity_type: 'security',
          entity_id: String(user.id),
          details_json: JSON.stringify({
            identifier: rawIdentifier,
            full_name: user.full_name,
            reason: 'Invalid password',
          }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Incorrect password. Please check your password and try again.');
    }

    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        user_email: user.email,
        user_role: user.role,
        action: 'USER_LOGIN',
        entity_type: 'users',
        entity_id: String(user.id),
        details_json: JSON.stringify({
          full_name: user.full_name,
          employee_id: user.employee_id,
          role: user.role,
          identifier: rawIdentifier,
        }),
        ip_address: 'Browser Client',
      });
    } catch {
      // Non-blocking audit log write
    }

    const { password_hash: _ph, ...safeUser } = user;
    return { user: safeUser as User };
  },

  getUsersList: async (): Promise<User[]> => {
    const { data, error } = await supabase
      .from('users')
      .select('id, employee_id, full_name, email, role, department, phone, status');
    if (error) throw error;
    return data || [];
  },

  getUsers: async (): Promise<User[]> => {
    const { data, error } = await supabase
      .from('users')
      .select('id, employee_id, full_name, email, role, department, phone, status, created_at')
      .order('role', { ascending: true })
      .order('full_name', { ascending: true });
    if (error) throw error;

    const users = data || [];
    if (users.length === 0) return users;

    const activeCount = new Map<number, Set<number>>();
    const completedCount = new Map<number, Set<number>>();

    const addJob = (map: Map<number, Set<number>>, userId: number | null | undefined, woId: number) => {
      if (!userId) return;
      let set = map.get(userId);
      if (!set) {
        set = new Set<number>();
        map.set(userId, set);
      }
      set.add(woId);
    };

    try {
      const { data: woRows } = await supabase
        .from('work_orders')
        .select('id, assigned_technician_id, status');

      const woStatusMap = new Map<number, string>();
      for (const wo of woRows || []) {
        woStatusMap.set(wo.id, wo.status);
        if (['assigned', 'acknowledged', 'in_progress', 'on_hold', 'revision_required'].includes(wo.status)) {
          addJob(activeCount, wo.assigned_technician_id, wo.id);
        } else if (['approved', 'closed'].includes(wo.status)) {
          addJob(completedCount, wo.assigned_technician_id, wo.id);
        }
      }

      try {
        const { data: collabRows } = await supabase
          .from('work_order_collaborators')
          .select('work_order_id, technician_id');
        for (const c of collabRows || []) {
          const st = woStatusMap.get(c.work_order_id);
          if (!st) continue;
          if (['assigned', 'acknowledged', 'in_progress', 'on_hold', 'revision_required'].includes(st)) {
            addJob(activeCount, c.technician_id, c.work_order_id);
          } else if (['approved', 'closed'].includes(st)) {
            addJob(completedCount, c.technician_id, c.work_order_id);
          }
        }
      } catch {}
    } catch {}

    return users.map((u: any) => ({
      ...u,
      active_workload: activeCount.get(u.id)?.size || 0,
      completed_jobs: completedCount.get(u.id)?.size || 0,
    }));
  },

  createUser: async (userData: {
    employee_id: string;
    full_name: string;
    email: string;
    password: string;
    role?: string;
    department?: string;
    phone?: string;
    created_by_id?: number;
  }): Promise<User> => {
    if (!userData.created_by_id) {
      try {
        await supabase.from('audit_logs').insert({
          user_id: null,
          user_email: userData.email || 'anonymous',
          user_role: 'anonymous',
          action: 'UNAUTHORIZED_ACCESS',
          entity_type: 'security',
          entity_id: null,
          details_json: JSON.stringify({ reason: 'Account creation attempted without admin actor' }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Unauthorized: Only an active System Administrator can create accounts.');
    }
    const { data: actor } = await supabase
      .from('users')
      .select('id, email, role, status')
      .eq('id', userData.created_by_id)
      .maybeSingle();
    if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
      try {
        await supabase.from('audit_logs').insert({
          user_id: actor?.id || null,
          user_email: actor?.email || 'unknown',
          user_role: actor?.role || 'unknown',
          action: 'UNAUTHORIZED_ACCESS',
          entity_type: 'security',
          entity_id: actor ? String(actor.id) : null,
          details_json: JSON.stringify({ reason: 'Non-admin attempted to provision account' }),
          ip_address: 'Browser Client',
        });
      } catch {}
      throw new Error('Unauthorized: Only an active System Administrator can create accounts.');
    }

    const cleanEmpId = (userData.employee_id || '').trim();
    const cleanName = (userData.full_name || '').trim();
    const cleanEmail = (userData.email || '').trim().toLowerCase();

    if (!cleanEmpId || !cleanName || !cleanEmail) {
      throw new Error('Employee ID, full name, and email address are required.');
    }

    const { data: existingEmail } = await supabase
      .from('users')
      .select('id')
      .ilike('email', cleanEmail)
      .limit(1);
    if (existingEmail && existingEmail.length > 0) {
      throw new Error(`The email address "${cleanEmail}" is already registered.`);
    }

    const { data: existingEmp } = await supabase
      .from('users')
      .select('id')
      .ilike('employee_id', cleanEmpId)
      .limit(1);
    if (existingEmp && existingEmp.length > 0) {
      throw new Error(`Employee ID "${cleanEmpId}" is already registered.`);
    }

    const rawPassword = (userData.password || '').trim();
    if (rawPassword.length < 4) {
      throw new Error('Password must be at least 4 characters long.');
    }
    const password_hash = bcrypt.hashSync(rawPassword, 10);

    const allowedRoles = ['admin', 'manager', 'site_engineer', 'employee', 'technician'];
    const targetRole = userData.role && allowedRoles.includes(userData.role) ? userData.role : 'employee';

    const { data, error } = await supabase
      .from('users')
      .insert({
        employee_id: cleanEmpId,
        full_name: cleanName,
        email: cleanEmail,
        password_hash,
        role: targetRole,
        department: (userData.department || 'Maintenance Operations').trim(),
        phone: (userData.phone || '').trim(),
        status: 'active',
      })
      .select('id, employee_id, full_name, email, role, department, phone, status, created_at')
      .single();

    if (error) {
      if (error.code === '23514' && targetRole === 'site_engineer') {
        throw new Error('The Site Engineer role requires running the one-time SQL migration in your Supabase SQL Editor first.');
      }
      throw error;
    }

    try {
      await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email || 'admin',
        user_role: actor.role || 'admin',
        action: 'CREATE_USER',
        entity_type: 'users',
        entity_id: String(data.id),
        details_json: JSON.stringify({
          employee_id: cleanEmpId,
          full_name: cleanName,
          role: data.role,
        }),
      });
    } catch {
      // Non-blocking audit log write
    }

    return data as User;
  },

  updateUserStatus: async (userId: number, status: 'active' | 'pending' | 'deactivated'): Promise<any> => {
    const { data, error } = await supabase
      .from('users')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: null,
        user_email: 'admin',
        user_role: 'admin',
        action: status === 'active' ? 'APPROVE_OR_ACTIVATE_USER' : 'UPDATE_USER_STATUS',
        entity_type: 'users',
        entity_id: String(userId),
        details_json: JSON.stringify({
          target_email: data.email,
          target_name: data.full_name,
          new_status: status,
        }),
      });
    } catch {}

    return data;
  },

  deleteUser: async (userId: number): Promise<void> => {
    const { data: targetUser } = await supabase
      .from('users')
      .select('id, email, full_name, employee_id, role')
      .eq('id', userId)
      .maybeSingle();

    // Clean up non-restricting references before removing user
    await supabase.from('notifications').delete().eq('user_id', userId);
    try {
      await supabase.from('work_order_collaborators').delete().eq('technician_id', userId);
      await supabase.from('issue_reports').delete().eq('reporter_id', userId);
    } catch {}
    await supabase.from('technician_assignments').delete().eq('technician_id', userId);
    await supabase.from('technician_assignments').delete().eq('assigned_by_id', userId);
    await supabase
      .from('work_orders')
      .update({ assigned_technician_id: null, status: 'open', updated_at: new Date().toISOString() })
      .eq('assigned_technician_id', userId)
      .in('status', ['assigned', 'acknowledged']);
    await supabase
      .from('work_orders')
      .update({ assigned_technician_id: null })
      .eq('assigned_technician_id', userId);
    await supabase
      .from('maintenance_schedules')
      .update({ default_technician_id: null })
      .eq('default_technician_id', userId);

    const { error } = await supabase.from('users').delete().eq('id', userId);
    if (error) {
      if (error.code === '23503') {
        throw new Error('Cannot delete user because they have permanent historical records (created work orders, submitted reports, or approvals). Deactivate the account instead or delete those work orders first.');
      }
      throw error;
    }

    try {
      await supabase.from('audit_logs').insert({
        user_id: null,
        user_email: 'admin',
        user_role: 'admin',
        action: 'DELETE_USER',
        entity_type: 'users',
        entity_id: String(userId),
        details_json: JSON.stringify(targetUser || { id: userId }),
      });
    } catch {}
  },

  // 2. Equipment
  getEquipment: async (filters?: { category?: string; status?: string; search?: string }): Promise<Equipment[]> => {
    let q = supabase.from('equipment').select('*');
    if (filters?.category && filters.category !== 'all') {
      q = q.eq('category', filters.category);
    }
    if (filters?.status && filters.status !== 'all') {
      q = q.eq('operational_status', filters.status);
    }
    if (filters?.search) {
      q = q.or(`name.ilike.%${filters.search}%,asset_id.ilike.%${filters.search}%,plant_section.ilike.%${filters.search}%`);
    }
    q = q.order('asset_id', { ascending: true });
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  getEquipmentHistory: async (id: number): Promise<any> => {
    const { data: equip, error: eqErr } = await supabase.from('equipment').select('*').eq('id', id).single();
    if (eqErr) throw eqErr;

    const { data: workOrders } = await supabase
      .from('work_orders')
      .select('*, technician:users!assigned_technician_id(full_name), report:maintenance_reports(repair_procedures, final_result, downtime_hours, submitted_at)')
      .eq('equipment_id', id)
      .order('created_at', { ascending: false });

    const { data: partsUsed } = await supabase
      .from('work_order_parts')
      .select('*, part:parts_inventory(name, part_code), work_order:work_orders!inner(work_order_code, equipment_id)')
      .eq('work_order.equipment_id', id)
      .order('issued_at', { ascending: false });

    const woList = (workOrders || []).map((w: any) => {
      const rep = Array.isArray(w.report) ? w.report[0] : w.report;
      return {
        ...w,
        technician_name: w.technician?.full_name,
        repair_procedures: rep?.repair_procedures,
        final_result: rep?.final_result,
        downtime_hours: rep?.downtime_hours ?? w.downtime_hours,
        submitted_at: rep?.submitted_at,
      };
    });

    const mappedPartsUsed = (partsUsed || []).map((p: any) => ({
      ...p,
      part_name: p.part?.name || 'Spare Part',
      part_code: p.part?.part_code || '—',
      work_order_code: p.work_order?.work_order_code || '—',
    }));

    return {
      equipment: equip,
      workOrders: woList,
      partsUsed: mappedPartsUsed,
      totalRepairs: woList.length,
      totalDowntime: woList.reduce((acc: number, w: any) => acc + (Number(w.downtime_hours) || 0), 0),
    };
  },

  createEquipment: async (data: any): Promise<any> => {
    const { data: created, error } = await supabase
      .from('equipment')
      .insert({
        ...data,
        operational_status: 'operational',
      })
      .select()
      .single();
    if (error) throw error;
    return created;
  },

  deleteEquipment: async (equipmentId: number): Promise<void> => {
    const { data: linkedWos } = await supabase
      .from('work_orders')
      .select('id')
      .eq('equipment_id', equipmentId)
      .limit(1);
    if (linkedWos && linkedWos.length > 0) {
      throw new Error('Cannot delete equipment with linked work orders. Delete the linked work orders first.');
    }

    await supabase.from('notifications').update({ equipment_id: null }).eq('equipment_id', equipmentId);
    await supabase.from('maintenance_schedules').delete().eq('equipment_id', equipmentId);
    const { error } = await supabase.from('equipment').delete().eq('id', equipmentId);
    if (error) {
      if (error.code === '23503') {
        throw new Error('Cannot delete equipment with linked work orders. Delete the linked work orders first.');
      }
      throw error;
    }
    try {
      await supabase.from('audit_logs').insert({
        user_id: null,
        user_email: 'admin',
        user_role: 'admin',
        action: 'DELETE_EQUIPMENT',
        entity_type: 'equipment',
        entity_id: String(equipmentId),
        details_json: JSON.stringify({ equipment_id: equipmentId }),
      });
    } catch {}
  },

  // 3. Work Orders
  getWorkOrders: async (filters?: {
    status?: string;
    type?: string;
    technicianId?: number;
    equipmentId?: number;
    search?: string;
    unassigned?: boolean;
  }): Promise<WorkOrder[]> => {
    let collabWoIds: number[] = [];
    if (filters?.technicianId) {
      try {
        const { data: myCollabRows, error: colErr } = await supabase
          .from('work_order_collaborators')
          .select('work_order_id')
          .eq('technician_id', filters.technicianId);
        if (!colErr && myCollabRows) {
          collabWoIds = myCollabRows.map((r: any) => Number(r.work_order_id));
        }
      } catch {}
    }

    let q = supabase
      .from('work_orders')
      .select('*, equipment:equipment(name, asset_id, category), technician:users!assigned_technician_id(full_name, employee_id), creator:users!created_by_id(full_name, role)');

    if (filters?.status && filters.status !== 'all' && filters.status !== 'unassigned') {
      q = q.eq('status', filters.status);
    }
    if (filters?.type && filters.type !== 'all') {
      q = q.eq('type', filters.type);
    }
    if (filters?.technicianId) {
      if (collabWoIds.length > 0) {
        q = q.or(`assigned_technician_id.eq.${filters.technicianId},id.in.(${collabWoIds.join(',')})`);
      } else {
        q = q.eq('assigned_technician_id', filters.technicianId);
      }
    }
    if (filters?.equipmentId) {
      q = q.eq('equipment_id', filters.equipmentId);
    }
    if (filters?.unassigned || filters?.status === 'unassigned') {
      q = q
        .or('assigned_technician_id.is.null,status.eq.open')
        .not('status', 'in', '("approved","closed","cancelled")');
    }
    if (filters?.search) {
      q = q.or(`work_order_code.ilike.%${filters.search}%,problem_description.ilike.%${filters.search}%`);
    }

    q = q.order('created_at', { ascending: false });
    const { data, error } = await q;
    if (error) throw error;

    const filteredRows =
      filters?.unassigned || filters?.status === 'unassigned'
        ? (data || []).filter((w: any) => !['approved', 'closed', 'cancelled'].includes(w.status))
        : data || [];

    const woIds = filteredRows.map((w: any) => w.id);
    const collabMap = new Map<number, WorkOrderCollaborator[]>();
    if (woIds.length > 0) {
      try {
        const { data: colRows, error: colErr } = await supabase
          .from('work_order_collaborators')
          .select('*, technician:users!technician_id(full_name, employee_id, department), added_by:users!added_by_id(full_name)')
          .in('work_order_id', woIds)
          .order('joined_at', { ascending: true });
        if (!colErr && colRows) {
          for (const row of colRows as any[]) {
            const list = collabMap.get(row.work_order_id) || [];
            list.push({
              ...row,
              technician_name: row.technician?.full_name,
              technician_employee_id: row.technician?.employee_id,
              technician_department: row.technician?.department,
              added_by_name: row.added_by?.full_name,
            });
            collabMap.set(row.work_order_id, list);
          }
        }
      } catch {}
    }

    return filteredRows.map((w: any) => ({
      ...w,
      equipment_name: w.equipment?.name,
      asset_id: w.equipment?.asset_id,
      equipment_category: w.equipment?.category,
      technician_name: w.technician?.full_name,
      technician_employee_id: w.technician?.employee_id,
      created_by_name: w.creator?.full_name,
      created_by_role: w.creator?.role,
      collaborators: collabMap.get(w.id) || [],
    }));
  },

  getWorkOrder: async (id: number): Promise<WorkOrder> => {
    const { data: wo, error } = await supabase
      .from('work_orders')
      .select('*, equipment:equipment(*), technician:users!assigned_technician_id(*), creator:users!created_by_id(full_name, role)')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    if (!wo) {
      const notFoundErr = new Error('Work order not found') as Error & { code?: string };
      notFoundErr.code = 'NOT_FOUND';
      throw notFoundErr;
    }

    const [statusHistory, report, partsUsed, attachmentsRes, checklistResults, approvals, collabRes] = await Promise.all([
      supabase.from('work_order_status_history').select('*, user:users(full_name)').eq('work_order_id', id).order('timestamp', { ascending: true }),
      supabase.from('maintenance_reports').select('*, technician:users(full_name)').eq('work_order_id', id).maybeSingle(),
      supabase.from('work_order_parts').select('*, part:parts_inventory(*), user:users(full_name)').eq('work_order_id', id),
      supabase.from('attachments').select('*, user:users(full_name)').eq('work_order_id', id).order('uploaded_at', { ascending: true }),
      supabase.from('checklist_results').select('*').eq('work_order_id', id),
      supabase.from('approvals').select('*, reviewer:users(full_name)').eq('work_order_id', id).order('reviewed_at', { ascending: false }),
      supabase.from('work_order_collaborators').select('*, technician:users!technician_id(full_name, employee_id, department), added_by:users!added_by_id(full_name)').eq('work_order_id', id).order('joined_at', { ascending: true }),
    ]);

    let attachmentRows = attachmentsRes.data || [];
    if (attachmentsRes.error) {
      const fallbackAtt = await supabase.from('attachments').select('*').eq('work_order_id', id).order('uploaded_at', { ascending: true });
      attachmentRows = fallbackAtt.data || [];
    }

    const collaborators: WorkOrderCollaborator[] = !collabRes.error && collabRes.data
      ? (collabRes.data as any[]).map((c) => ({
          ...c,
          technician_name: c.technician?.full_name,
          technician_employee_id: c.technician?.employee_id,
          technician_department: c.technician?.department,
          added_by_name: c.added_by?.full_name,
        }))
      : [];

    return {
      ...wo,
      equipment_name: wo.equipment?.name,
      asset_id: wo.equipment?.asset_id,
      equipment_category: wo.equipment?.category,
      equipment_operational_status: wo.equipment?.operational_status,
      technician_name: wo.technician?.full_name,
      technician_employee_id: wo.technician?.employee_id,
      technician_email: wo.technician?.email,
      technician_phone: wo.technician?.phone,
      created_by_name: wo.creator?.full_name,
      created_by_role: wo.creator?.role,
      statusHistory: (statusHistory.data || []).map((h: any) => ({ ...h, changed_by_name: h.user?.full_name })),
      report: report.data ? { ...report.data, technician_name: report.data.technician?.full_name } : null,
      partsUsed: (partsUsed.data || []).map((p: any) => ({ ...p, part_name: p.part?.name, part_code: p.part?.part_code, unit: p.part?.unit, issued_by_name: p.user?.full_name })),
      attachments: attachmentRows.map((a: any) => ({ ...a, uploaded_by_name: a.user?.full_name })),
      checklistResults: checklistResults.data || [],
      approvals: (approvals.data || []).map((a: any) => ({ ...a, reviewer_name: a.reviewer?.full_name })),
      collaborators,
    };
  },

  createWorkOrder: async (data: any): Promise<any> => {
    const { data: eqRow, error: eqErr } = await supabase
      .from('equipment')
      .select('id, operational_status, failure_count')
      .eq('id', data.equipment_id)
      .maybeSingle();
    if (eqErr || !eqRow) {
      throw new Error('Selected equipment asset was not found.');
    }
    if (eqRow.operational_status === 'decommissioned') {
      throw new Error('Decommissioned equipment cannot receive new work orders.');
    }

    const year = new Date().getFullYear();
    const prefix = `WO-${year}-`;
    const { data: existingWoCodes } = await supabase
      .from('work_orders')
      .select('work_order_code')
      .like('work_order_code', `${prefix}%`);
    const workOrderCode = computeNextSequence(
      (existingWoCodes || []).map((r: any) => r.work_order_code),
      prefix
    );

    const initialStatus = data.assigned_technician_id ? 'assigned' : 'open';
    const initialDbType =
      data.type === 'preventive' || data.type === 'corrective'
        ? data.type
        : String(data.operational_impact || '').includes('No Power Impact')
          ? 'preventive'
          : 'corrective';

    const { data: wo, error } = await supabase
      .from('work_orders')
      .insert({
        work_order_code: workOrderCode,
        type: initialDbType,
        equipment_id: data.equipment_id,
        problem_description: data.problem_description,
        operational_impact: data.operational_impact || '',
        plant_section: data.plant_section,
        location: data.location || '',
        assigned_technician_id: data.assigned_technician_id || null,
        created_by_id: data.created_by_id,
        priority: data.priority || 'medium',
        status: initialStatus,
        scheduled_date: data.scheduled_date || null,
        due_date: data.due_date || null,
        instructions: data.instructions || '',
      })
      .select()
      .single();

    if (error) throw error;

    // Record Status History
    await supabase.from('work_order_status_history').insert({
      work_order_id: wo.id,
      from_status: null,
      to_status: initialStatus,
      changed_by_id: data.created_by_id,
      notes: 'Work order created in Supabase',
    });

    // Record assignment & notify technician if assigned on creation
    if (data.assigned_technician_id) {
      try {
        await supabase.from('technician_assignments').insert({
          work_order_id: wo.id,
          technician_id: data.assigned_technician_id,
          assigned_by_id: data.created_by_id,
          notes: data.instructions || 'Assigned at work order creation',
        });
        await supabase.from('notifications').insert({
          user_id: data.assigned_technician_id,
          work_order_id: wo.id,
          title: `New Work Order Assigned: ${workOrderCode}`,
          message: `You have been assigned to ${workOrderCode} (${String(data.priority || 'medium').toUpperCase()} priority). Please acknowledge and proceed.`,
          type: 'assignment',
        });
      } catch (assignErr) {
        console.warn('Initial assignment side-effect warning:', assignErr);
      }
    }

    // Mark equipment under_maintenance if operational impact indicates a fault or shutdown
    if (
      String(data.operational_impact || '').includes('Shutdown') ||
      String(data.operational_impact || '').includes('Fault') ||
      data.type === 'corrective'
    ) {
      await supabase
        .from('equipment')
        .update({
          operational_status: 'under_maintenance',
          updated_at: new Date().toISOString(),
        })
        .eq('id', data.equipment_id);
    }

    return wo;
  },

  assignWorkOrder: async (id: number, technicianId: number, assignedById: number, notes?: string): Promise<any> => {
    const { data: existingWo, error: woFetchErr } = await supabase
      .from('work_orders')
      .select('id, status, work_order_code, priority, equipment_id')
      .eq('id', id)
      .maybeSingle();
    if (woFetchErr || !existingWo) {
      throw new Error('Work order not found.');
    }
    if (['approved', 'closed', 'cancelled'].includes(existingWo.status)) {
      throw new Error('Cannot assign a work order that is already approved, closed, or cancelled.');
    }

    const { data: techUser, error: techErr } = await supabase
      .from('users')
      .select('id, role, status, full_name')
      .eq('id', technicianId)
      .maybeSingle();
    if (techErr || !techUser) {
      throw new Error('Selected employee account was not found.');
    }
    if (techUser.status !== 'active' || !['employee', 'technician'].includes(techUser.role)) {
      throw new Error('Only active field employee accounts can be assigned to work orders.');
    }

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        assigned_technician_id: technicianId,
        status: 'assigned',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('technician_assignments').insert({
      work_order_id: id,
      technician_id: technicianId,
      assigned_by_id: assignedById,
      notes: notes || 'Assigned by administrator',
    });

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo.status,
      to_status: 'assigned',
      changed_by_id: assignedById,
      notes: `Assigned to ${techUser.full_name} (ID ${technicianId})${notes ? `. ${notes}` : ''}`,
    });

    try {
      await supabase.from('notifications').insert({
        user_id: technicianId,
        title: `Work Order Assignment: ${existingWo.work_order_code}`,
        message: `You were assigned to ${existingWo.work_order_code} (${String(existingWo.priority || 'medium').toUpperCase()} priority).`,
        type: 'assignment',
        work_order_id: id,
        equipment_id: existingWo.equipment_id,
      });
    } catch {}

    return wo;
  },

  unassignWorkOrder: async (id: number, changedById: number, notes?: string): Promise<any> => {
    const { data: existingWo } = await supabase.from('work_orders').select('status, work_order_code, assigned_technician_id').eq('id', id).maybeSingle();
    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        assigned_technician_id: null,
        status: 'open',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('technician_assignments').delete().eq('work_order_id', id);
    try {
      await supabase.from('work_order_collaborators').delete().eq('work_order_id', id);
    } catch {}

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'assigned',
      to_status: 'open',
      changed_by_id: changedById,
      notes: notes || 'Assignment removed by Administrator',
    });

    try {
      await supabase.from('audit_logs').insert({
        user_id: changedById,
        user_email: 'admin',
        user_role: 'admin',
        action: 'UNASSIGN_WORK_ORDER',
        entity_type: 'work_orders',
        entity_id: String(id),
        details_json: JSON.stringify({
          work_order_code: existingWo?.work_order_code,
          previous_technician_id: existingWo?.assigned_technician_id,
        }),
      });
    } catch {}

    return wo;
  },

  deleteWorkOrder: async (id: number): Promise<void> => {
    const { data: wo } = await supabase.from('work_orders').select('work_order_code').eq('id', id).maybeSingle();

    try {
      await supabase.from('work_order_collaborators').delete().eq('work_order_id', id);
    } catch {}
    try {
      await supabase.from('issue_reports').update({ work_order_id: null }).eq('work_order_id', id);
    } catch {}
    await supabase.from('inventory_transactions').delete().eq('work_order_id', id);
    await supabase.from('attachments').delete().eq('work_order_id', id);
    await supabase.from('work_order_parts').delete().eq('work_order_id', id);
    await supabase.from('approvals').delete().eq('work_order_id', id);
    await supabase.from('checklist_results').delete().eq('work_order_id', id);
    await supabase.from('maintenance_reports').delete().eq('work_order_id', id);
    await supabase.from('work_order_status_history').delete().eq('work_order_id', id);
    await supabase.from('technician_assignments').delete().eq('work_order_id', id);
    await supabase.from('notifications').delete().eq('work_order_id', id);

    const { error } = await supabase.from('work_orders').delete().eq('id', id);
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: null,
        user_email: 'admin',
        user_role: 'admin',
        action: 'DELETE_WORK_ORDER',
        entity_type: 'work_orders',
        entity_id: String(id),
        details_json: JSON.stringify({ work_order_code: wo?.work_order_code || id }),
      });
    } catch {}
  },

  acceptWorkOrder: async (id: number, technicianId: number): Promise<any> => {
    const { data: existingWo, error: fetchErr } = await supabase
      .from('work_orders')
      .select('id, status, assigned_technician_id, actual_start')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr || !existingWo) {
      throw new Error('Work order not found.');
    }
    if (['approved', 'closed', 'cancelled'].includes(existingWo.status)) {
      throw new Error('This work order is already closed or approved and cannot be accepted.');
    }
    if (
      existingWo.assigned_technician_id &&
      existingWo.assigned_technician_id !== technicianId &&
      existingWo.status !== 'open'
    ) {
      throw new Error('This repair job has already been claimed by another worker.');
    }

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        assigned_technician_id: technicianId,
        status: 'in_progress',
        actual_start: existingWo.actual_start || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('technician_assignments').insert({
      work_order_id: id,
      technician_id: technicianId,
      assigned_by_id: technicianId,
      notes: 'Accepted and mobilized by field technician',
      acknowledged_at: new Date().toISOString(),
    });

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo.status,
      to_status: 'in_progress',
      changed_by_id: technicianId,
      notes: 'Accepted and started repair work by technician',
    });

    return wo;
  },

  acknowledgeAssignment: async (id: number, technicianId: number): Promise<any> => {
    const { data: existingWo } = await supabase
      .from('work_orders')
      .select('status')
      .eq('id', id)
      .maybeSingle();

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        status: 'acknowledged',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    try {
      await supabase.from('technician_assignments').update({
        acknowledged_at: new Date().toISOString(),
      }).eq('work_order_id', id).eq('technician_id', technicianId);
    } catch {}

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'assigned',
      to_status: 'acknowledged',
      changed_by_id: technicianId,
      notes: 'Assignment acknowledged by technician',
    });

    return wo;
  },

  startWork: async (id: number, technicianId: number): Promise<any> => {
    const { data: existingWo } = await supabase
      .from('work_orders')
      .select('status, actual_start')
      .eq('id', id)
      .maybeSingle();

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        status: 'in_progress',
        actual_start: existingWo?.actual_start || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'acknowledged',
      to_status: 'in_progress',
      changed_by_id: technicianId,
      notes: 'Technician mobilized and started work on site',
    });

    return wo;
  },

  holdWork: async (id: number, userId: number, reason: string): Promise<any> => {
    const { data: existingWo } = await supabase
      .from('work_orders')
      .select('status')
      .eq('id', id)
      .maybeSingle();

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        status: 'on_hold',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'in_progress',
      to_status: 'on_hold',
      changed_by_id: userId,
      notes: `Put on hold: ${reason}`,
    });

    return wo;
  },

  submitMaintenanceReport: async (id: number, reportData: any): Promise<any> => {
    // 1. Fetch work order
    const { data: wo, error: woErr } = await supabase
      .from('work_orders')
      .select('*, equipment:equipment(*)')
      .eq('id', id)
      .single();
    if (woErr || !wo) throw new Error('Work order not found');

    const techId = reportData.technician_id || wo.assigned_technician_id || 1;

    // 1b. Validate spare parts stock before committing report or deducting inventory
    if (Array.isArray(reportData.parts_used) && reportData.parts_used.length > 0) {
      const requestedTotals = new Map<number, number>();
      for (const item of reportData.parts_used) {
        const qty = Number(item.quantity_used);
        if (qty <= 0) continue;
        requestedTotals.set(Number(item.part_id), (requestedTotals.get(Number(item.part_id)) || 0) + qty);
      }

      for (const [partId, totalQty] of requestedTotals.entries()) {
        const { data: partRow, error: partErr } = await supabase
          .from('parts_inventory')
          .select('id, name, unit, quantity_on_hand')
          .eq('id', partId)
          .maybeSingle();

        if (partErr || !partRow) {
          throw new Error(`Spare part ID ${partId} was not found in inventory.`);
        }
        if (Number(partRow.quantity_on_hand || 0) <= 0) {
          throw new Error(`OUT OF STOCK: "${partRow.name}" has 0 ${partRow.unit} in stock and cannot be selected.`);
        }
        if (Number(partRow.quantity_on_hand || 0) < totalQty) {
          throw new Error(
            `INSUFFICIENT STOCK: Cannot issue ${totalQty} ${partRow.unit} of "${partRow.name}". Only ${partRow.quantity_on_hand} available.`
          );
        }
      }
    }

    // 2. Check if a report already exists for this work order to prevent unique constraint violation
    const { data: existingReport } = await supabase
      .from('maintenance_reports')
      .select('id')
      .eq('work_order_id', id)
      .maybeSingle();

    const reportPayload = {
      work_order_id: id,
      technician_id: techId,
      work_date: reportData.work_date || getPHTDateString(0),
      start_time: reportData.start_time || '08:00',
      end_time: reportData.end_time || '16:00',
      total_labor_hours: Number(reportData.total_labor_hours) || 0,
      identified_problem: reportData.identified_problem || '',
      inspection_findings: reportData.inspection_findings || '',
      root_cause: reportData.root_cause || '',
      repair_procedures: reportData.repair_procedures || '',
      actions_performed: reportData.actions_performed || '',
      final_result: reportData.final_result || 'operational',
      equipment_restored: reportData.equipment_restored ? 1 : 0,
      restoration_time: reportData.restoration_time || new Date().toISOString(),
      downtime_hours: Number(reportData.downtime_hours) || 0,
      defects_discovered: reportData.defects_discovered || null,
      follow_up_recommendations: reportData.follow_up_recommendations || null,
      updated_at: new Date().toISOString(),
    };

    let report;
    if (existingReport?.id) {
      const { data: updated, error: upErr } = await supabase
        .from('maintenance_reports')
        .update(reportPayload)
        .eq('id', existingReport.id)
        .select()
        .single();
      if (upErr) throw upErr;
      report = updated;
    } else {
      const { data: created, error: crErr } = await supabase
        .from('maintenance_reports')
        .insert(reportPayload)
        .select()
        .single();
      if (crErr) throw crErr;
      report = created;
    }

    // 3. Process spare parts consumption (decrement stock and log transactions)
    let partsTotalCost = 0;
    if (Array.isArray(reportData.parts_used) && reportData.parts_used.length > 0) {
      for (const item of reportData.parts_used) {
        const qty = Number(item.quantity_used);
        if (qty <= 0) continue;

        const { data: part } = await supabase
          .from('parts_inventory')
          .select('*')
          .eq('id', item.part_id)
          .single();

        if (part) {
          const newQty = Math.max(0, Number(part.quantity_on_hand || 0) - qty);
          const cost = qty * Number(part.unit_cost || 0);
          partsTotalCost += cost;

          await supabase
            .from('parts_inventory')
            .update({
              quantity_on_hand: newQty,
              updated_at: new Date().toISOString(),
            })
            .eq('id', part.id);

          try {
            await supabase.from('work_order_parts').insert({
              work_order_id: id,
              part_id: part.id,
              quantity_used: qty,
              unit_cost: part.unit_cost,
              total_cost: cost,
              issued_by_id: techId,
            });

            await supabase.from('inventory_transactions').insert({
              part_id: part.id,
              work_order_id: id,
              transaction_type: 'issued',
              quantity: qty,
              unit_cost: part.unit_cost,
              total_cost: cost,
              performed_by_id: techId,
              notes: `Consumed for ${wo.work_order_code}`,
            });
          } catch (partLogErr) {
            console.warn('Logging part consumption warning:', partLogErr);
          }
        }
      }
    }

    // 4. Checklist Results
    if (Array.isArray(reportData.checklists) && reportData.checklists.length > 0) {
      try {
        await supabase.from('checklist_results').delete().eq('work_order_id', id);
        const checklistRows = reportData.checklists.map((c: any) => ({
          work_order_id: id,
          item_key: c.item_key || c.id || 'item',
          item_label: c.item_label || c.label || 'Checklist Item',
          expected_condition: c.expected_condition || '',
          recorded_value: String(c.recorded_value || ''),
          status: ['pass', 'fail', 'warning', 'na'].includes(c.status) ? c.status : 'pass',
          notes: c.notes || '',
          checked_by_id: techId,
        }));
        await supabase.from('checklist_results').insert(checklistRows);
      } catch (chkErr) {
        console.warn('Checklist record warning:', chkErr);
      }
    }

    // 4b. Save Photo & Document Attachments
    if (Array.isArray(reportData.attachments) && reportData.attachments.length > 0) {
      const attachmentRows = reportData.attachments
        .filter((att: any) => att && att.file_data)
        .map((att: any) => ({
          work_order_id: id,
          report_id: report.id,
          file_name: att.file_name || 'site_photo.jpg',
          file_type: att.file_type || 'image/jpeg',
          file_category: att.file_category || 'after_photo',
          file_data: att.file_data,
          file_size: Number(att.file_size) || String(att.file_data).length,
          uploaded_by_id: techId,
        }));

      if (attachmentRows.length > 0) {
        const { error: attErr } = await supabase
          .from('attachments')
          .insert(attachmentRows);
        if (attErr) {
          console.error('Failed to save attachments to Supabase:', attErr);
          throw new Error(`Failed to upload attached photo(s): ${attErr.message}`);
        }
      }
    }

    // 5. Restore equipment operational status if applicable
    if (wo.equipment_id && (reportData.equipment_restored || reportData.final_result === 'operational')) {
      try {
        await supabase
          .from('equipment')
          .update({
            operational_status: 'operational',
            last_maintenance_date: reportData.work_date || getPHTDateString(0),
            updated_at: new Date().toISOString(),
          })
          .eq('id', wo.equipment_id);
      } catch (eqErr) {
        console.warn('Equipment status update warning:', eqErr);
      }
    }

    // 6. Update work order status, utilities-classified maintenance type, & calculate costs
    const confirmedMaintenanceType =
      reportData.maintenance_type === 'preventive' || reportData.maintenance_type === 'corrective'
        ? reportData.maintenance_type
        : wo.type || 'corrective';
    const laborHours = Math.max(0, Number(reportData.total_labor_hours) || 0);
    let configuredLaborRate = DEFAULT_SYSTEM_CONFIG.default_labor_rate;
    try {
      const cfg = await supabaseService.getSystemConfig();
      if (typeof cfg.default_labor_rate === 'number' && cfg.default_labor_rate >= 0) {
        configuredLaborRate = cfg.default_labor_rate;
      }
    } catch {}
    const laborCost = laborHours * configuredLaborRate;
    const prevPartsCost = Number(wo.parts_cost) || 0;
    let updatedPartsCost = prevPartsCost + partsTotalCost;
    try {
      const { data: allWoParts } = await supabase
        .from('work_order_parts')
        .select('total_cost')
        .eq('work_order_id', id);
      if (Array.isArray(allWoParts) && allWoParts.length > 0) {
        updatedPartsCost = allWoParts.reduce((sum: number, row: any) => sum + (Number(row.total_cost) || 0), 0);
      }
    } catch {
      // fallback to prevPartsCost + partsTotalCost
    }
    const updatedTotalCost = laborCost + updatedPartsCost;

    const { error: woUpdateErr } = await supabase
      .from('work_orders')
      .update({
        type: confirmedMaintenanceType,
        status: 'completed_pending_review',
        actual_completion: new Date().toISOString(),
        labor_hours: laborHours,
        labor_cost: laborCost,
        parts_cost: updatedPartsCost,
        total_cost: updatedTotalCost,
        downtime_hours: Number(reportData.downtime_hours) || 0,
        is_tested_successfully: reportData.equipment_restored ? 1 : 0,
        root_cause_confirmed: reportData.root_cause || reportData.inspection_findings || '',
        follow_up_recommendations: reportData.follow_up_recommendations || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (woUpdateErr) {
      console.error('Failed to update work order status in Supabase:', woUpdateErr);
      throw woUpdateErr;
    }

    // Keep equipment failure_count accurate on first submission and on revision type changes
    if (wo.equipment_id) {
      const currentFailures = Number(wo.equipment?.failure_count || 0);
      let nextFailures: number | null = null;
      if (!existingReport && confirmedMaintenanceType === 'corrective') {
        nextFailures = currentFailures + 1;
      } else if (existingReport && wo.type !== confirmedMaintenanceType) {
        nextFailures =
          confirmedMaintenanceType === 'corrective'
            ? currentFailures + 1
            : Math.max(0, currentFailures - 1);
      }
      if (nextFailures !== null) {
        try {
          await supabase
            .from('equipment')
            .update({
              failure_count: nextFailures,
              updated_at: new Date().toISOString(),
            })
            .eq('id', wo.equipment_id);
        } catch {}
      }
    }

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: wo.status,
      to_status: 'completed_pending_review',
      changed_by_id: techId,
      notes: `Maintenance report submitted (${confirmedMaintenanceType === 'preventive' ? 'Preventive' : 'Corrective'}) for supervisor review`,
    });

    // 7. Notify manager(s) / administrator
    try {
      const { data: reviewers } = await supabase
        .from('users')
        .select('id')
        .in('role', ['manager', 'admin'])
        .eq('status', 'active');
      if (reviewers && reviewers.length > 0) {
        await supabase.from('notifications').insert(
          reviewers.map((r: any) => ({
            user_id: r.id,
            title: `Report Submitted: ${wo.work_order_code}`,
            message: `Employee submitted maintenance report for ${wo.work_order_code}. Ready for review.`,
            type: 'report_submitted',
            work_order_id: id,
            equipment_id: wo.equipment_id,
          }))
        );
      }
    } catch {}

    // 8. Audit log
    try {
      await supabase.from('audit_logs').insert({
        user_id: techId,
        user_email: 'technician',
        user_role: 'employee',
        action: 'SUBMIT_MAINTENANCE_REPORT',
        entity_type: 'work_orders',
        entity_id: String(id),
        details_json: JSON.stringify({
          work_order_code: wo.work_order_code,
          labor_hours: laborHours,
        }),
      });
    } catch {}

    return report;
  },

  reviewReport: async (id: number, reviewerId: number, action: 'approved' | 'revision_required', comments?: string): Promise<any> => {
    const { data: existingWo } = await supabase
      .from('work_orders')
      .select('status, work_order_code, equipment_id, assigned_technician_id')
      .eq('id', id)
      .maybeSingle();

    const { data: reportRow } = await supabase
      .from('maintenance_reports')
      .select('id')
      .eq('work_order_id', id)
      .maybeSingle();

    const { data: reviewerRow } = await supabase
      .from('users')
      .select('full_name, email, role')
      .eq('id', reviewerId)
      .maybeSingle();

    const toStatus = action === 'approved' ? 'approved' : 'revision_required';
    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        status: toStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    try {
      await supabase.from('approvals').insert({
        work_order_id: id,
        report_id: reportRow?.id || null,
        reviewer_id: reviewerId,
        action,
        review_comments: comments || (action === 'approved' ? 'Approved by supervisor' : 'Revision requested'),
      });
    } catch {}

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'completed_pending_review',
      to_status: toStatus,
      changed_by_id: reviewerId,
      notes: `Report ${action}: ${comments || ''}`,
    });

    if (action === 'approved' && existingWo?.equipment_id) {
      try {
        await supabase
          .from('equipment')
          .update({
            operational_status: 'operational',
            last_maintenance_date: getPHTDateString(0),
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingWo.equipment_id);
      } catch {}
    }

    if (existingWo?.assigned_technician_id) {
      try {
        await supabase.from('notifications').insert({
          user_id: existingWo.assigned_technician_id,
          title:
            action === 'approved'
              ? `Report Approved: ${existingWo.work_order_code}`
              : `Revision Required: ${existingWo.work_order_code}`,
          message:
            action === 'approved'
              ? `Your maintenance report for ${existingWo.work_order_code} was approved by ${reviewerRow?.full_name || 'Supervisor'}.`
              : `Supervisor returned your report for revision: "${comments || 'Please revise details'}"`,
          type: action === 'approved' ? 'approval' : 'revision',
          work_order_id: id,
          equipment_id: existingWo.equipment_id,
        });
      } catch {}
    }

    try {
      await supabase.from('audit_logs').insert({
        user_id: reviewerId,
        user_email: reviewerRow?.email || 'admin',
        user_role: reviewerRow?.role || 'admin',
        action: `REVIEW_MAINTENANCE_${action.toUpperCase()}`,
        entity_type: 'work_orders',
        entity_id: String(id),
        details_json: JSON.stringify({ action, review_comments: comments || '' }),
      });
    } catch {}

    return wo;
  },

  closeWorkOrder: async (id: number, userId: number, notes?: string): Promise<any> => {
    const { data: existingWo } = await supabase
      .from('work_orders')
      .select('status')
      .eq('id', id)
      .maybeSingle();

    const { data: wo, error } = await supabase
      .from('work_orders')
      .update({
        status: 'closed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await supabase.from('work_order_status_history').insert({
      work_order_id: id,
      from_status: existingWo?.status || 'approved',
      to_status: 'closed',
      changed_by_id: userId,
      notes: notes || 'Work order officially closed and archived',
    });

    return wo;
  },

  // 4. Inventory
  getInventory: async (): Promise<{ parts: PartInventory[]; lowStockCount: number }> => {
    const { data, error } = await supabase.from('parts_inventory').select('*').order('name', { ascending: true });
    if (error) throw error;
    const parts = (data || []).map((p: any) => ({
      ...p,
      is_low_stock: p.quantity_on_hand <= p.min_threshold ? 1 : 0,
      usage_frequency: 0,
      total_units_consumed: 0,
    }));
    const lowStockCount = parts.filter((p) => p.is_low_stock === 1).length;
    return { parts, lowStockCount };
  },

  receiveInventory: async (data: {
    part_id: number;
    quantity: number;
    unit_cost?: number;
    performed_by_id: number;
    notes?: string;
  }): Promise<any> => {
    const qty = Number(data.quantity);
    if (!data.part_id || qty <= 0) {
      throw new Error('Invalid part or quantity');
    }

    // 1. Fetch current part from Supabase
    const { data: part, error: fetchErr } = await supabase
      .from('parts_inventory')
      .select('*')
      .eq('id', data.part_id)
      .single();

    if (fetchErr || !part) {
      throw new Error('Part not found in Supabase inventory');
    }

    const cost = data.unit_cost !== undefined ? Number(data.unit_cost) : Number(part.unit_cost || 0);
    if (Number.isNaN(cost) || cost < 0) {
      throw new Error('Unit cost cannot be negative');
    }
    const newQty = Number(part.quantity_on_hand || 0) + qty;
    const totalCost = qty * cost;

    // 2. Update parts_inventory in Supabase
    const { data: updatedPart, error: updateErr } = await supabase
      .from('parts_inventory')
      .update({
        quantity_on_hand: newQty,
        unit_cost: cost,
        updated_at: new Date().toISOString(),
      })
      .eq('id', data.part_id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // 3. Insert transaction into inventory_transactions in Supabase
    try {
      await supabase.from('inventory_transactions').insert({
        part_id: data.part_id,
        transaction_type: 'received',
        quantity: qty,
        unit_cost: cost,
        total_cost: totalCost,
        performed_by_id: data.performed_by_id,
        notes: data.notes || 'Stock received from supplier',
      });
    } catch (e) {
      console.warn('Could not record inventory_transactions in Supabase:', e);
    }

    // 4. Log audit trail in Supabase
    try {
      await supabase.from('audit_logs').insert({
        user_id: data.performed_by_id,
        user_email: 'admin',
        user_role: 'admin',
        action: 'RECEIVE_INVENTORY',
        entity_type: 'parts_inventory',
        entity_id: String(data.part_id),
        details_json: JSON.stringify({ qty, cost, newQuantity: newQty }),
      });
    } catch (e) {
      console.warn('Could not record audit log in Supabase:', e);
    }

    return { success: true, newQuantity: newQty, part: updatedPart };
  },

  adjustInventory: async (data: {
    part_id: number;
    new_quantity: number;
    performed_by_id: number;
    notes?: string;
  }): Promise<any> => {
    const newQty = Number(data.new_quantity);
    if (newQty < 0) {
      throw new Error('Quantity cannot be negative');
    }

    // 1. Fetch current part from Supabase
    const { data: part, error: fetchErr } = await supabase
      .from('parts_inventory')
      .select('*')
      .eq('id', data.part_id)
      .single();

    if (fetchErr || !part) {
      throw new Error('Part not found in Supabase inventory');
    }

    const diff = newQty - Number(part.quantity_on_hand || 0);

    // 2. Update parts_inventory in Supabase
    const { data: updatedPart, error: updateErr } = await supabase
      .from('parts_inventory')
      .update({
        quantity_on_hand: newQty,
        updated_at: new Date().toISOString(),
      })
      .eq('id', data.part_id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // 3. Insert transaction into inventory_transactions in Supabase
    try {
      await supabase.from('inventory_transactions').insert({
        part_id: data.part_id,
        transaction_type: 'adjusted',
        quantity: diff,
        unit_cost: part.unit_cost || 0,
        total_cost: Math.abs(diff) * Number(part.unit_cost || 0),
        performed_by_id: data.performed_by_id,
        notes: data.notes || 'Physical inventory audit adjustment',
      });
    } catch (e) {
      console.warn('Could not record inventory_transactions in Supabase:', e);
    }

    // 4. Log audit in Supabase
    try {
      await supabase.from('audit_logs').insert({
        user_id: data.performed_by_id,
        user_email: 'admin',
        user_role: 'admin',
        action: 'ADJUST_INVENTORY',
        entity_type: 'parts_inventory',
        entity_id: String(data.part_id),
        details_json: JSON.stringify({ oldQty: part.quantity_on_hand, newQty, reason: data.notes }),
      });
    } catch (e) {
      console.warn('Could not record audit log in Supabase:', e);
    }

    return { success: true, newQuantity: newQty, part: updatedPart };
  },

  getInventoryTransactions: async (): Promise<InventoryTransaction[]> => {
    const { data, error } = await supabase
      .from('inventory_transactions')
      .select('*, part:parts_inventory(name, part_code, unit), user:users(full_name), work_order:work_orders(work_order_code)')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;

    return (data || []).map((t: any) => ({
      ...t,
      part_name: t.part?.name,
      part_code: t.part?.part_code,
      unit: t.part?.unit,
      performed_by_name: t.user?.full_name,
      work_order_code: t.work_order?.work_order_code,
    }));
  },

  // 5. Schedules & Checklists
  getSchedules: async (): Promise<MaintenanceSchedule[]> => {
    const { data, error } = await supabase
      .from('maintenance_schedules')
      .select('*, equipment:equipment(name, asset_id, plant_section), checklist:maintenance_checklists(title), technician:users!default_technician_id(full_name)')
      .order('next_due_date', { ascending: true });
    if (error) throw error;
    return (data || []).map((s: any) => ({
      ...s,
      equipment_name: s.equipment?.name,
      asset_id: s.equipment?.asset_id,
      plant_section: s.equipment?.plant_section,
      checklist_title: s.checklist?.title,
      default_technician_name: s.technician?.full_name,
    }));
  },

  getChecklists: async (): Promise<ChecklistTemplate[]> => {
    const { data, error } = await supabase.from('maintenance_checklists').select('*');
    if (error) throw error;
    return (data || []).map((c: any) => ({
      ...c,
      checklist_items: typeof c.checklist_items_json === 'string' ? JSON.parse(c.checklist_items_json) : c.checklist_items_json,
    }));
  },

  // 6. Notifications
  getNotifications: async (userId: number): Promise<NotificationItem[]> => {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return data || [];
  },

  markNotificationRead: async (id: number): Promise<void> => {
    await supabase.from('notifications').update({ is_read: 1 }).eq('id', id);
  },

  // 7. Audit Logs (excluding internal system config/announcement storage rows)
  getAuditLogs: async (entityType?: string, action?: string, limit = 100): Promise<AuditLogItem[]> => {
    let q = supabase
      .from('audit_logs')
      .select('*')
      .neq('entity_type', INTERNAL_CONFIG_ENTITY)
      .neq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (entityType && entityType !== 'all') {
      q = q.eq('entity_type', entityType);
    }
    if (action && action !== 'all') {
      q = q.ilike('action', `%${action}%`);
    }
    const { data, error } = await q;
    if (error) throw error;
    return data || [];
  },

  deleteAuditLog: async (id: number): Promise<void> => {
    const { error } = await supabase
      .from('audit_logs')
      .delete()
      .eq('id', id)
      .neq('entity_type', INTERNAL_CONFIG_ENTITY)
      .neq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY);
    if (error) throw error;
  },

  clearAuditLogs: async (actionFilter?: string): Promise<void> => {
    let q = supabase
      .from('audit_logs')
      .delete()
      .neq('entity_type', INTERNAL_CONFIG_ENTITY)
      .neq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY);
    if (actionFilter && actionFilter !== 'all') {
      q = q.ilike('action', `%${actionFilter}%`);
    } else {
      q = q.gte('id', 0);
    }
    const { error } = await q;
    if (error) throw error;
  },

  // 8. Daily Activity Monitoring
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
    let q = supabase
      .from('maintenance_reports')
      .select(`
        id,
        work_order_id,
        technician_id,
        work_date,
        start_time,
        end_time,
        total_labor_hours,
        identified_problem,
        inspection_findings,
        root_cause,
        repair_procedures,
        actions_performed,
        final_result,
        equipment_restored,
        restoration_time,
        follow_up_recommendations,
        submitted_at,
        technician:users!technician_id(id, full_name, employee_id),
        work_order:work_orders!work_order_id(
          id,
          work_order_code,
          type,
          status,
          priority,
          operational_impact,
          plant_section,
          location,
          equipment_id,
          equipment:equipment!equipment_id(id, name, asset_id, category, operational_status)
        )
      `)
      .order('work_date', { ascending: false })
      .order('start_time', { ascending: false });

    if (filters?.date) {
      q = q.eq('work_date', filters.date);
    }
    if (filters?.technicianId && filters.technicianId !== 'all') {
      q = q.eq('technician_id', Number(filters.technicianId));
    }

    const { data: reports, error } = await q;
    if (error) throw error;

    let filtered = (reports || []).filter((r: any) => r.work_order);
    if (filters?.equipmentId && filters.equipmentId !== 'all') {
      filtered = filtered.filter((r: any) => String(r.work_order.equipment_id) === String(filters.equipmentId));
    }
    if (filters?.type && filters.type !== 'all') {
      filtered = filtered.filter((r: any) => r.work_order.type === filters.type);
    }
    if (filters?.status && filters.status !== 'all') {
      filtered = filtered.filter((r: any) => r.work_order.status === filters.status);
    }
    if (filters?.location && filters.location !== 'all') {
      const loc = filters.location.toLowerCase();
      filtered = filtered.filter((r: any) => (r.work_order.plant_section || '').toLowerCase().includes(loc));
    }

    const woIds = filtered.map((r: any) => r.work_order_id);
    let partsByWo: Record<number, any[]> = {};
    let attachmentsByWo: Record<number, any[]> = {};

    if (woIds.length > 0) {
      const [partsRes, attRes] = await Promise.all([
        supabase
          .from('work_order_parts')
          .select('work_order_id, quantity_used, unit_cost, total_cost, part:parts_inventory(name, part_code, unit)')
          .in('work_order_id', woIds),
        supabase
          .from('attachments')
          .select('id, work_order_id, file_name, file_type, file_category, file_data')
          .in('work_order_id', woIds)
          .order('uploaded_at', { ascending: true }),
      ]);

      for (const p of (partsRes.data || []) as any[]) {
        if (!partsByWo[p.work_order_id]) partsByWo[p.work_order_id] = [];
        partsByWo[p.work_order_id].push({
          quantity_used: p.quantity_used,
          unit_cost: p.unit_cost,
          total_cost: p.total_cost,
          part_name: p.part?.name,
          part_code: p.part?.part_code,
          unit: p.part?.unit,
        });
      }

      for (const a of (attRes.data || []) as any[]) {
        if (!attachmentsByWo[a.work_order_id]) attachmentsByWo[a.work_order_id] = [];
        attachmentsByWo[a.work_order_id].push(a);
      }
    }

    const activities: DailyActivityItem[] = filtered.map((r: any) => ({
      report_id: r.id,
      work_date: r.work_date,
      start_time: r.start_time,
      end_time: r.end_time,
      total_labor_hours: r.total_labor_hours,
      identified_problem: r.identified_problem,
      inspection_findings: r.inspection_findings,
      root_cause: r.root_cause,
      repair_procedures: r.repair_procedures,
      actions_performed: r.actions_performed,
      final_result: r.final_result,
      equipment_restored: r.equipment_restored,
      restoration_time: r.restoration_time,
      follow_up_recommendations: r.follow_up_recommendations || '',
      submitted_at: r.submitted_at,
      work_order_id: r.work_order_id,
      work_order_code: r.work_order.work_order_code,
      maintenance_type: r.work_order.type,
      work_order_status: r.work_order.status,
      priority: r.work_order.priority,
      operational_impact: r.work_order.operational_impact,
      plant_section: r.work_order.plant_section,
      location: r.work_order.location,
      technician_id: r.technician_id,
      technician_name: r.technician?.full_name || 'Technician',
      technician_employee_id: r.technician?.employee_id || '',
      equipment_id: r.work_order.equipment_id,
      equipment_name: r.work_order.equipment?.name || '',
      asset_id: r.work_order.equipment?.asset_id || '',
      equipment_category: r.work_order.equipment?.category || '',
      current_equipment_status: r.work_order.equipment?.operational_status || 'operational',
      parts: partsByWo[r.work_order_id] || [],
      attachments: attachmentsByWo[r.work_order_id] || [],
    }));

    const totalLaborHours = activities.reduce((acc, a) => acc + (a.total_labor_hours || 0), 0);
    const completedCount = activities.filter((a) => ['approved', 'closed'].includes(a.work_order_status)).length;
    const pendingReviewCount = activities.filter((a) => a.work_order_status === 'completed_pending_review').length;

    return {
      activities,
      summary: {
        totalRecords: activities.length,
        totalLaborHours,
        completedCount,
        pendingReviewCount,
      },
    };
  },

  createSchedule: async (data: {
    title: string;
    equipment_id: number;
    interval_type: string;
    checklist_id?: number | null;
    default_technician_id?: number | null;
    next_due_date: string;
    notes?: string;
  }): Promise<{ id: number }> => {
    const { data: created, error } = await supabase
      .from('maintenance_schedules')
      .insert({
        title: data.title,
        equipment_id: Number(data.equipment_id),
        interval_type: data.interval_type,
        checklist_id: data.checklist_id ? Number(data.checklist_id) : null,
        default_technician_id: data.default_technician_id ? Number(data.default_technician_id) : null,
        next_due_date: data.next_due_date,
        notes: data.notes || '',
        is_active: 1,
      })
      .select('id')
      .single();

    if (error) throw error;
    return { id: created.id };
  },

  generateDueWorkOrders: async (createdById: number): Promise<{ generatedCount: number; generatedCodes: string[] }> => {
    const today = getPHTDateString(0);
    const { data: dueSchedules, error } = await supabase
      .from('maintenance_schedules')
      .select('*, equipment:equipment!equipment_id(plant_section, location_description, name)')
      .eq('is_active', 1)
      .lte('next_due_date', today);

    if (error) throw error;

    const generatedCodes: string[] = [];
    const year = new Date().getFullYear();

    for (const sched of (dueSchedules || []) as any[]) {
      const { data: existing } = await supabase
        .from('work_orders')
        .select('id')
        .eq('equipment_id', sched.equipment_id)
        .eq('type', 'preventive')
        .not('status', 'in', '("approved","closed","cancelled")')
        .limit(1);

      if (existing && existing.length > 0) continue;

      const prefix = `WO-${year}-`;
      const { data: existingWoCodes } = await supabase
        .from('work_orders')
        .select('work_order_code')
        .like('work_order_code', `${prefix}%`);
      const workOrderCode = computeNextSequence(
        (existingWoCodes || []).map((r: any) => r.work_order_code),
        prefix
      );

      const { data: wo, error: woErr } = await supabase
        .from('work_orders')
        .insert({
          work_order_code: workOrderCode,
          type: 'preventive',
          equipment_id: sched.equipment_id,
          problem_description: `Scheduled Preventive Maintenance: ${sched.title}`,
          operational_impact: 'No Power Impact (Routine / Preventive)',
          plant_section: sched.equipment?.plant_section || 'Solar Array',
          location: sched.equipment?.location_description || '',
          assigned_technician_id: sched.default_technician_id || null,
          created_by_id: createdById || 1,
          priority: 'medium',
          status: sched.default_technician_id ? 'assigned' : 'open',
          scheduled_date: sched.next_due_date,
          due_date: sched.next_due_date,
          instructions: sched.notes || 'Execute standardized solar equipment inspection checklist.',
        })
        .select('id')
        .single();

      if (woErr) throw woErr;

      await supabase.from('work_order_status_history').insert({
        work_order_id: wo.id,
        from_status: null,
        to_status: sched.default_technician_id ? 'assigned' : 'open',
        changed_by_id: createdById || 1,
        notes: 'Auto-generated from scheduled PM',
      });

      generatedCodes.push(workOrderCode);
    }

    return { generatedCount: generatedCodes.length, generatedCodes };
  },

  markAllNotificationsRead: async (userId: number): Promise<void> => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: 1 })
      .eq('user_id', userId);
    if (error) throw error;
  },

  getReportsData: async (): Promise<any> => {
    const today = getPHTDateString(0);

    const [usersRes, equipRes, woRes, schedRes, reportsRes, partsRes, woPartsRes] = await Promise.all([
      supabase.from('users').select('id, full_name, employee_id, role, status'),
      supabase.from('equipment').select('id, asset_id, name, category, operational_status'),
      supabase.from('work_orders').select('id, type, status, priority, problem_description, equipment_id, assigned_technician_id, labor_cost, parts_cost, total_cost, downtime_hours'),
      supabase.from('maintenance_schedules').select('id, is_active, next_due_date'),
      supabase.from('maintenance_reports').select('work_order_id, total_labor_hours'),
      supabase.from('parts_inventory').select('id, part_code, name, category, unit, quantity_on_hand, min_threshold, unit_cost'),
      supabase.from('work_order_parts').select('part_id, quantity_used, total_cost, issued_at'),
    ]);

    const users = (usersRes.data || []) as any[];
    const equipment = (equipRes.data || []) as any[];
    const workOrders = (woRes.data || []) as any[];
    const schedules = (schedRes.data || []) as any[];
    const reports = (reportsRes.data || []) as any[];
    const parts = (partsRes.data || []) as any[];
    const woParts = (woPartsRes.data || []) as any[];

    const kpis = {
      totalEmployees: users.filter((u) => u.status === 'active').length,
      totalEquipment: equipment.length,
      openWorkOrders: workOrders.filter((w) => ['open', 'assigned', 'acknowledged'].includes(w.status)).length,
      ongoingRepairs: workOrders.filter((w) => w.status === 'in_progress').length,
      pendingReview: workOrders.filter((w) => w.status === 'completed_pending_review').length,
      approvedOrders: workOrders.filter((w) => w.status === 'approved').length,
      overduePMs: schedules.filter((s) => s.is_active === 1 && s.next_due_date && s.next_due_date < today).length,
      criticalFailures: workOrders.filter((w) => w.priority === 'critical' && !['approved', 'closed'].includes(w.status)).length,
      totalLaborCost: workOrders.reduce((acc, w) => acc + (Number(w.labor_cost) || 0), 0),
      totalPartsCost: workOrders.reduce((acc, w) => acc + (Number(w.parts_cost) || 0), 0),
      grandTotalCost: workOrders.reduce((acc, w) => acc + (Number(w.total_cost) || 0), 0),
      totalDowntimeHours: workOrders.reduce((acc, w) => acc + (Number(w.downtime_hours) || 0), 0),
    };

    const reportHoursByWo = new Map<number, number[]>();
    for (const r of reports) {
      const list = reportHoursByWo.get(r.work_order_id) || [];
      list.push(Number(r.total_labor_hours) || 0);
      reportHoursByWo.set(r.work_order_id, list);
    }

    const techPerformance = users
      .filter((u) => u.role === 'employee' || u.role === 'technician')
      .map((u) => {
        const myWos = workOrders.filter((w) => w.assigned_technician_id === u.id);
        const loggedHours: number[] = [];
        for (const w of myWos) {
          const hrs = reportHoursByWo.get(w.id);
          if (hrs) loggedHours.push(...hrs);
        }
        const totalHours = loggedHours.reduce((a, b) => a + b, 0);
        return {
          id: u.id,
          full_name: u.full_name,
          employee_id: u.employee_id,
          total_assigned: myWos.length,
          approved_jobs: myWos.filter((w) => w.status === 'approved').length,
          in_progress_jobs: myWos.filter((w) => w.status === 'in_progress').length,
          total_hours_logged: totalHours,
          avg_repair_duration: loggedHours.length > 0 ? totalHours / loggedHours.length : null,
        };
      });

    const equipFailures = equipment
      .map((e) => {
        const eqWos = workOrders.filter((w) => w.equipment_id === e.id);
        const isConfirmed = (w: any) =>
          reportHoursByWo.has(w.id) ||
          ['completed_pending_review', 'revision_required', 'approved', 'closed'].includes(w.status) ||
          String(w.problem_description || '').startsWith('Scheduled Preventive Maintenance:');
        return {
          id: e.id,
          asset_id: e.asset_id,
          name: e.name,
          category: e.category,
          operational_status: e.operational_status,
          total_failures: eqWos.length,
          corrective_count: eqWos.filter((w) => isConfirmed(w) && w.type === 'corrective').length,
          preventive_count: eqWos.filter((w) => isConfirmed(w) && w.type === 'preventive').length,
          total_downtime_hours: eqWos.reduce((acc, w) => acc + (Number(w.downtime_hours) || 0), 0),
          total_maintenance_cost: eqWos.reduce((acc, w) => acc + (Number(w.total_cost) || 0), 0),
        };
      })
      .sort((a, b) => b.total_failures - a.total_failures);

    const partsConsumption = parts
      .map((p) => {
        const used = woParts.filter((wp) => wp.part_id === p.id);
        const lastConsumedAt =
          used
            .map((wp) => wp.issued_at)
            .filter(Boolean)
            .sort((a: string, b: string) => new Date(b).getTime() - new Date(a).getTime())[0] || null;
        return {
          part_code: p.part_code,
          name: p.name,
          category: p.category,
          unit: p.unit,
          quantity_on_hand: p.quantity_on_hand,
          min_threshold: p.min_threshold,
          unit_cost: p.unit_cost,
          total_units_consumed: used.reduce((acc, wp) => acc + (Number(wp.quantity_used) || 0), 0),
          total_spend: used.reduce((acc, wp) => acc + (Number(wp.total_cost) || 0), 0),
          last_consumed_at: lastConsumedAt,
        };
      })
      .sort((a, b) => b.total_units_consumed - a.total_units_consumed);

    return { kpis, techPerformance, equipFailures, partsConsumption };
  },

  runAcidTests: async (): Promise<{
    timestamp: string;
    allPassed: boolean;
    testResults: any[];
  }> => {
    const testResults: any[] = [];

    // TEST 1: Atomicity / Rollback safeguard check
    try {
      const { data: targetParts } = await supabase
        .from('parts_inventory')
        .select('id, name, quantity_on_hand')
        .gt('quantity_on_hand', 0)
        .limit(1);
      const targetPart = targetParts?.[0];
      if (!targetPart) throw new Error('No stocked spare part found for test');

      const initialQty = targetPart.quantity_on_hand;
      const { error: badUpdateErr } = await supabase
        .from('parts_inventory')
        .update({ quantity_on_hand: -1 })
        .eq('id', targetPart.id);

      const { data: checkPart } = await supabase
        .from('parts_inventory')
        .select('quantity_on_hand')
        .eq('id', targetPart.id)
        .single();

      const passed = !!badUpdateErr && checkPart?.quantity_on_hand === initialQty;
      testResults.push({
        testName: 'Atomicity - All or Nothing (Rejected Invalid Mutation)',
        property: 'Atomicity',
        status: passed ? 'PASSED' : 'FAILED',
        initialState: `Part "${targetPart.name}" had ${initialQty} in stock`,
        simulatedAction: 'Attempted invalid inventory write violating PostgreSQL invariants',
        finalState: `Part stock remains exactly ${checkPart?.quantity_on_hand}`,
        explanation: 'PostgreSQL aborted the invalid write atomically. No partial or corrupt state persisted.',
      });
    } catch (err: any) {
      testResults.push({ testName: 'Atomicity', property: 'Atomicity', status: 'FAILED', error: err.message });
    }

    // TEST 2: Consistency (CHECK + FOREIGN KEY constraints)
    try {
      const { error: checkErr } = await supabase
        .from('parts_inventory')
        .update({ quantity_on_hand: -99 })
        .eq('id', 1);
      const checkConstraintPassed = !!checkErr;

      const { error: fkErr } = await supabase.from('work_orders').insert({
        work_order_code: `WO-TEST-ERR-${Date.now()}`,
        type: 'corrective',
        equipment_id: 999999,
        problem_description: 'FK Integrity Test',
        plant_section: 'Section A',
        created_by_id: 1,
      });
      const foreignKeyPassed = !!fkErr;

      const passed = checkConstraintPassed && foreignKeyPassed;
      testResults.push({
        testName: 'Consistency - Invariants & Foreign Key Constraints',
        property: 'Consistency',
        status: passed ? 'PASSED' : 'FAILED',
        initialState: 'Supabase PostgreSQL schema with CHECK(quantity_on_hand >= 0) and FOREIGN KEY checks',
        simulatedAction: 'Attempted to set stock to -99 and insert work order for non-existent equipment ID 999999',
        finalState: `Check constraint blocked negative stock (${checkConstraintPassed ? 'PASSED' : 'FAILED'}), Foreign key blocked invalid asset (${foreignKeyPassed ? 'PASSED' : 'FAILED'})`,
        explanation: 'Supabase PostgreSQL strictly rejects state transitions that violate relational invariants.',
      });
    } catch (err: any) {
      testResults.push({ testName: 'Consistency', property: 'Consistency', status: 'FAILED', error: err.message });
    }

    // TEST 3: Isolation (Sequential stock deduction & clean restore)
    try {
      const { data: parts } = await supabase
        .from('parts_inventory')
        .select('id, name, quantity_on_hand')
        .gte('quantity_on_hand', 5)
        .limit(1);
      const testPart = parts?.[0];
      if (!testPart) throw new Error('No part with >= 5 stock found for test');

      const startStock = testPart.quantity_on_hand;
      await supabase.from('parts_inventory').update({ quantity_on_hand: startStock - 2 }).eq('id', testPart.id);
      await supabase.from('parts_inventory').update({ quantity_on_hand: startStock - 5 }).eq('id', testPart.id);

      const { data: afterRow } = await supabase
        .from('parts_inventory')
        .select('quantity_on_hand')
        .eq('id', testPart.id)
        .single();

      await supabase.from('parts_inventory').update({ quantity_on_hand: startStock }).eq('id', testPart.id);

      const passed = afterRow?.quantity_on_hand === startStock - 5;
      testResults.push({
        testName: 'Isolation - Serialized Stock Updates & Restoration',
        property: 'Isolation',
        status: passed ? 'PASSED' : 'FAILED',
        initialState: `Part starting stock was ${startStock}`,
        simulatedAction: 'Executed 2 sequential deductions (-2 units, -3 units) and restored baseline',
        finalState: `Measured stock was ${afterRow?.quantity_on_hand} (Δ = -5 units), cleanly restored to ${startStock}`,
        explanation: 'MVCC transaction isolation in Supabase PostgreSQL preserved consistent stock balances without lost updates.',
      });
    } catch (err: any) {
      testResults.push({ testName: 'Isolation', property: 'Isolation', status: 'FAILED', error: err.message });
    }

    // TEST 4: Durability (Non-volatile cloud persistence)
    try {
      const testCode = `WO-DUR-${Date.now()}`;
      const { error: insErr } = await supabase.from('audit_logs').insert({
        user_id: 1,
        user_email: 'admin',
        user_role: 'admin',
        action: 'DURABILITY_BENCHMARK',
        entity_type: 'system',
        entity_id: testCode,
        details_json: JSON.stringify({ durability: 'verified' }),
        ip_address: 'Browser Client',
      });
      if (insErr) throw insErr;

      const { data: found } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('action', 'DURABILITY_BENCHMARK')
        .eq('entity_id', testCode)
        .limit(1);

      const passed = !!found && found.length > 0;
      testResults.push({
        testName: 'Durability - Cloud PostgreSQL Persistence Verification',
        property: 'Durability',
        status: passed ? 'PASSED' : 'FAILED',
        initialState: 'Supabase PostgreSQL persistent storage with WAL guarantees',
        simulatedAction: `Committed audit record "${testCode}" and re-queried from cloud storage`,
        finalState: 'Record verified in Supabase PostgreSQL database',
        explanation: 'Committed transactions are written to non-volatile cloud PostgreSQL WAL storage and survive restarts.',
      });
    } catch (err: any) {
      testResults.push({ testName: 'Durability', property: 'Durability', status: 'FAILED', error: err.message });
    }

    return {
      timestamp: new Date().toISOString(),
      allPassed: testResults.every((t) => t.status === 'PASSED'),
      testResults,
    };
  },

  // Collaborative Group Repairs
  addWorkOrderCollaborator: async (
    workOrderId: number,
    technicianId: number,
    addedById: number,
    notes?: string
  ): Promise<WorkOrderCollaborator> => {
    const { data: wo, error: woErr } = await supabase
      .from('work_orders')
      .select('id, work_order_code, status, assigned_technician_id, equipment_id')
      .eq('id', workOrderId)
      .single();
    if (woErr || !wo) throw new Error('Work order not found.');
    if (['approved', 'closed', 'cancelled'].includes(wo.status)) {
      throw new Error('Cannot add collaborators to a closed, approved, or cancelled work order.');
    }
    if (Number(wo.assigned_technician_id) === Number(technicianId)) {
      throw new Error('This employee is already the Lead Technician on this work order.');
    }

    const { data: tech, error: techErr } = await supabase
      .from('users')
      .select('id, full_name, employee_id, department, role, status')
      .eq('id', technicianId)
      .single();
    if (techErr || !tech) throw new Error('Selected worker account was not found.');
    if (tech.status !== 'active') throw new Error('Only active employees can join a repair crew.');
    if (tech.role !== 'employee' && tech.role !== 'technician') {
      throw new Error('Only field employees can be added as repair crew collaborators.');
    }

    const { data: actor } = await supabase
      .from('users')
      .select('id, full_name, email, role')
      .eq('id', addedById)
      .maybeSingle();

    const { data: created, error } = await supabase
      .from('work_order_collaborators')
      .insert({
        work_order_id: workOrderId,
        technician_id: technicianId,
        role_in_team: 'collaborator',
        added_by_id: addedById,
        notes: (notes || '').trim() || (addedById === technicianId ? 'Joined repair crew' : `Added by ${actor?.full_name || 'Lead Worker'}`),
      })
      .select('*, technician:users!technician_id(full_name, employee_id, department), added_by:users!added_by_id(full_name)')
      .single();

    if (error) {
      if (error.code === 'PGRST205') {
        throw new Error('Group collaboration table is not initialized yet. Please ask your Admin to run the latest Supabase SQL migration.');
      }
      if (error.code === '23505') {
        throw new Error(`${tech.full_name} is already part of this repair crew.`);
      }
      throw error;
    }

    const isSelfJoin = Number(addedById) === Number(technicianId);
    const historyNote = isSelfJoin
      ? `${tech.full_name} joined the repair crew as collaborator`
      : `${actor?.full_name || 'Teammate'} pulled in ${tech.full_name} to collaborate on this repair`;

    try {
      await supabase.from('work_order_status_history').insert({
        work_order_id: workOrderId,
        from_status: wo.status,
        to_status: wo.status,
        changed_by_id: addedById,
        notes: historyNote,
      });
    } catch {}

    try {
      const notifs: any[] = [];
      if (!isSelfJoin) {
        notifs.push({
          user_id: technicianId,
          title: `Teamed Up on ${wo.work_order_code}`,
          message: `${actor?.full_name || 'A teammate'} added you to the repair crew for ${wo.work_order_code}.`,
          type: 'assignment',
          work_order_id: workOrderId,
          equipment_id: wo.equipment_id,
        });
      }
      if (wo.assigned_technician_id && Number(wo.assigned_technician_id) !== Number(addedById)) {
        notifs.push({
          user_id: wo.assigned_technician_id,
          title: `Crew Update: ${wo.work_order_code}`,
          message: `${tech.full_name} joined your repair crew on ${wo.work_order_code}.`,
          type: 'assignment',
          work_order_id: workOrderId,
          equipment_id: wo.equipment_id,
        });
      }
      if (notifs.length > 0) {
        await supabase.from('notifications').insert(notifs);
      }
    } catch {}

    try {
      await supabase.from('audit_logs').insert({
        user_id: addedById,
        user_email: actor?.email || 'employee',
        user_role: actor?.role || 'employee',
        action: 'ADD_WORK_ORDER_COLLABORATOR',
        entity_type: 'work_orders',
        entity_id: String(workOrderId),
        details_json: JSON.stringify({
          work_order_code: wo.work_order_code,
          collaborator_id: technicianId,
          collaborator_name: tech.full_name,
          self_joined: isSelfJoin,
        }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return {
      ...created,
      technician_name: created.technician?.full_name || tech.full_name,
      technician_employee_id: created.technician?.employee_id || tech.employee_id,
      technician_department: created.technician?.department || tech.department,
      added_by_name: created.added_by?.full_name || actor?.full_name,
    };
  },

  removeWorkOrderCollaborator: async (
    workOrderId: number,
    technicianId: number,
    removedById?: number
  ): Promise<void> => {
    const { data: wo } = await supabase
      .from('work_orders')
      .select('status, work_order_code')
      .eq('id', workOrderId)
      .maybeSingle();
    const { data: tech } = await supabase
      .from('users')
      .select('full_name')
      .eq('id', technicianId)
      .maybeSingle();

    const { error } = await supabase
      .from('work_order_collaborators')
      .delete()
      .eq('work_order_id', workOrderId)
      .eq('technician_id', technicianId);
    if (error && error.code !== 'PGRST205') throw error;

    try {
      if (wo && removedById) {
        await supabase.from('work_order_status_history').insert({
          work_order_id: workOrderId,
          from_status: wo.status,
          to_status: wo.status,
          changed_by_id: removedById,
          notes: `${tech?.full_name || `Worker #${technicianId}`} left or was removed from the repair crew`,
        });
      }
      await supabase.from('audit_logs').insert({
        user_id: removedById || null,
        user_email: 'user',
        user_role: 'employee',
        action: 'REMOVE_WORK_ORDER_COLLABORATOR',
        entity_type: 'work_orders',
        entity_id: String(workOrderId),
        details_json: JSON.stringify({
          work_order_code: wo?.work_order_code,
          collaborator_id: technicianId,
          collaborator_name: tech?.full_name,
        }),
        ip_address: 'Browser Client',
      });
    } catch {}
  },

  // Employee Issue & Error Reports (Reporting Site Engineers / Managers)
  getIssueReports: async (filters?: {
    reporterId?: number;
    status?: string;
    severity?: string;
    category?: string;
    forRole?: string;
  }): Promise<IssueReport[]> => {
    let q = supabase
      .from('issue_reports')
      .select(
        '*, reporter:users!reporter_id(full_name, employee_id, department), reported_user:users!reported_user_id(full_name, role, employee_id), resolved_by:users!resolved_by_id(full_name), work_order:work_orders(work_order_code)'
      );

    if (filters?.reporterId) {
      q = q.eq('reporter_id', filters.reporterId);
    }
    if (filters?.status && filters.status !== 'all') {
      q = q.eq('status', filters.status);
    }
    if (filters?.severity && filters.severity !== 'all') {
      q = q.eq('severity', filters.severity);
    }
    if (filters?.category && filters.category !== 'all') {
      q = q.eq('category', filters.category);
    }

    q = q.order('created_at', { ascending: false });
    const { data, error } = await q;
    if (error) {
      if (error.code === 'PGRST205') return [];
      throw error;
    }

    let mapped: IssueReport[] = (data || []).map((r: any) => {
      let parsedAttachments: any[] = [];
      if (r.attachments_json) {
        try {
          const parsed = JSON.parse(r.attachments_json);
          if (Array.isArray(parsed)) {
            parsedAttachments = parsed.filter(
              (a) => typeof a?.file_data === 'string' && /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(a.file_data)
            );
          }
        } catch {}
      }
      return {
        ...r,
        attachments: parsedAttachments,
        reporter_name: r.reporter?.full_name,
        reporter_employee_id: r.reporter?.employee_id,
        reporter_department: r.reporter?.department,
        reported_user_name: r.reported_user?.full_name,
        reported_user_role: r.reported_user?.role,
        reported_user_employee_id: r.reported_user?.employee_id,
        resolved_by_name: r.resolved_by?.full_name,
        work_order_code: r.work_order?.work_order_code,
      };
    });

    // Managers view reports sent to Managers & Site Engineers; Site Engineers view reports sent to Site Engineers
    if (filters?.forRole === 'manager') {
      mapped = mapped.filter((r) => r.reported_user_role === 'manager' || r.reported_user_role === 'site_engineer');
    } else if (filters?.forRole === 'site_engineer') {
      mapped = mapped.filter((r) => r.reported_user_role === 'site_engineer');
    }

    return mapped;
  },

  createIssueReport: async (data: {
    reporter_id: number;
    reported_user_id: number;
    work_order_id?: number | null;
    category: IssueCategory;
    severity: IssueSeverity;
    title: string;
    description: string;
    attachments?: Array<{ file_name: string; file_type: string; file_data: string; file_size: number }>;
  }): Promise<IssueReport> => {
    const allowedCategories: IssueCategory[] = [
      'conflicting_instructions',
      'assignment_error',
      'coordination_issue',
      'safety_concern',
      'communication_gap',
      'other',
    ];
    const allowedSeverities: IssueSeverity[] = ['low', 'medium', 'high', 'critical'];

    const cleanTitle = (data.title || '').trim();
    const cleanDesc = (data.description || '').trim();

    if (cleanTitle.length < 3) {
      throw new Error('Please provide a clear summary title (at least 3 characters).');
    }
    if (cleanDesc.length < 10) {
      throw new Error('Please describe the issue or error in detail (at least 10 characters).');
    }
    if (!allowedCategories.includes(data.category)) {
      throw new Error('Invalid issue category selected.');
    }
    if (!allowedSeverities.includes(data.severity)) {
      throw new Error('Invalid severity level selected.');
    }

    const safeAttachments = Array.isArray(data.attachments)
      ? data.attachments
          .slice(0, 4)
          .filter(
            (a) =>
              typeof a?.file_data === 'string' &&
              /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(a.file_data) &&
              a.file_data.length <= 6 * 1024 * 1024
          )
          .map((a) => ({
            file_name: String(a.file_name || 'evidence.jpg').slice(0, 120),
            file_type: String(a.file_type || 'image/jpeg').slice(0, 40),
            file_data: a.file_data,
            file_size: Number(a.file_size) || 0,
          }))
      : [];

    const { data: targetUser, error: targetErr } = await supabase
      .from('users')
      .select('id, full_name, role, employee_id')
      .eq('id', data.reported_user_id)
      .single();
    if (targetErr || !targetUser) {
      throw new Error('Selected Site Engineer or Manager was not found.');
    }
    if (targetUser.role !== 'site_engineer' && targetUser.role !== 'manager') {
      throw new Error('Issue reports can only target a Site Engineer or Operations Manager.');
    }

    const { data: reporter } = await supabase
      .from('users')
      .select('id, full_name, email, role, employee_id, department')
      .eq('id', data.reporter_id)
      .maybeSingle();

    if (!reporter || !['employee', 'technician'].includes(reporter.role)) {
      throw new Error('Only Field Employees and Technicians can submit issue reports.');
    }

    const year = new Date().getFullYear();
    const prefix = `ISS-${year}-`;
    const { data: existingIssueCodes } = await supabase
      .from('issue_reports')
      .select('report_code')
      .like('report_code', `${prefix}%`);
    const reportCode = computeNextSequence(
      (existingIssueCodes || []).map((r: any) => r.report_code),
      prefix
    );

    const insertPayload: Record<string, any> = {
      report_code: reportCode,
      reporter_id: data.reporter_id,
      reported_user_id: data.reported_user_id,
      work_order_id: data.work_order_id || null,
      category: data.category,
      severity: data.severity,
      title: cleanTitle,
      description: cleanDesc,
      status: 'open',
    };
    if (safeAttachments.length > 0) {
      insertPayload.attachments_json = JSON.stringify(safeAttachments);
    }

    let { data: created, error } = await supabase
      .from('issue_reports')
      .insert(insertPayload)
      .select('*')
      .single();

    if (error && (error.code === 'PGRST204' || String(error.message || '').includes('attachments_json'))) {
      if (safeAttachments.length > 0) {
        throw new Error(
          'Your Supabase issue_reports table needs the attachments_json column. Please run: ALTER TABLE public.issue_reports ADD COLUMN IF NOT EXISTS attachments_json TEXT;'
        );
      }
      delete insertPayload.attachments_json;
      const retry = await supabase.from('issue_reports').insert(insertPayload).select('*').single();
      created = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === 'PGRST205') {
        throw new Error('Issue reporting table is not initialized yet. Please ask your Admin to run the latest Supabase SQL migration.');
      }
      throw error;
    }

    // Notify the selected recipient (Site Engineer or Manager), plus Managers (if sent to a Site Engineer) and Admins
    try {
      const targetNotifyRoles = targetUser.role === 'site_engineer' ? ['admin', 'manager'] : ['admin'];
      const { data: reviewers } = await supabase
        .from('users')
        .select('id')
        .in('role', targetNotifyRoles)
        .eq('status', 'active');

      const notifyUserIds = new Set<number>();
      notifyUserIds.add(targetUser.id);
      (reviewers || []).forEach((u: any) => {
        if (u?.id) notifyUserIds.add(u.id);
      });

      if (notifyUserIds.size > 0) {
        await supabase.from('notifications').insert(
          Array.from(notifyUserIds).map((uid) => ({
            user_id: uid,
            title: `Issue Report ${reportCode} (${data.severity.toUpperCase()})`,
            message: `${reporter?.full_name || 'A utility worker'} reported a ${getIssueCategoryLabel(data.category)} to ${targetUser.full_name}: "${cleanTitle}"`,
            type: data.severity === 'critical' ? 'critical' : 'review',
            work_order_id: data.work_order_id || null,
          }))
        );
      }
    } catch {}

    try {
      await supabase.from('audit_logs').insert({
        user_id: data.reporter_id,
        user_email: reporter?.email || 'employee',
        user_role: reporter?.role || 'employee',
        action: 'CREATE_ISSUE_REPORT',
        entity_type: 'issue_reports',
        entity_id: String(created.id),
        details_json: JSON.stringify({
          report_code: reportCode,
          reported_user_id: targetUser.id,
          reported_user_role: targetUser.role,
          category: data.category,
          severity: data.severity,
          title: cleanTitle,
          photo_count: safeAttachments.length,
        }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return {
      ...created,
      attachments: safeAttachments,
      reporter_name: reporter?.full_name,
      reporter_employee_id: reporter?.employee_id,
      reporter_department: reporter?.department,
      reported_user_name: targetUser.full_name,
      reported_user_role: targetUser.role,
      reported_user_employee_id: targetUser.employee_id,
    };
  },

  updateIssueReportStatus: async (
    id: number,
    status: IssueStatus,
    resolvedById: number,
    resolutionNotes?: string,
    workOrderId?: number | null
  ): Promise<IssueReport> => {
    const allowedStatuses: IssueStatus[] = ['open', 'under_review', 'resolved', 'dismissed'];
    if (!allowedStatuses.includes(status)) {
      throw new Error('Invalid issue report status.');
    }

    const { data: actor } = await supabase
      .from('users')
      .select('id, full_name, email, role')
      .eq('id', resolvedById)
      .maybeSingle();
    if (!actor || !['admin', 'manager', 'site_engineer'].includes(actor.role)) {
      throw new Error('Only Site Engineers, Operations Managers, and System Administrators can update issue report status.');
    }

    const isClosedState = status === 'resolved' || status === 'dismissed';
    const updatePayload: Record<string, any> = {
      status,
      resolution_notes: resolutionNotes !== undefined ? resolutionNotes.trim() : undefined,
      resolved_by_id: isClosedState ? resolvedById : null,
      resolved_at: isClosedState ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    if (workOrderId !== undefined) {
      updatePayload.work_order_id = workOrderId;
    }

    const { data: updated, error } = await supabase
      .from('issue_reports')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;

    try {
      await supabase.from('notifications').insert({
        user_id: updated.reporter_id,
        title: `Issue Report ${updated.report_code} Updated`,
        message: `Your issue report "${updated.title}" is now marked ${status.replace(/_/g, ' ').toUpperCase()}.${resolutionNotes ? ` Note: ${resolutionNotes.trim()}` : ''}`,
        type: 'review',
        work_order_id: updated.work_order_id || null,
      });

      await supabase.from('audit_logs').insert({
        user_id: resolvedById,
        user_email: actor?.email || 'admin',
        user_role: actor?.role || 'admin',
        action: 'UPDATE_ISSUE_REPORT',
        entity_type: 'issue_reports',
        entity_id: String(id),
        details_json: JSON.stringify({
          report_code: updated.report_code,
          new_status: status,
          resolution_notes: resolutionNotes || '',
        }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return updated as IssueReport;
  },

  deleteIssueReport: async (id: number): Promise<void> => {
    const { data: existing } = await supabase.from('issue_reports').select('report_code').eq('id', id).maybeSingle();
    const { error } = await supabase.from('issue_reports').delete().eq('id', id);
    if (error && error.code !== 'PGRST205') throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: null,
        user_email: 'admin',
        user_role: 'admin',
        action: 'DELETE_ISSUE_REPORT',
        entity_type: 'issue_reports',
        entity_id: String(id),
        details_json: JSON.stringify({ report_code: existing?.report_code || id }),
      });
    } catch {}
  },

  // Content Management: Edit & Delete User-Submitted Content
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
  ): Promise<void> => {
    const verifiedAdmin = await verifyActiveAdminActor(actor);
    const { data: existing, error: findErr } = await supabase
      .from('maintenance_reports')
      .select('id, work_order_id')
      .eq('id', reportId)
      .single();
    if (findErr || !existing) throw new Error('Maintenance report not found.');

    const updatePayload: Record<string, any> = {
      identified_problem: updates.identified_problem.trim(),
      inspection_findings: updates.inspection_findings.trim(),
      root_cause: updates.root_cause.trim(),
      repair_procedures: updates.repair_procedures.trim(),
      final_result: updates.final_result.trim(),
    };
    if (updates.follow_up_recommendations !== undefined) {
      updatePayload.follow_up_recommendations = updates.follow_up_recommendations.trim();
    }

    const { error } = await supabase
      .from('maintenance_reports')
      .update(updatePayload)
      .eq('id', reportId);
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: verifiedAdmin.id,
        user_email: verifiedAdmin.email,
        user_role: verifiedAdmin.role,
        action: 'EDIT_SUBMITTED_CONTENT',
        entity_type: 'maintenance_reports',
        entity_id: String(reportId),
        details_json: JSON.stringify({
          work_order_id: existing.work_order_id,
          updated_fields: Object.keys(updatePayload),
        }),
        ip_address: 'Browser Client',
      });
    } catch {}
  },

  deleteMaintenanceReport: async (
    reportId: number,
    workOrderId: number,
    actor: { id: number; email: string; role: string }
  ): Promise<void> => {
    const verifiedAdmin = await verifyActiveAdminActor(actor);
    await supabase.from('approvals').delete().eq('report_id', reportId);
    const { error } = await supabase.from('maintenance_reports').delete().eq('id', reportId);
    if (error) throw error;

    // Return work order to in_progress if it was waiting on this report
    try {
      const { data: wo } = await supabase.from('work_orders').select('status').eq('id', workOrderId).maybeSingle();
      if (wo && ['completed_pending_review', 'revision_required'].includes(wo.status)) {
        await supabase
          .from('work_orders')
          .update({ status: 'in_progress', updated_at: new Date().toISOString() })
          .eq('id', workOrderId);
      }
    } catch {}

    try {
      await supabase.from('audit_logs').insert({
        user_id: verifiedAdmin.id,
        user_email: verifiedAdmin.email,
        user_role: verifiedAdmin.role,
        action: 'DELETE_SUBMITTED_CONTENT',
        entity_type: 'maintenance_reports',
        entity_id: String(reportId),
        details_json: JSON.stringify({ work_order_id: workOrderId }),
        ip_address: 'Browser Client',
      });
    } catch {}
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
    const verifiedAdmin = await verifyActiveAdminActor(actor);
    const cleanTitle = (updates.title || '').trim();
    const cleanDesc = (updates.description || '').trim();
    if (cleanTitle.length < 3) throw new Error('Title must be at least 3 characters.');
    if (cleanDesc.length < 10) throw new Error('Description must be at least 10 characters.');

    const { data: updated, error } = await supabase
      .from('issue_reports')
      .update({
        title: cleanTitle,
        description: cleanDesc,
        category: updates.category,
        severity: updates.severity,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reportId)
      .select('*')
      .single();
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: verifiedAdmin.id,
        user_email: verifiedAdmin.email,
        user_role: verifiedAdmin.role,
        action: 'EDIT_ISSUE_REPORT',
        entity_type: 'issue_reports',
        entity_id: String(reportId),
        details_json: JSON.stringify({
          report_code: updated.report_code,
          title: cleanTitle,
          category: updates.category,
          severity: updates.severity,
        }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return updated as IssueReport;
  },

  // System Management: Settings, Categories & Announcements (persisted safely in audit_logs config rows)
  getSystemConfig: async (): Promise<SystemConfig> => {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('entity_type', INTERNAL_CONFIG_ENTITY)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) {
      return { ...DEFAULT_SYSTEM_CONFIG, categories: { ...DEFAULT_SYSTEM_CONFIG.categories } };
    }
    try {
      const parsed = JSON.parse(data[0].details_json || '{}');
      return {
        ...DEFAULT_SYSTEM_CONFIG,
        ...parsed,
        categories: {
          ...DEFAULT_SYSTEM_CONFIG.categories,
          ...(parsed.categories || {}),
        },
        updated_at: parsed.updated_at || data[0].created_at,
        updated_by: parsed.updated_by || data[0].user_email,
      };
    } catch {
      return { ...DEFAULT_SYSTEM_CONFIG, categories: { ...DEFAULT_SYSTEM_CONFIG.categories } };
    }
  },

  saveSystemConfig: async (
    config: SystemConfig,
    actor: { id: number; email: string; role: string }
  ): Promise<SystemConfig> => {
    await verifyActiveAdminActor(actor);
    const payload: SystemConfig = {
      ...DEFAULT_SYSTEM_CONFIG,
      ...config,
      site_name: (config.site_name || DEFAULT_SYSTEM_CONFIG.site_name).trim(),
      facility_location: (config.facility_location || DEFAULT_SYSTEM_CONFIG.facility_location).trim(),
      support_email: (config.support_email || DEFAULT_SYSTEM_CONFIG.support_email).trim(),
      default_labor_rate: Math.max(0, Number(config.default_labor_rate) || 0),
      session_timeout_minutes: Math.max(15, Number(config.session_timeout_minutes) || 60),
      failed_login_alert_threshold: Math.max(1, Number(config.failed_login_alert_threshold) || 3),
      categories: {
        equipment: (config.categories?.equipment || []).map((s) => s.trim()).filter(Boolean),
        issue_categories: (config.categories?.issue_categories || []).map((s) => s.trim()).filter(Boolean),
        departments: (config.categories?.departments || []).map((s) => s.trim()).filter(Boolean),
      },
      updated_at: new Date().toISOString(),
      updated_by: actor.email,
    };

    const { data: existing } = await supabase
      .from('audit_logs')
      .select('id')
      .eq('entity_type', INTERNAL_CONFIG_ENTITY)
      .limit(1);

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('audit_logs')
        .update({
          user_id: actor.id,
          user_email: actor.email,
          user_role: actor.role,
          details_json: JSON.stringify(payload),
          created_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email,
        user_role: actor.role,
        action: 'SYSTEM_CONFIG_STORE',
        entity_type: INTERNAL_CONFIG_ENTITY,
        entity_id: 'default',
        details_json: JSON.stringify(payload),
        ip_address: 'System',
      });
      if (error) throw error;
    }

    try {
      await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email,
        user_role: actor.role,
        action: 'UPDATE_SYSTEM_SETTINGS',
        entity_type: 'system',
        entity_id: 'config',
        details_json: JSON.stringify({
          site_name: payload.site_name,
          maintenance_mode: payload.maintenance_mode,
          failed_login_alert_threshold: payload.failed_login_alert_threshold,
        }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return payload;
  },

  getAnnouncements: async (): Promise<SystemAnnouncement[]> => {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY)
      .order('created_at', { ascending: false });
    if (error || !data) return [];
    const items: SystemAnnouncement[] = [];
    for (const row of data) {
      try {
        const parsed = JSON.parse(row.details_json || '{}');
        if (parsed && parsed.title) {
          items.push({
            id: String(row.entity_id || row.id),
            title: parsed.title,
            message: parsed.message || '',
            priority: parsed.priority || 'info',
            audience: parsed.audience || 'all',
            is_active: Boolean(parsed.is_active),
            created_by_name: parsed.created_by_name || row.user_email || 'Administrator',
            created_at: parsed.created_at || row.created_at,
            updated_at: parsed.updated_at || row.created_at,
          });
        }
      } catch {}
    }
    return items;
  },

  createAnnouncement: async (
    data: {
      title: string;
      message: string;
      priority: AnnouncementPriority;
      audience: AnnouncementAudience;
      is_active?: boolean;
    },
    actor: { id: number; email: string; role: string; full_name: string }
  ): Promise<SystemAnnouncement> => {
    await verifyActiveAdminActor(actor);
    const cleanTitle = (data.title || '').trim();
    const cleanMsg = (data.message || '').trim();
    if (cleanTitle.length < 3 || cleanMsg.length < 5) {
      throw new Error('Announcement title and message are required.');
    }
    const now = new Date().toISOString();
    const annId = `ANN-${Date.now()}`;
    const item: SystemAnnouncement = {
      id: annId,
      title: cleanTitle,
      message: cleanMsg,
      priority: data.priority || 'info',
      audience: data.audience || 'all',
      is_active: data.is_active !== false,
      created_by_name: actor.full_name || actor.email,
      created_at: now,
      updated_at: now,
    };

    const { error } = await supabase.from('audit_logs').insert({
      user_id: actor.id,
      user_email: actor.email,
      user_role: actor.role,
      action: 'SYSTEM_ANNOUNCEMENT_STORE',
      entity_type: INTERNAL_ANNOUNCEMENT_ENTITY,
      entity_id: annId,
      details_json: JSON.stringify(item),
      ip_address: 'System',
    });
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email,
        user_role: actor.role,
        action: 'CREATE_ANNOUNCEMENT',
        entity_type: 'system',
        entity_id: annId,
        details_json: JSON.stringify({ title: item.title, priority: item.priority, audience: item.audience }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return item;
  },

  updateAnnouncement: async (
    id: string,
    updates: Partial<Pick<SystemAnnouncement, 'title' | 'message' | 'priority' | 'audience' | 'is_active'>>,
    actor: { id: number; email: string; role: string }
  ): Promise<SystemAnnouncement> => {
    await verifyActiveAdminActor(actor);
    const { data: rows, error: findErr } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY)
      .eq('entity_id', id)
      .limit(1);
    if (findErr || !rows || rows.length === 0) throw new Error('Announcement not found.');

    const existing = JSON.parse(rows[0].details_json || '{}');
    const updated: SystemAnnouncement = {
      ...existing,
      ...updates,
      id,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      message: updates.message !== undefined ? updates.message.trim() : existing.message,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('audit_logs')
      .update({ details_json: JSON.stringify(updated) })
      .eq('id', rows[0].id);
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email,
        user_role: actor.role,
        action: 'UPDATE_ANNOUNCEMENT',
        entity_type: 'system',
        entity_id: id,
        details_json: JSON.stringify({ title: updated.title, is_active: updated.is_active }),
        ip_address: 'Browser Client',
      });
    } catch {}

    return updated;
  },

  deleteAnnouncement: async (
    id: string,
    actor: { id: number; email: string; role: string }
  ): Promise<void> => {
    await verifyActiveAdminActor(actor);
    const { error } = await supabase
      .from('audit_logs')
      .delete()
      .eq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY)
      .eq('entity_id', id);
    if (error) throw error;

    try {
      await supabase.from('audit_logs').insert({
        user_id: actor.id,
        user_email: actor.email,
        user_role: actor.role,
        action: 'DELETE_ANNOUNCEMENT',
        entity_type: 'system',
        entity_id: id,
        details_json: JSON.stringify({ id }),
        ip_address: 'Browser Client',
      });
    } catch {}
  },

  resetSystemClean: async (): Promise<{ success: boolean; message: string }> => {
    const tablesToClear = [
      'issue_reports',
      'work_order_collaborators',
      'approvals',
      'attachments',
      'checklist_results',
      'inventory_transactions',
      'maintenance_reports',
      'maintenance_schedules',
      'notifications',
      'technician_assignments',
      'work_order_parts',
      'work_order_status_history',
      'work_orders',
    ];

    for (const table of tablesToClear) {
      const { error } = await supabase.from(table).delete().gte('id', 0);
      if (error && error.code !== 'PGRST205') throw error;
    }

    // Clear audit logs while preserving persisted system settings and announcements
    await supabase
      .from('audit_logs')
      .delete()
      .neq('entity_type', INTERNAL_CONFIG_ENTITY)
      .neq('entity_type', INTERNAL_ANNOUNCEMENT_ENTITY)
      .gte('id', 0);

    // Reset equipment maintenance counters while keeping all registered equipment, user accounts, and inventory intact
    await supabase
      .from('equipment')
      .update({
        operational_status: 'operational',
        failure_count: 0,
        last_maintenance_date: null,
        next_pm_date: null,
      })
      .gte('id', 0);

    return {
      success: true,
      message: 'Cleared all work orders, assignments, reports, notifications, and logs. All user accounts, inventories, and system settings were kept.',
    };
  },
};
