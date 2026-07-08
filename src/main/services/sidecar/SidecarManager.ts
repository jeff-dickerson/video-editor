/**
 * Lifecycle for the Python FastAPI sidecar (backend/).
 *
 * Dev: spawns `python -m app.main --port <free port>` from backend/ using
 * SIDECAR_PYTHON, a local venv, or `python`/`python3` from PATH.
 * Packaged: spawns the PyInstaller executable from resources/sidecar/.
 *
 * The process binds 127.0.0.1 only. It is killed on app quit; a health poll
 * gates readiness so the renderer never races a cold start.
 */

import { ChildProcess, spawn } from 'child_process';
import { app } from 'electron';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';

export interface SidecarStatus {
  running: boolean;
  port: number | null;
  health: Record<string, unknown> | null;
  error: string | null;
}

const HEALTH_TIMEOUT_MS = 60_000; // model imports can make first boot slow
const HEALTH_INTERVAL_MS = 500;

export class SidecarManager {
  private proc: ChildProcess | null = null;
  private port: number | null = null;
  private lastError: string | null = null;
  private starting: Promise<void> | null = null;

  get baseUrl(): string | null {
    return this.port ? `http://127.0.0.1:${this.port}` : null;
  }

  async start(): Promise<void> {
    if (this.proc && !this.proc.killed) return;
    if (this.starting) return this.starting;
    this.starting = this.doStart().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async doStart(): Promise<void> {
    this.lastError = null;
    const port = await freePort();
    const { command, args, cwd } = this.resolveCommand(port);

    this.proc = spawn(command, args, {
      cwd,
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.proc.stdout?.on('data', (d) => console.log(`[sidecar] ${d}`.trimEnd()));
    this.proc.stderr?.on('data', (d) => console.error(`[sidecar] ${d}`.trimEnd()));
    this.proc.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        this.lastError = `sidecar exited with code ${code}`;
      }
      this.proc = null;
      this.port = null;
    });
    this.proc.on('error', (err) => {
      this.lastError = `failed to spawn sidecar: ${err.message}`;
      this.proc = null;
    });

    this.port = port;
    await this.waitForHealth();
  }

  private resolveCommand(port: number): { command: string; args: string[]; cwd: string } {
    const portArgs = ['--port', String(port)];
    if (app.isPackaged) {
      const exe = path.join(
        process.resourcesPath,
        'sidecar',
        process.platform === 'win32' ? 'vidstudio-sidecar.exe' : 'vidstudio-sidecar'
      );
      return { command: exe, args: portArgs, cwd: path.dirname(exe) };
    }
    const backendDir = path.join(app.getAppPath(), 'backend');
    const python =
      process.env.SIDECAR_PYTHON ||
      firstExisting([
        path.join(backendDir, '.venv', 'Scripts', 'python.exe'),
        path.join(backendDir, '.venv', 'bin', 'python'),
      ]) ||
      (process.platform === 'win32' ? 'python' : 'python3');
    return { command: python, args: ['-m', 'app.main', ...portArgs], cwd: backendDir };
  }

  private async waitForHealth(): Promise<void> {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (!this.proc) throw new Error(this.lastError ?? 'sidecar process died during startup');
      try {
        const res = await fetch(`${this.baseUrl}/health`, {
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) return;
      } catch {
        // not up yet
      }
      await sleep(HEALTH_INTERVAL_MS);
    }
    this.stop();
    throw new Error('sidecar failed health check within 60s');
  }

  async status(): Promise<SidecarStatus> {
    let health: Record<string, unknown> | null = null;
    if (this.baseUrl) {
      try {
        const res = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(2000) });
        if (res.ok) health = (await res.json()) as Record<string, unknown>;
      } catch {
        // reported as running=false below
      }
    }
    return {
      running: health !== null,
      port: this.port,
      health,
      error: this.lastError,
    };
  }

  /** Proxy an HTTP request to the sidecar (main process only — keys never hit the renderer). */
  async request(method: string, route: string, body?: unknown): Promise<unknown> {
    if (!this.baseUrl) {
      await this.start();
    }
    const res = await fetch(`${this.baseUrl}${route}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      const detail =
        payload && typeof payload === 'object' && 'detail' in payload
          ? String((payload as { detail: unknown }).detail)
          : `HTTP ${res.status}`;
      throw new Error(detail);
    }
    return payload;
  }

  stop(): void {
    if (this.proc && !this.proc.killed) {
      this.proc.kill();
    }
    this.proc = null;
    this.port = null;
  }
}

function firstExisting(paths: string[]): string | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      if (address && typeof address === 'object') {
        const { port } = address;
        srv.close(() => resolve(port));
      } else {
        srv.close(() => reject(new Error('could not allocate port')));
      }
    });
    srv.on('error', reject);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export const sidecarManager = new SidecarManager();
