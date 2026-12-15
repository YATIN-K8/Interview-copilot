import assert from "node:assert/strict";
const url = "http://127.0.0.1:4178";
const examples = [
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
async function run(id, language, code, submit = true) {
  const r = await fetch(url + "/run", {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: JSON.stringify({ code, id, language, submit }),
  });
  const a = await r.json();
  assert.ok(r.ok, JSON.stringify(a));
  console.log(
    id,
    language,
    a.filter((x) => x.correct).length + "/" + a.length,
    a.find((x) => !x.correct)?.status || "Accepted",
  );
  assert.ok(
    a.every(
      (x) => !x.hidden || !("actual" in x || "logs" in x || "error" in x),
    ),
  );
  return a;
}
for (let [i, lang] of ["python", "javascript"].entries())
  for (const [id, code] of examples[i].entries()) {
    const a = await run(id, lang, code);
    assert.ok(
      a.every((x) => x.correct),
      JSON.stringify(a.find((x) => !x.correct)),
    );
  }
assert.ok(
  (await run(0, "python", "def twoSum(a,b):return [0,1]")).some(
    (x) => x.hidden && !x.correct,
  ),
);
assert.ok(
  (await run(0, "python", "def twoSum(:", false)).every(
    (x) => !x.correct && x.error,
  ),
);
assert.ok(
  (await run(0, "javascript", "function twoSum(){while(true){}}", false)).every(
    (x) => x.status === "Time Limit Exceeded",
  ),
);
