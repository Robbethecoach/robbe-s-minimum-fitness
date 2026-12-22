import { useChain } from '@/hooks/useChain';

/** Days in the chain, for Today and the landing page. */
export const useChainStreak = () => ({ data: useChain().state?.streak });
