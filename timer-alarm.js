/* A self-contained, offline Web Audio alarm. No audio download or network needed. */
(function(root){
  'use strict';
  function createTimerAlarm(){
    let context=null,buffer=null,source=null;
    const Audio=root.AudioContext||root.webkitAudioContext;
    const supported=()=>typeof Audio==='function';
    const ready=()=>context?.state==='running';
    async function unlock(){
      if(!supported())return false;
      try{
        if(!context||context.state==='closed'){
          context=new Audio();buffer=null;
        }
        // Called directly from a click/tap, so browser audio activation is allowed.
        if(context.state!=='running')await context.resume();
        return ready();
      }catch{return false;}
    }
    function makeBuffer(){
      const rate=context.sampleRate;
      const data=context.createBuffer(1,Math.ceil(rate*2.15),rate);
      const samples=data.getChannelData(0);
      // Three distinct rising notes, a short pause, then repeat. Soft attacks and
      // releases avoid audible clicks and the peak stays below digital clipping.
      for(const [offset,frequency] of [[0,880],[.30,1100],[.60,1320]]){
        const length=.24;
        for(let i=0;i<Math.floor(length*rate);i++){
          const t=i/rate,idx=Math.floor(offset*rate)+i;
          const envelope=Math.min(1,t/.015,(length-t)/.045);
          samples[idx]=.33*envelope*(.8*Math.sin(2*Math.PI*frequency*t)+.2*Math.sin(4*Math.PI*frequency*t));
        }
      }
      return data;
    }
    function start(){
      if(!ready())return false;
      if(source)return true;
      try{
        if(!buffer)buffer=makeBuffer();
        const node=context.createBufferSource();
        node.buffer=buffer;node.loop=true;node.connect(context.destination);
        source=node;
        node.onended=()=>{if(source===node)source=null;try{node.disconnect();}catch{}};
        node.start();
        return true;
      }catch{stop();return false;}
    }
    function stop(){
      if(!source)return;
      const node=source;source=null;
      try{node.stop();}catch{}
      try{node.disconnect();}catch{}
    }
    return {supported,ready,unlock,start,stop};
  }
  root.createTimerAlarm=createTimerAlarm;
})(typeof window==='undefined'?globalThis:window);
