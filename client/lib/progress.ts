import { apiFetch } from './api';

/**
 * Client for the server-owned project progress API.
 *
 * The browser only ever sends project/task coordinates. Completion and status
 * are computed server-side from the saved blueprint. Roadmap ticks never award
 * XP; that only comes from verified submissions.
 */

export interface RoadmapTask {
  taskIndex: number;
  text: string;
  completed: boolean;
}

export interface RoadmapPhase {
  phase: string;
  phaseIndex: number;
  tasks: RoadmapTask[];
}

export interface ProgressCounts {
  total: number;
  completed: number;
  percent: number;
}

export interface ProgressProject {
  _id: string;
  slug: string;
  title: string;
  difficulty: string;
  domainSlug: string;
  estimatedTime: string;
}

export interface ProgressEnrollment {
  status: 'active' | 'completed' | null;
  startedAt: string | null;
  lastActivityAt: string | null;
  completedAt: string | null;
  completedTaskKeys: string[];
}

export interface RoadmapResponse {
  project: ProgressProject;
  enrolled: boolean;
  enrollment: ProgressEnrollment;
  hasBlueprint: boolean;
  blueprintGeneratedAt?: string | null;
  roadmap: RoadmapPhase[];
  progress: ProgressCounts;
}

export interface MyProjectsEntry {
  project: ProgressProject;
  enrollment: ProgressEnrollment;
  hasBlueprint: boolean;
  progress: ProgressCounts;
}

export interface CompleteTaskResponse {
  duplicate: boolean;
  status: 'active' | 'completed';
  completedProject?: boolean;
  progress: ProgressCounts;
  roadmap?: RoadmapPhase[];
}

export const fetchRoadmap = (projectId: string): Promise<RoadmapResponse> =>
  apiFetch<RoadmapResponse>(`/progress/${encodeURIComponent(projectId)}`);

export const startProject = (projectId: string): Promise<RoadmapResponse> =>
  apiFetch<RoadmapResponse>('/progress/start', {
    method: 'POST',
    body: JSON.stringify({ projectId }),
  });

export const completeRoadmapTask = (
  projectId: string,
  phaseIndex: number,
  taskIndex: number
): Promise<CompleteTaskResponse> =>
  apiFetch<CompleteTaskResponse>('/progress/tasks/complete', {
    method: 'POST',
    body: JSON.stringify({ projectId, phaseIndex, taskIndex }),
  });

export const fetchMyProjects = (): Promise<{ count: number; enrollments: MyProjectsEntry[] }> =>
  apiFetch<{ count: number; enrollments: MyProjectsEntry[] }>('/progress/me');
