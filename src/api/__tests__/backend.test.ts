import { afterEach, describe, expect, test } from 'bun:test';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { awaitBackend, backendStarts } from '../backend';

const config: InternalAxiosRequestConfig = { headers: new AxiosHeaders() };
const failure = (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error);

describe('requests and a backend that is still starting', () => {
  afterEach(() => backendStarts(Promise.resolve()));

  test('a request waits until the backend is up', async () => {
    let up = () => {};
    backendStarts(new Promise<void>((resolve) => (up = resolve)));
    let sent = false;
    const request = awaitBackend(config).then(() => (sent = true));
    await Bun.sleep(20);
    expect(sent).toBe(false);
    up();
    await request;
    expect(sent).toBe(true);
  });

  test('a backend that never starts is a network error, not an endless wait', async () => {
    backendStarts(new Promise(() => {}));
    const error = await failure(awaitBackend(config, 20));
    expect(error).toBeInstanceOf(AxiosError);
    // No response: the outbox keeps the match and tries again (OutboxSync.svelte).
    expect(error).toMatchObject({ code: 'ERR_NETWORK' });
    expect((error as AxiosError).response).toBeUndefined();
  });

  test('a backend that fails to start is a network error', async () => {
    backendStarts(Promise.reject(new Error('no workers here')));
    expect(await failure(awaitBackend(config))).toMatchObject({ code: 'ERR_NETWORK', message: 'no workers here' });
  });
});
