/**
 * PM2 process file for Hostinger Node.js hosting / VPS.
 *
 * Assumes the `standalone` release layout assembled by the deploy workflow:
 *   ./server.js  ./.next/static  ./public
 *
 * Usage on the server:
 *   pm2 start ecosystem.config.cjs --env production
 *   pm2 save
 */
module.exports = {
  apps: [
    {
      name: 'design-os',
      script: 'server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        // Hostinger injects PORT; the fallback matches their default panel value.
        PORT: process.env.PORT || 3000,
        HOSTNAME: '0.0.0.0',
        NEXT_TELEMETRY_DISABLED: '1',
      },
      error_file: 'logs/error.log',
      out_file: 'logs/out.log',
      time: true,
    },
  ],
};
