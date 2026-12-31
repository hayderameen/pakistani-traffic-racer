import { defineConfig, type Plugin } from 'vite';
// @ts-expect-error plain JavaScript, shared with the real server
import { attachOnline } from './server/online.mjs';

/** Co-op sessions run inside the development server, so `npm run dev` is all you need. */
const online: Plugin = { name: 'online', configureServer(server) { if (server.httpServer) attachOnline(server.httpServer); } };

export default defineConfig({ plugins: [online] });
