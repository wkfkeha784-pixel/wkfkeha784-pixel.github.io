---
title: "09.22 - Azure Storage: Blob·Files·Table·Queue"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.09.22"
description: "Storage Account의 중복성·접근 계층·보안 설정과 Blob, Files, Table, Queue의 데이터 모델 및 실습 확인 기준을 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 18주차"]
record_type: "daily"
study_date: "2026-09-22"
slug: "kt-cloud-bootcamp-20260922"
tags: ["Azure", "Storage", "Blob", "Azure Files", "Table", "Queue"]
---

Azure의 Storage Account를 생성하고 서로 다른 데이터 저장 방식과 보안·복제·접근 빈도 설정을 학습했다. 객체를 올리는 것, 여러 서버가 파일을 함께 사용하는 것, 메시지를 비동기로 전달하는 것은 서로 다른 문제다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Storage Account의 역할

Storage Account는 Azure 저장 서비스의 관리와 접근 경계를 제공한다. 계정 유형에 따라 지원 서비스와 성능·중복성 옵션이 다르다.

![Storage Account의 Blob, Files, Table, Queue 서비스 비교](../../images/kt-cloud-bootcamp-20260922/storage-service-model.svg)

| 서비스 | 데이터 모델 | 활용 예 |
| --- | --- | --- |
| Blob | 객체 | 로그, 백업, 이미지 |
| Files | 공유 파일 시스템 | 여러 서버의 공유 파일 |
| Table | 키와 속성의 엔터티 | 단순 구조의 NoSQL 데이터 |
| Queue | 메시지 | 비동기 작업 전달 |

계정을 생성할 때는 리전과 성능뿐 아니라 네트워크 접근, 암호화, 데이터 보호 및 인증 설정도 함께 선택한다.

## 2. Redundancy와 Access Tier

![LRS, ZRS, GRS, GZRS의 복제 범위와 RA 읽기 옵션](../../images/kt-cloud-bootcamp-20260922/storage-redundancy.svg)

| 중복성 | 주 리전 | 보조 리전 |
| --- | --- | --- |
| LRS(Locally Redundant Storage) | 한 물리 위치 내 복제 | 없음 |
| ZRS(Zone-Redundant Storage) | 여러 가용 영역에 복제 | 없음 |
| GRS(Geo-Redundant Storage) | LRS 방식 | 비동기 복제 |
| GZRS(Geo-Zone-Redundant Storage) | ZRS 방식 | 비동기 복제 |

RA(Read-Access) 옵션은 GRS/GZRS의 보조 리전에서 읽기를 지원하는 구성이다. 보조 리전 쓰기 가능 여부 및 장애 조치와 같은 개념은 아니다. 비동기 복제는 장애 시 최근 변경이 아직 반영되지 않았을 가능성도 고려해야 한다.

복제 범위와 Blob Access Tier는 다른 설계 축이다. Hot은 자주 읽는 데이터, Cool과 Cold는 접근 빈도가 낮은 데이터, Archive는 장기 보관에 활용한다. 저장 비용만이 아니라 읽기·복원 비용, 최소 저장 기간, 복구 시간을 함께 고려한다.

Archive는 오프라인 계층이므로 읽으려면 온라인 계층으로 Rehydrate해야 한다. 현재 Microsoft 문서 기준 LRS, GRS, RA-GRS 계정에서 지원하며 ZRS, GZRS, RA-GZRS에서는 지원하지 않는다. 중복성은 사용자 실수에 따른 삭제와 손상 대비 백업을 대신하지 않는다.

## 3. Blob Storage와 Container

Blob(Binary Large Object)은 데이터 객체를 저장한다. Container는 이러한 객체를 논리적으로 묶는 단위다. 일반 Blob Storage의 슬래시가 포함된 객체 이름은 실제 파일 시스템 디렉터리와 동일한 구조가 아니다.

| Blob 유형 | 주요 용도 |
| --- | --- |
| Block Blob | 일반 파일·객체 |
| Append Blob | 순차 추가 데이터 |
| Page Blob | 임의 위치 읽기·쓰기 |

수업에서는 Container를 생성하고 텍스트 파일을 업로드한 뒤 URL로 접근하는 화면을 확인했다. URL 존재 자체로 공개 접근을 보장하는 것은 아니다. 계정과 Container의 익명 접근 허용 설정, 인증 및 네트워크 제한을 함께 확인한다.

운영에서는 비공개 Container를 기본으로 하고 Entra ID 및 RBAC 또는 필요한 범위의 SAS(Shared Access Signature)를 사용한다. 오래된 강의자료의 블록 크기와 API 버전별 업로드 제한을 혼동하지 않는다.

## 4. Azure Files와 SMB

Azure Files는 여러 클라이언트가 하나의 File Share를 마운트해 사용하는 관리형 공유 파일 서비스다. 수업에서는 SMB(Server Message Block) 기반 File Share를 생성하고 Linux에서 마운트한 화면을 확인했다.

SMB 연결은 일반적으로 TCP 445가 필요하며, 네트워크와 파일 공유 인증을 모두 확인해야 한다. Blob의 객체 API와 파일 시스템 접근 의미가 다르므로 파일 잠금 및 공유 파일 작업이 필요한지 기준으로 선택한다.

마운트 상태는 Linux에서 `findmnt` 또는 `df -h` 등으로 확인할 수 있다. 단순 마운트 상태와 실제 읽기·쓰기 권한은 별개다.

## 5. Table Storage와 Queue Storage

Table Storage는 Schema를 고정하지 않는 키·속성 저장 서비스다. PartitionKey는 데이터를 파티션으로 묶고 RowKey는 해당 파티션 안에서 엔터티를 식별한다. 두 키의 조합은 엔터티를 구별하는 기준이다. 데이터 접근 패턴에 따라 파티션 키를 설계하지 않으면 특정 파티션에 부하가 집중될 수 있다.

Queue Storage는 생산자와 소비자 사이의 작업 속도를 분리하는 비동기 메시지 저장소다. 작업자는 메시지를 읽고 처리를 완료한 후 삭제한다. 메시지가 다시 보이거나 순서가 바뀔 수 있으므로 엄격한 FIFO(First In, First Out) 또는 중복 없는 처리를 가정하지 않는다.

수업 자료에서는 Table 엔터티 입력과 Queue 메시지 생성·제거 절차를 확인했다. Queue 메시지 최대 크기는 64KiB이며, 실제 작업에서는 큰 데이터 대신 Blob의 참조를 메시지에 담는 방식을 고려한다. TTL(Time to Live)은 메시지의 보존 시간이고 처리 중 다른 작업자에게 보이지 않도록 하는 시간과는 별개다.

## 6. Storage Explorer와 접근 권한

Storage Explorer는 계정과 저장 서비스의 데이터를 조회·관리하는 도구다. 수업 화면에서 Account Key를 이용해 연결하고 Blob을 조회하는 것을 확인했다. Account Key와 Connection String은 광범위한 접근에 사용될 수 있는 비밀정보이므로 외부에 노출하지 않는다.

운영에서는 업무에 필요한 데이터 역할을 사용하고, 제한된 공유가 필요하다면 만료·범위가 있는 SAS를 검토한다. 관리 평면의 Reader나 Contributor가 곧바로 Blob 데이터 읽기 권한을 보장하는 것은 아니다.

자율 실습 종료 후 리소스를 삭제할 예정이라는 기록은 있지만 실제 최종 삭제 완료 결과는 확인하지 못했다. 과금 대상 리소스, 공유와 객체의 보존 여부를 확인한 뒤 정리하는 것이 중요하다.

## 7. 실습 결과를 판단하는 기준

| 대상 | 확인 기준 |
| --- | --- |
| Blob | 객체 존재, 인증된 다운로드·내용 |
| Files | 마운트와 실제 파일 읽기·쓰기 |
| Table | PartitionKey·RowKey로 엔터티 조회 |
| Queue | 메시지 수신·처리·삭제 |
| Storage Explorer | 올바른 계정과 접근 권한 |

저장 서비스를 선택할 때는 접근 방식, 장애 범위, 복구 요구와 비용을 함께 고려한다. 같은 Storage Account 안에서도 각 서비스의 접근 방식과 보안 조건은 다르다.

## 참고자료

- [Microsoft Learn — Azure Storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy-lrs)
- [Microsoft Learn — Azure Queue Storage considerations](https://learn.microsoft.com/en-gb/azure/architecture/guide/multitenant/service/queue-storage)
- [Microsoft Learn — Azure Table Storage partitioning](https://learn.microsoft.com/azure/architecture/guide/multitenant/service/table-storage)
- [Microsoft Learn — Blob archive rehydration](https://learn.microsoft.com/en-us/azure/storage/blobs/archive-rehydrate-overview)
