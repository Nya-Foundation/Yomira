import { InfiniteQueryObserver, QueryClient } from "@tanstack/react-query";
import { expect, test } from "bun:test";
import { editLists } from "../src/lib/infinite-grid";

test("an edit survives the next page that was loading when it was made", async () => {
  const client = new QueryClient();
  const page = (gid: number) => ({ galleries: [{ gid, uploader: gid % 2 ? "blocked" : "kept" }] });
  let deliver = () => {};
  const list = new InfiniteQueryObserver<any>(client, {
    queryKey: ["gallery-list", "home"],
    queryFn: ({ pageParam }) =>
      pageParam === 0 ? page(1) : new Promise((resolve) => { deliver = () => resolve(page(2)); }),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => pages.length,
  });
  const stop = list.subscribe(() => {});
  await list.refetch();
  const next = list.fetchNextPage();
  await Promise.resolve();

  await editLists(client, (gallery) => (gallery.uploader === "blocked" ? null : gallery));
  deliver();
  await next;
  const rows = () => list.getCurrentResult().data.pages.flatMap((loaded: any) => loaded.galleries.map((g: any) => g.gid));
  expect(rows()).toEqual([]);

  const again = list.fetchNextPage();
  await Promise.resolve();
  deliver();
  await again;
  expect(rows()).toEqual([2]);
  stop();
});
