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

부트캠프에서 AWS와 OpenStack을 다룬 뒤 KT Cloud 자격 인증을 준비하면서 클라우드의 공통 개념과 공급자별 차이를 다시 정리했다. 이번 글은 이론 학습 기록이다. KCP에 실제 자원을 생성하거나 성능을 측정한 실습 결과는 아니다.

**시리즈:** **01 - 클라우드 개념과 KCP** · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · [03 - 네트워크 구성과 트래픽 흐름](../kt-cloud-associate-03-networking/)

## 1. 인프라를 사용하는 방식

On-Premise(온프레미스)는 조직이 자체 인프라를 운영하는 방식이다. Colocation(코로케이션)은 데이터센터의 공간과 전력 등을 빌려 자체 장비를 운영한다. Cloud(클라우드)는 필요한 자원을 서비스로 제공받는다. 장비를 직접 관리하지 않는다고 운영 책임이 없어지는 것은 아니다.

| 구분 | 주로 직접 관리하는 범위 | 활용 예 |
| --- | --- | --- |
| On-Premise | 물리 장비부터 애플리케이션 | 사내 서버실 |
| IaaS (Infrastructure as a Service) | 게스트 OS와 애플리케이션 | 가상 서버 |
| PaaS (Platform as a Service) | 애플리케이션과 데이터 중심 | 관리형 실행 환경 |
| SaaS (Software as a Service) | 서비스 설정과 사용자 데이터 | 웹 기반 업무 도구 |

NIST SP 800-145는 세 가지 서비스 모델과 네 가지 배포 모델, 다섯 가지 필수 특성으로 클라우드를 설명한다. 사용자가 필요할 때 직접 자원을 요청할 수 있고, 네트워크를 통해 접근하며, 공유 자원 풀을 사용하고, 수요에 따라 빠르게 확장·축소하며, 사용량을 측정할 수 있다는 것이다.

Public Cloud는 다수 고객을 대상으로 제공되는 환경, Private Cloud는 한 조직을 위한 전용 환경이다. Community Cloud는 공통 요건이 있는 여러 조직이 공유하는 환경이고 Hybrid Cloud는 서로 다른 클라우드 환경을 결합하는 형태다. Multi Cloud는 복수 공급자를 활용한다는 관점이다. Hybrid와 Multi Cloud는 서로 배타적인 개념이 아니다.

## 2. KCP를 이해하는 기준

kt cloud PLATFORM(KCP)은 학습한 KT Cloud 플랫폼이다. 기존 CloudStack 및 OpenStack 계열 환경을 공부했던 경험을 바탕으로, 가상 컴퓨팅·네트워크·스토리지와 컨테이너 운영을 각각 어떤 계층에서 관리하는지 비교했다.

| 기술 | 해결하는 문제 |
| --- | --- |
| CloudStack | 클라우드 인프라 자원 관리 |
| OpenStack | 컴퓨팅·네트워크·스토리지 서비스 기반의 인프라 구성 |
| Kubernetes | 컨테이너 애플리케이션의 배치와 운영 자동화 |

서비스 이름이 비슷하다고 공급자의 네트워크 모델, 권한 체계, 한도와 제공 리전까지 같지는 않다. 세부 출시 이력과 현재 제공 기능은 플랫폼별 매뉴얼에서 확인해야 한다.

## 3. Region과 AZ

![리전과 가용 영역의 장애 범위 개념도](../../images/kt-cloud-associate/failure-domains.svg)

Region(리전)은 지리적 서비스 영역이고 AZ(Availability Zone, 가용 영역)는 리전 안에서 장애 영향을 분리하기 위한 인프라 단위다. Multi-AZ는 한 리전 안의 가용성을 높이는 데, Multi-Region은 지역 규모 장애에 대비하는 데 주로 사용한다.

| 목표 | 검토할 요소 |
| --- | --- |
| HA(High Availability, 고가용성) | 장애 영역 분리, 정상 대상 분산 |
| DR(Disaster Recovery, 재해복구) | 다른 지역의 복구 자원, 데이터 복제 및 전환 절차 |

자원을 두 곳에 배치하는 것만으로 장애 전환이나 데이터 복구가 완성되지 않는다. 복구 시간 목표(RTO)와 허용 가능한 데이터 손실 범위(RPO)를 정하고 복구 경로를 시험해야 한다.

## 4. AI Foundry와 RAG

![문서 임베딩과 질문 검색, 답변 생성 흐름](../../images/kt-cloud-associate/rag.svg)

RAG(Retrieval-Augmented Generation, 검색 증강 생성)는 질문과 관련된 외부 정보를 찾아 LLM(Large Language Model, 대규모 언어 모델)에 문맥으로 전달하는 방식이다. 모델의 파라미터를 다시 학습시키는 방식과는 다르다.

문서를 읽을 수 있는 형태로 추출하고 작은 조각으로 나눈 뒤 Embedding(임베딩)을 통해 숫자 벡터로 표현한다. 질문도 벡터화하면 의미가 유사한 문서 조각을 검색할 수 있다. 검색 결과를 LLM에 전달해 답변을 만들되, 검색 품질과 답변의 사실성은 별도로 검증한다.

| 구성 | 역할 |
| --- | --- |
| RAG Suite | 문서 처리, 임베딩 및 텍스트 생성 API 활용 |
| Vector DB | 벡터 저장 및 유사도 검색 |

예를 들어 장애 대응 매뉴얼을 기반으로 내부 질의응답 서비스를 만들 때 문서의 접근 권한, 최신 버전, 출처 표시가 중요하다. 검색 결과에 접근할 권한이 없는 문서가 포함되지 않도록 설계해야 한다.

## 참고 자료

- [NIST SP 800-145](https://csrc.nist.gov/pubs/sp/800/145/final)
- [kt cloud PLATFORM 공공 매뉴얼](https://manual.cloud.kt.com/g/kcp)
- [RAG Suite 소개](https://manual.cloud.kt.com/g/ragsuite-intro)
- [Vector DB 소개](https://manual.cloud.kt.com/g/vectordb-intro)
- [kt cloud 교육 플랫폼](https://edu.cloud.kt.com/)

학습일 2026.12.02, 공개 자료 확인일 2026.12.04. 구성도는 원리를 설명하기 위해 재구성한 예시다.
