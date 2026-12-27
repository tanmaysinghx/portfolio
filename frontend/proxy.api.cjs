// `npm start` sends /api to a local backend. The Host header is kept, so its same-site check passes.
module.exports = {
  '/api/**': { target: process.env.BACKEND_URL || 'http://127.0.0.1:8787', changeOrigin: false }
};
