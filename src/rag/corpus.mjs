import zlib from "node:zlib";

export const STUDY_CORPUS = [
  {
    docId: "os-deadlocks-scheduling",
    docTitle: "Operating Systems: CPU Scheduling & Deadlocks",
    subject: "Operating Systems",
    page: 1,
    content: `# CPU Scheduling Algorithms
CPU scheduling selects which ready process executes next on a CPU core.
- First-Come First-Served (FCFS): Non-preemptive, FIFO queue. Suffers from the Convoy Effect where short jobs wait behind long CPU-bound jobs.
- Shortest Job First (SJF) / Shortest Remaining Time First (SRTF): Provably optimal for minimizing average waiting time, but can starve long processes and requires knowing next CPU burst length (predicted via exponential averaging: tau_{n+1} = alpha * t_n + (1 - alpha) * tau_n).
- Round Robin (RR): Preemptive time-sliced scheduling using time quantum q. If q is very large, RR degrades to FCFS; if q is too small, context-switch overhead dominates.
- Multilevel Feedback Queue (MLFQ): Moves processes between priority queues based on CPU burst behavior to favor interactive I/O-bound tasks while preventing starvation via aging.

# Deadlock Conditions & Handling
A deadlock occurs when a set of processes is permanently blocked because each holds a resource and waits for another held within the set.
Four Coffman necessary conditions must hold simultaneously:
1. Mutual Exclusion: At least one resource is non-shareable.
2. Hold and Wait: A process holds at least one resource while waiting for additional resources.
3. No Preemption: Resources cannot be forcibly taken away; they must be released voluntarily.
4. Circular Wait: A closed chain of processes exists where each waits for a resource held by the next.
Banker's Algorithm performs deadlock avoidance by checking whether granting a request leaves the system in a safe state where all processes can finish.`
  },
  {
    docId: "os-virtual-memory",
    docTitle: "Operating Systems: Virtual Memory & Paging",
    subject: "Operating Systems",
    page: 2,
    content: `# Virtual Memory, Paging & TLB
Virtual memory decouples logical address space from physical RAM using fixed-size pages (logical) and frames (physical).
- Page Table & TLB: A Translation Lookaside Buffer (TLB) is a fast associative hardware cache for recent page-to-frame translations. Effective Access Time (EAT) = h * (c + m) + (1 - h) * (c + 2m), where h is TLB hit ratio, c is TLB lookup time, and m is main memory access time.
- Page Replacement Policies:
  - Optimal (Belady's): Replaces the page not used for the longest future time; theoretical lower bound on page faults.
  - FIFO: Simple queue, but suffers from Belady's Anomaly where adding more frames can increase page faults.
  - LRU (Least Recently Used): Stack-based algorithm free from Belady's Anomaly; approximates temporal locality.
- Thrashing occurs when a process spends more time paging than executing because its working set exceeds available physical frames. Working-Set Model or Page-Fault Frequency (PFF) prevents thrashing.`
  },
  {
    docId: "dbms-normalization-acid",
    docTitle: "DBMS: Normalization, Indexing & Transactions",
    subject: "DBMS",
    page: 1,
    content: `# Relational Normalization Forms
Normalization eliminates update, insertion, and deletion anomalies by decomposing relations using functional dependencies (FDs).
- 1NF (First Normal Form): Atomic attribute values; no repeating groups or multi-valued cells.
- 2NF: In 1NF and no partial dependency (no non-prime attribute depends on a proper subset of any candidate key).
- 3NF: In 2NF and no transitive dependency of non-prime attributes on a candidate key (for every X -> A, either X is a superkey or A is prime). Preserves both lossless-join and dependency preservation.
- BCNF (Boyce-Codd Normal Form): Stronger than 3NF; for every non-trivial FD X -> A, X must be a superkey. Always lossless-join, though dependency preservation is not guaranteed.

# ACID Properties & Concurrency Control
Database transactions guarantee ACID:
- Atomicity: All operations succeed or none take effect (enforced via undo logs / write-ahead logging).
- Consistency: Preserves integrity constraints from one valid state to another.
- Isolation: Concurrent transactions appear serializable; Strict Two-Phase Locking (Strict 2PL) prevents dirty reads and cascading aborts by holding exclusive locks until commit.
- Durability: Committed updates survive crashes via redo logs flushed to non-volatile storage.
B+ Trees keep all record pointers in linked leaf nodes for O(log N) lookups and fast range scans.`
  },
  {
    docId: "algo-graphs-dp",
    docTitle: "Algorithms: Graph Shortest Paths & Dynamic Programming",
    subject: "Algorithms",
    page: 1,
    content: `# Graph Shortest Path Algorithms
- Breadth-First Search (BFS): Finds shortest paths in unweighted graphs in O(V + E) time using a FIFO queue.
- Dijkstra's Algorithm: Greedy single-source shortest path for non-negative edge weights. Runs in O((V + E) log V) using a binary min-heap. Fails with negative-weight edges because greedy finalization assumes path distances never decrease.
- Bellman-Ford Algorithm: Relaxes all E edges V - 1 times in O(V * E) time. Supports negative edge weights and detects negative-weight cycles on the V-th pass.
- Floyd-Warshall Algorithm: Dynamic programming all-pairs shortest path algorithm in O(V^3) time and O(V^2) space.

# Dynamic Programming vs Greedy
Dynamic Programming (DP) solves problems with:
1. Optimal Substructure: Optimal solution is built from optimal solutions to subproblems.
2. Overlapping Subproblems: Same subproblems recur and are cached via memoization (top-down) or tabulation (bottom-up).
Example: 0/1 Knapsack cannot be solved greedily by value/weight ratio and requires O(N * W) DP, whereas Fractional Knapsack satisfies the greedy choice property in O(N log N).`
  },
  {
    docId: "ml-transformers-rag",
    docTitle: "Machine Learning & LLMs: Transformers, Attention & RAG",
    subject: "ML & LLMs",
    page: 1,
    content: `# Transformer Self-Attention Mechanism
Transformers replace sequential recurrence with parallel Scaled Dot-Product Attention:
Attention(Q, K, V) = softmax((Q * K^T) / sqrt(d_k)) * V.
Scaling by sqrt(d_k) prevents large dot products from pushing softmax into regions with tiny gradients.
Multi-Head Attention projects queries, keys, and values into h subspaces so the model attends to syntactic, semantic, and positional relationships simultaneously. Positional encodings (sinusoidal or RoPE) inject token order.

# Retrieval-Augmented Generation (RAG) & Context Engineering
RAG grounds Large Language Models (LLMs) in external up-to-date knowledge bases without retraining weights:
- Chunking & Overlap: Splitting documents at structural boundaries preserves semantic coherence.
- Hybrid Retrieval & Reranking: Combining sparse lexical search (BM25) with dense semantic embeddings via Reciprocal Rank Fusion (RRF), followed by Maximal Marginal Relevance (MMR) to reduce redundant passages.
- Evaluation Metrics: RAG systems are evaluated on Context Precision, Context Recall, Faithfulness (zero unsupported claims), and Answer Relevance.`
  },
  {
    docId: "cn-tcp-http",
    docTitle: "Computer Networks: TCP Congestion Control & HTTP",
    subject: "Computer Networks",
    page: 1,
    content: `# TCP Reliability & Congestion Control
TCP provides reliable, ordered, byte-stream delivery using sequence numbers, cumulative ACKs, and a 3-way handshake (SYN, SYN-ACK, ACK).
Congestion Control prevents network collapse using congestion window (cwnd) and slow-start threshold (ssthresh):
- Slow Start: cwnd doubles every RTT (exponential growth) until reaching ssthresh.
- Congestion Avoidance: Linear AIMD growth (+1 MSS per RTT) once cwnd >= ssthresh.
- Fast Retransmit & Fast Recovery: 3 duplicate ACKs signal packet loss without waiting for timeout, halving cwnd instead of resetting to 1 MSS.

# DNS & HTTPS Security
DNS resolves domain names to IP addresses hierarchically (Root -> TLD -> Authoritative). HTTPS secures HTTP over TLS 1.3, using asymmetric certificates for authentication and ephemeral Diffie-Hellman key exchange (ECDHE) to establish forward-secret symmetric session keys.`
  }
];

/**
 * Pure-JS PDF text extractor for simple uncompressed/FlateDecode PDFs
 * plus UTF-8 plain text / Markdown support (zero native binary deps).
 */
export function extractTextFromUpload(filename, base64Content) {
  const buf = Buffer.from(base64Content, "base64");
  const lower = filename.toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    const text = buf.toString("utf8").trim();
    if (!text) throw new Error(`Uploaded file '${filename}' is empty.`);
    return [{ page: 1, text }];
  }

  if (!lower.endsWith(".pdf")) {
    throw new Error(`Unsupported file type for '${filename}'. Upload .pdf, .md, or .txt notes.`);
  }

  const latin = buf.toString("latin1");
  const extractedStreams = [];
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  let match;

  while ((match = streamRegex.exec(latin)) !== null) {
    let raw = Buffer.from(match[1], "latin1");
    try {
      raw = zlib.inflateSync(raw);
    } catch {
      // Stream may already be uncompressed plain text operators
    }
    const content = raw.toString("latin1");
    const textChunks = [];
    const tjRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let tm;
    while ((tm = tjRegex.exec(content)) !== null) {
      textChunks.push(
        tm[1]
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "")
          .replace(/\\\(/g, "(")
          .replace(/\\\)/g, ")")
          .replace(/\\\\/g, "\\")
      );
    }
    if (textChunks.length) {
      extractedStreams.push(textChunks.join(" "));
    }
  }

  const combined = extractedStreams.join("\n").replace(/\s{2,}/g, " ").trim();
  if (combined.length < 20) {
    throw new Error(
      `Could not extract readable text from '${filename}'. Ensure it is a text-based PDF (or upload .md / .txt study notes).`
    );
  }
  return [{ page: 1, text: combined }];
}
