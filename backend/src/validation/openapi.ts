import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { GetIncidentsQuerySchema, PatchIncidentStatusSchema, GetPolesQuerySchema } from './schemas';

export const registry = new OpenAPIRegistry();

registry.registerPath({
  method: 'get',
  path: '/incidents',
  description: 'List incidents',
  request: {
    query: GetIncidentsQuerySchema,
  },
  responses: {
    200: {
      description: 'List of incidents',
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/incidents/{id}',
  description: 'Get incident detail',
  request: {
    params: undefined, // Need to define param schema if wanted
  },
  responses: {
    200: {
      description: 'Incident detail',
    },
  },
});

registry.registerPath({
  method: 'patch',
  path: '/incidents/{id}/status',
  description: 'Update incident status',
  request: {
    body: {
      content: {
        'application/json': {
          schema: PatchIncidentStatusSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Updated incident',
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/poles',
  description: 'List poles',
  request: {
    query: GetPolesQuerySchema,
  },
  responses: {
    200: {
      description: 'List of poles',
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/poles/{id}',
  description: 'Get pole detail',
  responses: {
    200: {
      description: 'Pole detail',
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/scheduled-outages',
  description: 'List scheduled outages',
  responses: {
    200: {
      description: 'List of scheduled outages',
    },
  },
});

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);
  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      version: '1.0.0',
      title: 'KSPDB Fault Localization API',
      description: 'REST API for the KSPDB Fault Localization System',
    },
    servers: [{ url: 'http://localhost:3000' }],
  });
}
