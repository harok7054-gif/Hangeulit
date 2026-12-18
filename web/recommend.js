// Build the practice pool once. Nothing in this file affects OCR ranking.
const contrastSets=[
  '기립 기입 기린 독립 설립 깽', '황제 화제 화재 형제 황자', '고착 교착 교차 도착',
  '사랑 사람 사망', '벌금 월급 발급', '환경 환영 황혼', '발전 반전 발견',
  '결정 결정적 결점 결정권', '책임 책임감 취임', '경험 시험 실험 체험',
  '설명 생명 성명 혁명', '성장 시장 심장', '발음 반응 밝음', '기술 미술 예술',
  '감각 감격 간격', '받침 아침 마침', '방향 방황 상황', '곧장 공장 광장',
  '연결 해결 한결', '안전 안정 인정 일정', '과학 광학 공학', '대학 대화 대회',
  '감정 강점 단점', '학생 학습 학교', '물질 물결 물체', '운동 감동 이동',
  '한글 하늘 한강', '발표 목표 지표', '그림 글씨 이름 기름', '명령 명예 명절'
];
function wordShape(w){
  let count=0,tail=0,cluster=0,vowel=0,tense=0;
  for(const ch of w){
    const n=ch.charCodeAt(0)-44032,c=n/588|0,v=(n/28|0)%21,t=n%28;
    count+=strokesPerJamo[c]+strokesPerJamo[v+19]+strokesPerJamo[t+40];
    if(t)tail++;
    if([3,5,6,9,10,11,12,13,14,15,18].includes(t))cluster++;
    if([9,10,11,14,15,16,19].includes(v))vowel++;
    if([1,4,8,10,13].includes(c))tense++;
  }
  const reason=cluster?'겹받침':vowel?'복합 모음':tense?'된소리':tail>=2?'받침 여러 개':'획이 많은 글씨';
  return {reason,hard:!!(cluster||vowel||tense||tail>=2||count/w.length>=7.5),cluster};
}
function wordCoach(pool,hasWord,rng=Math.random){
  const all=[],hard=[],clusters=[],contrasts=[],recent=[];
  for(const set of contrastSets){
    const group=set.split(' ').filter(hasWord);
    if(group.length<2)continue;
    for(const word of group){
      const other=group.find(w=>w!==word);
      contrasts.push({word,reason:'혼동어 '+other});
    }
  }
  for(const word of pool){
    const feature=wordShape(word);
    const item={word,reason:feature.reason};
    all.push({word,reason:'고른 연습'});
    if(feature.hard)hard.push(item);
    if(feature.cluster)clusters.push(item);
  }
  let reviews=[],counts=new Map();
  function refresh(signals){
    counts=new Map();reviews=[];
    const byWord=new Map();
    for(const {word,issue} of signals){
      counts.set(word,(counts.get(word)||0)+1);
      if(!issue||!hasWord(word))continue;
      const prev=byWord.get(word);
      if(!prev||issue==='miss')byWord.set(word,issue);
    }
    for(const [word,issue] of byWord){
      const reason=issue==='miss'?'기본 모델 오인식':issue==='close'?'후보 점수 근접':'인식 불확실';
      reviews.push({word,reason});
    }
  }
  function pick(items,avoid,even=false){
    // Rejection sampling keeps most draws O(1), even with a large dictionary.
    if(!items.length)return;
    for(let i=0;i<24;i++){
      const item=items[Math.floor(rng()*items.length)];
      if(recent.includes(item.word)||avoid===item.word||!hasWord(item.word))continue;
      if(!even&&counts.has(item.word)&&rng()>1/Math.sqrt(1+counts.get(item.word)))continue;
      return item;
    }
    return items.find(item=>!recent.includes(item.word)&&avoid!==item.word&&hasWord(item.word));
  }
  function draw(mode='smart',avoid='',preferReview=false){
    const even=mode==='mix';
    let choice;
    if(!even){
      if(reviews.length&&(preferReview||rng()<.45))choice=pick(reviews,avoid);
      if(!choice){
        const roll=rng();
        choice=pick(roll<.28?contrasts:roll<.42?clusters:hard,avoid);
      }
    }
    choice=choice||pick(all,avoid,true);
    if(!choice)throw Error('연습 후보가 부족합니다.');
    recent.push(choice.word);
    if(recent.length>8)recent.shift();
    return choice;
  }
  return {draw,refresh,summary:()=>({all:all.length,hard:hard.length,clusters:clusters.length,contrasts:contrasts.length,reviews:reviews.length})};
}
