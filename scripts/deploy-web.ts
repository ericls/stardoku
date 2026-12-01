/**
 * Builds the web version and publishes it to Cloudflare Pages. Run inside `nix develop` (for
 * wrangler), after `wrangler login`:
 *
 *   pnpm deploy:web [--domain <domain>] [--project <name>]
 *
 *   --domain   your domain, e.g. stardoku.example.com. Attached to the project if it isn't yet;
 *              the site also stays at <project>.pages.dev.
 *   --project  Pages project name (default: stardoku), created on the first deploy.
 *
 * Nothing about where it goes is committed (so forks don't inherit it): it's these arguments plus
 * your Cloudflare login. wrangler's own environment variables also apply:
 *   CLOUDFLARE_ACCOUNT_ID   which account, if your login can reach several.
 *   CLOUDFLARE_API_TOKEN    deploy without `wrangler login` (a token with "Cloudflare Pages: Edit").
 *
 * Every deploy goes live, from whichever git branch: it's always tagged with the production branch.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const ROOT = join(__dirname, '..');
const DEFAULT_PROJECT = 'stardoku';
const PRODUCTION_BRANCH = 'main';
const API = 'https://api.cloudflare.com/client/v4';
const USAGE = 'Usage: pnpm deploy:web [--domain <domain>] [--project <name>]';

class DeployError extends Error {}

function parseOptions(): { project: string; domain?: string } {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        domain: { type: 'string' },
        project: { type: 'string', default: DEFAULT_PROJECT },
        help: { type: 'boolean', short: 'h' },
      },
    }));
  } catch (error) {
    throw new DeployError(`${(error as Error).message}\n${USAGE}`);
  }
  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }
  return { project: values.project, domain: values.domain === undefined ? undefined : hostname(values.domain) };
}

/** `https://Stardoku.example.com/` → `stardoku.example.com` */
function hostname(input: string): string {
  try {
    return new URL(input.includes('://') ? input : `https://${input}`).hostname.toLowerCase();
  } catch {
    throw new DeployError(`--domain isn't a domain name: ${input}`);
  }
}

/** Runs a command in the repo root, showing its output; or returns stdout with `capture`. */
function run(command: string, args: string[], capture = false): string {
  try {
    return execFileSync(command, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: capture ? ['inherit', 'pipe', 'inherit'] : 'inherit',
    }) as string;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new DeployError(`${command} not found; run this inside \`nix develop\``);
    }
    throw new DeployError(`\`${command} ${args.join(' ')}\` failed`);
  }
}

/** wrangler's `--json` output, skipping anything it prints before the JSON. */
function wranglerJson<T>(args: string[]): T {
  const out = run('wrangler', [...args, '--json'], true);
  const start = out.search(/[[{]/);
  if (start < 0) throw new DeployError(`\`wrangler ${args.join(' ')}\` printed no JSON`);
  return JSON.parse(out.slice(start)) as T;
}

type Credentials = { type: 'api_token' | 'oauth'; token: string } | { type: 'api_key'; key: string; email: string };

/** A Cloudflare API client, signed in the same way as wrangler. */
function cloudflare(credentials: Credentials) {
  const headers: Record<string, string> =
    credentials.type === 'api_key'
      ? { 'X-Auth-Key': credentials.key, 'X-Auth-Email': credentials.email }
      : { Authorization: `Bearer ${credentials.token}` };
  return async <T>(method: string, path: string, body?: unknown): Promise<{ ok: boolean; code?: number; result: T }> => {
    const response = await fetch(API + path, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await response.json()) as { success: boolean; errors?: { code: number; message: string }[]; result: T };
    if (!json.success && response.status !== 404) {
      const errors = json.errors?.map((e) => `${e.message} (${e.code})`).join('; ') ?? response.statusText;
      throw new DeployError(`Cloudflare API ${method} ${path}: ${errors}`);
    }
    return { ok: json.success, code: json.errors?.[0]?.code, result: json.result };
  };
}

/** The account wrangler and the API calls act on. */
function resolveAccount(): string {
  const fromEnv = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (fromEnv) return fromEnv;
  let accounts: { id: string; name: string }[];
  try {
    ({ accounts } = wranglerJson<{ accounts: { id: string; name: string }[] }>(['whoami']));
  } catch {
    throw new DeployError('Not logged in to Cloudflare: run `wrangler login` (or set CLOUDFLARE_API_TOKEN)');
  }
  if (accounts.length === 1) return accounts[0].id;
  const list = accounts.map((a) => `  ${a.id}  ${a.name}`).join('\n');
  throw new DeployError(`Your login can reach ${accounts.length} accounts; set CLOUDFLARE_ACCOUNT_ID to one of:\n${list}`);
}

interface Project {
  name: string;
  subdomain: string;
}

interface Domain {
  name: string;
  status: string;
  validation_data?: { status?: string; error_message?: string };
}

async function main() {
  const { project: projectName, domain } = parseOptions();

  // Everything that needs a login comes first, so a missing one fails before the build.
  const account = resolveAccount();
  process.env.CLOUDFLARE_ACCOUNT_ID = account; // for the wrangler commands below
  const api = cloudflare(wranglerJson<Credentials>(['auth', 'token']));
  const projectPath = `/accounts/${account}/pages/projects/${projectName}`;
  const PROJECT_NOT_FOUND = 8000007;
  const existing = await api<Project>('GET', projectPath);
  if (!existing.ok && existing.code !== PROJECT_NOT_FOUND) throw new DeployError(`Couldn't look up project ${projectName}`);

  run('pnpm', ['build:web']);

  let project = existing.ok ? existing.result : null;
  if (!project) {
    console.log(`deploy-web: creating Pages project ${projectName}`);
    project = (
      await api<Project>('POST', `/accounts/${account}/pages/projects`, {
        name: projectName,
        production_branch: PRODUCTION_BRANCH,
      })
    ).result;
  }

  run('wrangler', ['pages', 'deploy', 'dist', '--project-name', projectName, '--branch', PRODUCTION_BRANCH]);

  console.log(`\ndeploy-web: live at https://${project.subdomain}`);
  if (!domain) return;

  const domains = (await api<Domain[]>('GET', `${projectPath}/domains`)).result;
  let attached = domains.find((d) => d.name === domain);
  if (!attached) {
    console.log(`deploy-web: adding ${domain} to the project`);
    attached = (await api<Domain>('POST', `${projectPath}/domains`, { name: domain })).result;
  }
  if (attached.status === 'active') {
    console.log(`deploy-web: live at https://${domain}`);
    return;
  }
  // Cloudflare creates the DNS record itself when the domain's zone is in this account;
  // otherwise it's waiting for you to add one.
  const problem = attached.validation_data?.error_message;
  console.log(
    [
      `deploy-web: ${domain} is ${attached.status}${problem ? ` (${problem})` : ''}.`,
      `  If its DNS isn't on Cloudflare in this account, add a CNAME record: ${domain} → ${project.subdomain}`,
      `  Then it goes live on its own (certificates can take a few minutes); deploying again shows the status.`,
    ].join('\n'),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof DeployError ? `deploy-web: ${error.message}` : error);
  process.exit(1);
});
