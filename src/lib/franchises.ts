/** The worlds "Cast me" scores against, eight characters each. */
export const CAST_FRANCHISES = [
  "Harry Potter",
  "The Lord of the Rings",
  "Star Wars",
  "Marvel Cinematic Universe",
  "Game of Thrones",
  "Pirates of the Caribbean",
  "Avatar: The Last Airbender",
  "Disney animated classics",
  "Pixar",
  "The Office (US)",
  "Friends",
  "Succession",
  "Breaking Bad",
  "Sherlock (BBC)",
  "The Hunger Games",
  "Pride and Prejudice",
] as const;

export const CAST_SIZE = 8;

/** The franchise key the cast is saved under in matches. */
export const CAST_KEY = "__cast__";

/** Quick picks under the franchise input. */
export const SUGGESTED_FRANCHISES = [
  "Silicon Valley",
  "Downton Abbey",
  "Gilmore Girls",
  "The West Wing",
  "Buffy the Vampire Slayer",
  "Ted Lasso",
  "Severance",
  "Bridgerton",
] as const;
