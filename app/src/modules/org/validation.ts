import { z } from 'zod';
import type { ChartType, GwcStatus } from './types';
import { preserveFalsyNumber, preserveFalsyBoolean } from '../../rest/validation';
import { cleanPrototypes } from '../../utils/security';

/**
 * Standard Zod Validation Schemas for Org-Engine & EOS Accountability Chart
 *
 * Replaces repetitive manual prototype checking, string parsing,
 * and snake_case/camelCase normalization with declarative, type-safe schemas.
 */

export const seatRolesSchema = z.preprocess((val) => {
  if (val === undefined) return undefined;
  if (val === null) return [];
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return [];
    try {
      let parsed: any;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
          parsed = JSON.parse(trimmed.replace(/'/g, '"'));
        } else {
          throw new Error('Invalid JSON');
        }
      }
      if (Array.isArray(parsed)) {
        return cleanPrototypes(parsed).map(String);
      }
      return new Array(6).fill('invalid');
    } catch {
      return new Array(6).fill('invalid');
    }
  }
  if (!Array.isArray(val)) {
    return new Array(6).fill('invalid');
  }
  return cleanPrototypes(val).map(String);
}, z.array(z.string()).refine(
  (arr) => arr.length <= 5,
  'A seat can have at most 5 core roles/responsibilities to maintain EOS focus'
));

const gwcStatusSchema = z.enum(['meets_bar', 'below_bar', 'pending']);
const chartTypeSchema = z.enum(['primary', 'draft', 'department']);

export const createSeatSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional().default('Untitled Seat'),
  department: z.string().optional().default('Leadership'),
  assigneeId: z.string().nullable().optional(),
  assignee_id: z.string().nullable().optional(),
  assigneeName: z.string().nullable().optional(),
  assignee_name: z.string().nullable().optional(),
  assigneeAvatar: z.string().nullable().optional(),
  assignee_avatar: z.string().nullable().optional(),
  parentSeatId: z.string().nullable().optional(),
  parent_seat_id: z.string().nullable().optional(),
  roles: seatRolesSchema.optional(),
  gwcStatus: gwcStatusSchema.optional(),
  gwc_status: gwcStatusSchema.optional(),
  orderIndex: preserveFalsyNumber().optional(),
  order_index: preserveFalsyNumber().optional(),
  isVacant: preserveFalsyBoolean().optional(),
  is_vacant: preserveFalsyBoolean().optional(),
}).transform((data) => ({
  id: data.id,
  title: data.title || 'Untitled Seat',
  department: data.department || 'Leadership',
  assigneeId: data.assigneeId !== undefined ? data.assigneeId : data.assignee_id,
  assigneeName: data.assigneeName !== undefined ? data.assigneeName : data.assignee_name,
  assigneeAvatar: data.assigneeAvatar !== undefined ? data.assigneeAvatar : data.assignee_avatar,
  parentSeatId: data.parentSeatId !== undefined ? data.parentSeatId : data.parent_seat_id,
  roles: data.roles || [],
  gwcStatus: (data.gwcStatus || data.gwc_status || 'pending') as GwcStatus,
  orderIndex: data.orderIndex ?? data.order_index ?? 0,
  isVacant: data.isVacant ?? data.is_vacant ?? false,
}));

export const updateSeatSchema = z.object({
  title: z.string().optional(),
  department: z.string().optional(),
  assigneeId: z.string().nullable().optional(),
  assignee_id: z.string().nullable().optional(),
  assigneeName: z.string().nullable().optional(),
  assignee_name: z.string().nullable().optional(),
  assigneeAvatar: z.string().nullable().optional(),
  assignee_avatar: z.string().nullable().optional(),
  parentSeatId: z.string().nullable().optional(),
  parent_seat_id: z.string().nullable().optional(),
  roles: seatRolesSchema.optional(),
  gwcStatus: gwcStatusSchema.optional(),
  gwc_status: gwcStatusSchema.optional(),
  orderIndex: preserveFalsyNumber().optional(),
  order_index: preserveFalsyNumber().optional(),
  isVacant: preserveFalsyBoolean().optional(),
  is_vacant: preserveFalsyBoolean().optional(),
}).transform((data) => ({
  title: data.title,
  department: data.department,
  assigneeId: data.assigneeId !== undefined ? data.assigneeId : data.assignee_id,
  assigneeName: data.assigneeName !== undefined ? data.assigneeName : data.assignee_name,
  assigneeAvatar: data.assigneeAvatar !== undefined ? data.assigneeAvatar : data.assignee_avatar,
  parentSeatId: data.parentSeatId !== undefined ? data.parentSeatId : data.parent_seat_id,
  roles: data.roles,
  gwcStatus: (data.gwcStatus !== undefined ? data.gwcStatus : data.gwc_status) as GwcStatus | undefined,
  orderIndex: data.orderIndex !== undefined ? data.orderIndex : data.order_index,
  isVacant: data.isVacant !== undefined ? data.isVacant : data.is_vacant,
}));

export const createChartSchema = z.object({
  title: z.string().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  chartType: chartTypeSchema.optional(),
  chart_type: chartTypeSchema.optional(),
  isPrimary: z.union([z.boolean(), z.number()]).optional(),
  is_primary: z.union([z.boolean(), z.number()]).optional(),
  seedEos: z.boolean().optional(),
  seed_eos: z.boolean().optional(),
}).transform((data) => ({
  title: data.title || data.name || 'New Accountability Chart',
  description: data.description,
  chartType: (data.chartType || data.chart_type || 'draft') as ChartType,
  isPrimary: data.isPrimary ?? data.is_primary,
  seedEos: !!(data.seedEos ?? data.seed_eos),
}));

export const updateChartSchema = z.object({
  title: z.string().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  chartType: chartTypeSchema.optional(),
  chart_type: chartTypeSchema.optional(),
  isPrimary: z.union([z.boolean(), z.number()]).optional(),
  is_primary: z.union([z.boolean(), z.number()]).optional(),
}).transform((data) => ({
  title: data.title || data.name,
  description: data.description,
  chartType: (data.chartType || data.chart_type) as ChartType | undefined,
  isPrimary: data.isPrimary ?? data.is_primary,
}));
