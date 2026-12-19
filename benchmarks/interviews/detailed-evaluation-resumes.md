# Fictional candidate resumes for interview evaluation

These resumes describe invented people, companies, and project outcomes. They are benchmark inputs and contain no real candidate information. Performance figures are claims for the interview to probe.

## Mira Sen · Staff AI Engineer

**Profile**
Eight years building search and retrieval products. Led tenant-aware retrieval for regulated enterprise customers, with hands-on ownership of retrieval quality, policy-aware caching, and staged releases.

**BeaconTrail Systems · Staff AI Engineer · 2022–2026**

- Led a five-person engineering group migrating enterprise support search to hybrid retrieval. The service indexed 1.8 million documents. Owned candidate generation, filtering, cache semantics, and rollout checkpoints. Identity engineering owned group issuance and directory synchronization.
- Built a query replay suite with 620 annotated English queries sampled from production and synthetic regression cases. Measured Recall@20 rising from 0.66 to 0.79 and nDCG@10 from 0.42 to 0.49 between the frozen baseline and release candidate. The set covered 12 tenants and did not establish the same effect for languages with limited annotations.
- Released the hybrid stack to 60 tenants in stages. Ran shadow comparisons before canaries and tied rollback to versioned index and encoder configuration. Search escalation rates were tracked, but adoption and escalation differences were observational.
- Led retrieval-side investigation of a permission-sensitive cache incident. Added principal-and-policy-version cache keys and a source permission check before evidence entered the model context. Coordinated with Identity and Security on revocation and forensic evidence. Did not own the identity issuer or compliance sign-off.
- Introduced source attribution, empty-result behavior, and safeguards against instructions embedded in retrieved content. Did not deploy a full adversarial prompt-injection evaluation suite.

**CinderDesk · Search Engineer · 2018–2022**

- Built lexical relevance experiments and offline metrics with Elasticsearch and Python, and worked with support teams on the labeling rubric.
- Maintained incremental indexing and asynchronous consistency checks for document updates. Worked primarily on managed infrastructure and did not own fleet GPU costs.

**Technical focus**
Python, OpenSearch, vector retrieval, cross-encoder reranking, evaluation design, Redis, Kafka, authorization-aware caching, trace analysis, incident response.

**Education**
BS in Computer Science, Cedar Coast University, 2018.

## Daniel Cho · Senior ML Platform Engineer

**Profile**
Seven years building inference and backend systems. Owned production rollout and observability for a regional inference platform, spanning service-level goals, admission, workload isolation, capacity, and costs.

**Redwood Grid · Senior ML Platform Engineer · 2021–2026**

- Served as rollout and alerting directly responsible engineer for a shared model-serving platform handling up to 2.4 million requests in a peak 24-hour period. The platform served embedding, reranking, and streaming workloads. Owned controls and launch guardrails for the streaming pool.
- Improved p95 time to first token from 1.45 seconds to 0.81 seconds for the matched streaming workload during a controlled canary. Led prompt-length analysis and queue isolation. A teammate tuned the batching parameters. The improvement was a joint result.
- Reduced GPU-hours per million successful requests from 44 to 32 on a comparable traffic mix by moving eligible workloads to more efficient serving configurations and improving utilization. This was an infrastructure efficiency measure. Cloud billing and net savings were outside the measurement.
- Designed queue-age and rejection alerting, interruptible prefill canaries, and the rollback switch that pinned the previous model and serving configuration. Managed rollout stages and backlog monitoring during deployments.
- Ran a preproduction failure drill for one provider outage simulation and dealt with regional GPU capacity pressure in production. Did not implement multi-region traffic failover or custom CUDA kernels.

**Cloud Finch · Backend Engineer · 2019–2021**

- Built API gateways and asynchronous job infrastructure with Python and Go. Introduced structured instrumentation for queue delays and dependency failures.
- Supported an on-call rotation and partnered with analysts to reconcile successful-request counters against billing exports.

**Technical focus**
Python, Go, Kubernetes, vLLM, Triton, Prometheus, OpenTelemetry, GPU capacity planning, workload queues, canary analysis, and SLOs.

**Education**
BS in Software Engineering, Northbridge Institute of Technology, 2019.
