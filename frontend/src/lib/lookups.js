import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { fullName } from './format';

const LONG = { staleTime: 5 * 60_000 };

export const useDepartments = () => useQuery({ queryKey: ['org', 'departments'], queryFn: () => api.get('/organization/departments'), ...LONG });
export const useDesignations = () => useQuery({ queryKey: ['org', 'designations'], queryFn: () => api.get('/organization/designations'), ...LONG });

/** Active colleagues for pickers (assignee, participants, manager). */
export function usePeople(enabled = true) {
  return useQuery({
    queryKey: ['employees', 'options'],
    queryFn: async () => (await api.get('/employees', { pageSize: 200, status: 'ACTIVE' })).items,
    select: (items) => items.map((e) => ({ ...e, name: fullName(e) })),
    enabled,
    ...LONG,
  });
}

export const peopleOptions = (people = []) => people.map((p) => ({ value: p.id, label: `${p.name} (${p.code})` }));
