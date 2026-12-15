import { native } from "../../src/training/lib/coding/native.mjs";
const fill = (k, s) =>
  native[k].starter.replace("throw new UnsupportedOperationException();", s);
export const solutions = {
  lengthGroups: fill(
    "lengthGroups",
    "return words.stream().collect(Collectors.groupingBy(String::length));",
  ),
  departments: fill(
    "departments",
    `var h=employees.stream().collect(Collectors.toMap(e->e.department,e->e,(a,b)->a.salary>=b.salary?a:b));return List.of(h.entrySet().stream().collect(Collectors.toMap(e->e.getKey(),e->e.getValue().name)),employees.stream().collect(Collectors.groupingBy(e->e.department,Collectors.averagingDouble(e->e.salary))),employees.stream().filter(e->e.salary>80000).map(e->e.name).sorted().collect(Collectors.toList()));`,
  ),
  notifications: fill(
    "notifications",
    'if(!List.of("push","email","sms").contains(channel.toLowerCase()))throw new IllegalArgumentException();return msg->channel.toUpperCase()+":"+msg;',
  ),
  topCities: fill(
    "topCities",
    `var totals=rows.stream().filter(r->r.year==year&&r.amount>0).collect(Collectors.toMap(r->r.city,r->r.amount,Integer::sum));return totals.keySet().stream().sorted(Comparator.<String>comparingInt(totals::get).reversed().thenComparing(Comparator.naturalOrder())).limit(3).collect(Collectors.toList());`,
  ),
  singleton: `import java.util.*;import java.util.function.*;import java.util.stream.*;class Eager{private Eager(){}static final Eager i=new Eager();static Eager get(){return i;}}
class DoubleChecked{private DoubleChecked(){}static volatile DoubleChecked i;static DoubleChecked get(){if(i==null)synchronized(DoubleChecked.class){if(i==null)i=new DoubleChecked();}return i;}}
class Holder{private Holder(){}static class H{static final Holder i=new Holder();}static Holder get(){return H.i;}}`,
  payments: native.payments.starter
    .replace('return "";', 'return "card:"+amount;')
    .replace('return "";', 'return "paypal:"+amount;')
    .replace('return "";', 'return "crypto:"+amount;')
    .replace("void use(Payment p){}", "Payment f;void use(Payment p){f=p;}")
    .replace('return "";', "return f.pay(amount);"),
  priceEvents: `import java.util.*;import java.util.function.*;class StockExchange{Integer prev;List<Consumer<Integer>> obs=new ArrayList<>();void log(Consumer<Integer> c){obs.add(c);}void alert(int n,Consumer<Integer> c){log(v->{if(prev!=null&&(prev<n)!=(v<n))c.accept(v);});}void price(int v){if(prev==null||prev!=v)obs.forEach(c->c.accept(v));prev=v;}}`,
  queueTrace: `import java.util.*;import java.util.concurrent.*;import java.util.concurrent.locks.*;class Bounded{Queue<Integer>q=new ArrayDeque<>();ReentrantLock l=new ReentrantLock();Condition changed=l.newCondition();int k;Bounded(int c){k=c;}void put(int x)throws InterruptedException{l.lock();try{while(q.size()==k)changed.await();q.add(x);changed.signalAll();}finally{l.unlock();}}int take()throws InterruptedException{l.lock();try{while(q.isEmpty())changed.await();int x=q.remove();changed.signalAll();return x;}finally{l.unlock();}}int size(){l.lock();try{return q.size();}finally{l.unlock();}}}`,
  pipeline:
    native.pipeline.starter.split("class Pipeline")[0] +
    `class Pipeline{List<Function<Integer,CompletableFuture<Integer>>> stages=new ArrayList<>();void sync(UnaryOperator<Integer> f){async(x->CompletableFuture.completedFuture(f.apply(x)));}void async(Function<Integer,CompletableFuture<Integer>> f){stages.add(f);}CompletableFuture<List<List<Integer>>> run(List<Integer> a){List<List<Integer>>r=List.of(new ArrayList<>(),new ArrayList<>(),new ArrayList<>());for(int x:a){try{var f=CompletableFuture.completedFuture(x);for(var s:stages)f=f.thenCompose(s);int y=f.join();r.get(y%2).add(y);}catch(Exception e){r.get(2).add(x);}}return CompletableFuture.completedFuture(r);}}`,
  calculatorOracle:
    native.calculatorOracle.starter.split("class Tests")[0] +
    `class Tests{Calculator c=new Calculator();@Test void add(){assertEquals(3,c.add(1,2));}@Test void div(){assertEquals(2,c.divide(5,2));}@Test void zero(){assertThrows(ArithmeticException.class,()->c.divide(1,0));}@Test void one(){assertFalse(c.isPrime(1));}@Test void four(){assertFalse(c.isPrime(4));}@Test void two(){assertTrue(c.isPrime(2));}}`,
  orderTrace:
    native.orderTrace.starter.split("class Tests")[0] +
    `class Tests{OrderRepository r=mock(OrderRepository.class);PaymentGateway g=mock(PaymentGateway.class);EmailService e=mock(EmailService.class);OrderService s=new OrderService(r,g,e);@Test void ok(){when(g.charge("x")).thenReturn(true);assertTrue(s.placeOrder("x"));verify(r).save("x");verify(e).send("x");}@Test void decline(){assertFalse(s.placeOrder("x"));verifyNoInteractions(r,e);}@Test void refund(){when(g.charge("x")).thenReturn(true);doThrow(new RuntimeException()).when(r).save("x");assertFalse(s.placeOrder("x"));verify(g).refund("x");verifyNoInteractions(e);}}`,
  register: native.register.starter
    .replace(
      "return false;",
      "if(r.exists(email))return false;r.save(email,e.encode(password));m.send(email);return true;",
    )
    .replace(
      "class Tests {}",
      `class Tests{Repo r=mock(Repo.class);Encoder e=mock(Encoder.class);Mail m=mock(Mail.class);Registration s=new Registration(r,e,m);@Test void success(){when(e.encode("x")).thenReturn("y");assertTrue(s.register("a","x"));verify(r).save("a","y");verify(m).send("a");}@Test void duplicate(){when(r.exists("a")).thenReturn(true);assertFalse(s.register("a","x"));}@Test void failure(){doThrow(new RuntimeException()).when(r).save("a",null);assertThrows(RuntimeException.class,()->s.register("a","x"));verifyNoInteractions(m);}}`,
    ),
};
const ng = (k, s) =>
  native[k].starter.split("@Injectable")[0] +
  '@Injectable({providedIn:"root"}) ' +
  s;
solutions.storage = ng(
  "storage",
  `class LocalStorageService{set<T>(k:string,v:T){localStorage.setItem(k,JSON.stringify(v))}get<T>(k:string,f:T):T{try{const v=localStorage.getItem(k);return v===null?f:JSON.parse(v)}catch{return f}}remove(k:string){localStorage.removeItem(k)}}`,
);
solutions.groupBy = native.groupBy.starter.replace(
  "return {}",
  "const a:Record<string,T[]>={};for(const r of rows)(a[String(r[key])]??=[]).push(r);return a",
);
solutions.schemaTransform = `type MyPick<T,K extends keyof T>={[P in K]:T[P]};type MyOmit<T,K extends keyof T>={[P in keyof T as P extends K?never:P]:T[P]};type MyReadonly<T>={readonly [P in keyof T]:T[P]};type MyPartial<T>={[P in keyof T]?:T[P]};type DeepReadonly<T>={readonly [P in keyof T]:DeepReadonly<T[P]>};`;
solutions.snapshots = ng(
  "snapshots",
  `class Store {state=new BehaviorSubject({todos:[] as Todo[],filter:'all',loading:false});visible$=this.state.pipe(map(s=>s.todos.filter(t=>s.filter==='all'||t.done===(s.filter==='done'))));id=0;update(todos:Todo[]){this.state.next({...this.state.value,todos})}addTodo(title:string){this.update([...this.state.value.todos,{id:++this.id,title,done:false}])}toggleTodo(id:number){this.update(this.state.value.todos.map(t=>t.id===id?{...t,done:!t.done}:t))}removeTodo(id:number){this.update(this.state.value.todos.filter(t=>t.id!==id))}setFilter(filter:string){this.state.next({...this.state.value,filter})}}`,
);
solutions.validation = ng(
  "validation",
  `class Registry{m=new Map<string,Validator>();register(k:string,f:Validator){this.m.set(k,f)}async validate(v:string,r:[string,number][]){const a=[];for(const [k,n] of r)if(!await this.m.get(k)?.(v,n))a.push(k);return a}}`,
);
solutions.searchEvents = ng(
  "searchEvents",
  `class Search{connect(terms:Observable<string>,lookup:(q:string)=>Observable<string[]>){const cache=new Map<string,string[]>();return terms.pipe(switchMap(q=>q.length<2?of<string[]>():timer(300).pipe(switchMap(()=>cache.has(q)?of(cache.get(q)!):lookup(q).pipe(tap(r=>cache.set(q,r)),catchError(()=>of([] as string[])))))))}}`,
);
solutions.cart =
  native.cart.starter.split("@Component")[0] +
  `@Component({selector:'cart-item',standalone:true,template:'<button (click)="delta.emit(1)">+</button><button (click)="delta.emit(-1)">-</button><button (click)="delta.emit(-item.qty)">Remove</button>'}) class CartItemComponent{@Input() item!:{qty:number};@Output() delta=new EventEmitter<number>()}
@Component({standalone:true,imports:[CartItemComponent],template:'@for(i of items;track i){<cart-item [item]="i" (delta)="change(i,$event)"/>}'}) class CartComponent{items=[{price:3,qty:1}];get total(){return this.items.reduce((n,i)=>n+i.qty*i.price,0)}change(i:{qty:number},d:number){i.qty+=d;this.items=this.items.filter(x=>x.qty>0)}}`;
solutions.intercept =
  native.intercept.starter.split("=>next(req)")[0] +
  `=>{const id=setTimeout(()=>ui.busy=true,200);return next(req.clone({setHeaders:{Authorization:'Bearer '+ui.token}})).pipe(retry({count:2,delay:(e,i)=>e.status>=500?timer(i*1000):throwError(()=>e)}),catchError(e=>{if(e.status===401)ui.login=true;return throwError(()=>e)}),finalize(()=>{clearTimeout(id);ui.busy=false}))}`;
solutions.todoOracle = native.todoOracle.starter.replace(
  "// Register at least five Jasmine tests using TestBed.",
  `
function start(){TestBed.resetTestingModule();return TestBed.inject(TodoService)}
it("empty",()=>expect(start().getTodos()).toEqual([]))
it("adds",()=>{const s=start();s.addTodo("x");expect(s.getTodos()[0].title).toBe("x")})
it("initial",()=>{const s=start();s.addTodo("x");expect(s.getTodos()[0].completed).toBe(false)})
it("toggle",()=>{const s=start();s.addTodo("x");s.toggleComplete(1);expect(s.getTodos()[0].completed).toBe(true)})
it("remove",()=>{const s=start();s.addTodo("x");s.deleteTodo(1);expect(s.getTodos()).toEqual([])})`,
);
solutions.userView = native.userView.starter.replace(
  "// Register at least five Jasmine tests using TestBed.",
  `
function start(){TestBed.resetTestingModule();const f=TestBed.createComponent(UserView),s=TestBed.inject(UserService);f.detectChanges();return {f,s,root:f.nativeElement}}
const users=[{name:'Ana',email:'a',role:'dev'},{name:'Bo',email:'b',role:'pm'}]
it('loading',()=>expect(start().root.querySelector('.spinner')).toBeTruthy())
it('loads',()=>expect(start().s.rows.observed).toBe(true))
it('renders',()=>{const {s,f,root}=start();s.rows.next(users);f.detectChanges();expect(root.querySelector('tr').textContent).toBe('Anaadev')})
it('filter',()=>{const {s,f,root}=start();s.rows.next(users);f.detectChanges();const input=root.querySelector('input');input.value='Bo';input.dispatchEvent(new Event('input'));f.detectChanges();expect(root.querySelectorAll('tr').length).toBe(1)})
it('error',()=>{const {s,f,root}=start();s.rows.error(Error());f.detectChanges();expect(root.querySelector('.error')).toBeTruthy()})`,
);
