import {
  TASK2_TOPICS,
  TopicLanguageBankSchema,
  type Task2Topic,
  type TopicLanguageBank,
} from '@/types/contracts';

import crimeRaw from './topics/crime-and-punishment.json';
import cultureRaw from './topics/culture-globalisation-and-tourism.json';
import educationRaw from './topics/education.json';
import environmentRaw from './topics/environment.json';
import familyRaw from './topics/family-and-children.json';
import governmentRaw from './topics/government-and-society.json';
import healthRaw from './topics/health-and-lifestyle.json';
import mediaRaw from './topics/media-and-advertising.json';
import technologyRaw from './topics/technology.json';
import workRaw from './topics/work-and-career.json';

export const TOPIC_SLUGS: Record<Task2Topic, string> = {
  Education: 'education',
  Technology: 'technology',
  Environment: 'environment',
  'Health and Lifestyle': 'health-and-lifestyle',
  'Work and Career': 'work-and-career',
  'Crime and Punishment': 'crime-and-punishment',
  'Government and Society': 'government-and-society',
  'Family and Children': 'family-and-children',
  'Media and Advertising': 'media-and-advertising',
  'Culture, Globalisation and Tourism': 'culture-globalisation-and-tourism',
};

export function getTopicSlug(topic: Task2Topic): string {
  return TOPIC_SLUGS[topic];
}

export function getTopicBySlug(slug: string): Task2Topic | undefined {
  const normalized = slug.trim().toLowerCase();
  return TASK2_TOPICS.find((topic) => TOPIC_SLUGS[topic] === normalized);
}

function parseTopicBank(raw: unknown): TopicLanguageBank {
  const bank = TopicLanguageBankSchema.parse(raw);
  const subThemeSet = new Set(bank.subThemes);
  const collocationIdSet = new Set<string>();

  for (const col of bank.collocations) {
    if (col.topic !== bank.topic) {
      throw new Error(
        `Collocation "${col.id}" has mismatched topic "${col.topic}" inside "${bank.topic}".`,
      );
    }
    if (!subThemeSet.has(col.subTheme)) {
      throw new Error(
        `Collocation "${col.id}" references unknown subTheme "${col.subTheme}" in "${bank.topic}".`,
      );
    }
    if (collocationIdSet.has(col.id)) {
      throw new Error(`Duplicate collocation id "${col.id}" in "${bank.topic}".`);
    }
    collocationIdSet.add(col.id);
  }

  const ideaIdSet = new Set<string>();
  for (const idea of bank.ideas) {
    if (idea.topic !== bank.topic) {
      throw new Error(
        `Idea "${idea.id}" has mismatched topic "${idea.topic}" inside "${bank.topic}".`,
      );
    }
    if (ideaIdSet.has(idea.id)) {
      throw new Error(`Duplicate idea id "${idea.id}" in "${bank.topic}".`);
    }
    ideaIdSet.add(idea.id);
    for (const linkedId of idea.linkedCollocationIds) {
      if (!collocationIdSet.has(linkedId)) {
        throw new Error(
          `Idea "${idea.id}" references missing collocation id "${linkedId}" in "${bank.topic}".`,
        );
      }
    }
  }

  return bank;
}

export const LANGUAGE_BANK: Record<Task2Topic, TopicLanguageBank> = {
  Education: parseTopicBank(educationRaw),
  Technology: parseTopicBank(technologyRaw),
  Environment: parseTopicBank(environmentRaw),
  'Health and Lifestyle': parseTopicBank(healthRaw),
  'Work and Career': parseTopicBank(workRaw),
  'Crime and Punishment': parseTopicBank(crimeRaw),
  'Government and Society': parseTopicBank(governmentRaw),
  'Family and Children': parseTopicBank(familyRaw),
  'Media and Advertising': parseTopicBank(mediaRaw),
  'Culture, Globalisation and Tourism': parseTopicBank(cultureRaw),
};

export const LANGUAGE_BANK_LIST: TopicLanguageBank[] = TASK2_TOPICS.map(
  (topic) => LANGUAGE_BANK[topic],
);

export function getTopicLanguageBank(topic: Task2Topic): TopicLanguageBank {
  return LANGUAGE_BANK[topic];
}
