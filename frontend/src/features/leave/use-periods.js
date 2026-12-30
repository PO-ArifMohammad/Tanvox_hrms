import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export function usePeriods() {
  return useQuery({ queryKey: ['leave', 'periods'], queryFn: () => api.get('/leave/periods'), staleTime: 5 * 60_000 });
}
