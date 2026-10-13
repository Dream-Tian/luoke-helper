import type { EggCounts } from './shiny-eggs';

export type BreedShinyFilters = {
  shinyOnly: boolean;
  missingShinyEggOnly: boolean;
};

export function toggleShinyOnly(filters: BreedShinyFilters, enabled: boolean): BreedShinyFilters {
  return { shinyOnly: enabled, missingShinyEggOnly: enabled && filters.missingShinyEggOnly };
}

export function toggleMissingShinyEggOnly(filters: BreedShinyFilters, enabled: boolean): BreedShinyFilters {
  return { shinyOnly: filters.shinyOnly || enabled, missingShinyEggOnly: enabled };
}

export function filterBreedMatches<T extends { id: string; hasShiningProbability: boolean }>(
  matches: T[],
  filters: BreedShinyFilters,
  counts: EggCounts,
): T[] {
  return matches.filter((item) => (!filters.shinyOnly || item.hasShiningProbability)
    && (!filters.missingShinyEggOnly || !(counts[item.id] > 0)));
}
