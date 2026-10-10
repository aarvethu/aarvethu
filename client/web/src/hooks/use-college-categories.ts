 // use-college-categories.ts — TanStack Query hook for the "Explore by Category"
 // tiles on the landing page. GET /api/colleges/categories — verified-college
 // counts grouped by institution type. Mirrors the backend catalog.CategoryCount.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';

 export interface CategoryCount {
   id?: string;      // category UUID (registration/editor pickers)
   category: string; // display NAME (backward-compatible with the pre-074 payload)
   slug?: string;    // stable taxonomy key (migration 074)
   icon?: string;    // server icon key into category-icons ICON_BY_KEY
   color?: string;   // optional #RRGGBB accent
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
