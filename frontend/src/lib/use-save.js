import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/ui/toast-context';
import { showEarly } from './optimistic';

/**
 * One way to send a change to the server.
 *
 *   const save = useSave((body) => api.post('/tickets', body), {
 *     optimistic: [[['tickets', id], (old, body) => ({ ...old, ...body })]],  // show it before the server answers
 *     refresh: [['tickets']],                    // lists to load again
 *     message: (ticket) => `${ticket.code} raised`, // text or callback; leave out for none
 *     onDone: onClose,                           // callback(result, input)
 *     onError: (e) => setError(e.message),       // callback; a pop-up message when left out
 *   });
 *   save.mutate(body); save.isPending
 */
export function useSave(request, { optimistic, refresh = [], message, onDone, onError } = {}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: request,
    onMutate: optimistic && ((input) => showEarly(queryClient, optimistic, input)),
    onSuccess: (result, input) => {
      refresh.forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
      const text = typeof message === 'function' ? message(result, input) : message;
      if (text) toast.success(text);
      onDone?.(result, input);
    },
    onError: (error, input, early) => {
      early?.undo();
      if (onError) onError(error, input);
      else toast.error(error);
    },
    // Whatever happened, finish on the server's version of anything that was changed early.
    onSettled: () => optimistic?.forEach(([queryKey]) => queryClient.invalidateQueries({ queryKey })),
  });
}
