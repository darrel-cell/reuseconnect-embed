import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dpaService, type DpaAcceptPayload } from '@/services/dpa.service';
import { useAuth } from '@/contexts/auth-context';
import { canBookForSelf } from '@/lib/roles';

/** Full DPA page status — own organisation only (client / partner). */
export function useDpaStatus(enabled = true) {
  const { user } = useAuth();
  const canQuery =
    !!user &&
    enabled &&
    (user.role === 'client' || (user.role === 'partner' && canBookForSelf(user)));

  return useQuery({
    queryKey: ['dpaStatus', user?.id, 'self'],
    queryFn: () => dpaService.getStatus(),
    enabled: canQuery,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * Booking gate check for a selected client company.
 * Returns accepted flag only — never opens another organisation's DPA page.
 */
export function useDpaBookingCheck(clientId?: string | null, enabled = true) {
  const { user } = useAuth();
  const isClient = user?.role === 'client';
  const canQuery =
    !!user &&
    enabled &&
    (isClient ||
      user.role === 'partner' ||
      user.role === 'admin' ||
      user.role === 'head_of_operation');
  const ready = canQuery && (isClient || !!clientId);

  return useQuery({
    queryKey: ['dpaBookingCheck', user?.id, clientId || 'self'],
    queryFn: () => dpaService.getBookingCheck(isClient ? undefined : clientId || undefined),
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dpaStatus', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['dpaBookingCheck', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['clientProfile', user?.id] });
    },
  });
}
