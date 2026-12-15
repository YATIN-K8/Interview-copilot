export const examples = [
  [
    "def twoSum(nums,target):\n    seen={}\n    for i,n in enumerate(nums):\n        if target-n in seen: return [i,seen[target-n]]\n        seen[n]=i",
    "def longestConsecutive(nums):\n    best=0\n    last=None\n    for n in sorted(set(nums)):\n        count=count+1 if last==n-1 else 1\n        last=n\n        best=max(best,count)\n    return best",
    "def subarraySum(nums,k):\n    a={0:1}\n    s=count=0\n    for n in nums:\n        s+=n\n        count+=a.get(s-k,0)\n        a[s]=a.get(s,0)+1\n    return count",
  ],
  [
    "function twoSum(nums,target){const seen=new Map();for(const [i,n] of nums.entries()){if(seen.has(target-n))return [i,seen.get(target-n)];seen.set(n,i)}}",
    "function longestConsecutive(nums){let a=new Set(nums),m=0;for(let n of a){if(!a.has(n-1)){let j=n;while(a.has(j))j++;m=Math.max(m,j-n)}}return m}",
    "function subarraySum(nums,k){let f={0:1},s=0,c=0;for(let n of nums){s+=n;c+=f[s-k]||0;f[s]=(f[s]||0)+1}return c}",
  ],
];
