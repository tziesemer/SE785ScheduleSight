import { describe, expect, it } from 'vitest'
import { isValidDateRange, rangesOverlap, getAssignmentMinutes } from '../src/utils/shiftValidation'

describe('isValidDateRange', () => {
  it('accepts a range where the start is before the end', () => {
    expect(
      isValidDateRange('2026-01-01T09:00:00Z', '2026-01-01T10:00:00Z')
    ).toBe(true)
  })

  it('rejects a range where the start is not before the end', () => {
    expect(
      isValidDateRange('2026-01-01T10:00:00Z', '2026-01-01T09:00:00Z')
    ).toBe(false)
  })
})

describe('rangesOverlap', () => {
  it('detects partial overlap', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T11:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T12:00:00Z'
      )
    ).toBe(true)
  })

  it('treats adjacent ranges as non-overlapping', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T11:00:00Z'
      )
    ).toBe(false)
  })

  it('detects a range contained inside another', () => {
    expect(
      rangesOverlap(
        '2026-01-01T09:00:00Z',
        '2026-01-01T12:00:00Z',
        '2026-01-01T10:00:00Z',
        '2026-01-01T11:00:00Z'
      )
    ).toBe(true)
  })
})

describe('getAssignmentMinutes', () => {
  it('calculates total minutes minus break minutes', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T09:00:00Z'),
      endsAt: new Date('2026-01-01T12:00:00Z'),
      breakMinutes: 30
    }
    expect(getAssignmentMinutes(assignment)).toBe(150)
  })

  it('returns 0 if break minutes exceed total minutes', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T09:00:00Z'),
      endsAt: new Date('2026-01-01T10:00:00Z'),
      breakMinutes: 90
    }
    expect(getAssignmentMinutes(assignment)).toBe(0)
  })

  it('returns 0 if startsAt is after endsAt', () => {
    const assignment = {
      startsAt: new Date('2026-01-01T11:00:00Z'),
      endsAt: new Date('2026-01-01T10:00:00Z'),
      breakMinutes: 15
    }
    expect(getAssignmentMinutes(assignment)).toBe(0)
  })

})