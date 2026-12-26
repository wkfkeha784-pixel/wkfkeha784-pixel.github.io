---
title: "KT Cloud Associate 06 - 스토리지와 데이터 보호"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.12.14"
description: "블록·오브젝트·파일 스토리지의 차이, Linux 볼륨 확장, NAS 공유와 데이터 백업·복구 기준을 정리했다."
categories: ["Learning"]
series: ["kt cloud Certified Associate"]
series_order: 6
weeks: []
record_type: "article"
study_date: "2026-12-14"
tags: ["KT Cloud", "Storage", "Linux", "NAS", "Backup"]
---

서버가 실행되는 동안 데이터를 읽고 쓰는 디스크와 여러 서버가 공유하는 파일 저장소, 장기간 보관할 객체는 요구사항이 서로 다르다. KT Cloud 자격 인증을 준비하면서 스토리지의 연결 구조와 데이터 접근 방식, KCP에서 제공하는 저장소의 특징을 공부했다. Linux 볼륨 확장과 S3 호환 객체 저장소 설정은 T-301 202612판 실습 교재를 읽고 절차를 정리한 것으로, 실제 콘솔에서 구축한 결과는 아니다.

**시리즈:** [01 - 클라우드 개념과 KCP](../kt-cloud-associate-01-introduction/) · [02 - 조직 관리와 IAM](../kt-cloud-associate-02-management/) · [03 - 네트워크 구성과 트래픽 흐름](../kt-cloud-associate-03-networking/) · [04 - 서버 가상화와 컴퓨팅](../kt-cloud-associate-04-compute/) · [05 - 데이터베이스와 DBaaS](../kt-cloud-associate-05-database/) · **06 - 스토리지와 데이터 보호**

## 1. 스토리지의 연결 방식과 데이터 접근 방식

### DAS, NAS, SAN

스토리지의 연결 방식은 서버에서 저장장치에 어떻게 접근하는지에 따라 구분한다.

| 방식 | 연결 구조 | 일반적인 용도 |
| --- | --- | --- |
| DAS (Direct Attached Storage) | 서버에 장치를 직접 연결 | 서버의 로컬 디스크 |
| NAS (Network Attached Storage) | 네트워크를 통해 파일 공유 | 여러 서버의 공용 파일 |
| SAN (Storage Area Network) | 스토리지 전용 네트워크로 블록 장치 연결 | 여러 서버의 중앙 집중형 디스크 관리 |

SAN에는 FC(Fibre Channel)이나 IP 네트워크에서 SCSI 명령을 전달하는 iSCSI(Internet Small Computer Systems Interface) 등을 사용할 수 있다. NAS도 네트워크를 이용하지만 클라이언트에 파일 시스템을 제공한다는 점에서 SAN과 구분된다.

### Block, File, Object

데이터 접근 방식은 연결 방식과 별개의 분류다.

| 유형 | 접근 단위 | 관리 주체와 인터페이스 | 예시 |
| --- | --- | --- | --- |
| Block Storage | 블록 | OS 또는 애플리케이션이 파일시스템 등을 관리 | VM 부팅 디스크, DB 데이터 디스크 |
| File Storage | 파일·디렉터리 | 파일 서버가 공유 파일시스템 제공 | 문서 공유, 공용 콘텐츠 |
| Object Storage | 객체와 메타데이터 | 객체 저장 서비스의 API로 키를 지정해 접근 | 이미지, 로그 아카이브, 백업 사본 |

블록 스토리지를 서버에 연결하면 OS에서 디스크로 인식할 수 있다. 파일 스토리지는 네트워크로 공유 디렉터리에 접근하고, 오브젝트 스토리지는 일반적으로 버킷과 객체 키를 지정해 API로 데이터를 조회하거나 저장한다. 객체 키에 슬래시를 넣어 디렉터리처럼 표현할 수 있지만 일반 파일시스템과 동일한 디렉터리 구조나 파일 잠금 동작을 전제하면 안 된다.

## 2. 스토리지 가상화와 디스크 구성

### LVM과 RAID

LVM(Logical Volume Manager)은 물리 저장장치를 논리 단위로 묶고 필요한 용량을 할당하는 Linux의 볼륨 관리 방식이다.

- PV(Physical Volume): LVM용으로 초기화한 디스크 또는 파티션.
- VG(Volume Group): 하나 이상의 PV를 묶은 저장공간 풀.
- LV(Logical Volume): VG에서 할당한 논리 볼륨. 그 위에 파일시스템을 구성할 수 있다.

![두 PV를 VG로 묶고 두 LV를 할당하는 LVM의 논리 구성](../../images/kt-cloud-associate/storage-lvm.svg)

여러 디스크로 VG를 만들면 물리 디스크의 구성과 논리 볼륨의 용량 관리를 분리할 수 있다. 단, LV나 VG를 확장했다고 파일시스템까지 자동으로 증가한다고 가정해서는 안 된다.

RAID(Redundant Array of Independent Disks)는 여러 디스크를 하나의 배열로 묶는 방식이다. RAID 0은 데이터를 분산해 성능을 높이는 데 사용하지만 디스크 장애에 대한 중복성이 없다. RAID 1은 데이터를 복제하고, RAID 5는 분산 패리티 정보를 사용해 디스크 한 개의 장애를 견딜 수 있도록 구성한다. 실제 장애 허용 범위와 성능은 RAID 수준에 따라 달라진다.

LVM과 RAID는 역할이 다르며 함께 구성할 수도 있다. RAID의 중복성은 삭제된 파일이나 손상된 데이터의 이전 상태까지 보존하지 않으므로 백업을 대체하지 않는다.

### 스토리지 가상화 위치

| 방식 | 관리 위치 |
| --- | --- |
| 호스트 기반 | 서버의 OS나 소프트웨어(LVM 등) |
| 어레이 기반 | 스토리지 장치와 컨트롤러 |
| 네트워크 기반 | 스토리지 네트워크의 가상화 계층 |

이론 교재 121~127페이지는 물리 장치 구성과 논리적인 용량 할당을 분리해 이해할 수 있도록 위 구조를 설명한다.

## 3. KCP Block Storage

서버의 운영체제 디스크나 데이터베이스의 데이터 디스크처럼 OS 또는 프로그램에서 블록 단위 접근이 필요할 때 사용한다. [04편](../kt-cloud-associate-04-compute/)의 VM 구성과 연결되는 부분이다.

### 볼륨 등급과 성능 지표

T-301 202612판 130페이지의 상품 구분은 다음과 같다.

| 타입 | 용도 예시 |
| --- | --- |
| be1 (Economy) | 개발·테스트, 저빈도 데이터 접근 |
| bs1 (Standard) | 일반 웹·앱 서버, 범용 DB |
| bx1 (Extreme) | 높은 I/O 성능이 필요한 DB, 실시간 분석 |

IOPS(Input/Output Operations Per Second)는 초당 입출력 작업 수이며, Throughput은 초당 전송 데이터량이다. 처리량 단위인 MiB/s는 1MiB = 1,048,576바이트를 기준으로 한다.

가령 4KiB 단위로 초당 1,000번 읽는다면 단순 계산으로 약 3.91MiB/s다. 실제 처리량은 요청 크기와 IOPS 및 대역폭 제한에 따라 달라지고, 지연 시간과 큐 깊이도 함께 고려해야 한다. 작은 랜덤 I/O가 많은 DB와 큰 파일을 순차 전송하는 작업을 단일 지표만으로 비교하기 어려운 이유다.

### 다중 서버 연결

교재와 KCP [서버 생성 매뉴얼](https://manual.cloud.kt.com/g/kcp/compute-server-create)은 bx1의 다중 연결 기능을 설명한다. 같은 AZ(Availability Zone, 가용 영역)에서 복수 서버 연결 기능을 사용하는 경우에도 기존의 일반 파일시스템을 여러 서버에서 동시에 쓰도록 마운트하면 데이터 정합성이 깨질 수 있다. 여러 노드가 쓰는 구조에는 공유 스토리지를 지원하는 애플리케이션과 클러스터 파일시스템 등 별도의 동시 접근 조정이 필요하다.

## 4. Linux에서 데이터 볼륨 연결과 확장

교재의 실습(193~208페이지)은 bs1 데이터 볼륨을 새로 생성·연결하고 Linux에서 ext4 파일시스템으로 사용한 뒤 16GiB에서 32GiB로 확장하는 예시다. 아래 명령은 절차 복습용이며 장치명과 경로는 설명을 위한 예시다.

### 신규 볼륨 식별 및 마운트

서버에서 디스크 목록과 파일시스템, 마운트 상태를 먼저 확인한다.

```bash
lsblk -o NAME,SIZE,TYPE,FSTYPE,UUID,MOUNTPOINTS
findmnt
df -h
```

콘솔에 새로 연결한 볼륨의 크기와 장치를 대조한다. 빈 신규 볼륨에 파일시스템을 생성하고 지정한 디렉터리에 마운트하는 예시는 다음과 같다.

```bash
sudo mkfs.ext4 /dev/vdb
sudo mkdir -p /data
sudo mount /dev/vdb /data
df -h /data
```

`/dev/vdb`가 신규 빈 볼륨이라고 확인한 경우에만 첫 명령을 실행해야 한다. `mkfs.ext4`는 파일시스템을 생성하는 명령으로, 기존 디스크에 실행하면 데이터가 손상될 수 있다. 장치 식별과 백업 상태를 먼저 확인하고 기존 볼륨을 확장할 때는 다시 실행하지 않는다.

재부팅 후에도 연결이 필요한 경우 `lsblk -f` 등으로 UUID(Universally Unique Identifier, 고유 식별자)를 확인하고 `/etc/fstab`의 기존 내용을 보존하면서 마운트 항목을 추가한다. UUID를 이용하면 장치 이름 변경의 영향을 줄일 수 있다.

```text
UUID=<실제-볼륨-UUID> /data ext4 defaults 0 2
```

위 설정은 예시다. 실제 값을 넣고 `findmnt --verify`로 설정 오류를 점검한 뒤 예정된 마운트 상태를 확인한다. 운영 서버라면 마운트 실패 시 부팅 및 애플리케이션에 미칠 영향도 검토한다.

### 기존 파일시스템 확장

![콘솔 볼륨 확장, Linux 장치 크기 확인, ext4 확장 및 기존 데이터 확인 절차](../../images/kt-cloud-associate/storage-ext4-expand.svg)

1. 애플리케이션 영향과 복구 방법을 확인하고 필요한 백업을 확보한다.
2. KCP 콘솔에서 해당 데이터 볼륨을 확장한다(교재 예시: 16GiB → 32GiB). Linux가 증가한 장치 크기를 인식했는지 `lsblk`로 확인한다.
3. 직접 디스크 위의 ext4 파일시스템이 맞는지 확인한 뒤 파일시스템을 확장한다.
4. `df -h /data`로 사용 가능한 파일시스템 용량이 증가했는지 확인하고 기존 파일 접근과 서비스 동작을 점검한다.

```bash
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS
sudo resize2fs /dev/vdb
df -h /data
```

`resize2fs`는 ext2/3/4 파일시스템 크기를 변경하는 도구다. 장치 용량만 늘었다면 파일시스템이 아직 기존 크기일 수 있다. 이 예시는 파티션 없이 디스크에 직접 구성한 ext4를 가정한다. 파티션이나 LVM을 사용하는 경우 하위 장치와 논리 볼륨 확장 단계가 따로 필요하며, XFS는 해당 파일시스템 도구를 사용해야 한다.

## 5. Object Storage

### 버킷과 객체

오브젝트 스토리지는 파일을 객체로 저장하고 객체의 데이터와 메타데이터를 관리한다. 버킷은 객체를 담는 논리적 보관 단위다. KCP 이론 교재 131페이지는 S3 호환 API, IAM 및 버킷 정책을 통한 접근 관리, WORM과 SSE-S3를 설명한다.

교재 실습(209~236페이지)의 흐름은 다음과 같다.

1. API 접근에 사용할 Access Key와 Secret Key를 확인한다.
2. 버킷을 생성하고 객체를 올린다.
3. S3 호환 도구에 서비스 API 엔드포인트와 자격 증명을 설정한다.
4. 필요한 객체와 버킷 접근 정책을 설정한 뒤 허용된 요청과 거부되어야 할 요청을 구분해 확인한다.
5. 웹 콘텐츠 연동, Versioning 및 Access Logging을 살펴본다.

Access Key는 자격 증명의 식별자, Secret Key는 요청 서명에 사용되는 비밀 값이다. 비밀 키를 코드나 공개 저장소에 기록해서는 안 된다. IAM(Identity and Access Management)과 버킷 정책은 필요한 권한 범위만 허용하도록 구성한다. 정적 웹 콘텐츠 제공을 목적으로 일부 공개 읽기를 설정할 때에도 개인 파일이나 백업 데이터까지 노출되지 않도록 분리해야 한다.

### 데이터 보호 기능의 차이

| 기능 | 보호 대상 및 역할 |
| --- | --- |
| Versioning | 객체 변경·삭제 전의 버전을 보존하고 이전 상태로 복구할 수 있게 함 |
| WORM (Write Once Read Many) | 지정된 정책에 따라 객체 버전의 변경·삭제를 제한 |
| SSE-S3 (Server-Side Encryption with S3-managed keys) | 서비스 측에서 관리하는 키로 저장 데이터 암호화 |
| Access Logging | 객체나 버킷에 대한 접근 기록을 수집 |

버전 관리와 객체 잠금은 같은 기능이 아니다. 버전 관리는 이전 버전 보존을 지원하지만 접근 권한이 있는 사용자의 삭제까지 항상 막지는 않는다. WORM의 보존 조건은 서비스가 지원하는 정책에 따라 달라진다. 암호화 역시 접근 권한 관리와 별개다. 정상적으로 권한을 가진 요청에는 복호화된 데이터가 반환될 수 있으므로 IAM 설정과 키 관리가 필요하다.

T-301 41페이지의 상품 분류는 Object Storage를 Organization/Region 범위로 표시하지만 현재 공개 KCP [조직 구조 매뉴얼](https://manual.cloud.kt.com/g/kcp/management-organization-structure)은 프로젝트 자원의 목록에 포함한다. 학습 기준과 실제 운영의 리소스 귀속을 같은 것으로 단정하지 않고, 사용할 때는 해당 환경의 콘솔과 권한 적용 단위를 확인해야 한다. 일반 kt cloud Object Storage 매뉴얼에 나온 보호 기능도 KCP에 동일한 세부 정책이 제공된다는 근거로 대체하지 않는다.

## 6. NAS와 공유 파일

NAS는 여러 클라이언트가 네트워크로 공유 파일에 접근할 수 있는 저장소다. Linux/Unix 계열에서는 NFS(Network File System), Windows 환경에서는 SMB 계열의 CIFS(Common Internet File System)를 이용하는 사례가 교재에 등장한다.

### 용량과 성능

202612판 이론 132페이지에서 Capacity와 Performance 타입을 다음과 같이 구분한다. 아래 수치는 해당 교재의 학습 기준이며 현행 상품 한도나 보장 성능은 아니다.

| 구분 | 교재 용량 | 용량 100GiB 증가당 IOPS |
| --- | --- | --- |
| Capacity | 500~30,000GiB | 100 |
| Performance | 500~30,000GiB | 800 |

IOPS와 MiB/s를 혼동하지 않는 것이 중요하다. 블록 스토리지 실습에 등장한 250MiB/s는 데이터 전송량의 예이며 NAS의 IOPS 증가량이 아니다. 교재는 NAS의 무중단 용량 확장, 축소 미지원 및 스냅샷으로 신규 볼륨을 만드는 방식도 설명한다. 실제 신청 전 최신 상품 조건과 리전, 프로토콜을 확인한다.

### 공유 연결과 확인

KCP [Linux NFS 마운트 매뉴얼](https://manual.cloud.kt.com/g/kcp/storage-nas-nfs-mount-linux)은 접근할 네트워크를 지정하고 클라이언트에서 파일 공유를 마운트하는 절차를 안내한다. 마운트가 되지 않을 때는 공유의 주소와 경로, 허용된 네트워크, 서버의 NFS 클라이언트 패키지, 연결 상태 및 권한을 순서대로 확인한다. 공유 파일을 쓰는 경우에는 애플리케이션의 동시 접근과 계정별 파일 권한도 고려한다.

교재에는 CCTV 콘텐츠 관리 서버, NAS 저장소, CDN(Content Delivery Network) 동기화·배포를 조합한 사례가 나온다. 저장소는 데이터를 보관하고 CDN은 콘텐츠를 이용자 가까운 곳에서 제공하는 역할이다. 실제 연동에는 원본 콘텐츠를 CDN에 제공할 수 있는 지원 경로가 필요하며 NAS 자체가 CDN으로 직접 동작하는 구조는 아니다.

## 7. Backup과 데이터 복구

백업은 장애나 실수로 원본 데이터를 잃었을 때 복구할 사본을 확보하는 작업이다. 교재 134페이지는 클라우드 서버와 DB의 로컬·소산 백업, 정책과 스케줄 설정, Full/Incremental 조합을 다룬다.

- Full Backup(전체 백업): 선택한 대상 전체를 백업한다.
- Incremental Backup(증분 백업): 앞선 백업 이후의 변경분을 저장한다. 복원에 필요한 사본과 의존 관계가 유효해야 한다.
- Retention(보존 기간): 일·주·월·년 등 복구 사본을 얼마 동안 유지할지 정한다.
- 소산 백업: 원본과 다른 장애 영역에 사본을 보관해 동일 사고로 함께 손실될 위험을 줄인다.

스냅샷은 특정 시점의 볼륨이나 데이터 상태를 남겨 복구에 활용할 수 있다. 원본 스토리지와 장애 영역을 공유하거나 애플리케이션 쓰기 상태가 정리되지 않았다면 독립적인 백업 및 애플리케이션 수준 복구와 동일하다고 볼 수 없다.

복구 설계에서는 RPO(Recovery Point Objective, 복구 시점 목표)와 RTO(Recovery Time Objective, 복구 시간 목표)를 함께 고려한다. 백업 스케줄은 RPO에, 실제 복원 소요 시간과 애플리케이션 정상화 절차는 RTO에 영향을 준다. 백업 작업이 성공했다는 상태만 확인하지 말고 별도 환경에서 필요한 데이터가 복원되고 서비스에서 사용 가능한지 검증하는 것이 중요하다.

## 8. 스토리지 선택 기준

| 요구사항 | 우선 검토할 저장 방식 |
| --- | --- |
| VM 부팅, DB 디스크 | Block Storage |
| 서버 간 공유 디렉터리 | NAS |
| S3 API 기반 콘텐츠·로그 저장 | Object Storage |
| 장애나 삭제 이후 복원 | Backup 및 독립된 복구 사본 |

서비스를 고를 때는 용량뿐 아니라 접근 인터페이스, I/O 패턴, 동시 접근 요구, 저장 데이터의 보호 및 복구 목표를 같이 확인한다. 가령 DB 데이터는 블록 스토리지에서 처리하되 백업 정책에 따라 별도 사본을 보관할 수 있다. 같은 데이터라도 운영 처리와 복구에 필요한 저장 방식이 다를 수 있기 때문이다.

## 참고자료

- kt cloud Training, T-301 이론 교재(202612판), PDF 41, 121~134페이지 및 실습 교재 193~236페이지.
- [KCP 서버 생성](https://manual.cloud.kt.com/g/kcp/compute-server-create)
- [KCP 조직 구조](https://manual.cloud.kt.com/g/kcp/management-organization-structure)
- [KCP Linux NFS 마운트](https://manual.cloud.kt.com/g/kcp/storage-nas-nfs-mount-linux)
- [kt cloud Object Storage 시작 가이드](https://manual.cloud.kt.com/g/objectstorage-startguide) (일반 상품 문서)
- [Linux resize2fs(8)](https://www.man7.org/linux/man-pages/man8/resize2fs.8.html), [fstab(5)](https://man7.org/linux/man-pages/man5/fstab.5.html), [findmnt(8)](https://www.man7.org/linux/man-pages/man8/findmnt.8.html)

공식 문서 확인일: 2026-12-25.
