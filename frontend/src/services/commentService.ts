// commentService.ts 
// Composed by useComments / useAddComment hooks

import { apiClient } from './apiClient';
import type {
  Comment,
  CommentsApiResponse,
  CommentApiResponse,
  AddCommentPayload,
} from '../types/comment';

// GET /eps/:id/comments
// All authenticated department users can read
export async function fetchComments(epId: string): Promise<Comment[]> {
  const { data } = await apiClient.get<CommentsApiResponse>(`/eps/${epId}/comments`);
  return data.data;
}

// POST /eps/:id/comments
// How many comments each EP has (for the tables' comment marks)
export async function fetchCommentCounts(epIds: string[]): Promise<Record<string, number>> {
  if (epIds.length === 0) return {};
  const { data } = await apiClient.post<{ data: Record<string, number> }>('/eps/comment-counts', { ids: epIds });
  return data.data;
}

// TL / VP only
export async function postComment(epId: string, payload: AddCommentPayload): Promise<Comment> {
  const { data } = await apiClient.post<CommentApiResponse>(`/eps/${epId}/comments`, payload);
  return data.data;
}
