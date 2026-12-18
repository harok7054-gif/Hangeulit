// Artificial paths on a small grid, for diagnosing mergers of narrow syllables.
// These are not personal data or a log from the touch device.
const gi=[[[0,22],[16,22],[21,22],[23,28],[23,48],[22,53]],[[46,0],[48,15],[48,74],[49,90],[52,100]]];
const ri=[[[70,22],[75,21],[78,24],[78,32],[76,41],[79,42],[82,41],[90,35]],[[102,15],[100,19],[96,53],[95,56]]];
const u=[[84,59],[84,72],[86,79],[91,87],[98,87],[103,72],[105,58]];
const bar=[[84,75],[101,74]];
const tails=[[u,bar],[u.slice(0,5),u.slice(4).reverse(),bar],
   [u.slice(0,4),u.slice(4).reverse(),bar,u.slice(3,5)],[u.slice(0,4),bar,u.slice(3)]];
const circle=(x,y,w,h)=>Array.from({length:25},(_,i)=>[x+Math.sin(Math.PI*i/12)*w,y-Math.cos(Math.PI*i/12)*h]);
const a=tails.map(t=>[...gi,...ri,...t]);
const b=tails.map(t=>[...gi,circle(80,32,9,10),ri[1],...t]);
const c=[[[[1,20],[13,20],[12,48]],[[17,20],[31,20],[30,48]],[[46,6],[46,55]],
         [[46,27],[66,26]],[[67,6],[67,55]],circle(42,72,18,14)]];
module.exports={기립:a,기입:b,깽:c};
