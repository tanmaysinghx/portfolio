// Vercel runs the NestJS backend as this one function. vercel.json sends every /api/* request here,
// and builds backend/dist first.
export { default } from '../backend/dist/src/vercel.js';
