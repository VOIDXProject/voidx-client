import { expect, test } from 'vitest';
import { createVOIDX } from '../src/index';

/** Check isolated instance state and listener cleanup. */
test('independent lifecycle', () => {
    const first = createVOIDX({ endpoint: '/test' });
    const second = createVOIDX({ endpoint: '/test' });
    const events: string[] = [];
    /** Record transitions. */
    const off = first.on('statechange', (state) => events.push(state));
    first.cancel();
    expect(first.state).toBe('cancelled');
    expect(second.state).toBe('idle');
    off();
    first.reset();
    expect(events).toEqual(['cancelled']);
    first.destroy();
});
