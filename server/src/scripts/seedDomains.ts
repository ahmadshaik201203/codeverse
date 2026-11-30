import dotenv from 'dotenv';
import mongoose from 'mongoose';
import dns from 'dns';
import { Domain } from '../models/Domain';
import { Project } from '../models/Project';

dotenv.config();

try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {
  // ignore
}

const seedData = [
  // AI
  { name: 'Artificial Intelligence', slug: 'artificial-intelligence', description: 'Intelligent systems & autonomous reasoning', category: 'AI', icon: 'Brain', skills: ['Algorithms', 'Logic', 'Search', 'Optimization'], technologies: ['Python', 'SciPy', 'Prolog'], difficulty: 'Advanced', careerRoles: ['AI Research Scientist', 'AI Engineer'] },
  { name: 'Machine Learning', slug: 'machine-learning', description: 'Statistical learning & predictive models', category: 'AI', icon: 'Brain', skills: ['Statistics', 'Linear Algebra', 'Model Evaluation'], technologies: ['Python', 'Scikit-learn', 'TensorFlow'], difficulty: 'Intermediate', careerRoles: ['Machine Learning Engineer', 'Data Scientist'] },
  { name: 'Deep Learning', slug: 'deep-learning', description: 'Neural networks & representation learning', category: 'AI', icon: 'Brain', skills: ['Neural Networks', 'Backpropagation'], technologies: ['PyTorch', 'Keras', 'CUDA'], difficulty: 'Advanced', careerRoles: ['Deep Learning Engineer'] },
  { name: 'Generative AI', slug: 'generative-ai', description: 'Content synthesis & creative AI models', category: 'AI', icon: 'Sparkles', skills: ['Prompt Engineering', 'GANs', 'Diffusion Models'], technologies: ['OpenAI API', 'Hugging Face', 'LangChain'], difficulty: 'Intermediate', careerRoles: ['GenAI Developer', 'Creative Technologist'] },
  { name: 'LLMs', slug: 'llms', description: 'Large language models & foundation systems', category: 'AI', icon: 'MessageSquare', skills: ['Fine-tuning', 'RAG', 'Vector DBs'], technologies: ['Pinecone', 'Transformers', 'LlamaIndex'], difficulty: 'Advanced', careerRoles: ['LLM Engineer', 'AI Architect'] },
  { name: 'NLP', slug: 'nlp', description: 'Text analysis, understanding & generation', category: 'AI', icon: 'MessageSquare', skills: ['Tokenization', 'Sentiment Analysis', 'NER'], technologies: ['NLTK', 'spaCy', 'BERT'], difficulty: 'Intermediate', careerRoles: ['NLP Engineer'] },
  { name: 'Computer Vision', slug: 'computer-vision', description: 'Image & video perception systems', category: 'AI', icon: 'Eye', skills: ['Object Detection', 'Image Segmentation'], technologies: ['OpenCV', 'YOLO', 'PyTorch'], difficulty: 'Advanced', careerRoles: ['Computer Vision Engineer'] },
  // Data
  { name: 'Data Science', slug: 'data-science', description: 'Insights from structured & unstructured data', category: 'Data', icon: 'BarChart3', skills: ['Hypothesis Testing', 'A/B Testing', 'Data Wrangling'], technologies: ['Python', 'Pandas', 'Jupyter', 'R'], difficulty: 'Intermediate', careerRoles: ['Data Scientist', 'Quantitative Analyst'] },
  { name: 'Data Analytics', slug: 'data-analytics', description: 'Exploratory analysis & dashboards', category: 'Data', icon: 'PieChart', skills: ['Visualization', 'Reporting', 'SQL'], technologies: ['Tableau', 'PowerBI', 'SQL', 'Excel'], difficulty: 'Beginner', careerRoles: ['Data Analyst', 'Product Analyst'] },
  { name: 'Data Engineering', slug: 'data-engineering', description: 'Pipelines, ETL, and warehouse architecture', category: 'Data', icon: 'Database', skills: ['ETL Pipelines', 'Data Modeling'], technologies: ['Apache Spark', 'Airflow', 'Snowflake', 'Kafka'], difficulty: 'Advanced', careerRoles: ['Data Engineer', 'Big Data Developer'] },
  { name: 'Business Intelligence', slug: 'business-intelligence', description: 'KPI reporting & executive decision support', category: 'Data', icon: 'TrendingUp', skills: ['Dashboard Design', 'KPI Frameworks'], technologies: ['Looker', 'Tableau', 'dbt'], difficulty: 'Beginner', careerRoles: ['BI Analyst', 'Analytics Manager'] },
  // Development
  { name: 'Full Stack Development', slug: 'full-stack-development', description: 'End-to-end web application engineering', category: 'Development', icon: 'Code2', skills: ['Frontend UI', 'Backend APIs', 'Database Design', 'Auth'], technologies: ['React', 'Next.js', 'Node.js', 'TypeScript', 'MongoDB'], difficulty: 'Intermediate', careerRoles: ['Full Stack Developer', 'Software Engineer'] },
  { name: 'Mobile App Development', slug: 'mobile-app-development', description: 'iOS, Android & cross-platform apps', category: 'Development', icon: 'Smartphone', skills: ['Mobile UI/UX', 'State Management', 'Offline Storage'], technologies: ['React Native', 'Flutter', 'Swift', 'Kotlin'], difficulty: 'Intermediate', careerRoles: ['Mobile Engineer', 'iOS/Android Developer'] },
  { name: 'Desktop Development', slug: 'desktop-development', description: 'Native desktop application architecture', category: 'Development', icon: 'Monitor', skills: ['GUI Frameworks', 'OS APIs'], technologies: ['Electron', 'Tauri', 'Qt', '.NET'], difficulty: 'Intermediate', careerRoles: ['Desktop Developer', 'Application Engineer'] },
  // Infrastructure
  { name: 'Cloud Computing', slug: 'cloud-computing', description: 'Cloud platforms, containers & elastic infrastructure', category: 'Infrastructure', icon: 'Cloud', skills: ['Cloud Architecture', 'Container Orchestration', 'Infrastructure as Code', 'Cloud Networking & IAM'], technologies: ['AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform'], difficulty: 'Intermediate', careerRoles: ['Cloud Engineer', 'Platform Engineer', 'DevOps Engineer'] },
  { name: 'Cybersecurity', slug: 'cybersecurity', description: 'Network defense, secure systems & threat detection', category: 'Infrastructure', icon: 'ShieldCheck', skills: ['Network Security', 'Threat Detection', 'Cryptography Fundamentals', 'Secure Configuration'], technologies: ['Wireshark', 'Nmap', 'Burp Suite', 'Linux', 'Python'], difficulty: 'Beginner', careerRoles: ['Security Analyst', 'SOC Analyst', 'Penetration Tester'] },
];

const REQUIRED_FIELDS = ['name', 'slug', 'description', 'category', 'difficulty'] as const;
const VALID_CATEGORIES = ['AI', 'Data', 'Development', 'Infrastructure'];
const VALID_DIFFICULTY = ['Beginner', 'Intermediate', 'Advanced', 'All Levels'];

/** Rejects incomplete or duplicate rows before anything reaches the database. */
const validateSeed = (): void => {
  const problems: string[] = [];
  const seen = new Set<string>();

  for (const domain of seedData) {
    const label = domain.slug || '(missing slug)';
    for (const field of REQUIRED_FIELDS) {
      const value = (domain as Record<string, unknown>)[field];
      if (typeof value !== 'string' || value.trim() === '') {
        problems.push(`${label}: missing required field "${field}"`);
      }
    }
    if (!VALID_CATEGORIES.includes(domain.category)) {
      problems.push(`${label}: invalid category "${domain.category}"`);
    }
    if (!VALID_DIFFICULTY.includes(domain.difficulty)) {
      problems.push(`${label}: invalid difficulty "${domain.difficulty}"`);
    }
    if (seen.has(domain.slug)) problems.push(`${label}: duplicate slug in seed data`);
    seen.add(domain.slug);
  }

  if (problems.length > 0) {
    console.error('[Seed Domain] Validation failed:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }
};

/** The only database this script is allowed to write to. */
const TARGET_DB = 'codeverse';

/**
 * Parses `--only=slug-a,slug-b` so a deployment can be limited to specific
 * rows. No flag means every seed row is considered.
 */
const readOnlyFilter = (): Set<string> | null => {
  const arg = process.argv.find((value) => value.startsWith('--only='));
  if (!arg) return null;

  const slugs = arg
    .slice('--only='.length)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (slugs.length === 0) {
    console.error('[Seed Domain] --only= was provided without any slug.');
    process.exit(1);
  }

  const known = new Set(seedData.map((domain) => domain.slug));
  const unknown = slugs.filter((slug) => !known.has(slug));
  if (unknown.length > 0) {
    console.error(`[Seed Domain] Unknown slug(s) in --only: ${unknown.join(', ')}`);
    process.exit(1);
  }

  return new Set(slugs);
};

const redactUri = (uri: string): string => uri.replace(/mongodb(\+srv)?:\/\/[^@\s]*@/i, 'mongodb+srv://***@');

const seed = async () => {
  const dryRun = process.argv.includes('--dry-run');
  validateSeed();

  const only = readOnlyFilter();
  const targets = only ? seedData.filter((domain) => only.has(domain.slug)) : seedData;

  const connStr = (process.env.MONGODB_URI || '').trim();
  if (!connStr) {
    console.error('[Seed Domain] MONGODB_URI is not set; refusing to run.');
    process.exit(1);
  }

  await mongoose.connect(connStr, { serverSelectionTimeoutMS: 10_000, connectTimeoutMS: 10_000 });

  const db = mongoose.connection.db;
  if (!db) {
    console.error('[Seed Domain] Connection established without a database handle; aborting.');
    await mongoose.disconnect();
    process.exit(1);
  }

  const dbName = db.databaseName;
  const isAtlasUri = /\.mongodb\.net/i.test(connStr);
  console.log(`[Seed Domain] Target: ${redactUri(connStr)}`);
  console.log(`[Seed Domain] Database: "${dbName}" (${isAtlasUri ? 'Atlas host' : 'NOT an Atlas host'})`);

  // Hard guard: this script may only ever write to Atlas ``codeverse``.
  if (!isAtlasUri || dbName !== TARGET_DB) {
    console.error(
      `[Seed Domain] Refusing to write: expected the Atlas database "${TARGET_DB}", got "${dbName}" on ` +
        `${isAtlasUri ? 'an Atlas host' : 'a non-Atlas host'}.`
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  const before = await Domain.countDocuments();
  const beforeProjects = await Project.countDocuments();
  console.log(`[Seed Domain] Before: domains=${before}, projects=${beforeProjects}`);

  const existingSlugs = new Set(await Domain.distinct('slug'));
  const plan = targets.map((domain) => ({
    slug: domain.slug,
    action: existingSlugs.has(domain.slug) ? 'exists (left untouched)' : 'insert',
  }));
  for (const row of plan) console.log(`  - ${row.slug}: ${row.action}`);

  const plannedInserts = plan.filter((row) => row.action === 'insert').length;
  console.log(
    `[Seed Domain] Plan: ${plannedInserts} insert(s), ${plan.length - plannedInserts} existing row(s) untouched.`
  );

  if (dryRun) {
    console.log('[Seed Domain] DRY RUN: nothing written.');
    await mongoose.disconnect();
    return;
  }

  let added = 0;
  let skipped = 0;
  const now = new Date();

  for (const domain of targets) {
    // `$setOnInsert` only. An existing slug keeps every field — including _id,
    // createdAt and updatedAt. The raw collection is used deliberately so
    // Mongoose timestamps cannot add a `$set: { updatedAt }` to the update.
    const result = await db.collection('domains').updateOne(
      { slug: domain.slug },
      { $setOnInsert: { ...domain, __v: 0, createdAt: now, updatedAt: now } },
      { upsert: true }
    );
    if (result.upsertedCount) added++;
    else skipped++;
  }

  const after = await Domain.countDocuments();
  console.log(`[Seed Domain] After: domains=${after}, projects=${await Project.countDocuments()}`);
  console.log(
    `[Seed Domain] Done: inserted ${added}, left ${skipped} existing row(s) untouched (of ${targets.length} considered).`
  );

  await mongoose.disconnect();
  process.exit(0);
};

seed().catch(e => { console.error('[Seed Domain] Failed:', e); process.exit(1); });
