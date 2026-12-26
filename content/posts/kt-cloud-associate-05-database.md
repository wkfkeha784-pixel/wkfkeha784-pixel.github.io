---
title: "KT Cloud Associate 05 - 데이터베이스와 DBaaS"
draft: false
date: 2026-12-26T00:00:00+09:00
record_period: "학습 기간 2026.12.13~2026.12.14"
description: "관리형 MySQL의 고가용성, DB 생성·접속 검증, 파라미터·백업·복원, 장애 확인 및 데이터베이스 상품 선택 기준을 정리했다."
categories: ["Learning"]
series: ["kt cloud Certified Associate"]
series_order: 5
weeks: []
record_type: "article"
study_date: "2026-12-13"
tags: ["KT Cloud", "Database", "MySQL", "DBaaS", "High Availability"]
---

KT Cloud 자격 인증을 준비하며 데이터베이스의 기본 개념과 관리형 데이터베이스의 운영 방식을 공부했다. 이번에는 MySQL을 직접 설치하는 방법과 DBaaS를 비교하고, KCP에서 데이터베이스의 장애에 대비하고 애플리케이션을 연결하는 구조를 정리했다. 구성 예시는 T-301 202612판 이론·실습 자료와 공공 KCP 매뉴얼을 바탕으로 한 복습이며, 실제 DB 인스턴스를 생성하거나 접속 결과를 측정한 것은 아니다.

**시리즈:** [01 - 클라우드 개념과 KCP](../kt-cloud-associate-01-introduction/) · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · [03 - 네트워크 구성과 트래픽 흐름](../kt-cloud-associate-03-networking/) · [04 - 서버 가상화와 컴퓨팅](../kt-cloud-associate-04-compute/) · **05 - 데이터베이스와 DBaaS**

## 1. 데이터베이스와 DBMS

### DB, DBMS, DBS

쇼핑몰에서 주문을 받으면 회원 정보, 상품, 주문 내역, 재고를 저장해야 한다. 웹서버가 재시작되어도 기존 주문을 확인할 수 있어야 하고, 여러 사용자의 요청이 동시에 들어와도 데이터의 일관성을 유지해야 한다.

| 용어 | 의미 | 예 |
| --- | --- | --- |
| DB(Database) | 일정한 목적에 맞게 저장·관리하는 데이터 집합 | 회원 정보, 상품, 주문 내역 |
| DBMS(Database Management System) | 데이터 저장, 검색, 변경, 접근 제어 등을 관리하는 소프트웨어 | MySQL, PostgreSQL |
| DBS(Database System) | 데이터베이스와 관리 도구, 이를 이용하는 환경을 포함한 전체 시스템 | 애플리케이션과 DBMS가 연동된 주문 시스템 |

DB와 DBMS는 구분할 필요가 있다. MySQL은 DBMS이고, MySQL에서 관리하는 주문 데이터는 데이터베이스의 일부다.

### 관계형과 비관계형 데이터베이스

RDBMS(Relational Database Management System, 관계형 데이터베이스 관리 시스템)는 데이터를 행과 열로 이루어진 테이블에 저장하고 관계를 정의한다. 회원 테이블의 회원 ID를 주문 테이블에서 참조하면 어떤 회원이 주문했는지 연결할 수 있다.

SQL(Structured Query Language)은 관계형 데이터베이스의 데이터를 조회하거나 조작하고 구조와 권한 등을 정의하는 언어다. 주문 저장과 재고 감소처럼 여러 변경을 하나의 작업으로 처리할 때는 트랜잭션을 이용한다. 트랜잭션은 함께 성공하거나 취소되어야 하는 논리적 작업 단위다.

NoSQL은 관계형 모델 외에도 다양한 데이터 모델을 이용하는 데이터베이스를 포괄한다. 저장 구조와 조회 방식은 제품에 따라 다르다.

| 구분 | 데이터 모델 | 대표 제품과 용도 |
| --- | --- | --- |
| 관계형 | 테이블과 관계 | MySQL·PostgreSQL: 회원, 주문 등 관계와 정합성이 중요한 데이터 |
| 키-값 | 키에 대응하는 값 또는 자료구조 | Redis: 캐시, 세션 등 빠른 조회 |
| 문서형 | 필드를 가진 문서 | MongoDB: 문서 구조로 조회하는 상품 상세 정보 |

Redis는 메모리를 중심으로 데이터를 처리하는 제품이다. 빠른 조회가 필요한 데이터를 캐시에 저장할 수 있지만 그 특성이 모든 NoSQL 데이터베이스에 적용되는 것은 아니다. 비관계형 데이터베이스라고 해서 데이터 구조가 없거나 트랜잭션을 지원하지 않는 것도 아니다.

데이터 모델과 일관성 요구, 조회 패턴에 맞춰 DBMS를 선택한다(T-301 이론 107~108페이지).

## 2. 직접 설치와 DBaaS

### 운영 책임의 차이

[04편](../kt-cloud-associate-04-compute/)에서 다룬 VM(Virtual Machine, 가상 머신)에 Linux와 MySQL을 설치하면 직접 관리하는 데이터베이스 서버를 구성할 수 있다. DBMS 설치 이후에도 OS와 엔진 업데이트, 자원 사용량, 복제, 백업, 장애 대응을 지속적으로 관리해야 한다.

DBaaS(Database as a Service)는 클라우드에서 데이터베이스 구축과 운영에 필요한 일부 작업을 상품으로 제공하는 관리형 데이터베이스다. 고객은 서비스가 지원하는 사양과 엔진, 가용성 구성 등을 선택하고 애플리케이션에서 접속한다.

| 운영 항목 | VM에 직접 설치 | DBaaS |
| --- | --- | --- |
| 물리 인프라·가상화 | 클라우드 공급자 | 클라우드 공급자 |
| Guest OS와 DBMS | 고객이 설치·유지 | 공급자가 제공하는 관리형 환경 |
| 복제·장애 전환 | 고객이 구조를 구성하고 운영 | 지원되는 구성과 기능을 선택하여 이용 |
| 백업·복원 | 고객이 방식과 절차를 구성 | 공급자 기능을 이용해 정책을 정하고 결과 확인 |
| DB 사용자·데이터·앱 | 고객이 관리 | 고객이 관리 |

물리 서버에서 자체 운영한다면 하드웨어 확보와 장애 대응도 고객의 관리 범위에 포함된다. 클라우드 VM에 직접 설치하는 경우 물리 서버와 가상화 계층은 공급자가 관리한다는 차이가 있다. 서비스 모델별 기본 책임 범위는 [01편](../kt-cloud-associate-01-introduction/)과 연결된다.

KCP의 DBaaS for MySQL은 콘솔에서 인스턴스를 생성하고 백업 정책, 파라미터 그룹(엔진 설정값 묶음), 가용성 구성 등을 관리할 수 있다. 그렇더라도 고객은 DB 계정과 권한, 데이터베이스 구조(스키마)와 쿼리, 데이터 보호 요구사항을 관리하고 복원된 데이터 및 애플리케이션 상태를 확인해야 한다.

### 서비스를 선택하는 기준

- 직접 설치: 지원되지 않는 엔진 버전이나 플러그인, OS 수준 설정이 필요하고 이를 운영할 역량이 있을 때 고려한다.
- DBaaS: DBMS 설치와 복제·백업 등의 운영 부담을 줄이고 데이터와 서비스 운영에 집중할 때 고려한다.

DBaaS를 사용한다고 해서 비용이 항상 감소하는 것은 아니다. 사용량과 DB 노드 수, 스토리지, 백업 저장 비용 등을 확인하고 직접 운영할 때의 인력과 유지보수 비용도 함께 비교해야 한다.

T-301 이론 109~115페이지는 직접 운영과 관리형 DB의 차이를 설명한다. KCP MySQL의 구체적인 기능은 [DBaaS for MySQL 상품 개요](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-overview)(2026년 11월 24일)와 같은 상품 매뉴얼을 기준으로 확인한다.

## 3. MySQL 배포 구조와 고가용성

### Standalone과 Cluster

KCP DBaaS for MySQL은 Standalone과 Cluster(Single Primary) 구조를 제공한다. 두 구조 모두 MySQL을 사용할 수 있지만 DB 노드의 수와 장애 대응 방식이 다르다.

| 구분 | Standalone(스탠드얼론) | Cluster(클러스터) |
| --- | --- | --- |
| DB 노드 구성 | 1개 | 3·5·7·9개 중 선택 |
| 쓰기 처리 | 단일 노드 | Primary 1개 |
| 복제 | 클러스터 내 복제 없음 | Group Replication |
| 장애 대응 | 대체 DB 노드 없음 | 조건 충족 시 자동 Failover |
| 활용 | 개발, 테스트 등 | 서비스 중단을 줄여야 하는 운영 환경 |

Cluster는 MySQL InnoDB Cluster를 이용하며 DB 노드와 별도로 Router(라우터) 2대가 구성된다. 노드 개수와 Router 개수는 서로 다른 기준이다.

### Primary와 Secondary

- Primary(프라이머리): 읽기와 쓰기를 처리하는 DB 노드.
- Secondary(세컨더리): Primary에서 발생한 변경을 복제하여 데이터 상태를 유지하는 노드.

Single Primary는 쓰기를 담당하는 노드가 하나라는 의미다. Standalone과 달리 Cluster에는 여러 DB 노드가 있고, 현재 Primary에 장애가 발생하면 남은 노드 중 새 Primary를 선출할 수 있다.

Group Replication(그룹 레플리케이션)은 여러 MySQL 서버가 그룹으로 동작하며 변경 사항과 멤버 상태를 관리하는 복제 기술이다. 일반적인 트랜잭션 합의 과정에서 변경 내용을 과반수 멤버가 수신하고 처리 순서에 동의해야 한다. 과반에 전달됐다고 해서 모든 Secondary에 변경이 즉시 적용되었다는 뜻은 아니다([MySQL 8.4 Group Replication](https://dev.mysql.com/doc/refman/8.4/en/group-replication-flow-control.html)).

### R/W와 RO Endpoint

Endpoint(엔드포인트)는 애플리케이션이 DB에 연결하기 위해 사용하는 접속 지점이다. Cluster에는 읽기·쓰기용 R/W(Read/Write)와 읽기용 RO(Read Only) Endpoint가 제공된다.

| 접속 지점 | 라우팅 대상 | 사용 예 |
| --- | --- | --- |
| R/W | 현재 Primary | 신규 주문 저장, 주문 상태 변경 |
| RO | 설정에 따라 Primary, Secondary 또는 전체 | 상품 목록 등 읽기 위주의 요청 |

Standalone에서는 R/W Endpoint만 제공된다. Cluster의 R/W 대상은 Primary로 고정되며 RO의 대상 및 라우팅 전략은 설정에 따라 달라진다.

Secondary로 읽기를 분산하면 Primary의 일부 읽기 부하를 줄일 수 있다. 다만 복제 적용 시점과 일관성 설정에 따라 읽기 결과가 최신 쓰기보다 뒤처질 수 있다. 주문 직후 해당 주문을 조회하는 경우처럼 최신 결과가 필요한 요청은 Primary를 이용하는 등 애플리케이션의 읽기 경로를 고려한다.

접속 대상은 [인스턴스 관리 및 제어 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-manage)(2026년 12월 4일)의 Destination 설정을 기준으로 했다. 개요 용어 표에 적힌 R/W 대상과는 차이가 있으므로 관리 문서의 구체적인 설정을 따른다.

### Failover와 클러스터의 과반수

HA(High Availability, 고가용성)는 일부 구성 요소가 장애를 일으켜도 서비스 중단을 줄이는 설계다. Failover(페일오버)는 장애가 발생했을 때 정상 자원으로 서비스 역할을 전환하는 동작이다.

3개 DB 노드의 Cluster에서는 2개 노드가 정상적으로 통신할 수 있다면 과반수를 유지할 수 있다. Primary 한 대의 장애에 대비해 다른 노드를 Primary로 승격할 수 있지만, 두 대가 동시에 장애를 일으키면 과반수가 부족해 정상적인 그룹 운영을 지속하기 어렵다.

KCP Cluster에서는 Primary가 전환되어도 R/W와 RO의 기존 접속 정보가 각각 유지된다. 애플리케이션에서 기존 연결이 끊어지거나 진행 중이던 트랜잭션이 실패할 수 있으므로 재접속과 트랜잭션 결과 확인이 필요하다. 자동 Failover와 무중단 운영, 장애가 난 기존 Primary로 자동 복귀하는 Failback은 구분한다.

복제는 장애 시 서비스 지속에 도움이 되지만 잘못 삭제한 데이터도 다른 노드로 반영될 수 있다. 이전에 저장된 데이터를 복구할 수 있도록 백업은 별도로 필요하다.

![3개 DB 노드의 Primary 전환과 과반수 유지, 기존 R/W 접속 정보의 관계](../../images/kt-cloud-associate/database-single-primary.svg)

### 단일 AZ와 멀티 AZ

AZ(Availability Zone, 가용 영역)는 같은 리전 안에서 장애 영향 범위를 분리하기 위한 단위다. KCP MySQL Cluster는 지원 리전에서 단일 AZ 또는 멀티 AZ를 선택할 수 있다. 멀티 AZ 선택 기능은 2026년 11월 25일 릴리즈에서 추가됐다. 경북 리전처럼 단일 AZ만 제공되는 리전에서는 선택할 수 없다.

| 구분 | DB 노드 배치 | 장애 대비 |
| --- | --- | --- |
| 단일 AZ | 동일한 가용 영역 | 개별 DB 노드 장애 |
| 멀티 AZ | 서로 다른 가용 영역에 분산 | 개별 노드 및 일부 AZ 장애 |

예를 들어 3개 DB 노드를 두 AZ에 배치하면 2대와 1대로 나뉜다. 한 대가 있는 AZ에 장애가 발생하면 두 대가 남지만, 두 대가 있는 AZ를 잃으면 한 대만 남아 과반수를 유지할 수 없다. 멀티 AZ 구성이라는 사실만으로 모든 AZ 장애에 대응할 수 있는 것은 아니다.

멀티 AZ는 동일 리전 내부의 장애에 대비하는 구성이다. 다른 리전으로 복구하는 재해 복구(Disaster Recovery)와는 별도로 설계한다. 가용 영역 자체를 분산하는 선택에 별도 추가 요금이 없다는 상품 설명도 DB 노드와 저장 자원 비용이 없다는 의미는 아니다.

노드 수·가용 영역 선택과 배치 기준은 [상품 개요](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-overview) 및 [릴리즈 노트](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-release-notes)(2026년 11월 25일)를 기준으로 정리했다.

## 4. KCP의 DB Endpoint와 접근 제어

### 고객 VPC와 DBaaS 운영 조직

VM을 직접 설치할 때는 고객이 자신의 VPC에 DB 서버를 구성한다. KCP DBaaS for MySQL은 T-301 이론 117페이지에서 실제 DB 인스턴스를 별도 DBaaS 운영 조직에 구축하고, 고객 VPC에는 DB 접속 지점을 두는 구조로 설명한다.

고객 영역의 WAS(Web Application Server, 웹 애플리케이션 서버)는 고객 VPC(Virtual Private Cloud, 가상 사설 클라우드)에 생성된 Endpoint로 SQL 요청을 보낸다. 서비스가 고객 네트워크와 DBaaS 영역을 연결하며, Endpoint는 VIP(Virtual IP, 가상 IP)를 기반으로 생성된다([인스턴스 생성 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-create), 2026년 11월 24일).

고객이 직접 접속하는 지점은 Endpoint다. 이를 위해 공급자의 DB 서버를 고객 Server처럼 직접 생성하거나 공급자 VPC와의 Peering을 별도로 구성할 필요는 없다. 조직과 프로젝트의 관리 범위는 [02편](../kt-cloud-associate-02-management/)에서 정리했다.

### 출발지 CIDR과 목적지 서브넷

T-301 실습 가이드 109~113페이지에서는 고객 VPC 안에 WAS와 DB Endpoint를 각각 다른 서브넷에 배치한다.

| 구성 요소 | 실습 예시 | 역할 |
| --- | --- | --- |
| 고객 VPC | `10.0.0.0/16` | 고객의 네트워크 범위 |
| WAS 서브넷 | `10.0.2.0/24` | DB에 요청을 보내는 서버가 위치 |
| DB Endpoint 서브넷 | `10.0.3.0/24` | DB 접속 지점의 위치 |
| DBaaS 서브넷 | 별도 선택 또는 생성 | 공급자 DB 인스턴스가 위치 |

WAS는 `10.0.2.0/24`에서 출발하여 `10.0.3.0/24`에 위치한 Endpoint로 연결한다. 따라서 실습에서 WAS의 접속을 허용하기 위해 등록하는 CIDR(Classless Inter-Domain Routing, IP 주소 범위 표기 방식)은 **출발지 주소 범위**인 `10.0.2.0/24`이다. Endpoint가 속한 목적지 서브넷 `10.0.3.0/24`와 혼동하면 안 된다.

이론 자료에서는 WAS와 Endpoint가 동일한 서브넷에 있는 구성도 설명한다. 두 서브넷을 반드시 분리해야 한다는 의미가 아니라, 실제 접속을 시도하는 클라이언트의 출발지 주소를 기준으로 허용 범위를 설정하는 것이 중요하다.

![고객 VPC WAS의 출발지 대역과 DB Endpoint 목적지, 별도 DBaaS 운영 조직의 실제 DB 연결 경계](../../images/kt-cloud-associate/database-endpoint-boundary.svg)

### IAM, 네트워크 정책, DB 권한

DB 인스턴스를 관리할 수 있는 권한과 SQL로 데이터를 읽거나 수정할 수 있는 권한은 별개다.

| 접근 제어 | 확인할 대상 |
| --- | --- |
| 콘솔 관리 권한 | IAM 역할과 프로젝트의 DBaaS 관리 범위 |
| 네트워크 경로 | VPC·서브넷·라우팅, WAS의 보안 그룹 및 필요한 NACL(Network Access Control List, 네트워크 접근 제어 목록) 정책 |
| DB 접속 허용 정책 | Endpoint에 연결하는 클라이언트의 출발지 IP 대역 |
| DB 인증과 권한 | DBMS 계정, 비밀번호, 데이터베이스별 권한 |

IAM(Identity and Access Management)은 클라우드 자원에 대한 사용자 접근을 제어한다. KCP MySQL은 `DBAAS_MYSQL_ADMIN`, `DBAAS_MYSQL_READER` 역할을 제공한다([접근 권한 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-quota), 2026년 6월 26일). 이 역할로 콘솔 관리 범위를 정하더라도 MySQL 데이터에 접근하려면 별도의 DB 계정 인증과 권한이 필요하다.

네트워크에서 필요한 통신을 허용하더라도 DB 접속 허용 IP 정책이나 계정 인증에서 연결이 거부될 수 있다. 반대로 올바른 DB 계정이 있어도 네트워크 경로나 접근 규칙이 없으면 접속할 수 없다.

고객 VPC 내부에서 사설 Endpoint에 연결하는 기본 구성에는 공인 IP와 IGW(Internet Gateway)가 필수인 것은 아니다. 필요한 출발지와 접속 포트만 허용하고 애플리케이션에는 필요한 DB 권한만 부여한다. 라우팅·Security Group·NACL의 기본 동작은 [03편](../kt-cloud-associate-03-networking/)을 참고하면 된다.

## 5. DB 인스턴스 생성과 접속 검증

### 생성 단계와 주요 설정

DBaaS for MySQL 콘솔에서는 네 단계에 걸쳐 DB 인스턴스를 생성한다. 네트워크에서 접속할 위치를 정한 뒤 엔진, 인스턴스 구성, 사양과 운영 정책을 선택한다.

| 단계 | 주요 설정 | 선택 기준 |
| --- | --- | --- |
| 네트워크 | 고객 VPC·Endpoint 서브넷, DBaaS 서브넷, 접속 허용 IP 대역 | WAS의 위치와 실제 통신 경로 |
| 기본 정보 | DB 인스턴스 이름, MySQL 버전, 초기 DB 이름과 관리자 계정, Standalone 또는 Cluster, 접속 포트 | 애플리케이션 요구사항과 가용성 |
| 사양 | CPU·메모리, 파라미터 그룹, 볼륨 유형·용량과 성능 | 예상 연결 수, 쿼리 부하와 데이터 증가량 |
| 백업·유지보수 | 자동 백업 보관 기간·실행 시간, 유지보수 요일·시간 | 복구 목표와 서비스 이용 시간 |

DB 인스턴스 이름은 콘솔에서 자원을 구분하기 위한 이름이고, 초기 DB 이름은 MySQL 내부에 생성되는 데이터베이스 이름이다. 콘솔 관리 계정과 MySQL 관리자 계정도 다르다. 애플리케이션에는 관리자 계정 대신 필요한 데이터와 작업에 한정된 DB 사용자 및 권한을 설정한다. 테이블명 등의 대소문자 구분 설정은 인스턴스 생성 후 변경할 수 없으므로 애플리케이션의 스키마와 호환되는지 확인한다.

T-301 실습 가이드 109~117페이지의 주요 구성은 다음과 같다.

| 항목 | 교재 설정 |
| --- | --- |
| MySQL 버전·인스턴스 구조 | 8.4.7·Standalone |
| 접속 포트 | 10061 |
| 컴퓨팅 | AMD, 2 vCore·8 GB |
| 파라미터 그룹 | 해당 버전의 Default 그룹 |
| 저장 공간 | BS1, 8 GiB, 4,000 IOPS, 250 MiB/s |
| 백업·유지보수 | 매일 02:00 백업, 보관 7일, 일요일 01:00 유지보수 |

IOPS(Input/Output Operations Per Second)는 초당 처리하는 입출력 요청 수이고, Throughput(처리량)은 일정 시간 동안 전송하는 데이터의 양이다. 작은 임의 입출력이 잦은 작업과 대량 데이터를 순차적으로 읽는 작업은 요구하는 스토리지 성능이 다르다.

교재의 사양과 접속 포트는 실습에서 선택한 값이다. [인스턴스 생성 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-create)(2026년 11월 24일)에 따르면 접속 포트는 2501~10999 또는 12501~65000 범위에서 선택할 수 있다. RO 포트는 Cluster에서 설정한다. MySQL의 일반적인 포트인 3306이나 교재의 10061을 모든 인스턴스에 적용되는 고정값으로 생각하면 안 된다.

### WAS에서 Endpoint까지 연결 확인

생성을 요청한 뒤 인스턴스가 활성 상태인지 확인하고 상세 화면에서 R/W Endpoint의 IP와 포트를 확인한다. 활성 상태는 DB 자원이 준비됐다는 의미이며 WAS에서의 접속 성공까지 보장하지 않는다.

교재에서는 Endpoint가 위치한 고객 서브넷에 라우팅 테이블을 연결한 뒤 WAS에 SSH로 접속하여 MySQL Client로 연결한다(실습 가이드 118~123페이지). 실제로 적용된 라우팅 테이블, WAS의 보안 규칙, DB 접속 허용 IP 대역을 함께 확인한다. 고객 VPC 내부의 사설 연결을 위해 DB를 인터넷에 공개할 필요는 없다.

다음은 허용된 실습 환경에서 WAS의 Bash 셸에 입력하는 접속 예시다. MySQL Client와 TCP 점검용 `nc`가 설치되어 있어야 하며, Endpoint 정보와 DB 사용자 이름은 콘솔에서 확인한 값으로 입력한다.

```bash
read -r -p 'DB Endpoint: ' DB_ENDPOINT
read -r -p 'DB Port: ' DB_PORT
read -r -p 'DB User: ' DB_USER

nc -vz -w 3 "$DB_ENDPOINT" "$DB_PORT"
mysql -h "$DB_ENDPOINT" -P "$DB_PORT" -u "$DB_USER" -p
```

대문자 `-P`는 포트, 소문자 `-p`는 비밀번호 입력 요청을 뜻한다. 비밀번호를 명령줄에 직접 적지 않는다. TCP 연결에 성공하더라도 MySQL 인증·권한이나 TLS(Transport Layer Security, 전송 계층 보안) 설정에 문제가 있으면 로그인에 실패할 수 있다.

위 명령은 기본 접속 문법이다. 운영 환경에서는 공급자가 제공하는 신뢰할 수 있는 CA 인증서와 인증서의 서버 식별 정보에 맞는 접속 이름 등을 확인하여 TLS와 서버 인증을 적용한다. MySQL Client의 기본 `PREFERRED` 모드는 인증서의 서버 신원을 검증하지 않으며 암호화 연결에 실패할 경우 비암호화 연결로 넘어갈 수 있다. 서버 신원까지 검증하는 `VERIFY_IDENTITY` 사용 조건은 [MySQL 8.4 접속 옵션](https://dev.mysql.com/doc/refman/8.4/en/connection-options.html)을 참고한다.

로그인 후에는 MySQL 프롬프트에서 다음 쿼리로 서버 버전과 인증된 계정, 조회할 수 있는 데이터베이스를 확인한다.

```sql
SELECT VERSION(), CURRENT_USER();
SHOW DATABASES;
```

조회 성공과 쓰기 성공은 다르다. 읽기·쓰기 권한을 점검할 때는 별도의 실습용 데이터베이스에 준비한 InnoDB 테이블에서 트랜잭션을 시작하고 테스트 행을 삽입해 확인한 뒤 롤백할 수 있다. 아래 예시는 `connection_check` 테이블에 정수형 기본 키 `test_id`와 문자열 열 `note`가 있고, 테스트 키 9001이 사용되지 않았다는 조건에서 R/W Endpoint로 수행하는 방법이다.

```sql
START TRANSACTION;
INSERT INTO connection_check (test_id, note)
VALUES (9001, 'sample');

SELECT test_id, note
FROM connection_check
WHERE test_id = 9001;

ROLLBACK;

SELECT COUNT(*) AS remaining
FROM connection_check
WHERE test_id = 9001;
```

삽입한 행을 읽을 수 있고 롤백 후 `remaining`이 0이면 해당 트랜잭션에서 쓰기와 취소가 동작한 것이다. 실제로 커밋된 데이터가 다른 연결에서도 조회되는지 보려면 폐기 가능한 테스트 데이터로 커밋한 뒤 별도 세션에서 확인해야 한다.

### WEB·WAS·DB 연동 검증

T-301 실습 가이드 124~128페이지는 WAS의 DB 연결 설정을 변경하고 웹 화면에서 회원 가입을 수행한 뒤 새로 생성된 회원 정보를 SQL로 조회하는 흐름을 보여준다. WEB은 브라우저 요청을 전달하고 WAS는 애플리케이션 로직을 실행하며 DB는 데이터를 저장한다.

| 검증 단계 | 성공 기준 | 확인할 범위 |
| --- | --- | --- |
| 인스턴스 상태 | 활성 | DB 생성·서비스 상태 |
| TCP 연결 | 선택한 IP·포트에 연결 | 라우팅·보안 정책 |
| SQL 로그인 및 조회 | 인증 성공과 필요한 DB 조회 | 사용자·권한·엔진 |
| 읽기·쓰기 | 테스트 트랜잭션이 의도대로 처리 | Endpoint·테이블·쓰기 권한·커밋 |
| 웹 요청 | 테스트 요청 성공, DB에서 커밋된 변경 확인 | WEB·WAS 설정과 DB 연동 |

브라우저에서 페이지가 열리는 것만으로 DB 연동이 완료됐다고 판단할 수 없다. 애플리케이션 요청이 실제 DB 변경으로 이어지고 조회 결과가 다시 애플리케이션에 반영되는지 확인해야 한다. 실습용 계정과 데이터는 운영 환경과 분리하고, 서비스에서는 비밀번호를 평문으로 저장하거나 소스에 DB 비밀번호를 직접 기록하지 않는다.

## 6. 파라미터 그룹과 운영 변경

### Default와 Custom 파라미터 그룹

파라미터 그룹은 DB 엔진의 동작을 제어하는 설정값을 묶어 관리하는 기능이다. 같은 엔진 버전과 운영 요구사항을 가진 DB에서 설정을 일관되게 유지하는 데 유용하다.

| 종류 | 관리 방식 |
| --- | --- |
| Default | 공급자가 엔진 버전별로 제공하는 기본 그룹. 수정하거나 삭제할 수 없음 |
| Custom | 사용자가 생성하거나 기존 그룹을 복제하여 관리하는 그룹. 변경이 허용된 파라미터를 수정할 수 있음 |

새 그룹을 생성할 때는 적용할 MySQL 버전을 선택한다. 그룹을 비교하거나 인스턴스에 적용할 때도 엔진 버전의 일치 여부를 확인한다. 파라미터별 현재값, 허용값, 변경 가능 여부와 재시작 필요 여부를 확인하고 수정한다([파라미터 그룹 관리 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-parameter-group-manage), 2026년 11월 24일).

Custom 그룹 자체의 값을 수정하는 것과 DB 인스턴스에 연결된 그룹을 다른 그룹으로 교체하는 것은 별도 작업이다. 그룹의 값 수정은 저장 시 반영되며, 인스턴스의 실제 적용 조건은 파라미터의 특성에 따라 확인한다. 여러 DB가 같은 Custom 그룹을 사용하고 있다면 수정 전에 적용 대상을 파악해야 한다.

### autocommit과 트랜잭션

교재는 Default 그룹과 동일한 MySQL 8.4.7 버전의 Custom 그룹을 구성하고 `autocommit` 값을 ON에서 OFF로 바꾸는 예시를 다룬다(실습 가이드 129~135페이지).

트랜잭션은 여러 데이터 변경을 하나의 작업 단위로 묶는 방식이다. InnoDB처럼 트랜잭션을 지원하는 저장 엔진에서 자동 커밋 여부는 각 SQL 문을 실행한 뒤 변경을 확정하는 방식에 영향을 준다.

| 설정 | 동작 |
| --- | --- |
| ON(1) | 명시적 트랜잭션을 시작하지 않은 경우 성공한 개별 변경 문을 자동 커밋 |
| OFF(0) | 변경을 확정하려면 COMMIT, 취소하려면 ROLLBACK 필요 |

ON 상태에서도 `START TRANSACTION`으로 여러 문장을 하나의 트랜잭션으로 묶을 수 있다. OFF 상태에서 커밋하지 않은 최종 트랜잭션은 연결을 종료하면 롤백되며, 오래 열린 트랜잭션은 잠금 유지 등으로 다른 요청에 영향을 줄 수 있다.

MySQL의 `autocommit`은 전역(Global)과 세션(Session) 범위를 갖는 변수다. DB에 연결한 뒤 각각의 값을 다음과 같이 확인할 수 있다.

```sql
SELECT @@GLOBAL.autocommit AS global_value,
       @@SESSION.autocommit AS session_value;
```

전역 설정은 새 연결의 세션 기본값에 영향을 주지만 기존 연결의 세션값이나 애플리케이션이 따로 설정한 값과 같다는 보장은 없다. 파라미터 변경 후 새 연결을 열어 확인하고, 실제 애플리케이션의 트랜잭션 처리 방식도 점검한다.

모든 SQL을 자동 커밋 OFF만으로 취소할 수 있는 것은 아니다. 일반적인 `CREATE TABLE`, `ALTER TABLE` 등의 DDL은 암묵적 커밋을 일으킬 수 있고, 트랜잭션을 지원하지 않는 저장 엔진에서는 롤백으로 변경을 취소할 수 없다. SQL 문과 저장 엔진의 특성에 맞춰 트랜잭션 경계를 설계한다([MySQL 8.4 autocommit](https://dev.mysql.com/doc/refman/8.4/en/innodb-autocommit-commit-rollback.html), [시스템 변수](https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html), [암묵적 커밋](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html)).

### 즉시 실행과 예약 실행

KCP에서 DB 인스턴스의 파라미터 그룹을 교체할 때는 즉시 실행 또는 예약 실행을 선택한다. 엔진의 일부 설정값은 동적으로 수정할 수 있지만, 관리형 서비스에서 그룹을 교체하는 작업은 DB 서비스 중단을 수반할 수 있다. 엔진의 동적 변수라는 이유만으로 무중단 변경이라고 판단하지 않는다.

실습 가이드 136~138페이지에서는 그룹 교체를 약 10분 뒤로 예약하고 Scheduling 메뉴에서 작업을 확인한 뒤 인스턴스 상세 화면에서 Custom 그룹과 `autocommit` OFF가 적용된 상태를 확인한다. 교재의 화면은 인스턴스에 표시된 설정값을 확인한 것이며 SQL 세션의 실제 값을 측정한 결과와는 구분한다.

[예약 작업 관리 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-schedule-manage)(2026년 12월 4일)에 따르면 사용자 예약 작업은 실행 전에 일시를 변경하거나 삭제할 수 있다. 자동 백업 등 선행 작업이 있으면 사용자 작업이 지연될 수 있고, 완료 목록에도 오류가 발생한 작업이 포함될 수 있다. 예약 시각이 지났다는 것만으로 적용 성공을 판단하지 않는다.

### 운영 변경과 원복 확인

운영 환경에서 설정을 변경할 때는 다음 순서로 영향을 줄인다.

1. 현재 설정과 그룹, 애플리케이션의 연결·트랜잭션 방식, 최근 정상 백업을 확인한다.
2. 변경할 값과 적용 대상, 재시작 및 서비스 중단 가능성을 확인하고 이용량이 적은 시간대를 정한다.
3. Scheduling의 작업 상태와 변경 이력을 확인하고 DB 인스턴스가 다시 정상 상태인지 확인한다.
4. 새 DB 연결에서 값을 조회하고 애플리케이션의 읽기·쓰기와 트랜잭션 처리 결과를 점검한다.
5. 문제가 발생하면 합의한 이전 설정으로 복귀하고 동일한 검증을 수행한다.

실습에서는 Default 그룹으로 되돌린 뒤 Custom 그룹을 삭제하는 순서로 정리한다(139페이지). 사용 중인 그룹은 삭제할 수 없으므로 원복 후 기존 그룹이 다른 인스턴스에 연결되어 있지 않은지 확인한다. 복귀 작업 자체도 서비스에 영향을 줄 수 있다.

[인스턴스 관리 및 제어 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-manage)(2026년 12월 4일)과 [릴리즈 노트](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-release-notes)(2026년 11월 25일)를 함께 보면 예약 등록·변경 오류가 이벤트에 남지 않는 경우도 있다. 이벤트만 확인하지 말고 Scheduling의 실제 결과, 인스턴스 설정과 SQL 조회 결과까지 확인해야 한다.

## 7. 백업과 복원

### 자동 백업과 수동 백업

백업은 장애나 잘못된 변경으로부터 데이터를 복원할 수 있도록 특정 시점의 데이터를 별도로 보관하는 기능이다. Cluster의 복제는 DB 노드 장애에 대비하지만 잘못 삭제한 데이터까지 복제될 수 있으므로 백업을 대체하지 못한다.

| 유형 | 용도 |
| --- | --- |
| 자동 백업 | 정책에 정한 시간에 정기적으로 생성하여 복구 지점을 확보 |
| 수동 백업 | 주요 배포나 데이터 변경 등 필요한 시점에 별도로 확보 |

KCP의 [백업 관리 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-backup-restore)(2026년 11월 24일)에 따르면 자동 백업은 매일 실행하며 생성 단계에서 보관 기간을 1~14일 중 선택할 수 있다. 백업 및 유지보수 실행 시간이 겹치지 않도록 설정한다. 수동 백업은 활성 상태에서 실행할 수 있으며 다른 백업 작업이 진행 중이면 실행에 제한이 있다.

일반 자동·수동 백업 파일은 정해진 보관 기간에 따라 만료된다. 최초 생성된 Base 백업은 해당 보관 기간 적용에서 제외되는 별도 항목이다. 교재의 Backup 화면에는 보관일이 없는 기초 백업 파일은 인스턴스 복원에 이용할 수 없다고 안내되어 있다(141페이지). Base 항목이 남아 있는 것과 실제 선택 가능한 복구 지점을 확보한 것은 다르다.

T-301 실습 가이드 140~141페이지에서는 기존 백업 정책에서 실행 시간을 변경한 뒤 Backup 메뉴에서 해당 시간의 백업 파일이 정상 상태로 생성됐는지 확인한다. 백업 설정을 저장한 것과 실제 정상 백업 파일이 존재하는 것은 다르다.

### 복구 목표: RPO와 RTO

| 지표 | 의미 |
| --- | --- |
| RPO(Recovery Point Objective, 복구 시점 목표) | 데이터 손실을 시간으로 표현했을 때 허용할 수 있는 범위 |
| RTO(Recovery Time Objective, 복구 시간 목표) | 장애로 중단된 서비스를 정상화하기까지 허용되는 시간 |

예를 들어 매일 02:00에 정상 백업을 확보했고 10:00에 장애가 발생해 02:00 백업 파일로만 복원한다면, 이후 8시간 동안의 변경 내용은 복구되지 않을 수 있다. 이 경우 백업이 하루에 한 번 생성된다는 사실만으로 업무의 RPO를 충족한다고 볼 수 없다.

RTO에는 백업 파일 선택, 복원 인스턴스 생성, 접속과 데이터 검증, 애플리케이션의 연결 전환 및 정상화까지 걸리는 시간이 포함된다. 복원 기능이 있어도 실제 복구에 얼마나 걸리는지 확인해야 한다. 두 지표 모두 운영 요구에 따라 정의하는 목표이지 상품에서 자동으로 보장하는 수치가 아니다.

### 백업 파일로 새 인스턴스 복원

KCP에서는 정상적인 백업 파일을 선택해 전체 복원할 수 있다. 주요 특징은 **기존 DB를 덮어쓰는 것이 아니라 새로운 DB 인스턴스를 만드는 방식**이라는 점이다. 기존 인스턴스는 유지되므로 복원된 데이터와 기존 데이터를 비교할 수 있다.

복원 작업 전후에는 다음 내용을 점검한다.

1. 백업 파일의 생성 일시, 상태, 보관 여부를 확인하고 필요한 복구 지점을 선택한다.
2. 새 DB의 네트워크, 접근 범위, 사양, Endpoint와 적용된 설정을 확인한다.
3. 복원 결과의 DB와 테이블, 필요한 데이터 건수·샘플 및 업무상 중요한 데이터의 일관성을 검증한다.
4. 별도의 테스트 연결에서 인증과 읽기·쓰기, 애플리케이션 기능을 점검한다.
5. 검증을 마친 뒤 서비스의 DB 연결 정보와 전환·원복 계획을 확인한다. 복원 자체로 기존 애플리케이션의 연결 대상이 자동 변경되지는 않는다.

![기존 DB 유지, 백업 파일로 새 인스턴스 복원 후 데이터와 접속 검증을 거쳐 서비스 연결 전환](../../images/kt-cloud-associate/database-backup-restore.svg)

백업 파일을 Object Storage로 내보내어 별도로 보관하는 방법도 제공된다. 이를 이용하려면 사용할 버킷과 IAM 권한 및 버킷 접근 정책을 확인해야 한다. 내보낸 객체의 보존 정책은 별도로 관리하고 공개 접근을 허용하지 않는다. 복원할 때도 필요한 권한과 새 인스턴스의 구성 조건을 확인한다. 원본과 복원된 DB가 함께 존재하면 자원 사용 비용이 발생할 수 있고, 별도 저장 공간에도 비용이 발생할 수 있다.

PITR(Point-in-Time Recovery, 시점 복원)은 로그 등을 활용하여 특정 시점의 데이터 상태를 복구하는 방식이다. 2026년 12월 17일 확인 기준으로 KCP 백업 문서에는 시점 복원 항목도 있지만 [상품 개요](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-overview)에는 향후 제공 기능으로 안내되어 있고, [릴리즈 노트](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-release-notes)에서 지원 개시를 확인하지 못했다. 따라서 현재 확인된 백업 파일 단위의 전체 복원과 구분하며 임의 시점 복원이 가능하다고 단정하지 않는다.

백업의 성공 여부는 파일 생성 상태로 확인하고, 복구 가능 여부는 새 인스턴스에서 복원된 데이터와 애플리케이션을 확인해야 판단할 수 있다. 서비스의 가용성과 데이터 복구 요구에 맞춰 Cluster 구성, 백업 주기와 보관 정책을 함께 결정한다.

## 8. 외부 접속과 장애 확인

### 내부 접속과 외부 접속의 차이

5절에서 WAS가 고객 VPC의 사설 DB Endpoint로 접속하는 방법을 살펴봤다. 개발자의 PC처럼 VPC 외부에 있는 클라이언트는 별도의 연결 경로 없이는 이 사설 주소로 직접 통신할 수 없다.

운영 DB는 가능하면 사설 Endpoint를 유지하고, 승인된 운영망이나 VPN 등으로 필요한 네트워크 경로를 확보한 뒤 접속하는 것이 좋다. 중계 서버를 사용한다면 해당 서버의 접근 권한과 DB 접속 권한을 함께 제한한다. 외부 관리 작업이 필요하다는 이유만으로 DB를 인터넷에 공개할 필요는 없다.

T-301 실습 가이드 142~160페이지에서는 사설 연결과 구분하여 개발자 PC에서 직접 접속하는 추가 실습을 다룬다. 이때 외부 연결 대상은 공급자의 실제 DB 서버가 아니라 고객 VPC에서 사용하는 DB Endpoint다.

### Floating IP를 이용한 제한된 외부 접속

교재에서는 Endpoint가 속한 서브넷에 별도의 Route Table(라우팅 테이블)을 연결하고 IGW를 연결한 뒤, Endpoint에 Floating IP를 할당한다. 별도 Route Table을 생성하는 것은 교재의 구성 예시다. 외부 PC는 사설 IP 대신 할당된 공인 IP와 DB 생성 시 선택한 포트로 접속한다.

| 확인 항목 | 교재의 추가 실습 구성 |
| --- | --- |
| 목적지 서브넷 | DB Endpoint 서브넷 `10.0.3.0/24` |
| 라우팅 | 해당 서브넷의 별도 Route Table과 IGW 연결 |
| 공인 주소 | DB Endpoint의 VIP에 Floating IP 연결 |
| 허용 출발지 | 외부 PC의 실제 공인 출발지 IPv4 주소를 `/32`로 추가 |
| 클라이언트 접속 | 할당된 공인 주소와 10061번 포트, DB 계정 사용 |

공공 KCP의 [인스턴스 생성 및 연결 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-create)(2026년 11월 24일)에서도 Floating IP는 R/W 또는 RO Endpoint에 연결하며, 외부 접속자의 IP를 DB 접속 허용 대역에 등록해야 한다고 설명한다. 교재의 10061은 해당 실습에서 선택한 포트이며 다른 인스턴스에서는 실제 포트를 확인한다.

IGW가 연결된 Route Table에는 인터넷으로 향하는 기본 경로인 `0.0.0.0/0`이 표시된다(실습 가이드 153페이지). 이 경로는 인터넷 통신을 위한 **목적지 경로**이지 모든 출발지의 DB 접속을 허용한다는 의미가 아니다. DB의 접속 허용 대역을 `0.0.0.0/0`으로 설정하는 것은 별개의 접근 정책이다.

외부 PC가 NAT를 이용하는 환경에서는 PC의 사설 IP가 아니라 실제 인터넷으로 나갈 때 사용하는 공인 출발지 IP를 확인한다. IPv4의 `/32`는 하나의 IP를 나타낸다. 공인 IP가 공유되거나 변경될 수 있으므로 IP 제한만으로 사용자 신원이 확인되는 것은 아니다.

외부 직접 접속은 승인된 실습·운영 요건이 있을 때만 열고, 필요한 출발지와 포트로 접근을 제한한다. 적용되는 방화벽 및 NACL 규칙, DB의 접속 허용 IP 대역, DB 계정 권한을 확인하고 5절에서 다룬 TLS와 서버 인증 조건도 갖춰야 한다. 라우팅과 Floating IP의 기본 동작은 [03편](../kt-cloud-associate-03-networking/) 및 [KCP 라우팅 테이블 매뉴얼](https://manual.cloud.kt.com/g/kcp/networking-route-table), [Floating IP 매뉴얼](https://manual.cloud.kt.com/g/kcp/networking-floating-ip)을 참고한다.

교재의 추가 실습에서는 HeidiSQL이라는 데스크톱 DB 클라이언트에 접속 정보를 입력하고 회원 테이블의 데이터를 조회하는 화면까지 보여준다(158~160페이지). GUI를 사용하더라도 TCP 연결, DB 사용자 인증, 데이터 조회 권한을 거쳐야 하는 원리는 MySQL Client와 같다.

### 접속·인증·데이터 장애의 구분

DB에 접속하지 못할 때는 어느 단계에서 실패했는지 먼저 확인한다. WAS와 외부 PC에서 같은 DB에 접속하더라도 출발지 IP와 적용되는 네트워크 정책은 서로 다를 수 있다.

| 증상 | 우선 확인할 범위 |
| --- | --- |
| 연결 시간 초과 | Endpoint 주소·포트, 인스턴스 상태, Route Table, FIP 연결 및 접속 허용 대역·네트워크 정책 |
| 연결 거부 | 대상 포트와 DB 서비스 상태, 경로 및 접근 장비의 거부 여부 |
| TLS 인증 오류 | 클라이언트 설정, 신뢰할 CA 인증서, 접속 이름과 서버 인증서의 일치 여부 |
| 로그인 실패(Access denied) | DB 계정·인증 정보·접속 조건, 계정의 사용 가능 상태 |
| 로그인 후 조회·쓰기 실패 | DB별 권한, 스키마·테이블, R/W 또는 RO Endpoint 선택 |
| SQL은 성공하지만 앱 결과가 다름 | WAS 접속 설정, 트랜잭션 커밋, 읽기 대상과 복제 지연, 애플리케이션 오류 |

예를 들어 WAS는 정상적으로 연결되지만 외부 PC만 연결에 실패한다면 외부 경로와 공인 출발지 허용 여부부터 비교할 수 있다. 다만 연결 시간 초과나 거부만으로 특정 방화벽 설정을 원인으로 확정할 수는 없다. 5절의 TCP와 SQL 접속 검증을 연결을 시도한 환경에서 각각 수행한다.

로그인까지 성공한 경우에는 서버에 인증된 계정과 실제 사용하는 DB를 확인하고 해당 계정의 권한을 조회한다. MySQL 프롬프트에서 다음과 같이 점검할 수 있다.

```sql
SELECT CURRENT_USER(), DATABASE(), CURRENT_ROLE();
SHOW GRANTS;
```

`DATABASE()`는 현재 선택한 기본 데이터베이스를 반환한다. 선택하지 않은 경우에는 NULL이 나올 수 있다. `CURRENT_ROLE()`로 활성 역할을, `SHOW GRANTS`로 현재 계정에 부여된 권한과 역할을 확인한 뒤 필요한 작업이 허용되는지 판단한다. 원인을 확인하기 전에 권한을 일괄 추가하거나 접근 정책을 전체 허용으로 바꾸지 않는다.

### 이벤트와 DB 로그

접속 장애가 발생한 시점의 인스턴스 상태, 예약 작업 및 변경 이력을 먼저 확인한다. DB 인스턴스가 정지됐거나 재시작·설정 변경 작업이 진행 중이라면 정상 연결이 되지 않을 수 있다.

KCP의 이벤트와 로그는 확인 목적이 다르다.

| 구분 | 확인할 수 있는 내용 |
| --- | --- |
| Event | 생성, 재시작, 파라미터 변경, 백업 등 관리 작업 이력과 상태 |
| Error Log | DB 서버 오류와 주요 시스템 메시지 |
| General Log | 연결 및 DB 서버가 받은 SQL 문 등의 기록 |
| Slow Query Log | 설정된 기준에 따라 느린 쿼리를 식별하는 기록 |

[이벤트 관리 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-event-manage)(2026년 11월 24일)은 최근 3개월간 발생한 이벤트 이력을 제공한다고 명시한다. DB 인스턴스를 삭제한 뒤에도 이 기간 내 이벤트를 조회할 수 있다.

[인스턴스 관리 매뉴얼](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-manage)(2026년 12월 4일)에서는 DB 로그 파일을 최대 7일간 보관하며 General 및 Slow Query 로그는 관련 파라미터를 활성화한 때부터 생성한다고 설명한다. 관리 이력이 있다고 모든 SQL이 기록되는 것은 아니므로 실제 필요한 로그의 설정과 파일 존재 여부를 확인한다.

장애 시에는 같은 시간대의 애플리케이션 로그와 DB 상태·이벤트·DB 로그를 비교해 원인 후보를 좁힌다. 상세 SQL 로그에는 민감한 데이터가 포함될 수 있고 기록량에 따른 부담도 생길 수 있으므로 필요한 범위만 활성화하고 수집한 자료를 보호한다. 조치 후에는 기존 요청과 같은 경로에서 접속과 쿼리, 애플리케이션 동작을 다시 확인한다.

### 운영과 실습 환경 정리

외부 접속이 더 이상 필요하지 않다면 추가한 외부 IP 허용 정책과 공인 연결을 해제할지 검토한다. 이때 기존 WAS의 내부 경로와 다른 서비스가 사용하는 라우팅 테이블·IGW를 변경하지 않도록 적용 대상을 확인한다.

KCP MySQL은 DB 인스턴스를 정지해도 컴퓨트·스토리지 등이 유지되며, 관리 매뉴얼에 따르면 정지 기간에도 실행 중과 동일하게 인스턴스 요금이 청구된다. 정지와 삭제는 다른 작업이다.

DB 인스턴스를 삭제하면 Endpoint 및 내부 백업 파일, DB 사용자 정보도 삭제되며, Floating IP는 연결이 해제되어 남고 Object Storage에 내보낸 백업 파일도 남는다. 삭제 전에 필요한 데이터를 별도 보관하고 복원 가능성, 작업 중인 자원 및 서비스 영향을 확인한다. 연결이 해제된 공인 주소나 남은 저장 데이터는 별도 자원으로 식별하여 최신 상품별 요금 조건과 보존 필요성을 확인한다.

## 9. 다른 Database 상품의 선택 기준

### Cache와 관계형 데이터베이스

T-301 이론 118페이지에서 소개하는 DBaaS for Cache는 Redis와 같은 인메모리 데이터 처리 기술을 활용한 상품이다. 반복 조회가 많은 데이터를 메모리에 저장하면 관계형 DB에 전달되는 요청 수를 줄이는 데 활용할 수 있다.

예를 들어 쇼핑몰의 상품 상세 정보를 조회할 때마다 MySQL에 요청하는 대신 최근 조회 결과를 캐시에 두는 방식이다.

- 캐시 적중(Cache Hit): 메모리에 해당 데이터가 있으면 캐시에서 반환한다.
- 캐시 미스(Cache Miss): 데이터가 없으면 원본 DB에서 조회하고 필요한 결과를 캐시에 저장한다.
- TTL(Time to Live, 유효 기간): 캐시가 오래된 데이터를 계속 반환하지 않도록 만료 시간을 설정한다.

이와 같이 애플리케이션이 캐시와 원본 DB를 구분해 조회하는 방식을 Cache-Aside라고 한다. 원본 데이터가 변경되면 캐시의 무효화와 갱신 시점을 고려해야 한다. 메모리가 빠르다는 특성만으로 영속성이나 데이터 일관성이 보장되는 것은 아니다.

Redis 자체도 영속화 기능을 사용할 수 있지만, 주문·결제처럼 손실이 허용되지 않는 업무 기록의 저장소를 선택할 때는 트랜잭션과 내구성 요구부터 판단한다. 캐시 장애 시 원본 DB에 쿼리가 집중되는 상황도 고려한다.

### Cache의 배포 구조

| 구조 | 기본 동작 | 활용 기준 |
| --- | --- | --- |
| Standalone | 단일 노드에서 데이터 처리 | 개발·테스트, 소규모 환경 |
| Master/Replica | Primary의 변경을 Replica로 복제 | 읽기 부하 분산 및 장애 대응 구성 |
| Cluster | 키 공간을 여러 샤드에 분산하고 필요한 복제본 구성 | 단일 노드의 메모리·처리량 한계 대응 |

일반 Redis에서 Sentinel은 Cluster를 사용하지 않는 복제 환경의 장애 감지와 자동 Primary 전환 등을 담당한다. Redis Cluster는 데이터를 여러 샤드로 나누어 분산하는 기능도 제공한다. 복제와 샤딩의 목적이 다르며 비동기 복제에서는 장애 시 최근 쓰기가 유실될 가능성도 있다.

T-301의 Cache 설명에 나오는 3대 Master/Replica 구성은 기존 D1 플랫폼의 [DBaaS for Cache 상품 개요](https://manual.cloud.kt.com/g/database-cache-intro)(2025년 10월 22일)에서 Master 1대, Replica 1대, Sentinel 1대로 구체화되어 있다. 교재의 모든 노드를 쓰기 가능한 데이터 노드로 이해하면 안 된다. 이 문서는 Beta 이용 조건과 OpenStack 기반 D1 지원 범위를 명시하며 KCP에서의 제공을 증명하는 문서는 아니다.

### MariaDB와 PostgreSQL

MariaDB와 PostgreSQL은 SQL을 사용하는 관계형 데이터베이스 계열이다. 엔진별 기능, 애플리케이션 호환성 및 운영 요구에 따라 선택한다.

| 데이터베이스 | 특징 | 고려할 상황 |
| --- | --- | --- |
| MySQL | 관계형 DB, SQL 및 InnoDB 트랜잭션 | 기존 MySQL 애플리케이션과 관리형 MySQL 운영 |
| MariaDB | MySQL에서 파생된 관계형 DB | MariaDB 지원 애플리케이션이나 기존 MySQL 기반 전환 검토 |
| PostgreSQL | 객체 관계형 DBMS, 데이터 타입과 확장 기능 | 복잡한 질의와 제약 조건, PostgreSQL 고유 기능이 필요한 서비스 |

MariaDB와 MySQL은 호환되는 기능이 많지만 독립적으로 발전해 왔으므로 버전별 SQL 문법, 데이터 타입, 함수, 인증·복제 방식을 확인해야 한다. PostgreSQL 역시 관계형 데이터 모델과 SQL을 사용하지만 MySQL의 설정이나 복제 구조에 그대로 맞춰 운영하는 제품은 아니다.

교재 119페이지는 MariaDB와 PostgreSQL 상품을 함께 소개하며 복제, 클러스터, 파라미터 관리, 백업 및 모니터링을 설명한다. 이 설명을 두 엔진에서 모든 형태의 클러스터와 Multi Primary를 지원한다는 뜻으로 해석하면 안 된다. 예를 들어 기존 D1용 [DBaaS for PostgreSQL 상품 개요](https://manual.cloud.kt.com/kt/database-postgresql-intro)(2025년 2월 24일)는 Standalone 및 Master/Replica 구성과 장애 감지용 Monitor VM을 안내한다. MySQL Cluster의 노드 수와 R/W·RO 라우팅 설정을 그대로 대입할 수 없다.

### Tibero와 Microsoft SQL Server

교재 120페이지는 Tibero와 Microsoft SQL Server(MS-SQL)를 kt cloud 서버 이미지 형태로 제공되는 데이터베이스 상품으로 소개한다. Tibero는 관계형 DBMS이며 교재에서는 D1 존의 TAC(Tibero Active Cluster)도 소개한다. SQL Server는 Microsoft의 관계형 DBMS이고 SSMS(SQL Server Management Studio)는 SQL Server를 연결·조회하고 관리하는 도구다.

서버 이미지에 DBMS가 포함되어 있어도 DBaaS와 운영 책임이 같다고 볼 수 없다. 설치 편의성 외에 OS·DBMS 업데이트, 라이선스 및 지원 계약, 백업과 고가용성 설계의 고객 책임 범위를 확인해야 한다.

### 상품 유형과 실제 제공 범위

DBMS 선택은 애플리케이션과 데이터 모델, 읽기·쓰기 패턴, 데이터 보호 요구, 호환성과 운영 비용을 기준으로 판단한다. 메모리 캐시와 관계형 DB를 함께 사용할 수도 있으며, 같은 엔진에서도 직접 운영과 관리형 서비스의 책임 범위가 다르다.

T-301 202612판 36페이지의 KCP 상품 라인업에서는 DBaaS for MySQL이 제공 중으로, DBaaS for PostgreSQL은 2027년 1분기 출시 예정으로 표시되어 있다. 118~120페이지의 다른 상품군 소개와는 범위가 다르다.

2026년 12월 17일 확인한 [공공 KCP 매뉴얼](https://manual.cloud.kt.com/g/kcp)의 Database 항목에는 DBaaS for MySQL이 안내되어 있다. PostgreSQL의 KCP 출시 개시 및 Cache·MariaDB·Tibero·SQL Server의 KCP 제공 범위는 해당 항목에서 확인되지 않았다. 다른 플랫폼용 상품 소개나 교재의 예정 표기를 현재 KCP의 실제 제공이나 특정 리전의 이용 가능 여부로 간주하지 않는다.

## 참고 자료

kt cloud, T-301 「kt cloud에서 핵심 서비스 구축하기」, 202612판, 이론 36·107~120페이지 및 실습 가이드 109~160페이지.

[kt cloud 교육 플랫폼](https://edu.cloud.kt.com/)

**공공 KCP 공식 매뉴얼**
- [KCP DBaaS for MySQL 개요](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-overview) (2026.11.24)
- [DBaaS for MySQL 접근 권한](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-quota) (2026.06.26)
- [DB 인스턴스 생성 및 연결](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-create) (2026.11.24)
- [DB 인스턴스 관리 및 제어](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-instance-manage) (2026.12.04)
- [파라미터 그룹 관리](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-parameter-group-manage) (2026.11.24)
- [예약 작업 관리](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-schedule-manage) (2026.12.04)
- [백업 및 복원](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-backup-restore) (2026.11.24)
- [이벤트 관리](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-event-manage) (2026.11.24)
- [DBaaS for MySQL 릴리즈 노트](https://manual.cloud.kt.com/g/kcp/dbaas-mysql-release-notes) (2026.11.25)
- [라우팅 테이블](https://manual.cloud.kt.com/g/kcp/networking-route-table)
- [Floating IP](https://manual.cloud.kt.com/g/kcp/networking-floating-ip) (2026.09.15)

**기존 D1 플랫폼 상품 참고 자료**

- [DBaaS for Cache 상품 개요](https://manual.cloud.kt.com/g/database-cache-intro) (2025.10.22, Beta 및 D1 지원 환경)
- [DBaaS for PostgreSQL 상품 개요](https://manual.cloud.kt.com/kt/database-postgresql-intro) (2025.02.24, OpenStack 기반 D1 지원 환경)

**데이터베이스 엔진 공식 문서**

- [MySQL 8.4 — Group Replication Flow Control](https://dev.mysql.com/doc/refman/8.4/en/group-replication-flow-control.html)
- [MySQL 8.4 — 접속 옵션](https://dev.mysql.com/doc/refman/8.4/en/connection-options.html)
- [MySQL 8.4 — autocommit, Commit, Rollback](https://dev.mysql.com/doc/refman/8.4/en/innodb-autocommit-commit-rollback.html)
- [MySQL 8.4 — 시스템 변수](https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html)
- [MySQL 8.4 — 암묵적 커밋](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html)
- [MySQL 8.4 — 접속 문제 해결](https://dev.mysql.com/doc/refman/8.4/en/problems-connecting.html)
- [MySQL 8.4 — 정보 함수](https://dev.mysql.com/doc/refman/8.4/en/information-functions.html)
- [MySQL 8.4 — SHOW GRANTS](https://dev.mysql.com/doc/refman/8.4/en/show-grants.html)
- [MySQL 8.4 — 서버 로그](https://dev.mysql.com/doc/refman/8.4/en/server-logs.html)
- [Redis — Cache-Aside](https://redis.io/docs/latest/develop/use-cases/cache-aside/)
- [Redis — 복제](https://redis.io/docs/latest/operate/oss_and_stack/management/replication/)
- [Redis — Sentinel](https://redis.io/docs/latest/manual/sentinel/)
- [Redis — Cluster](https://redis.io/docs/latest/management/scaling/)
- [MariaDB — MySQL 호환성](https://mariadb.com/docs/server/server-management/install-and-upgrade-mariadb/migrating-to-mariadb/moving-from-mysql/mysql-to-mariadb-compatibility-matrix)
- [PostgreSQL — 프로젝트 및 엔진 소개](https://www.postgresql.org/about/)
- [Microsoft — SQL Server Management Studio](https://learn.microsoft.com/en-us/ssms)

학습 기간 2026.12.13~2026.12.14, 기술 자료 확인일 2026.12.17.
