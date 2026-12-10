const directoryUrl = new URL('../data/indian-colleges.bin', import.meta.url);
const acronymStopWords = new Set(['of', 'and', 'the', 'for', 'in']);
let directoryRequest;

function normalize(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function indexCollegeDirectory(rows) {
  return rows.map(([code, name, district, state]) => {
    const location = [...new Set([district, state].filter(Boolean))].join(', ');
    const searchableName = normalize(name);
    const nameWords = searchableName.split(' ').filter((word) => !acronymStopWords.has(word));
    const acronym = nameWords.map((word) => word[0]).join('');
    const nameKey = nameWords.sort().join(' ');

    return { code, name, location, searchableName, nameKey, acronym, searchableLocation: normalize(location) };
  });
}

export function loadCollegeDirectory() {
  directoryRequest ??= fetch(directoryUrl).then(async (response) => {
    if (!response.ok || !response.body) throw new Error('College directory unavailable');
    const json = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
    return indexCollegeDirectory(await json.json());
  }).catch((error) => {
    directoryRequest = undefined;
    throw error;
  });

  return directoryRequest;
}

export function findColleges(directory, value, limit = 10) {
  const query = normalize(value);
  if (query.length < 2) return [];

  const queryCode = value.trim().toUpperCase();
  const words = query.split(' ');
  const queryKey = words.filter((word) => !acronymStopWords.has(word)).sort().join(' ');
  const matches = [[], [], [], [], []];

  for (const college of directory) {
    const { code, searchableName, nameKey, acronym, searchableLocation } = college;
    let rank;

    if (searchableName === query || code === queryCode) rank = 0;
    else if (searchableName.startsWith(query) || nameKey === queryKey || acronym === query) rank = 1;
    else if (searchableName.includes(query) || acronym.startsWith(query)) rank = 2;
    else if (words.every((word) => searchableName.includes(word))) rank = 3;
    else if (words.every((word) => searchableName.includes(word) || searchableLocation.includes(word)
      || (word.length >= 2 && acronym.startsWith(word)))) rank = 4;

    if (rank !== undefined && matches[rank].length < limit) matches[rank].push(college);
  }

  return matches.flat().slice(0, limit);
}
