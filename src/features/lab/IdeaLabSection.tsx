'use client';

import { useEffect, useMemo, useState } from 'react';
import { useReducedMotionPreference } from '@/components/ui/useReducedMotionPreference';
import { getTopicLanguageBank, getTopicSlug } from '@/data/lab';
import { getTask2PromptsByTopic } from '@/lib/prompts/catalog';
import { useStudioStore } from '@/store/studioStore';
import {
  LabMoreResultSchema,
  TARGET_BANDS,
  TASK2_QUESTION_TYPE_LABELS,
  TASK2_QUESTION_TYPES,
  TASK2_TOPICS,
  type CollocationItem,
  type IdeaItem,
  type LabParagraphResult,
  type ParagraphPosition,
  type TargetBand,
  type Task2QuestionType,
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

  const [selectedTopic, setSelectedTopic] = useState<Task2Topic>(TASK2_TOPICS[0]);
  const topicPrompts = useMemo(() => getTask2PromptsByTopic(selectedTopic), [selectedTopic]);

  const [useCustomQuestion, setUseCustomQuestion] = useState(false);
  const [selectedPromptId, setSelectedPromptId] = useState<string>(topicPrompts[0]?.id ?? '');
  const [customQuestionText, setCustomQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<Task2QuestionType>(
    topicPrompts[0]?.questionType ?? 'opinion',
  );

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

  const activePresetPrompt = useMemo(
    () => topicPrompts.find((p) => p.id === selectedPromptId) ?? topicPrompts[0]!,
    [selectedPromptId, topicPrompts],
  );

  const effectiveQuestionText = useCustomQuestion
    ? customQuestionText.trim() || activePresetPrompt.prompt
    : activePresetPrompt.prompt;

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
    const prompts = getTask2PromptsByTopic(topic);
    const first = prompts[0];
    if (first) {
      setSelectedPromptId(first.id);
      if (!useCustomQuestion) {
        setQuestionType(first.questionType);
      }
    }
  };

  const handleSelectPresetPrompt = (id: string) => {
    setUseCustomQuestion(false);
    setSelectedPromptId(id);
    const found = topicPrompts.find((p) => p.id === id);
    if (found) {
      setQuestionType(found.questionType);
    }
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
      questionText: effectiveQuestionText,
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
        questionText: effectiveQuestionText,
        questionType,
        matchedPromptId: useCustomQuestion ? undefined : activePresetPrompt.id,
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
            <p className="eyebrow-label">Page 02 · Pre-Writing Studio</p>
            <h2 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-[#0A0A0A] sm:text-4xl lg:text-[46px] lg:leading-[1.04]">
              Idea Lab
            </h2>
          </div>
          <p className="max-w-lg text-sm leading-relaxed text-[#0A0A0A]/70 md:text-[15px]">
            Master natural topic collocations, select defensible arguments, inspect IELTS paragraph
            architecture, then write your own essay in the Practice Book.
          </p>
        </div>

        {/* Topic & Question Selector Card */}
        <div className="space-y-5 rounded-[28px] border border-[#EEEEEE] bg-[#FAFAFA] p-5 sm:p-7">
          {/* 10 Topic Chips */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
              1 · Choose Topic
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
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
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-tight transition-colors ${
                      isSelected
                        ? 'bg-[#0A0A0A] text-white'
                        : 'border border-[#E6E6E6] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt Picker or Custom Question + Question Type Selector */}
          <div className="space-y-3 border-t border-[#E8E8E8] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#6B6B6B]">
                2 · Target Question &amp; Essay Structure
              </p>
              <button
                type="button"
                data-testid="lab-custom-question-toggle"
                onClick={() => setUseCustomQuestion((c) => !c)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  useCustomQuestion
                    ? 'bg-[#0A0A0A] text-white'
                    : 'border border-[#E6E6E6] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                }`}
              >
                {useCustomQuestion ? 'Using custom question' : 'Paste custom question'}
              </button>
            </div>

            {!useCustomQuestion ? (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {topicPrompts.map((p, idx) => {
                  const active = p.id === activePresetPrompt.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`lab-prompt-${idx + 1}`}
                      onClick={() => handleSelectPresetPrompt(p.id)}
                      className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                        active
                          ? 'border-[#0A0A0A] bg-white'
                          : 'border-[#E6E6E6] bg-white/70 hover:border-[#0A0A0A]'
                      }`}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#6B6B6B]">
                        Prompt {idx + 1} · {TASK2_QUESTION_TYPE_LABELS[p.questionType]}
                      </span>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#0A0A0A]">
                        {p.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                data-testid="lab-custom-question-input"
                value={customQuestionText}
                onChange={(e) => setCustomQuestionText(e.target.value)}
                rows={3}
                placeholder="Paste or type any IELTS Writing Task 2 prompt here..."
                className="w-full rounded-2xl border border-[#E6E6E6] bg-white p-3.5 text-sm text-[#0A0A0A] focus:border-[#0A0A0A] focus:outline-none"
              />
            )}

            {/* Editable Question Type */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[#6B6B6B]">Question type:</span>
              {TASK2_QUESTION_TYPES.map((qt) => (
                <button
                  key={qt}
                  type="button"
                  data-testid={`lab-qtype-${qt}`}
                  onClick={() => setQuestionType(qt)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    questionType === qt
                      ? 'bg-[#0A0A0A] text-white'
                      : 'border border-[#E6E6E6] bg-white text-[#6B6B6B] hover:text-[#0A0A0A]'
                  }`}
                >
                  {TASK2_QUESTION_TYPE_LABELS[qt]}
                </button>
              ))}
            </div>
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
              questionType={questionType}
              selectedIdeaIds={selectedIdeaIds}
              onToggleIdea={handleToggleIdea}
              onJumpToCollocation={handleJumpToCollocation}
              onGenerateMore={() => void handleGenerateMore('ideas')}
              isGeneratingMore={generatingKind === 'ideas'}
            />
          </div>

          <ParagraphBuilder
            topic={selectedTopic}
            questionText={effectiveQuestionText}
            questionType={questionType}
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
