import { afterEach, expect, test, vi } from 'vitest';
import { createVOIDX } from '../src/index';

const task = { type: 'javascript', params: { nonce: 'one' }, id: 'test', ttl: 30 };
const token = 'a'.repeat(64);

/**
 * Restore the environment even after a failed assertion.
 * @returns {void}
 */
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/**
 * Exercise a full exchange and return the recorded requests.
 * @param proof Response for the solve operation.
 * @returns {import("vitest").Mock} Request spy.
 */
function exchange(proof: unknown = { token, ttl: 10 }) {
    const request = vi
        .fn()
        .mockResolvedValueOnce(Response.json(task))
        .mockResolvedValueOnce(Response.json(proof));
    vi.stubGlobal('fetch', request);
    return request;
}

/**
 * Share one pending request and remove the redeemed token.
 * @returns {Promise<void>}
 */
test('deduplicates work and verifies the exact action', async () => {
    const requests = exchange();
    const client = createVOIDX({ endpoint: '/check', action: 'signup' });
    const pending = client.execute();

    expect(client.execute()).toBe(pending);
    await expect(pending).resolves.toBe(token);

    expect(await client.execute()).toBe(token);
    expect(requests).toHaveBeenCalledTimes(2);
    expect(JSON.parse(requests.mock.calls[1][1].body)).toMatchObject({
        action: 'signup',
        op: 'solve',
        id: 'test',
        answer: btoa('void:js:one'),
    });

    client.markVerified();
    expect(client.proof).toBeNull();
    expect(client.state).toBe('verified');
    client.destroy();
});

/**
 * Avoid keeping malformed or expired proofs.
 * @param result Malformed server response.
 * @returns {Promise<void>}
 */
test.each([
    { token: 'invalid', ttl: 10 },
    { token, ttl: 0 },
    { token, ttl: '10' },
])('rejects invalid proof metadata', async (result) => {
    exchange(result);
    const client = createVOIDX({ endpoint: '/check' });

    await expect(client.execute()).rejects.toThrow();
    expect(client.proof).toBeNull();
    expect(client.state).toBe('error');
    client.destroy();
});

/**
 * Discard a delayed challenge after a cancellation.
 * @returns {Promise<void>}
 */
test('ignores a stale response', async () => {
    const requests = exchange();
    const client = createVOIDX({ endpoint: '/check' });
    const pending = client.execute();
    client.cancel();

    await expect(pending).rejects.toThrow();
    expect(requests).toHaveBeenCalledTimes(1);
    expect(client.state).toBe('cancelled');
    client.destroy();
});

/**
 * Stop accepting a token before the server-side deadline.
 * @returns {Promise<void>}
 */
test('expires the proof and clears the timer', async () => {
    vi.useFakeTimers();
    exchange();
    const client = createVOIDX({ endpoint: '/check' });

    await client.execute();
    vi.advanceTimersByTime(9000);
    expect(client.isExpired).toBe(true);
    expect(client.proof).toBeNull();
    client.destroy();
});

/**
 * Enforce local resource limits before starting a worker or fetching WASM.
 * @param type Provider identifier.
 * @param params Requested work parameters.
 * @returns {Promise<void>}
 */
test.each([
    ['argon2id', { passes: 1, memoryKiB: 16384 }],
    ['pow', { bits: 16 }],
    ['pbkdf2', { iterations: 500000 }],
])('refuses disabled or expensive %s work', async (type, params) => {
    const requests = vi.fn().mockResolvedValueOnce(Response.json({ ...task, type, params }));
    vi.stubGlobal('fetch', requests);
    const client = createVOIDX({ endpoint: '/check', maxBits: 12, maxIterations: 10000 });
    
    await expect(client.execute()).rejects.toThrow(/disabled|exceeds/);
    expect(requests).toHaveBeenCalledTimes(1);
    client.destroy();
});
