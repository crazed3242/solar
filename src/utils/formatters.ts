// Utility functions for formatting dates, currency, and UI badges

/**
 * Format date in Philippine Standard Time (PHT, UTC+8)
 */
export function formatPHTDateTime(dateInput?: string | null): string {
  if (!dateInput) return '—';
  try {
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' PHT';
  } catch {
    return dateInput;
  }
}

export function formatPHTDate(dateInput?: string | null): string {
  if (!dateInput) return '—';
  try {
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(date);
  } catch {
    return dateInput;
  }
}

/**
 * Returns YYYY-MM-DD in Philippine Standard Time (Asia/Manila, UTC+8)
 */
export function getPHTDateString(daysAgo: number = 0): string {
  const target = new Date(Date.now() - daysAgo * 86400000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(target);
  const year = parts.find((p) => p.type === 'year')?.value || String(target.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${year}-${month}-${day}`;
}

/**
 * Currency formatter (USD & PHP representation)
 */
export function formatCurrency(amount: number = 0): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(amount);
}

/**
 * Work Order Status Badges & Colors (High-contrast Editorial Light & Dark Tokens)
 */
export function getStatusBadge(status: string): { label: string; bg: string; text: string; border: string } {
  switch (status) {
    case 'open':
      return {
        label: 'Open',
        bg: 'bg-[#F4F3EF] dark:bg-[#2A2825]',
        text: 'text-[#57544D] dark:text-[#C7C3BA]',
        border: 'border-[#E2E0D8] dark:border-[#3D3A35]',
      };
    case 'assigned':
      return {
        label: 'Assigned',
        bg: 'bg-[#EFF5FF] dark:bg-[#142238]',
        text: 'text-[#1E4E8C] dark:text-[#93C5FD]',
        border: 'border-[#C9DDFB] dark:border-[#243D63]',
      };
    case 'acknowledged':
      return {
        label: 'Acknowledged',
        bg: 'bg-[#EEF7F9] dark:bg-[#12272F]',
        text: 'text-[#155E75] dark:text-[#67E8F9]',
        border: 'border-[#C2E3EC] dark:border-[#1E4452]',
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        bg: 'bg-[#FEF7EC] dark:bg-[#2B1F11]',
        text: 'text-[#9A4E0B] dark:text-[#F6B966]',
        border: 'border-[#F4D9B0] dark:border-[#4D3418]',
      };
    case 'on_hold':
      return {
        label: 'On Hold',
        bg: 'bg-[#F5F2FF] dark:bg-[#23193A]',
        text: 'text-[#5B21B6] dark:text-[#C4B5FD]',
        border: 'border-[#DDD6FE] dark:border-[#3D2B66]',
      };
    case 'completed_pending_review':
      return {
        label: 'Pending Review',
        bg: 'bg-[#FFF4EB] dark:bg-[#2E1A11]',
        text: 'text-[#9A3412] dark:text-[#FDBA8C]',
        border: 'border-[#F8D0B3] dark:border-[#522D1C]',
      };
    case 'revision_required':
      return {
        label: 'Revision Required',
        bg: 'bg-[#FDF2F2] dark:bg-[#2D1616]',
        text: 'text-[#B42318] dark:text-[#FCA5A5]',
        border: 'border-[#F5C6C4] dark:border-[#522525]',
      };
    case 'approved':
      return {
        label: 'Approved',
        bg: 'bg-[#EEF8F2] dark:bg-[#13291D]',
        text: 'text-[#156B3E] dark:text-[#6EE7A8]',
        border: 'border-[#C5E8D4] dark:border-[#1F4A33]',
      };
    case 'closed':
      return {
        label: 'Closed',
        bg: 'bg-[#EDF7F5] dark:bg-[#122926]',
        text: 'text-[#115E59] dark:text-[#5EEAD4]',
        border: 'border-[#BFE3DC] dark:border-[#1E4742]',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        bg: 'bg-[#F3F2EE] dark:bg-[#262522]',
        text: 'text-[#716E67] dark:text-[#9E9990]',
        border: 'border-[#E0DED6] dark:border-[#383631]',
      };
    default:
      return {
        label: status,
        bg: 'bg-[#F4F3EF] dark:bg-[#2A2825]',
        text: 'text-[#57544D] dark:text-[#C7C3BA]',
        border: 'border-[#E2E0D8] dark:border-[#3D3A35]',
      };
  }
}

/**
 * Priority Badges
 */
export function getPriorityBadge(priority: string): { label: string; bg: string; text: string; dot: string } {
  switch (priority) {
    case 'critical':
      return { label: 'Critical', bg: 'bg-[#FDF2F2] dark:bg-[#2D1616]', text: 'text-[#B42318] dark:text-[#FCA5A5]', dot: 'bg-[#DC2626] dark:bg-[#F87171]' };
    case 'high':
      return { label: 'High', bg: 'bg-[#FFF4EB] dark:bg-[#2E1A11]', text: 'text-[#9A3412] dark:text-[#FDBA8C]', dot: 'bg-[#EA580C] dark:bg-[#FB923C]' };
    case 'medium':
      return { label: 'Medium', bg: 'bg-[#FEF7EC] dark:bg-[#2B1F11]', text: 'text-[#9A4E0B] dark:text-[#F6B966]', dot: 'bg-[#D97706] dark:bg-[#FBBF24]' };
    case 'low':
      return { label: 'Low', bg: 'bg-[#EEF8F2] dark:bg-[#13291D]', text: 'text-[#156B3E] dark:text-[#6EE7A8]', dot: 'bg-[#16A34A] dark:bg-[#4ADE80]' };
    default:
      return { label: priority, bg: 'bg-[#F4F3EF] dark:bg-[#2A2825]', text: 'text-[#57544D] dark:text-[#C7C3BA]', dot: 'bg-[#85827A] dark:bg-[#9E9990]' };
  }
}

/**
 * Equipment Operational Status
 */
export function getEquipmentStatusBadge(status: string): { label: string; bg: string; text: string; dot: string } {
  switch (status) {
    case 'operational':
      return { label: 'Operational', bg: 'bg-[#EEF8F2] dark:bg-[#13291D]', text: 'text-[#156B3E] dark:text-[#6EE7A8]', dot: 'bg-[#16A34A] dark:bg-[#4ADE80]' };
    case 'under_maintenance':
      return { label: 'Under Maintenance', bg: 'bg-[#FEF7EC] dark:bg-[#2B1F11]', text: 'text-[#9A4E0B] dark:text-[#F6B966]', dot: 'bg-[#D97706] dark:bg-[#FBBF24]' };
    case 'faulty':
      return { label: 'Faulty', bg: 'bg-[#FDF2F2] dark:bg-[#2D1616]', text: 'text-[#B42318] dark:text-[#FCA5A5]', dot: 'bg-[#DC2626] dark:bg-[#F87171]' };
    case 'decommissioned':
      return { label: 'Decommissioned', bg: 'bg-[#F3F2EE] dark:bg-[#262522]', text: 'text-[#716E67] dark:text-[#9E9990]', dot: 'bg-[#85827A] dark:bg-[#8C877E]' };
    default:
      return { label: status, bg: 'bg-[#F4F3EF] dark:bg-[#2A2825]', text: 'text-[#57544D] dark:text-[#C7C3BA]', dot: 'bg-[#85827A] dark:bg-[#9E9990]' };
  }
}
