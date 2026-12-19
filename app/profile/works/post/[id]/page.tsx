'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { fetchForViewer } from '@/lib/read-api-client';

type PostDetail = {
  id: number;
  title: string;
  content: string;
  created_at: string;
  privacy_type: string | null;
  author_id: string;
};

export default function PostWorksDetailPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [likes, setLikes] = useState(0);
  const [dislikes, setDislikes] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const contentRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!post || expanded) { setOverflows(false); return; }
    const el = contentRef.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > el.clientHeight);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [post, expanded]);

  useEffect(() => {
    let cancelled = false;
    const fetchPost = async () => {
      try {
        const res = await fetchForViewer(`/api/works/post/${encodeURIComponent(String(params.id))}`);
        if (!res.ok) {
          router.push('/profile/works');
          return;
        }
        const data = (await res.json()) as { post?: PostDetail; votes?: { vote_value: number }[] };
        if (!data.post) {
          router.push('/profile/works');
          return;
        }
        if (!cancelled) {
          setPost(data.post);
          const votes = data.votes || [];
          setLikes(votes.filter(v => v.vote_value === 1).length);
          setDislikes(votes.filter(v => v.vote_value === -1).length);
        }
      } catch (error) {
        console.error('作品加载失败:', error);
        if (!cancelled) router.push('/profile/works');
      }
    };
    fetchPost();
    return () => { cancelled = true; };
  }, [params.id, supabase, router]);

  if (!post) return null;

  const total = likes + dislikes;
  const avgScore = total ? ((likes - dislikes) / total).toFixed(1) : '0';

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[28px] sm:text-[36px] font-bold tracking-[-0.02em] leading-[1.15] mb-2" style={{ color: 'var(--color-ink)' }}>
        {post.title}
      </h1>
      <p className="text-[20px] mb-8" style={{ color: 'var(--color-muted)' }}>
        {new Date(post.created_at).toLocaleString('zh-CN')} · {post.privacy_type === 'public' || !post.privacy_type ? '公开' : post.privacy_type === 'self_only' ? '私有' : post.privacy_type === 'key_protected' ? '密钥' : '受限'}
      </p>

      <div className="rounded-xl p-6 mb-8" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <h2 className="font-[family-name:var(--font-heading)] text-[20px] font-medium mb-3" style={{ color: 'var(--color-ink)' }}>内容</h2>
        <div>
          <p ref={contentRef} className={`font-[family-name:var(--font-body)] text-[20px] leading-relaxed whitespace-pre-wrap break-words mb-1 ${expanded ? '' : 'line-clamp-5'}`} style={{ color: 'var(--color-body)' }}>{post.content}</p>
          {overflows && (
            <button onClick={() => setExpanded(!expanded)} className="text-[20px] font-medium transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-accent)' }}>
              {expanded ? '收起' : '展开全文'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="rounded-xl p-6 text-center" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <div className="font-[family-name:var(--font-heading)] text-[36px] font-normal" style={{ color: 'var(--color-accent)' }}>{likes}</div>
          <div className="text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>好评</div>
        </div>
        <div className="rounded-xl p-6 text-center" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
          <div className="font-[family-name:var(--font-heading)] text-[36px] font-normal" style={{ color: 'var(--color-error)' }}>{dislikes}</div>
          <div className="text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>差评</div>
        </div>
      </div>
      <div className="rounded-xl p-6 text-center" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
        <div className="font-[family-name:var(--font-heading)] text-[36px] font-normal" style={{ color: 'var(--color-ink)' }}>{avgScore}</div>
        <div className="text-[20px] mt-1" style={{ color: 'var(--color-muted)' }}>平均分数 (好评 - 差评) / 总数</div>
      </div>
    </div>
  );
}
