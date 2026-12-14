import type { ReactNode } from 'react';
import { z } from 'zod';

/* ============================================================================
 * 1. TASK 1 CONTRACTS & ZOD SCHEMAS
 * ========================================================================== */

export const TASK1_TYPES = [
  'line_graph',
  'bar_chart',
  'pie_chart',
  'table',
  'mixed_charts',
  'process',
  'map',
] as const;

export type Task1Type = (typeof TASK1_TYPES)[number];

export const TASK1_TYPE_LABELS: Record<Task1Type, string> = {
  line_graph: 'Line graph',
  bar_chart: 'Bar chart',
  pie_chart: 'Pie chart',
  table: 'Table',
  mixed_charts: 'Mixed charts',
  process: 'Process',
  map: 'Map',
};

export const TASK1_OFFICIAL_INSTRUCTION =
  'Summarise the information by selecting and reporting the main features, and make comparisons where relevant.';

export const SeriesPatternSchema = z.enum([
  'solid_black',
  'diagonal_hatch',
  'cross_hatch',
  'dots',
  'horizontal_stripe',
  'solid_mid_grey',
  'solid_light_grey',
]);

export type SeriesPattern = z.infer<typeof SeriesPatternSchema>;

export const LineDashStyleSchema = z.enum(['solid', 'dashed', 'dotted', 'dash_dot']);
export type LineDashStyle = z.infer<typeof LineDashStyleSchema>;

export const ChartSeriesSchema = z.object({
  label: z.string().min(1),
  data: z.array(z.number()).min(1),
  pattern: SeriesPatternSchema.optional(),
  dashStyle: LineDashStyleSchema.optional(),
  chartType: z.enum(['line', 'bar']).optional(),
  yAxisID: z.enum(['y', 'y1']).optional(),
});

export type ChartSeries = z.infer<typeof ChartSeriesSchema>;

export const ChartVisualDataSchema = z.object({
  kind: z.enum(['line', 'bar', 'pie', 'mixed']),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  unit: z.string().min(1),
  secondaryUnit: z.string().optional(),
  labels: z.array(z.string().min(1)).min(2),
  series: z.array(ChartSeriesSchema).min(1),
  footnote: z.string().optional(),
});

export type ChartVisualData = z.infer<typeof ChartVisualDataSchema>;

export const TableVisualDataSchema = z.object({
  kind: z.literal('table'),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  unit: z.string().optional(),
  headers: z.array(z.string().min(1)).min(2),
  rows: z.array(z.array(z.union([z.string(), z.number()])).min(2)).min(2),
  footnote: z.string().optional(),
});

export type TableVisualData = z.infer<typeof TableVisualDataSchema>;

export const PROCESS_ICON_NAMES = [
  'furnace',
  'kiln',
  'conveyor',
  'tank',
  'pipe',
  'pump',
  'filter',
  'silo',
  'press',
  'crusher',
  'mixer',
  'truck',
  'factory',
  'dam',
  'turbine',
  'pylon',
  'panel',
  'sun',
  'cloud',
  'rain',
  'river',
  'sea',
  'tree',
  'seed',
  'egg',
  'larva',
  'chrysalis',
  'butterfly',
  'fry',
  'fish',
  'bottle',
  'cullet',
  'box',
  'roller',
  'heater',
  'cooler',
  'centrifuge',
  'fermenter',
  'grinder',
  'roaster',
  'mould',
  'warehouse',
  'screen',
  'digester',
  'membrane',
  'peat',
  'coal_seam',
  'boiler',
] as const;

export type ProcessIconName = (typeof PROCESS_ICON_NAMES)[number];

export const ProcessSpecStageSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  icon: z.enum(PROCESS_ICON_NAMES),
  col: z.number().int().min(1).max(12),
  row: z.number().int().min(1).max(8),
  note: z.string().optional(),
});

export type ProcessSpecStage = z.infer<typeof ProcessSpecStageSchema>;

export const ProcessSpecConnectorSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  route: z.enum(['straight', 'elbow', 'curve']),
  label: z.string().optional(),
});

export type ProcessSpecConnector = z.infer<typeof ProcessSpecConnectorSchema>;

export const ProcessSpecCalloutSchema = z.object({
  stageId: z.string().min(1),
  text: z.string().min(1),
  placement: z.enum(['top', 'bottom', 'left', 'right']).optional(),
});

export type ProcessSpecCallout = z.infer<typeof ProcessSpecCalloutSchema>;

export const ProcessExaminerNotesSchema = z.object({
  orderedStages: z.array(z.string().min(1)).min(4),
  expectedOverview: z.string().min(15),
  languageHints: z.array(z.string().min(3)).min(2),
  commonMistakes: z.array(z.string().min(3)).min(2),
});

export type ProcessExaminerNotes = z.infer<typeof ProcessExaminerNotesSchema>;

export const ProcessSpecSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['man_made', 'natural']),
  flow: z.enum(['linear', 'cycle', 'branched']),
  numbered: z.boolean(),
  prompt: z.string().min(20),
  stages: z.array(ProcessSpecStageSchema).min(5).max(10),
  connectors: z.array(ProcessSpecConnectorSchema).min(4),
  callouts: z.array(ProcessSpecCalloutSchema).optional(),
  hiddenExaminerNotes: ProcessExaminerNotesSchema,
});

export type ProcessSpec = z.infer<typeof ProcessSpecSchema>;

export const ProcessStageIconSchema = z.enum([
  'sun',
  'cloud',
  'water',
  'leaf',
  'factory',
  'filter',
  'heat',
  'gear',
  'package',
  'recycle',
]);

export type ProcessStageIcon = z.infer<typeof ProcessStageIconSchema>;

export const ProcessStageSchema = z.object({
  step: z.number().int().positive(),
  label: z.string().min(1),
  description: z.string().min(1),
  icon: ProcessStageIconSchema.optional(),
});

export type ProcessStage = z.infer<typeof ProcessStageSchema>;

export const ProcessVisualDataSchema = z.object({
  kind: z.literal('process'),
  variant: z.enum(['natural_cycle', 'manufacturing']),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  isCyclic: z.boolean(),
  stages: z.array(ProcessStageSchema).min(4),
  spec: ProcessSpecSchema.optional(),
});

export type ProcessVisualData = z.infer<typeof ProcessVisualDataSchema>;

export const MapFillToneSchema = z.enum([
  'black',
  'dark_grey',
  'light_grey',
  'hatch',
  'dots',
  'white',
]);

export type MapFillTone = z.infer<typeof MapFillToneSchema>;

export const MapFeatureSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  shape: z.enum(['rect', 'circle', 'road_h', 'road_v', 'river', 'park', 'bridge']),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100).optional(),
  height: z.number().min(1).max(100).optional(),
  r: z.number().min(1).max(50).optional(),
  fill: MapFillToneSchema,
});

export type MapFeature = z.infer<typeof MapFeatureSchema>;

export const MapLegendItemSchema = z.object({
  label: z.string().min(1),
  fill: MapFillToneSchema,
});

export type MapLegendItem = z.infer<typeof MapLegendItemSchema>;

export const MapVisualDataSchema = z.object({
  kind: z.literal('map'),
  title: z.string().min(1),
  beforeLabel: z.string().min(1),
  afterLabel: z.string().min(1),
  legend: z.array(MapLegendItemSchema).min(2),
  beforeFeatures: z.array(MapFeatureSchema).min(3),
  afterFeatures: z.array(MapFeatureSchema).min(3),
});

export type MapVisualData = z.infer<typeof MapVisualDataSchema>;

export const Task1VisualDataSchema = z.discriminatedUnion('kind', [
  ChartVisualDataSchema,
  TableVisualDataSchema,
  ProcessVisualDataSchema,
  MapVisualDataSchema,
]);

export type Task1VisualData = z.infer<typeof Task1VisualDataSchema>;

export const SOURCE_NOTE_LITERAL = 'Exam-style, original wording' as const;

export const Task1PromptItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum(TASK1_TYPES),
  questionType: z.literal('academic_report'),
  title: z.string().min(1),
  prompt: z.string().min(20),
  visual: Task1VisualDataSchema,
  hiddenExaminerNotes: z.array(z.string().min(5)).min(2),
  sourceNote: z.literal(SOURCE_NOTE_LITERAL),
});

export type Task1PromptItem = z.infer<typeof Task1PromptItemSchema>;

export const Task1DatasetSchema = z.array(Task1PromptItemSchema).min(21);

/* ============================================================================
 * 2. TASK 2 CONTRACTS & ZOD SCHEMAS
 * ========================================================================== */

export const TASK2_TOPICS = [
  'Education',
  'Technology',
  'Environment',
  'Health and Lifestyle',
  'Work and Career',
  'Crime and Punishment',
  'Government and Society',
  'Family and Children',
  'Media and Advertising',
  'Culture, Globalisation and Tourism',
] as const;

export type Task2Topic = (typeof TASK2_TOPICS)[number];

export const TASK2_QUESTION_TYPES = [
  'opinion',
  'discuss_both_views',
  'advantages_disadvantages',
  'problem_solution',
  'two_part_question',
] as const;

export type Task2QuestionType = (typeof TASK2_QUESTION_TYPES)[number];

export const TASK2_QUESTION_TYPE_LABELS: Record<Task2QuestionType, string> = {
  opinion: 'Opinion (Agree / Disagree)',
  discuss_both_views: 'Discuss Both Views',
  advantages_disadvantages: 'Advantages & Disadvantages',
  problem_solution: 'Problem & Solution',
  two_part_question: 'Two-Part Question',
};

export const Task2PromptItemSchema = z.object({
  id: z.string().min(1),
  topic: z.enum(TASK2_TOPICS),
  questionType: z.enum(TASK2_QUESTION_TYPES),
  prompt: z.string().min(30),
  sourceNote: z.literal(SOURCE_NOTE_LITERAL),
});

export type Task2PromptItem = z.infer<typeof Task2PromptItemSchema>;

export const Task2DatasetSchema = z.array(Task2PromptItemSchema).length(30);

/* ============================================================================
 * 3. GRADING CONTRACTS, RUBRIC HELPERS & ZOD SCHEMAS (SECTION 6)
 * ========================================================================== */

export const TARGET_BANDS = [6.0, 6.5, 7.0, 7.5, 8.0, 8.5] as const;
export type TargetBand = (typeof TARGET_BANDS)[number];

export const CRITERION_KEYS = ['TA', 'CC', 'LR', 'GRA'] as const;
export type CriterionKey = (typeof CRITERION_KEYS)[number];

export const CRITERION_LABELS: Record<CriterionKey, { task1: string; task2: string }> = {
  TA: { task1: 'Task Achievement', task2: 'Task Response' },
  CC: { task1: 'Coherence & Cohesion', task2: 'Coherence & Cohesion' },
  LR: { task1: 'Lexical Resource', task2: 'Lexical Resource' },
  GRA: { task1: 'Grammatical Range & Accuracy', task2: 'Grammatical Range & Accuracy' },
};

export const ISSUE_CATEGORIES = [
  'grammar',
  'vocabulary',
  'cohesion',
  'task',
  'spelling',
  'punctuation',
] as const;

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number];

const BandHalfStepSchema = z
  .number()
  .min(0)
  .max(9)
  .refine((n) => Number.isInteger(n * 2), {
    message: 'Band score must be in 0.5 increments between 0 and 9.',
  });

export const GradeCriterionSchema = z.object({
  key: z.enum(CRITERION_KEYS),
  band: BandHalfStepSchema,
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  toReachTarget: z.array(z.string()).default([]),
});

export const GradeIssueSchema = z.object({
  quote: z.string().min(1),
  suggestion: z.string().min(1),
  category: z.enum(ISSUE_CATEGORIES),
  explanation: z.string().min(1),
});

export const VocabularyUpgradeSchema = z.object({
  original: z.string().min(1),
  alternatives: z.array(z.string().min(1)).min(1),
  note: z.string().min(1),
});

export const ParagraphFeedbackSchema = z.object({
  paragraph: z.number().int().positive(),
  comment: z.string().min(1),
  rewrite: z.string().optional(),
});

export const GradeResultSchema = z.object({
  overallBand: BandHalfStepSchema,
  criteria: z.array(GradeCriterionSchema).length(4),
  wordCount: z.number().int().nonnegative(),
  lengthNote: z.string().optional(),
  /** Free-form examiner feedback written naturally by Gemini without a forced template. */
  geminiFeedback: z.string().optional(),
  issues: z.array(GradeIssueSchema).default([]),
  vocabularyUpgrades: z.array(VocabularyUpgradeSchema).default([]),
  paragraphFeedback: z.array(ParagraphFeedbackSchema).default([]),
  topPriorities: z.array(z.string().min(1)).max(5).default([]),
  bandUpSample: z.string().default(''),
});

export type GradeResult = {
  overallBand: number;
  criteria: {
    key: 'TA' | 'CC' | 'LR' | 'GRA';
    band: number;
    strengths: string[];
    weaknesses: string[];
    toReachTarget: string[];
  }[];
  wordCount: number;
  lengthNote?: string;
  geminiFeedback?: string;
  issues: {
    quote: string;
    suggestion: string;
    category: 'grammar' | 'vocabulary' | 'cohesion' | 'task' | 'spelling' | 'punctuation';
    explanation: string;
  }[];
  vocabularyUpgrades: {
    original: string;
    alternatives: string[];
    note: string;
  }[];
  paragraphFeedback: {
    paragraph: number;
    comment: string;
    rewrite?: string;
  }[];
  topPriorities: string[];
  bandUpSample: string;
};

export const CustomPromptImageSchema = z.object({
  base64: z.string().min(10).max(8_000_000),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
});

export type CustomPromptImage = z.infer<typeof CustomPromptImageSchema>;

export const GradeRequestSchema = z.object({
  task: z.enum(['task1', 'task2']),
  promptId: z.string().optional(),
  subtype: z.string().min(1),
  prompt: z.string().min(5),
  visualData: Task1VisualDataSchema.optional(),
  promptImage: CustomPromptImageSchema.optional(),
  hiddenExaminerNotes: z.array(z.string()).optional(),
  essay: z.string().min(1, 'Please write an essay before grading.'),
  targetBand: z
    .number()
    .min(6.0)
    .max(8.5)
    .refine((n) => Number.isInteger(n * 2), {
      message: 'targetBand must be between 6.0 and 8.5 in 0.5 steps.',
    }),
});

export type GradeRequest = z.infer<typeof GradeRequestSchema>;

/**
 * Official IELTS Writing overall band calculation:
 * Mean of the 4 criteria rounded to the nearest 0.5
 * (.25 rounds UP to .5; .75 rounds UP to the next whole band).
 */
export function calculateOverallBand(bands: [number, number, number, number]): number {
  const mean = (bands[0] + bands[1] + bands[2] + bands[3]) / 4;
  return Math.min(9, Math.max(0, Math.round(mean * 2 + Number.EPSILON) / 2));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function countParagraphs(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean).length;
}

/* ============================================================================
 * 4. STORAGE & MODULE COMPONENT CONTRACTS
 * ========================================================================== */

export type ActiveModuleId = 'task1' | 'task2';

export type SavedAttempt = {
  id: string;
  createdAt: string;
  task: ActiveModuleId;
  promptId: string;
  subtype: string;
  topicOrTypeLabel: string;
  prompt: string;
  essay: string;
  targetBand: number;
  durationSeconds?: number;
  result: GradeResult;
};

export type DraftRecord = {
  promptId: string;
  task: ActiveModuleId;
  essay: string;
  targetBand: TargetBand;
  updatedAt: string;
};

export type FeedbackPanelProps = {
  task: ActiveModuleId;
  essay: string;
  targetBand: number;
  durationSeconds?: number;
  result: GradeResult;
  onClose?: () => void;
  /**
   * When provided, the panel renders the post-grading "Revise to raise your band" studio.
   * Called with the revised essay and the (possibly raised) target band to re-grade.
   */
  onRegrade?: (revisedEssay: string, targetBand: number) => void;
  isRegrading?: boolean;
  regradeError?: string | null;
  /** Overall band of the previous attempt on the same prompt, used to show the band delta. */
  previousBand?: number | null;
};

/** Replaces the first exact occurrence of `quote` with `replacement`. Returns null if not found. */
export function applyQuoteFix(text: string, quote: string, replacement: string): string | null {
  if (!quote) return null;
  const at = text.indexOf(quote);
  if (at === -1) return null;
  return text.slice(0, at) + replacement + text.slice(at + quote.length);
}

/** Replaces the 1-based paragraph `paragraphNumber` (blank-line separated) with `rewrite`. */
export function replaceParagraph(text: string, paragraphNumber: number, rewrite: string): string {
  const paragraphs = text
    .trim()
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const idx = paragraphNumber - 1;
  if (idx < 0 || idx >= paragraphs.length) return text;
  paragraphs[idx] = rewrite.trim();
  return paragraphs.join('\n\n');
}

export type ModuleSharedProps = {
  completedPromptIds?: string[];
  onAttemptCompleted?: (attempt: SavedAttempt) => void;
  renderFeedback?: (props: FeedbackPanelProps) => ReactNode;
};

export type Task1ModuleProps = ModuleSharedProps & {
  onSwitchToOtherModule?: () => void;
};

export type Task2ModuleProps = ModuleSharedProps & {
  pinnedLabBrief?: PinnedLabBrief | null;
  onClearPinnedLabBrief?: () => void;
  onSwitchToOtherModule?: () => void;
};

export type ProgressHistoryProps = {
  attempts?: SavedAttempt[];
  refreshToken?: number;
  onSelectAttempt?: (attempt: SavedAttempt) => void;
};

/* ============================================================================
 * 5. CHANGE REQUEST 001: IDEA LAB CONTRACTS & ZOD SCHEMAS (SECTION 2.5)
 * ========================================================================== */

export const COLLOCATION_LEVELS = ['6.0', '6.5', '7.0', '7.5', '8.0+'] as const;
export type CollocationLevel = (typeof COLLOCATION_LEVELS)[number];

export const COLLOCATION_FUNCTIONS = [
  'cause',
  'effect',
  'opinion',
  'solution',
  'contrast',
  'emphasis',
  'example',
  'concession',
  'trend',
] as const;

export type CollocationFunction = (typeof COLLOCATION_FUNCTIONS)[number];

export const CollocationItemSchema = z.object({
  id: z.string().min(1),
  topic: z.enum(TASK2_TOPICS),
  subTheme: z.string().min(2),
  phrase: z.string().min(3),
  pattern: z.string().min(3),
  meaningEn: z.string().min(5),
  meaningVi: z.string().min(2).optional(),
  example: z.string().min(12),
  level: z.enum(COLLOCATION_LEVELS),
  functionTag: z.enum(COLLOCATION_FUNCTIONS).optional(),
  reviewed: z.boolean(),
});

export type CollocationItem = z.infer<typeof CollocationItemSchema>;

export const IDEA_SIDES = [
  'agree',
  'disagree',
  'advantage',
  'disadvantage',
  'cause',
  'effect',
  'solution',
  'counter-argument',
] as const;

export type IdeaSide = (typeof IDEA_SIDES)[number];

export const IdeaItemSchema = z.object({
  id: z.string().min(1),
  topic: z.enum(TASK2_TOPICS),
  side: z.enum(IDEA_SIDES),
  headline: z.string().min(10),
  explanation: z.string().min(15),
  exampleAngle: z.string().min(10),
  linkedCollocationIds: z.array(z.string().min(1)).min(3).max(5),
  questionTypes: z.array(z.enum(TASK2_QUESTION_TYPES)).min(1),
  reviewed: z.boolean(),
});

export type IdeaItem = z.infer<typeof IdeaItemSchema>;

export const TopicLanguageBankSchema = z.object({
  topic: z.enum(TASK2_TOPICS),
  subThemes: z.array(z.string().min(2)).min(4),
  collocations: z.array(CollocationItemSchema).min(10),
  ideas: z.array(IdeaItemSchema).min(6),
});

export type TopicLanguageBank = z.infer<typeof TopicLanguageBankSchema>;

export const PARAGRAPH_ROLES = [
  'introduction',
  'body_1',
  'body_2',
  'conclusion',
  'full_essay',
] as const;

export type ParagraphRole = (typeof PARAGRAPH_ROLES)[number];

export const OUTPUT_PARAGRAPH_ROLES = ['introduction', 'body_1', 'body_2', 'conclusion'] as const;

export type OutputParagraphRole = (typeof OUTPUT_PARAGRAPH_ROLES)[number];

export const PARAGRAPH_POSITIONS = ['agree', 'disagree', 'partly'] as const;
export type ParagraphPosition = (typeof PARAGRAPH_POSITIONS)[number];

export const PARAGRAPH_LENGTHS = ['compact', 'standard'] as const;
export type ParagraphLength = (typeof PARAGRAPH_LENGTHS)[number];

export const PARAGRAPH_PART_LABELS = [
  'Paraphrase',
  'Thesis',
  'Outline',
  'Topic sentence',
  'Explanation',
  'Example',
  'Link',
  'Restatement',
  'Summary',
] as const;

export type ParagraphPartLabel = (typeof PARAGRAPH_PART_LABELS)[number];

export const LAB_TARGET_BANDS = [6.5, 7.0, 7.5, 8.0, 8.5] as const;
export type LabTargetBand = (typeof LAB_TARGET_BANDS)[number];

export const LAB_REFERENCE_DISCLAIMER =
  'Reference only. Examiners penalise memorised answers, so rewrite it in your own words.' as const;

export const LabIdeaContextSchema = z.object({
  id: z.string().min(1),
  side: z.enum(IDEA_SIDES),
  headline: z.string().min(5),
  explanation: z.string().min(5),
  exampleAngle: z.string().min(5),
});

export const LabParagraphRequestSchema = z.object({
  topic: z.enum(TASK2_TOPICS),
  questionText: z.string().min(15),
  questionType: z.enum(TASK2_QUESTION_TYPES),
  position: z.enum(PARAGRAPH_POSITIONS).optional(),
  role: z.enum(PARAGRAPH_ROLES),
  selectedIdeaIds: z.array(z.string().min(1)).min(1).max(4),
  selectedIdeas: z.array(LabIdeaContextSchema).max(4).optional(),
  pinnedCollocationIds: z.array(z.string().min(1)).optional(),
  pinnedCollocationPhrases: z.array(z.string().min(2)).optional(),
  targetBand: z
    .number()
    .min(6.0)
    .max(9.0)
    .refine((n) => Number.isInteger(n * 2), {
      message: 'targetBand must be in 0.5 steps.',
    }),
  length: z.enum(PARAGRAPH_LENGTHS),
});

export type LabParagraphRequest = z.infer<typeof LabParagraphRequestSchema>;

export const LabStructurePartSchema = z.object({
  label: z.enum(PARAGRAPH_PART_LABELS),
  quote: z.string().min(1),
});

export type LabStructurePart = z.infer<typeof LabStructurePartSchema>;

export const LabGeneratedParagraphSchema = z.object({
  role: z.enum(OUTPUT_PARAGRAPH_ROLES),
  text: z.string().min(15),
  parts: z.array(LabStructurePartSchema).min(1),
});

export type LabGeneratedParagraph = z.infer<typeof LabGeneratedParagraphSchema>;

export const LabParagraphResultSchema = z.object({
  paragraphs: z.array(LabGeneratedParagraphSchema).min(1).max(4),
  collocationsUsed: z.array(z.string()),
  whyThisWorks: z.array(z.string().min(5)).min(2).max(3),
  makeItYourOwn: z.array(z.string().min(5)).min(1).max(4),
});

export type LabParagraphResult = z.infer<typeof LabParagraphResultSchema>;

export const LabMoreRequestSchema = z.object({
  kind: z.enum(['ideas', 'collocations']),
  topicId: z.enum(TASK2_TOPICS),
  subTheme: z.string().min(2).optional(),
  count: z.number().int().min(1).max(10).default(4),
});

export type LabMoreRequest = z.infer<typeof LabMoreRequestSchema>;

export const LabMoreResultSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('collocations'),
    items: z.array(CollocationItemSchema),
  }),
  z.object({
    kind: z.literal('ideas'),
    items: z.array(IdeaItemSchema),
  }),
]);

export type LabMoreResult = z.infer<typeof LabMoreResultSchema>;

export type PinnedLabBrief = {
  topic: Task2Topic;
  questionText: string;
  questionType: Task2QuestionType;
  matchedPromptId?: string;
  position?: ParagraphPosition;
  targetBand?: TargetBand;
  ideas: Pick<IdeaItem, 'id' | 'side' | 'headline' | 'explanation' | 'exampleAngle'>[];
  collocations: Pick<CollocationItem, 'id' | 'phrase' | 'pattern' | 'meaningEn'>[];
};

export type TaskItemStatus = 'new' | 'draft' | 'graded';
