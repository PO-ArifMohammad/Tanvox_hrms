import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../auth/auth-context';
import { api } from '../../lib/api';
import { useSave } from '../../lib/use-save';

export function useCompany() {
  return useQuery({ queryKey: ['org', 'company'], queryFn: () => api.get('/organization/company') });
}

export function useSaveCompany(message) {
  const { reload } = useAuth();
  return useSave((body) => api.patch('/organization/company', body), {
    refresh: [['org', 'company']],
    message,
    onDone: () => reload?.(),
  });
}
