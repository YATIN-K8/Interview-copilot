export const java = {};
const imports =
  "import java.util.*; import java.util.stream.*; import java.util.concurrent.*; import java.util.concurrent.locks.*; import java.util.function.*; import org.junit.jupiter.api.*; import static org.junit.jupiter.api.Assertions.*; import static org.mockito.Mockito.*;\n";
function exercise(fn, detail, starter, tests, helpers = "") {
  java[fn] = {
    language: "java",
    detail,
    starter: imports + starter,
    tests,
    build: (code, rows) =>
      code +
      "\nclass Main { " +
      helpers +
      " public static void main(String[] args)throws Exception { List<Boolean> results=new ArrayList<>();" +
      rows
        .map(
          ([, expr]) =>
            "try{results.add(" +
            expr +
            ");}catch(Throwable e){results.add(false);}",
        )
        .join("\n") +
      'System.out.println("__ANSWER__"+results);}}',
  };
}
const words = ['"hi","a","no"', "", '""', '"a","a"', '"abc","b","dd"'];
exercise(
  "lengthGroups",
  "Use Java streams to group words by length. Preserve order and duplicates.",
  "class Solution { static Map<Integer,List<String>> group(List<String> words){throw new UnsupportedOperationException();} }",
  words.map((w) => ["Group [" + w + "]", "check(List.of(" + w + "))"]),
  "static boolean check(List<String>w){Map<Integer,List<String>> m=new HashMap<>();for(String s:w)m.computeIfAbsent(s.length(),k->new ArrayList<>()).add(s);return Solution.group(w).equals(m);}",
);
exercise(
  "departments",
  "Use streams to return highest-paid names by department (first wins ties), mean salaries by department and sorted names earning over 80000, in that order.",
  "class Employee {String name,department;double salary; Employee(String n,String d,double s){name=n;department=d;salary=s;}}\nclass Solution{static List<Object> report(List<Employee> employees){throw new UnsupportedOperationException();}}",
  ['"B","IT",90000', '"Z","HR",80000', "", '"A","X",2', '"L","J",1'].map(
    (v, i) => ["Department rollup " + (i + 1), "check(" + i + ")"],
  ),
  `static boolean check(int i){
 List<Employee>a=new ArrayList<>();if(i!=2)a.add(new Employee("Z","IT",80000+i));if(i==0||i>2)a.add(new Employee("B","IT",90000));if(i>2)a.add(new Employee("A","HR",100000));if(i==4)a.add(new Employee("C","IT",90000));
 Map<String,String> names=new HashMap<>();Map<String,Double> avg=new HashMap<>();List<String> high=new ArrayList<>();
 for(Employee e:a){List<Employee> g=a.stream().filter(v->v.department.equals(e.department)).collect(Collectors.toList());names.put(e.department,g.stream().max(Comparator.comparingDouble(v->v.salary)).get().name);avg.put(e.department,g.stream().mapToDouble(v->v.salary).average().getAsDouble());if(e.salary>80000)high.add(e.name);}Collections.sort(high);return Solution.report(a).equals(List.of(names,avg,high));}`,
);
exercise(
  "notifications",
  "Create a Notification factory for email, sms and push, ignoring case. send returns CHANNEL:message. Reject unsupported channels with IllegalArgumentException.",
  "interface Notification { String send(String message); }\nclass Factory { static Notification create(String channel){throw new UnsupportedOperationException();}}",
  ["email", "sms", "PUSH", "Email", "fax"].map((c) => [
    "Send via " + c,
    'check("' + c + '")',
  ]),
  'static boolean check(String c){try{return Factory.create(c).send("ok").equals(c.toUpperCase()+":ok")&&!c.equals("fax");}catch(IllegalArgumentException e){return c.equals("fax");}}',
);
exercise(
  "topCities",
  "Use streams to return the top three cities by total positive amount for the requested year. Break ties alphabetically.",
  "class Transaction {String city;int year,amount;Transaction(String c,int y,int a){city=c;year=y;amount=a;}}\nclass Solution {static List<String> top(List<Transaction> rows,int year){throw new UnsupportedOperationException();}}",
  [
    "Empty",
    "One city",
    "Skip negatives",
    "Aggregate",
    "Three highest",
    "Different year",
  ].map((x, i) => [x, "check(" + i + ")"]),
  `static boolean check(int i){List<Transaction>a=List.of(new Transaction("B",1,2),new Transaction("A",1,-1),new Transaction("B",1,3),new Transaction("A",1,5),new Transaction("C",1,2),new Transaction("D",1,4));return Solution.top(a.subList(0,i==4?6:i),i==5?2:1).equals(i==0||i==5?List.of():i==4?List.of("A","B","D"):List.of("B"));}`,
);
exercise(
  "singleton",
  "Implement eager, double-checked and holder singletons. Each class exposes static get() and a private constructor.",
  ["Eager", "DoubleChecked", "Holder"]
    .map(
      (n) =>
        "class " +
        n +
        " { private " +
        n +
        "(){} static " +
        n +
        " get(){return null;} }",
    )
    .join("\n"),
  ["Eager", "DoubleChecked", "Holder", "DoubleChecked", "Holder"].map(
    (n, i) => [n + " identity " + i, "check(" + n + "::get," + n + ".class,"+(i<3?1:100)+")"],
  ),
  `static boolean check(Supplier<Object> f,Class<?> c,int count){Set<Object>s=Collections.synchronizedSet(Collections.newSetFromMap(new IdentityHashMap<>()));IntStream.range(0,count).parallel().forEach(i->s.add(f.get()));return s.size()==1&&!s.contains(null)&&java.lang.reflect.Modifier.isPrivate(c.getDeclaredConstructors()[0].getModifiers());}`,
);
exercise(
  "payments",
  "Implement three payment strategies and a cart that switches strategy at runtime. Return card:, paypal: or crypto: followed by the double amount.",
  "interface Payment {String pay(double amount);}\n" +
    ["CreditCardPayment", "PayPalPayment", "CryptoPayment"]
      .map(
        (n) =>
          "class " +
          n +
          ' implements Payment {public String pay(double amount){return "";}}',
      )
      .join("\n") +
    '\nclass ShoppingCart {void use(Payment p){} String pay(double amount){return "";}}',
  [
    "CreditCardPayment",
    "PayPalPayment",
    "CryptoPayment",
    "CreditCardPayment",
    "CryptoPayment",
  ].map((c, i) => [
    c + " payment " + i,
    "check(new " +
      c +
      "()," +
      i +
      ',"' +
      ["card", "paypal", "crypto", "card", "crypto"][i] +
      '")',
  ]),
  'static boolean check(Payment p,double x,String name){ShoppingCart c=new ShoppingCart();c.use(new PayPalPayment());c.use(p);return c.pay(x).equals(name+":"+x);}',
);
exercise(
  "priceEvents",
  "Implement StockExchange with log and threshold observers. Publish the first price and changes only. Alert on crossings in either direction (equal counts as above).",
  "class StockExchange {void log(Consumer<Integer> observer){} void alert(int threshold,Consumer<Integer> observer){} void price(int value){} }",
  ["1,3,2", "2,2", "", "1,1,2", "3,2,0,5"].map((x) => [
    "Prices [" + x + "], threshold 2",
    "check(List.of(" + x + "))",
  ]),
  `static boolean check(List<Integer>a){StockExchange s=new StockExchange();List<Integer>l=new ArrayList<>(),b=new ArrayList<>(),x=new ArrayList<>(),y=new ArrayList<>();s.log(l::add);s.alert(2,b::add);Integer p=null;for(int v:a){s.price(v);if(p==null||v!=p)x.add(v);if(p!=null&&(p<2)!=(v<2))y.add(v);p=v;}return l.equals(x)&&b.equals(y);}`,
);
exercise(
  "queueTrace",
  "Build a FIFO bounded queue with ReentrantLock and Conditions. Block on empty take or full put.",
  "class Bounded { Bounded(int capacity){} void put(int x)throws InterruptedException{} int take()throws InterruptedException{return 0;} int size(){return 0;} }",
  ["Initial size", "FIFO", "Block empty", "Block full", "Wake consumer"].map(
    (x, i) => [x, "check(" + i + ")"],
  ),
  `static boolean check(int i)throws Exception{Bounded q=new Bounded(2);if(i==0)return q.size()==0;if(i==1||i==3){q.put(2);q.put(4);}if(i==1)return q.size()==2&&q.take()==2&&q.take()==4;FutureTask<Integer> f=new FutureTask<>(()->{if(i==3){q.put(9);return 9;}return q.take();});Thread t=new Thread(f);t.setDaemon(true);t.start();Thread.sleep(80);if(f.isDone())return false;if(i==3)q.take();else q.put(9);return f.get(1,TimeUnit.SECONDS)==9;}`,
);
exercise(
  "pipeline",
  "Compose synchronous and asynchronous stages. Return a future containing even outputs, odd outputs and original inputs whose processing failed. Preserve encounter order within each branch.",
  "class Pipeline { void sync(UnaryOperator<Integer> stage){} void async(Function<Integer,CompletableFuture<Integer>> stage){} CompletableFuture<List<List<Integer>>> run(List<Integer> rows){return null;} }",
  ["1,2", "-1,3", "", "0,1,4", "-2,-3,5"].map((x) => [
    "Process [" + x + "]",
    "check(List.of(" + x + "))",
  ]),
  `static boolean check(List<Integer>a)throws Exception{Pipeline p=new Pipeline();p.sync(x->x+1);p.async(x->x<=0?CompletableFuture.failedFuture(new IllegalArgumentException()):CompletableFuture.completedFuture(x*3));List<List<Integer>>r=List.of(new ArrayList<>(),new ArrayList<>(),new ArrayList<>());for(int x:a){int y=(x+1)*3;r.get(x<0?2:y%2).add(x<0?x:y);}return p.run(a).get(1,TimeUnit.SECONDS).equals(r);}`,
);
const junit = `static int mode;static boolean suite(int variant,int min){
mode=variant;
var listener=new org.junit.platform.launcher.listeners.SummaryGeneratingListener();
var request=org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder.request().selectors(org.junit.platform.engine.discovery.DiscoverySelectors.selectClass(Tests.class)).build();
org.junit.platform.launcher.core.LauncherFactory.create().execute(request,listener);
var s=listener.getSummary();return s.getTestsStartedCount()>=min&&(variant==0?s.getTestsSucceededCount()==s.getTestsStartedCount():s.getTestsFailedCount()>0);}`;
function spec(fn, detail, api, names, impl, min) {
  exercise(
    fn,
    detail +
      " Write " +
      min +
      " or more JUnit 5 @Test methods in Tests. The suite must pass the correct implementation and catch faulty ones. " +
      api,
    'class Tests {\n @Test void example() {fail("Write your tests");}\n}',
    names.map((name, i) => [name, "suite(" + i + "," + min + ")"]),
    junit,
  );
  const base = java[fn].build;
  java[fn].build = (code, rows) => base(code + "\n" + impl, rows);
}
spec(
  "calculatorOracle",
  "Test integer arithmetic including division by zero and primality.",
  "new Calculator() exposes int add(int,int), int divide(int,int), boolean isPrime(int).",
  [
    "Correct arithmetic",
    "Broken addition",
    "Division by zero",
    "Wrong quotient",
    "One is prime",
    "Composite accepted",
  ],
  `class Calculator{int add(int a,int b){return a+b+(Main.mode==1?1:0);}int divide(int a,int b){if(Main.mode==2&&b==0)return 0;return a/b+(Main.mode==3?1:0);} boolean isPrime(int n){if(n<2)return Main.mode==4&&n==1;for(int i=2;i<=n/i;i++)if(n%i==0)return Main.mode==5;return true;}}`,
  6,
);
spec(
  "orderTrace",
  "Use Mockito. Payment failure skips saving and confirmation. A storage exception refunds the payment and returns false.",
  "new OrderService(OrderRepository,PaymentGateway,EmailService).placeOrder(String id) returns boolean. Mock void save(String), boolean charge(String), void refund(String), void send(String).",
  [
    "Correct workflow",
    "No email",
    "Save on decline",
    "No refund",
    "Skipped save",
  ],
  `interface OrderRepository{void save(String id);}interface PaymentGateway{boolean charge(String id);void refund(String id);}interface EmailService{void send(String id);}
class OrderService{OrderRepository r;PaymentGateway g;EmailService e;OrderService(OrderRepository a,PaymentGateway b,EmailService c){r=a;g=b;e=c;}boolean placeOrder(String id){if(!g.charge(id)){if(Main.mode==2)r.save(id);return false;}try{if(Main.mode!=4)r.save(id);}catch(RuntimeException x){if(Main.mode!=3)g.refund(id);return false;}if(Main.mode!=1)e.send(id);return true;}}`,
  3,
);
spec(
  "register",
  "Implement register and test it with Mockito. Return false for duplicate email. Encode password before saving, send welcome after saving. Propagate save failures.",
  "Use new Registration(repo,encoder,mail).register(email,password).",
  [
    "Implementation and tests",
    "Duplicate accepted",
    "Plain text",
    "Missing mail",
    "Skipped save",
  ],
  `interface Repo{boolean exists(String email);void save(String email,String password);}interface Encoder{String encode(String value);}interface Mail{void send(String email);}
class Registration extends UserRegistrationService{Registration(Repo r,Encoder e,Mail m){super(r,e,m);}boolean register(String a,String b){if(Main.mode==0)return super.register(a,b);if(r.exists(a)&&Main.mode!=1)return false;if(Main.mode!=4)r.save(a,Main.mode==2?b:e.encode(b));if(Main.mode!=3)m.send(a);return true;}}`,
  3,
);
java.register.starter =
  imports +
  "class UserRegistrationService {final Repo r;final Encoder e;final Mail m;UserRegistrationService(Repo r,Encoder e,Mail m){this.r=r;this.e=e;this.m=m;} boolean register(String email,String password){return false;} }\nclass Tests {}";
java.register.detail +=
  " Repo has boolean exists(String), void save(String,String). Encoder has String encode(String). Mail has void send(String).";
