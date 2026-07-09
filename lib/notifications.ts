export async function sendNotification(
  {
    recipient_id,
    sender_name,
    sender_avatar,
    type,
    title,
    content,
    link,
  }: {
    recipient_id: string;
    sender_name?: string;
    sender_avatar?: string | null;
    type: string;
    title: string;
    content: string;
    link?: string;
  },
  accessToken?: string,
) {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const body: Record<string, unknown> = { recipient_id, type, title, content, link };
    // sender_name 仅当明确传递时才覆盖（系统通知署名用）
    if (sender_name) {
      body['sender_name'] = sender_name;
    }

    await fetch('/api/notifications/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch (error) {
    console.error('发送通知失败:', error);
  }
}
