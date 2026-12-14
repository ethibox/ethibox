import { tmpdir } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { TEMPLATES_URL } from './constants.js';

const isDockerEnv = (key) => ['HOME', 'PATH'].includes(key) || key.startsWith('DOCKER_');

const fetchText = (url) => fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Failed to fetch ${r.url}: ${r.status}`);

    return r.text();
});

const parseStacks = (yaml) => yaml.match(/^x-stacks: \[(.*)\]$/m)?.[1].split(/, */) ?? [];

const docker = (args, options = {}) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => isDockerEnv(key)));

    return execFileSync('/usr/bin/docker', args, { ...options, env: { ...env, ...options.env }, encoding: 'utf-8' });
};

export const init = async () => {
    const swarmStatus = docker(['info', '--format', '{{.Swarm.LocalNodeState}}']).trim();

    if (swarmStatus !== 'active') docker(['swarm', 'init']);

    if (!docker(['network', 'ls', '-qf', 'name=traefik-net']).trim()) {
        docker(['network', 'create', '-d', 'overlay', '--subnet=10.200.0.0/16', 'traefik-net']);
    }

    const input = await fetchText(TEMPLATES_URL.replace('templates.json', 'stacks/traefik.yml'));

    if (!docker(['service', 'ls', '-qf', 'name=traefik_traefik']).trim()) {
        docker(['stack', 'deploy', '--with-registry-auth', '--resolve-image=never', '-d', '-c', '-', 'traefik'], { input });
    }

    return true;
};

export const deploy = async (stackfile, releaseName, envs = []) => {
    if (!/^[a-zA-Z0-9_-]+$/.test(releaseName)) throw new Error('Invalid release name');

    const dataDir = `${process.cwd()}/data`;
    const localStack = `${dataDir}/${releaseName}.yml`;

    const input = existsSync(localStack) ? readFileSync(localStack, 'utf-8') : await fetchText(stackfile);

    const env = Object.fromEntries(envs.map((e) => [e.name, e.value]));

    const override = `${dataDir}/${releaseName}.override.yml`;
    const hasOverride = existsSync(override);
    const stacks = hasOverride ? parseStacks(readFileSync(override, 'utf-8')) : [];

    const stackFiles = await Promise.all(stacks.map(async (stack) => {
        if (!/^[a-z0-9-]+$/.test(stack)) throw new Error('Invalid stack name');

        const file = `${tmpdir()}/${releaseName}.${stack}.yml`;
        writeFileSync(file, await fetchText(stackfile.replace(/[^/]+$/, `${stack}.yml`)));

        return ['-c', file];
    }));

    docker(['stack', 'deploy', '--with-registry-auth', '--resolve-image=never', '-d', '-c', '-', ...stackFiles.flat(), ...(hasOverride ? ['-c', override] : []), releaseName], { input, env });

    return true;
};

export const remove = async (releaseName) => {
    const services = docker(['service', 'ls', '-qf', `label=com.docker.stack.namespace=${releaseName}`]).trim();

    if (services) {
        docker(['service', 'rm', ...services.split('\n')]);
    }

    const networks = docker(['network', 'ls', '-qf', `label=com.docker.stack.namespace=${releaseName}`]).trim();

    if (networks) {
        docker(['network', 'rm', ...networks.split('\n')]);
    }

    return true;
};

export default {
    init,
    deploy,
    remove,
};
