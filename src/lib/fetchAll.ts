type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Supabase returns at most 1,000 rows per request: read page by page so counts stay right. Order the query on a unique key. */
export const fetchAll = async <T>(page: (from: number, to: number) => Page<unknown>, size = 1000, max = 50_000): Promise<T[]> => {
  const all: T[] = [];
  for (let from = 0; from < max; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    all.push(...((data ?? []) as T[]));
    if ((data?.length ?? 0) < size) break;
  }
  return all;
};
