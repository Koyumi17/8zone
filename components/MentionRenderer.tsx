/**
 * Minimal MentionRenderer — renders text as-is to isolate the issue.
 */
export default function MentionRenderer({ text }: { text: string; userMap?: Map<string, string> }) {
  return <>{text}</>;
}
