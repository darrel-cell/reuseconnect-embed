import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dpaService, type DpaAcceptPayload } from '@/services/dpa.service';
import { useAuth } from '@/contexts/auth-context';

export function useDpaStatus(clientId?: string | null, enabled = true) {
  const { user } = useAuth();
  const canQuery =
    !!user &&
    enabled &&
    (user.role === 'client' ||
      user.role === 'partner' ||
      user.role === 'admin' ||
      user.role === 'head_of_operation');

  // Partners/admins checking another client need clientId; clients use their own.
  const needsClientId = user?.role === 'admin' || user?.role === 'head_of_operation';
  const ready = canQuery && (!needsClientId || !!clientId);

  return useQuery({
    queryKey: ['dpaStatus', user?.id, clientId || 'self'],
    queryFn: () => dpaService.getStatus(clientId || undefined),
    enabled: ready,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function useAcceptDpa() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (payload: DpaAcceptPayload) => dpaService.accept(payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['dpaStatus', user?.id] });
      if (variables.clientId) {
        queryClient.invalidateQueries({
          queryKey: ['dpaStatus', user?.id, variables.clientId],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['clientProfile', user?.id] });
    },
  });
}
