// Hugo's publication rules, shared by the routes and the build integrations.

// BUILD_FUTURE=true publishes future-dated entries, like `hugo -F`, to preview a post before its date.
const buildFuture = process.env.BUILD_FUTURE === 'true';

// Hugo publishes an entry at its `publishDate`, falling back to its `date`.
export function published(data) {
  if (data.draft === true) {
    return false;
  }
  const publishAt = data.publishDate ?? data.date;
  return buildFuture || !(publishAt && new Date(publishAt) > new Date());
}

export function rendered(data) {
  const render = data.build?.render;
  return published(data) && render !== false && render !== 'never';
}

// A page without a URL of its own (`render: false`) can still be listed on its parent page.
export function listed(data) {
  return published(data) && data.build?.list !== 'never';
}
