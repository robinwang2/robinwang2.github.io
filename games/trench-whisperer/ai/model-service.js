import { Wllama } from "./vendor/wllama.js";

const models = {
  chat: {
    name: "Qwen2.5 0.5B", repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
    file: "qwen2.5-0.5b-instruct-q4_0.gguf", size: 428730208,
    hash: "7671c0c304e6ce5a7fc577bcb12aba01e2c155cc2efd29b2213c95b18edaf6ed"
  },
  embedding: {
    name: "BGE Small", repo: "AI-ModelScope/bge-small-en-v1.5-GGUF",
    file: "bge-small-en-v1.5.Q4_K_M.gguf", size: 29203744,
    hash: "d8c2e0e38bce043562bbc6f437c638c2538bfe02cadfe6476a01f906bfde6d40"
  }
};
const totalBytes = models.chat.size + models.embedding.size;
const chatContext = 8192;
const chunkSize = 1024 * 1024;
// The first web release used these same verified model files, offsets and cache keys.
const cacheName = "trenchwhisperer-models-v1";
const cacheRoot = new URL("/games/trench-whisperer/cached-weights/", location.origin);
const runtimeFiles = Array.from({ length: 4 }, (_, i) => new URL("./vendor/wllama-" + i + ".bin", import.meta.url));

function progress(value, message) {
  window.dispatchEvent(new CustomEvent("trench-model-progress", {detail: {progress: value, message}}));
}

async function fetchPart(url, size, signal, headers) {
  for (let attempt = 0; attempt < 4; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(url, {
        headers, signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
        cache: attempt ? "reload" : "default", referrerPolicy: "no-referrer"
      });
      if (!response.ok || (headers?.Range && response.status !== 206)) {
        throw new Error("Download failed (HTTP " + response.status + ").");
      }
      const part = await response.blob();
      if (part.size !== size) throw new Error("Incomplete file segment.");
      return part;
    } catch (error) {
      if (signal.aborted || attempt === 3) throw error;
    }
  }
}

async function loadWeights(model, onPart, signal) {
  let cache;
  try {cache = await caches.open(cacheName);} catch { /* Private browsing may limit persistent storage. */ }
  const origin = "https://modelscope.cn/models/" + model.repo + "/resolve/master/" + model.file;
  const chunks = Array(Math.ceil(model.size / chunkSize));
  let next = 0;
  async function download() {
    while (next < chunks.length) {
      signal.throwIfAborted();
      const i = next++, start = i * chunkSize, end = Math.min(start + chunkSize, model.size) - 1;
      const size = end - start + 1;
      const key = new URL(model.hash + "/" + start + "-" + end, cacheRoot);
      let part;
      try {part = await (await cache?.match(key))?.blob();} catch {}
      if (part?.size !== size) {
        part = await fetchPart(origin + "?part=" + start, size, signal, {Range: "bytes=" + start + "-" + end});
        try {await cache?.put(key, new Response(part));} catch {}
      }
      chunks[i] = part;
      onPart(part.size, model.name);
    }
  }
  await Promise.all(Array.from({length: 10}, download));
  return new Blob(chunks);
}

let readyPromise;
async function loadModels() {
  const controller = new AbortController(), signal = controller.signal;
  let chat, embedding, wasmUrl, loaded = 0;
  try {
    progress(0, "Loading Qwen and BGE (458 MB on first use)");
    function onPart(size, name) {
      loaded += size;
      progress(loaded / totalBytes, "Loading " + name + " · " + Math.floor(100 * loaded / totalBytes) + "%");
    }
    const chatWeights = await loadWeights(models.chat, onPart, signal);
    const encoderWeights = await loadWeights(models.embedding, onPart, signal);
    progress(null, "Starting the models…");
    const wasmParts = await Promise.all(runtimeFiles.map(url => fetchPart(url, 539685, signal)));
    wasmUrl = URL.createObjectURL(new Blob(wasmParts, {type:"application/wasm"}));
    function runtime() {
      return new Wllama({"single-thread/wllama.wasm": wasmUrl}, {suppressNativeLog: true,
        logger: {debug(){}, log(){}, warn: console.warn, error: console.error}});
    }
    chat = runtime();
    embedding = runtime();
    await chat.loadModel([chatWeights], {n_ctx: chatContext, n_batch: 192, n_threads: 1});
    await embedding.loadModel([encoderWeights],
      {n_ctx: 512, n_batch: 512, n_threads: 1, embeddings: true, pooling_type: "LLAMA_POOLING_TYPE_CLS"});
    progress(1, "Ready");
    return {chat,embedding};
  } catch (error) {
    controller.abort();
    await Promise.allSettled([chat, embedding].filter(Boolean).map(engine => engine.exit()));
    readyPromise = undefined;
    throw error;
  } finally {
    if (wasmUrl) URL.revokeObjectURL(wasmUrl);
  }
}

function ready() {
  if (!readyPromise) readyPromise = loadModels();
  return readyPromise;
}

// Unity builds the knowledge index before it evaluates the player's first message.
// Cache only that startup phase so all player queries still use live BGE inference.
let indexedHashes = new Set();
let knowledgeTable;
async function indexedEmbedding(input) {
  const seen = indexedHashes;
  if (!seen) return null;
  try {
    knowledgeTable ??= fetch(new URL("./knowledge-embeddings.json", import.meta.url))
      .then(response => response.ok ? response.json() : null).catch(() => null);
    const table = await knowledgeTable;
    if (table?.modelHash !== models.embedding.hash) return null;
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input)));
    const key = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
    const entry = table.entries[key];
    if (!entry || seen.has(key)) return null;
    const bytes = Uint8Array.from(atob(entry), c => c.charCodeAt(0));
    if (bytes.length !== 384 * 4) return null;
    const data = new DataView(bytes.buffer);
    const embedding = Array.from({length:384}, (_, i) => data.getFloat32(i * 4, true));
    if (!embedding.every(Number.isFinite)) return null;
    seen.add(key);
    if (seen.size === Object.keys(table.entries).length) indexedHashes = null;
    return embedding;
  } catch {
    return null;
  }
}

// A single llama context cannot evaluate two prompts at the same time.
const queues = {chat: Promise.resolve(), embedding: Promise.resolve()};
function enqueue(key, operation) {
  const result = queues[key].then(operation);
  queues[key] = result.catch(() => {});
  return result;
}

function samplingFrom(payload) {
  const fields = {
    temperature: "temp", topK: "top_k", topP: "top_p", minP: "min_p", typicalP: "typical_p",
    repeatPenalty: "penalty_repeat", repeatLastN: "penalty_last_n",
    frequencyPenalty: "penalty_freq", presencePenalty: "penalty_present"
  };
  const settings = {};
  for (const [key, name] of Object.entries(fields)) {
    if (Number.isFinite(payload[key])) settings[name] = payload[key];
  }
  return settings;
}

async function fitPrompt(engine, payload, signal) {
  const messages = payload.op === "chat" ? [...payload.messages] : null;
  const explicitLimit = Number.isInteger(payload.maxTokens) && payload.maxTokens > 0;
  const requested = explicitLimit ? payload.maxTokens : (messages ? 128 : null);
  // Leave room for a reply when old turns are available. The final turn can use all remaining context.
  const reserve = requested ?? 256;
  while (true) {
    signal?.throwIfAborted();
    const prompt = messages ? await engine.formatChat(messages, true) : payload.prompt;
    if (typeof prompt !== "string" || !prompt.length) throw Error("Model prompt is empty.");
    const tokens = await engine.tokenize(prompt, true);
    const space = chatContext - tokens.length - 2;
    if (messages && space < reserve) {
      const oldest = messages.findIndex((m, i) => m.role === "user" && i + 2 < messages.length && messages[i + 1].role === "assistant");
      if (oldest !== -1) {
        messages.splice(oldest, 2);
        continue;
      }
    }
    if (space < 1) throw Error("The current prompt exceeds the model's 8192-token context.");
    return {prompt, maxTokens: requested ? Math.min(space, requested) : space};
  }
}

export async function request(json, onPartialText, signal) {
  signal?.throwIfAborted();
  const payload = JSON.parse(json);
  if (!["ready", "embedding", "completion", "chat"].includes(payload.op)) throw Error("Unknown model operation.");
  const engines = await ready();
  signal?.throwIfAborted();
  if (payload.op === "ready") {
    indexedHashes = new Set();
    return JSON.stringify({ready:true});
  }
  if (payload.op === "embedding") {
    if (typeof payload.input !== "string" || !payload.input.trim()) throw Error("Embedding input is empty.");
    return enqueue("embedding", async () => {
      signal?.throwIfAborted();
      const embedding = await indexedEmbedding(payload.input) ?? await engines.embedding.createEmbedding(payload.input);
      signal?.throwIfAborted(); return JSON.stringify({embedding});
    });
  }
  indexedHashes = null;
  return enqueue("chat", async () => {
    signal?.throwIfAborted();
    // Raw desktop completions keep their original prompt. Chat messages use the model's own template.
    const {prompt, maxTokens} = await fitPrompt(engines.chat, payload, signal);
    const result = await engines.chat.createCompletion(prompt, {
      nPredict: maxTokens, sampling: samplingFrom(payload), abortSignal: signal,
      onNewToken: typeof onPartialText === "function" ? (_token, _piece, accumulated) => {
        if (!signal?.aborted) onPartialText(accumulated);
      } : undefined
    });
    signal?.throwIfAborted(); return JSON.stringify({text:result});
  });
}

window.TrenchLocalAI = Object.freeze({request, downloadSize: totalBytes});
