import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A short stale window keeps dashboards fresh without refetching on every view.
      staleTime: 30 * 1000,
      // Retry twice to smooth out transient network hiccups without hiding real errors.
      retry: 2,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 1,
    },
  },
});
