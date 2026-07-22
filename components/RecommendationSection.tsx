'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import type { Profile } from '@/lib/database.types';
import ContentCard, { type CardItem } from './ContentCard';
import FadeContent from './animations/FadeContent';

function SectionHeading({ label, title }: { label: string; title: string }) {
  return (
    <div className="mb-10">
      <span className="font-[family-name:var(--font-heading)] text-[20px] font-medium tracking-[0.15em] uppercase" style={{ color: 'var(--color-accent)' }}>
        {label}
      </span>
      <Link href="/forum" className="group inline-block mt-2">
        <h2 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] transition-colors duration-200 group-hover:opacity-70" style={{ color: 'var(--color-ink)' }}>
          {title}
        </h2>
      </Link>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="rounded-xl p-8 animate-pulse h-full" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)' }}>
      <div className="h-3 w-16 rounded mb-5" style={{ background: 'var(--color-hairline)' }} />
      <div className="h-7 w-3/4 rounded mb-3" style={{ background: 'var(--color-hairline)' }} />
      <div className="space-y-2 mb-6">
        <div className="h-4 w-full rounded" style={{ background: 'var(--color-canvas)' }} />
        <div className="h-4 w-2/3 rounded" style={{ background: 'var(--color-canvas)' }} />
      </div>
      <div className="flex gap-4 pt-4" style={{ borderTop: '1px solid var(--color-hairline)' }}>
        <div className="h-3 w-16 rounded" style={{ background: 'var(--color-hairline)' }} />
        <div className="h-3 w-24 rounded" style={{ background: 'var(--color-hairline)' }} />
      </div>
    </div>
  );
}

export default function RecommendationSection() {
  const [recentItems, setRecentItems] = useState<CardItem[]>([]);
  const [hotItems, setHotItems] = useState<CardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [postsRes, downloadsRes] = await Promise.all([
          supabase.from('forum_posts').select('id, title, content, created_at, author_id, privacy_type').eq('status', 'approved').in('privacy_type', ['public', 'key_protected']).order('created_at', { ascending: false }).limit(6),
          supabase.from('downloads').select('id, file_name, file_url, created_at').order('created_at', { ascending: false }).limit(6),
        ]);
        const authorIds = [...new Set(postsRes.data?.map((p) => p.author_id) ?? [])];
        const postIds = postsRes.data?.map(p => p.id) ?? [];
        const downloadIds = downloadsRes.data?.map(d => d.id) ?? [];
        const [profilesRes, tagsRes, dlTagsRes] = await Promise.all([
          authorIds.length > 0 ? supabase.from('profiles').select('id, username').in('id', authorIds) : Promise.resolve({ data: [] }),
          postIds.length > 0 ? supabase.from('post_tags').select('post_id, tags!inner(id, name, is_admin_only)').in('post_id', postIds) : Promise.resolve({ data: [] }),
          downloadIds.length > 0 ? supabase.from('download_tags').select('download_id, tags!inner(id, name, is_admin_only)').in('download_id', downloadIds) : Promise.resolve({ data: [] }),
        ]);
        const usernameMap = new Map<string, string>();
        (profilesRes.data || []).forEach((p: any) => usernameMap.set(p.id, p.username));
        const tagMap = new Map<number, { id: number; name: string; is_admin_only: boolean }[]>();
        (tagsRes.data || []).forEach((r: any) => {
          if (!tagMap.has(r.post_id)) tagMap.set(r.post_id, []);
          tagMap.get(r.post_id)!.push(r.tags);
        });
        const dlTagMap = new Map<number, { id: number; name: string; is_admin_only: boolean }[]>();
        (dlTagsRes.data || []).forEach((r: any) => {
          if (!dlTagMap.has(r.download_id)) dlTagMap.set(r.download_id, []);
          dlTagMap.get(r.download_id)!.push(r.tags);
        });

        const recentPosts: CardItem[] = (postsRes.data ?? []).map((p) => ({ type: 'post' as const, id: p.id, title: p.title, content: p.content, created_at: p.created_at, author_id: p.author_id, author_username: usernameMap.get(p.author_id) ?? '未知用户', privacy_type: p.privacy_type, tags: tagMap.get(p.id) || [] }));
        const recentDownloads: CardItem[] = (downloadsRes.data ?? []).map((d) => ({ type: 'download' as const, id: d.id, file_name: d.file_name, file_url: d.file_url, created_at: d.created_at, tags: dlTagMap.get(d.id) || [] }));
        const merged = [...recentPosts, ...recentDownloads].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6);
        setRecentItems(merged);

        const { data: allPosts } = await supabase.from('forum_posts').select('id, title, content, created_at, author_id, privacy_type').eq('status', 'approved').in('privacy_type', ['public', 'key_protected']).order('created_at', { ascending: false }).limit(100);
        if (allPosts && allPosts.length > 0) {
          const postIds = allPosts.map((p) => p.id);
          const { data: allVotes } = await supabase.from('post_votes').select('post_id, vote_value').in('post_id', postIds);
          const scoreMap = new Map<number, number>();
          allVotes?.forEach((v) => { scoreMap.set(v.post_id, (scoreMap.get(v.post_id) ?? 0) + v.vote_value); });
          const hotAuthorIds = [...new Set(allPosts.map((p) => p.author_id))];
          const { data: hotProfiles } = hotAuthorIds.length > 0 ? await supabase.from('profiles').select('id, username').in('id', hotAuthorIds) : { data: [] };
          const hotUsernameMap = new Map<string, string>();
          hotProfiles?.forEach((p) => hotUsernameMap.set(p.id, p.username));
          const hotTagMap = new Map<number, { id: number; name: string; is_admin_only: boolean }[]>();
          const { data: hotTags } = await supabase.from('post_tags').select('post_id, tags!inner(id, name, is_admin_only)').in('post_id', postIds);
          (hotTags || []).forEach((r: any) => {
            if (!hotTagMap.has(r.post_id)) hotTagMap.set(r.post_id, []);
            hotTagMap.get(r.post_id)!.push(r.tags);
          });
          const hotPosts: CardItem[] = allPosts.map((p) => ({ type: 'post' as const, id: p.id, title: p.title, content: p.content, created_at: p.created_at, author_id: p.author_id, author_username: hotUsernameMap.get(p.author_id) ?? '未知用户', score: scoreMap.get(p.id) ?? 0, privacy_type: p.privacy_type, tags: hotTagMap.get(p.id) || [] })).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 3);
          setHotItems(hotPosts);
        }
      } catch (err) { console.error('推荐模块加载失败:', err); }
      finally { setLoading(false); }
    };
    fetchAll();
  }, [supabase]);

  return (
    <section className="py-24 sm:py-32" style={{ background: 'var(--color-surface)' }}>
      <div className="max-w-6xl mx-auto px-6">
        {/* 最新内容 */}
        <div className="mb-24">
          <SectionHeading label="Recent" title="最新内容" />
          <FadeContent>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : recentItems.length === 0 ? (
            <p className="text-center py-20" style={{ color: 'var(--color-muted)' }}>还没有内容，敬请期待</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {recentItems.map((item) => <ContentCard key={`${item.type}-${item.id}`} item={item} />)}
            </div>
          )}
          </FadeContent>
        </div>

        {/* 热门推荐 */}
        <div>
          <SectionHeading label="Popular" title="热门推荐" />
          <FadeContent delay={0.1}>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : hotItems.length === 0 ? (
            <p className="text-center py-20" style={{ color: 'var(--color-muted)' }}>还没有热门帖子</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {hotItems.map((item) => <ContentCard key={`hot-${item.id}`} item={item} />)}
            </div>
          )}
          </FadeContent>
        </div>
      </div>
    </section>
  );
}
