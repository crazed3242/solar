import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  RefreshCw,
  Phone,
  Mail,
  UserCheck,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { User, UserRole, isEmployeeRole } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

export const UsersView: React.FC = () => {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const defaultNewUser = {
    employee_id: '',
    full_name: '',
    email: '',
    password: '',
    role: 'employee' as UserRole,
    department: 'Electrical Maintenance',
    phone: '+63 9',
  };
  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newUser, setNewUser] = useState(defaultNewUser);

  const [departmentOptions, setDepartmentOptions] = useState<string[]>([
    'Administration',
    'Plant Management',
    'Site Engineering',
    'Electrical Maintenance',
    'PV Array Operations',
    'Utilities & Grounds',
  ]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const [data, cfg] = await Promise.all([
        api.getUsers(),
        api.getSystemConfig().catch(() => null),
      ]);
      setUsers(data);
      if (cfg?.categories?.departments && cfg.categories.departments.length > 0) {
        setDepartmentOptions(cfg.categories.departments);
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleSetStatus = async (user: User, nextStatus: 'active' | 'deactivated') => {
    setFeedback(null);
    setBusyUserId(user.id);
    try {
      await api.updateUserStatus(user.id, nextStatus);
      setFeedback({
        type: 'success',
        message:
          nextStatus === 'active'
            ? `Approved and activated account for ${user.full_name}. They can now sign in.`
            : `Deactivated account for ${user.full_name}.`,
      });
      await fetchUsers();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update user status' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (user: User) => {
    setFeedback(null);
    setBusyUserId(user.id);
    try {
      await api.deleteUser(user.id);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        message: `Deleted account for ${user.full_name} (${user.email}).`,
      });
      await fetchUsers();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete user account' });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setFeedback(null);
    setCreating(true);
    try {
      const createdName = newUser.full_name.trim();
      const createdEmail = newUser.email.trim();
      await api.createUser({
        ...newUser,
        created_by_id: currentUser?.id,
      });
      setShowAddModal(false);
      setNewUser(defaultNewUser);
      setFeedback({
        type: 'success',
        message: `Created active account for ${createdName} (${createdEmail}).`,
      });
      fetchUsers();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create user');
    } finally {
      setCreating(false);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.employee_id.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.department.toLowerCase().includes(search.toLowerCase())
  );

  const pendingUsers = users.filter((u) => u.status === 'pending');

  const getRoleBadgeClass = (role: string) => {
    if (role === 'admin') return 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]';
    if (role === 'manager') return 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]';
    if (role === 'site_engineer') return 'bg-[#EFF5FF] dark:bg-[#142238] text-[#1E4E8C] dark:text-[#93C5FD] border-[#C9DDFB] dark:border-[#243D63]';
    return 'bg-[#F4F3EF] dark:bg-[#282623] text-[#57544D] dark:text-[#C7C3BA] border-[#E2E0D8] dark:border-[#36342F]';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6E4DD] dark:border-[#302E2A]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#191815] dark:text-[#F3F1EB] tracking-tight">
            User & Personnel Management
          </h1>
          <p className="text-sm text-[#5C5A54] dark:text-[#B4AFA6] mt-1">
            Create plant personnel accounts, assign roles, manage access status, or remove accounts.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={fetchUsers}
            className="p-2 rounded-lg bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#5C5A54] dark:text-[#B4AFA6] hover:text-[#191815] dark:hover:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {isAdmin && (
            <button
              onClick={() => {
                setCreateError(null);
                setShowAddModal(true);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] text-white dark:text-[#191815] font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Plant Employee
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-[#EEF8F2] dark:bg-[#13291D] border-[#C5E8D4] dark:border-[#1F4A33] text-[#156B3E] dark:text-[#6EE7A8]'
              : 'bg-[#FDF2F2] dark:bg-[#2D1616] border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-xs font-medium underline underline-offset-2 cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Pending Account Approvals Queue */}
      {isAdmin && pendingUsers.length > 0 && (
        <section className="p-5 rounded-2xl bg-[#FEF7EC] dark:bg-[#2B1F11] border border-[#F4D9B0] dark:border-[#4D3418] space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#9A4E0B] dark:text-[#F6B966]" />
              <h2 className="font-serif text-lg font-semibold text-[#191815] dark:text-[#F3F1EB]">
                Pending Registration Requests ({pendingUsers.length})
              </h2>
            </div>
            <span className="text-xs text-[#9A4E0B] dark:text-[#F6B966]">
              Accounts remain blocked from signing in until approved
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingUsers.map((pu) => (
              <div
                key={pu.id}
                className="p-4 rounded-xl bg-white dark:bg-[#22211E] border border-[#F4D9B0] dark:border-[#4D3418] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-[#191815] dark:text-[#F3F1EB]">{pu.full_name}</span>
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${getRoleBadgeClass(pu.role)}`}>
                      {pu.role === 'technician' ? 'employee' : pu.role === 'site_engineer' ? 'site engineer' : pu.role}
                    </span>
                    <span className="text-xs font-mono text-[#85827A] dark:text-[#8C877E]">{pu.employee_id}</span>
                  </div>
                  <div className="text-xs text-[#5C5A54] dark:text-[#B4AFA6] truncate">
                    {pu.email} · {pu.department}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyUserId === pu.id}
                    onClick={() => handleSetStatus(pu, 'active')}
                    className="px-3 py-1.5 rounded-lg bg-[#156B3E] hover:bg-[#115933] disabled:opacity-50 text-white font-medium text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                  {confirmDeleteId === pu.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyUserId === pu.id}
                        onClick={() => handleDeleteUser(pu)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#B42318] hover:bg-[#991B1B] text-white font-medium text-xs cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyUserId === pu.id}
                      onClick={() => setConfirmDeleteId(pu.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FDF2F2] dark:bg-[#2D1616] hover:bg-[#FCE4E4] dark:hover:bg-[#3A1B1B] text-[#B42318] dark:text-[#FCA5A5] border border-[#F5C6C4] dark:border-[#522525] font-medium text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & Role Counts */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 text-[#85827A] dark:text-[#8C877E] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search employee name, ID, department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] text-xs focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[#85827A] dark:text-[#8C877E] text-xs tabular-nums">
          <span>
            Admins: <strong className="text-[#191815] dark:text-[#F3F1EB]">{users.filter((u) => u.role === 'admin' && u.status === 'active').length}</strong>
          </span>
          <span>·</span>
          <span>
            Managers: <strong className="text-[#191815] dark:text-[#F3F1EB]">{users.filter((u) => u.role === 'manager' && u.status === 'active').length}</strong>
          </span>
          <span>·</span>
          <span>
            Site Engineers: <strong className="text-[#191815] dark:text-[#F3F1EB]">{users.filter((u) => u.role === 'site_engineer' && u.status === 'active').length}</strong>
          </span>
          <span>·</span>
          <span>
            Employees: <strong className="text-[#191815] dark:text-[#F3F1EB]">{users.filter((u) => isEmployeeRole(u.role) && u.status === 'active').length}</strong>
          </span>
        </div>
      </div>

      {/* Users Table */}
      {loading ? (
        <div className="py-16 text-center text-[#85827A] dark:text-[#8C877E] text-sm">
          <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[#191815] dark:text-[#F3F1EB]" />
          Loading employee records...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] shadow-[0_1px_2px_rgba(25,24,21,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] dark:bg-[#1D1C19] text-[11px] font-medium text-[#85827A] dark:text-[#8C877E] border-b border-[#EFECE6] dark:border-[#2A2824]">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Full Name & Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 text-center">Active Jobs</th>
                <th className="px-4 py-3 text-center">Completed</th>
                <th className="px-4 py-3 text-center">Account Status</th>
                {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2A2824]">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAF9F6] dark:hover:bg-[#282623] transition-colors">
                  <td className="px-4 py-3.5 font-mono text-[#B45309] dark:text-[#F5B041] font-medium whitespace-nowrap">{u.employee_id}</td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#191815] dark:text-[#F3F1EB]">{u.full_name}</div>
                    <div className="text-[11px] text-[#85827A] dark:text-[#8C877E] mt-0.5 flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" /> {u.email}</span>
                      {u.phone && <span className="inline-flex items-center gap-1 font-mono"><Phone className="w-3 h-3" /> {u.phone}</span>}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${getRoleBadgeClass(u.role)}`}>
                      {u.role === 'technician' ? 'employee' : u.role === 'site_engineer' ? 'site engineer' : u.role}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 text-[#5C5A54] dark:text-[#B4AFA6]">{u.department}</td>

                  <td className="px-4 py-3.5 text-center font-mono tabular-nums font-medium text-[#191815] dark:text-[#F3F1EB]">
                    {u.active_workload || 0}
                  </td>

                  <td className="px-4 py-3.5 text-center font-mono tabular-nums font-medium text-[#156B3E] dark:text-[#6EE7A8]">
                    {u.completed_jobs || 0}
                  </td>

                  <td className="px-4 py-3.5 text-center whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${
                        u.status === 'active'
                          ? 'bg-[#EEF8F2] dark:bg-[#13291D] text-[#156B3E] dark:text-[#6EE7A8] border-[#C5E8D4] dark:border-[#1F4A33]'
                          : u.status === 'pending'
                            ? 'bg-[#FEF7EC] dark:bg-[#2B1F11] text-[#9A4E0B] dark:text-[#F6B966] border-[#F4D9B0] dark:border-[#4D3418]'
                            : 'bg-[#FDF2F2] dark:bg-[#2D1616] text-[#B42318] dark:text-[#FCA5A5] border-[#F5C6C4] dark:border-[#522525]'
                      }`}
                    >
                      {u.status === 'pending' ? 'Pending Approval' : u.status}
                    </span>
                  </td>

                  {isAdmin && (
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {u.id !== currentUser?.id && (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {u.status === 'pending' ? (
                            <button
                              onClick={() => handleSetStatus(u, 'active')}
                              disabled={busyUserId === u.id}
                              className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#156B3E] hover:bg-[#115933] text-white transition-colors cursor-pointer"
                            >
                              Approve
                            </button>
                          ) : (
                            <button
                              onClick={() => handleSetStatus(u, u.status === 'active' ? 'deactivated' : 'active')}
                              disabled={busyUserId === u.id}
                              className="px-2.5 py-1 rounded-md text-xs font-medium bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] text-[#191815] dark:text-[#F3F1EB] border border-[#DFDDD5] dark:border-[#3A3731] transition-colors cursor-pointer"
                            >
                              {u.status === 'active' ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}

                          {confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleDeleteUser(u)}
                                disabled={busyUserId === u.id}
                                className="px-2 py-1 rounded-md text-xs font-medium bg-[#B42318] hover:bg-[#991B1B] text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md text-xs bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] text-[#5C5A54] dark:text-[#B4AFA6] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(u.id)}
                              disabled={busyUserId === u.id}
                              title="Delete Account"
                              className="p-1.5 rounded-md text-[#85827A] dark:text-[#8C877E] hover:text-[#B42318] dark:hover:text-[#FCA5A5] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1B1B] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#191815]/40 dark:bg-black/65 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white dark:bg-[#22211E] border border-[#E6E4DD] dark:border-[#302E2A] rounded-2xl shadow-xl p-6 text-xs text-[#191815] dark:text-[#F3F1EB] space-y-4">
            <h3 className="font-serif font-semibold text-xl">Add New Plant Employee</h3>
            {createError && (
              <div className="p-3 rounded-xl bg-[#FDF2F2] dark:bg-[#2D1616] border border-[#F5C6C4] dark:border-[#522525] text-[#B42318] dark:text-[#FCA5A5] text-xs">
                {createError}
              </div>
            )}
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Employee ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMP-TEC-105"
                    value={newUser.employee_id}
                    onChange={(e) => setNewUser({ ...newUser, employee_id: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Role *</label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  >
                    <option value="employee">Employee (Field Technician)</option>
                    <option value="site_engineer">Site Engineer (Dispatch & Assignment)</option>
                    <option value="manager">Manager (Live Oversight & Inventory)</option>
                    <option value="admin">Admin (Security & Governance)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gabriel Mendoza"
                  value={newUser.full_name}
                  onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="gabriel.mendoza@sunpeak.ph"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div>
                <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Initial Password *</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  placeholder="Enter initial password (min 4 chars)"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] placeholder-[#9B978F] dark:placeholder-[#6E6A63] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Department</label>
                  <input
                    type="text"
                    list="plant-department-options"
                    value={newUser.department}
                    onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                  <datalist id="plant-department-options">
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[#5C5A54] dark:text-[#B4AFA6] font-medium mb-1">Phone</label>
                  <input
                    type="text"
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-[#22211E] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#191815] dark:text-[#F3F1EB] font-mono focus:outline-none focus:border-[#191815] dark:focus:border-[#B4AFA6]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#EFECE6] dark:border-[#2A2824] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-white dark:bg-[#22211E] hover:bg-[#F5F4F0] dark:hover:bg-[#2C2A27] border border-[#DFDDD5] dark:border-[#3A3731] rounded-lg text-[#5C5A54] dark:text-[#B4AFA6] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-[#191815] dark:bg-[#F3F1EB] hover:bg-[#2F2D28] dark:hover:bg-[#E2DFD7] disabled:opacity-50 text-white dark:text-[#191815] font-medium rounded-lg cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
