'use client';

import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { Clock, ListVideo, Search, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { PageHeader } from '@/components/landing/page-header';
import {
  CME_TOPICS,
  countByTopic,
  getVideosForTopic,
  youtubeEmbedUrl,
  youtubeThumbUrl,
  type CmeVideo,
} from '@/content/cmes';

type SearchParams = {
  topic?: string;
  v?: string;
};

function matchesQuery(video: CmeVideo, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    video.title.toLowerCase().includes(q) ||
    video.channel.toLowerCase().includes(q) ||
    video.description.toLowerCase().includes(q)
  );
}

function topicLabel(topicId: string): string {
  return CME_TOPICS.find((t) => t.id === topicId)?.label ?? topicId;
}

export function CmesExperience({
  eyebrow,
  heading,
  intro,
  initialParams,
}: {
  eyebrow: string;
  heading: string;
  intro: string;
  initialParams: SearchParams;
}): React.ReactElement {
  const t = useTranslations('cmes');
  const router = useRouter();
  const urlParams = useSearchParams();

  const initialTopic = urlParams.get('topic') ?? initialParams.topic ?? 'all';
  const initialVideo = urlParams.get('v') ?? initialParams.v ?? null;

  const [topicId, setTopicId] = useState(initialTopic);
  const [selectedId, setSelectedId] = useState<string | null>(initialVideo);
  const [query, setQuery] = useState('');

  const syncUrl = useCallback(
    (nextTopic: string, nextVideoId: string | null) => {
      const params = new URLSearchParams();
      if (nextTopic && nextTopic !== 'all') params.set('topic', nextTopic);
      if (nextVideoId) params.set('v', nextVideoId);
      const qs = params.toString();
      router.replace(qs ? `/cmes?${qs}` : '/cmes', { scroll: false });
    },
    [router],
  );

  const topicVideos = useMemo(() => getVideosForTopic(topicId), [topicId]);
  const filteredVideos = useMemo(
    () => topicVideos.filter((v) => matchesQuery(v, query)),
    [topicVideos, query],
  );

  const activeVideo = useMemo(() => {
    if (selectedId) {
      const match = filteredVideos.find((v) => v.id === selectedId);
      if (match) return match;
    }
    return filteredVideos[0] ?? null;
  }, [filteredVideos, selectedId]);

  function selectTopic(id: string): void {
    const videos = getVideosForTopic(id).filter((v) => matchesQuery(v, query));
    const nextVideo = videos[0] ?? null;
    setTopicId(id);
    setSelectedId(nextVideo?.id ?? null);
    syncUrl(id, nextVideo?.id ?? null);
  }

  function selectVideo(id: string): void {
    setSelectedId(id);
    syncUrl(topicId, id);
  }

  const upNext = filteredVideos.filter((v) => v.id !== activeVideo?.id);

  return (
    <>
      <PageHeader eyebrow={eyebrow} heading={heading} intro={intro} headingTestId="cmes-heading" />

      <div className="dg-shell pb-8 pt-5 md:pb-10 md:pt-6">
        <div className="relative mb-4 max-w-xl">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-dg-text-muted"
            aria-hidden="true"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            data-testid="cme-search"
            className="w-full rounded-full border border-dg-border-subtle bg-dg-surface-raised py-2.5 pl-11 pr-4 text-sm text-dg-text shadow-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-dg-border-focus"
          />
        </div>

        <div className="landing-card overflow-hidden">
          <div className="grid lg:grid-cols-[14rem_1fr_16rem]">
            <aside
              aria-label={t('topicsLabel')}
              className="border-b border-dg-border-subtle p-4 lg:border-b-0 lg:border-r"
            >
              <p className="mb-3 hidden text-xs font-medium uppercase tracking-[0.16em] text-dg-text-muted lg:block">
                {t('topicsLabel')}
              </p>
              <div className="dg-scrollbar-hidden flex gap-2 overflow-x-auto pb-1 lg:max-h-[32rem] lg:flex-col lg:overflow-y-auto lg:pb-0">
                {CME_TOPICS.map((topic) => {
                  const Icon = topic.icon;
                  const active = topic.id === topicId;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => selectTopic(topic.id)}
                      data-testid={`cme-topic-${topic.id}`}
                      className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-left text-sm transition-colors lg:w-full lg:rounded-lg lg:px-3 lg:py-2.5 ${
                        active
                          ? 'bg-dg-saffron-600 text-white'
                          : 'bg-dg-surface-sunken text-dg-text hover:bg-dg-clay-100 lg:bg-transparent'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" strokeWidth={1.5} />
                      <span className="min-w-0 flex-1 truncate">{topic.label}</span>
                      <span
                        className={`text-xs tabular-nums ${active ? 'text-white/80' : 'text-dg-text-muted'}`}
                      >
                        {countByTopic(topic.id)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="border-b border-dg-border-subtle p-4 md:p-6 lg:border-b-0 lg:border-r">
              {activeVideo ? (
                <>
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-dg-ink-900">
                    <iframe
                      key={activeVideo.id}
                      title={activeVideo.title}
                      src={youtubeEmbedUrl(activeVideo.id)}
                      className="absolute inset-0 h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>

                  <div className="mt-4">
                    <span className="inline-flex rounded-full bg-dg-clay-100 px-3 py-1 text-xs font-medium text-dg-saffron-700">
                      {topicLabel(activeVideo.topic)}
                    </span>
                    <h2 className="font-display mt-3 text-xl leading-snug text-dg-ink-900 md:text-2xl">
                      {activeVideo.title}
                    </h2>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-dg-text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                        {activeVideo.channel}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-4 w-4" aria-hidden="true" strokeWidth={1.5} />
                        {activeVideo.duration}
                      </span>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-dg-text-muted">
                      {activeVideo.description}
                    </p>
                  </div>
                </>
              ) : (
                <p role="status" className="py-16 text-center text-dg-text-muted">
                  {t('empty')}
                </p>
              )}
            </div>

            <aside aria-label={t('upNext')} className="p-4 md:p-6">
              <p className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-dg-text">
                <ListVideo
                  className="h-4 w-4 text-dg-saffron-600"
                  aria-hidden="true"
                  strokeWidth={1.5}
                />
                {t('upNext')}
              </p>
              <ul className="dg-scrollbar-hidden flex max-h-[28rem] flex-col gap-3 overflow-y-auto">
                {upNext.map((video) => (
                  <li key={video.id}>
                    <button
                      type="button"
                      onClick={() => selectVideo(video.id)}
                      className="flex w-full gap-3 rounded-lg p-2 text-left transition-colors hover:bg-dg-surface-sunken"
                    >
                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-md bg-dg-ink-900">
                        <Image
                          src={youtubeThumbUrl(video.id)}
                          alt=""
                          fill
                          sizes="112px"
                          className="object-cover"
                          unoptimized
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-medium leading-snug text-dg-text">
                          {video.title}
                        </p>
                        <p className="mt-1 truncate text-xs text-dg-text-muted">{video.channel}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}
