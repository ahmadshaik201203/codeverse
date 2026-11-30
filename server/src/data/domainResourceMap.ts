/**
 * Maps a CodeVerse learning domain (see `seedDomains.ts`) to the catalogue tags
 * and subcategories that are genuinely relevant to it.
 *
 * The map only narrows an existing, curated catalogue — it never invents a
 * resource. A domain without an entry simply gets no domain-specific picks.
 */
export interface DomainResourceMap {
  tags: string[];
  subcategories: string[];
}

export const domainResourceMap: Record<string, DomainResourceMap> = {
  'artificial-intelligence': {
    tags: ['ai', 'ml'],
    subcategories: ['Artificial Intelligence', 'Machine Learning'],
  },
  'machine-learning': {
    tags: ['ml', 'python', 'deep-learning'],
    subcategories: ['Machine Learning', 'Deep Learning'],
  },
  'deep-learning': {
    tags: ['deep-learning', 'pytorch', 'tensorflow', 'neural-networks'],
    subcategories: ['Deep Learning'],
  },
  'generative-ai': {
    tags: ['generative-ai', 'llm', 'prompt-engineering', 'rag'],
    subcategories: ['Generative AI', 'Prompt Engineering', 'Large Language Models'],
  },
  llms: {
    tags: ['llm', 'fine-tuning', 'rag', 'transformers'],
    subcategories: ['Large Language Models', 'Fine-tuning', 'Retrieval-Augmented Generation'],
  },
  nlp: {
    tags: ['nlp', 'transformers'],
    subcategories: ['NLP'],
  },
  'computer-vision': {
    tags: ['computer-vision', 'opencv', 'deep-learning'],
    subcategories: ['Computer Vision'],
  },
  'data-science': {
    tags: ['data-science', 'python', 'statistics', 'r'],
    subcategories: ['Machine Learning', 'Study Skills'],
  },
  'data-analytics': {
    tags: ['sql', 'analytics', 'data'],
    subcategories: ['SQL', 'Databases'],
  },
  'data-engineering': {
    tags: ['databases', 'sql', 'distributed-systems'],
    subcategories: ['Databases', 'Distributed Systems'],
  },
  'business-intelligence': {
    tags: ['analytics', 'sql', 'data'],
    subcategories: ['SQL'],
  },
  'full-stack-development': {
    tags: ['full-stack', 'react', 'nodejs', 'nextjs', 'web', 'typescript'],
    subcategories: ['Full Stack', 'Web Development', 'Frontend', 'Backend'],
  },
  'mobile-app-development': {
    tags: ['mobile', 'react-native', 'kotlin', 'swift', 'android'],
    subcategories: ['Mobile Development', 'Kotlin', 'Swift'],
  },
  'desktop-development': {
    tags: ['systems', 'architecture'],
    subcategories: ['Developer Tools', 'Systems'],
  },
};
