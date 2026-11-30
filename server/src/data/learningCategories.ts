import type { ResourceCategory } from '../models/LearningResource';

/**
 * The eight "Explore & learn" sections. Kept as data so the seed script and the
 * API agree, and so an admin can rename or reorder a section without a deploy.
 */
export interface SeedCategory {
  slug: ResourceCategory;
  name: string;
  description: string;
  icon: string;
  order: number;
}

export const learningCategories: SeedCategory[] = [
  {
    slug: 'roadmaps',
    name: 'Roadmaps',
    description: 'Step-by-step paths from first principles to job-ready engineering.',
    icon: 'Map',
    order: 1,
  },
  {
    slug: 'languages',
    name: 'Programming languages',
    description: 'Official documentation, tutorials and practice for the languages you use.',
    icon: 'Code2',
    order: 2,
  },
  {
    slug: 'ai-ml',
    name: 'AI & machine learning',
    description: 'Machine learning, deep learning, LLMs, agents and MLOps.',
    icon: 'Brain',
    order: 3,
  },
  {
    slug: 'university-courses',
    name: 'University courses',
    description: 'Free and audited courses from MIT, Harvard, Stanford, Berkeley and more.',
    icon: 'GraduationCap',
    order: 4,
  },
  {
    slug: 'learning-resources',
    name: 'Learning resources',
    description: 'CS fundamentals, web development, system design, git and developer tools.',
    icon: 'Library',
    order: 5,
  },
  {
    slug: 'books-documentation',
    name: 'Books & documentation',
    description: 'Free books and reference documentation worth keeping open.',
    icon: 'BookOpen',
    order: 6,
  },
  {
    slug: 'interview-prep',
    name: 'Interview preparation',
    description: 'DSA interview guides, mock interviews and system design practice.',
    icon: 'MessagesSquare',
    order: 7,
  },
  {
    slug: 'project-ideas',
    name: 'Project ideas',
    description: 'Build-first collections of projects with real requirements.',
    icon: 'Lightbulb',
    order: 8,
  },
];
