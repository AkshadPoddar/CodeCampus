export const problemTopics = [
  ['arrays', 'Arrays'], ['strings', 'Strings'], ['hashing', 'Hashing'],
  ['mathematics', 'Mathematics'], ['sorting', 'Sorting'], ['binary-search', 'Binary Search'],
  ['two-pointers', 'Two Pointers'], ['sliding-window', 'Sliding Window'], ['prefix-sum', 'Prefix Sum'],
  ['linked-list', 'Linked List'], ['stack', 'Stack'], ['queue', 'Queue'], ['recursion', 'Recursion'],
  ['backtracking', 'Backtracking'], ['greedy', 'Greedy'], ['binary-tree', 'Binary Tree'],
  ['binary-search-tree', 'Binary Search Tree'], ['heap', 'Heap'], ['graph', 'Graph'],
  ['dynamic-programming', 'Dynamic Programming'], ['bit-manipulation', 'Bit Manipulation'],
  ['trie', 'Trie'], ['union-find', 'Union Find'], ['segment-tree', 'Segment Tree'],
].map(([id, label]) => ({ id, label }));

export const topicIds = problemTopics.map(({ id }) => id);
export const difficulties = ['easy', 'medium', 'hard'];
export const problemStatuses = ['draft', 'published', 'archived'];
export const testCaseVisibilities = ['sample', 'hidden'];
export const problemLimits = {
  title: 120,
  slug: 100,
  description: 6000,
  format: 1500,
  topics: 10,
  constraints: 12,
  hints: 8,
  listItem: 300,
  java: 5000,
  testCaseText: 6000,
  explanation: 1000,
  testCases: 100,
  testCaseOrder: 10000,
  time: [100, 10000],
  memory: [16, 1024],
  minimumSamples: 2,
  minimumHidden: 3,
};
