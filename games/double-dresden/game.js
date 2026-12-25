const viewport = document.querySelector("#viewport");
const stage = document.querySelector("#stage");
const controls = document.querySelector("#controls");
const ctx = document.querySelector("canvas").getContext("2d");
const loadMessage = document.querySelector("#loading");
const audioToggle = document.querySelector("#audio");
const names = ["Revolver", "Victim", "Change machine", "Bloodstain", "Footprints", "Broken window", "Vent"];
const images = new Map();
const masks = new Map();
const audioClips = new Map();
let game, room = "rOpening", nodeId = "root", line = 0, choosing = false, modal = null;
let notesOpen = false, confirmed = false, sound = true, drag = null, notebookDrag = null, waveStart = 0;
let feedback = "", feedbackTimer, hover = -1, keyboardTimer;
const visited = new Set(), found = new Set(), threads = new Map();
const tutorials = {
  rInvestigation: [
    "Welcome to the Investigation scene. Click on clues to learn about what happened here. If you're not sure what could be useful, try identifying clues using your Thaumaturgy by clicking the silver pentacle.",
    "Once you've investigated a few clues, use the notepad button at the top right to continue to the case review screen.",
    "Press the question mark button at any time if you need to review the instructions for the current screen."
  ],
  rCaseReview: [
    "This is your Case Review. All the information you've collected will appear here.",
    "Click a photo to review the evidence. Open the notebook for the facts you have collected.",
    "Drag a thread from one photo to another to make a connection. You have enough thread for four connections.",
    "Right-click a thread to remove it, or open the notebook and select Remove thread.",
    "Use the magnifying glass to return to the laundromat. Select the arrow when you are ready to speak to the witness."
  ]
};
function fit() {
  stage.style.setProperty("--fit", Math.min(viewport.clientWidth / 1920, viewport.clientHeight / 1080));
}
new ResizeObserver(fit).observe(viewport);
audioToggle.onclick = () => {
  sound = !sound;
  audioToggle.textContent = sound ? "Sound on" : "Sound off";
  audioToggle.setAttribute("aria-pressed", String(sound));
  if (!sound) for (const clip of audioClips.values()) clip.pause();
};
function play(name) {
  if (!sound) return;
  if (!audioClips.has(name)) audioClips.set(name, new Audio("audio/" + name + (name === "camera" ? ".mp3" : ".wav")));
  const clip = audioClips.get(name);
  clip.currentTime = 0;
  clip.volume = name.startsWith("keyboard") ? .16 : .45;
  clip.play().catch(() => {});
}
function sprite(n, x, y, sx = 1, sy = 1, angle = 0) {
  const s = game.sprites[n];
  ctx.save(); ctx.translate(x, y); ctx.rotate(-angle * Math.PI / 180); ctx.scale(sx, sy);
  ctx.drawImage(images.get(n), -s.ox, -s.oy); ctx.restore();
}
function story() { return (room === "rOpening" ? game.opening : game.interview)[nodeId]; }
const roomPack = {rOpening:"opening",rInvestigation:"scene",rCaseReview:"board",rInterrogation:"witness",rEnd:"witness"};
const pendingPacks = new Map(), readyPacks = new Set();
let loading = false;
function loadError(retry) {
  loadMessage.hidden = false;
  loadMessage.replaceChildren("The connection was interrupted. ");
  const b = element("button", "", "Retry", loadMessage); b.onclick = retry;
}
async function enter(roomId) {
  const pack = roomPack[roomId];
  if (!readyPacks.has(pack)) {
    loading = true; controls.replaceChildren(); loadMessage.hidden = false; loadMessage.textContent = "Opening the case…";
    try { await loadPack(pack); }
    catch { loadError(() => enter(roomId)); return; }
    loading = false; loadMessage.hidden = true;
  }
  room = roomId; drag = null; notebookDrag = null; notesOpen = false; confirmed = false; hover = -1;
  feedback = ""; clearTimeout(feedbackTimer); modal = null; choosing = false;
  if (room === "rInterrogation" || room === "rOpening") beginNode("root");
  else if (tutorials[room] && !visited.has(room)) openText(tutorials[room]);
  else render();
  visited.add(room);
  if (room==="rInvestigation") loadPack("board").catch(()=>{});
  if (room==="rCaseReview") loadPack("witness").catch(()=>{});
}
function openText(lines) { modal = {lines, at:0}; render(); }
function advanceModal() {
  if (++modal.at >= modal.lines.length) modal = null;
  render();
}
function beginNode(id) {
  clearInterval(keyboardTimer);
  nodeId = id; line = 0; choosing = false;
  if (room === "rOpening" && id === "second") {
    play("screaming"); setTimeout(() => play("gun_shot"), 500); setTimeout(() => play("glass_broken"), 1000);
  }
  if (room === "rInterrogation") {
    let remaining = story().text.split(/\s+/).length;
    keyboardTimer = setInterval(() => { if (!remaining--) clearInterval(keyboardTimer); else play("keyboard_" + (1 + remaining % 5)); }, 100);
  }
  render();
}
function advanceStory() {
  const node = story();
  if (++line < node.text.split("&").length) {render();return;}
  if (node.hasChoices) {choosing = true;render();return;}
  if (!node.followup.length) {clearInterval(keyboardTimer);enter(room === "rOpening" ? "rInvestigation" : "rEnd");return;}
  beginNode(node.followup[0].ID);
}
function keyFor(a,b) { return [Math.min(a,b),Math.max(a,b)].join("-"); }
function unlocked(req) {
  if (!req.length || req[0] === -1) return true;
  return req.length === 1 ? found.has(req[0]) : threads.has(keyFor(...req));
}
function inspect(id) {
  if (room === "rInvestigation") {found.add(id);play("camera");}
  openText(game.case.clickedText.find(c => c.id === id).text.split("&"));
}
function notify(message) {
  feedback = message; clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {feedback="";render();}, 3200);
  render();
}
function connect(a,b) {
  const key = keyFor(a,b);
  if (threads.has(key)) return notify("These clues are already connected.");
  if (threads.size >= 4) return notify("Out of thread. Remove a connection in your notebook to try another.");
  const fact = game.case.connections.find(c => keyFor(c.from,c.to) === key);
  if (fact) {threads.set(key,fact); play("connection"); openText([fact.text]);}
}
function disconnect(key) { threads.delete(key);play("cancel_connection");render(); }
function point(event) {
  const rect = stage.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*1920/rect.width,y:(event.clientY-rect.top)*1080/rect.height};
}
function visible() {
  return game.rooms[room].filter(i => room !== "rCaseReview" || i.kind !== "clue" || found.has(i.id));
}
function hitClue(p) {
  for (const item of visible().filter(i => i.kind === "clue").reverse()) {
    const s = game.sprites[item.sprite], rad = item.angle*Math.PI/180;
    const dx = p.x-item.x, dy = p.y-item.y;
    const x = Math.floor((dx*Math.cos(rad)-dy*Math.sin(rad))/item.sx+s.ox);
    const y = Math.floor((dx*Math.sin(rad)+dy*Math.cos(rad))/item.sy+s.oy);
    if (x>=0 && y>=0 && x<s.w && y<s.h && masks.get(item.sprite)[y*s.w+x]>30) return item;
  }
  return null;
}
function spot(id) {return game.rooms.rCaseReview.find(i=>i.kind==="clue" && i.id===id);}
function drawThread(a,b) {
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineWidth=8;ctx.strokeStyle="#4d2330";ctx.stroke();
  ctx.lineWidth=4;ctx.strokeStyle="#da6674";ctx.stroke();
}
function draw() {
  ctx.clearRect(0,0,1920,1080);
  for (const item of visible()) {
    if (item.kind==="clue" && (item.id===hover || (room==="rInvestigation" && performance.now()-waveStart<1600 && waveStart>0))) {
      ctx.save();ctx.shadowColor="#ba9fff";ctx.shadowBlur=22;
      sprite(item.sprite,item.x,item.y,item.sx,item.sy,item.angle);ctx.restore();
    }
    sprite(item.sprite,item.x,item.y,item.sx,item.sy,item.angle);
  }
  if (room==="rCaseReview") {
    for (const f of threads.values()) drawThread(spot(f.from),spot(f.to));
    if(drag) drawThread(spot(drag.id),drag.end);
    sprite("sThreadball",625,115);
    ctx.fillStyle="#fff";ctx.font="40px Case,Georgia";ctx.fillText("× "+(4-threads.size),735,170);
    sprite("sButtonContinueInactive",1560,10);sprite("sButtonInvestigationActive",1670,10);
    sprite("sButtonHelpInactive",1775,10);sprite("sNotebook",50,notesOpen?-50:900,1.2,1.2,1);
  }
  if (room==="rInvestigation") {
    sprite("sButtonThaumaturgyInactive",1225,5);
    sprite(found.size>=2 ? "sButtonCaseReviewActive" : "sButtonCaseReviewInactive",1670,10);
    sprite("sButtonHelpInactive",1775,10);
  }
  if ((room==="rOpening" || room==="rInterrogation") && !choosing && !modal) {
    const who=story().character;
    if (who==="dresden") sprite("sPortraitDresden",300,770,1.5,1.5);
    if (who==="petra") sprite("sPortraitWitness",1500,770,-1.5,1.5);
    sprite(who ? "sTextbox" : "sTextboxNarration",60,650);
  }
  if (choosing) sprite("sTextChoices",120,75,1.5,1.5);
  if (modal || room==="rEnd") sprite("sTextboxNarration",60,650);
}
function element(tag,cls,text,parent=controls) {
  const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;parent.append(el);return el;
}
function hotspot(label,x,y,w,h,onClick) {
  const el=element("button","hotspot");el.setAttribute("aria-label",label);el.title=label;
  Object.assign(el.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});el.onclick=onClick;return el;
}
function speech(text,speaker,action,label="Continue") {
  const b=element("button","advance");b.onclick=action;
  if(speaker)element("span","speaker",speaker.toUpperCase(),b);
  element("span","speech",text,b);element("span",label==="Play again"?"next ui-repeat":"next ui-continue",label,b);
}
function toggleNotebook() {notesOpen=!notesOpen;render();}
function notebook() {
  const grip=hotspot(notesOpen?"Close notebook":"Open notebook",50,notesOpen?0:900,825,notesOpen?85:180,toggleNotebook);
  grip.onpointerdown=e=>{notebookDrag={y:point(e).y,open:notesOpen};grip.setPointerCapture(e.pointerId);};
  grip.onpointerup=e=>{if(!notebookDrag)return;const d=point(e).y-notebookDrag.y;notebookDrag=null;
    if(Math.abs(d)>60){grip.onclick=null;notesOpen=d<0;render();}};
  if(!notesOpen)return;
  const list=element("section");list.id="notes";list.setAttribute("aria-label","Investigation notebook");
  element("h2","","Case notes",list);
  for(const c of game.case.clues.filter(c=>found.has(c.id))) {
    const p=element("p","","",list),b=element("button","",c.text,p);b.onclick=()=>inspect(c.id);
    b.onpointerenter=()=>{hover=c.id;draw();};b.onpointerleave=()=>{hover=-1;draw();};
  }
  for(const [key,f] of threads) {const p=element("p","","",list);element("span","",f.text+" ",p);element("button","remove","Remove thread",p).onclick=()=>disconnect(key);}
}
function doContinue() {
  if(confirmed)enter("rInterrogation");
  else{confirmed=true;openText(["Continuing on will mean leaving this investigation. Are you sure you have all the information you'll need?","Click the button again when you're certain you're ready to continue."]);}
}
function render() {
  controls.replaceChildren();draw();stage.dataset.room=room;
  if(modal){speech(modal.lines[modal.at],"",advanceModal);return;}
  if(room==="rEnd"){speech("This is the current end of the demo. Thank you for playtesting!","",()=>location.reload(),"Play again");return;}
  if(choosing){
    story().followup.filter(f=>unlocked(f.requiredFact)).forEach((f,i)=>{
      const b=element("button","option",f.display);b.style.top=(142+100*i)+"px";b.onclick=()=>beginNode(f.ID);
    });return;
  }
  if(room==="rOpening" || room==="rInterrogation"){speech(story().text.split("&")[line],story().character,advanceStory);return;}
  // Keyboard focus follows the same evidence objects that pointer picking tests by alpha.
  for(const i of visible().filter(i=>i.kind==="clue")){
    const s=game.sprites[i.sprite];
    const b=hotspot(names[i.id],i.x-s.ox*i.sx,i.y-s.oy*i.sy,s.w*i.sx,s.h*i.sy,()=>inspect(i.id));
    b.style.pointerEvents="none";
    if(room==="rCaseReview")b.onkeydown=e=>{
      if(e.key===" "){e.preventDefault();if(!drag){drag={id:i.id,end:spot(i.id)};notify("Select another photo with Tab, then press Space to connect.");}else{const id=drag.id;drag=null;if(id!==i.id)connect(id,i.id);else render();}}
    };
  }
  if(room==="rInvestigation"){
    hotspot("Thaumaturgy · reveal clues",1242,16,117,117,()=>{waveStart=performance.now();draw();setTimeout(draw,1660);});
    const b=hotspot("Case review",1687,24,109,107,()=>enter("rCaseReview"));b.disabled=found.size<2;
  }else{
    hotspot("Speak to the witness",1576,24,109,107,doContinue);
    hotspot("Return to the investigation",1687,24,109,107,()=>enter("rInvestigation"));
    notebook();
  }
  hotspot("Help",1793,24,109,107,()=>openText(tutorials[room]));
  if(feedback){const box=element("div","",feedback);box.id="feedback";box.setAttribute("role","status");}
}
function canPick(){return !loading && !modal && (room==="rInvestigation"||room==="rCaseReview");}
stage.addEventListener("pointerdown",event=>{
  if(!canPick() || event.target!==ctx.canvas || event.button!==0)return;
  const pos=point(event),item=hitClue(pos);if(!item)return;
  drag={id:item.id,start:pos,end:pos};stage.setPointerCapture(event.pointerId);
});
stage.addEventListener("pointermove",event=>{
  if(!canPick())return;
  const p=point(event);
  if(drag && drag.start){drag.end=p;draw();return;}
  const id=event.target===ctx.canvas ? hitClue(p)?.id??-1 : -1;
  if(id!==hover){hover=id;ctx.canvas.style.cursor=id>=0?"pointer":"";draw();}
});
stage.addEventListener("pointerup",event=>{
  if(!drag || !drag.start)return;
  const from=drag.id,to=hitClue(point(event));drag=null;
  if(to?.id===from)inspect(from);
  else if(to && room==="rCaseReview")connect(from,to.id);
  else draw();
});
stage.addEventListener("pointercancel",()=>{drag=null;if(game)draw();});
stage.addEventListener("contextmenu",event=>{
  if(!canPick() || room!=="rCaseReview")return;event.preventDefault();
  const p=point(event);
  for(const [key,f] of threads){
    const a=spot(f.from),b=spot(f.to),dx=b.x-a.x,dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
    if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<22){disconnect(key);break;}
  }
});
window.addEventListener("keydown",e=>{
  if(!game)return;
  if(e.key==="Escape" && canPick()){drag=null;if(room==="rCaseReview")enter("rInvestigation");else if(found.size>=2)enter("rCaseReview");}
  // If the stage itself has focus, Tab opens the notebook as in the desktop build.
  if(e.key==="Tab" && room==="rCaseReview" && !modal && document.activeElement===document.body){e.preventDefault();toggleNotebook();controls.querySelector("#notes button, [aria-label='Open notebook']")?.focus();}
  if((e.key===" "||e.key==="Enter") && document.activeElement===document.body){
    const b=controls.querySelector(".advance");if(b){e.preventDefault();b.click();}
  }
});
async function fetchPart(url) {
  for(let attempt=0;attempt<4;attempt++) {
    try {
      const res=await fetch(url,{signal:AbortSignal.timeout(25000)});
      if(!res.ok)throw Error("Asset HTTP "+res.status);
      return await res.text();
    } catch(error) {
      if(attempt===3)throw error;
      await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
    }
  }
}
function loadPack(name) {
  if(pendingPacks.has(name))return pendingPacks.get(name);
  const counts={opening:2,scene:3,board:4,witness:1};
  const promise=(async()=>{
    const pieces=await Promise.all(Array.from({length:counts[name]},(_,i)=>fetchPart("art/"+name+"-"+i+".bin")));
    const sprites=JSON.parse(pieces.join(""));
    const clueSprites=new Set(game.rooms.rCaseReview.concat(game.rooms.rInvestigation).filter(i=>i.kind==="clue").map(i=>i.sprite));
    await Promise.all(Object.entries(sprites).map(async ([n,bytes])=>{
      const img=new Image();img.src="data:image/webp;base64,"+bytes;await img.decode();images.set(n,img);
      if(clueSprites.has(n)){
        const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
        const g=c.getContext("2d");g.drawImage(img,0,0);const data=g.getImageData(0,0,c.width,c.height).data;
        const mask=new Uint8Array(c.width*c.height);for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3];
        masks.set(n,mask);
      }
    }));
    readyPacks.add(name);
  })();
  pendingPacks.set(name,promise);
  promise.catch(()=>pendingPacks.delete(name));return promise;
}
async function start(){
  try {
    loadMessage.textContent="Opening the case…";
    game=JSON.parse(await fetchPart("case.json"));fit();await enter("rOpening");
    if(readyPacks.has("opening"))loadPack("scene").catch(()=>{});
  } catch {loadError(start);}
}
start();
