function showGameError(error) {
    console.error(error);
    const chinese = document.documentElement.lang.startsWith("zh");
    const message = document.getElementById("message");
    if (error && error.name === "GameDataError") {
        message.textContent = chinese ? "游戏资源下载中断。" : "The game download was interrupted. ";
    } else {
        message.textContent = chinese ? "游戏启动失败。" : "The game could not start. ";
    }
    const retry = document.createElement("button");
    retry.textContent = chinese ? "重新加载" : "Reload";
    retry.onclick = () => location.reload();
    message.append(retry);
}
function initRenderJS(instance) {
    const canvas = document.getElementById("theCanvas");
    function fit() {
        const scale = Math.min(innerWidth / 1280, innerHeight / 720);
        canvas.style.width = (1280 * scale) + "px";
        canvas.style.height = (720 * scale) + "px";
    }
    fit();
    addEventListener("resize", fit);
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    canvas.focus();
    function tick() {
        try {
            instance.invokeMethod("TickDotNet");
            requestAnimationFrame(tick);
        } catch (error) {
            showGameError(error);
        }
    }
    requestAnimationFrame(tick);
}
window.addEventListener("keydown", event => {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
});
const levelFile = document.createElement("input");
levelFile.type = "file";
levelFile.accept = ".level,text/plain";
levelFile.hidden = true;
document.body.append(levelFile);
const validTerrain = new Set(["Ground", "Wall", "Half", "Breakable"]);
levelFile.addEventListener("change", async () => {
    const file = levelFile.files[0];
    if (!file) return;
    try {
        if (file.size > 100000) throw new Error("Invalid level");
        const source = await file.text();
        const lines = source.trim().split(/\r?\n/);
        if (lines.length < 17 || !lines.slice(0, 17).every(line => {
            const cells = line.split("|");
            return cells.length === 25 && cells.every(cell => validTerrain.has(cell));
        })) throw new Error("Invalid level");
        for (const line of lines.slice(17)) {
            const match = /^(ammo|speed|health)\|(\d+)\|(\d+)$/.exec(line);
            if (!match || +match[2] < 1 || +match[2] > 25 || +match[3] > 16) throw new Error("Invalid power-up");
        }
        await DotNet.invokeMethodAsync("Drivers", "ImportLevel", "\n" + lines.join("\n"));
        document.getElementById("message").textContent = "";
    } catch (error) {
        console.error(error); document.getElementById("message").textContent = "Choose a valid Dualing Drivers .level file.";
    } finally {
        document.getElementById("theCanvas").focus();
    }
});
window.driversFiles = {
    open() {
        levelFile.value = "";
        levelFile.click();
    },
    save(text) {
        const url = URL.createObjectURL(new Blob([text], {type: "text/plain"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = "myLevel.level";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
};

