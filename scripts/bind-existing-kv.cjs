const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Keep the production namespace ID out of source control and fail closed on a different account.
const fingerprint = 'd065de16184b5dc37e53fd18f6fc6a0d620b9d021e9ad1ab6faf1a0a16e9c527';
const file = path.join(__dirname, '..', 'wrangler.toml');
const binding = /^kv_namespaces\s*=\s*\[\s*\{\s*binding\s*=\s*"SUBLINK_KV"\s*,\s*id\s*=\s*"[a-f0-9]{32}"\s*\}\s*\]/gm;

function prepareConfig() {
    const config = fs.readFileSync(file, 'utf8');
    if (config.match(binding)?.length !== 1) throw new Error('Expected one SUBLINK_KV binding');
    if (process.argv.includes('--preview')) {
        // Version URLs otherwise share the production data behind short links.
        if (process.env.WORKERS_CI !== '1' || !process.env.WORKERS_CI_BRANCH || process.env.WORKERS_CI_BRANCH === 'main') return;
        fs.writeFileSync(file, config.replace(binding, ''));
        return;
    }
    const output = execFileSync('wrangler', ['kv', 'namespace', 'list'], {
        encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }
    });
    const namespaces = JSON.parse(output);
    const matches = namespaces.filter(({ id }) => /^[a-f0-9]{32}$/.test(id)
        && createHash('sha256').update(id).digest('hex') === fingerprint);
    if (matches.length !== 1) throw new Error('Expected existing production SUBLINK_KV. Stopping without creating a namespace.');
    fs.writeFileSync(file, config.replace(binding, block => block.replace(/[a-f0-9]{32}/, matches[0].id)));
}

prepareConfig();
