import { redirect } from 'next/navigation';

// /colleges is not a standalone directory; the directory lives at /search.
export default function CollegesIndexPage() {
  redirect('/search');
}
