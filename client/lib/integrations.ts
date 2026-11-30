/**
 * Typed helpers for the `/api/integrations/*` endpoints.
 *
 * The browser never calls a third-party host: every request goes through the
 * existing `apiFetch` client to the CodeVerse API, which owns the upstream
 * credentials, caching and validation.
 */
import { apiFetch } from './api';

export interface IntegrationMeta {
  source: string;
  cached: boolean;
  fetchedAt: string;
  count: number;
}

export interface IntegrationResponse<T> {
  data: T[];
  meta: IntegrationMeta;
}

export interface GithubReference {
  id: string;
  fullName: string;
  url: string;
  description: string;
  stars: number;
  language: string;
  license: string;
  pushedAt: string;
  archived: boolean;
}

export interface InterviewQuestion {
  id: number;
  title: string;
  url: string;
  score: number;
  answers: number;
  answered: boolean;
  tags: string[];
  author: string;
  askedAt: string;
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  tags: string[];
  url: string;
  postedAt: string;
  excerpt: string;
}

export interface DeveloperArticle {
  id: number;
  title: string;
  description: string;
  url: string;
  coverImage: string;
  tags: string[];
  readingMinutes: number;
  reactions: number;
  author: string;
  publishedAt: string;
}

const query = (params: Record<string, string | number>): string =>
  new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)])
  ).toString();

export const fetchGithubReferences = (
  technology: string,
  limit = 4
): Promise<IntegrationResponse<GithubReference>> =>
  apiFetch<IntegrationResponse<GithubReference>>(
    `/integrations/github/repos?${query({ technology, limit })}`
  );

export const fetchInterviewQuestions = (
  topic: string,
  limit = 8
): Promise<IntegrationResponse<InterviewQuestion>> =>
  apiFetch<IntegrationResponse<InterviewQuestion>>(
    `/integrations/interview/questions?${query({ topic, limit })}`
  );

export const fetchJobListings = (
  role: string,
  limit = 9
): Promise<IntegrationResponse<JobListing>> =>
  apiFetch<IntegrationResponse<JobListing>>(`/integrations/jobs?${query({ role, limit })}`);

export const fetchDeveloperArticles = (
  tag = '',
  limit = 4
): Promise<IntegrationResponse<DeveloperArticle>> =>
  apiFetch<IntegrationResponse<DeveloperArticle>>(
    `/integrations/articles?${query({ tag, limit })}`
  );
