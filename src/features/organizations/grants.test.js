import { describe, it, expect } from 'vitest'
import { canGrantPermission, canGrantRole, isOwnerMembership } from './grants'

const owner = { role: 'Owner', permissions: ['create_campaign', 'manage_members', 'manage_organization', 'withdraw_funds'] }
const manager = { role: 'Ops', permissions: ['manage_members', 'create_campaign'] }

describe('canGrantPermission', () => {
  it('lets the Owner grant anything', () => {
    expect(canGrantPermission(owner, 'withdraw_funds')).toBe(true)
    expect(canGrantPermission(owner, 'edit_campaign')).toBe(true)
  })

  it('never lets a non-Owner grant an owner-only permission, even one they hold', () => {
    expect(canGrantPermission(manager, 'manage_members')).toBe(false)
    expect(canGrantPermission(manager, 'withdraw_funds')).toBe(false)
    expect(canGrantPermission(manager, 'manage_organization')).toBe(false)
  })

  it('lets a non-Owner grant only what they hold themselves', () => {
    expect(canGrantPermission(manager, 'create_campaign')).toBe(true)
    expect(canGrantPermission(manager, 'edit_campaign')).toBe(false)
  })

  it('grants nothing without a membership', () => {
    expect(canGrantPermission(null, 'create_campaign')).toBe(false)
  })
})

describe('canGrantRole', () => {
  it('checks every permission on the role', () => {
    expect(canGrantRole(manager, { permissions: ['create_campaign'] })).toBe(true)
    expect(canGrantRole(manager, { permissions: ['create_campaign', 'withdraw_funds'] })).toBe(false)
    expect(canGrantRole(owner, { permissions: ['withdraw_funds'] })).toBe(true)
  })
})

describe('isOwnerMembership', () => {
  it('matches the Owner role only', () => {
    expect(isOwnerMembership(owner)).toBe(true)
    expect(isOwnerMembership(manager)).toBe(false)
    expect(isOwnerMembership(null)).toBe(false)
  })
})
