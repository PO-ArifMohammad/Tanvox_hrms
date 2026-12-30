import { createsCycle } from '../reporting-line';

const tree: Record<string, string | null> = { ceo: null, cto: 'ceo', lead: 'cto', dev: 'lead' };
const managerOf = async (id: string) => tree[id] ?? null;

describe('createsCycle', () => {
  it('allows a normal reassignment', async () => {
    expect(await createsCycle('dev', 'cto', managerOf)).toBe(false);
  });
  it('blocks reporting to yourself', async () => {
    expect(await createsCycle('dev', 'dev', managerOf)).toBe(true);
  });
  it('blocks reporting to someone in your own reporting chain', async () => {
    expect(await createsCycle('cto', 'dev', managerOf)).toBe(true);
  });
});
