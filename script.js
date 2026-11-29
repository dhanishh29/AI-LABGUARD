const $=id=>document.getElementById(id);
const data={temp:27.4,humidity:54,gas:118,current:1.24};
const baseline={temp:27.4,humidity:54,gas:118,current:1.24};
const historyTemps=Array.from({length:24},(_,i)=>26.1+Math.sin(i*.58)*.65+i*.035);
let events=[],activeFilter='ALL',timer=null,eventSequence=0;
let activePPEViolations=new Set();
const lastPPEEventAt=new Map();
let objectModel=null, detectionLoop=null, detectionTimer=null, inferenceBusy=false;
const thresholds={tempWarning:33,tempDanger:38,gasWarning:220,gasDanger:300,currentWarning:2.8,currentDanger:3.5};
function toast(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2500)}
function setValue(id,value,unit){$(id).innerHTML=`${value}<span>${unit}</span>`}
function badge(id,level){const el=$(id);el.textContent=level.toUpperCase();el.className=`metric-badge ${level}`}
function classify(value,warn,danger){return value>=danger?'danger':value>=warn?'warning':'normal'}
function setRisk(level,copy){
  $('riskVisual').className=`risk-visual ${level.toLowerCase()}`;
  $('riskValue').textContent=level;$('heroStatus').textContent=level;
  $('riskIcon').textContent=level==='NORMAL'?'✓':level==='WARNING'?'!':'×';
  $('riskSub').textContent=level==='NORMAL'?'No active warning':level==='WARNING'?'Review conditions':level==='DANGER'?'Action required':'Simulated event';
  $('riskCopy').textContent=copy;
  const order=['NORMAL','WARNING','DANGER','EMERGENCY'];
  document.querySelectorAll('.risk-levels span').forEach((el,i)=>el.classList.toggle('selected',order[i]===level));
  const ring=$('.status-ring');ring.style.borderColor=level==='NORMAL'?'#cfdacf':'#e3c5c1';
  ring.querySelector('span').style.background=level==='NORMAL'?'#4d835d':'#a34b42';
}
function drawChart(){
  const min=10,max=40,h=179,w=700;
  const pts=historyTemps.map((v,i)=>[i/(historyTemps.length-1)*w,h-(v-min)/(max-min)*h]);
  $('chartPolyline').setAttribute('points',pts.map(p=>p.join(',')).join(' '));
  $('chartFill').setAttribute('d',`M0 ${h} L${pts.map(p=>p.join(' ')).join(' L')} L${w} ${h} Z`);
  $('chartDot').setAttribute('cx',pts.at(-1)[0]);$('chartDot').setAttribute('cy',pts.at(-1)[1]);
  const spark=historyTemps.slice(-12).map((v,i)=>`${i*260/11},${33-(v-min)/(max-min)*27}`).join(' ');
  $('tempSpark').setAttribute('points',spark);
}
function render(){
  setValue('tempValue',data.temp.toFixed(1),'°C');setValue('humidityValue',Math.round(data.humidity),'%');
  setValue('gasValue',Math.round(data.gas),' ppm');setValue('currentValue',data.current.toFixed(2),' A');
  $('chartCurrent').textContent=data.temp.toFixed(1)+'°C';
  $('humidityBar').style.width=Math.min(100,data.humidity)+'%';
  $('gasBar').style.width=Math.min(100,data.gas/4)+'%';
  $('currentBar').style.width=Math.min(100,data.current/4*100)+'%';
  const t=classify(data.temp,thresholds.tempWarning,thresholds.tempDanger);
  const g=classify(data.gas,thresholds.gasWarning,thresholds.gasDanger);
  const c=classify(data.current,thresholds.currentWarning,thresholds.currentDanger);
  badge('tempBadge',t);badge('humidityBadge','normal');badge('gasBadge',g);badge('currentBadge',c);
  let level='NORMAL',copy='All simulated readings are within the configured demonstration ranges.';
  if([t,g,c].includes('danger')){level='DANGER';copy='One or more simulated readings crossed a demonstration danger threshold. Verify conditions and follow approved procedures.'}
  else if([t,g,c].includes('warning')){level='WARNING';copy='A simulated reading is approaching its demonstration limit. Review the condition and confirm sensor validity.'}
  setRisk(level,copy);drawChart();
}
function renderEvents(){
  const visible=events.filter(e=>activeFilter==='ALL'||e.level===activeFilter);
  $('allCount').textContent=events.length;
  $('eventCount').textContent=`${visible.length} of ${events.length} event${events.length===1?'':'s'}`;
  $('eventRows').innerHTML=visible.length?visible.map(e=>`<tr><td><strong>${e.id}</strong></td><td>${e.time}</td><td>${e.source}</td><td>${e.description}</td><td><span class="level-pill ${e.level.toLowerCase()}">${e.level}</span></td><td>${e.status}</td></tr>`).join(''):`<tr><td colspan="6" class="empty-cell">${activeFilter==='ALL'?'No records yet. Start webcam analysis to capture predicted missing-PPE alerts.':'No records match this filter.'}</td></tr>`;
}
function nextEventId(){
  eventSequence=(eventSequence+1)%1000;
  return 'ALG-'+String(Date.now()).slice(-6)+'-'+String(eventSequence).padStart(3,'0');
}
function logEvent(level,description,source='SCENARIO SIMULATOR',status='DEMO · REVIEW'){
  events.unshift({id:nextEventId(),time:new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}),source,description,level,status});
  if(events.length>200)events.length=200;
  renderEvents();
}
function logPPEViolationRecords(detections){
  const violations=new Map();
  detections.forEach(d=>{
    const label=String(d.label||'');
    if(!label.startsWith('NO-'))return;
    const previous=violations.get(label);
    if(!previous||d.confidence>previous.confidence)violations.set(label,d);
  });
  const currentLabels=new Set(violations.keys());
  const displayNames={
    'NO-Mask':'NO MASK',
    'NO-Safety Vest':'NO SAFETY VEST',
    'NO-Hardhat':'NO HARDHAT',
    'NO-Goggles':'NO GOGGLES',
    'NO-Gloves':'NO GLOVES'
  };
  const now=Date.now();
  violations.forEach((d,label)=>{
    const lastLogged=lastPPEEventAt.get(label)||0;
    if(activePPEViolations.has(label)||now-lastLogged<20000)return;
    const confidence=(d.confidence*100).toFixed(0);
    logEvent(
      'WARNING',
      `${displayNames[label]||label.toUpperCase()} predicted at ${confidence}% confidence. Visually verify the highlighted person and required PPE.`,
      'AI PPE DETECTOR',
      'AI PREDICTION · VERIFY'
    );
    lastPPEEventAt.set(label,now);
  });
  activePPEViolations=currentLabels;
}
function tick(){
  data.temp=Math.max(25,Math.min(39,data.temp+(Math.random()-.49)*.45));
  data.humidity=Math.max(43,Math.min(66,data.humidity+(Math.random()-.5)*1.2));
  data.gas=Math.max(85,Math.min(335,data.gas+(Math.random()-.49)*8));
  data.current=Math.max(.75,Math.min(3.8,data.current+(Math.random()-.5)*.06));
  historyTemps.push(data.temp);if(historyTemps.length>24)historyTemps.shift();render();
}
function applyScenario(name){
  clearInterval(timer);
  if(name==='normal'){Object.assign(data,baseline);toast('Baseline readings restored.')}
  if(name==='warning'){Object.assign(data,{temp:30.2,humidity:56,gas:245,current:1.3});logEvent('WARNING','Gas indicator above demonstration warning threshold');toast('Warning scenario activated.')}
  if(name==='danger'){Object.assign(data,{temp:38.4,humidity:59,gas:315,current:1.7});logEvent('DANGER','High temperature and gas indicator in simulated environment');toast('Danger scenario activated.')}
  if(name==='emergency'){Object.assign(data,{temp:39,humidity:62,gas:330,current:3.7});logEvent('EMERGENCY','Multiple abnormal simulated readings detected');toast('Emergency scenario activated — simulation only.')}
  historyTemps.splice(0,historyTemps.length,...Array.from({length:24},(_,i)=>data.temp-1+Math.sin(i*.58)*.45));
  render();timer=setInterval(tick,2500);closeModal();
}
function openModal(){$('scenarioModal').classList.add('open');$('scenarioModal').setAttribute('aria-hidden','false');$('closeModal').focus()}
function closeModal(){$('scenarioModal').classList.remove('open');$('scenarioModal').setAttribute('aria-hidden','true')}
function exportCsv(){
  const header=['Event ID','Time','Source','Description','Level','Status'];
  const lines=[header,...events.map(e=>[e.id,e.time,e.source,e.description,e.level,e.status])];
  const csv=lines.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const a=document.createElement('a');a.href=url;a.download='AI-LABGUARD-incident-history.csv';a.click();URL.revokeObjectURL(url);toast('CSV incident report downloaded.');
}
function reset(){
  Object.assign(data,baseline);events=[];activeFilter='ALL';
  document.querySelectorAll('.filter').forEach(b=>b.classList.toggle('active',b.dataset.filter==='ALL'));
  historyTemps.splice(0,historyTemps.length,...Array.from({length:24},(_,i)=>26.1+Math.sin(i*.58)*.65+i*.035));
  render();renderEvents();toast('Demo reset to normal baseline.');
}
function updateClock(){
  const now=new Date();$('clock').textContent=now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  $('dateLabel').textContent=now.toLocaleDateString('en-GB',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).toUpperCase();
}

// Browser webcam + on-device ONNX PPE inference.
// Frames are processed in this browser; they are never posted to the Render server.
let activeCameraStream=null;
let inferenceCanvas=null;
const PPE_MODEL_URL='https://huggingface.co/ayushgupta7777/safetyvision-yolov8/resolve/main/v2/best_896.onnx?download=true';
const PPE_MODEL_SIZE=896;
const PPE_CLASS_THRESHOLDS={
  'Gloves':0.16,
  'Goggles':0.20,
  'Hardhat':0.18,
  'Mask':0.12,
  'NO-Gloves':0.16,
  'NO-Goggles':0.18,
  'NO-Hardhat':0.16,
  'NO-Mask':0.12,
  'NO-Safety Vest':0.12,
  'Safety Vest':0.17
};
const PPE_IOU=0.45;
const PPE_CLASSES=[
  'Fall-Detected','Gloves','Goggles','Hardhat','Mask','NO-Gloves',
  'NO-Goggles','NO-Hardhat','NO-Mask','NO-Safety Vest','No_Harness',
  'Person','Safety Vest'
];
// PPE-only classes. Exclude Person/Fall/Harness from class competition so
// they cannot suppress a PPE label at the same YOLO anchor.
const PPE_CLASS_IDS=new Set([1,2,3,4,5,6,7,8,9,12]);

const PPE_MODEL_CACHE_DB='ai-labguard-cache-v1';
const PPE_MODEL_CACHE_STORE='models';
const PPE_MODEL_CACHE_KEY='safetyvision-yolov8-ppe-v2-best-896';
let objectModelLoadPromise=null;
let objectModelWarmupPromise=null;

function openPPEModelCache(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window))return reject(new Error('IndexedDB is unavailable'));
    const request=indexedDB.open(PPE_MODEL_CACHE_DB,1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains(PPE_MODEL_CACHE_STORE))db.createObjectStore(PPE_MODEL_CACHE_STORE);
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error('Could not open local model cache'));
    request.onblocked=()=>reject(new Error('Local model cache is blocked by another tab'));
  });
}
async function readCachedPPEModel(){
  const db=await openPPEModelCache();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(PPE_MODEL_CACHE_STORE,'readonly');
    const request=tx.objectStore(PPE_MODEL_CACHE_STORE).get(PPE_MODEL_CACHE_KEY);
    request.onsuccess=()=>resolve(request.result?new Uint8Array(request.result):null);
    request.onerror=()=>reject(request.error||new Error('Could not read local model cache'));
    tx.oncomplete=()=>db.close();
    tx.onerror=()=>{db.close();reject(tx.error||new Error('Local cache read failed'))};
  });
}
async function writeCachedPPEModel(modelBytes){
  // Ask the browser to retain this site's model cache when its storage policy allows it.
  try{if(navigator.storage&&navigator.storage.persist)await navigator.storage.persist()}catch(storageError){console.warn('Persistent storage request was not granted:',storageError)}
  const db=await openPPEModelCache();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(PPE_MODEL_CACHE_STORE,'readwrite');
    tx.objectStore(PPE_MODEL_CACHE_STORE).put(modelBytes.buffer.slice(
      modelBytes.byteOffset,modelBytes.byteOffset+modelBytes.byteLength
    ),PPE_MODEL_CACHE_KEY);
    tx.oncomplete=()=>{db.close();resolve(true)};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('Could not save model locally'))};
    tx.onabort=()=>{db.close();reject(tx.error||new Error('Local model cache write was aborted'))};
  });
}

async function downloadPPEModelBytes(){
  const response=await fetch(PPE_MODEL_URL,{mode:'cors',cache:'force-cache'});
  if(!response.ok)throw new Error('Could not download the PPE model (HTTP '+response.status+').');
  const advertisedBytes=Number(response.headers.get('content-length'))||42.8*1024*1024;
  if(!response.body||!response.body.getReader){
    const buffer=await response.arrayBuffer();
    return new Uint8Array(buffer);
  }
  const reader=response.body.getReader();
  const chunks=[];
  let received=0,lastPaint=0;
  while(true){
    const part=await reader.read();
    if(part.done)break;
    if(part.value){
      chunks.push(part.value);
      received+=part.value.byteLength;
      const now=Date.now();
      if(now-lastPaint>=350){
        lastPaint=now;
        const percent=Math.min(99,Math.round(received/advertisedBytes*100));
        const receivedMb=(received/1024/1024).toFixed(1);
        const totalMb=(advertisedBytes/1024/1024).toFixed(1);
        $('visionEngineStatus').textContent='DOWNLOADING PPE MODEL · '+percent+'%';
        $('demoAlert').textContent='Downloading AI model: '+receivedMb+' MB of '+totalMb+' MB ('+percent+'%). The download is saved on this device for later visits.';
      }
    }
  }
  const modelBytes=new Uint8Array(received);
  let offset=0;
  for(const chunk of chunks){modelBytes.set(chunk,offset);offset+=chunk.byteLength}
  return modelBytes;
}

async function loadObjectModel(){
  if(objectModel)return true;
  if(objectModelLoadPromise)return objectModelLoadPromise;
  objectModelLoadPromise=(async()=>{
    if(!window.ort)throw new Error('ONNX Runtime Web did not load. Check your internet connection and refresh.');
    const ort=window.ort;
    ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
    ort.env.wasm.numThreads=1;
    ort.env.wasm.proxy=false;

    let modelBytes=null,cacheHit=false;
    try{
      modelBytes=await readCachedPPEModel();
      cacheHit=!!modelBytes;
    }catch(cacheError){
      // Local caching is an optimization only. Continue with a network download.
      console.warn('AI-LABGUARD local model cache unavailable:',cacheError);
    }

    if(modelBytes){
      $('demoAlert').textContent='Loading the saved PPE model from this device…';
      $('visionEngineStatus').textContent='LOADING SAVED ON-DEVICE PPE MODEL';
    }else{
      $('demoAlert').textContent='Downloading the PPE ONNX model (~43 MB) to this browser for first-time setup…';
      $('visionEngineStatus').textContent='DOWNLOADING ON-DEVICE PPE MODEL';
      modelBytes=await downloadPPEModelBytes();
      if(modelBytes.byteLength<1024*1024)throw new Error('The downloaded PPE model file is incomplete or invalid.');
      try{
        await writeCachedPPEModel(modelBytes);
        console.info('AI-LABGUARD PPE model saved for future visits.');
      }catch(cacheError){
        console.warn('AI-LABGUARD could not save the model locally:',cacheError);
      }
    }

    objectModel=await ort.InferenceSession.create(modelBytes,{
      executionProviders:['wasm'],
      graphOptimizationLevel:'all',
      executionMode:'sequential',
      intraOpNumThreads:1
    });
    if(!objectModel.inputNames.length||!objectModel.outputNames.length){
      objectModel=null;
      throw new Error('The downloaded ONNX model has no usable input or output.');
    }
    inferenceCanvas=document.createElement('canvas');
    inferenceCanvas.width=PPE_MODEL_SIZE;
    inferenceCanvas.height=PPE_MODEL_SIZE;
    $('visionEngineStatus').textContent=cacheHit?'SAVED PPE MODEL LOADED':'ON-DEVICE PPE MODEL LOADED';
    return true;
  })();
  try{
    return await objectModelLoadPromise;
  }catch(error){
    objectModel=null;
    objectModelLoadPromise=null;
    throw error;
  }
}

async function warmUpPPEModel(){
  if(!objectModel)return false;
  if(objectModelWarmupPromise)return objectModelWarmupPromise;
  objectModelWarmupPromise=(async()=>{
    $('visionEngineStatus').textContent='WARMING UP AI INFERENCE';
    const values=new Float32Array(3*PPE_MODEL_SIZE*PPE_MODEL_SIZE);
    const input=new window.ort.Tensor('float32',values,[1,3,PPE_MODEL_SIZE,PPE_MODEL_SIZE]);
    const output=await objectModel.run({[objectModel.inputNames[0]]:input});
    if(!output||!Object.keys(output).length)throw new Error('The PPE model warm-up returned no output.');
    $('visionEngineStatus').textContent='AI MODEL READY · WEBCAM CAN START';
    return true;
  })();
  try{
    return await objectModelWarmupPromise;
  }catch(error){
    objectModelWarmupPromise=null;
    throw error;
  }
}

async function preloadPPEModel(){
  try{
    $('visionEngineStatus').textContent='PREPARING AI MODEL IN BACKGROUND';
    $('demoAlert').className='demo-alert';
    $('demoAlert').textContent='Preparing the AI model in the background. First visit downloads about 43 MB; later visits can load the saved copy from this device.';
    await loadObjectModel();
    await warmUpPPEModel();
    $('visionEngineStatus').textContent='AI MODEL READY · WEBCAM CAN START';
    $('demoAlert').className='demo-alert';
    $('demoAlert').textContent='AI model is ready. Select “Use laptop camera” and allow camera access to begin PPE monitoring. The model is saved on this device for future visits.';
  }catch(error){
    $('visionEngineStatus').textContent='AI MODEL NEEDS INTERNET / RETRY';
    $('demoAlert').className='demo-alert warning';
    $('demoAlert').textContent='AI model is not ready yet: '+(error.message||String(error))+'. Check the internet connection, then select Use laptop camera to retry.';
  }
}

function preparePPEInput(video){
  const width=video.videoWidth,height=video.videoHeight,size=PPE_MODEL_SIZE;
  const scale=Math.min(size/width,size/height);
  const resizedWidth=Math.round(width*scale),resizedHeight=Math.round(height*scale);
  const padX=Math.floor((size-resizedWidth)/2),padY=Math.floor((size-resizedHeight)/2);
  const ctx=inferenceCanvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='rgb(114,114,114)';
  ctx.fillRect(0,0,size,size);
  ctx.drawImage(video,padX,padY,resizedWidth,resizedHeight);
  const rgba=ctx.getImageData(0,0,size,size).data;
  const plane=size*size;
  const input=new Float32Array(3*plane);
  for(let i=0,p=0;i<plane;i++,p+=4){
    input[i]=rgba[p]/255;
    input[plane+i]=rgba[p+1]/255;
    input[2*plane+i]=rgba[p+2]/255;
  }
  return {
    tensor:new window.ort.Tensor('float32',input,[1,3,size,size]),
    transform:{scale,padX,padY,width,height}
  };
}

function intersectionOverUnion(a,b){
  const x1=Math.max(a.x1,b.x1),y1=Math.max(a.y1,b.y1);
  const x2=Math.min(a.x2,b.x2),y2=Math.min(a.y2,b.y2);
  const intersection=Math.max(0,x2-x1)*Math.max(0,y2-y1);
  const areaA=Math.max(0,a.x2-a.x1)*Math.max(0,a.y2-a.y1);
  const areaB=Math.max(0,b.x2-b.x1)*Math.max(0,b.y2-b.y1);
  return intersection/Math.max(1e-9,areaA+areaB-intersection);
}

function decodePPEOutput(outputTensor,transform){
  const dims=outputTensor.dims,data=outputTensor.data;
  if(dims.length!==3)throw new Error('Unexpected model output dimensions: '+dims.join('×'));
  const channelMajor=dims[1]===17;
  if(!channelMajor && dims[2]!==17){
    throw new Error('PPE model output should contain 17 channels; received '+dims.join('×'));
  }
  const numClasses=17-4;
  const anchors=channelMajor?dims[2]:dims[1];
  if(numClasses!==PPE_CLASSES.length)throw new Error('PPE model class count mismatch: '+numClasses);
  const value=(channel,anchor)=>channelMajor
    ?data[channel*anchors+anchor]
    :data[anchor*17+channel];

  // Keep the strongest score for each supported class, even when it is
  // below the drawing threshold. This makes "no box" cases diagnosable.
  const bestScores={};
  for(const classId of PPE_CLASS_IDS)bestScores[PPE_CLASSES[classId]]=0;
  const candidates=[];
  for(let a=0;a<anchors;a++){
    // Select one strongest PPE class per anchor. Do not expand every anchor
    // into 10 separate classes: that can create a huge candidate list.
    let classId=-1,confidence=0;
    for(const c of PPE_CLASS_IDS){
      const score=value(4+c,a);
      if(score>bestScores[PPE_CLASSES[c]])bestScores[PPE_CLASSES[c]]=score;
      if(score>confidence){confidence=score;classId=c;}
    }
    if(classId<0)continue;
    const label=PPE_CLASSES[classId];
    const classThreshold=PPE_CLASS_THRESHOLDS[label]??0.20;
    if(confidence<classThreshold)continue;
    const cx=value(0,a),cy=value(1,a),bw=value(2,a),bh=value(3,a);
    const x1=Math.max(0,Math.min(transform.width,(cx-bw/2-transform.padX)/transform.scale));
    const y1=Math.max(0,Math.min(transform.height,(cy-bh/2-transform.padY)/transform.scale));
    const x2=Math.max(0,Math.min(transform.width,(cx+bw/2-transform.padX)/transform.scale));
    const y2=Math.max(0,Math.min(transform.height,(cy+bh/2-transform.padY)/transform.scale));
    if(x2<=x1||y2<=y1)continue;
    candidates.push({classId,confidence,x1,y1,x2,y2});
  }

  candidates.sort((a,b)=>b.confidence-a.confidence);
  const kept=[];
  for(const candidate of candidates){
    if(kept.some(other=>other.classId===candidate.classId&&intersectionOverUnion(candidate,other)>PPE_IOU))continue;
    kept.push(candidate);
    if(kept.length>=60)break;
  }
  const detections=kept.map(d=>({
    label:PPE_CLASSES[d.classId],
    confidence:d.confidence,
    x:d.x1/transform.width,
    y:d.y1/transform.height,
    width:(d.x2-d.x1)/transform.width,
    height:(d.y2-d.y1)/transform.height
  }));
  return {detections,bestScores,outputShape:dims.join('×')};
}
function drawObjectPredictions(detections,bestScores,inferenceMs,outputShape){
  const video=$('cameraVideo'),canvas=$('aiOverlay'),ctx=canvas.getContext('2d');
  const w=video.videoWidth,h=video.videoHeight;if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.clearRect(0,0,w,h);
  const alerts=[];
  detections.forEach(d=>{
    const x=d.x*w,y=d.y*h,bw=d.width*w,bh=d.height*h;
    const label=String(d.label||'').replaceAll('_',' ').toUpperCase();
    const violation=label.startsWith('NO-');
    const color=violation?'#ff5b55':'#53e08b';
    ctx.lineWidth=Math.max(3,w/400);ctx.strokeStyle=color;ctx.fillStyle=color;
    ctx.strokeRect(x,y,bw,bh);
    const text=`${label} ${(d.confidence*100).toFixed(0)}%`;
    ctx.font=`${Math.max(14,w/55)}px Arial`;
    const tw=ctx.measureText(text).width+14,ty=Math.max(0,y-27);
    ctx.fillRect(x,ty,tw,25);ctx.fillStyle='#101010';ctx.fillText(text,x+7,ty+18);
    if(violation)alerts.push(label);
  });
  logPPEViolationRecords(detections);
  const scoreOrder=[
    'Goggles','Mask','Gloves','Hardhat','Safety Vest',
    'NO-Goggles','NO-Mask','NO-Gloves','NO-Hardhat','NO-Safety Vest'
  ];
  const scoreText=scoreOrder.map(label=>`${label} ${((((bestScores||{})[label])||0)*100).toFixed(1)}%`).join(' · ');
  $('demoAlert').className='demo-alert'+(alerts.length?' danger':'');
  $('demoAlert').textContent=alerts.length
    ?`PPE WARNING: ${[...new Set(alerts)].join(', ')} predicted. Verify the highlighted area and correct missing PPE. ${inferenceMs.toFixed(0)} ms/frame.`
    :detections.length
      ?`Supported PPE detections: ${detections.map(d=>`${d.label} ${(d.confidence*100).toFixed(0)}%`).join(' · ')}. ${inferenceMs.toFixed(0)} ms/frame. A detected item does not confirm overall compliance.`
      :`AI inference is running, but no PPE box reached the 20% threshold. Highest class scores: ${scoreText||'not available'}. Output: ${outputShape}. This is not proof of compliance.`;
  $('visionEngineStatus').textContent='ON-DEVICE PPE INFERENCE · 10 PPE CLASSES';
  $('cameraFps').textContent=`${detections.length} BOXES · ${inferenceMs.toFixed(0)} ms`;
}
async function runDetection(){
  if(!activeCameraStream||!objectModel||inferenceBusy)return;
  const video=$('cameraVideo');
  if(video.readyState<2||!video.videoWidth){
    detectionLoop=requestAnimationFrame(runDetection);
    return;
  }
  inferenceBusy=true;
  try{
    const startedAt=performance.now();
    const prepared=preparePPEInput(video);
    const feeds={[objectModel.inputNames[0]]:prepared.tensor};
    const outputs=await objectModel.run(feeds);
    const outputTensor=outputs[objectModel.outputNames[0]]||outputs[Object.keys(outputs)[0]];
    const decoded=decodePPEOutput(outputTensor,prepared.transform);
    drawObjectPredictions(decoded.detections,decoded.bestScores,performance.now()-startedAt,decoded.outputShape);
  }catch(err){
    $('demoAlert').className='demo-alert warning';
    $('demoAlert').textContent='Browser PPE inference error: '+(err.message||String(err));
    $('visionEngineStatus').textContent='ON-DEVICE PPE INFERENCE ERROR';
  }finally{
    inferenceBusy=false;
    // Run at a deliberately modest rate to keep browser CPU and memory use reasonable.
    if(activeCameraStream)detectionTimer=setTimeout(()=>{detectionLoop=requestAnimationFrame(runDetection)},900);
  }
}

async function startCamera(){
  const status=$('cameraStatusText');
  const video=$('cameraVideo');

  // If the webcam is already open, retry only the model load.
  if(activeCameraStream){
    if(objectModel){
      runDetection();
      return;
    }
    $('demoAlert').className='demo-alert';
    $('demoAlert').textContent='Retrying the on-device PPE model download…';
    $('visionEngineStatus').textContent='RETRYING PPE MODEL LOAD';
    try{
      await loadObjectModel();
      await warmUpPPEModel();
      status.textContent='Mac webcam + on-device PPE detection active';
      $('demoAlert').textContent='Browser AI is ready for goggles, masks, gloves, hardhats and safety vests. Frames stay on this device. Red boxes are predicted missing-PPE classes and must be visually verified.';
      $('startCamera').disabled=true;
      runDetection();
    }catch(modelErr){
      status.textContent='Camera is working · model download failed';
      $('demoAlert').className='demo-alert warning';
      $('demoAlert').textContent='Camera is ON, but the AI model did not load: '+(modelErr.message||String(modelErr))+'. Check internet access, then press Retry model.';
      $('visionEngineStatus').textContent='CAMERA LIVE · PPE MODEL LOAD ERROR';
      $('startCamera').disabled=false;
      $('startCamera').textContent='Retry model';
      $('stopCamera').disabled=false;
    }
    return;
  }

  if(!window.isSecureContext||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
    $('cameraMessage').textContent='Secure camera access required';
    $('cameraHelp').textContent='Open this website over HTTPS or use http://localhost.';
    status.textContent='Open with HTTPS or localhost';
    toast('Camera access requires HTTPS or localhost.');
    return;
  }

  // Stage 1: obtain and display the webcam. Model errors must not close the camera.
  try{
    status.textContent='Requesting Mac webcam permission…';
    $('cameraMessage').textContent='Waiting for camera permission…';
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({
        video:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}},
        audio:false
      });
    }catch(firstError){
      stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
    }
    activeCameraStream=stream;
    video.pause();video.srcObject=stream;video.muted=true;video.autoplay=true;video.playsInline=true;
    $('cameraScreen').classList.add('camera-active');
    $('cameraPlaceholder').hidden=true;
    $('demoCameraImage').hidden=true;
    $('demoDetectionBox').hidden=true;
    $('cameraSignal').textContent='LIVE';
    $('cameraLed').classList.add('camera-led-live');
    $('cameraFps').textContent='LIVE';
    $('startCamera').disabled=true;
    $('stopCamera').disabled=false;
    $('visionEngineStatus').textContent='LIVE CAMERA · LOADING ON-DEVICE AI';
    status.textContent='Mac webcam connected · waiting for video…';
    await new Promise((resolve,reject)=>{
      if(video.readyState>=2&&video.videoWidth)return resolve();
      const timeout=setTimeout(()=>reject(new Error('Camera connected but no video frames arrived. Check macOS camera permission and close other camera apps.')),10000);
      video.onloadedmetadata=()=>video.play().then(()=>{clearTimeout(timeout);resolve();}).catch(err=>{clearTimeout(timeout);reject(err);});
      video.onerror=()=>{clearTimeout(timeout);reject(new Error('The browser could not read the webcam stream.'));};
    });
    await video.play();
    status.textContent='Camera live · loading PPE model in this browser…';
    toast('Mac laptop camera connected.');
  }catch(cameraErr){
    if(activeCameraStream){activeCameraStream.getTracks().forEach(t=>t.stop());activeCameraStream=null;}
    $('cameraScreen').classList.remove('camera-active');
    $('cameraPlaceholder').hidden=false;
    $('startCamera').disabled=false;
    $('startCamera').textContent='Use laptop camera';
    $('stopCamera').disabled=true;
    let message='Camera could not start: '+(cameraErr.message||cameraErr.name||'unknown error');
    if(cameraErr.name==='NotAllowedError'||cameraErr.name==='PermissionDeniedError'){
      message='Camera permission denied. In Chrome site settings, set Camera to Allow. On Mac, System Settings → Privacy & Security → Camera → enable Google Chrome.';
    }else if(cameraErr.name==='NotFoundError'||cameraErr.name==='DevicesNotFoundError'){
      message='No camera found. Check the Mac camera or connect a USB webcam.';
    }else if(cameraErr.name==='NotReadableError'||cameraErr.name==='TrackStartError'){
      message='Camera is busy. Quit FaceTime, Photo Booth, Zoom, Teams and other apps using the camera, then retry.';
    }
    $('cameraMessage').textContent='Camera unavailable';
    $('cameraHelp').textContent=message;
    status.textContent=message;
    $('visionEngineStatus').textContent='CAMERA NOT READY';
    toast('Unable to open Mac webcam.');
    return;
  }

  // Stage 2: load the ONNX model. Keep the live camera open if this fails.
  $('demoAlert').className='demo-alert';
  $('demoAlert').textContent='Camera is live. Downloading the PPE model (~43 MB) into this browser…';
  $('visionEngineStatus').textContent='CAMERA LIVE · DOWNLOADING PPE MODEL';
  try{
    await loadObjectModel();
    await warmUpPPEModel();
    status.textContent='Mac webcam + on-device PPE detection active';
    $('demoAlert').textContent='Browser AI is ready for goggles, masks, gloves, hardhats and safety vests. Frames stay on this device. Red boxes are predicted missing-PPE classes and must be visually verified.';
    $('startCamera').disabled=true;
    $('startCamera').textContent='Camera active';
    runDetection();
  }catch(modelErr){
    status.textContent='Camera is working · model download failed';
    $('demoAlert').className='demo-alert warning';
    $('demoAlert').textContent='Camera is ON, but the AI model did not load: '+(modelErr.message||String(modelErr))+'. Check internet access, then press Retry model.';
    $('visionEngineStatus').textContent='CAMERA LIVE · PPE MODEL LOAD ERROR';
    $('startCamera').disabled=false;
    $('startCamera').textContent='Retry model';
    $('stopCamera').disabled=false;
    toast('Camera is live; PPE model needs attention.');
  }
}
function stopCamera(){
  activePPEViolations.clear();
  if(detectionLoop)cancelAnimationFrame(detectionLoop);
  if(detectionTimer)clearTimeout(detectionTimer);
  detectionLoop=null;detectionTimer=null;inferenceBusy=false;
  const overlay=$('aiOverlay');
  if(overlay){const ctx=overlay.getContext('2d');ctx.clearRect(0,0,overlay.width,overlay.height);}
  if(activeCameraStream){activeCameraStream.getTracks().forEach(track=>track.stop());activeCameraStream=null;}
  $('cameraVideo').srcObject=null;
  $('cameraScreen').classList.remove('camera-active');
  $('cameraPlaceholder').hidden=false;
  $('cameraMessage').textContent='Camera is off';
  $('cameraHelp').textContent='Allow camera access to view a live feed.';
  $('cameraSignal').textContent='CAMERA OFF';
  $('visionEngineStatus').textContent=objectModel?'ON-DEVICE PPE MODEL READY · CAMERA OFF':'ON-DEVICE PPE MODEL · NOT LOADED';
  $('cameraLed').classList.remove('camera-led-live');
  $('cameraFps').textContent='— FPS';
  $('startCamera').disabled=false;
  $('startCamera').textContent='Use laptop camera';
  $('stopCamera').disabled=true;
  $('cameraStatusText').textContent='Camera stopped';
}
$('startCamera').addEventListener('click',startCamera);
$('stopCamera').addEventListener('click',stopCamera);
window.addEventListener('pagehide',stopCamera);

// Sample-image inspection: deliberately separate from real webcam inference.
const visionDemoCases={
  ppe:{src:'images/ppe-check.jpg',label:'EYE PROTECTION NOT VISIBLE',box:'',level:'warning',message:'WARNING · Safety goggles are not clearly visible. Ask the lab user to verify PPE before continuing.'},
  smoke:{src:'images/smoke-cue.jpg',label:'POSSIBLE SMOKE / VAPOR',box:'smoke-box',level:'danger',message:'DANGER · Smoke-like visual cue in this sample. Verify the area and follow laboratory emergency procedures.'},
  spill:{src:'images/spill-cue.jpg',label:'POSSIBLE FLOOR SPILL',box:'spill-box',level:'warning',message:'WARNING · Possible liquid spill on the floor. Keep clear and notify laboratory staff.'}
};
function showVisionDemo(key){
  const image=$('demoCameraImage'),box=$('demoDetectionBox'),alert=$('demoAlert'),video=$('cameraVideo');
  if(key==='clear'){
    image.hidden=true;box.hidden=true;alert.className='demo-alert';alert.textContent='Sample cleared. Start the webcam for a live video preview.';
    video.style.visibility='visible';$('visionEngineStatus').textContent=objectModel?'ON-DEVICE PPE MODEL READY · LIVE CAMERA AVAILABLE':'ON-DEVICE PPE MODEL · START CAMERA TO LOAD';
    return;
  }
  const item=visionDemoCases[key];if(!item)return;
  image.src=item.src;image.hidden=false;box.hidden=false;box.className='demo-detection-box '+item.box;
  $('demoDetectionLabel').textContent=item.label;alert.className='demo-alert '+item.level;alert.textContent=item.message;
  video.style.visibility='hidden';$('visionEngineStatus').textContent='SAMPLE ANALYSIS · SIMULATED';
  $('cameraSignal').textContent='DEMO SAMPLE';$('cameraStatusText').textContent='Showing annotated sample image';
}
document.querySelectorAll('[data-vision-demo]').forEach(button=>button.addEventListener('click',()=>showVisionDemo(button.dataset.visionDemo)));

$('refreshButton').addEventListener('click',()=>{tick();toast('Demo readings refreshed.')});
$('clearEvents').addEventListener('click',()=>{events=[];renderEvents();toast('Incident history cleared for this session.')});
$('downloadCsv').addEventListener('click',exportCsv);
$('closeModal').addEventListener('click',closeModal);
$('scenarioModal').addEventListener('click',e=>{if(e.target===$('scenarioModal'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
document.querySelectorAll('[data-scenario]').forEach(b=>b.addEventListener('click',()=>applyScenario(b.dataset.scenario)));
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{activeFilter=b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));renderEvents()}));
$('mobileMenu').addEventListener('click',()=>{const open=$('sidebar').classList.toggle('open');$('mobileMenu').setAttribute('aria-expanded',String(open))});
document.querySelectorAll('.nav-link').forEach(link=>link.addEventListener('click',()=>{$('sidebar').classList.remove('open');$('mobileMenu').setAttribute('aria-expanded','false');document.querySelectorAll('.nav-link').forEach(x=>x.classList.toggle('active',x===link));$('breadcrumbTitle').textContent=link.dataset.section.toUpperCase()}));
const observer=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting){const id=entry.target.id;document.querySelectorAll('.nav-link').forEach(a=>a.classList.toggle('active',a.dataset.section===id));$('breadcrumbTitle').textContent=id.toUpperCase()}})},{rootMargin:'-25% 0px -65% 0px'});
document.querySelectorAll('section[id]').forEach(s=>observer.observe(s));
$('dateLabel').textContent=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'2-digit',month:'long',year:'numeric'}).toUpperCase();
updateClock();setInterval(updateClock,1000);render();renderEvents();timer=setInterval(tick,2500);
// Warm and cache the PPE model as soon as the dashboard opens, without opening the webcam.
setTimeout(()=>{preloadPPEModel()},900);
