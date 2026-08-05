import { z } from 'zod';
import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';

extendZodWithOpenApi(z);

export const IncidentStatusEnum = z.enum(['detected', 'acknowledged', 'crew_assigned', 'resolved_claimed', 'verified', 'closed']);
export const FaultTypeEnum = z.enum(['span', 'dt', 'feeder']);

export const GetIncidentsQuerySchema = z.object({
  status: z.string().optional(),
  faultType: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(50),
  offset: z.coerce.number().int().nonnegative().default(0),
}).openapi('GetIncidentsQuery');

export const PatchIncidentStatusSchema = z.object({
  status: IncidentStatusEnum,
  note: z.string().optional(),
}).openapi('PatchIncidentStatusBody');

export const GetPolesQuerySchema = z.object({
  dtId: z.string().optional(),
  energized: z.enum(['true', 'false']).optional(),
  bbox: z.string().optional(), // 'minLon,minLat,maxLon,maxLat'
  limit: z.coerce.number().int().positive().max(5000).default(1000),
  offset: z.coerce.number().int().nonnegative().default(0),
}).openapi('GetPolesQuery');
