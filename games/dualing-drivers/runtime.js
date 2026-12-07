// The original game and .NET assemblies share a compressed archive to reduce the number of requests.
async function startDrivers() {
    const response = await fetch("game-data.bin");
    if (!response.ok) throw new Error("Could not load Dualing Drivers.");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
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
