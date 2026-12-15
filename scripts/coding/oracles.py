"""Small-input reference solutions for cross-checking the reviewed answer keys."""
import math, re, json
from collections import Counter, defaultdict, OrderedDict, deque
from itertools import combinations as pairs, permutations as perms, product, groupby

def pairValues(a,t):
    return next(sorted(p) for p in pairs(a,2) if sum(p)==t)

def anagrams(a,b):
    return Counter(a.lower().replace(' ',''))==Counter(b.lower().replace(' ',''))

def compact(a):
    a[:]=dict.fromkeys(a)
    return len(a)

def balanced(s):
    while any(k in s for k in ('()','{}','[]')):
        s=s.replace('()','').replace('{}','').replace('[]','')
    return not s

def firstUnique(s):
    return next((i for i,c in enumerate(s) if s.count(c)==1),-1)

def reverseList(a):
    return a[::-1]

def mergeArrays(a,b):
    return sorted(a+b)

def treeDepth(a):
    return max(((i+1).bit_length() for i,x in enumerate(a) if x is not None),default=0)

def binarySearch(a,t):
    return a.index(t) if t in a else -1

def groupAnagrams(words):
    d=defaultdict(list)
    for w in words:d[tuple(sorted(w))].append(w)
    return list(d.values())

def lengthGroups(words):
    return {str(k):[w for w in words if len(w)==k] for k in set(map(len,words))}

def departments(rows):
    groups=defaultdict(list)
    for n,d,s in rows: groups[d].append((n,s))
    return [{d:max(g,key=lambda x:x[1])[0] for d,g in groups.items()},
            {d:sum(x[1] for x in g)/len(g) for d,g in groups.items()},
            sorted(n for n,d,s in rows if s>80000)]

def notifications(rows):
    return [c.upper()+':'+m if c.lower() in ('sms','email','push') else None for c,m in rows]

def groupBy(rows,key):
    out=defaultdict(list)
    for row in rows:out[row[key]].append(row)
    return out

def storage(ops):
    data,out={},[]
    for op,k,*args in ops:
        if op=='set':data[k]=json.dumps(args[0])
        if op=='raw':data[k]=args[0]
        if op=='remove':data.pop(k,None)
        if op=='get':
            try:out.append(json.loads(data[k]))
            except (ValueError,KeyError):out.append(args[0])
    return out

def calculatorOracle(tests):
    def run(op,x,y=None):
        if op=='prime':return x>1 and all(x%i for i in range(2,x))
        if op=='add':return x+y
        return int(x/y) if y else 'ArithmeticException'
    return [run(*t) for t in tests]

def todoOracle(actions):
    a,n={},0
    for op,x in actions:
        if op=='add':
            n+=1
            a[n]=[n,x,False]
        elif op=='remove':a.pop(x,None)
        elif x in a:a[x][2]=not a[x][2]
    return list(a.values())

def validBST(a):
    def visit(i):
        if i>=len(a) or a[i] is None:return []
        return visit(2*i+1)+[a[i]]+visit(2*i+2)
    return visit(0)==sorted(set(visit(0)))

def calculate(s):
    terms=[]
    for op,v in re.findall(r'([+\-*/])(\d+)','+'+s.replace(' ','')):
        v=int(v)
        if op=='*':terms[-1]*=v
        elif op=='/':terms[-1]=int(terms[-1]/v)
        else:terms.append(v if op=='+' else -v)
    return sum(terms)

def lru(k,ops):
    a,out=OrderedDict(),[]
    for op,key,*v in ops:
        if op=='get':out.append(a.get(key,-1))
        else:a[key]=v[0]
        if key in a:a.move_to_end(key)
        if len(a)>k:a.popitem(last=False)
    return out

def productExceptSelf(a):
    return [math.prod(a[:i]+a[i+1:]) for i in range(len(a))]

def topCities(records,year):
    d=Counter()
    for c,y,v in records:
        if y==year and v>0:d[c]+=v
    return sorted(d,key=lambda c:(-d[c],c))[:3]

def singleton(mode,events):
    return [int(mode=='eager' or 'get' in events[:i]) for i in range(len(events)+1)]

def payments(ops):
    p,out=None,[]
    for op,x in ops:
        if op=='use':p=x
        else:out.append([p,x] if p in ('card','paypal','crypto') and x>0 else None)
    return out

def priceEvents(a,t):
    return [[v for v,_ in groupby(a)],[y for x,y in zip(a,a[1:]) if (x<t)!=(y<t)]]

def searchEvents(a):
    out,cache=[],{}
    for i,(t,k,d,r) in enumerate(a):
        end=t+300+(0 if k in cache else d)
        if len(k)<2 or i+1<len(a) and end>a[i+1][0]:continue
        if r is not None:cache.setdefault(k,r)
        out.append([end,cache.get(k,[])])
    return out

def cart(a,ops):
    for op,key in ops:
        for row in a:
            if row[0]==key:row[2]=0 if op=='remove' else row[2]+(1 if op=='+' else -1)
        a=[r for r in a if r[2]>0]
    return [a,sum(p*q for _,p,q in a)]

def intercept(token,a):
    t,delays=0,[]
    for i,(status,ms) in enumerate(a):
        t+=ms
        if status//100!=5 or i==2 or i+1==len(a):break
        delays.append(1000*(i+1))
    return ['Bearer '+token if token else None,t+sum(delays)>200,delays,status==401]

def schemaTransform(s,op,keys):
    if op in ('pick','omit'):return {k:v for k,v in s.items() if (k in keys)==(op=='pick')}
    for v in s.values():
        v['optional' if op=='partial' else 'readonly']=True
        if op=='deepReadonly' and 'fields' in v:schemaTransform(v['fields'],op,[])
    return s

def orderTrace(v,p,s):
    return ['validate']+(['charge']+(['save','email' if s else 'refund'] if p else []) if v else [])

def userView(status,rows,q):
    if status!='ready':return 'spinner' if status=='loading' else 'error'
    return [r for r in rows if q.lower() in r[0].lower()]

def snapshots(events):
    a,f,n,out={},'all',0,[]
    for op,x in events:
        if op=='filter':f=x
        if op=='add':
            n+=1
            a[n]=False
        if op=='remove':a.pop(x,None)
        if op=='toggle' and x in a:a[x]=not a[x]
        out.append([k for k,v in a.items() if f=='all' or (f=='done')==v])
    return out

def longestUnique(s):
    return max([0]+[j-i for i,j in pairs(range(len(s)+1),2) if len(set(s[i:j]))==j-i])

def treeCodec(mode,v):
    return json.dumps(v,separators=(',',':')) if mode=='encode' else json.loads(v)

def queueTrace(cap,ops):
    q,out=deque(),[]
    for op,*v in ops:
        if op=='size':out.append(len(q))
        elif op=='take':out.append(q.popleft() if q else 'blocked')
        elif len(q)==cap:out.append('blocked')
        else:
            q.append(v[0])
            out.append(True)
    return out

def register(d,e,s,m):
    out=[]
    for k,v in zip(['check','encode','save','welcome'],[not d,e,s,m]):
        out.append(k)
        if not v:return out+['error']
    return out

def rateLimit(mode,k,w,times):
    used,out,tokens,last=[],[],k,0
    for t in times:
        tokens=min(k,tokens+(t-last)*k/w)
        last=t
        ok=tokens>=1 if mode=='bucket' else sum((x>t-w if mode=='sliding' else x//w==t//w) for x in used)<k
        if ok:
            used.append(t)
            tokens-=1
        out.append(ok)
    return out

def transactions(ops):
    d,h,out={},[],[]
    for op,*a in ops:
        if op=='begin':h.append(d.copy())
        if op=='rollback':d=h.pop()
        if op=='commit':h.pop()
        if op=='get':out.append(d.get(a[0]))
        if op=='set':d[a[0]]=a[1]
        if op=='delete':d.pop(a[0],None)
    return out

def validation(values,rules,taken):
    out=[]
    for k,p,*a in rules:
        v=values.get(k,'')
        if p=='required' and v or p=='minLength' and len(v)>=a[0] or p=='equals' and v==values.get(a[0],'') or p=='available' and v not in taken:continue
        out.append(k+':'+p)
    return out

def pipeline(rows,ops):
    out=[[],[],[]]
    for x in rows:
        y=x
        for op,v in ops:
            if op=='filter' and y<v:break
            if op=='multiply':y*=v
            if op=='add':y+=v
            if op=='validate' and y>v:
                out[2].append(x)
                break
        else:out[y%2].append(y)
    return out

def signs(a):
    return dict(positive=sum(x>0 for x in a),negative=sum(x<0 for x in a),zero=a.count(0))

def rotation(a,b):
    return len(a)==len(b) and a in b+b

def compress(s):
    encoded=''.join(c+str(len(list(g))) for c,g in groupby(s))
    return encoded if len(encoded)<len(s) else s

def hashTable(ops):
    d,out={},[]
    for op,k,*v in ops:
        if op=='set':d[k]=v[0]
        if op=='delete':d.pop(k,None)
        if op=='get':out.append(d.get(k))
    return out

def distinctList(a):
    return list(dict.fromkeys(a))

def kthLast(a,k):
    return a[-k] if 0<k<=len(a) else None

def partition(a,k):
    return sorted(a,key=lambda n:n>=k)

def addDigits(a,b):
    def num(x):return sum(n*10**i for i,n in enumerate(x))
    return list(map(int,str(num(a)+num(b))[::-1]))

def cycleEntry(a):
    i,seen=0,set()
    while 0<=i<len(a):
        if i in seen:return i
        seen.add(i)
        i=a[i]

def listPalindrome(a):
    return a==a[::-1]

def minStack(ops):
    a,out=[],[]
    for op,*v in ops:
        if op=='push':a.extend(v)
        else:out.append((a.pop() if op=='pop' else min(a)) if a else None)
    return out

def queue(ops):
    a,out=deque(),[]
    for op,*v in ops:
        if op=='push':a.extend(v)
        else:out.append((a.popleft() if op=='pop' else a[0]) if a else None)
    return out

def sortStack(a):
    return sorted(a,reverse=True)

def levels(a):
    return [[x for x in a[2**j-1:2**(j+1)-1] if x is not None] for j in range(len(a).bit_length())]

def heightBalanced(a):
    def h(i):
        if i>=len(a) or a[i] is None:return 0
        return 1+max(h(2*i+1),h(2*i+2))
    return all(abs(h(i*2+1)-h(i*2+2))<=1 for i in range(len(a)))

def successor(a,k):
    return min((v for v in a if v is not None and v>k),default=None) if k in a else None

def secondLargest(a):
    b=sorted(v for v in a if v is not None)
    return b[-2] if len(b)>1 else None

def ancestor(a,x,y):
    i,j=a.index(x),a.index(y)
    while i!=j:
        if i>j:i=(i-1)//2
        else:j=(j-1)//2
    return a[i]

def invert(a):
    b=[]
    for j in range(len(a).bit_length()):
        row=a[2**j-1:2**(j+1)-1]
        b.extend(([None]*(2**j-len(row)))+row[::-1])
    while b and b[-1] is None:b.pop()
    return b

def minHeap(ops):
    import heapq
    a,out=[],[]
    for op,*v in ops:
        if op=='push':heapq.heappush(a,v[0])
        else:out.append((heapq.heappop(a) if op=='pop' else a[0]) if a else None)
    return out

def trie(ops):
    words,out=set(),[]
    for op,k in ops:
        if op=='insert':words.add(k)
        else:out.append(k in words if op=='find' else any(w.startswith(k) for w in words))
    return out

def dfs(g,start):
    seen,stack=[],[start]
    while stack:
        i=stack.pop()
        if i not in seen:
            seen.append(i)
            stack.extend(g[i][::-1])
    return seen

def buildOrder(n,edges):
    order=[]
    while len(order)<n:
        for v in range(n):
            if v not in order and all(x in order for x,y in edges if y==v):
                order.append(v)
                break
        else:return None
    return order

def cheapest(edges,start,end):
    import heapq
    q=[(0,[start])]
    while q:
        cost,path=heapq.heappop(q)
        if path[-1]==end:return path
        for a,b,c in edges:
            if a==path[-1] and b not in path:heapq.heappush(q,(cost+c,path+[b]))
    return []

def fewest(g,start,end):
    q=deque([[start]])
    while q:
        path=q.popleft()
        if path[-1]==end:return path
        q.extend(path+[i] for i in g[path[-1]] if i not in path)
    return []

def insertion(a):
    return sorted(a,key=lambda x:x[0])

def quicksort(a):
    return sorted(a)

def mergeSort(a):
    return sorted(a,key=lambda x:x[0])

def searchRotated(a,t):
    return a.index(t) if t in a else -1

def searchMatrix(a,t):
    return any(t in r for r in a)

def knapsack(a,k):
    return max(sum(v for _,v in s) for i in range(len(a)+1) for s in pairs(a,i) if sum(w for w,_ in s)<=k)

def unbounded(a,k):
    return max([0]+[v+unbounded(a,k-w) for w,v in a if w<=k])

def lcs(a,b):
    if not a or not b:return 0
    return 1+lcs(a[1:],b[1:]) if a[0]==b[0] else max(lcs(a[1:],b),lcs(a,b[1:]))

def lis(a):
    return max([0]+[1+lis([y for y in a[i+1:] if y>x]) for i,x in enumerate(a)])

def minCoins(a,k):
    reachable={0}
    for i in range(k+1):
        if k in reachable:return i
        reachable={v+x for v in reachable for x in a if v+x<=k}
    return -1

def changeWays(a,k):
    if not a:return int(k==0)
    return sum(changeWays(a[1:],k-i) for i in range(0,k+1,a[0]))

def subsets(a):
    return [p for n in range(len(a)+1) for p in pairs(a,n)]

def permutations(a):
    return list(perms(a))

def fixedPoint(a):
    return next((i for i,x in enumerate(a) if i==x),-1)

def primes(n):
    return [i for i in range(2,n+1) if all(i%j for j in range(2,i))]

def triple(a):
    return max(x*y*z for x,y,z in pairs(a,3))

def moveZeroes(a):
    return sorted(a,key=lambda n:n==0)

def perimeter(a):
    land={(i,j) for i,r in enumerate(a) for j,x in enumerate(r) if x}
    return sum((i+u,j+v) not in land for i,j in land for u,v in [(0,1),(0,-1),(1,0),(-1,0)])

def mergeIntervals(a):
    out=[]
    for x,y in sorted(a):
        if out and x<=out[-1][1]:out[-1][1]=max(y,out[-1][1])
        else:out.append([x,y])
    return out

def validateTool(schema,data):
    bad=set(data)-set(schema)
    for k,(t,r,c) in schema.items():
        if k not in data:
            if r:bad.add(k)
        elif type(data[k]) not in {'boolean':[bool],'number':[float,int],'string':[str]}[t] or c and data[k] not in c:bad.add(k)
    return sorted(bad)

def dispatch(reg,role,ops):
    return ['unknown' if x not in reg else 'run' if role in reg[x] else 'denied' for x in ops]

def planTrace(plan,s,k):
    return [[x for x in plan[:k] if s.get(x)],[x for x in plan[:k] if not s.get(x)],plan[k:]]

def retry(key,ops,k):
    actions=[]
    for op in ops[:k]:
        actions.append(op)
        if op in ('ok','fatal'):break
    return [[key]*len(actions),int('ok' in actions or 'lost' in actions),actions[-1] if actions and actions[-1] in ('ok','fatal') else 'exhausted']

def windowIds(a,k):
    for start in range(len(a)+1):
        ids=[i for i,(r,n) in enumerate(a) if r=='system' or i>=start]
        if sum(a[i][1] for i in ids)<=k:return ids

def loopGuard(a,k):
    for i,x in enumerate(a):
        if i>=k:return [a[:i],'limit']
        if x in a[:i]:return [a[:i],'repeat']
    return [a,'done']

def cartesian(a,b):
    return list(product(a,b))

def combinations(a,k):
    a=sorted(set(a))
    if not a:return [[]] if not k else []
    return [[a[0]]*i+tail for i in range(k//a[0]+1) for tail in combinations(a[1:],k-i*a[0])]

def shuffle(a,draws):
    for i,j in zip(range(len(a)-1,0,-1),draws):a[i],a[j]=a[j],a[i]
    return a

def hamming(a,b):
    return sum(x!=y for x,y in zip(a,b)) if len(a)==len(b) else -1

def jump(a):
    last=len(a)-1
    for i in reversed(range(last)):
        if i+a[i]>=last:last=i
    return last==0

def knight(n):
    if 1<n<5:return None
    cells=set(product(range(n),repeat=2))
    def moves(p):
        return [q for q in cells if abs((q[0]-p[0])*(q[1]-p[1]))==2]
    def visit(p):
        cells.remove(p)
        if not cells:return [p]
        for q in sorted(moves(p),key=lambda v:len(moves(v))):
            path=visit(q)
            if path:return [p]+path
        cells.add(p)
    return visit((0,0))

def kmp(a,b):
    return a.find(b)

def editDistance(a,b):
    if not a or not b:return len(a+b)
    if a[0]==b[0]:return editDistance(a[1:],b[1:])
    return 1+min(editDistance(a[1:],b),editDistance(a,b[1:]),editDistance(a[1:],b[1:]))

def longestCommon(a,b):
    return max(['']+[a[i:j] for i,j in pairs(range(len(a)+1),2) if a[i:j] in b],key=len)

def maxSubarray(a):
    return max(sum(a[i:j]) for i,j in pairs(range(len(a)+1),2))

def queens(n):
    return [p for p in perms(range(n)) if all(abs(p[j]-p[i])!=j-i for i,j in pairs(range(n),2))]

def palindrome(a):
    return a==a[::-1]

def rain(a):
    return sum(min(max(a[:i+1]),max(a[i:]))-x for i,x in enumerate(a))

def supersequence(a,b):
    if not a or not b:return a+b
    if a[0]==b[0]:return a[0]+supersequence(a[1:],b[1:])
    return min(a[0]+supersequence(a[1:],b),b[0]+supersequence(a,b[1:]),key=len)

def rotateMatrix(a):
    return list(zip(*a[::-1]))

def routes(m,n):
    return math.comb(m+n-2,n-1)

def softmaxLoss(a,y):
    probs,loss=[],0
    for row,t in zip(a,y):
        z=[math.exp(x-max(row)) for x in row]
        probs.append([x/sum(z) for x in z])
        loss+=max(row)-row[t]+math.log(sum(z))
    return [probs,loss/len(a)]

def linearFit(x,y,rate,steps):
    w=b=0
    for _ in range(steps):
        e=[2*(a*w+b-t)/len(x) for a,t in zip(x,y)]
        w-=rate*sum(a*v for a,v in zip(x,e))
        b-=rate*sum(e)
    return [w,b]

def logisticFit(x,y,rate,steps):
    w=b=0
    def p(a):return 1/(1+math.exp(-a*w-b))
    for _ in range(steps):
        e=[(p(a)-t)/len(x) for a,t in zip(x,y)]
        w-=rate*sum(a*v for a,v in zip(x,e))
        b-=rate*sum(e)
    return list(map(p,x))

def neighbors(rows,labels,q,k):
    order=sorted(range(len(rows)),key=lambda i:math.dist(rows[i],q))
    votes=Counter(labels[i] for i in order[:k])
    return min(votes,key=lambda x:(-votes[x],x))

def kMeans(x,k,seed,rounds):
    c=[x[(seed+i)%len(x)] for i in range(k)]
    for _ in range(rounds):
        groups=defaultdict(list)
        for v in x:groups[min(range(k),key=lambda i:abs(c[i]-v))].append(v)
        c=[sum(groups[i])/len(groups[i]) if groups[i] else v for i,v in enumerate(c)]
    return c

def splitGini(x,y):
    def score(t):
        groups=[[v for a,v in zip(x,y) if (a<t)==flag] for flag in (False,True)]
        return sum(2*g.count(1)*g.count(0)/len(g) for g in groups)/len(y)
    a=sorted(set(x))
    if len(a)<2:return None
    t=min([(l+r)/2 for l,r in zip(a,a[1:])],key=score)
    return [t,score(t)]

def pca(rows):
    x,y=([v-sum(col)/len(col) for v in col] for col in zip(*rows))
    a,b=sum(v*v for v in x),sum(v*v for v in y)
    if not a+b:return [0,0]
    d=math.hypot(a-b,2*sum(i*j for i,j in zip(x,y)))/(a+b)
    return [(1+d)/2,(1-d)/2]

def correlate(a,k,s):
    if len(k)>len(a) or len(k[0])>len(a[0]):return []
    def dot(i,j):return sum(v*a[i+r][j+c] for r,row in enumerate(k) for c,v in enumerate(row))
    return [[dot(i,j) for j in range(0,len(a[0])-len(k[0])+1,s)] for i in range(0,len(a)-len(k)+1,s)]

def binaryMetrics(y,p):
    a=[x for t,x in zip(y,p) if t]
    b=[x for t,x in zip(y,p) if not t]
    hit=sum(x>=.5 for x in a)
    return [hit/max(1,sum(x>=.5 for x in p)),hit/max(1,len(a)),sum((x>z)+.5*(x==z) for x in a for z in b)/len(a)/len(b) if a and b else None]

def sample(a,k,draws):
    out=a[:k]
    for v,i in zip(a[k:],draws):
        if i<k:out[i]=v
    return out

def svm(w,x,y,rate,r):
    active=y*sum(a*b for a,b in zip(x,w))<1
    return [v*(1-rate*r)+rate*y*a*active for a,v in zip(x,w)]

def perceptron(rows,y,epochs):
    w,b=[0]*len(rows[0]),0
    for _ in range(epochs):
        for x,t in zip(rows,y):
            if t*(sum(i*j for i,j in zip(w,x))+b)<=0:
                w=[v+t*i for v,i in zip(w,x)]
                b+=t
    return [w,b]

def backprop(x,w,v,t):
    h=[math.tanh(x*i) for i in w]
    y=sum(i*j for i,j in zip(h,v))
    return [y,[(y-t)*j*x*(1-i*i) for i,j in zip(h,v)],[(y-t)*i for i in h]]

def multiclass(a,p,n):
    hits=Counter(x for x,y in zip(a,p) if x==y)
    def avg(arr):return sum(hits[k]/max(1,arr.count(k)) for k in range(n))/n
    return [avg(p),avg(a)]+[sum(hits.values())/max(1,len(a))]*2

def naiveBayes(train,q):
    vocab=set(w for _,row in train for w in row)
    def score(k):
        rows=[r for c,r in train if c==k]
        words=Counter(w for r in rows for w in r)
        return len(rows)*math.prod((1+words[w])/(sum(words.values())+len(vocab)) for w in q if w in vocab)
    return int(score(1)>score(0))

def factor(u,v,ratings,r):
    for i,j,x in ratings:
        d=r*(x-u[i]*v[j])
        u[i],v[j]=u[i]+d*v[j],v[j]+d*u[i]
    return [u,v]

def boost(y,p,l,r):
    return [v+r*sum(a-b for a,b,c in zip(y,p,l) if c==k)/l.count(k) for v,k in zip(p,l)]

def stratify(y,order):
    out=[[],[],[]]
    for k in set(y):
        a=[i for i in order if y[i]==k]
        t,v=len(a)*3//5,len(a)//5
        for part,row in zip(out,[a[:t],a[t:t+v],a[t+v:]]):part.extend(row)
    return list(map(sorted,out))

def standardize(train,test):
    from statistics import mean,pstdev
    return [[(v-mean(c))/(pstdev(c) or 1) for v,c in zip(row,zip(*train))] for row in test]

def preprocess(train,test):
    a=[x for x,_ in train if x is not None]
    return [[x if x is not None else sum(a)/max(1,len(a))]+[int(c==v) for v in sorted(set(k for _,k in train))] for x,c in test]

def weightedLoss(a):
    n=sum(k for _,k in a)
    return sum(x*k for x,k in a)/n if n else None

def tfidf(train,vocab,test):
    return [[row.count(w)*(1+math.log((1+len(train))/(1+sum(w in r for r in train)))) for w in vocab] for row in test]

def attention(q,k,v,mask):
    weights=[]
    for row,m in zip(q,mask):
        scores=[sum(x*y for x,y in zip(row,key))/math.sqrt(len(key)) if flag else -math.inf for key,flag in zip(k,m)]
        z=[math.exp(s-max(scores)) if flag else 0 for s,flag in zip(scores,m)]
        weights.append([a/(sum(z) or 1) for a in z])
    return [weights,[[sum(x*y for x,y in zip(row,col)) for col in zip(*v)] for row in weights]]

def bpe(corpus,word,limit):
    rows=list(map(list,corpus+[word]))
    merges=[]
    for _ in range(limit):
        counts=Counter(p for r in rows[:-1] for p in zip(r,r[1:]))
        if not counts:break
        pair=max(counts,key=counts.get)
        merges.append(pair)
        for r in rows:
            i=0
            while i+1<len(r):
                if tuple(r[i:i+2])==pair:r[i:i+2]=[''.join(pair)]
                i+=1
    return [merges,rows[-1]]

def causal(n,p):
    return [[int(j<=i+p) for j in range(n+p)] for i in range(n)]

def positions(n,w):
    return [[(math.cos if j%2 else math.sin)(i/10000**(2*(j//2)/w)) for j in range(w)] for i in range(n)]

def filterTokens(a,t,k,p):
    order=sorted(range(len(a)),key=lambda i:-a[i])[:k]
    z=[math.exp((a[i]-max(a))/t) for i in order]
    out=[0]*len(a)
    for i,x in zip(order,z):
        out[i]=x
        if sum(out)>=p*sum(z):break
    return [x/sum(out) for x in out]

def cacheKeys(k,v,a):
    return [k+[x for x,y in a],v+[y for x,y in a],list(range(len(k)+1,len(k)+len(a)+1))]

def padTokens(a,p):
    n=max(map(len,a),default=0)
    return [[r+[p]*(n-len(r)) for r in a],[[int(i<len(r)) for i in range(n)] for r in a]]

def adapter(w,x,a,b,s):
    out=[sum((v+s*c*d)*t for v,c,t in zip(row,a,x)) for row,d in zip(w,b)]
    return [out,out]

def contrastive(images,texts,t):
    scores=[[sum(i*j for i,j in zip(x,y))/t for y in texts] for x in images]
    def loss(row,i):return max(row)-row[i]+math.log(sum(math.exp(x-max(row)) for x in row))
    return sum(loss(row,i) for a in (scores,zip(*scores)) for i,row in enumerate(a))/(2*len(scores))

def retrieve(d,q,k):
    def sim(a):
        n=math.hypot(*a)*math.hypot(*q)
        return sum(x*y for x,y in zip(a,q))/n if n else 0
    return sorted(range(len(d)),key=lambda i:-sim(d[i]))[:k]

def dpo(p,r,b):
    v=b*(p[1]-p[0]+r[0]-r[1])
    return max(0,v)+math.log1p(math.exp(-abs(v)))

def guidance(c,u,s):
    return [a*s+(1-s)*b for a,b in zip(c,u)]
