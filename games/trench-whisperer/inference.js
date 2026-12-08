import {Wllama} from './vendor/wllama.js';

const models = {
  chat: {repo: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file: 'qwen2.5-0.5b-instruct-q4_0.gguf', size: 428730208, hash: '7671c0c304e6ce5a7fc577bcb12aba01e2c155cc2efd29b2213c95b18edaf6ed'},
  embedding: {repo: 'AI-ModelScope/bge-small-en-v1.5-GGUF', file: 'bge-small-en-v1.5.Q4_K_M.gguf', size: 29203744, hash: 'd8c2e0e38bce043562bbc6f437c638c2538bfe02cadfe6476a01f906bfde6d40'}
};
const makeRuntime = url => new Wllama({'single-thread/wllama.wasm':url}, {suppressNativeLog: true, logger: {debug(){},log(){},warn:console.warn,error:console.error}});
const CHUNK = 1024 * 1024;
export const downloadSize = models.chat.size + models.embedding.size;

async function runtimeURL(signal) {
  const parts = await Promise.all([0,1,2,3].map(async index => {
    for (let attempt = 0; attempt < 3; attempt++) {
      signal.throwIfAborted();
      try {
        const url = new URL('vendor/wllama-' + index + '.bin', import.meta.url);
        const r = await fetch(url, {signal:AbortSignal.any([signal, AbortSignal.timeout(45000)]), cache:attempt ? 'reload' : 'default'});
        const part = await r.blob();
        if (!r.ok || part.size !== 539685) throw new Error('Incomplete browser runtime.');
        return part;
      } catch (err) {if (signal.aborted || attempt === 2) throw err;}
    }
  }));
  return URL.createObjectURL(new Blob(parts, {type:'application/wasm'}));
}

// Each part can be resumed on a later visit. Range URLs are unique for HTTP caches.
async function getModel(model, onPart, signal) {
  const chunks = Array(Math.ceil(model.size / CHUNK));
  let cursor = 0;
  let cache;
  try { cache = await caches.open('trenchwhisperer-models-v1'); } catch {}
  const origin = 'https://modelscope.cn/models/' + model.repo + '/resolve/master/' + model.file;
  async function getPart(i) {
    const start = i * CHUNK, end = Math.min(model.size, start + CHUNK) - 1;
    const size = end - start + 1;
    const key = new URL('cached-weights/' + model.hash + '/' + start + '-' + end, import.meta.url).href;
    let cached;
    try { cached = await cache?.match(key); } catch {}
    if (cached) {
      const part = await cached.blob();
      if (part.size === size) return part;
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      signal.throwIfAborted();
      try {
        const timeout = AbortSignal.timeout(90000);
        const response = await fetch(origin + '?part=' + start, {
          headers: {Range: 'bytes=' + start + '-' + end},
          signal: AbortSignal.any([signal, timeout]), referrerPolicy: 'no-referrer'
        });
        if (response.status !== 206) throw new Error('Model download HTTP ' + response.status);
        const part = await response.blob();
        if (part.size !== size) throw new Error('Incomplete model download.');
        try { await cache?.put(key, new Response(part)); } catch {}
        return part;
      } catch (e) { if (attempt === 3 || signal.aborted) throw e; }
    }
  }
  async function download() {
    while (cursor < chunks.length) {
      const index = cursor++;
      signal.throwIfAborted();
      chunks[index] = await getPart(index);
      onPart(chunks[index].size);
    }
  }
  await Promise.all(Array.from({length: 10}, download));
  return new Blob(chunks);
}

export class LocalBackend {
  async start(scenario, progress, signal) {
    let total = 0;
    const update = n => progress('download', (total += n) / downloadSize);
    const generator = await getModel(models.chat, update, signal);
    const embedding = await getModel(models.embedding, update, signal);
    signal.throwIfAborted();
    progress('loading');
    const url = await runtimeURL(signal);
    try {
      this.chat = makeRuntime(url);
      this.encoder = makeRuntime(url);
      await this.chat.loadModel([generator], {n_ctx: 2048, n_batch: 128, n_threads: 1});
      await this.encoder.loadModel([embedding], {n_ctx: 512, n_batch: 512, n_threads: 1, embeddings: true, pooling_type: 'LLAMA_POOLING_TYPE_CLS'});
    } finally {URL.revokeObjectURL(url);}
    if (!scenario.vectors) {
      this.vectors = [];
      for (const chunk of scenario.chunks) {
        this.vectors.push(await this.encoder.createEmbedding(chunk));
      }
    } else {
      this.vectors = scenario.vectors;
    }
  }
  async embed(text) { return this.encoder.createEmbedding(text); }
  async complete(messages, max, signal, update) {
    return this.chat.createChatCompletion(messages, {
      nPredict: max, sampling: {temp: max < 10 ? 0 : 0.55, top_p: 0.85, penalty_repeat: 1.12},
      abortSignal: signal, onNewToken: update ? (_token, _piece, current) => update(current) : undefined
    });
  }
  async close() {
    await Promise.allSettled([this.encoder, this.chat].filter(m => m?.isModelLoaded()).map(m => m.exit()));
  }
}

export class OnlineBackend {
  constructor(settings) {
    this.settings = settings;
    const url = new URL(settings.base);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) || url.username || url.password || url.search || url.hash)
      throw new Error('Enter an HTTPS API base URL or a local server.');
    this.base = url.href.replace(/\/$/, '');
  }
  async request(path, body, signal) {
    const headers = {'Content-Type': 'application/json'};
    if (this.settings.key) headers.Authorization = 'Bearer ' + this.settings.key;
    const r = await fetch(this.base + path, {method:'POST', headers, signal, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer', body:JSON.stringify(body)});
    if (!r.ok) throw new Error('Model service HTTP ' + r.status);
    return r.json();
  }
  async start(scenario, progress, signal) {
    progress('loading');
    const result = await this.request('/embeddings', {model:this.settings.embedding, input:scenario.chunks}, signal);
    this.vectors = result.data.sort((a,b) => a.index - b.index).map(row => row.embedding);
    if (this.vectors.length !== scenario.chunks.length || !this.vectors[0]?.length) throw new Error('Invalid embeddings response.');
  }
  async embed(text, signal) {
    const r = await this.request('/embeddings', {model:this.settings.embedding, input:text}, signal);
    return r.data[0].embedding;
  }
  async complete(messages, max, signal) {
    const r = await this.request('/chat/completions', {model:this.settings.model, messages, max_tokens:max < 10 ? 12 : max}, signal);
    const value = r.choices?.[0]?.message?.content;
    if (typeof value !== 'string' || !value.trim()) throw new Error('Empty model reply.');
    return value;
  }
  async close() { this.settings.key = ''; }
}

export function closestChunks(chunks, matrix, query) {
  const norm = v => Math.sqrt(v.reduce((s,x) => s + x*x, 0));
  const q = norm(query);
  if (!q || matrix.some(v => v.length !== query.length)) throw new Error('Incompatible embedding vectors.');
  const ranked = matrix.map((v,index) => ({index, score:v.reduce((s,x,k) => s + x*query[k],0)/(q*norm(v) || 1)}));
  return ranked.sort((a,b) => b.score-a.score).slice(0,3).map(row => chunks[row.index]);
}

// Fit one relevant fact per retrieved passage into the small model's prompt.
export function shortContext(chunks, question) {
  const words = new Set((question.toLowerCase().match(/[a-z]{3,}/g) || []).filter(s=>!['are','you','the','and','what','your','for','have','can','will','with','from','they','how','that'].includes(s)));
  const seen = new Set();
  return chunks.map(chunk => {
    const facts = chunk.split('\n').filter(s => s.startsWith('- ')).map(s=>s.slice(2).trim()).filter(s=>!seen.has(s));
    const rank = text => (text.toLowerCase().match(/[a-z]{3,}/g) || []).reduce((sum,t)=>sum+(words.has(t)?1:0),0);
    const fact = facts.sort((a,b) => rank(b)-rank(a))[0] || '';
    seen.add(fact);
    return fact;
  }).filter(Boolean).join('\n');
}
