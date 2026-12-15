export const angular = {};
const pre = `import {Injectable, Component, Input, Output, EventEmitter, inject} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {BrowserDynamicTestingModule,platformBrowserDynamicTesting} from '@angular/platform-browser-dynamic/testing';
import {HttpInterceptorFn,HttpRequest,HttpResponse,HttpErrorResponse} from '@angular/common/http';
import {BehaviorSubject,Subject,Observable,of,throwError,timer,map,switchMap,catchError,retry,finalize,tap} from 'rxjs';
`;
function exercise(
  fn,
  detail,
  starter,
  tests,
  helpers = "",
  language = "angular",
) {
  const ng = language === "angular";
  angular[fn] = {
    language,
    detail,
    starter: (ng ? pre : "") + starter,
    tests,
    build: (code, rows) =>
      code +
      "\nexport {};\n" +
      (ng
        ? "TestBed.initTestEnvironment(BrowserDynamicTestingModule,platformBrowserDynamicTesting());"
        : "") +
      helpers +
      "\nconst results:boolean[]=[];" +
      rows
        .map(
          ([, expr]) =>
            "\ntry{" +
            (ng ? "TestBed.resetTestingModule();" : "") +
            "results.push(Boolean(await (" +
            expr +
            ")))}catch{results.push(false)}",
        )
        .join("\n") +
      '\nconsole.log("__ANSWER__"+JSON.stringify(results));',
  };
}
exercise(
  "groupBy",
  "Implement generic groupBy with compile-time rejection of invalid keys. Preserve member order.",
  "function groupBy<T extends object,K extends keyof T>(rows:T[],key:K):Record<string,T[]>{return {}}",
  ["Empty", "Duplicate key", "Numbers", "Order", "Separate keys"].map(
    (x, i) => [x, "check(" + i + ")"],
  ),
  `
if(false){
// @ts-expect-error missing property
groupBy([{id:1}],"bad")
}
function check(i:number){const a=Array.from({length:[0,4,1,6,5][i]},(_,j)=>({id:j%2,v:j}));const g=groupBy(a,"id");return Object.keys(g).length===Math.min(2,a.length)&&a.every((x,j)=>g[String(x.id)][Math.floor(j/2)]===x)}`,
  "typescript",
);
exercise(
  "schemaTransform",
  "Implement the five utility types from scratch. All selected types must match at compile time.",
  "type MyPick<T,K extends keyof T>=never;\ntype MyOmit<T,K extends keyof T>=never;\ntype MyReadonly<T>=never;\ntype MyPartial<T>=never;\ntype DeepReadonly<T>=never;",
  [
    'MyPick<T,"a">,{a:number}',
    'MyOmit<T,"a">,{b:{v:string}}',
    "MyReadonly<T>,Readonly<T>",
    "MyPartial<T>,Partial<T>",
    "DeepReadonly<T>,{readonly a:number;readonly b:{readonly v:string}}",
  ].map((x) => [
    x.split("<")[0],
    "(()=>{const proof:Equal<" + x + ">=true;return proof})()",
  ]),
  `type T={a:number;b:{v:string}};type Equal<X,Y>=(<Z>()=>Z extends X?1:2) extends (<Z>()=>Z extends Y?1:2)?true:false;`,
  "typescript",
);
exercise(
  "storage",
  "Use localStorage with JSON serialization, a typed fallback for missing or invalid JSON, and removal.",
  '@Injectable({providedIn:"root"}) class LocalStorageService {set<T>(k:string,v:T){} get<T>(k:string,f:T):T{return f} remove(k:string){} }',
  [
    "Missing key",
    "Object round trip",
    "Malformed JSON",
    "Remove",
    "Falsy value",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `function check(i:number){localStorage.clear();const s=TestBed.inject(LocalStorageService);if(i===0)return s.get('a',1)===1;if(i===1){s.set('a',{n:3});return s.get('a',{n:0}).n===3&&localStorage.getItem('a')!==null}if(i===2){localStorage.setItem('a','!');return s.get('a','x')==='x'}s.set('a',0);if(i===3){s.remove('a');return !localStorage.getItem('a')}return s.get<number>('a',9)===0}`,
);
exercise(
  "snapshots",
  "Expose immutable todo state via BehaviorSubject and a filtered visible$ selector. IDs start at 1. Filter all, done or active.",
  'type Todo={id:number,title:string,done:boolean};\n@Injectable({providedIn:"root"}) class Store {state=new BehaviorSubject({todos:[] as Todo[],filter:"all",loading:false});visible$:Observable<Todo[]>=of([]);addTodo(title:string){} toggleTodo(id:number){} removeTodo(id:number){} setFilter(f:string){} }',
  ["Add", "Toggle", "Previous state unchanged", "Filter done", "Remove"].map(
    (x, i) => [x, "check(" + i + ")"],
  ),
  `function check(i:number){const s=TestBed.inject(Store),old=s.state.value;let a:Todo[]=[];s.visible$.subscribe(v=>a=v);s.addTodo('A');if(!a.length)return false;const first=a[0];s.toggleTodo(1);if(i===0)return a[0].title==='A';if(i===1)return a[0].done;if(i===2)return !first.done&&old.todos.length===0;s.addTodo('B');if(i===3)s.setFilter('done');else s.removeTodo(2);return a.length===1&&a[0].id===1}`,
);
exercise(
  "validation",
  "Register validators dynamically. Run ordered JSON rules [name,argument] against a string and return failed names. Unknown rules fail. Support promises.",
  `type Validator=(value:string,arg:number)=>boolean|Promise<boolean>;
@Injectable({providedIn:"root"}) class Registry {register(name:string,f:Validator){} async validate(value:string,rules:[string,number][]):Promise<string[]>{return []}}`,
  [
    "Minimum length",
    "Unknown plugin",
    "Async rejection",
    "Multiple failures",
    "Async success",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `async function check(i:number){const s=TestBed.inject(Registry);s.register('min',(v,n)=>v.length>=n);s.register('free',async v=>v!=='abc');const names=['min','missing','free','min free','free'][i].split(' ');const got=await s.validate(i===4?'good':'abc',names.map(k=>[k,4]));return got.join(' ')===(i===4?'':names.join(' '))}`,
);

exercise(
  "searchEvents",
  "Implement Search.connect using RxJS. Cancel in-flight work on input, debounce 300 ms, ignore terms shorter than two characters, cache successes and emit [] on failure.",
  `@Injectable({providedIn:"root"}) class Search { connect(terms:Observable<string>,lookup:(q:string)=>Observable<string[]>):Observable<string[]>{return of([])} }`,
  [
    "Debounce",
    "Short input",
    "Cancel previous",
    "Cache",
    "Recover after error",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `async function check(i:number){
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));const terms=new Subject<string>(),out:string[][]=[],calls:string[]=[];let canceled=false;
const sub=TestBed.inject(Search).connect(terms,q=>{calls.push(q);return q==='bad'?throwError(()=>Error()):q==='old'?new Observable<string[]>(()=>()=>{canceled=true}):of([q])}).subscribe({next:v=>out.push(v),error:()=>out.push(['error'])});
terms.next(['ok','x','old','ok','bad'][i]);await sleep(150);if(calls.length)return false;await sleep(230);
if(i>=2){terms.next('ok');await sleep(380)}
sub.unsubscribe();return [calls.length===1&&out[0]?.[0]==='ok',!calls.length,canceled&&out[0]?.[0]==='ok',calls.length===1&&out.length===2,JSON.stringify(out)==='[[],["ok"]]'][i]}`,
);
exercise(
  "cart",
  "Build standalone CartComponent and CartItemComponent using input and output. Parent holds items [{price:3,qty:1}], exposes total and renders a child with +, − and Remove buttons in that order. Remove zero quantities.",
  `@Component({selector:'cart-item',standalone:true,template:''}) class CartItemComponent{}
@Component({standalone:true,imports:[CartItemComponent],template:''}) class CartComponent{items=[{price:3,qty:1}];total=0}`,
  ["Render", "Increment", "Decrement", "Remove", "Zero quantity"].map(
    (x, i) => [x, "check(" + i + ")"],
  ),
  `function check(i:number){const f=TestBed.createComponent(CartComponent);f.detectChanges();const c=f.componentInstance,buttons=()=>f.nativeElement.querySelectorAll('cart-item button');if(buttons().length!==3)return false;for(const j of [[],[0],[0,1],[2],[1]][i]){buttons()[j].click();f.detectChanges()}return c.total===[3,6,3,0,0][i]&&c.items.length===(i>=3?0:1)&&buttons().length===(i>=3?0:3)}`,
);
exercise(
  "intercept",
  "Implement an Angular functional interceptor. Use ui.token for Bearer auth. Set busy after 200 ms and clear on completion. Retry 5xx twice after 1s then 2s. Set login on 401.",
  `const ui={token:'demo',busy:false,login:false};
const interceptor:HttpInterceptorFn=(req,next)=>next(req);`,
  [
    "Bearer header",
    "Fast response",
    "Delayed spinner",
    "Unauthorized",
    "Backoff",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `async function check(i:number){ui.busy=ui.login=false;const calls:number[]=[];let auth:string|null=null,done=false;
const start=Date.now();TestBed.runInInjectionContext(()=>interceptor(new HttpRequest('GET','/'),req=>new Observable(sub=>{calls.push(Date.now()-start);auth=req.headers.get('Authorization');if(i===3||i===4&&calls.length<3)sub.error(new HttpErrorResponse({status:i===3?401:503}));else setTimeout(()=>{sub.next(new HttpResponse());sub.complete()},i===2?350:0)}))).subscribe({complete:()=>done=true,error:()=>{}});
await new Promise(r=>setTimeout(r,i===2?260:i===4?3400:50));const busy=ui.busy;if(i===2)await new Promise(r=>setTimeout(r,160));return [auth==='Bearer demo',done&&!busy,busy&&done&&!ui.busy,ui.login&&calls.length===1,done&&calls.length===3&&calls[1]>=970&&calls[2]>=2950][i]}`,
);
const specRunner = `
async function check(i:number){
 variant=i;
 const factory=(globalThis as any).jasmineFactory,core=factory.core(factory),env=core.getEnv({suppressLoadErrors:true});
 const {it,expect}=factory.interface(core,env);let total=0,failed=0;
 env.configure({random:false,stopOnSpecFailure:false});
 env.addReporter({specDone:(r:any)=>{if(['passed','failed'].includes(r.status))total++;if(r.status==='failed')failed++}});
 suite(it,expect);await env.execute();return total>=5&&(i===0?failed===0:failed>0);
}`;
const suite =
  "function suite(it:(title:string,test:()=>void)=>void,expect:(value:any)=>any){\n // Register at least five Jasmine tests using TestBed.\n}";
exercise(
  "todoOracle",
  "Write five Jasmine tests in suite using TestBed.inject(TodoService). Each test should start fresh. addTodo(title), getTodos(), toggleComplete(id), deleteTodo(id). Todos have id (from 1), title and completed.",
  suite,
  [
    "Correct service",
    "Broken add",
    "Broken toggle",
    "Broken delete",
    "Wrong initial state",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `let variant=0;
@Injectable({providedIn:'root'}) class TodoService{
 private rows:{id:number,title:string,completed:boolean}[]=[];private id=0;
 addTodo(title:string){if(variant!==1)this.rows.push({id:++this.id,title,completed:variant===4})}
 getTodos(){return this.rows.slice()}
 toggleComplete(id:number){const row=this.rows.find(t=>t.id===id);if(row&&variant!==2)row.completed=!row.completed}
 deleteTodo(id:number){if(variant!==3)this.rows=this.rows.filter(t=>t.id!==id)}
}` + specRunner,
);
exercise(
  "userView",
  "Write five Jasmine tests in suite for UserView using TestBed.createComponent. On init UserView calls UserService.fetch(), renders .spinner then table rows (name, email, role), filters by name on input or shows .error on failure. Control the response with TestBed.inject(UserService).rows, a Subject of user arrays.",
  suite,
  [
    "Correct view",
    "No spinner",
    "Missing table",
    "Broken filter",
    "Missing error",
    "Missing fetch",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `let variant=0;
type User={name:string,email:string,role:string};
@Injectable({providedIn:'root'}) class UserService{rows=new Subject<User[]>();fetch(){return this.rows}}
@Component({standalone:true,template:'<input (input)="search($event)">@if(loading){<div class="spinner"></div>}@if(error){<div class="error">Error</div>}<table>@for(u of visible;track u){<tr><td>{{u.name}}</td><td>{{u.email}}</td><td>{{u.role}}</td></tr>}</table>'})
class UserView{service=inject(UserService);loading=variant!==1;error=false;users:User[]=[];visible:User[]=[];
 ngOnInit(){if(variant!==5)this.service.fetch().subscribe({next:r=>{this.loading=false;this.users=this.visible=variant===2?[]:r},error:()=>{this.loading=false;this.error=variant!==4}})}
 search(e:Event){if(variant!==3)this.visible=this.users.filter(u=>u.name.includes((e.target as HTMLInputElement).value))}
}` + specRunner,
);
