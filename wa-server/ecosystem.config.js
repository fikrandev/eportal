module.exports = {
    apps: [
        {
            name: 'wa-gateway',
            script: './server.js',
            cwd: __dirname,
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            node_args: '--expose-gc --max-old-space-size=300',
            max_memory_restart: '350M',
            restart_delay: 5000,
            exp_backoff_restart_delay: 1000,
            kill_timeout: 10000,
            cron_restart: '30 3 * * *',
            time: true,
            merge_logs: true,
            env: {
                NODE_ENV: 'production',
                PORT: 3000,
                WA_MAX_BROWSER_RAM_MB: 520,
                WA_MAX_TOTAL_RAM_MB: 680,
                WA_RECYCLE_HOURS: 6
            }
        }
    ]
};
