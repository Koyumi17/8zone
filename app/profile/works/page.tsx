'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { useVerifySecurity } from '@/lib/useVerifySecurity';
import { useAuth } from '@/lib/AuthContext';
import { fetchForViewer } from '@/lib/read-api-client';

type PostItem = {
  id: number;
  title: string;
  content: string;
  created_at: string;
  privacy_type: string | null;
  author_id: string;
};

type DownloadItem = {
  id: number;
  file_name: string;
  file_url: string;
  created_at: string;
  privacy_type: string | null;
  uploaded_by: string;
};

type Tab = 'posts' | 'downloads';

export default function WorksPage() {
  const router = useRouter();
  const supabase = createClient();
  const { user, loading: authLoading } = useAuth();
  const { verifySecurityAction } = useVerifySecurity();
  const [tab, setTab] = useState<Tab>('posts');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      if (authLoading) return;
      if (!user) { router.push('/auth'); return; }
      try {
        const res = await fetchForViewer('/api/me/works');
        if (res.status === 401) { router.push('/auth'); return; }
        if (!res.ok) throw new Error(`我的作品接口返回 ${res.status}`);
        const data = (await res.json()) as { posts?: PostItem[]; downloads?: DownloadItem[] };
        if (!cancelled) {
          setPosts(data.posts || []);
          setDownloads(data.downloads || []);
        }
      } catch (error) {
        console.error('我的作品加载失败:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user?.id) return;

    const postsChannel = supabase
      .channel('works-posts-delete')
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'forum_posts', filter: `author_id=eq.${user?.id}` },
        (payload) => { setPosts((prev) => prev.filter((p) => p.id !== payload.old.id)); })
      .subscribe();

    const downloadsChannel = supabase
      .channel('works-downloads-delete')
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'downloads', filter: `uploaded_by=eq.${user?.id}` },
        (payload) => { setDownloads((prev) => prev.filter((d) => d.id !== payload.old.id)); })
      .subscribe();

    return () => {
      supabase.removeChannel(postsChannel);
      supabase.removeChannel(downloadsChannel);
    };
  }, [supabase, user?.id]);

  const handleDeletePost = async (postId: number) => {
    if (!user?.id) return;
    const ok = await verifySecurityAction(user?.id);
    if (!ok) return;
    const { data, error } = await supabase.from('forum_posts').delete().eq('id', postId).select();
    if (error) { alert('删除失败：' + error.message); }
    else if (!data || data.length === 0) { alert('删除失败：没有权限或帖子不存在'); }
    else { setPosts((prev) => prev.filter((p) => p.id !== postId)); }
    setMenuOpenId(null);
  };

  const handleDeleteDownload = async (downloadId: number, fileUrl: string) => {
    if (!user?.id) return;
    const ok = await verifySecurityAction(user?.id);
    if (!ok) return;
    const urlParts = fileUrl.split('/public/downloads/');
    if (urlParts.length === 2) {
      const filePath = `public/${urlParts[1]}`;
      await supabase.storage.from('downloads').remove([filePath]);
    }
    const { data, error } = await supabase.from('downloads').delete().eq('id', downloadId).select();
    if (error) { alert('删除失败：' + error.message); }
    else if (!data || data.length === 0) { alert('删除失败：没有权限或文件不存在'); }
    else { setDownloads((prev) => prev.filter((d) => d.id !== downloadId)); }
    setMenuOpenId(null);
  };

  const handleToggleVisibility = async (postId: number, currentPrivacy: string | null) => {
    const newPrivacy = currentPrivacy === 'public' ? 'self_only' : 'public';
    const { error } = await supabase
      .from('forum_posts')
      .update({ privacy_type: newPrivacy })
      .eq('id', postId);
    if (!error) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, privacy_type: newPrivacy } : p)));
    }
    setMenuOpenId(null);
  };

  if (loading) return <p className="text-center py-8" style={{ color: 'var(--color-muted)' }}>加载中...</p>;

  const currentItems = tab === 'posts' ? posts : downloads;

  return (
    <div className="page-shell">
      <button onClick={() => router.back()} className="font-[family-name:var(--font-heading)] text-[20px] inline-block mb-8 transition-colors duration-200 hover:opacity-70" style={{ color: 'var(--color-muted)' }}>返回</button>
      <h1 className="font-[family-name:var(--font-heading)] text-[36px] sm:text-[48px] font-normal tracking-[-0.02em] leading-[1.1] mb-2" style={{ color: 'var(--color-ink)' }}>
        作品管理
      </h1>
      <p className="font-[family-name:var(--font-body)] text-[20px] mb-10" style={{ color: 'var(--color-muted)' }}>
        管理你的论坛帖子和上传资源
      </p>

      {/* 标签切换 */}
      <div className="flex gap-6 mb-8" style={{ borderBottom: '1px solid var(--color-hairline)' }}>
        <button
          onClick={() => setTab('posts')}
          className="pb-3 text-[20px] font-medium transition-colors duration-200"
          style={tab === 'posts' ? { color: 'var(--color-accent)', borderBottom: '2px solid var(--color-accent)' } : { color: 'var(--color-muted)' }}
        >
          论坛帖子 ({posts.length})
        </button>
        <button
          onClick={() => setTab('downloads')}
          className="pb-3 text-[20px] font-medium transition-colors duration-200"
          style={tab === 'downloads' ? { color: 'var(--color-accent)', borderBottom: '2px solid var(--color-accent)' } : { color: 'var(--color-muted)' }}
        >
          上传资源 ({downloads.length})
        </button>
      </div>

      {currentItems.length === 0 ? (
        <p className="text-center py-16 text-[20px]" style={{ color: 'var(--color-muted)' }}>暂无作品</p>
      ) : (
        <div className="space-y-3">
          {currentItems.map((item: any) => (
            <div key={item.id} className="rounded-xl p-5 flex justify-between items-start" style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)' }}>
              <Link
                href={tab === 'posts' ? `/profile/works/post/${item.id}` : `/profile/works/download/${item.id}`}
                className="flex-1 min-w-0"
              >
                <h2 className="font-[family-name:var(--font-heading)] text-[24px] font-bold tracking-[-0.01em] leading-[1.25] mb-1 truncate" style={{ color: 'var(--color-ink)' }}>
                  {tab === 'posts' ? item.title : item.file_name}
                </h2>
                <p className="text-[20px] leading-relaxed mb-3 line-clamp-1 break-all" style={{ color: 'var(--color-body)' }}>
                  {tab === 'posts'
                    ? (item.content?.slice(0, 80) || '') + (item.content?.length > 80 ? '…' : '')
                    : item.file_url}
                </p>
                <div className="text-[20px]" style={{ color: 'var(--color-muted)' }}>
                  <span>{new Date(item.created_at).toLocaleDateString('zh-CN')}</span>
                  {tab === 'posts' && (
                    <span className="ml-2 inline-block px-2 py-0.5 rounded-full text-[20px] font-medium" style={{ background: 'var(--color-surface)', color: 'var(--color-muted)' }}>
                      {item.privacy_type === 'public' || !item.privacy_type ? '公开' : item.privacy_type === 'self_only' ? '私有' : item.privacy_type === 'key_protected' ? '密钥' : '受限'}
                    </span>
                  )}
                </div>
              </Link>

              {/* 操作菜单 */}
              <div className="relative ml-4 flex-shrink-0">
                <button
                  onClick={() => setMenuOpenId(menuOpenId === item.id ? null : item.id)}
                  className="px-2 py-1 rounded text-[20px] font-medium transition-colors duration-200 hover:opacity-70"
                  style={{ color: 'var(--color-muted)' }}
                >
                  ···
                </button>
                {menuOpenId === item.id && (
                  <div className="absolute right-0 mt-1 w-28 rounded-lg shadow-lg border py-1 z-10" style={{ background: 'var(--color-canvas)', borderColor: 'var(--color-hairline)' }}>
                    <button
                      onClick={() => {
                        if (tab === 'posts') handleDeletePost(item.id);
                        else handleDeleteDownload(item.id, item.file_url);
                      }}
                      className="block w-full text-left px-3 py-1.5 text-[20px] font-medium transition-colors duration-200 hover:opacity-70"
                      style={{ color: 'var(--color-error)' }}
                    >
                      删除
                    </button>
                    {tab === 'posts' && (
                      <>
                        <button
                          onClick={() => handleToggleVisibility(item.id, item.privacy_type)}
                          className="block w-full text-left px-3 py-1.5 text-[20px] font-medium transition-colors duration-200 hover:opacity-70"
                          style={{ color: 'var(--color-body)' }}
                        >
                          {item.privacy_type === 'public' || !item.privacy_type ? '设为私有' : '设为公开'}
                        </button>
                        <button
                          onClick={() => router.push(`/forum/edit/${item.id}`)}
                          className="block w-full text-left px-3 py-1.5 text-[20px] font-medium transition-colors duration-200 hover:opacity-70"
                          style={{ color: 'var(--color-body)' }}
                        >
                          编辑
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
