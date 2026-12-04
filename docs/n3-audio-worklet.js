'use strict';
class N3AudioFeatures extends AudioWorkletProcessor{
 constructor(){
  super();this.on=false;this.n=0;this.sq=0;this.hi=0;this.prevChannels=[];
  this.size=Math.max(64,Math.round(sampleRate*.010));
  this.port.onmessage=e=>{this.on=e.data?.capture===true;this.n=0;this.sq=0;this.hi=0;this.prevChannels=[];};
 }
 process(input,output){
  const ins=input[0]||[],outs=output[0]||[];
  for(let c=0;c<outs.length;c++){if(ins[c]||ins[0])outs[c].set(ins[c]||ins[0]);else outs[c].fill(0);}
  if(!this.on||!ins.length)return true;
  for(let i=0;i<ins[0].length;i++){
   let maxSample=0,h=0;
   for(let c=0;c<ins.length;c++){
    const x=ins[c][i],before=i?ins[c][i-1]:(this.prevChannels?.[c]??x);
    maxSample=Math.max(maxSample,x*x);
    h=Math.max(h,(x-before)*(x-before));
   }
   this.sq+=maxSample;this.hi+=h;
   if(++this.n===this.size){
    this.port.postMessage({ctx:(currentFrame+i-(this.size-1)/2)/sampleRate,
                           rms:Math.sqrt(this.sq/this.n),hf:Math.sqrt(this.hi/this.n)});
    this.n=0;this.sq=0;this.hi=0;
   }
  }
  this.prevChannels=ins.map(ch=>ch[ch.length-1]);
  return true;
 }
}
registerProcessor('n3-audio-features',N3AudioFeatures);
