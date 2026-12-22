import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import { fetchAll } from '@/lib/fetchAll';
import { type ChainChoice, type ChainLink, type ChainLog, chainState } from '@/lib/chain';

/** Robbe's menu, the member's links and what they ticked off, with the state of the chain. */
export const useChain = () => {
  const { user } = useAuth();
  const { data: profile } = useUserProfile();
  const today = format(new Date(), 'yyyy-MM-dd');
  const q = useQuery({
    queryKey: ['chain', user?.id],
    queryFn: async () => {
      const [links, choices, logs] = await Promise.all([
        supabase.from('chain_links').select('key, pillar, title, done_when, due').eq('active', true).order('sort_order'),
        supabase.from('chain_choices').select('link_key, starts_on').eq('user_id', user!.id),
        fetchAll<ChainLog>((from, to) => supabase.from('chain_logs').select('link_key, day_date').eq('user_id', user!.id).order('day_date', { ascending: false }).order('link_key').range(from, to)),
      ]);
      if (links.error) throw links.error;
      if (choices.error) throw choices.error;
      return { links: links.data as ChainLink[], choices: choices.data as ChainChoice[], logs };
    },
    enabled: !!user,
  });
  const trainingDays = useMemo(() => (profile?.preferred_days as string[] | null | undefined) ?? [], [profile]);
  const state = useMemo(
    () => (q.data ? chainState(q.data.links, q.data.choices, q.data.logs, trainingDays, today) : undefined),
    [q.data, trainingDays, today],
  );
  return { user, today, trainingDays, state, data: q.data, isLoading: q.isLoading, error: q.error };
};
