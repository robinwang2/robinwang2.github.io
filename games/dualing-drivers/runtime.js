const driversArchive = {
    bytes: 2992608,
    chunkBytes: 131072,
    directory: "chunks/91c26047b246/"
};

async function fetchGameChunk(index, length) {
    const name = String(index).padStart(2, "0") + ".bin";
    for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        try {
            const response = await fetch(driversArchive.directory + name, {
                signal: controller.signal,
                cache: attempt ? "reload" : "default"
            });
            if (!response.ok) throw new Error("Game data HTTP " + response.status);
            const bytes = await response.arrayBuffer();
            if (bytes.byteLength !== length) throw new Error("Incomplete game data " + name);
            return bytes;
        } catch (error) {
            if (attempt === 2) {
                const failure = new Error("Could not load game data " + name, {cause: error});
                failure.name = "GameDataError";
                throw failure;
            }
        } finally {
            clearTimeout(timer);
        }
        await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
    }
}

async function startDrivers() {
    const {bytes, chunkBytes} = driversArchive;
    const chunks = new Array(Math.ceil(bytes / chunkBytes));
    const status = document.getElementById("app");
    let chinese = navigator.language.toLowerCase().startsWith("zh");
    try {
        const language = localStorage.getItem("site-language");
        if (language) chinese = language.startsWith("zh");
    } catch {}
    document.documentElement.lang = chinese ? "zh-Hans" : "en";
    let received = 0;
    let next = 0;
    const progress = () => {
        const percent = Math.floor(100 * received / bytes);
        status.textContent = chinese ? "正在加载《斗杀驾驶员》 " + percent + "%" : "Loading Dualing Drivers · " + percent + "%";
    };
    progress();
    async function worker() {
        while (next < chunks.length) {
            const index = next++;
            const length = Math.min(chunkBytes, bytes - index * chunkBytes);
            chunks[index] = await fetchGameChunk(index, length);
            received += length;
            progress();
        }
    }
    await Promise.all(Array.from({length: 4}, worker));
    status.textContent = chinese ? "正在启动游戏…" : "Starting game…";
    const stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream("gzip"));
    const data = new Uint8Array(await new Response(stream).arrayBuffer());
    const headerSize = new DataView(data.buffer).getUint32(0, true);
    const start = 4 + headerSize;
    const files = JSON.parse(new TextDecoder().decode(data.subarray(4, start)));
    await Blazor.start({
        loadBootResource(type, name) {
            const file = files[name];
            if (file) {
                const begin = start + file[0];
                return Promise.resolve(new Response(data.subarray(begin, begin + file[1]), {
                    headers: { "Content-Type": "application/wasm" }
                }));
            }
        }
    });
}
