import bank from "./bank.json" with { type: "json" };
export const problems = [
  {
    title: "Two Sum",
    level: "Easy",
    topic: "Hash maps",
    fn: "twoSum",
    params: "nums, target",
    description:
      "Given an array of integers nums and an integer target, return the indices of the two numbers that add up to the target.",
    detail:
      "Each input has exactly one solution. You cannot use the same element twice. Return the indices in either order.",
    constraints: [
      "2 ≤ nums.length ≤ 10⁴",
      "−10⁹ ≤ nums[i], target ≤ 10⁹",
      "Exactly one valid pair exists.",
    ],
    hint: "As you scan the array, remember the index of each number. Which value would complete the current pair?",
    examples: [
      [
        [[2, 7, 11, 15], 9],
        [0, 1],
        "The values at indices 0 and 1 add up to 9.",
      ],
      [[[3, 2, 4], 6], [1, 2], "The values 2 and 4 add up to 6."],
      [
        [[3, 3], 6],
        [0, 1],
        "Equal values are allowed when their indices differ.",
      ],
    ],
    hidden: [
      [
        [[-3, 4, 3, 90], 0],
        [0, 2],
      ],
      [
        [[0, 4, 3, 0], 0],
        [0, 3],
      ],
      [
        [[1, 2, 3, 4, 5], 9],
        [3, 4],
      ],
      [
        [[-1, -2, -3, -4, -5], -8],
        [2, 4],
      ],
      [
        [[1000000000, 0, -999999999], 1],
        [0, 2],
      ],
      [
        [[4, 7, 6, 3], 9],
        [2, 3],
      ],
      [
        [Array.from({ length: 10000 }, (_, i) => i), 19997],
        [9998, 9999],
      ],
    ],
  },
  {
    sourceId: "c6a68ee3fc9250e2328d632c18a06d940c3bf50d77c24e4c6d03955907421a5c",
    title: "Longest Consecutive Sequence",
    level: "Medium",
    topic: "Sets",
    fn: "longestConsecutive",
    params: "nums",
    description:
      "Given an unsorted integer array nums, return the length of its longest run of consecutive values.",
    detail:
      "The values can appear in any order. Duplicates do not extend a sequence. Aim for linear time.",
    constraints: ["0 ≤ nums.length ≤ 10⁴", "−10⁹ ≤ nums[i] ≤ 10⁹"],
    hint: "Store all numbers in a set. Begin counting a run only when its predecessor is missing.",
    examples: [
      [
        [[100, 4, 200, 1, 3, 2]],
        4,
        "The sequence 1, 2, 3, 4 contains four values.",
      ],
      [[[1, 2, 0, 1]], 3, "Count the repeated 1 only once."],
      [[[]], 0, "An empty array has no sequence."],
    ],
    hidden: [
      [[[-3, -2, -1, 0, 4]], 4],
      [[[9]], 1],
      [[[5, 5, 5]], 1],
      [[[1, 3, 5, 9, 8]], 2],
      [[Array.from({ length: 10000 }, (_, i) => 9999 - i)], 10000],
    ],
  },
  {
    title: "Subarray Sum Equals K",
    level: "Medium",
    topic: "Prefix sums",
    fn: "subarraySum",
    params: "nums, k",
    description:
      "Given an integer array nums and an integer k, count the contiguous subarrays whose sum equals k.",
    detail:
      "A subarray must contain at least one element. Overlapping subarrays count separately.",
    constraints: [
      "1 ≤ nums.length ≤ 10⁴",
      "−1000 ≤ nums[i] ≤ 1000",
      "−10⁷ ≤ k ≤ 10⁷",
    ],
    hint: "Track how often each prefix sum has appeared. What earlier sum would make the difference exactly k?",
    examples: [
      [
        [[1, 1, 1], 2],
        2,
        "The first two and the last two elements each sum to 2.",
      ],
      [[[1, 2, 3], 3], 2, "Both [1, 2] and [3] qualify."],
      [[[0, 0], 0], 3, "Count each zero and the pair."],
    ],
    hidden: [
      [[[-1, -1, 1], 0], 1],
      [[[1], 0], 0],
      [[[3, 4, 7, 2, -3, 1, 4, 2], 7], 4],
      [[[0, 0, 1], 1], 3],
      [[Array(10000).fill(0), 0], 50005000],
    ],
  },
  ...bank,
];
