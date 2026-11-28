// Comment counts for the EPs on screen, keyed by EP id.
// Refreshed when a comment is added (useAddComment invalidates ['comment-counts']).

import { useQuery } from '@tanstack/react-query';
import { fetchCommentCounts } from '../services/commentService';

export function useCommentCounts(epIds: string[], enabled = true) {
  const ids = [...epIds].sort();
  const { data } = useQuery({
    queryKey: ['comment-counts', ids],
    queryFn: () => fetchCommentCounts(ids),
    enabled: enabled && ids.length > 0,
    staleTime: 30_000,
  });
  return data ?? {};
}
