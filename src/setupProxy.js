const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = (app) => {
  app.use(
    createProxyMiddleware({
      changeOrigin: true,
      pathFilter: '/api',
      target: 'http://127.0.0.1:3001',
    }),
  );
};
