interface Movie {
  id: number;
  title: string;
  adult: boolean;
  backdrop_path: string;
  genre_ids: number[];
  original_language: string;
  original_title: string;
  overview: string;
  popularity: number;
  poster_path: string;
  release_date: string;
  video: boolean;
  vote_average: number;
  vote_count: number;
}

interface TrendingMovie {
  searchTerm: string;
  movie_id: number;
  title: string;
  count: number;
  poster_url: string;
}

interface MovieDetails {
  adult: boolean;
  backdrop_path: string | null;
  belongs_to_collection: {
    id: number;
    name: string;
    poster_path: string;
    backdrop_path: string;
  } | null;
  budget: number;
  genres: {
    id: number;
    name: string;
  }[];
  homepage: string | null;
  id: number;
  imdb_id: string | null;
  original_language: string;
  original_title: string;
  overview: string | null;
  popularity: number;
  poster_path: string | null;
  production_companies: {
    id: number;
    logo_path: string | null;
    name: string;
    origin_country: string;
  }[];
  production_countries: {
    iso_3166_1: string;
    name: string;
  }[];
  release_date: string;
  revenue: number;
  runtime: number | null;
  spoken_languages: {
    english_name: string;
    iso_639_1: string;
    name: string;
  }[];
  status: string;
  tagline: string | null;
  title: string;
  video: boolean;
  vote_average: number;
  vote_count: number;
}

interface TrendingCardProps {
  movie: TrendingMovie;
  index: number;
}

export interface Link {
  id: string;
  url: string;
  title: string;
  description: string;
  creator?: string;
  category?: { id: string; name: string; icon: string };
  aiClassification?: {
    category: string;
    subcategory: string;
    platform: string;
  };
  // New AI categorization fields
  primary_category?: string;
  secondary_category?: string;
  domain?: string;
  isAnalyzing?: boolean;
  collection?: { id: string; name: string };
  tags?: string[];
  notes?: string;
  image?: string;
  favicon?: string;
  createdAt: string; // Required field for tracking creation date
  updatedAt?: string; // Optional field for tracking modification date
  isFavorite?: boolean;
  
  // Migration-related fields
  userId?: string; // Associate link with authenticated user
  migratedAt?: string; // Timestamp when link was migrated
  preMigrationId?: string; // Original ID before migration
}