import { useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { useWeekPlan } from '@/hooks/useWeekPlan';
import { callFunction } from '@/lib/functions';
import { THRESHOLD_TESTS, thresholdFromTest } from '@/lib/zones';
import type { RunPlan, RunSession, Weekday } from '@/lib/running';

export interface RunningPlanRow {
  id: string;
  block_start: string;
  goal: string;
  plan: RunPlan;
  source: 'ai' | 'rules';
  created_at: string;
}

export interface RunLog {
  id: string;
  run_date: string;
  distance_km: number | null;
  duration_sec: number | null;
  avg_hr: number | null;
  feel: number | null;
  session_type: string | null;
}

/**
 * The member's running plan for the current block. Builds it on first visit once the goal, the 30-minute test
 * and the running questions are in place. The plan follows the block: a new block start means a new plan.
 */
export const useRunningPlan = () => {
  const qc = useQueryClient();
  const { user, profile, activeBlock, blockStart, blockWeeks, deloadWeek, currentWeek, lastRunTest, week, weekStart } = useWeekPlan();

  const goal = profile?.conditioning_goal && profile.conditioning_goal !== 'fitter' ? profile.conditioning_goal : null;
  const test = lastRunTest?.find((t) => THRESHOLD_TESTS.includes(t.test_type));
  const threshold = test ? thresholdFromTest(test) : null;

  // Without a published block the 4-week cycle runs from the member's own start date.
  const planBlockStart = useMemo(() => {
    if (!blockStart) return null;
    if (activeBlock) return activeBlock.startDate;
    const cycles = Math.max(0, Math.floor(differenceInCalendarDays(new Date(), parseISO(blockStart)) / 28));
    return format(addDays(parseISO(blockStart), cycles * 28), 'yyyy-MM-dd');
  }, [activeBlock, blockStart]);

  const template = useMemo(() => {
    const t: Partial<Record<Weekday, string>> = {};
    for (const w of week) if (w.session) t[w.day as Weekday] = w.session;
    return t;
  }, [week]);
  const hasRunDays = Object.values(template).includes('RUN');

  const { data: intake, isLoading: intakeLoading } = useQuery({
    queryKey: ['running_intake', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('running_intake').select('*').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!goal,
  });

  const { data: runPlan, isLoading: planLoading } = useQuery({
    queryKey: ['running_plan', user?.id, planBlockStart],
    queryFn: async () => {
      const { data, error } = await supabase.from('running_plans').select('*').eq('user_id', user!.id).eq('block_start', planBlockStart!).maybeSingle();
      if (error) throw error;
      return (data as unknown as RunningPlanRow | null) ?? null;
    },
    enabled: !!user && !!goal && !!planBlockStart,
  });

  const { data: runLogs = [] } = useQuery({
    queryKey: ['run_logs', user?.id, format(weekStart, 'yyyy-MM-dd')],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('run_logs')
        .select('id, run_date, distance_km, duration_sec, avg_hr, feel, session_type')
        .eq('user_id', user!.id)
        .gte('run_date', format(weekStart, 'yyyy-MM-dd'))
        .lte('run_date', format(addDays(weekStart, 6), 'yyyy-MM-dd'));
      if (error) throw error;
      return data as RunLog[];
    },
    enabled: !!user && !!goal,
  });

  // The plan was written for the member's run days at the time; changed days → write it again.
  const runDayKey = (Object.keys(template) as Weekday[]).filter((d) => template[d] === 'RUN').join(',');
  const planDayKey = runPlan ? [...new Set(runPlan.plan.weeks.flatMap((w) => w.sessions.map((s) => s.day)))].join(',') : null;
  const stale = !!runPlan && !!planDayKey && !runDayKey.split(',').every((d) => planDayKey.split(',').includes(d));

  const build = useQuery({
    queryKey: ['running_plan_build', user?.id, planBlockStart, runDayKey],
    queryFn: async () => {
      await callFunction('running-plan', {
        force: stale,
        block_start: planBlockStart,
        block_weeks: blockWeeks,
        deload_week: deloadWeek,
        template,
        threshold: { speed_kmh: threshold!.thresholdSpeedKmh, hr: threshold!.thresholdHr },
      });
      await qc.invalidateQueries({ queryKey: ['running_plan', user?.id, planBlockStart] });
      return true;
    },
    enabled: false,
    retry: false,
  });

  // Build automatically once everything is in place (once per block).
  const asked = useRef<string | null>(null);
  const ready = !!goal && !!threshold && !!intake && hasRunDays && !!planBlockStart && (runPlan === null || stale);
  useEffect(() => {
    const key = `${planBlockStart}|${runDayKey}`;
    if (ready && asked.current !== key) {
      asked.current = key;
      build.refetch();
    }
  }, [ready, planBlockStart, runDayKey, build]);

  const weekPlan = runPlan?.plan.weeks.find((w) => w.week === currentWeek) ?? null;
  const sessionFor = (day: string): RunSession | null => weekPlan?.sessions.find((s) => s.day === day) ?? null;
  const loggedOn = (date: string) => runLogs.find((l) => l.run_date === date) ?? null;

  return {
    goal, threshold, intake, intakeLoading, runPlan, planLoading, weekPlan, sessionFor, loggedOn,
    building: build.isFetching, buildError: build.error as Error | null, rebuild: () => build.refetch(),
    needsIntake: !!goal && !!threshold && hasRunDays && !intakeLoading && intake === null,
    currentWeek,
  };
};
