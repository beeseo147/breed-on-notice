// 이 컴퓨터(또는 GitHub 서버)에서 두 API가 불러지는지 확인한다.
// 찍는 것은 상태와 건수뿐이다. 키와 요청 주소는 어디에도 찍지 않는다.
const DATA = process.env.DATA_GO_KR_KEY, GEN = process.env.GENRANK_API_KEY;
const scrub = s => [DATA, GEN].filter(Boolean).reduce((t, k) => t.replaceAll(k, '***'), String(s));

// reachOnly: 어떤 응답이든 오면 닿은 것으로 본다(시험용 주소라 404가 정상이다).
async function check(name, url, headers, reachOnly = false) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
    const text = await res.text();
    let note = '';
    try {
      const j = JSON.parse(text), b = j.response?.body;
      note = b ? `resultCode ${j.response.header?.resultCode}, 전체 ${b.totalCount}건` : `JSON 키: ${Object.keys(j).slice(0, 5).join(', ')}`;
    } catch { note = 'JSON 아님: ' + scrub(text.slice(0, 120).replace(/\s+/g, ' ')); }
    if (reachOnly) { console.log(`닿음 | ${name} | HTTP ${res.status} | ${Date.now() - t0}ms`); return true; }
    console.log(`${res.ok ? '됨' : '안 됨'} | ${name} | HTTP ${res.status} | ${Date.now() - t0}ms | ${note}`);
    return res.ok;
  } catch (e) {
    console.log(`안 됨 | ${name} | ${scrub(e.cause?.code ?? e.name)} | ${Date.now() - t0}ms`);
    return false;
  }
}

const results = [];
if (DATA) {
  const q = new URLSearchParams({ serviceKey: DATA, _type: 'json', numOfRows: '1', pageNo: '1' });
  results.push(await check('보호소 공고(공고 중인 개)', `https://apis.data.go.kr/1543061/abandonmentPublicService_v2/abandonmentPublic_v2?${q}&upkind=417000&state=notice`));
  results.push(await check('보호센터 정보', `https://apis.data.go.kr/1543061/animalShelterSrvc_v2/shelterInfo_v2?${q}`));
} else console.log('건너뜀 | DATA_GO_KR_KEY 없음');
if (GEN) results.push(await check('GenRank 강아지 질문', 'https://www.genrank.com/api/v2/categories/animals-dogs/questions?language=ko', { Authorization: `Bearer ${GEN}` }));
else console.log('건너뜀 | GENRANK_API_KEY 없음');
// 보호소 사진이 https로 열리는지(키가 필요 없다)
results.push(await check('보호소 사진 서버(https)', 'https://openapi.animal.go.kr/openapi/service/rest/fileDownloadSrvc/files/shelter/2026/12/x.jpg', undefined, true));

if (!results.length || results.includes(false)) process.exit(1);
