---
title: "KT Cloud Associate 01 - 클라우드 개념과 KCP"
date: 2026-12-04
draft: false
record_period: "학습일 2026.12.02"
description: "클라우드 서비스 모델과 배포 방식, 장애 영역, AI Foundry의 검색 증강 생성 구조를 정리했다."
categories: ["Learning"]
series: ["kt cloud Certified Associate"]
series_order: 1
weeks: []
record_type: "article"
study_date: "2026-12-02"
tags: ["KT Cloud", "Cloud", "OpenStack", "Kubernetes", "RAG"]
---

부트캠프에서 AWS와 OpenStack을 다룬 뒤 KT Cloud 자격 인증을 준비하며 클라우드의 공통 개념과 공급자별 차이를 이론 중심으로 공부했다. 구성도는 개념 설명용이다.

**시리즈:** **01 - 클라우드 개념과 KCP** · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · [03 - 네트워크 구성과 트래픽 흐름](../kt-cloud-associate-03-networking/)

## 1. 인프라를 사용하는 방식

- **On-Premise**(온프레미스): 조직이 자체 인프라를 운영한다.
- **Colocation**(코로케이션): 데이터센터의 공간과 전력 등을 빌려 자체 장비를 운영한다.
- **Cloud**(클라우드): 필요한 자원을 서비스로 제공받는다.

장비를 직접 관리하지 않는다고 운영 책임이 없어지는 것은 아니다.

| 구분 | 주로 직접 관리하는 범위 | 활용 예 |
| --- | --- | --- |
| On-Premise | 물리 장비부터 애플리케이션 | 사내 서버실 |
| IaaS (Infrastructure as a Service) | 게스트 OS와 애플리케이션 | 가상 서버 |
| PaaS (Platform as a Service) | 애플리케이션과 데이터 중심 | 관리형 실행 환경 |
| SaaS (Software as a Service) | 서비스 설정과 사용자 데이터 | 웹 기반 업무 도구 |

NIST SP 800-145의 클라우드 정의는 서비스 모델 3개, 배포 모델 4개, 필수 특성 5개로 구성된다.

**필수 특성 5가지**

- On-demand self-service: 필요할 때 직접 자원을 요청한다.
- Broad network access: 네트워크를 통해 접근한다.
- Resource pooling: 공유 자원 풀을 사용한다.
- Rapid elasticity: 수요에 따라 빠르게 확장·축소한다.
- Measured service: 사용량을 측정한다.

**배포 모델**

- Public Cloud: 다수 고객에게 제공하는 환경.
- Private Cloud: 한 조직을 위한 전용 환경.
- Community Cloud: 공통 요건이 있는 여러 조직이 공유하는 환경.
- Hybrid Cloud: 서로 다른 클라우드 환경을 결합한 형태.

Multi Cloud는 복수 공급자를 활용한다는 관점이다. Hybrid와 Multi Cloud는 서로 배타적이지 않다.

## 2. KCP를 이해하는 기준

kt cloud PLATFORM(KCP)을 공부하면서 이전에 배운 CloudStack·OpenStack의 가상 컴퓨팅·네트워크·스토리지 관리와 Kubernetes의 컨테이너 운영을 비교했다.

| 기술 | 해결하는 문제 |
| --- | --- |
| CloudStack | 클라우드 인프라 자원 관리 |
| OpenStack | 컴퓨팅·네트워크·스토리지 서비스 기반의 인프라 구성 |
| Kubernetes | 컨테이너 애플리케이션의 배치와 운영 자동화 |

T-301 202612판에서는 kt cloud 플랫폼의 세대를 다음과 같이 구분한다.

| 플랫폼 | 시작 연도(교재 기준) | 기반 및 구분 |
| --- | --- | --- |
| G1 | 2011년 | CloudStack 기반 Classic |
| G2 | 2017년 | CloudStack 기반 Classic |
| D1 | 2020년 | OpenStack 기반 Classic |
| KCP | 2026년 | Kubernetes와 표준 OpenStack 기반 차세대 플랫폼 |

D1과 KCP는 모두 OpenStack 기술을 활용하지만 같은 플랫폼은 아니다. KCP는 오픈소스와 Cloud Native(클라우드 환경에 맞춘 애플리케이션·인프라 운영 방식)를 기반으로 한다.

KCP 구성에서는 물리 서버, 그 위의 Kubernetes와 OpenStack 자원 관리 기능, 이를 이용하는 클라우드 서비스를 구분한다(T-301 202612판 구성도).

**KCP 적용 및 상품 제공 일정(T-301 202612판)**

| 구분 | 교재 기준 |
| --- | --- |
| 공공 클라우드 | 2026년 6월 서울·경북 리전 우선 적용 |
| 민간 클라우드 | 2027년 상반기 개설 예정 |
| L4·L7 Load Balancer, GPU Server | 제공 중(36페이지) |
| Direct Connect, Transit GW, DBaaS for PostgreSQL 등 | 2027년 1분기 출시 예정(36페이지) |

2026년 9월 15일자 공공 조직 구조 매뉴얼에서는 L7 Load Balancer와 GPU 서버를 당시 하반기 출시 예정으로 분류했다.

서비스 이름이 같아도 플랫폼에 따라 네트워크 모델, 권한 체계, 한도와 제공 리전이 다르다. 실제 구성에서는 위 일정과 별도로 해당 플랫폼의 상품 문서에서 제공 리전을 확인한다.

## 3. Region과 AZ

![리전과 가용 영역의 장애 범위 개념도](../../images/kt-cloud-associate/failure-domains.svg)

Region(리전)은 지리적 서비스 영역이고 AZ(Availability Zone, 가용 영역)는 리전 안에서 장애 영향을 분리하기 위한 인프라 단위다. Multi-AZ는 한 리전 안의 가용성을 높이는 데, Multi-Region은 지역 규모 장애에 대비하는 데 주로 사용한다.

| 목표 | 검토할 요소 |
| --- | --- |
| HA(High Availability, 고가용성) | 장애 영역 분리, 정상 대상 분산 |
| DR(Disaster Recovery, 재해복구) | 다른 지역의 복구 자원, 데이터 복제 및 전환 절차 |

**KCP 공공 리전의 가용성 구성(T-301 202612판)**

- Multi-AZ: 서울 리전의 목동·용산 두 주요 AZ 활용.
- Multi-Region DR: 서울·경북(예천) 간 데이터 복제와 서비스 전환.

2026년 7월 공식 기술 블로그는 서울의 두 주요 AZ와 이를 보완하는 Satellite Zone(보조 영역)을 구분한다.

2026년 10월 12일자 KCP 서브넷 매뉴얼 기준으로 서울 리전은 두 AZ에 걸쳐 서브넷을 구성하고, 경북 리전은 단일 AZ에 구성한다. AWS의 AZ별 서브넷 모델과 다르므로 상품별 장애 영역과 실제 배치 조건을 확인한다.

자원을 두 곳에 배치하는 것만으로 장애 전환이나 데이터 복구가 완성되지 않는다. 복구 시간 목표(RTO)와 허용 가능한 데이터 손실 범위(RPO)를 정하고 복구 경로를 시험해야 한다.

## 4. AI Foundry와 RAG

![문서 임베딩과 질문 검색, 답변 생성 흐름](../../images/kt-cloud-associate/rag.svg)

RAG(Retrieval-Augmented Generation, 검색 증강 생성)는 질문과 관련된 외부 정보를 찾아 LLM(Large Language Model, 대규모 언어 모델)에 문맥으로 전달하는 방식이다. 모델의 파라미터를 다시 학습시키는 방식과는 다르다.

RAG의 처리 흐름은 다음과 같다.

1. 문서를 읽을 수 있는 형태로 추출하고 작은 조각으로 나눈다.
2. Embedding(임베딩)으로 문서 조각을 숫자 벡터로 표현한다.
3. 질문도 벡터화하여 의미가 유사한 문서 조각을 검색한다.
4. 검색 결과를 LLM에 전달해 답변을 생성한다.

검색 품질과 답변의 사실성은 별도로 검증한다.

| 구성 | 역할 | T-301 교재의 서비스·과금 구분 |
| --- | --- | --- |
| RAG Suite | 문서 처리, 임베딩 및 텍스트 생성 API 활용 | SaaS/API, 사용량 기준(문서 처리 페이지 수, 임베딩·LLM 토큰 수) |
| Vector DB | 벡터 저장 및 유사도 검색 | 관리형 PaaS, 할당 리소스 기준(vCPU·메모리·스토리지) |

AI Foundry 구성 전체는 문서 처리, 검색, 모델 호출 등 RAG 구현에 필요한 백엔드 기능을 제공한다. 구성 전체를 플랫폼 수준에서 설명하는 것과 개별 상품의 제공 방식·과금 단위를 구분한다.

**상품 제공 범위**

- 공공 RAG Suite(2026년 10월 2일자)와 Vector DB(2026년 3월 12일자) 상품 개요: DX-G 플랫폼. 교재의 세대·리전 그림에서는 D1에 해당하는 천안 존이다.
- KCP 상품 분류표: AI API 표기만으로 RAG Suite와 Vector DB가 모든 KCP 리전에서 제공된다고 볼 수 없다.

실제 이용 범위와 최신 요금은 개별 상품 문서에서 확인한다.

예를 들어 장애 대응 매뉴얼을 기반으로 내부 질의응답 서비스를 만들 때 문서의 접근 권한, 최신 버전, 출처 표시가 중요하다. 검색 결과에 접근할 권한이 없는 문서가 포함되지 않도록 설계해야 한다.

## 참고 자료

- [NIST SP 800-145](https://csrc.nist.gov/pubs/sp/800/145/final)
- [kt cloud PLATFORM 공공 매뉴얼](https://manual.cloud.kt.com/g/kcp)
- [KCP 조직 구조](https://manual.cloud.kt.com/g/kcp/management-organization-structure)
- [KCP 서브넷 관리](https://manual.cloud.kt.com/g/kcp/networking-subnet)
- [kt cloud PLATFORM 공공 클라우드 소개(공식 기술 블로그, 2026년 7월)](https://tech.ktcloud.com/entry/2026-07-ktcloud-cloud-platform)
- [RAG Suite 소개](https://manual.cloud.kt.com/g/ragsuite-intro)
- [Vector DB 소개](https://manual.cloud.kt.com/g/vectordb-intro)
- [kt cloud 교육 플랫폼](https://edu.cloud.kt.com/)

학습일 2026.12.02, 공개 자료 확인일 2026.12.04, 기술 보완 확인일 2026.12.14.
