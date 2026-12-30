import { BackgroundQueue } from '../background-queue';
import { averageOf, countWhere, groupBy, indexBy, sumBy, unique } from '../collections';
import { TtlCache } from '../ttl-cache';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('TtlCache', () => {
  it('loads once for callers that arrive together, and again after it expires', async () => {
    let now = 0;
    let loads = 0;
    const cache = new TtlCache<number>(100, 10, () => now);
    const load = async () => ++loads;
    expect(await Promise.all([cache.get('a', load), cache.get('a', load)])).toEqual([1, 1]);
    now = 99;
    expect(await cache.get('a', load)).toBe(1);
    now = 100;
    expect(await cache.get('a', load)).toBe(2);
    cache.delete('a');
    expect(await cache.get('a', load)).toBe(3);
  });

  it('does not keep a failed load, nor more entries than allowed', async () => {
    const cache = new TtlCache<string>(1000, 2);
    await expect(cache.get('x', () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(await cache.get('x', async () => 'ok')).toBe('ok');
    await cache.get('y', async () => 'y');
    await cache.get('z', async () => 'z');
    expect(await cache.get('x', async () => 'loaded again')).toBe('loaded again');
  });
});

describe('BackgroundQueue', () => {
  it('runs a few jobs at a time, survives a failure and drains', async () => {
    let running = 0;
    let most = 0;
    let finished = 0;
    const errors: string[] = [];
    const queue = new BackgroundQueue(2, (err) => errors.push((err as Error).message));
    for (let i = 0; i < 6; i++) {
      queue.add(async () => {
        most = Math.max(most, ++running);
        await tick();
        running -= 1;
        if (i === 3) throw new Error('mail refused');
        finished += 1;
      });
    }
    await queue.drain();
    expect({ most, finished, errors }).toEqual({ most: 2, finished: 5, errors: ['mail refused'] });
    await queue.drain();
  });
});

describe('collections', () => {
  const items = [{ team: 'a', n: 1 }, { team: 'b', n: 2 }, { team: 'a', n: 4 }];
  it('groups, indexes and adds up with callbacks', () => {
    expect(groupBy(items, (i) => i.team).get('a')).toHaveLength(2);
    expect(indexBy(items, (i) => i.team).get('a')?.n).toBe(4);
    expect(sumBy(items, (i) => i.n)).toBe(7);
    expect(countWhere(items, (i) => i.n > 1)).toBe(2);
    expect([averageOf(items, (i) => i.n), averageOf([], () => 1)]).toEqual([2, 0]);
    expect(unique([1, 1, 2])).toEqual([1, 2]);
  });
});
