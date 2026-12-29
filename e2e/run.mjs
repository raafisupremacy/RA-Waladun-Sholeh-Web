import { existsSync, readFileSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';

export function validateE2eEnvironment(content) {
    const values = Object.fromEntries(content.split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
        const index = line.indexOf('=');
        return [line.slice(0, index), line.slice(index + 1)];
    }));
    if (values.DB_CONNECTION !== 'sqlite' || !values.DB_DATABASE || resolve(values.DB_DATABASE) !== resolve('database/e2e.sqlite')) {
        throw new Error('E2E safety check failed: DB_CONNECTION must be sqlite and DB_DATABASE must resolve to this project database/e2e.sqlite.');
    }
    return values;
}

const invokedDirectly = process.argv[1] && /(?:^|[\\/])e2e[\\/]run\.mjs$/i.test(process.argv[1]);
if (invokedDirectly) {
    const root = resolve(process.cwd());
    const envPath = resolve(root, '.env.e2e');
    const values = validateE2eEnvironment(readFileSync(envPath, 'utf8'));
    const dbPath = resolve(root, values.DB_DATABASE);
    mkdirSync(resolve(root, 'database'), { recursive: true });
    if (!existsSync(dbPath)) { const { closeSync, openSync } = await import('node:fs'); closeSync(openSync(dbPath, 'a')); }
    const env = { ...process.env, ...values, APP_ENV: 'e2e', DB_CONNECTION: 'sqlite', DB_DATABASE: dbPath, PLAYWRIGHT_BROWSERS_PATH: resolve(root, 'node_modules/.cache/ms-playwright') };
    const run = (command, args) => new Promise((resolveRun, reject) => { const executable = process.platform === 'win32' && command === 'npx' ? 'npx.cmd' : command; const child = spawn(executable, args, { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' }); child.on('error', reject); child.on('exit', code => code === 0 ? resolveRun() : reject(new Error(`${command} exited ${code}`))); });
    let server;
    const stopServer = async () => {
        if (server && server.exitCode === null) {
            const exited = new Promise(resolveExit => server.once('exit', resolveExit));
            server.kill();
            await exited;
        }
        server = undefined;
    };
    const failedProjects = [];
    const hotPath = resolve(root, 'public/hot');
    const hotContents = existsSync(hotPath) ? readFileSync(hotPath) : null;
    try {
        if (hotContents) unlinkSync(hotPath);
        for (const project of ['mobile', 'tablet', 'desktop']) {
            env.PLAYWRIGHT_JSON_OUTPUT_NAME = resolve(root, 'e2e-results', `${project}.json`);
            env.PLAYWRIGHT_HTML_OUTPUT_DIR = resolve(root, 'e2e-results', 'report', project);
            await run('php', ['artisan', 'migrate:fresh', '--seed', '--env=e2e']);
            server = spawn('php', ['-S', '127.0.0.1:8100', resolve(root, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], { cwd: resolve(root, 'public'), env, stdio: 'inherit', shell: false });
            const startedAt = Date.now();
            let ready = false;
            while (Date.now() - startedAt < 15_000) {
                if (server.exitCode !== null) throw new Error(`E2E server exited before readiness (${server.exitCode}).`);
                try {
                    await new Promise((resolveReady, rejectReady) => {
                        const socket = createConnection({ host: '127.0.0.1', port: 8100 });
                        socket.once('connect', () => { socket.destroy(); resolveReady(); });
                        socket.once('error', rejectReady);
                    });
                    ready = true;
                    break;
                } catch {}
                await new Promise(resolveReady => setTimeout(resolveReady, 250));
            }
            if (!ready) throw new Error('E2E server did not become ready within 15 seconds.');
            // Finish every viewport, then fail at the end, so one failure cannot hide the others.
            await run('npx', ['playwright', 'test', `--project=${project}`, '--workers=1']).catch(error => { console.error(error.message); failedProjects.push(project); });
            await stopServer();
        }
    } finally {
        await stopServer();
        if (hotContents) writeFileSync(hotPath, hotContents);
    }
    if (failedProjects.length) console.error(`E2E failed on: ${failedProjects.join(', ')}`);
    process.exit(failedProjects.length ? 1 : 0);
}
