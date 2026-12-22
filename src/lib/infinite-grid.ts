import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { GalleryInfo, GalleryListResponse } from "./types";

/**
 * Lists stay as the reader left them: a refetch on return would repeat every
 * loaded page through the 500ms request queue, and an evicted list loses the
 * reader's place. Half a day covers a long read without holding a session's
 * worth of searches.
 */
export const LIST_CACHE = { staleTime: Infinity, gcTime: 12 * 60 * 60 * 1000 };

/** For changes to what lists contain, since they do not refetch on their own. */
export function dropLists(client: QueryClient) {
  void client.resetQueries({ queryKey: ["gallery-list"] });
  void client.resetQueries({ queryKey: ["favorites"] });
}

/** Changes loaded lists where they stand, dropping the galleries `edit` turns to null. */
export async function editLists(client: QueryClient, edit: (gallery: GalleryInfo) => GalleryInfo | null) {
  // A next page on its way would bring the unedited rows back. The grid asks for it again.
  await client.cancelQueries({ queryKey: ["gallery-list"], predicate: ({ state }) => state.data !== undefined });
  client.setQueriesData<InfiniteData<GalleryListResponse>>({ queryKey: ["gallery-list"] }, (list) => list && {
    ...list,
    pages: list.pages.map((page) => ({ ...page, galleries: page.galleries.flatMap((gallery) => edit(gallery) ?? []) })),
  });
}

/** The parts of an infinite query the grid needs, named structurally so this
 *  does not depend on react-query's generics. */
interface InfiniteQueryLike {
  isLoading: boolean;
  error: unknown;
  isFetchNextPageError: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean | undefined;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
}

/**
 * The grid props that follow mechanically from an infinite query, so every
 * feed wires them the same way. Retry resumes the failed page rather than
 * refetching the whole list, which would throw away what is already loaded.
 */
export function infiniteGridProps(query: InfiniteQueryLike) {
  return {
    loading: query.isLoading,
    error: query.error,
    onRetry: () =>
      void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()),
    hasNextPage: query.hasNextPage ?? false,
    isFetchingNextPage: query.isFetchingNextPage,
    onLoadMore: () => void query.fetchNextPage(),
  };
}
