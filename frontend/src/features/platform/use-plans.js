import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export const usePlans = () => useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api.get('/platform/plans'), staleTime: 60_000 });
