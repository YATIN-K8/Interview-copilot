import { DatabaseSync } from "node:sqlite";
import { ids, questions, records } from "./core.mjs";
function sql(i, fn, title, detail, schema, fixtures, queries) {
  const sourceId = ids[i],
    q = questions.get(sourceId);
  const cases = fixtures.map((tables) => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(schema);
      for (const [name, rows] of Object.entries(tables))
        for (const r of rows)
          db.prepare(
            "INSERT INTO " +
              name +
              " VALUES (" +
              r.map(() => "?").join(",") +
              ")",
          ).run(...r.map((x) => (Number.isInteger(x) ? BigInt(x) : x)));
      return [
        [tables],
        queries.map((query) => {
          const stmt = db.prepare(query);
          stmt.setReturnArrays(true);
          return stmt.all();
        }),
      ];
    } finally {
      db.close();
    }
  });
  const p = {
    sourceId,
    fn,
    title,
    topic: "SQL",
    params: "tables",
    schema,
    description:
      "Write " +
      queries.length +
      " SQLite SELECT statements separated by semicolons. Each output is an ordered list of rows. Return the columns in the specified order.",
    detail,
    level:
      q.difficulty === "junior"
        ? "Easy"
        : q.difficulty === "mid"
          ? "Medium"
          : "Hard",
    hint: q.hints[0],
    constraints: [
      "Use SQLite syntax and the exact table names shown. Dates are ISO strings unless specified.",
      "Each case starts with a fresh read-only database. No external database is needed.",
    ],
    examples: cases.slice(0, 2).map((c) => [...c, ""]),
    hidden: cases.slice(2),
  };
  records.push({ i, p, language: "sql", code: queries.join(";\n") + ";" });
}
const emp = [
  [1, "Ada", 1, 90, "2024-01-03"],
  [2, "Bo", 1, 70, "2024-01-02"],
  [3, "Cy", 2, 50, "2024-02-01"],
  [4, "Dee", 1, 90, "2024-01-01"],
  [5, "Eli", 2, 80, "2024-02-01"],
  [6, "Fox", 1, 20, "2024-04-01"],
];
const dept = [
  [1, "Sales", 120],
  [2, "Legal", 140],
  [3, "IT", 99],
];
sql(
  15,
  "deptReport",
  "Department Joins",
  "1. Employee name and department name including unmatched employees, by employee ID. 2. Empty department names by ID. 3. Department name, headcount and average salary including empty departments, by ID. Use NULL for missing averages.",
  "CREATE TABLE employees(id,name,department_id,salary,hire_date); CREATE TABLE departments(id,name,budget);",
  [
    [emp.slice(0, 2), dept.slice(0, 2)],
    [[[8, "Ian", null, 10, "2024-01-01"]], []],
    [emp, dept],
    [[], dept],
    [[emp[2], emp[4]], dept],
  ].map(([employees, departments]) => ({ employees, departments })),
  [
    "SELECT e.name,d.name FROM employees e LEFT JOIN departments d ON d.id=e.department_id ORDER BY e.id",
    "SELECT name FROM departments d WHERE NOT EXISTS (SELECT 1 FROM employees WHERE department_id=d.id) ORDER BY id",
    "SELECT d.name,count(e.id),avg(e.salary) FROM departments d LEFT JOIN employees e ON e.department_id=d.id GROUP BY d.id ORDER BY d.id",
  ],
);
const customers = [
  [1, "Ada", "2024-01-01"],
  [2, "Bob", "2024-01-12"],
  [3, "Cam", "2024-02-03"],
];
const orders = [
  [1, 1, 500, "2024-01-01", "pending"],
  [2, 1, 700, "2024-02-01", "shipped"],
  [3, 1, 800, "2024-03-01", "delivered"],
  [4, 2, 1000, "2024-02-20", "pending"],
  [5, 3, 80, "2024-02-20", "shipped"],
  [6, 3, 120, "2024-03-10", "pending"],
  [7, 2, 100, "2024-04-20", "pending"],
];
const orderSets = [
  orders.slice(0, 2),
  [orders[3]],
  [],
  orders,
  orders.slice(4),
  [orders[0], orders[2], orders[4]],
];
sql(
  16,
  "customerOrders",
  "Customer Spending",
  "1. Name and total for customers spending strictly over 1000, by customer ID. 2. Customer ID and latest order date including customers with no orders, by ID. 3. Status and count for February 2024, observed statuses only, by status.",
  "CREATE TABLE customers(id,name,email,city); CREATE TABLE orders(id,customer_id,amount,order_date,status);",
  orderSets.map((orders) => ({
    customers: customers.map(([i, n]) => [i, n, null, null]),
    orders,
  })),
  [
    "SELECT c.name,sum(amount) FROM customers c JOIN orders o ON c.id=o.customer_id GROUP BY c.id HAVING sum(amount)>1000 ORDER BY c.id",
    "SELECT c.id,max(order_date) FROM customers c LEFT JOIN orders o ON c.id=o.customer_id GROUP BY c.id ORDER BY c.id",
    "SELECT status,count(*) FROM orders WHERE order_date LIKE '2024-02-%' GROUP BY status ORDER BY status",
  ],
);
sql(
  32,
  "salaryWindows",
  "Salary Windows",
  "Return results ordered by employee ID. 1. ID and descending salary RANK within department. 2. ID, difference from department mean and percentage difference (100 × difference / mean). 3. ID and department running salary total ordered by hire date then ID. 4. IDs strictly above their department median.",
  "CREATE TABLE employees(id,name,department,salary,hire_date);",
  [emp.slice(0, 2), [emp[0]], emp, [], emp.slice(2), emp.slice(0, 4)].map(
    (employees) => ({ employees }),
  ),
  [
    "SELECT id,rank() OVER(PARTITION BY department ORDER BY salary DESC) FROM employees ORDER BY id",
    "WITH a AS (SELECT *,avg(salary) OVER(PARTITION BY department) m FROM employees) SELECT id,salary-m,100.0*(salary-m)/m FROM a ORDER BY id",
    "SELECT id,sum(salary) OVER(PARTITION BY department ORDER BY hire_date,id) FROM employees ORDER BY id",
    "WITH a AS (SELECT *,row_number() OVER(PARTITION BY department ORDER BY salary) r,count(*) OVER(PARTITION BY department) n FROM employees) SELECT id FROM employees e WHERE salary>(SELECT avg(salary) FROM a WHERE a.department=e.department AND r IN ((n+1)/2,(n+2)/2)) ORDER BY id",
  ],
);
const items = [
  [1, 1, 1, 2, 10],
  [2, 2, 2, 3, 5],
  [3, 3, 1, 1, 10],
  [4, 4, 2, 2, 5],
  [5, 5, 3, 1, 9],
  [6, 6, 4, 4, 2],
  [7, 7, 5, 2, 1],
  [8, 7, 1, 1, 10],
  [9, 7, 6, 7, 3],
  [10, 7, 7, 9, 4],
  [11, 7, 8, 3, 9],
];
const sales = [
  items.slice(0, 2),
  [],
  items,
  items.slice(3, 7),
  [items[0], items[3], items[4]],
  items.slice(1, 5),
].map((order_items) => ({
  orders: orders.map(([id, c, , date]) => [id, c, date]),
  products: Array.from({ length: 8 }, (_, i) => [
    i + 1,
    i < 2 ? "Electronics" : "Home",
  ]),
  order_items,
}));
const saleSchema =
  "CREATE TABLE products(id,category); CREATE TABLE order_items(id,order_id,product_id,quantity,unit_price); CREATE TABLE orders(id,customer_id,order_date);";
sql(
  33,
  "salesCte",
  "Product Sales CTEs",
  "1. Category, product ID, total units for up to 3 sold products per category, by category then units descending then ID. 2. YYYY-MM and percent revenue growth vs previous observed month (NULL first), ascending month. 3. IDs of customers buying every Electronics product, ascending. Revenue is quantity × unit_price.",
  saleSchema,
  sales,
  [
    "WITH a AS (SELECT category,p.id,sum(quantity) n FROM products p JOIN order_items i ON i.product_id=p.id GROUP BY p.id), b AS (SELECT *,row_number() OVER(PARTITION BY category ORDER BY n DESC,id) r FROM a) SELECT category,id,n FROM b WHERE r<=3 ORDER BY category,n DESC,id",
    "WITH a AS (SELECT substr(order_date,1,7) m,sum(quantity*unit_price) s FROM orders o JOIN order_items i ON o.id=i.order_id GROUP BY m), b AS (SELECT *,lag(s) OVER(ORDER BY m) prev FROM a) SELECT m,100.0*(s-prev)/prev FROM b ORDER BY m",
    "SELECT customer_id FROM orders o JOIN order_items i ON o.id=i.order_id JOIN products p ON p.id=i.product_id WHERE category='Electronics' GROUP BY customer_id HAVING count(distinct product_id)=(SELECT count(*) FROM products WHERE category='Electronics') ORDER BY customer_id",
  ],
);
sql(
  34,
  "socialQueries",
  "Social Graph Queries",
  "1. IDs and follower counts of up to 10 users registered in 2024 including zero counts, by count descending then ID. 2. For user 1, list followed posts as post ID, author username and author follower count by newest then post ID. 3. Mutual follower ID pairs, smaller first, ordered lexicographically.",
  "CREATE TABLE users(id,username,created_at); CREATE TABLE posts(id,user_id,created_at); CREATE TABLE follows(follower_id,following_id);",
  [
    [
      [1, 2],
      [2, 1],
    ],
    [],
    [
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 2],
    ],
    [[3, 1]],
    [
      [2, 1],
      [1, 2],
      [3, 1],
      [1, 3],
    ],
  ].map((follows) => ({
    users: [
      [1, "A", "2024-01-01"],
      [2, "B", "2023-01-01"],
      [3, "C", "2024-03-02"],
    ],
    posts: [
      [1, 2, "2024-05-01"],
      [2, 3, "2024-06-01"],
      [3, 2, "2024-06-01"],
    ],
    follows,
  })),
  [
    "SELECT id,count(follower_id) n FROM users LEFT JOIN follows ON id=following_id WHERE created_at LIKE '2024-%' GROUP BY id ORDER BY n DESC,id LIMIT 10",
    "SELECT p.id,u.username,(SELECT count(*) FROM follows WHERE following_id=u.id) FROM posts p JOIN users u ON p.user_id=u.id JOIN follows f ON f.following_id=u.id WHERE f.follower_id=1 ORDER BY p.created_at DESC,p.id",
    "SELECT a.follower_id,a.following_id FROM follows a JOIN follows b ON a.follower_id=b.following_id AND a.following_id=b.follower_id WHERE a.follower_id<a.following_id ORDER BY 1,2",
  ],
);
const sessions = [
  [1, 1, 0, 6],
  [2, 1, 5, 9],
  [3, 2, 0, 8],
  [4, 1, 24, 26],
  [5, 1, 25, 27],
  [6, 1, 192, 202],
  [7, 2, 8, 9],
];
sql(
  35,
  "sessionWindows",
  "Session Activity",
  "Times are integer hours from day zero. No session crosses midnight. 1. User ID and longest duration by user. 2. Overlapping same-user session ID pairs, lower ID first, sorted by pair (touching is not overlap). 3. User ID, day number, summed hours including overlaps and rolling 7-calendar-day average over active days only, by user and day. 4. Distinct user IDs with any day above 8 summed hours, ascending.",
  "CREATE TABLE user_sessions(id,user_id,login_time,logout_time);",
  [
    sessions.slice(0, 2),
    [sessions[2]],
    [],
    sessions,
    sessions.slice(2),
    [sessions[2], sessions[6]],
  ].map((user_sessions) => ({ user_sessions })),
  [
    "SELECT user_id,max(logout_time-login_time) FROM user_sessions GROUP BY user_id ORDER BY user_id",
    "SELECT a.id,b.id FROM user_sessions a JOIN user_sessions b ON a.user_id=b.user_id AND a.id<b.id AND a.login_time<b.logout_time AND b.login_time<a.logout_time ORDER BY 1,2",
    "WITH a AS (SELECT user_id u,login_time/24 d,sum(logout_time-login_time) h FROM user_sessions GROUP BY u,d) SELECT u,d,h,(SELECT avg(h) FROM a b WHERE a.u=b.u AND b.d BETWEEN a.d-6 AND a.d) FROM a ORDER BY u,d",
    "SELECT DISTINCT user_id FROM user_sessions GROUP BY user_id,login_time/24 HAVING sum(logout_time-login_time)>8 ORDER BY user_id",
  ],
);
sql(
  36,
  "retention",
  "Retention and Lifetime Value",
  "1. Signup YYYY-MM, order YYYY-MM and percentage of cohort customers who ordered, for observed cohort-month pairs only, by both months. 2. Customer IDs with 3 consecutive calendar months of strictly increasing monthly spend, ascending. 3. Bucket lower bound (0,100,500,1000) and customer count for occupied buckets only by lower bound, including customers with no orders.",
  "CREATE TABLE customers(id,name,signup_date); CREATE TABLE orders(id,customer_id,total_amount,order_date);",
  orderSets.map((a) => ({ customers, orders: a.map((r) => r.slice(0, 4)) })),
  [
    "WITH c AS (SELECT id,substr(signup_date,1,7) m FROM customers) SELECT m,substr(order_date,1,7),100.0*count(distinct customer_id)/(SELECT count(*) FROM c d WHERE d.m=c.m) FROM c JOIN orders ON c.id=customer_id GROUP BY 1,2 ORDER BY 1,2",
    "WITH a AS (SELECT customer_id u,date(order_date,'start of month') m,sum(total_amount) s FROM orders GROUP BY u,m) SELECT DISTINCT a.u FROM a JOIN a b ON a.u=b.u AND date(a.m,'+1 month')=b.m AND a.s<b.s JOIN a c ON b.u=c.u AND date(b.m,'+1 month')=c.m AND b.s<c.s ORDER BY 1",
    "WITH a AS (SELECT c.id,coalesce(sum(total_amount),0) s FROM customers c LEFT JOIN orders o ON c.id=o.customer_id GROUP BY c.id) SELECT CASE WHEN s>=1000 THEN 1000 WHEN s>=500 THEN 500 WHEN s>=100 THEN 100 ELSE 0 END b,count(*) FROM a GROUP BY b ORDER BY b",
  ],
);
sql(
  46,
  "revenueDashboard",
  "Revenue Dashboard",
  "Use integer days. Current period is [30,60), previous is [0,30). 1. For categories with current sales return category, current revenue, percent growth (NULL if no previous revenue) and average delivery days per current line, by category. 2. Return category, product ID and units for the top five current products per category, by category then units descending then ID. Revenue = quantity × unit_price. Query performance and index design are outside this check.",
  saleSchema.replace("order_date", "created_at,delivered_at"),
  sales.map((s) => ({
    ...s,
    orders: s.orders.map(([id, c], i) => [id, c, 15 + i * 6, 16 + i * 7]),
  })),
  [
    "WITH a AS (SELECT category,sum(CASE WHEN created_at>=30 THEN quantity*unit_price ELSE 0 END) cur,sum(CASE WHEN created_at<30 THEN quantity*unit_price ELSE 0 END) prev,avg(CASE WHEN created_at>=30 THEN delivered_at-created_at END) d FROM products p JOIN order_items i ON i.product_id=p.id JOIN orders o ON o.id=i.order_id WHERE created_at>=0 AND created_at<60 GROUP BY category) SELECT category,cur,100.0*(cur-prev)/prev,d FROM a WHERE cur>0 ORDER BY category",
    "WITH a AS (SELECT category,p.id,sum(quantity) n FROM products p JOIN order_items i ON i.product_id=p.id JOIN orders o ON o.id=i.order_id WHERE created_at>=30 AND created_at<60 GROUP BY p.id), b AS (SELECT *,row_number() OVER(PARTITION BY category ORDER BY n DESC,id) r FROM a) SELECT category,id,n FROM b WHERE r<=5 ORDER BY category,n DESC,id",
  ],
);
