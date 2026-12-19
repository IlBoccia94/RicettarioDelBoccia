const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync(require('node:path').join(__dirname,'../timer-alarm.js'),'utf8');
let context,lastNode,created=0,stopped=0,disconnected=0,starts=0;
class MockAudioContext{
  constructor(){context=this;this.state='suspended';this.sampleRate=48000;this.destination={};}
  async resume(){this.state='running';}
  createBuffer(channels,n,rate){assert.equal(channels,1);assert.equal(rate,48000);const data=new Float32Array(n);return{getChannelData:()=>data};}
  createBufferSource(){created++;lastNode={connect(){},disconnect(){disconnected++;},start(){starts++;},stop(){stopped++;}};return lastNode;}
}
(async()=>{
  const window={AudioContext:MockAudioContext};vm.runInNewContext(code,{window});
  const alarm=window.createTimerAlarm();
  assert(alarm.supported());assert.equal(alarm.start(),false);
  assert(await alarm.unlock());assert(alarm.ready());assert(alarm.start());assert(alarm.start());
  assert.equal(created,1);assert.equal(starts,1);assert.equal(lastNode.loop,true);assert(lastNode.buffer.getChannelData(0).some(x=>Math.abs(x)>0.1));
  alarm.stop();alarm.stop();assert.equal(stopped,1);assert.equal(disconnected,1);
  assert(alarm.start());assert.equal(created,2);context.state='suspended';assert.equal(alarm.start(),false);
  assert(await alarm.unlock());assert(alarm.start());assert.equal(created,2);alarm.stop();
  const unavailable={};vm.runInNewContext(code,{window:unavailable});const silent=unavailable.createTimerAlarm();
  assert.equal(silent.supported(),false);assert.equal(await silent.unlock(),false);assert.equal(silent.start(),false);silent.stop();
  console.log('PASS: attivazione audio, allarme ripetuto, nessuna duplicazione, arresto immediato, ripresa audio e fallback.');
})().catch(err=>{console.error(err);process.exit(1)});
