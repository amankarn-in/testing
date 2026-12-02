export function readingMinutes(body = '') {
  const text = body
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*`|]/g, ' ');
  return Math.max(1, Math.ceil(text.trim().split(/\s+/).filter(Boolean).length / 200));
}

export function tagSlug(tag: string) {
  return tag.toLowerCase().trim().replace(/[/\s]+/g, '-');
}
