# Dino Ops Wiki Portfolio

**라이브 포트폴리오 페이지**: https://asdfghjklf201-sudo.github.io/dino-ops-wiki-portfolio/

비용이 드는 AI는 꼭 필요한 질문에만 1장 분량만 읽혀서 쓰고, 자주 바뀌는 현황판은 추가 비용 없는 자동화로 0.20초 만에 갱신하는 쿠버네티스 운영 위키 **Dino Ops Wiki**의 정적 포트폴리오 사이트입니다.

| 핵심 지표 | 실측 / 검증 결과 | 기준 |
|---|---|---|
| 상태 갱신 | **LLM 0회, 0.20초** | 로컬 Prometheus v3.5.0 모의 시나리오 실측 |
| 질문당 입력 | **평균 1,493토큰** (1,169~1,680) | EXAONE v2.5 10문항 평가 세트 (재시도 제외 1회 생성) |
| 지식 변환 | **71개 → 50페이지** | 원자료 54,858자를 정적 31 + 동적 19페이지로 분리 |
| 구현 규모 | **2,329줄 / 테스트 24건** | Python 10모듈, PyYAML 단일 의존성, GPU 불필요 |

## 페이지 구성
- **장애 전후 비교 데모**: 익명화한 `node-03` / `worker-deployment` 시나리오에서 정상(`BEFORE`)과 장애(`AFTER`) 상태 전환 및 답변 변화를 브라우저에서 확인
- **질문별 입력 토큰 뷰어**: EXAONE v2.5 10문항의 실측 입력 토큰, `read_docs`, `sources` 분포 탐색
- **케이스 스터디와 아키텍처**: 정적 지식(LLM)과 동적 관측(Python 0-LLM) 분리 설계 및 직접 내린 의사결정 3가지 정리

## 공개 범위 안내
- 대회 규정상 원자료와 소스 코드 저장소는 비공개로 유지하며, 이 저장소에는 정적 포트폴리오 페이지(`index.html`, `styles.css`, `app.js`, `swarm-canvas.js`, `.nojekyll`)와 공개 가능한 설계 구조 및 로컬 실측 요약만 포함합니다.
- 외부 빌드 도구나 프레임워크 없이 순수 HTML, CSS, JavaScript로 구성해 GitHub Pages로 배포했습니다.
- 페이지 커서 조립 연출은 [gost1930/cursor-swarm-build](https://github.com/gost1930/cursor-swarm-build) (MIT License, [CURSOR_SWARM_LICENSE.txt](CURSOR_SWARM_LICENSE.txt))의 Canvas 2D 엔진 구조를 이식했습니다.

---

**이승원** | AI Engineer (FDE) Portfolio
