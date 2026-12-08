import { paginatedPath } from './i18n';

export const PAGE_SIZE = 10;

export interface Pager {
  pageNumber: number;
  url: string;
}

/** Hugo's `.Paginator` for a list page: the pagers and the current page number. */
export function paginator(listPath: string, pageNumber: number, itemCount: number) {
  const totalPages = Math.max(1, Math.ceil(itemCount / PAGE_SIZE));
  const pagers: Pager[] = Array.from({ length: totalPages }, (_, index) => ({ pageNumber: index + 1, url: paginatedPath(listPath, index + 1) }));
  return { pageNumber, totalPages, pagers };
}

export type Paginator = ReturnType<typeof paginator>;

export function pageSlice<T>(items: T[], pageNumber: number): T[] {
  return items.slice((pageNumber - 1) * PAGE_SIZE, pageNumber * PAGE_SIZE);
}
