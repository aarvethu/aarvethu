 // use-college-categories.ts — TanStack Query hook for the "Explore by Category"
 // tiles on the landing page. GET /api/colleges/categories — verified-college
 // counts grouped by institution type. Mirrors the backend catalog.CategoryCount.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';

 export interface CategoryCount {
   category: string;
   count: number;
 }

 interface CategoriesResponse {
   categories: CategoryCount[];
 }

// useCollegeCategories fetches the institution-type buckets. Only categories
// present in verified data are returned (real counts — the tiles fill toward the
// image as data grows, doc §6.1c). Landing ISR passes initialData so the client
// does not re-fetch on mount.
export function useCollegeCategories(initialData?: CategoryCount[], staleTime?: number) {
  return useQuery<CategoryCount[]>({
    queryKey: ['college-categories'],
    queryFn: async () => {
      const res = await api<CategoriesResponse>('/colleges/categories');
      return res.categories;
    },
    initialData,
    staleTime,
  });
}
