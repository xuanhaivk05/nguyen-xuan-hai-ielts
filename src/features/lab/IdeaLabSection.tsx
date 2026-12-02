'use client';

import { useEffect, useMemo, useState } from 'react';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { getTopicLanguageBank, getTopicSlug } from '@/data/lab';
import { UI_COPY } from '@/lib/i18n/uiCopy';
import { getTask2PromptsByTopic } from '@/lib/prompts/catalog';
import { useStudioStore } from '@/store/studioStore';
import {
  LabMoreResultSchema,
  TARGET_BANDS,
  TASK2_TOPICS,
  type CollocationItem,
  type IdeaItem,
  type LabParagraphResult,
  type ParagraphPosition,
  type TargetBand,
  type Task2Topic,
} from '@/types/contracts';
import { CollocationDeck } from './CollocationDeck';
import { IdeaDeck } from './IdeaDeck';
import { ParagraphBuilder } from './ParagraphBuilder';
import {
  LAB_HIDDEN_COLLOCATIONS_KEY,
  LAB_SAVED_COLLOCATIONS_KEY,
  appendExtraCollocations,
  appendExtraIdeas,
  readExtraCollocations,
  readExtraIdeas,
  readSelectedIdeasMap,
  readStringList,
  saveLabParagraph,
  writeSelectedIdeasForTopic,
  writeStringList,
} from './labStorage';

export function IdeaLabSection() {
  const prefersReducedMotion = useReducedMotionPreference();
  const openTask2FromLab = useStudioStore((s) => s.openTask2FromLab);
  const uiLocale = useStudioStore((s) => s.uiLocale);
  const t = UI_COPY[uiLocale];

  const [selectedTopic, setSelectedTopic] = useState<Task2Topic>(TASK2_TOPICS[0]);
  const topicPrompts = useMemo(() => getTask2PromptsByTopic(selectedTopic), [selectedTopic]);
  const defaultPrompt = topicPrompts[0]!;

  const [activeSubTheme, setActiveSubTheme] = useState<string>('all');
  const [savedCollocationIds, setSavedCollocationIds] = useState<string[]>([]);
  const [hiddenCollocationIds, setHiddenCollocationIds] = useState<string[]>([]);
  const [pinnedCollocationIds, setPinnedCollocationIds] = useState<string[]>([]);
  const [selectedIdeasByTopic, setSelectedIdeasByTopic] = useState<
    Partial<Record<Task2Topic, string[]>>
  >({});
  const [extraCollocations, setExtraCollocations] = useState<CollocationItem[]>([]);
  const [extraIdeas, setExtraIdeas] = useState<IdeaItem[]>([]);
  const [highlightedCollocationId, setHighlightedCollocationId] = useState<string | null>(null);
  const [generatingKind, setGeneratingKind] = useState<'collocations' | 'ideas' | null>(null);

  useEffect(() => {
    setSavedCollocationIds(readStringList(LAB_SAVED_COLLOCATIONS_KEY));
    setHiddenCollocationIds(readStringList(LAB_HIDDEN_COLLOCATIONS_KEY));
    setSelectedIdeasByTopic(readSelectedIdeasMap());
    setExtraCollocations(readExtraCollocations());
    setExtraIdeas(readExtraIdeas());
  }, []);

  const bank = useMemo(() => getTopicLanguageBank(selectedTopic), [selectedTopic]);

  const mergedCollocations = useMemo(() => {
    const extras = extraCollocations.filter(
      (c) =>
        c.topic === selectedTopic &&
        !bank.collocations.some((b) => b.phrase.toLowerCase() === c.phrase.toLowerCase()),
    );
    return [...bank.collocations, ...extras];
  }, [bank.collocations, extraCollocations, selectedTopic]);

  const mergedIdeas = useMemo(() => {
    const extras = extraIdeas.filter(
      (i) =>
        i.topic === selectedTopic &&
        !bank.ideas.some((b) => b.headline.toLowerCase() === i.headline.toLowerCase()),
    );
    return [...bank.ideas, ...extras];
  }, [bank.ideas, extraIdeas, selectedTopic]);

  const collocationsById = useMemo(() => {
    const map = new Map<string, CollocationItem>();
    for (const c of mergedCollocations) {
      map.set(c.id, c);
    }
    return map;
  }, [mergedCollocations]);

  const selectedIdeaIds = selectedIdeasByTopic[selectedTopic] ?? [];
  const selectedIdeas = useMemo(
    () =>
      selectedIdeaIds
        .map((id) => mergedIdeas.find((i) => i.id === id))
        .filter((item): item is IdeaItem => Boolean(item)),
    [mergedIdeas, selectedIdeaIds],
  );

  const pinnedCollocations = useMemo(
    () =>
      pinnedCollocationIds
        .map((id) => collocationsById.get(id))
        .filter((item): item is CollocationItem => Boolean(item)),
    [collocationsById, pinnedCollocationIds],
  );

  const handleSelectTopic = (topic: Task2Topic) => {
    setSelectedTopic(topic);
    setActiveSubTheme('all');
  };

  const handleToggleSaveCollocation = (id: string) => {
    setSavedCollocationIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeStringList(LAB_SAVED_COLLOCATIONS_KEY, next);
      return next;
    });
  };

  const handleTogglePinCollocation = (id: string) => {
    setPinnedCollocationIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleReportUnnatural = (id: string) => {
    setHiddenCollocationIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      writeStringList(LAB_HIDDEN_COLLOCATIONS_KEY, next);
      return next;
    });
  };

  const handleToggleIdea = (id: string) => {
    const current = selectedIdeasByTopic[selectedTopic] ?? [];
    const next = current.includes(id)
      ? current.filter((x) => x !== id)
      : current.length < 4
        ? [...current, id]
        : current;
    setSelectedIdeasByTopic((prev) => ({ ...prev, [selectedTopic]: next }));
    writeSelectedIdeasForTopic(selectedTopic, next);
  };

  const handleJumpToCollocation = (collocationId: string) => {
    setActiveSubTheme('all');
    setHighlightedCollocationId(collocationId);
    window.setTimeout(() => {
      const el = document.getElementById(`collocation-card-${collocationId}`);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedCollocationId((prev) => (prev === collocationId ? null : prev));
    }, 2400);
  };

  const handleGenerateMore = async (kind: 'collocations' | 'ideas', subTheme?: string) => {
    if (generatingKind) return;
    setGeneratingKind(kind);
    try {
      const res = await fetch('/api/lab/more', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          topicId: selectedTopic,
          ...(subTheme ? { subTheme } : {}),
          count: 4,
        }),
      });
      if (!res.ok) return;
      const body: unknown = await res.json().catch(() => null);
      const parsed = LabMoreResultSchema.safeParse(body);
      if (!parsed.success) return;

      if (parsed.data.kind === 'collocations') {
        const normalized = parsed.data.items.map((item) => ({
          ...item,
          subTheme: bank.subThemes.includes(item.subTheme)
            ? item.subTheme
            : (subTheme ?? bank.subThemes[0]!),
          reviewed: false,
        }));
        setExtraCollocations(appendExtraCollocations(normalized));
      } else {
        const validColIds = mergedCollocations.slice(0, 3).map((c) => c.id);
        const normalized = parsed.data.items.map((item) => ({
          ...item,
          linkedCollocationIds:
            item.linkedCollocationIds.filter((id) => collocationsById.has(id)).length >= 3
              ? item.linkedCollocationIds.filter((id) => collocationsById.has(id)).slice(0, 5)
              : validColIds,
          reviewed: false,
        }));
        setExtraIdeas(appendExtraIdeas(normalized));
      }
    } finally {
      setGeneratingKind(null);
    }
  };

  const handleSaveParagraphResult = (result: LabParagraphResult, targetBand: number) => {
    saveLabParagraph({
      id: `lab-para-${Date.now()}`,
      createdAt: new Date().toISOString(),
      topic: selectedTopic,
      questionText: defaultPrompt.prompt,
      targetBand,
      result,
    });
  };

  const handleWriteOwnVersion = (position: ParagraphPosition, rawBand: number) => {
    const safeBand: TargetBand = (TARGET_BANDS as readonly number[]).includes(rawBand)
      ? (rawBand as TargetBand)
      : 7.5;

    openTask2FromLab(
      {
        topic: selectedTopic,
        questionText: defaultPrompt.prompt,
        questionType: defaultPrompt.questionType,
        matchedPromptId: defaultPrompt.id,
        position,
        targetBand: safeBand,
        ideas: selectedIdeas.map((i) => ({
          id: i.id,
          side: i.side,
          headline: i.headline,
          explanation: i.explanation,
          exampleAngle: i.exampleAngle,
        })),
        collocations: pinnedCollocations.map((c) => ({
          id: c.id,
          phrase: c.phrase,
          pattern: c.pattern,
          meaningEn: c.meaningEn,
        })),
      },
      prefersReducedMotion,
    );
  };

  return (
    <section
      id="lab"
      data-testid="idea-lab"
      aria-label="IELTS Writing Idea Lab"
      className="border-t border-[#EEEEEE] bg-[#FFFFFF] px-4 py-10 sm:px-7 md:px-10 md:py-16"
    >
      <div className="mx-auto max-w-[1440px] space-y-8">
        {/* Section Header */}
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow-label">{t.lab.eyebrow}</p>
            <h2 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl lg:text-[46px] lg:leading-[1.04]">
              Idea Lab
            </h2>
          </div>
          <p className="max-w-lg text-sm leading-relaxed text-[#0A0A0A]/70 md:text-[15px]">
            {t.lab.subtitle}
          </p>
        </div>

        {/* Prominent CHOOSE TOPIC Showcase Card (Simplified & Bold) */}
        <div
          data-testid="lab-choose-topic"
          data-tour="lab-choose-topic"
          className="rounded-[28px] border border-[#E5E5E5] bg-[#FAFAFA] p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xl font-extrabold tracking-[-0.02em] text-[#0A0A0A] uppercase sm:text-2xl lg:text-[28px]">
              {t.lab.chooseTopic}
            </h3>
            <span className="text-xs font-medium text-[#6B6B6B] sm:text-sm">
              {t.lab.chooseTopicHint}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {TASK2_TOPICS.map((topic) => {
              const isSelected = topic === selectedTopic;
              const slug = getTopicSlug(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  data-testid={`lab-topic-${slug}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectTopic(topic)}
                  className={`cursor-pointer rounded-full px-4 py-2 text-xs font-bold tracking-tight transition-all sm:px-5 sm:py-2.5 sm:text-sm ${
                    isSelected
                      ? 'bg-[#0A0A0A] text-white shadow-[0_4px_14px_rgba(10,10,10,0.16)]'
                      : 'border border-[#E2E2E2] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Lab Workspace: Left (Collocation Deck + Idea Cards) | Right (Sticky Paragraph Builder) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.85fr)] lg:items-start">
          <div className="space-y-10">
            <CollocationDeck
              subThemes={bank.subThemes}
              collocations={mergedCollocations}
              savedIds={savedCollocationIds}
              pinnedIds={pinnedCollocationIds}
              hiddenIds={hiddenCollocationIds}
              highlightedCollocationId={highlightedCollocationId}
              activeSubTheme={activeSubTheme}
              onSubThemeChange={setActiveSubTheme}
              onToggleSave={handleToggleSaveCollocation}
              onTogglePin={handleTogglePinCollocation}
              onReportUnnatural={handleReportUnnatural}
              onGenerateMore={(st) => void handleGenerateMore('collocations', st)}
              isGeneratingMore={generatingKind === 'collocations'}
            />

            <IdeaDeck
              ideas={mergedIdeas}
              collocationsById={collocationsById}
              questionType={defaultPrompt.questionType}
              selectedIdeaIds={selectedIdeaIds}
              onToggleIdea={handleToggleIdea}
              onJumpToCollocation={handleJumpToCollocation}
              onGenerateMore={() => void handleGenerateMore('ideas')}
              isGeneratingMore={generatingKind === 'ideas'}
            />
          </div>

          <ParagraphBuilder
            topic={selectedTopic}
            questionText={defaultPrompt.prompt}
            questionType={defaultPrompt.questionType}
            selectedIdeas={selectedIdeas}
            pinnedCollocations={pinnedCollocations}
            allTopicCollocationPhrases={mergedCollocations.map((c) => c.phrase)}
            onUnpinIdea={handleToggleIdea}
            onUnpinCollocation={handleTogglePinCollocation}
            onSaveResult={handleSaveParagraphResult}
            onWriteOwnVersion={handleWriteOwnVersion}
          />
        </div>
      </div>
    </section>
  );
}
