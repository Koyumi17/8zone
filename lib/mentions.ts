/**
 * @mention utilities — parse, extract, and render @username mentions.
 * Format: plain text with @username embedded inline.
 */

const MENTION_REGEX = /@([\w一-鿿㐀-䶿]{1,30})/gu;

/** Extract unique usernames from text (without the @ prefix) */
export function extractMentions(text: string): string[] {
  const names = new Set<string>();
  let match: RegExpExecArray | null;
  const regex = new RegExp(MENTION_REGEX.source, 'gu');
  while ((match = regex.exec(text)) !== null) {
    names.add(match[1]);
  }
  return [...names];
}

/**
 * Given a list of {username, id} pairs and text, resolve @username → user ID.
 * Returns deduplicated recipient IDs (excluding the author).
 */
export function resolveMentionIds(
  text: string,
  users: { username: string; id: string }[],
  excludeId?: string,
): string[] {
  const mentioned = extractMentions(text);
  const userMap = new Map(users.map(u => [u.username, u.id]));
  const ids = new Set<string>();
  for (const name of mentioned) {
    const id = userMap.get(name);
    if (id && id !== excludeId) ids.add(id);
  }
  return [...ids];
}

/**
 * Search profiles for @mention autocomplete.
 * Returns up to `limit` matches whose username contains `query`.
 */
export function searchMentions(
  query: string,
  users: { username: string; id: string; student_id?: string | null }[],
  limit = 5,
) {
  if (!query.trim()) return [];
  const q = query.toLowerCase();
  return users
    .filter(u => u.username.toLowerCase().includes(q))
    .slice(0, limit);
}
