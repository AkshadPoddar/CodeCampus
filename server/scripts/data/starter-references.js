const sum = (values) => values.reduce((total, value) => total + value, 0);
const yesNo = (predicate) => predicate ? 'YES' : 'NO';

function maxSubarray(values) {
  let ending = values[0];
  let best = ending;
  for (const value of values.slice(1)) {
    ending = Math.max(value, ending + value);
    best = Math.max(best, ending);
  }
  return best;
}

function countTargetSpans(values, target) {
  const seen = new Map([[0, 1]]);
  let prefix = 0;
  let count = 0;
  for (const value of values) {
    prefix += value;
    count += seen.get(prefix - target) ?? 0;
    seen.set(prefix, (seen.get(prefix) ?? 0) + 1);
  }
  return count;
}

function minimumShipment(values, target) {
  let total = 0;
  let left = 0;
  let best = Infinity;
  for (let right = 0; right < values.length; right += 1) {
    total += values[right];
    while (total >= target) {
      best = Math.min(best, right - left + 1);
      total -= values[left++];
    }
  }
  return Number.isFinite(best) ? best : 0;
}

function mergeBookings(bookings) {
  const merged = [];
  for (const [start, end] of bookings.toSorted((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return [merged.length, ...merged.map((pair) => pair.join(' '))].join('\n');
}

function nextGreater(values) {
  const next = values.map(() => -1);
  const pending = [];
  for (const [index, value] of values.entries()) {
    while (pending.length && values[pending.at(-1)] < value) next[pending.pop()] = index;
    pending.push(index);
  }
  return next;
}

function islands(cells) {
  const grid = cells.map((row) => [...row]);
  let count = 0;
  for (const [r, row] of grid.entries()) {
    for (const [c, cell] of row.entries()) {
      if (cell !== 1) continue;
      const pending = [[r, c]];
      grid[r][c] = 0;
      count += 1;
      while (pending.length) {
        const [y, x] = pending.pop();
        for (const [nextY, nextX] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) {
          if (grid[nextY]?.[nextX] !== 1) continue;
          grid[nextY][nextX] = 0;
          pending.push([nextY, nextX]);
        }
      }
    }
  }
  return count;
}

function minimumCoins(values, target) {
  const best = Array(target + 1).fill(Infinity);
  best[0] = 0;
  for (let subtotal = 1; subtotal <= target; subtotal += 1) {
    for (const coin of values) {
      if (coin <= subtotal) best[subtotal] = Math.min(best[subtotal], best[subtotal - coin] + 1);
    }
  }
  return Number.isFinite(best[target]) ? best[target] : -1;
}

function longestDistinct(text) {
  const latestIndex = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < text.length; right += 1) {
    left = Math.max(left, (latestIndex.get(text[right]) ?? -1) + 1);
    latestIndex.set(text[right], right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}

function longestConsecutive(values) {
  const remaining = new Set(values);
  let best = 0;
  for (const value of remaining) {
    if (remaining.has(value - 1)) continue;
    let next = value + 1;
    while (remaining.has(next)) next += 1;
    best = Math.max(best, next - value);
  }
  return best;
}

function minimumCover(log, checklist) {
  const needed = new Map();
  for (const letter of checklist) needed.set(letter, (needed.get(letter) ?? 0) + 1);
  let remaining = checklist.length;
  let left = 0;
  let start = 0;
  let best = Infinity;
  for (let right = 0; right < log.length; right += 1) {
    const added = log[right];
    if (needed.has(added)) {
      if (needed.get(added) > 0) remaining -= 1;
      needed.set(added, needed.get(added) - 1);
    }
    while (remaining === 0) {
      if (right - left + 1 < best) {
        best = right - left + 1;
        start = left;
      }
      const removed = log[left++];
      if (needed.has(removed)) {
        needed.set(removed, needed.get(removed) + 1);
        if (needed.get(removed) > 0) remaining += 1;
      }
    }
  }
  return best === Infinity ? 'NONE' : log.slice(start, start + best);
}

function largestRectangle(values) {
  const stack = [];
  let best = 0;
  for (let index = 0; index <= values.length; index += 1) {
    const height = values[index] ?? 0;
    while (stack.length && values[stack.at(-1)] > height) {
      const popped = stack.pop();
      best = Math.max(best, values[popped] * (index - (stack.at(-1) ?? -1) - 1));
    }
    stack.push(index);
  }
  return best;
}

function minimumLargestPartition(values, shifts) {
  let low = values.reduce((largest, value) => Math.max(largest, value), 0);
  let high = sum(values);
  function requiredShifts(limit) {
    let groups = 1;
    let load = 0;
    for (const value of values) {
      if (load + value > limit) {
        groups += 1;
        load = 0;
      }
      load += value;
    }
    return groups;
  }
  while (low < high) {
    const mid = low + Math.floor((high - low) / 2);
    if (requiredShifts(mid) <= shifts) high = mid;
    else low = mid + 1;
  }
  return low;
}

export const references = new Map(Object.entries({
  'sum-of-two-integers': ({ a, b }) => a + b,
  'largest-array-element': ({ values }) => Math.max(...values),
  'smallest-array-element': ({ values }) => Math.min(...values),
  'reverse-an-array': ({ values }) => values.toReversed(),
  'check-palindrome-string': ({ text }) => yesNo(text === [...text].reverse().join('')),
  'count-character-occurrences': ({ text, letter }) => text.split(letter).length - 1,
  'sum-of-array-elements': ({ values }) => sum(values),
  'find-missing-number': ({ n, values }) => (n * (n + 1)) / 2 - sum(values),
  'count-even-and-odd-elements': ({ values }) => {
    const even = values.filter((value) => value % 2 === 0).length;
    return [even, values.length - even];
  },
  'check-prime-number': ({ n }) => {
    if (n < 2) return 'NO';
    for (let divisor = 2; divisor * divisor <= n; divisor += 1) {
      if (n % divisor === 0) return 'NO';
    }
    return 'YES';
  },
  'binary-search-target': ({ values, target }) => values.indexOf(target),
  'move-zeroes-to-end': ({ values }) => [...values.filter((v) => v !== 0), ...values.filter((v) => v === 0)],
  'remove-consecutive-duplicates': ({ values }) => values.filter((value, index) => value !== values[index - 1]),
  'valid-anagram': ({ first, second }) => yesNo([...first].sort().join('') === [...second].sort().join('')),
  'running-sum-of-an-array': ({ values }) => {
    let balance = 0;
    return values.map((value) => balance += value);
  },
  'pair-with-target-sum': ({ values, target }) => {
    const seen = new Set();
    for (const value of values) {
      if (seen.has(target - value)) return 'YES';
      seen.add(value);
    }
    return 'NO';
  },
  'maximum-subarray-sum': ({ values }) => maxSubarray(values),
  'longest-substring-without-repetition': ({ text }) => longestDistinct(text),
  'longest-consecutive-sequence': ({ values }) => longestConsecutive(values),
  'subarray-sum-equals-target': ({ values, target }) => countTargetSpans(values, target),
  'product-of-array-except-self': ({ values }) => values.map((_, excluded) =>
    values.reduce((product, value, index) => index === excluded ? product : product * BigInt(value), 1n)),
  'merge-overlapping-intervals': ({ bookings }) => mergeBookings(bookings),
  'next-greater-element': ({ values }) => nextGreater(values),
  'minimum-size-subarray-sum': ({ values, target }) => minimumShipment(values, target),
  'search-in-rotated-sorted-array': ({ values, target }) => values.indexOf(target),
  'count-islands-in-a-grid': ({ cells }) => islands(cells),
  'minimum-coins-for-target': ({ values, target }) => minimumCoins(values, target),
  'minimum-covering-substring': ({ log, checklist }) => minimumCover(log, checklist),
  'largest-rectangle-in-a-histogram': ({ values }) => largestRectangle(values),
  'minimum-partition-maximum-sum': ({ values, target }) => minimumLargestPartition(values, target),
}));

export const additionalInputChecks = new Map(Object.entries({
  'find-missing-number': ({ n, values }) => new Set(values).size === n && values.every((value) => value <= n),
  'binary-search-target': ({ values }) => values.every((value, index) => index === 0 || value >= values[index - 1]),
  'merge-overlapping-intervals': ({ bookings }) => bookings.every(([start, end]) => start <= end),
  'search-in-rotated-sorted-array': ({ values }) => values.length === 1 || (new Set(values).size === values.length &&
    values.filter((value, index) => value > values[(index + 1) % values.length]).length === 1),
  'minimum-partition-maximum-sum': ({ n, target }) => target <= n,
}));

export function crossCheckReferences() {
  let seed = 209385;
  function random(max) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * max);
  }
  function brutePartition(values, groups) {
    if (groups === 1) return sum(values);
    return Math.min(...Array.from({ length: values.length - groups + 1 }, (_, split) =>
      Math.max(sum(values.slice(0, split + 1)), brutePartition(values.slice(split + 1), groups - 1))));
  }
  for (let iteration = 0; iteration < 250; iteration += 1) {
    const values = Array.from({ length: random(8) + 1 }, () => random(9));
    const target = random(16);
    const groups = random(values.length) + 1;
    const signedValues = values.map((value) => value - 4);
    const spans = values.flatMap((_, start) => values.slice(start).map((_, end) => values.slice(start, start + end + 1)));
    const signedSpans = signedValues.flatMap((_, start) =>
      signedValues.slice(start).map((_, end) => signedValues.slice(start, start + end + 1)));
    const rectangles = spans.map((span) => span.length * Math.min(...span));
    const log = values.map((value) => 'abc'[value % 3]).join('');
    const checklist = Array.from({ length: random(4) + 1 }, () => 'abc'[random(3)]).join('');
    const covers = spans.map((span) => span.map((value) => 'abc'[value % 3]).join('')).filter((span) =>
      [...checklist].every((letter) => span.split(letter).length >= checklist.split(letter).length));
    const expectedCover = covers.toSorted((a, b) => a.length - b.length)[0] ?? 'NONE';
    if (minimumLargestPartition(values, groups) !== brutePartition(values, groups) ||
        largestRectangle(values) !== Math.max(...rectangles) ||
        countTargetSpans(signedValues, target - 8) !== signedSpans.filter((span) => sum(span) === target - 8).length ||
        minimumCover(log, checklist) !== expectedCover) {
      throw new Error(`Reference cross-check failed at iteration ${iteration + 1}`);
    }
  }
  return 1000;
}
