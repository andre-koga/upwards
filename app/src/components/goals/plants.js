// Artwork is drawn from the soil up. A seed precedes the earned stages.
export const plants = {
  month: ['Daisy','Tulip','Poppy','Bluebell','Pansy','Snowdrop'],
  year: ['Sunflower','Lavender','Monstera','Strawberry','Cactus','Bamboo'],
  long: ['Cherry','Pine','Orange','Willow','Maple','Baobab'],
};
export const stages = { month:1, year:6, long:12 };
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const group=(x,y,a,k,body)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">${body}</g>`;
const path=(d,c)=>`<path fill="${c}" d="${d}"/>`;
const line=(d,c='#518361',w=3)=>`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
const oval=(x,y,w,h,c)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}"/>`;
const dot=(x,y,r,c)=>oval(x,y,r,r,c);
const gold='#ffc453', cream='#fff3cc', green='#54946c', light='#a9c965', dark='#316953';
const leaf=(x,y,a,k,c=green)=>group(x,y,a,k,path('M0 0Q-17-19 2-34Q18-12 0 0',c)+path('M0 0Q-17-19 2-34Q-3-17 0 0','#f5ed9d44')+line('M0 0Q-2-9 0-22','#274e433d',1.3));
const rosette=(x,y,k,c,count=5,core=gold)=>group(x,y,0,k,many(count,i=>group(0,0,i*360/count,1,oval(0,-10,count>7?4:8,11,c)+line('M0 -5V-14','#9f53452b',1.4)))+dot(0,0,6,core)+dot(-1,-2,2,'#fff6b488'));
const blades=(x,y,k)=>group(x,y,0,k,path('M0 0Q-32-21-36-59Q-9-41 0 0',green)+path('M0 0Q7-53 32-68Q33-28 0 0',light)+path('M0 0Q-13-37-5-51Q7-23 0 0',dark));
const sprig=(x,y,k)=>group(x,y,0,k,leaf(0,0,-62,.84)+leaf(0,0,50,1,light));
const ground=oval(80,143,44,5,'#a78b5738')+path('M46 143Q57 137 69 139Q81 130 94 138Q107 136 116 143Z','#a6714d')+oval(72,138,5,1.6,'#d7a878')+dot(97,140,1.6,'#e7ba84');
function flower(name,open){
  if(!open){
    const i=plants.month.indexOf(name), x=[89,77,56,98,74,99][i], y=[89,79,91,94,99,86][i];
    const color=['#faf3cc','#ff8b99','#f57252','#9196ef','#ce9be3','#fffbe7'][i];
    const base=i%2?blades(80,140,.63):sprig(80,140,.96);
    const stem=['M80 140Q69 106 89 89','M80 140L77 79','M80 140Q69 73 56 91','M80 140Q57 63 98 94','M80 140Q95 113 74 99','M80 140Q69 48 99 86'][i];
    return base+line(stem)+group(x,y,[24,-5,-151,152,-15,164][i],1,
      oval(0,-9,i===4?11:8,i===1?16:11,color)+line('M-3-7L-3-15','#ffffff77',2)+path('M0 3Q-12-1-10-13L0-5L8-14Q12-1 0 3',green));
  }
  switch(name){
    case 'Daisy': return line('M80 140Q68 98 86 56M76 121Q57 86 42 88')+sprig(80,140,1.1)+rosette(42,86,.89,cream,10)+rosette(87,56,1.63,'#fff8e6',13)+dot(87,56,12,gold)+many(7,i=>dot(87+7*Math.cos(i),56+7*Math.sin(i),1.4,'#e79532'));
    case 'Tulip': return line('M80 140Q72 108 85 69',green,5)+blades(80,140,1.16)+group(85,68,9,1,path('M0 10Q-33 5-26-42L-11-31L0-51L13-30L27-40Q31 8 0 10','#ed6077')+path('M0 10Q-33 5-26-42Q5-21 10 7','#ffa0a1')+path('M0 10Q4-26 27-40Q31 8 0 10','#ff8183'));
    case 'Poppy': return line('M80 140C55 86 117 86 84 50M75 111Q27 68 37 61')+oval(37,62,7,10,light)+leaf(79,136,57,1.2)+group(84,55,-12,1,many(5,i=>group(0,0,i*72,1,path('M0 0Q-34-14-19-32Q-9-41 0-34Q21-42 22-24Q20-6 0 0',i%2?'#f86649':'#e64938')))+dot(0,0,11,'#4d3541')+many(11,i=>dot(13*Math.sin(i*.571),13*Math.cos(i*.571),1.8,gold)));
    case 'Bluebell': return blades(80,140,.94)+line('M80 138Q52 16 111 36')+many(5,i=>{const x=i%2?43:107,y=37+i*14;return line(`M${i===0?100:70} ${y+3}Q${x} ${y-12} ${x} ${y+3}`)+group(x,y+3,i%2?22:-18,.8+i*.04,path('M0 0Q-10 0-10 14L-16 23L-6 21L0 26L6 21L16 23L10 14Q10 0 0 0',i%2?'#8088d8':'#aba6fc')+line('M-4 5L-6 15','#dedaff',2))});
    case 'Pansy': return sprig(80,140,1.25)+line('M80 140Q92 97 77 64')+group(77,61,6,1,many(5,i=>group(0,0,[ -35,35,-87,87,180][i],1,oval(0,-18,21,23,['#8055a8','#9865bf','#bc90ea','#d4a8f1','#ffe58e'][i])+path('M0 0L-9-20L-2-16L0-25L4-15L9-19Z','#593e83')))+dot(0,0,6,gold));
    case 'Snowdrop': return blades(80,140,1.42)+many(2,i=>group(80,140,0,i?'-0.7 0.7':1,line('M0 0Q-8-128 21-109Q33-104 29-93')+group(29,-93,10,1,oval(0,13,9,16,light)+oval(-8,16,8,20,'#fffefa')+oval(8,16,8,20,'#e8f4df')+dot(0,-1,6,green))));
  }
}
function lavender(s){
  const stems=[[75,44,-6],[108,60,13],[48,65,-18],[92,49,6],[28,91,-33],[132,84,30],[62,86,-9],[111,96,23],[85,77,2]];
  const spikes=stems.slice(0,s+Math.max(0,s-3)).map(([x,y,a],i)=>{
    const f=Math.min(1,.17*s+.05-i*.007), X=80+(x-80)*f,Y=141-(141-y)*f;
    const length=Math.max(0,s-2-(i>5?1:0));
    const stem=line(`M${77+i%6} 141 Q${X-Math.sin(a*Math.PI/180)*28} ${Y+Math.min(34,(141-Y)*.56)} ${X} ${Y}`,'#78967b',1.9);
    if(!length)return stem+leaf(X,Y,a,'.22 .42','#92ad91');
    return stem+group(X,Y,a,.52+length*.12,line('M0 1Q-2-14 0-28','#818191',1.5)+many(6,j=>{
      const w=1-j*.083;
      return group(j%2?-.7:.6,-j*5.1,0,w,[-1,1].map(d=>group(0,0,d*(52-j*5),1,
        oval(0,-3.1,2.6,4.8,j<length?'#8771c3':'#706895')+
        (j<length?path('M-2-5Q-5-9-2-10Q0-12 1-9Q5-10 3-6L0-4Z',d<0?'#c4a7f4':'#a48ae3'):'')
      )).join(''));
    }));
  }).join('');
  const foliage=many(7+s*4,i=>group(65+i%7*5,141-i%4,(i%2?-1:1)*(11+(i*17)%60),.47+s*.103,
    path(`M0 0Q-9 -19 0 -${23+(i*17)%33}Q3 -18 0 0`,['#73987e','#496f60','#a1b894','#648c78'][i%4])));
  return spikes+foliage;
}
function strawberry(s){
  const leaves=[[79,73,5],[53,93,-41],[108,91,37],[39,117,-65],[120,119,71],[74,106,-9]];
  const canopy=leaves.slice(0,s).map(([x,y,a],i)=>{
    const k=.47+.085*s, X=80+(x-80)*k, Y=141-(141-y)*k;
    return line(`M80 141Q${X} ${Y+13} ${X} ${Y}`,'#709055',2.7)+group(X,Y,a,k*(i>2?.78:1),[-58,56,0].map((angle,j)=>group(0,0,angle,j===2?1:.85,
      path('M0 0Q-9-1-13-10L-10-10L-15-18L-12-17L-13-24L-9-23L-8-30L-5-28L0-34L5-28L8-30L9-23L13-24L12-17L15-18L10-10L13-10Q9-1 0 0',['#568f51','#77ab5a','#357654','#91b95b'][(i+j)%4])+
      line('M0 0V-28M0-10L-9-17M0-10L9-17M0-18L-7-24M0-18L7-24','#c4dd8b99',1.2))).join(''));
  }).join('');
  const fruit=[[42,103,-14],[111,98,17],[88,111,8],[127,76,8]].slice(0,Math.max(0,s-2)).map(([x,y,a],i)=>{
    const age=s-3-i;
    const pedicel=line(`M80 140Q${x+(i%2?-3:4)} ${y-41} ${x} ${y}`,'#96b264',2.4);
    if(!age)return pedicel+rosette(x,y,.6,'#fffbed');
    return pedicel+group(x,y,a,[0,.57,.82,1][age],
      path('M0 0C-16-7-21 5-10 20Q0 36 10 20C21 5 16-7 0 0',['','#d4d981','#ff9171','#ee4842'][age])+
      path('M12 0Q15 13-4 26Q3 31 12 17Q19 5 12 0','#a52d373b')+
      many(3,r=>many(4-r,j=>oval((j-(3-r)/2)*6,6+r*6+(j%2),.95,1.6,cream)))+
      path('M0 0Q-7-6-15 2L-6 1L-9 7L0 2L7 6L5 1L15 2Q8-5 0 0',dark));
  }).join('');
  return canopy+group(80,141,0,.43+s*.033,leaf(0,0,-64,.93,green)+leaf(0,0,59,.86,light))+fruit;
}
function annual(name,s){
  if(!s) return sprig(80,140,.55);
  const y=125-s*14;
  if(name==='Sunflower')return line(`M80 140Q74 100 82 ${y}`,green,5)+many(s+1,i=>leaf(78,138-i*11,i%2?64:-60,1.1-i*.065,i%2?green:light))+
    (s<4?leaf(82,y,14,.66):s===4?oval(82,y-5,13,17,light):group(82,y,0,s===5?1.2:1.8,rosette(0,0,1,'#e99631',14)+group(0,0,12,1,rosette(0,0,.87,gold,14,'#754127'))+dot(0,0,9,'#874f31')+many(24,i=>dot(Math.cos(i*2.4)*Math.sqrt(i)*1.5,Math.sin(i*2.4)*Math.sqrt(i)*1.5,.7,'#e3a354'))));
  if(name==='Lavender')return lavender(s);
  if(name==='Monstera')return many(s,i=>{
    const [x,h,a]=[[78,92,-15],[106,96,44],[49,81,-54],[92,59,27],[53,58,-23],[77,90,12]][i];
    return line(`M80 142Q${x} 122 ${x} ${h}`,dark,3)+group(x,h,a,.68+s*.05, path('M0 0C-21 19-37-7-26-22L-9-14L-24-28Q-16-45 0-50Q18-44 24-28L9-16L26-21C34-2 19 17 0 0',['#478b69','#83ad69','#327767','#6aa971','#91bc73','#43865c'][i])+line('M0 0V-44M0-24L-13-34M0-12L14-22','#c1dc8c',1.6));
  });
  if(name==='Strawberry')return strawberry(s);
  if(name==='Cactus')return many(s,i=>{
    const [x,h,a]=[[80,118,0],[59,88,-34],[100,81,27],[77,60,-9],[117,53,27],[47,57,-17]][i];
    return group(x,h,a,1,oval(0,0,16,25,i%2?'#82b673':'#4f986e')+line('M-8 12Q-15 0-6-17','#cbe49a',2)+many(7,j=>dot(j%2?5:-3,j*5-15,1.45,cream))+(s===6&&i>=3?rosette(0,-24,.55,'#ff898c'):''));});
  return many(Math.ceil(s/2),i=>group(80,141,[0,-19,22][i],.91,many(s-i,j=>group(0,-19*j,0,1,path('M-5 0V-18H5V0Z',i===1?green:'#8eb95b')+line('M-5-16H5','#d2dd88',2)+(j%2||j===s-i-1?group(0,-17,j%2?-60:54,1,leaf(0,0,-30,'.37 .87')+leaf(0,0,8,'.32 1.24',dark)+leaf(0,0,41,'.32 .76',light)):'')))));
}
const bark='#976344';
function canopy(x,y,r,c,seed){
  return group(x,y,0,r/20,dot(0,0,17,c)+many(8,i=>dot(Math.cos(i*.785)*14,Math.sin(i*.785)*11,7+(i+seed)%4,c))+path('M-17-6Q-12-22 2-16Q16-20 19-5Q7-11 4-5Q-6-10-17-6','#fff8bc35'));
}
function tree(name,s){
  if(!s) return sprig(80,140,.7);
  const h=20+s*7.8;
  if(name==='Pine') return line(`M80 140V${141-h}`,bark,4+s*.45)+many(s+1,i=>{
    const w=11+3.9*(s-i);
    return group(80,138-h+6.3*(s-i),0,w/40,path('M0-18Q-16 6-40 13L-29 15L-35 20L-12 16L-16 22L1 19L11 22L10 17L35 20L28 14L40 13Q15 3 0-18',['#266257','#367962','#539876'][i%3])+path('M0-18Q-16 6-40 13L-9 6L-13 12L3 5L19 10Z','#b1cd854d')+(s>=10&&i%3===0?oval(20,13,3,5,'#b88653'):''));
  });
  const k=.23+.063*s;
  const willow=name==='Willow', baobab=name==='Baobab', maple=name==='Maple', cherry=name==='Cherry';
  const sets = {
    Cherry:[[0,-98],[-30,-76],[35,-74],[-50,-55],[14,-85],[51,-83],[-24,-96],[34,-103],[-45,-81],[1,-112],[50,-59],[-13,-64]],
    Orange:[[0,-95],[-25,-73],[27,-72],[0,-60],[-35,-51],[38,-50],[-26,-96],[29,-92],[0,-113],[-46,-74],[47,-72],[5,-80]],
    Maple:[[0,-110],[-23,-83],[24,-88],[-42,-62],[42,-64],[-22,-55],[17,-60],[-20,-106],[28,-102],[-40,-85],[3,-79],[0,-48]],
    Willow:[[0,-106],[-29,-89],[29,-87],[-47,-75],[47,-70],[-16,-100],[12,-91],[41,-94],[-42,-97],[0,-115],[-56,-80],[56,-81]],
    Baobab:[[0,-98],[-30,-83],[29,-86],[-50,-78],[49,-81],[17,-105],[-19,-109],[51,-101],[-44,-96],[0,-115],[34,-92],[-10,-85]]
  };
  const pts=sets[name].slice(0,s);
  const palette=cherry?(s<6?['#63916c','#89b67a','#a4bf73']:['#df8799','#f29cae','#ffc1c5']):maple?['#b94333','#e26735','#ef933a']:willow?['#609663','#87b657','#adca6b']:['#397962','#549563','#7daf59'];
  const wood=baobab?path('M-29 0Q-17-9-21-40Q-21-59-7-74L9-74Q24-54 20-40Q17-6 30 0Z','#b77850')+line('M-15-5Q-8-23-13-45M8-8Q1-26 9-59','#da9963',4):path('M-16 0Q4-22-7-55L-3-89L5-80L5-59Q17-28 6-10L15 0Z',bark)+line('M-5-5Q5-27-2-54','#d39a64',2);
  const limbs=pts.map(([x,y],i)=>line(`M0 ${-46-i%3*10}Q${x*.54} ${y+33} ${x} ${y}`,bark,baobab?8:4)).join('');
  const foliage=pts.map(([x,y],i)=>{
    const c=palette[i%3],r=baobab?14:18;
    if(willow)return canopy(x,y,15,c,i)+many(4,j=>{
      const len=24+(i*11+j*7)%40;
      return group(x-10+j*6,y,0,1,line(`M0 0Q-6 ${len*.53} 2 ${len}`,c,2)+many(Math.floor(len/7),q=>leaf(-2,5+q*7,q%2?157:201,'.19 .38',palette[(j+q)%3])));
    });
    if(maple)return many(8,j=>group(x+Math.cos(j*2.4)*Math.sqrt(j)*6,y+Math.sin(j*2.4)*Math.sqrt(j)*5,j*41,.83,path('M0 8L-12 3L-8 1L-12-7L-4-4L0-14L4-4L12-7L8 1L12 3Z',palette[(i+j)%3])+line('M0 9V-7','#ffcf7777',1)));
    return canopy(x,y,r,c,i)+(cherry&&s>=6?many(Math.min(3,s-5),j=>rosette(x+12*Math.sin(j*2.4+i),y+10*Math.cos(j*2.4+i),.23,j%2?'#ffe9de':'#fff5ee')):name==='Orange'&&s>=5?many(s>=10?3:1,j=>group(x+11*Math.sin(i+j*2),y+9*Math.cos(i+j*2),0,1,dot(0,0,5,s<8?'#d0d868':'#ff9d32')+dot(-1,-2,1.4,cream)+leaf(0,-4,55,.24,dark))):baobab&&s>=9?line(`M${x} ${y+9}v17`,dark,1.3)+oval(x,y+26,3,6,'#d4ac5d'):'');
  }).join('');
  return group(80,141,0,k,wood+limbs+foliage);
}
export function plantArt(name,stage,count=stage){
  const tier=Object.keys(plants).find(t=>plants[t].includes(name));
  const s=Math.max(0,Math.min(stages[tier],Math.floor(stage)));
  const art=tier==='month'?flower(name,s):tier==='year'?annual(name,s):tree(name,s);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="growth" viewBox="0 0 160 156" role="img" aria-label="${name}, ${tier==='month'?(s?'bloom':'bud'):count+' contribution'+(count===1?'':'s')}" data-growth="${count}" data-stage="${s}">${ground}${art}</svg>`;
}
