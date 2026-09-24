import { useSubscription } from '../components/SubscriptionProvider';

export function useProGate() {
  const { isPro } = useSubscription();
  return { isPro };
}
