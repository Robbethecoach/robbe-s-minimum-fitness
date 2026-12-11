import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays, format, startOfWeek } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useActiveBlock } from '@/hooks/useActiveBlock';
import { supabase } from '@/integrations/supabase/client';
import { weekOfPlan } from '@/lib/blocks';
import { weekInBlock } from '@/lib/prescription';
import { planWeek } from '@/lib/allocation';
import { weekTarget } from '@/lib/strength';
import { THRESHOLD_TESTS } from '@/lib/zones';
import { type SessionView, type WorkoutBlock, sessionView } from '@/lib/sessionView';

/** The member's week: block timing, today's and this week's sessions, and what's done. Shared by Today and Move. */
export const useWeekPlan = () => {
  const { user } = useAuth();
  const { data: profile } = useUserProfile();

  const { data: plan } = useQuery({
    queryKey: ['member_plan', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_plans')
        .select('*')
        .eq('user_id', user!.id)
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const { data: lastRunTest } = useQuery({
    queryKey: ['conditioning_tests', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('conditioning_tests')
        .select('*')
        .eq('user_id', user!.id)
        .order('tested_on', { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  // A published block sets the calendar for everyone (Robbe uploads every 4 weeks).
  const { data: activeBlock } = useActiveBlock();
  const blockStart = activeBlock?.startDate ?? plan?.block_start_date ?? profile?.training_start_date;
  const blockWeeks = activeBlock?.weeks ?? 4;
  const deloadWeek = activeBlock?.deloadWeek ?? plan?.deload_week ?? 4;
  const currentWeek = useMemo(() => {
    if (!blockStart) return 1;
    if (activeBlock) return weekOfPlan(new Date(blockStart), new Date(), blockWeeks) ?? blockWeeks;
    return weekInBlock(new Date(blockStart), new Date());
  }, [blockStart, blockWeeks, activeBlock]);
  const target = weekTarget(currentWeek, deloadWeek);
  const hasRunTest = !!lastRunTest?.some((t) => THRESHOLD_TESTS.includes(t.test_type));

  const { data: legacyBlocks } = useQuery({
    queryKey: ['workout_blocks', currentWeek],
    queryFn: async () => {
      const { data, error } = await supabase.from('workout_blocks').select('*').eq('week_number', currentWeek);
      if (error) throw error;
      return data as WorkoutBlock[];
    },
    enabled: !!user && activeBlock === null,
  });

  const workoutBlocks: WorkoutBlock[] | undefined = activeBlock
    ? activeBlock.sessions.map((s) => ({ id: s.id, week_number: currentWeek, day_type: s.day_type, workout_name: s.workout_name }))
    : legacyBlocks;

  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });

  const { data: completions } = useQuery({
    queryKey: ['completions', user?.id, weekStart.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_workout_completions')
        .select('*')
        .eq('user_id', user!.id)
        .gte('day_date', format(weekStart, 'yyyy-MM-dd'))
        .lte('day_date', format(addDays(weekStart, 6), 'yyyy-MM-dd'));
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const week = useMemo(() => {
    if (!profile?.preferred_days) return [];
    const days = profile.preferred_days as string[];
    const planned = planWeek(
      {
        scores: {
          strength: profile.focus_strength,
          mobility: profile.focus_mobility,
          conditioning: profile.focus_conditioning,
        },
        days: days.length,
        // The running plan only starts once there is a 30-minute test to set the paces.
        runningGoal: profile.conditioning_goal && profile.conditioning_goal !== 'fitter' && hasRunTest ? profile.conditioning_goal : null,
        canDoIntervals: hasRunTest,
        weekInBlock: currentWeek,
      },
      days,
    );
    return planned.map((p, i) => ({
      ...p,
      date: format(addDays(weekStart, i), 'yyyy-MM-dd'),
      view: p.session && workoutBlocks ? sessionView(p.session, workoutBlocks) : null,
    }));
  }, [profile, workoutBlocks, weekStart, currentWeek, hasRunTest]);

  const isCompleted = (view: SessionView | null, date: string) =>
    !!view && !!completions?.some((c) => c.workout_block_id === view.blocks[0]?.id && c.day_date === date);


  return {
    user, profile, plan, lastRunTest, activeBlock, blockStart, blockWeeks, deloadWeek, currentWeek, target, hasRunTest,
    workoutBlocks, weekStart, completions, week, isCompleted,
  };
};
