import { initApp } from '@freeappstore/sdk';
import { APP_ID } from './config';

export const fas = initApp({ appId: APP_ID });
export const posts = fas.collections.collection('listings', { visibility: 'public-read' });
export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
