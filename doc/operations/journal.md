# Rubricheck 운영 일지

## 2026-12-25 resume draft

가입 후 후속 기록이 없는 계정에서 복원된 결과의 조회 누락과 다음 활동 부재를 구분했다. 방금 제출한 초안이 일치할 때만 현재 편집기로 돌아갈 수 있다. [검증과 한계](runs/2026-12-25-resume-draft.md)

## 2026-12-25 criterion first

Google 홈페이지 첫 유입에서 미리보기, 가입, 가격 방문과 재채점 순서를 구분했다. 작은 화면에서는 무료로 제공하는 첫 항목의 피드백과 두 상품 가격을 예시보다 먼저 안내한다. [검증 기록](runs/2026-12-25-criterion-first.md)

## 2026-12-25 rewrite example

가입 후 15~60초 가격 조회를 첫 유입과 실제 결제까지 연결해 검토했다. 무료 결과에서 Pro와 크레딧의 공통 혜택을 안내하고 예시 글의 수정 제안을 보여 준다. [검증 방법](runs/2026-12-25-rewrite-example.md)

## 2026-12-25 first minute

인증 이후의 첫 가격 조회를 15초 단위로 확인했다. 계정 조회 실패가 가입 화면으로 돌아가던 문제와 새로고침 뒤 복원 실패 시 재시도 경로를 수정하고, 독립적인 조회를 병렬 처리했다. [검증 방법](runs/2026-12-25-first-minute.md)

## 2026-12-25 signup

가입 직후 첫 가격 방문을 미리보기 경로와 시간대별로 나눠 확인했다. 무료 기준별 피드백에서 같은 결과의 요금제를 바로 비교할 수 있도록 변경했다. [검증 및 관찰 계획](runs/2026-12-25-signup.md)

## 2026-12-25 pricing

일반 가격 페이지에서 같은 상품을 두 번 선택해야 하는 것처럼 보이던 구조를 정리했다. 이메일 인증 중에도 선택한 금액과 갱신 조건을 보여 주고 인증 후 결제 전 재확인을 유지한다. [검증 및 관찰 계획](runs/2026-12-25-pricing.md)

## 2026-12-25 conversion

미리보기 후 가입한 사용자가 새 피드백을 건너뛰던 스크롤 문제를 수정했다. 결과에서 선택한 상품의 가격과 결제 조건을 바로 확인하도록 변경했다. [검증 및 관찰 계획](runs/2026-12-25-conversion.md)

## 2026-12-25 daily

팩 구매 후 Pro로 이동할 때 이전 결제를 다시 열던 문제를 수정했다. 결과 연결이 만료되면 사용자가 새 평가용 구매를 선택할 수 있다. 갱신 연체와 해지를 구분하고 기존 결제 관리 화면을 연결했다. 루브릭 수준별 예시와 결제 화면을 운영에서 확인했다. [실행 기록](runs/2026-12-25-daily.md)

## 2026-12-22 daily

총점 누락과 합산 오류를 구분하고, 이전 구독의 해지 통계에서 가격 키를 확인하도록 수정했다. [수정 메모 예시](https://rubricheck.com/blog/revision-memo-example)를 발행하고 운영 경로를 검증했다. [실행 기록](runs/2026-12-22-daily.md)

## 2026-12-14 daily

총점 검증 실패를 기존 보관 절차로 검토해 종료했다. 게스트 미리보기 표시를 개선하고 단일기준 루브릭 예시를 배포했다. [작업 기록](runs/2026-12-14-daily.md)

이 일지는 최신 실행부터 읽는 역순 색인이다. 자동 작업 선택의 기계 상태는 [state.json](state.json), 우선순위는 [backlog](backlog.md), 상세 근거는 [runs/](runs/)에 있다. 공개 저장소이므로 고객 식별자나 비공개 사업 집계는 기록하지 않는다.

## 2026-12-10 daily

- 인증된 보관함의 새 루브릭 구조화 실패를 코드·단계별로 확인했다. 자료 원본을 열거나 재평가하지 않았고, 기존 수정과 같은 입력 형태인지 확인할 수 없어 미해결 상태를 유지했다.
- 평가 결과 화면이 계정 요약 응답을 기다리는 경로를 확인했다. 계정 전환·로그아웃 보호를 검증하기 전까지 단순 분리는 보류한다. 과거 모바일 지표의 원인으로 단정하지 않는다.
- 영어 루브릭 비교 글의 로컬 빌드, SEO, 브라우저 내 워크스페이스 이동을 검증했다. 운영 게시 여부는 실제 출시 후 별도로 확인한다. [실행 기록](runs/2026-12-10-daily.md).

## 2026-12-09 daily

보관함의 새 총점 불일치 오류를 검토하고 원본을 보존해 종료했다. 열 순서가 바뀐 명시적 배점표와 모바일 입력 복귀를 개선하고 모델 구조화의 시작·종료 관측 및 PDF 표 복사 예시를 배포했다. [운영 기록](runs/2026-12-09-daily.md)

## 2026-12-07 total incident

총점 불일치 보관 건의 단계·코드·상태를 조회하고, 재시도가 총점을 누락해 통과하는 별도 문제를 합성 자료로 재현해 수정했다. 운영 반영을 확인했다. [후속 기록](runs/2026-12-07-total-incident.md)

## 2026-12-06 daily

기존 종료 건과 신규 AI 채점 실패를 구분하고 판정·원본 보존·미처리 잔여를 검증했다. 게스트의 긴 초안 복구, 채점 출력 형식과 진단, 문헌 검토 비교표 예시를 출시했다. 12월 7일 전후 비교에 사용할 사전 기준을 남겼다. [실행 기록](runs/2026-12-06-daily.md)

## 2026-12-03 daily

운영 평가 실패의 근거와 종료 판정을 감사 기록으로 남기고 원본과 만료 기한을 확인했다. 배점표 처리와 오류 후 재시도 안내, 관리자 미처리·종료 구분, 주석 참고문헌 예시를 배포했다. [실행 기록](runs/2026-12-03-daily.md)

## 2026-12-02 daily

- 성숙한 첫 결과와 첫 결제를 확인했다. 게스트 미리보기와 가입 창에 가입 후 짧은 항목별 피드백을 명시하고 사이트 내부 자가평가 예시를 게시했다. `515207e` 운영 도메인과 모바일·데스크톱 흐름을 확인했다. [실행 기록](runs/2026-12-02-daily.md)

## 2026-11-30 weekly

- GA4 최신 업로드의 합계와 동기간 비교 공백을 확인했다. 같은 7일의 실제 평가 결과·가입·재사용은 늘었고 실패 시도의 반복을 추적한다. 홈·제품·요금제·도움말 카피를 정리해 `a4c9b8e` 운영에서 확인했다. [실행 기록](runs/2026-11-30-weekly.md)

## 2026-11-28 daily

- 성숙한 첫 방문→결과 및 첫 결과→결제 집단을 대조했다. 게스트 첫 화면에서 입력 옵션을 앞으로 보이게 수정해 `2d1b4a2`로 배포했다. 운영 브라우저에서 입력·키보드·합성 결과를 확인했다. [실행 기록](runs/2026-11-28-daily.md)

## 2026-11-27 Grading failures 정리

- PDF 가중치 열 누락 수정 운영 배포. 사용자 승인으로 개별 기록을 정리했고 재조회 잔여 0건을 확인했다. 원본 평가 성공과는 구분한다. [실행 기록](runs/2026-11-27-grading-cleanup.md).

## 2026-11-27 Grading failures 대응

- 명시된 가중치 루브릭과 기술 오류의 재시도 안내를 수정해 운영에 반영했다. 보관된 가중치 입력의 구조화는 오프라인 통과했고 원본 평가 결과와 나머지 실패는 미해결이다. [실행 기록](runs/2026-11-27-grading-incident.md).

## 2026-11-27 daily

- 주간 보고서 원본을 보존하고, 같은 적격 분모로 첫 결과→결제 시작→첫 결제를 대조했다. Stripe 지급 거래와의 일치와 Checkout 세션 동일성의 한계를 구분했다.
- 관리자 공통 분모 보고서와 인용문 예시 글을 `353ce43`으로 배포했다. 공개 경로와 관리자 미인증·인증 응답 확인 완료. [실행 기록](runs/2026-11-27-daily.md).

## 2026-11-25 운영 배포

- 승인된 두 변경을 `252162c`로 운영에 반영했다. Paraphrasing 글 게시와 관리자 경계를 확인했다. [운영 배포 기록](runs/2026-11-25-release.md).

## 2026-11-25 daily

- 실제 유효 결과 열람부터 결제 시작까지 완결 집단을 비교했다. Stripe 구독·일회성 크레딧 결제는 별도로 확인했다. 연결 전환율은 미확인이다.
- 관리자 보고서의 열람 기준을 수정하고 실제 관리자 진입으로 로컬 검증을 통과했다. Paraphrasing 초안을 작성하고 6개 브라우저 사례를 통과했다. 게시일과 운영 URL은 비어 있다. [실행 기록](runs/2026-11-25-daily.md).

## 2026-11-24 Thesis 게시

- 후속 요청의 승인으로 검증한 Thesis 글을 게시했다. `57f0f8c` 운영 READY 및 공개 경로 확인 완료. [배포 기록](runs/2026-11-24-thesis-release.md)

## 2026-11-24 daily — 로컬 검증

- 오늘 요청에 따라 기존 자동 배포 위임을 적용하지 않고 읽기·초안·로컬 검사만 완료했다. 원본 보고서 해시 전후 일치·GSC 일별/기간 대조, GA4 권한/확정일 공백 확인. 기존 연체 갱신 invoice paid와 같은 현재 subscription active·latest invoice 일치를 확인했으며 결제 조작은 없다.
- source UTC72h/24h terminal 대조, 미답변 없는 feedback·bounded quiz GET 완료. 보관함 목록 GET의 만료 색인 쓰기는 호출하지 않아 현재 신규 유무는 미확인이고 기존 실패는 미해결 유지한다.
- thesis 예시 글·본문 도식을 미연결 초안으로 준비하고 비공개 통합 스냅샷 build·TypeScript·lint·SEO132·모바일3폭6사례·WCAG·실제 일반 기준 CTA·noJS 검증 통과. 기존 rubric-points 후속도 확인했다. 게시는 null, root registry/route/SEO 미변경, push/업로드/배포 없음.11/25 신규 근거와 별도 승인 필요한 게시 제안,12/15 기존 글 성과 확인. [실행 기록](runs/2026-11-24-daily-local.md).

## 2026-11-23 weekly

- 주간 기준선·일일 품질·결제·퀴즈 점검 완료. 최초 UTC−07 기준선을 재현해11/16 UTC−08 후속 정정을 바로잡았다. 성장 성과는 미확인이며 기존 실패 항목은 미해결 보존한다. Stripe 원천 읽기는 복구됐으나 현재 갱신은 past_due라11/24 자동 재시도 후 확인한다.
- 개발 전용 보안 패치로 전체 audit13→0·production0, 운영 그래프·직접 버전 보존. 문단 전환 예시 글·초안 비교 CTA 출처 보완과 기존 루브릭 피드백 후속을 build·TypeScript·lint·SEO131·모바일3폭9사례 WCAG·CTA·noJS로 검증했다. 사용자 지속 자동 배포 위임으로 소스 `c31c1f1` main push·production READY·정확한 SHA·도메인·7개 공개 경로200·메타데이터·도식·CTA·제한 범위 오류 집계 없음 확인. [문단 전환 예시 글](https://rubricheck.com/blog/paragraph-transition-examples)11/23 게시,11/30·12/21 후속. 기존 사용자 지침 수정은 제외했다. [실행 기록](runs/2026-11-23-weekly.md).

## 2026-11-22 daily

- 신규 rubric 실패의 OCR 배점 배치를 오프라인 진단했다. 원 모델 응답·검증 필드가 없어 원인은 미확정이며 검증을 완화하지 않고 미해결 보관한다. 무과금 합성 3경로·관련 회귀 45개 통과. 피드백 신규 미답변 없음·source-clock72h/24h 시작/terminal 대조 완료. 식별자 없는 네트워크 신호·짧은 후속 관측·Stripe 재인증·stale 보고서 한계 유지.
- 결론 예시 글·본문 도식·제품 진입을 작성하고 격리 build·TypeScript·lint·SEO130·모바일3폭 WCAG·CTA 검증을 완료했다. 기한인 no-rubric 글의 운영 본문과 실제 No rubric 선택을 확인했으며 원발행일은 유지한다.
- 사용자 명시 승인 후 [결론 예시 글](https://rubricheck.com/blog/essay-conclusion-example)을 게시했다. 소스 `1b45b78` production READY·정확한 SHA·운영 도메인, 새 글·기존 글·목록·사이트맵·workspace200·canonical·본문 도식·CTA와 제한 범위 오류 집계 없음 확인. 기존 자동 검토 차단은 재개 승인으로 해제됐으며 향후 검증된 통상 변경도 별도 확인 없이 배포하도록 권한 원장에 재확인했다.11/29·12/20 후속. [실행 기록](runs/2026-11-22-daily.md).

## 2026-11-21 daily

- 신규 보관 항목·피드백 없음과 source-clock72h/24h terminal 대조를 확인했다.11/21 복구 판단은11/19 배포를 유지하고 추가 원인별 변경은 근거 부족으로 판정 불가다. 짧은 후속 관측을 미복구로 확정하지 않았다. Stripe 재인증·stale 보고서·시간대 기준선 한계는 유지한다.
- [주제문 예시 글](https://rubricheck.com/blog/topic-sentence-examples)을 게시하고 근거 설명 글에 직접 일반 기준 진입을 보완했다. 격리 build·TypeScript·lint·SEO129·모바일3폭·WCAG·도식·일반 기준 선택을 통과했다. `6677e6e` production READY·도메인·공개200·메타데이터·도식·CTA와 제한 범위 error/fatal 집계 없음 확인. 실제 색인·전환·복구 효과는 미측정이다.11/22 신규패턴,11/23 복구근거·기준선,11/28·12/19 새 글 후속. [실행 기록](runs/2026-11-21-daily.md).

## 2026-11-20 daily

- 평가 실패 보관함·피드백 전체 읽기와 source-clock 72시간 시작/terminal 대조를 완료했다. 신규 보관 항목은 없었지만 안내 노출·같은 오류 복구가 연결되지 않아 개선 효과는 미확인이다. Stripe 앱은 재인증이 필요하고 GSC 11/08·GA4 11/09 자료는 stale이다.
- [출처 평가 예시 글](https://rubricheck.com/blog/source-evaluation-example)을 게시하고 검토 기한인 반론 글에 직접 No rubric 진입을 보완했다. TypeScript·lint·격리 production build·SEO 128경로·320/390/1280px·WCAG·CTA/일반 기준 선택 검증 통과. 소스 `dedfe8e`의 Vercel production READY·도메인·공개 200·메타데이터·본문 도식·실제 일반 기준 선택과 최근 제한 범위 error/fatal 집계 없음 확인. 검색 색인·전환 효과는 미측정이다.
- 11/21 새 패턴 관측, 11/23 보고서·시간대 기준선·개발 도구, 새 글 11/27·12/18 확인을 유지한다. [실행 기록](runs/2026-11-20-daily.md).

## 2026-11-19 daily

- 누적 평가 실패를 원본 점수 구조별로 진단하고, 명확한 표의 모델 없는 판독과 누락·합계 모순의 구체적 수정 안내를 구현했다. 숫자 임의 보정 없이 사용량을 반환하며 부분합·환산·공통 등급표·감점 등 독립 검토의 경계 사례를 회귀로 보강했다. 소스 `c941158` production READY와 합성 입력 안내·미리보기 반환을 확인했다. 검증된 모든 보관 항목은 ID별 삭제 200 후 전체 목록이 비었음을 재조회했고 로컬 원본 사본도 제거했다. 학생의 실제 과제 결과를 복원했다고 주장하지 않는다.
- 오늘 [두 출처를 연결하는 문단 예시](https://rubricheck.com/blog/synthesis-paragraph-example)를 게시했다. 전체 355건·최종 관련 62건·7개 언어 브라우저·production build·SEO 127경로·모바일 본문 도식·CTA 검증 통과. 운영 글·목록·sitemap·workspace·메타데이터·본문 도식·CTA와 최근 조회 범위 error/fatal 없음 확인. 신규 보고서는 없으며 Stripe 재인증과 과거 시간대 기준선 재대조가 남아 있다. [실행 기록](runs/2026-11-19-daily.md).

## 2026-11-18 daily

- 첫 평가 입력 실패의 여섯 고정 코드를 개인정보 없이 구분하는 진단과 [역개요 글](https://rubricheck.com/blog/reverse-outline-example)을 게시했다. 전체 339건·TypeScript·lint·build·SEO 126경로·320/390/1280px·키보드 스크롤·CTA 검증 통과. 사용자의 main 반영·운영 배포 명시 승인 후 소스 `8822c26`의 Vercel READY·도메인·글·목록·sitemap·workspace·메타데이터·본문 도식·CTA·malformed JSON 400과 조회 범위 내 error/fatal 없음 확인. 상태 `verified_production`; 실제 진단 수집·개선 효과는 별도 관측한다. 앞으로 검증된 통상 변경의 지속 배포 위임도 운영 기준에 재확인했다.
- 인증된 관리자 읽기에서 새 루브릭 구조화 실패를 확인해 미해결로 유지했다. Stripe 앱 재인증이 필요해 자동 재시도 결과는 미확인이다. 새 분석 보고서는 없고 과거 시간대 기준선 모순도 재대조가 필요하다. 운영 의존성 감사는 0건, 개발 도구 경고는 별도 후속으로 분류했다. [실행 기록](runs/2026-11-18-daily.md).

## 2026-11-17 daily
- 최근 first-party 평가 실패의 최대 관측 범주는 `validation_input`이지만 여러 입력 오류가 합쳐져 있어 특정 원인은 미확정이다. 인증된 평가 실패 보관함에는 루브릭 구조화 항목이 남아 있고, 전일 항목 수 감소는 보관 만료 때문에 복구 증거가 아니다. 결제 자동 재시도는 현지 17:40 이후 예정이며, 새 GSC/GA4 완결 보고서는 없다. 7일 첫 결과 확인율과 검색 효과는 판정하지 않았다.
- 새 글 [How to Check Rubric Points and Weights Before Reviewing a Draft](https://rubricheck.com/blog/check-rubric-points-and-weights)를 게시했다. TypeScript·lint·build·SEO 125경로·390px 본문 도식 검증을 통과했고, 콘텐츠 커밋 `7b45bd5`의 Vercel production 배포가 READY였다. 공개 글·목록·사이트맵·workspace와 canonical·BlogPosting·도식·CTA를 확인했다. 11/24 색인·CTA, 12/15 완결 검색·첫 결과 경로를 검토한다. [실행 기록](runs/2026-11-17-daily.md).

## 2026-11-16 grading incident
- 사용자의 누적 실패 처리 요청에 따라 인증된 보관함 4건을 건별 대조했다. 루브릭 구조화 3건 중 2건은 같은 actor의 별도 시도에서 반복됐고 후속 성공이 관측되지 않았다. 나머지 1건은 결과 연결 근거가 부족하다. AI 평가 실패 1건의 뒤이은 별도 성공은 실패한 시도의 복구가 아니다. 원인·복구 증거가 없어 4건 모두 삭제하지 않았다.
- 평가 모델의 JSON 출력 형식과 `incomplete`·refusal·failed 응답 선검사를 보강하고, 개인정보 없는 제한된 진단만 남겼다. 전체 테스트 335/335, TypeScript·lint·build 통과. main `f920343` 배포는 Vercel READY·도메인 연결·공개 workspace·인증 보관함 GET을 확인했다. 새 실패율 개선은 미측정이며 배포 직후 runtime 로그 조회는 도구 시계 불일치로 미확인이다. 11/17 신규 실패 범주와 루브릭 원본 배점 구조를 재점검한다. [실행 기록](runs/2026-11-16-grading-incident.md).

## 2026-11-16 daily
- 신규 평가 실패를 인증 보관함·Vercel·first-party 이벤트로 대조했다. 같은 요청의 두 모델 출력이 `invalid_json`으로 종료됐고 무료 예약은 해제됐다. 뒤이은 별도 평가 성공은 원 요청 복구가 아니므로 새 보관 기록과 기존 루브릭 구조화 실패를 유지했다. 합성 재현 5/5와 관련 회귀 40/40 통과; 원인 구분 전 평가 정책은 변경하지 않았다.
- Stripe의 새 발급사 거절과 열린 청구서·기한이 지난 구독을 확인했다. 자동 재시도가 11/17 17:40 PST에 예정돼 있어 그 뒤 상태를 다시 확인한다. 고객 연락이나 수동 결제 변경은 하지 않았다. 새 보고서 업로드는 없고 검색·전환 효과는 미측정이다.
- **11/16 정정:** Vancouver의 11/01 표준시 전환 후에도 UTC−07을 고정 사용한 과거 코호트 경계가 잘못됐다. 날짜별 UTC 경계로 재집계하니 10/31–11/06 비공개 기준선의 분모·분자·율이 달라졌다. 2배 절대 목표를 비공개 기록에서 재산정한다. 11/15 daily와 최신 성숙 코호트 값은 변경되지 않았다.
- 오늘 새 글 [How to Turn Rubric Feedback into a Revision Plan](https://rubricheck.com/blog/turn-rubric-feedback-into-revisions)은 본문·도식·출처·CTA 및 TypeScript·lint·build·SEO 124경로·모바일 렌더를 검증했다. 최초 자동 승인 검토 후 사용자가 `main` 게시를 명시적으로 승인해 콘텐츠 커밋 `49bb705`를 push했다. Vercel 배포 `READY`와 공개 글·목록·사이트맵·workspace·메타데이터를 확인했다. 11/23과 12/14에 수집·유입·첫 연결 결과를 점검한다. 검색·전환 효과는 미측정이다. [실행 기록](runs/2026-11-16-daily.md).

## 2026-11-15 daily
- 인증 보관함·피드백·Stripe live·첫 평가 이벤트·Vercel 로그를 점검했다. 신규 실패 결제·종료형 평가 장애는 관측되지 않았고, 기존 루브릭 구조화 실패는 미해결로 유지했다. 최신 성숙 코호트는 기준 주간과 대부분 겹쳐 전후 효과로 해석하지 않았다.
- [How to Check an Essay Without a Rubric](https://rubricheck.com/blog/check-essay-without-rubric)를 게시했다. 가상 예시·도식·출처·일반 기준 CTA를 포함했고 빌드·SEO 123경로·모바일/데스크톱·운영 경로를 검증했다. 검색·첫 결과 확인 증가 효과는 아직 미측정이다.
- 다음은 11/16 완결 보고서 확인, 11/17 실패 원인·식별 포괄률 및 검색→첫 평가 경로 점검, 11/22 새 글 색인·CTA 점검이다. [실행 기록](runs/2026-11-15-daily.md).

## 2026-11-14 dual-activation-goal
- 사용자가 첫 평가 후 7일 내 유효 결과 **확인율 90% 이상과 확인 고유 사용자 수 2배 이상**을 함께 확정했다. 같은 성숙한 7일 첫 관측 시작 코호트로 두 지표를 정의하고 비공개 기준선·출처/랜딩 집계를 재확인했다. 2026-03-08 이후 Vancouver UTC-07:00을 사용해 오래된 Supabase 시간대 규칙을 피했다.
- 두 연속 성숙 코호트로 2027-01-30까지 판정한다. 복구율은 신규 실패 범주에서 가장 큰 원인 하나를 11/17 확인하고 11/21 변경 출시를 판단한다. 사용자 수는 검색→홈/도구 진입과 기존 콘텐츠의 색인·CTA를 같은 기간 자료로 검토한다. 11/24까지 출시되면 12/10에 첫 완결 출시 후 비교를 계획한다.
- 계측은 이미 production에 있으나 이번 후속 실행의 지표 상승은 아직 관측되지 않았다. 비공개 사업 수치는 Git 제외 owner 기록에만 저장했다. 상세는 [이중 목표 실행 계획](runs/2026-11-14-dual-activation-goal.md).

## 2026-11-14 activation-plan
- 요청된 첫 결과 확인 비율 2배는 현재 기준선에서 100%를 넘는다. 목표 해석을 사용자에게 물었으며, 그동안 첫 시도 실패와 7일 내 복구를 분석했다.
- Supabase의 구버전 Vancouver 시간대 변환 오류를 실제 SQL로 확인해 UTC-07:00 경계로 코호트를 수정했다. 기존 공개 기록에는 비공개 원시 집계가 없으며 수정한 분자·분모도 Git 제외 owner 기록에 남겼다.
- 첫 게스트 시도의 검증 실패가 가장 큰 관측 손실 구간이지만 기존 범주는 원인별 수정 선택에 부족했다. 고정된 원인 유형만 저장하는 migration·서버 분류·관리자 요약을 배포했다. 테스트와 운영 배포·공개 경로 smoke·오류 로그를 확인했다. 전환 성과는 아직 관측하지 않았다.
- 11/17 원인별 신규 집계·식별 포괄률을 확인하고 첫 복구 변경 하나를 고른다. 기존 루브릭 총점 불일치와 인증 보관함 재확인은 별도 미완료로 유지한다. [실행 계획](runs/2026-11-14-activation-plan.md).

## 2026-11-14 po-priority
- 모드: owner auto + PO 지표 우선순위. 1순위 운영 지표를 **첫 평가 시작 후 7일 내 유효한 결과 확인율**로 정했다. 가입 전 게스트 평가가 실제로 관측되므로 가입을 첫 가치 경험의 분모로 삼지 않는다. 방문·로그인 active user, 가입·구독 건수는 단계별 보조 지표로 유지한다.
- Stripe live의 최근 두 완결 28일 신규 구독과 양수 결제 invoice를 읽기 전용으로 대조했다. 표본이 작고 가입·첫 평가 분모가 없으므로 구독 전환율이나 MRR 변화로 해석하지 않았다. 비공개 수치·통화별 금액은 공개 기록에서 제외했다.
- Supabase first-party의 관측 완료 코호트에서 게스트·계정 첫 평가 시작, 결과 확인, 별도 후속 평가를 집계했다. 첫 결과를 가입 전에 확인한 사례가 많아 가입 후 완료율만으로는 실제 활성화를 놓친다. 익명 방문자 연결·테스트 제외·수집 시작 전 이력의 한계가 있어 비공개 집계는 로컬 전용으로 보관했다.
- 오늘 글 [How to Explain Evidence in an Essay Paragraph](https://rubricheck.com/blog/explain-evidence-in-an-essay)의 본문·메타데이터·렌더 경로·모바일 대응 도식을 작성하고 게시했다. 변경 lint·production build·SEO 122경로·로컬 390/1280px 렌더를 통과했다. main `86a4b46`의 Vercel 배포 READY와 도메인 연결, 운영 글·목록·sitemap·workspace·canonical·BlogPosting·도식·CTA를 확인했다. 배포 후 error/fatal 로그는 조회 범위에서 비어 있었다.
- 오늘 first-party 평가 이벤트에서 서버 실패로 분류된 항목은 관측되지 않았고 결제 웹훅 실패 장부는 비어 있었으며, Vercel 평가 route의 최근 24시간 오류 군집도 없었다. 이 집계는 고유 요청 전체의 성공률이 아니다. 인증된 평가 실패·피드백 보관함은 키를 출력하지 않는 조회 경로가 입력 대기 문제로 실패해 미확인이다. 11/13의 루브릭 총점 불일치는 계속 미해결로 취급한다. Stripe 신규 실패 결제도 별도 확인이 필요하다.
- 상태: `verified_production`(글) / `measurement_partial`(인증 보관함·신규 실패 결제 미확인). 11/21 색인·CTA, 12/12 완결 검색·첫 결과 확인 경로를 검토한다. 관리자 보관함은 다음 daily에 재조회한다. 상세는 [실행 기록](runs/2026-11-14-po-priority.md).

## 2026-11-13 daily-grading

- 모드: owner daily + 사용자 요청에 따른 Grading failures 우선 처리. 인증된 보관함·first-party terminal·Vercel 오류를 대조했다.
- 외부 연결 이미지가 있는 DOCX가 평가 전에 파싱 실패한 원인을 실제 보관 원본으로 재현했다. 외부 파일 접근 차단을 유지하면서 400·재저장/PDF/텍스트 안내, 과금·진단 보관 제외와 언어별 메시지를 구현했다. 예상된 400은 서버 오류 로그에서도 제외했다.
- 루브릭 총점 불일치 구조화 사례는 안전한 복구가 확인되지 않아 보관함에 유지한다. 사용자 요청에 따라 **처리 완료된 파싱 사례만** ID별 삭제하고 재조회했다. 삭제는 원래 DOCX가 자동으로 평가 가능해졌다는 뜻이 아니다.
- 미국 영어권 논증 과제용 [Counterargument Paragraph Example](https://rubricheck.com/blog/counterargument-paragraph-example)을 게시했다. 근거 자료·가상 예시·모바일·접근성·SEO·CTA를 확인했고 검색·전환 성과는 미측정이다.
- 의존성 복원 중 기존 Next.js의 critical 보안 권고를 발견해 패치했다. production 의존성 감사 0건, 전체 테스트 323/323, build·SEO 121 통과. 개발 도구 감사 경고와 기존 홈 화면 lint 경고는 후속으로 유지한다.
- 상태: `verified_production`. 제품 변경 main `7d37808`의 Vercel 배포 READY, 운영 글·목록·sitemap·CTA 및 합성 DOCX 400, 배포별 error/fatal 로그 없음 확인. 삭제한 항목은 재조회에서 사라졌다. 다음은 11/14 미해결 평가 실패, 11/20 새 글 색인·CTA, 12/11 완결 검색·첫 평가 경로 확인. 상세는 [실행 기록](runs/2026-11-13-daily-grading.md).

## 2026-11-12 daily-blog

- 요청: owner auto/daily에 매일 글 1편을 추가하고 오늘 글을 즉시 게시. 현지 날짜별 중복 확인과 국가·검색어 근거 판단을 지침에 넣었다.
- 미국 영어권의 `discussion board response example` 글을 게시했다. 미국 검색 유입과 기존 콘텐츠 공백을 근거로 선택했으며 이 검색어의 국가별 검색량·전환은 미측정이다.
- 상태: `verified_production`. main `ec173af6`의 Vercel 배포 READY, 운영 글·목록·sitemap·CTA 및 canonical·BlogPosting 확인. build·SEO 120·모바일/접근성 브라우저·성장 경로 테스트 통과.
- 다음: 11/19 색인·링크·CTA, 12/10 완결된 검색·첫 평가 경로 검토. 11/12의 일반 daily 운영 점검은 별도 미완료. 상세는 [실행 기록](runs/2026-11-12-daily-blog.md).

## 2026-11-11 daily-grading-cleanup

- 모드: auto에서 기한이 된 daily 선택, 사용자 요청으로 기존 관리자 평가 실패 기록의 해결 여부와 삭제를 추가 확인했다.
- 기존 항목 모두 각각의 게스트 방문 흐름에서 후속 평가 결과 생성이 확인됐다. 사용자 요청에 따라 기존 기록과 보관 원본을 ID별 삭제했고, 인증된 production 목록 재조회가 비어 있음을 확인했다. 원래 기준표의 배점 문제까지 해결됐다는 뜻은 아니다.
- 신규 보관함 항목과 새 server terminal 실패, 새 피드백, 새 결제 웹훅 실패는 관측 범위에서 없었다. runtime 개별 로그는 보존 기간 제한이 있었다. 코드 변경·배포 없음.
- 다음: 11/12 daily 신규 실패·피드백·결제 점검, 11/17 콘텐츠·퀴즈·영어 랜딩 수집 확인. 상세는 [실행 기록](runs/2026-11-11-daily-grading-cleanup.md).

## 2026-11-10 admin-blog-publish

- 모드: 사용자 지침에 따른 daily + incident + content. 기존 관리자 비밀키 인증을 통해 평가 실패·퀴즈 집계 읽기 경로를 확인했다. 이메일 인증 우회용 무인증 경로를 추가하지 않았다.
- 평가 실패 보관함의 구조화 오류를 원본과 로그로 대조했다. 항목 배점 합계와 총점이 충돌하거나 항목별 배점이 빠진 기준표가 확인됐다. 임의 점수 보정 없이 7개 언어 사용자 안내에 배점 점검·배점 내역 확인을 추가했다.
- 신규 영어 글의 실제 블로그 route, 메타데이터, 내부 CTA, sitemap을 구현했다. 사용자 상시 게시 위임에 따라 별도 승인 없이 검증 후 production에 게시한다. 세부 상태는 [실행 기록](runs/2026-11-10-admin-blog-publish.md)에 남긴다.
- 상태: `verified_production`. 전체 321·SEO 119경로·lint·production build·격리 브라우저 검사 통과. main 커밋 `c7b5f18`의 Vercel 배포가 READY이고 운영 도메인의 글·목록·canonical·BlogPosting·sitemap을 확인했다. 11/17 색인·새 평가 실패, 12/08 콘텐츠/재사용/구독 성과를 재검토한다.

## 2026-11-10 grading-content

- 모드: 사용자 후속 요청에 따른 daily + incident + content. 선택: GRADE-001 운영 실패 분류와 업로드 예외 수정, CONTENT-001 신규 글 작성.
- 결과: malformed multipart가 평가 전 500으로 기록되던 경로를 400·재시도 안내로 수정했다. 루브릭 총점 불일치 실패는 후속 성공을 대조했으나 원본 없이 원인을 확정하지 않았다. 관리자 보관함 전체는 미열람이며 해결 0건/전체 해결로 단정하지 않는다.
- 새 영어 글 [초안](../seo/drafts/2026-11-10-compare-essay-drafts-with-rubric.md)을 오늘 작성·검토했다. 공개 게시는 별도 승인 전까지 보류한다.
- 상태: `verified_production`; focused 34, lint, build 통과. 커밋 `d5626b6` production READY·도메인 연결, 합성 malformed 요청 400과 배포 warning 확인, 배포별 error/fatal 0건. 실제 신규 업로드 성공률과 관리자 보관함 전체는 미확인. 상세 [실행 기록](runs/2026-11-10-grading-content.md).

## 2026-11-10 growth-quiz

- 모드: weekly + daily 후속. 사용자 요청: 새 보고서를 반영해 국제 유입·구독 성장 및 퀴즈 미사용 원인을 조사하고 개선 실행.
- 선택: ACCESS-001 새 보고서 재분석, SEO-001 기존 랜딩 개선, QUIZ-001 발견·첫 사용·측정 점검.
- 상태: `verified_production`. 신규 보고서·동의 기반 first-party·구독 스냅샷 분석, 영어 랜딩 안내와 퀴즈 샘플→생성 CTA/공개 계측 구현. 전체320·브라우저14그룹·수정 lint·build·독립검토 통과.
- 커밋 `6a97aba` production READY·도메인 연결·운영 smoke6그룹 통과, 배포별 error/fatal 기록 없음. 운영 퀴즈 관리자 집계와 GA4 실제 수신은 미확인. 11/17 수집/첫 사용 경로, 12/08 28일 성장·재사용·구독 검토. 상세: [growth-quiz](runs/2026-11-10-growth-quiz.md).

## 2026-11-10 report-analysis

- 모드: auto 후속. 선택: ACCESS-001 보고서 분석·Git 제외, DATA-001 GA4 이벤트 정의 점검, SEO-001 다음 근거 정리.
- 결과: 업로드 원본을 Git에서 제외하고 owner 스킬의 분석 중단 규칙을 제거했다. GSC 두 28일 구간 비교를 완료했고 검색 클릭·노출·CTR 개선을 확인했다. GA4 폼·스크롤 이벤트는 측정 변경 이후 보이지 않아 제품 전환 지표로 사용하지 않는다.
- 상태: Git 제외 규칙·skill validator·JSON·diff·production build 검증 통과. GA4 랜딩·유입 sessions, key events, property timezone·threshold와 GSC query×page는 미확인. 상세 수치는 Git 제외 비공개 기록에 보관.
- 다음: 필요한 보완 export 확보 후 한 기존 랜딩 개선; first-party 고유 평가 결과 점검.
- 상세 기록: [2026-11-10 report analysis](runs/2026-11-10-report-analysis.md)

## 2026-11-09 first-report

- 모드: auto. 현지 2026-11-09에 시작해 2026-11-10에 종료.
- 선택: ACCESS-001 새 업로드 점검, BILL-001 결제 실패 원천 대조.
- 결과: 공개 저장소의 GA4 업로드 메타데이터에서 개인 계정명을 발견해 보고서 분석과 커밋을 보류했다. Stripe live에서는 이전 실패 기록이 동일 청구의 반복 시도이며 이후 결제 완료·구독 active임을 확인했다.
- 상태: GSC/GA4 지표는 미측정. 코드 변경·배포 없음. 비공개 상세는 Git 제외 기록에 보관.
- 재개: 식별 정보를 제거한 보고서와 기간·필터 manifest가 필요하다. 다음 daily에는 신규 결제 실패와 평가 결과를 확인한다.
- 상세 기록: [2026-11-09 first report](runs/2026-11-09-first-report.md)

## 2026-11-09 report-ingestion

- 모드: 운영 설정 변경
- 선택: OPS-003 보고서 업로드 방식 추가, ACCESS-001 API 연결 요구 제거
- 이유: GSC·GA4 API 연결 부담 없이 owner가 최신 집계 근거를 반복 사용할 수 있게 하기 위해서다.
- 현재 상태: `doc/report/` 규격과 주기, 개인정보 경계, 최신성 판정, owner 자동 탐색 규칙 작성. skill validator·JSON·링크·diff 검사 통과. 구현 커밋 `2358f9c`가 Vercel production `READY`이고 `rubricheck.com`에 연결됨.
- 사용자 작업: 매주 월요일 최근 완결 56일 GSC·GA4 보고서를 업로드한다. 월간 retention 보고서는 매월 첫 월요일에 추가한다.
- 상세 기록: [2026-11-09 report ingestion](runs/2026-11-09-report-ingestion.md)

## 2026-11-09 owner-journal-release

- 모드: auto
- 선택: OPS-002 운영 일지·자동 작업 선택·main 배포 위임 반영, QUAL-001/GROW-001 검증 후 출시, ACCESS-001 연결 안내
- 이유: 다음 실행의 자율성을 확보하고 이미 로컬 검증된 사용자 영향 수정을 production까지 완료하기 위해서다.
- 완료: 스킬 validator, 전체 테스트 318건, 변경 코드 lint, production build, 독립 검토, staged diff 검사 통과. 커밋 `881a59f`를 main에 push했다.
- 배포: Vercel production `dpl_EW6jxpfjUeAjiGorMRFoPQY3aNjT` READY. 홈과 `/ai-quiz-generator` 공개 smoke 통과, 배포별 error/fatal log 없음. project 오류 조회에서 malformed multipart 요청 2건이 `/api/evaluate` validation 단계에서 거부됐으며 이번 변경의 회귀 증거는 없음.
- 보안 확인: PR #8의 구형 Node 차단은 2026-10-28 이후 신규 배포가 패치된 Node를 사용한다는 [Vercel 공식 공지](https://vercel.com/kb/bulletin/node-js-security-advisory)로 해제했다.
- 다음 확인: 2026-11-10 daily, +7일 품질·수집, +28일 검색·첫 사용. 실제 GSC/GA4 계정 연결은 ACCESS-001 후속으로 남김.
- 호스트 정정: Git 잠금으로 오인될 수 있는 `.lock` 접미사 대신 `rubricheck-owner-active-run` 디렉터리로 동시 실행을 조정한다.
- 상세 기록: [2026-11-09 owner journal release](runs/2026-11-09-owner-journal-release.md)

## 2026-11-09 bootstrap

- 모드: weekly
- 완료: owner skill·역할·운영 기준·backlog·상태 구성, 소수 배점 상한 수정, 내장 랜딩 개인정보 분류 수정.
- 검증: 전체 테스트 318건, 공식 skill validator, JSON/TOML/링크 검사 통과.
- 출시: 당시 미커밋·미배포. 후속 RELEASE-001로 이관.
- 상세 기록: [2026-11-09 bootstrap](runs/2026-11-09-bootstrap.md)
