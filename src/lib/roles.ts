import type { UserRole } from '@/types/auth';

/** Roles that share full admin UI/API access. */
export const ADMIN_EQUIVALENT_ROLES: UserRole[] = ['admin', 'head_of_operation'];

export function isAdminLikeRole(role?: UserRole | string | null): boolean {
  return role === 'admin' || role === 'head_of_operation';
}

/**
 * Partners who can book a collection for their own organisation: team members,
 * Organisation Managers, and partners in organisations without departments.
 * Unassigned partners cannot.
 */
export function canBookForSelf(
  user?: {
    role?: UserRole | string | null;
    tenantHasDepartments?: boolean;
    canViewAllDepartments?: boolean;
    departmentId?: string | null;
  } | null
): boolean {
  return user?.role === 'partner' && canCreateBookings(user);
}

/**
 * Who may create bookings: staff, clients, and partners with a scope to book in.
 */
export function canCreateBookings(
  user?: {
    role?: UserRole | string | null;
    tenantHasDepartments?: boolean;
    canViewAllDepartments?: boolean;
    departmentId?: string | null;
  } | null
): boolean {
  if (!user) return false;
  if (isAdminLikeRole(user.role) || user.role === 'client') return true;
  if (user.role !== 'partner') return false;
  if (typeof user.tenantHasDepartments !== 'boolean') return false;
  return !user.tenantHasDepartments || !!user.canViewAllDepartments || !!user.departmentId;
}
