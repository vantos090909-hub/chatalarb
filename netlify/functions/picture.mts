import type { Config, Context } from '@netlify/functions';
import { failure, uuid } from '../lib/http.js';
import { servePicture } from '../lib/media.js';

export default async (_req: Request, context: Context) => {
  try {
    return await servePicture(uuid(context.params.id));
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = { path: ['/api/avatar/:id', '/api/backdrop/:id', '/api/icon/:id'], method: 'GET' };
