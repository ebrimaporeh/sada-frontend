import { OrganizationPermission } from '@/constants'

const OWNER_ROLE_NAME = 'Owner'

// Mirrors sada-backend services/organization_service.OWNER_ONLY_PERMISSIONS.
// The backend is what enforces this (it re-checks on every request); this
// only keeps the UI from offering choices that would be refused.
export const OWNER_ONLY_PERMISSIONS = [
  OrganizationPermission.MANAGE_MEMBERS,
  OrganizationPermission.MANAGE_ORGANIZATION,
  OrganizationPermission.WITHDRAW_FUNDS,
]

export function isOwnerMembership(membership) {
  return membership?.role === OWNER_ROLE_NAME
}

// The Owner may grant anything; anyone else only permissions they hold
// themselves, and never the owner-only ones.
export function canGrantPermission(membership, permission) {
  if (isOwnerMembership(membership)) return true
  if (OWNER_ONLY_PERMISSIONS.includes(permission)) return false
  return Boolean(membership?.permissions?.includes(permission))
}

export function canGrantRole(membership, role) {
  return (role?.permissions ?? []).every((p) => canGrantPermission(membership, p))
}
