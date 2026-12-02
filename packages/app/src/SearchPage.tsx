import { useLocation } from '@tanstack/react-router';
import { Search } from '@globalise/search';
import { SearchVibe } from '@globalise/search-vibe';

export function SearchPage() {
  const focusSearch = useLocation({ select: (location) => location.hash === 'archive-search' });
  return import.meta.env.VITE_SEARCH_VIBE === 'true'
    ? <SearchVibe autoFocus={focusSearch} />
    : <Search autoFocus={focusSearch} />;
}
