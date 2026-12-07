---
title: "06.12 - OpenStack 인스턴스·네트워크·스토리지 및 Trove DBaaS 실습"
date: 2026-12-05
draft: false
record_period: "학습일 2026.06.12"
description: "OpenStack에서 인증과 이미지, Neutron 네트워크, 인스턴스 및 외부 접속을 구성하고 Cinder와 Trove를 학습한 기록."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 5주차"]
record_type: "daily"
study_date: "2026-06-12"
tags: ["KT Cloud Bootcamp", "OpenStack", "Keystone", "Glance", "Nova", "Neutron", "Cinder", "Trove", "SSH"]
---

전날에는 Kolla-Ansible로 OpenStack 단일 노드 환경을 구축하려 했으나 배포 오류로 중단했다. 이날은 강사가 제공한 설치 완료 VM으로 환경을 바꾸어 OpenStack을 사용자 관점에서 실습했다. 오전에는 인증, 이미지 등록, 네트워크 구성과 인스턴스 생성, 외부 접속을 진행했다.

당시 기록에서 확인한 결과와 복습용 명령을 구분한다. 실제 내부 주소, 계정 정보, 비밀값 및 리소스 ID는 공개 기록에서 제외하거나 예시로 바꿨다. 아래 네트워크 주소는 RFC 5737 문서용 주소로 치환한 것이며 그대로 실제 망에 적용하기 위한 값이 아니다. 기술 설명에는 복습 시 확인한 공식 문서를 참고했으며, 그 문서의 릴리스가 당시 설치 버전이라는 뜻은 아니다.

[부트캠프 5주차 학습기록](../kt-cloud-bootcamp-week-05/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 설치 완료 환경에서 확인한 서비스

오전에는 전날 실패한 설치를 그대로 재개하지 않고, 강사가 배포를 완료한 1-node VM을 사용했다. VM(Virtual Machine, 버추얼 머신)은 하드웨어 자원을 가상화하여 독립적인 운영체제를 실행하는 환경이다.

OpenStack 서비스가 실행 중인지 먼저 컨테이너 목록을 확인했다. Kolla는 서비스를 컨테이너 이미지로 패키징하고 Kolla-Ansible은 이를 배포·설정하는 역할을 담당한다.

교육용 OpenStack 호스트에서 Docker 조회 권한으로 실행한 명령이다.

```bash {class="copy-code"}
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

| 확인한 컨테이너 그룹 | 역할 |
| --- | --- |
| keystone | 인증·사용자 및 권한 |
| glance_api | 가상머신 이미지 관리 |
| nova_api, nova_compute, nova_scheduler | 인스턴스 요청·배치·실행 |
| neutron_server, neutron_openvswitch_agent, neutron_l3_agent, neutron_dhcp_agent | 네트워크 제어 및 통신 |
| cinder_api, cinder_volume, cinder_scheduler | 블록 스토리지 |
| horizon | 웹 관리 화면 |
| haproxy, keepalived | API 접근 중계 및 가상 IP 관리 |
| mariadb, rabbitmq, memcached | 내부 데이터 저장·메시징·캐시 |

> [!NOTE]
> 컨테이너가 실행 중이라는 것은 개별 프로세스의 상태를 관찰했다는 뜻이다. API 인증, 서비스 간 통신, 실제 인스턴스 생성까지 모두 성공했다는 증거는 아니다. 이날은 각 기능을 직접 사용하면서 확인 범위를 넓혔다.

## 2. Horizon과 Keystone 인증

Horizon(호라이즌)은 OpenStack의 웹 대시보드다. 사용자가 화면에서 인스턴스나 네트워크를 생성하면 대응하는 서비스 API(Application Programming Interface, 애플리케이션 프로그래밍 인터페이스)에 요청을 전달한다.

Keystone(키스톤)은 Identity 서비스로 사용자·프로젝트·역할을 관리하고 인증 토큰을 발급한다. 여기서 프로젝트(Project)는 리소스와 권한을 묶어 관리하는 논리적 단위다. 역할(Role)은 프로젝트 또는 다른 권한 범위에서 어떤 작업을 허용할지 정책과 함께 결정한다.

| 접근 방식 | 인증 정보 전달 | 실제 작업 |
| --- | --- | --- |
| Horizon | 웹 로그인 화면 | 대시보드가 서비스 API 호출 |
| OpenStack CLI | 인증 옵션·환경변수·설정 파일 | CLI가 서비스 API 호출 |
| 애플리케이션 | SDK 또는 API 인증 설정 | 프로그램이 서비스 API 호출 |

CLI(Command Line Interface, 커맨드 라인 인터페이스)는 터미널에서 명령을 입력하여 서비스를 조작하는 인터페이스다. 세 접근 방식은 표현 방식이 다르지만 서버에서 인증과 권한 검사가 필요하다는 점은 같다.

Horizon에서 관리자 계정으로 로그인한 뒤 대시보드의 관리 메뉴와 프로젝트 메뉴를 확인했다. 브라우저에서 로그인하는 것만으로 터미널에 같은 계정의 인증 설정이 자동 적용되지는 않는다.

## 3. OpenRC 파일과 현재 셸의 인증 설정

OpenRC는 OpenStackClient가 사용할 인증 환경변수를 설정하는 셸 스크립트다. 이번 환경에서는 Kolla-Ansible이 준비한 관리자용 파일을 이용했다.

처음에는 `/etc/kola/admin-openrc.sh`로 잘못 입력해 다음 오류를 만났다.

```text
No such file or directory
```

실제 경로는 `/etc/kolla/admin-openrc.sh`였다. 배포 방식에 따라 파일 위치는 달라질 수 있으므로 이름을 추측하기보다 존재 여부와 권한을 확인한다.

| 환경변수 | 의미 |
| --- | --- |
| OS_AUTH_URL | Keystone 인증 API 주소 |
| OS_USERNAME | 인증할 사용자 |
| OS_PASSWORD | 비밀번호 기반 인증에서 사용할 비밀값 |
| OS_USER_DOMAIN_NAME | 사용자 이름이 속한 도메인 |
| OS_PROJECT_NAME | 권한 범위를 지정할 프로젝트 |
| OS_PROJECT_DOMAIN_NAME | 프로젝트가 속한 도메인 |
| OS_INTERFACE | 서비스 Endpoint 인터페이스 선택 |
| OS_IDENTITY_API_VERSION | Identity API 버전 |

Endpoint(엔드포인트)는 클라이언트가 서비스를 호출할 API 주소다. internal 인터페이스는 배포 환경에서 내부용으로 등록한 주소를 선택한다. Endpoint가 등록되어 있다는 사실과 실제 네트워크에서 접근할 수 있다는 사실은 별개다.

> [!WARNING]
> OpenRC 파일에는 비밀번호나 내부 API 주소가 포함될 수 있다. 파일 전문을 출력해 화면을 공유하거나 Git에 올리지 않는다. 내려받은 인증 파일은 출처와 파일 권한을 확인한 뒤 신뢰할 수 있는 파일만 source한다. source는 변수 설정뿐 아니라 파일 안의 셸 명령을 현재 셸에서 실행할 수 있다.

## 4. CLI 인증 오류와 해결

![Horizon 로그인과 CLI 인증은 별개이며 OpenRC 경로 오타 및 인증 설정 미적용 오류 이후 source를 통해 서비스 목록 조회에 성공했다. 전체 서비스 정상화는 미검증.](../../images/kt-cloud-bootcamp-20260612/openrc-authentication.svg)

처음 `openstack service list`를 실행했을 때는 인증 설정이 적용되지 않아 실패했다. 당시에는 관리자용 OpenRC 파일을 작업 위치로 복사하고 `source`로 적용한 뒤 명령을 다시 수행했다.

아래는 불필요한 비밀 파일 복제를 피하는 복습용 예시다. 해당 파일이 존재하고 읽기 권한이 있는 교육용 호스트의 Bash에서 실행한다.

```bash
source /etc/kolla/admin-openrc.sh
openstack service list
```

`source`는 스크립트를 현재 셸의 문맥에서 실행한다. 별도 자식 셸에서 파일을 실행하는 것과 달리 export된 환경변수를 이어지는 CLI 명령이 사용할 수 있다. 다른 터미널을 열면 기존 설정이 자동으로 유지된다고 가정하지 않는다.

실제 재시도 후 서비스 목록에서 확인한 주요 항목은 다음과 같다.

| 서비스 이름 | 서비스 유형 |
| --- | --- |
| keystone | identity |
| glance | image |
| nova | compute |
| neutron | network |
| cinder | block-storage |
| placement | placement |
| heat | orchestration |
| barbican | key-manager |

Placement는 자원 공급량과 사용량을 관리하여 인스턴스 배치 판단을 돕고, Heat는 선언형 템플릿으로 자원 구성을 자동화하며, Barbican은 비밀정보와 키 관리를 담당한다.

> [!RESULT]
> 인증 환경을 적용한 뒤 서비스 목록을 조회할 수 있었다. 등록된 서비스 목록을 확인한 결과이며 모든 서비스의 정상 동작을 검증한 결과는 아니다.

복습할 때는 인증 정보가 없는 상태, 인증 실패, 권한 부족, Endpoint 연결 실패를 구분한다. 비밀번호 기반 OpenRC 외에도 배포 환경에 따라 Application Credential 등 다른 인증 방식을 사용할 수 있다.

## 5. Flavor 생성과 자원 사양

Flavor(플레이버)는 Nova 인스턴스의 가상 CPU, 메모리 및 디스크 용량을 정하는 사양 템플릿이다. Image는 운영체제 등의 부팅 원본이므로 Flavor와 독립적으로 선택한다.

Horizon 관리자 메뉴에서 두 가지 Flavor를 생성하고 CLI로 목록을 확인했다. 이름은 교육용으로 직접 정한 것이며 AWS EC2의 동명 인스턴스와 동일한 성능이나 과금 모델을 보장하지 않는다.

| Flavor | vCPU | RAM | Root Disk | Ephemeral |
| --- | ---: | ---: | ---: | ---: |
| t2.micro | 1 | 1024 MiB | 10 GiB | 0 GiB |
| t2.small | 2 | 2048 MiB | 20 GiB | 0 GiB |

vCPU(Virtual CPU, 가상 CPU)는 인스턴스에 제공하는 가상 프로세서 단위다. Ephemeral(이페머럴) 디스크는 인스턴스 수명에 종속되는 임시 저장 공간이다. 원본 화면은 RAM과 Disk를 MB/GB로 표시했으며 표는 Nova의 일반적인 이진 용량 단위 관점에서 정리했다.

인증이 적용된 CLI에서 목록과 상세값을 조회한다.

```bash {class="copy-code"}
openstack flavor list
openstack flavor show t2.micro
openstack flavor show t2.small
```

## 6. list와 show의 차이

처음에는 `openstack flavor show` 뒤에 대상을 입력하지 않았다.

```text
the following arguments are required: <flavor>
```

이 오류는 인증이나 서버 장애가 아니라 필수 인자가 누락된 명령 사용 오류였다. show는 특정 자원의 상세 조회이므로 이름 또는 ID를 전달해야 한다.

| 조회 명령 | 조회 범위 |
| --- | --- |
| openstack flavor list | 접근 가능한 Flavor 목록 |
| openstack flavor show t2.micro | 지정한 Flavor의 상세 속성 |
| openstack flavor show t2.small | 다른 사양의 상세 속성 |

이름이나 ID로 지정한 뒤 CPU·RAM·Disk 값, Swap, Ephemeral, 공개 여부를 확인했다. 여러 자원에 같은 이름을 사용할 수 있는 경우에는 ID가 더 명확한 식별 수단이다.

## 7. Flavor의 Root Disk와 저장소 선택

오전 실습의 인스턴스는 Glance 이미지에서 부팅하는 방식이었다. Cinder 볼륨을 별도 루트 디스크로 지정하지 않았고, 수업에서는 Compute 노드의 로컬 인스턴스 저장소를 사용하는 구조로 설명했다.

| 항목 | 의미 |
| --- | --- |
| Flavor Root Disk | 이미지 기반 루트 디스크 크기 설정 |
| Ephemeral Disk | 추가 임시 저장 공간 |
| Image | 부팅 시 사용할 운영체제 원본 |
| Boot from Volume | 블록 스토리지 볼륨을 부팅 장치로 선택하는 방식 |

Flavor의 Disk 값만 보고 실제 저장소가 반드시 물리적으로 로컬에 있다고 결론 내릴 수는 없다. Nova 설정 및 Storage Backend(스토리지 백엔드, 실제 데이터를 저장하는 시스템)에 따라 구현이 달라진다. Cinder 볼륨 부팅에서는 루트 볼륨의 크기와 이미지 최소 요구사항도 고려해야 한다.

로컬 저장소 장애 시 영향 범위, 영속성, 재배치 및 복구 가능성은 별도 운영 설계 사항이다. 이번 오전 기록에서 스토리지 장애나 복구를 실측한 것은 아니다.

## 8. 프로젝트 사용자 생성과 역할 차이

![사용자에게 프로젝트 범위의 역할을 부여하고 정책이 권한을 판단한다. 같은 실습 프로젝트에서 member 로그인 시 관리자 메뉴가 보이지 않는 것을 확인했다.](../../images/kt-cloud-bootcamp-20260612/user-project-role.svg)

관리자 화면에서 새 사용자를 생성하고 기존 관리자용 실습 프로젝트에 member 역할을 부여했다. 사용자 식별자, 이메일, 실제 암호는 생략한다.

이후 새 사용자로 Horizon에 로그인하자 관리자 전용 메뉴가 표시되지 않았다. 같은 프로젝트를 사용하더라도 역할과 정책에 따라 접근 가능한 기능이 달라지는 것을 확인했다.

| 개념 | 역할 |
| --- | --- |
| User | 인증되는 주체 |
| Project | 자원 및 권한 범위 |
| Domain | 사용자·프로젝트 등의 이름과 관리 범위 |
| Role | 권한 정책 판단에 쓰이는 역할 |
| Service User | 서비스 간 API 인증에 쓰이는 주체 |

> [!RESULT]
> 일반 member로 로그인한 화면에서 관리 메뉴가 사라졌다. 이 결과는 당시 배포 환경의 역할·정책에 따른 화면 차이를 확인한 것이다. 모든 OpenStack 배포의 역할별 권한이 완전히 동일하다는 뜻은 아니다.

사용자용 OpenRC도 관리자용 파일을 바탕으로 별도로 구성했다. 사용자 인증 정보는 새 계정으로 변경하고 프로젝트는 해당 계정에 역할이 부여된 기존 실습 프로젝트로 유지했다. 운영 환경이라면 관리자용 비밀정보를 복제하지 않고 대시보드에서 해당 사용자용 인증 설정을 받거나 최소 권한 자격 증명을 발급하는 편이 적절하다.

## 9. Glance와 Cloud Image

Glance(글랜스)는 OpenStack의 Image 서비스다. 이미지의 메타데이터와 바이너리 데이터를 관리하여 인스턴스 생성 시 운영체제의 부팅 원본을 제공한다.

Cloud Image(클라우드 이미지)는 클라우드 VM에서 사용할 수 있도록 준비한 운영체제 이미지다. 일반 설치 ISO와 달리 설치가 완료된 디스크를 배포하고 최초 부팅 과정에서 네트워크와 사용자 설정을 적용할 수 있다.

| 구분 | 설치 ISO | 부팅 가능한 Cloud Image |
| --- | --- | --- |
| 형태 | 설치 미디어 | 준비된 운영체제 디스크 |
| 초기 작업 | 운영체제 설치 필요 | 초기 설정 후 부팅 |
| 자동화 | 설치 자동화 설정 필요 | cloud-init 등을 활용 가능 |
| 이번 실습 | 사용하지 않음 | CirrOS 및 Ubuntu 사용 |

cloud-init(클라우드 이닛)은 클라우드 인스턴스의 최초 부팅 시 사용자·SSH 공개키·네트워크·초기 설정 등을 처리하는 도구다. 동작은 이미지와 데이터 소스, 설정에 따라 달라진다.

| 이미지 | 일반적인 용도 또는 기본 로그인 계정 예 |
| --- | --- |
| CirrOS | 작은 테스트용 이미지, cirros |
| Ubuntu Cloud Image | Ubuntu VM, ubuntu |
| Rocky Linux Cloud Image | Rocky Linux VM, rocky |
| RHEL Cloud Image | RHEL VM, cloud-user |

계정 이름은 이미지 배포자의 문서를 확인한다. 모든 커스텀 이미지에서 기본 계정이 동일하다고 가정하면 안 된다.

## 10. 디스크 포맷과 컨테이너 포맷

Glance에 이미지를 등록할 때 `disk_format`과 `container_format`을 지정한다. 두 항목은 다른 속성이다.

| 디스크 포맷 | 의미 |
| --- | --- |
| qcow2 | QEMU Copy On Write version 2, 가상 디스크 형식 |
| raw | 블록 데이터에 가까운 가공되지 않은 디스크 형식 |
| iso | 광학 디스크 이미지 |
| vmdk | VMware 계열 가상 디스크 |
| vdi | VirtualBox 계열 가상 디스크 |
| vhd | 가상 하드디스크 형식 |

**QCOW2**는 Copy-on-Write(카피 온 라이트) 방식을 활용할 수 있고 희소 할당 등 가상 디스크 기능을 지원한다. 모든 백엔드에서 같은 기능이나 성능을 보장하는 것은 아니다.

`container_format`이 `bare`라는 것은 별도 패키징을 사용하지 않는 이미지라는 의미다. Docker 컨테이너 이미지라는 뜻이 아니다. 이번 두 이미지는 `qcow2`와 `bare` 조합으로 등록했다.

파일 확장자가 `.img`라는 사실만으로 내부 포맷을 결정하지 않는다. 복습 시 이미지 제공자의 체크섬과 실제 포맷을 확인한 뒤 등록한다.

## 11. Horizon 이미지 업로드 오류

처음에는 Horizon에서 CirrOS 이미지를 업로드하려고 했다. 다음 JavaScript 오류가 나타났다.

```text
TypeError: Cannot read properties of undefined (reading 'data')
```

여러 수강생이 같은 오류를 경험했다. 강사는 웹 화면에서 계속 재시도하는 대신 CLI로 이미지를 등록하도록 안내했다.

| 구분 | 확인한 내용 |
| --- | --- |
| 증상 | Horizon 이미지 업로드 화면에서 TypeError |
| 범위 | 여러 수강생에게 동일 증상 |
| 우회 | OpenStack CLI를 통해 이미지 등록 |
| 결과 | 이미지 목록에서 Active 확인 |
| 근본 원인 | 브라우저·프런트엔드·API 응답 처리 등 추가 조사 필요 |

> [!TROUBLESHOOT]
> CLI를 이용한 등록 성공은 웹 화면의 오류를 우회할 수 있었다는 근거다. Horizon 코드, 네트워크 요청, 서버 로그를 대조하지 않았으므로 정확한 오류 원인이나 보편적인 업로드 용량 제한을 확정하지 않는다.

실제 운영에서는 브라우저 개발자 도구의 요청 상태, Glance API 응답, 프록시 요청 크기 제한, 서버 로그 및 인증 상태를 확인한다. 큰 이미지 등록이 실패할 경우에도 단순히 파일 크기만으로 원인을 단정하지 않는다.

## 12. CirrOS와 Ubuntu 이미지 CLI 등록

![Horizon 이미지 업로드 TypeError를 CLI 등록으로 우회하고 CirrOS와 Ubuntu 이미지 Active를 확인했다. 웹 오류 근본 원인은 미확정이며 Active는 VM 부팅 검증과 별개다.](../../images/kt-cloud-bootcamp-20260612/glance-image-workaround.svg)

CirrOS(시러스)는 클라우드의 기초 부팅과 네트워크 동작을 시험할 수 있는 작은 Linux 이미지다. 오전에는 CirrOS 0.6.2와 Ubuntu 24.04 Noble Cloud Image를 사용했다.

아래 명령은 당시 내려받은 파일이 현재 작업 디렉터리에 존재한다는 전제에서 실행한 등록 명령이다. 이미지 생성 권한이 있는 관리자 환경에서 사용했다.

```bash
openstack image create "cirros" \
  --file cirros-0.6.2-x86_64-disk.img \
  --disk-format qcow2 --container-format bare --public

openstack image create "ubuntu2404" \
  --file noble-server-cloudimg-amd64.img \
  --disk-format qcow2 --container-format bare --public
```

| 옵션 | 역할 |
| --- | --- |
| --file | Glance에 업로드할 로컬 파일 |
| --disk-format | 디스크 데이터 형식 |
| --container-format | 패키징 형식 |
| --public | 다른 프로젝트에도 공개되는 이미지 가시성 지정 |

> [!WARNING]
> 당시에는 교육용 공용 이미지로 등록했다. 운영에서 --public은 관리자 정책과 이미지 공유 범위를 확인한 뒤 사용해야 한다. 내부 데이터·자격 증명·사용자 정보가 남은 디스크 이미지를 공용으로 등록해서는 안 된다.

등록 후 이미지 상태를 조회한다.

```bash {class="copy-code"}
openstack image list
openstack image show cirros
openstack image show ubuntu2404
```

| 이미지 | 디스크 포맷 | 상태 | 당시 기록의 표시 크기 |
| --- | --- | --- | ---: |
| cirros | qcow2 | Active | 약 20.44 MB |
| ubuntu2404 | qcow2 | Active | 약 598.83 MB |

Active는 Glance 이미지가 사용 가능한 상태로 등록되었다는 뜻이다. 실제 VM 부팅 성공은 이후 인스턴스에서 별도로 확인했다. 당시 Ubuntu 다운로드는 current 경로를 사용했으므로 현재 같은 URL에서 동일한 바이트가 내려온다고 가정하지 않는다. 재현이 필요하면 이미지의 정확한 버전과 체크섬을 보존한다.

## 13. Neutron 네트워크 구성 전 확인

![1-node 호스트의 ens32 관리/API, ens33 외부망, br-ex·br-int·br-tun 및 Patch Port 역할을 요약한다. 구체적인 패킷 경로는 검증하지 않았다.](../../images/kt-cloud-bootcamp-20260612/one-node-ovs-structure.svg)

Neutron(뉴트론)은 OpenStack의 네트워크 서비스다. Network, Subnet, Port, Router 등의 자원을 API로 관리한다.

| 자원 | 역할 |
| --- | --- |
| Network | 논리적인 네트워크 연결 영역 |
| Subnet | 주소 범위·게이트웨이·IP 할당 설정 |
| Port | VM 또는 라우터 등의 네트워크 접속점 |
| Router | 서로 다른 IP 네트워크 사이의 L3 전달 |
| Security Group | 포트에 적용하는 트래픽 허용 규칙 |

L3(Layer 3, 네트워크 계층)는 IP 주소를 기준으로 네트워크 사이의 패킷을 전달하는 계층이다. 실제 패킷 전달은 배포한 Neutron 에이전트와 네트워크 백엔드가 수행한다.

당시 호스트에서 네트워크 인터페이스와 Open vSwitch 상태를 먼저 확인했다. OVS(Open vSwitch, 오픈 브이스위치)는 가상 스위칭을 제공하는 소프트웨어다.

```bash {class="copy-code"}
ip a
sudo ovs-vsctl show
```

| 관찰한 구성 | 역할 |
| --- | --- |
| ens32 | 관리 및 API 접근 |
| ens33 | 외부망에 연결한 인터페이스 |
| br-ex | 외부망과 연결되는 OVS Bridge |
| br-int | 내부 포트를 통합하는 OVS Bridge |
| br-tun | 터널 네트워크용 Bridge |
| Patch Port | OVS Bridge 사이의 가상 연결 |

이것은 당시 1-node OVS 환경에서 확인한 구성이다. OVN(Open Virtual Network), 다른 에이전트 또는 다중 노드 배포의 구성과 그대로 동일하다고 보지 않는다.

## 14. Provider Network와 External Network

관리자가 물리 네트워크에 매핑하여 제공하는 네트워크를 **Provider Network**라고 한다.

**External Network**는 라우터 외부 게이트웨이 및 Floating IP와 같은 외부 연결 용도로 표시된 Neutron 네트워크다. 물리망 매핑과 외부망 지정은 서로 다른 속성이다.

이번에는 `flat` 방식의 Provider Network를 만들고 외부망으로 지정했다. **Flat**은 해당 물리 네트워크에서 VLAN 태그를 구분하는 방식 대신 태그 없는 연결을 이용한다.

당시에는 서비스 프로젝트의 ID를 확인한 뒤 소유 프로젝트를 지정했다. 아래는 실제 식별자 대신 조회 결과를 사용하도록 바꾼 복습용 예시다. 관리 권한이 필요하며 이미 동일한 네트워크가 있는 환경에서는 생성하지 않는다.

```bash
PROJECT_ID=$(openstack project show service -f value -c id)
openstack network create \
  --project "$PROJECT_ID" \
  --share \
  --provider-network-type flat \
  --provider-physical-network physnet1 \
  --external sharednet1
```

| 옵션 | 의미 |
| --- | --- |
| --project | 소유 프로젝트 지정 |
| --share | 다른 프로젝트의 네트워크 사용 허용 |
| --provider-network-type flat | 태그 없는 Provider Network |
| --provider-physical-network | 배포의 물리 네트워크 매핑 이름 |
| --external | 외부 게이트웨이·Floating IP 용도 지정 |

`physnet1`은 실습의 논리 물리망 이름이다. 이 이름은 Neutron 설정의 Bridge Mapping과 일치해야 한다. 임의 환경에서 같은 이름을 입력한다고 외부 연결이 자동 구성되지 않는다.

## 15. 외부 서브넷과 주소 할당 범위

네트워크를 생성한 뒤 해당 외부망에 Subnet을 만들었다. Subnet은 주소 범위 및 게이트웨이·IP 할당 관련 설정을 가진다.

아래 예시 주소는 실제 실습 주소 대신 문서용 대역을 사용했다. 외부망은 192.0.2.0/24, 웹망은 198.51.100.0/24, DB망은 203.0.113.0/24로 각각 치환했다. 주소 끝부분과 할당 범위의 관계만 보존했으며 실제 연결용 명령이 아니다.

| 항목 | 문서용 예시 | 의미 |
| --- | --- | --- |
| 외부 네트워크 | sharednet1 | 외부 연결 영역 |
| 서브넷 이름 | subnet1 | 외부망 주소 설정 |
| CIDR | 192.0.2.0/24 | 전체 주소 범위 |
| Gateway | 192.0.2.2 | 외부망 게이트웨이 |
| Allocation Pool | 192.0.2.111~192.0.2.199 | 할당 가능한 IP 범위 |

CIDR(Classless Inter-Domain Routing, 사이더)은 IP 주소와 접두사 길이로 네트워크 범위를 표현하는 방식이다. Allocation Pool은 IPAM(IP Address Management, IP 주소 관리)이 자원에 할당할 수 있는 범위다. 외부망에서 Router Gateway와 Floating IP 등에도 주소가 할당될 수 있으므로 단순히 VM용 DHCP 범위와 같다고 보지 않는다.

```bash
# 설명용 명령: 실제 망의 승인된 CIDR/게이트웨이/풀로 대체
openstack subnet create subnet1 \
  --network sharednet1 --project "$PROJECT_ID" \
  --subnet-range 192.0.2.0/24 \
  --allocation-pool start=192.0.2.111,end=192.0.2.199 \
  --gateway 192.0.2.2
```

원본 실습에는 DNS 서버 설정도 포함되어 있었다. DNS(Domain Name System, 도메인 이름 시스템)는 이름을 IP 주소 등으로 해석한다. 운영에서는 정책에 맞는 DNS와 실제 물리망의 사용 가능 주소를 확인하고, 기존 DHCP 및 다른 장비의 주소 범위와 충돌하지 않도록 설계한다.

## 16. Router, SNAT와 내부 네트워크

Horizon 프로젝트 메뉴에서 R1 Router를 생성하고 외부 네트워크로 sharednet1을 선택했다. 외부 게이트웨이와 SNAT 활성화 상태를 확인했다.

SNAT(Source Network Address Translation, 출발지 주소 변환)는 패킷의 출발지 IP를 변환하는 방식이다. 일반적인 IPv4 자체 서비스 네트워크에서 Floating IP가 없는 내부 인스턴스가 외부로 나갈 때 라우터 외부 IP를 이용할 수 있다.

이어서 webnet과 dbnet을 생성했다. dbnet은 강사가 제시한 주소·할당 범위 조건에 맞추는 퀴즈였다.

| 항목 | webnet 예시 | dbnet 예시 |
| --- | --- | --- |
| 서브넷 | webnet_subnet1 | dbnet_subnet1 |
| CIDR | 198.51.100.0/24 | 203.0.113.0/24 |
| Gateway | 198.51.100.1 | 203.0.113.1 |
| IP 할당 범위 | .101~.199 | .201~.249 |
| DHCP | 사용 | 사용 |

DHCP(Dynamic Host Configuration Protocol, 동적 호스트 설정 프로토콜)는 호스트에 IP 주소와 게이트웨이 등의 네트워크 설정을 제공한다. 이번 내부망은 공유 네트워크로 만들지 않고 프로젝트 인스턴스를 연결하는 용도로 사용했다.

## 17. Router 인터페이스 연결과 검증

![R1은 sharednet1 외부 게이트웨이와 webnet 및 dbnet 서브넷 인터페이스를 연결한다. 주소는 문서용 예시이며 모든 통신 허용을 의미하지 않는다.](../../images/kt-cloud-bootcamp-20260612/r1-network-topology.svg)

처음 내부망을 생성했을 때 Horizon 토폴로지에는 R1과 분리되어 표시되었다. 네트워크 생성만으로는 외부와 내부 네트워크 사이의 라우팅 경로가 완성되지 않는다.

R1에 webnet과 dbnet의 서브넷 인터페이스를 차례로 추가했다. 최종적으로 외부망과 두 내부망이 하나의 Router에 연결되었다.

| R1 연결 대상 | 문서용 예시 주소 | 용도 |
| --- | --- | --- |
| sharednet1 | 192.0.2.182 | 외부 게이트웨이 인터페이스 |
| webnet | 198.51.100.1 | 웹망의 기본 게이트웨이 |
| dbnet | 203.0.113.1 | DB망의 기본 게이트웨이 |

라우터를 통해 경로가 형성되더라도 Security Group과 운영체제 방화벽 정책이 트래픽을 차단할 수 있다. 두 내부 네트워크가 서로 연결되었다는 사실과 두 영역 간 모든 통신이 허용된다는 사실을 구분한다.

복습 시 프로젝트 권한에 맞게 다음 읽기 전용 명령을 사용한다.

```bash {class="copy-code"}
openstack network list
openstack subnet list
openstack router list
openstack router show R1
openstack port list --router R1
```

일반 사용자로 Horizon 토폴로지를 확인할 때 일부 연결이 빨간색으로 표시되었다. 권한에 따른 표시 차이가 가능한 상황이었지만 화면 색상만으로 실제 장애나 정상 상태를 확정하지 않는다. Router 인터페이스, 포트 상태, Security Group 및 실제 통신 결과로 판별한다.

## 18. Fixed IP와 Floating IP

![IPv4 개념도: Floating IP 연결 시 외부에서 들어오는 목적지 주소는 Fixed IP로 DNAT되고 외부 송신 시 출발지 주소는 Floating IP로 SNAT될 수 있다. Floating IP가 없으면 Router 외부 IP를 사용하는 SNAT가 일반적이다. 실습 외부망은 인터넷 전체 공개가 아니다.](../../images/kt-cloud-bootcamp-20260612/fixed-floating-ip-nat.svg)

Fixed IP(픽스트 IP)는 Neutron Port에 할당된 네트워크 내부 주소다. Floating IP(플로팅 IP)는 외부 네트워크에서 확보하여 연결 대상 포트의 Fixed IP와 매핑할 수 있는 주소다.

| 구분 | Fixed IP | Floating IP |
| --- | --- | --- |
| 주소 위치 | 연결된 서브넷 | 외부 네트워크 |
| 할당 방식 | 포트에 할당 | 별도 생성·연결 |
| 주요 역할 | 인스턴스의 네트워크 접속 | 외부 접근 주소 |
| 제거 시 고려 | 포트 수명과 연계 | 연결 해제와 주소 반환 구분 |

Floating IP가 반드시 공인 인터넷 주소라는 뜻은 아니다. 이날 외부망은 교육용 네트워크였고 외부 PC는 그 네트워크에 접근할 수 있었다. 인터넷 전체에서의 접근성을 확인한 것이 아니다.

일반적인 IPv4 Floating IP의 인바운드 연결에서는 DNAT(Destination NAT, 목적지 주소 변환)로 외부 목적지 주소를 내부 주소로 매핑한다. 반환 트래픽 및 해당 Floating IP를 가진 VM의 외부 송신에는 대응하는 주소 변환이 적용될 수 있다. 실제 구현은 라우터 및 네트워크 백엔드에 따라 달라진다.

## 19. Security Group과 접근 범위

Security Group(시큐리티 그룹)은 Neutron 포트에 적용하는 가상 방화벽 규칙 집합이다. 인스턴스의 외부 접속을 확인하기 위해 permit_web_ssh_icmp 그룹을 생성했다.

| 방향 | 프로토콜 | 포트 | 당시 교육용 허용 범위 |
| --- | --- | --- | --- |
| Egress | IPv4 전체 | 전체 | 전체 |
| Egress | IPv6 전체 | 전체 | 전체 |
| Ingress | ICMP | 해당 없음 | 모든 IPv4 출발지 |
| Ingress | TCP | 22 | 모든 IPv4 출발지 |
| Ingress | TCP | 80 | 모든 IPv4 출발지 |
| Ingress | TCP | 443 | 모든 IPv4 출발지 |

ICMP(Internet Control Message Protocol, 인터넷 제어 메시지 프로토콜)는 ping 등 네트워크 진단에 쓰인다. TCP(Transmission Control Protocol, 전송 제어 프로토콜)는 연결 기반 전송 프로토콜이며 SSH와 HTTP/HTTPS 등의 통신에 사용된다.

> [!WARNING]
> 당시에는 격리된 교육용 환경에서 접속 실습을 위해 넓은 출발지 범위를 허용했다. 운영에서는 SSH를 승인된 관리망·VPN·Bastion(접근 중계 서버) 등 필요한 출발지로 한정한다. 보안그룹 규칙을 열었다는 사실만으로 애플리케이션이 설치되어 있거나 Listener가 실행 중이라고 판단하지 않는다.

Security Group은 일반적으로 상태 기반 규칙으로 동작하지만 배포 설정에 따라 예외가 있다. 또한 Guest OS의 방화벽과 애플리케이션 설정은 별도로 존재한다.

## 20. Key Pair와 cloud-init의 SSH 키 주입

Key Pair(키 페어)는 공개키와 개인키의 쌍이다. Horizon에서 SSH 키 유형을 선택해 키페어를 생성하고 개인키 파일을 받았다. 실제 키의 이름과 내용, 저장 위치는 공개하지 않는다.

| 구성 요소 | 역할 |
| --- | --- |
| OpenStack Key Pair | 공개키를 등록하고 생성할 인스턴스에 전달 |
| 개인키 파일 | 접속 클라이언트가 소유권을 증명 |
| authorized_keys | 서버 사용자에 허용된 공개키 목록 |
| cloud-init | 이미지 초기 부팅 시 메타데이터와 공개키 적용 가능 |

SSH(Secure Shell, 시큐어 셸)는 암호화된 원격 접속 프로토콜이다. 공개키 인증에서는 개인키 자체를 서버에 전송하여 비교하는 것이 아니라 클라이언트가 서명으로 키의 소유를 증명하고 서버가 등록된 공개키로 검증한다.

> [!WARNING]
> 생성한 개인키는 안전하게 보관하고 Git·채팅·공용 폴더에 올리지 않는다. OpenStack에서 다시 내려받을 수 있다고 가정하지 않는다. 접속 전 이미지의 기본 계정과 SSH 서버의 호스트 키도 확인한다.

보안그룹은 패킷이 접근할 수 있는지를 제어하고 키페어는 SSH 사용자 인증에 필요한 정보를 제공한다. 하나가 정상이라고 다른 하나도 정상인 것은 아니다.

## 21. 첫 번째 인스턴스 생성

Horizon의 인스턴스 시작 메뉴에서 ubuntu1을 생성했다. 사용한 구성은 다음과 같다.

| 설정 | 값 |
| --- | --- |
| 인스턴스 | ubuntu1 |
| Image | ubuntu2404 |
| Flavor | t2.small |
| Network | webnet |
| Security Group | permit_web_ssh_icmp |
| Key Pair | 앞서 생성한 SSH 키페어 |
| 추가 볼륨 | 없음 |

생성 결과에서 Active 및 Running 상태와 webnet의 Fixed IP를 확인했다. 이는 Nova가 인스턴스를 실행 상태로 표시한 결과다. Guest OS 초기화가 끝났는지, 네트워크와 SSH가 동작하는지는 별도 확인이 필요하다.

Horizon에서 Floating IP를 sharednet1에서 할당하고 ubuntu1에 연결했다. MobaXterm에서 Ubuntu 기본 사용자와 앞서 받은 개인키로 접속했다.

```text
Welcome to Ubuntu 24.04.4 LTS
ubuntu@ubuntu1:~$
```

> [!RESULT]
> 첫 번째 VM에서 SSH 로그인 프롬프트를 확인했다. 인스턴스 내부의 ens3 IPv4 주소도 확인하여 Neutron에서 표시한 Fixed IP와 대응하는 것을 확인했다.

## 22. 두 번째 인스턴스에서 발생한 SSH 인증 오류

다음은 동일한 구성으로 ubuntu2를 생성하는 퀴즈였다. 첫 생성 후 인스턴스는 Active/Running 상태였고 Floating IP를 연결했다. OpenStack VM에서 해당 주소로 ping을 보내 응답을 확인했으나 SSH 인증은 실패했다.

```text
Permission denied (publickey).
```

| 확인 항목 | 관찰 결과 | 해석 |
| --- | --- | --- |
| Nova 상태 | Active/Running | 실행 상태 표시 |
| ICMP | 응답 있음 | 시험한 ICMP 경로 응답 확인 |
| SSH | publickey 오류 | SSH 인증 단계에서 거부 |
| 원인 | 미확정 | 사용자·키 선택·주입·서버 정책 등 점검 필요 |

이 오류는 SSH 서버의 응답을 받아 공개키 인증 단계까지 도달했다는 단서다. 단순 라우팅 단절과 구분할 수 있지만 최초 클라이언트가 제시한 키, 서버에 등록된 키 및 계정 설정을 대조하지 않고 정확한 원인을 확정하지 않는다.

## 23. cloud-init 로그로 원인 범위 좁히기

Horizon의 인스턴스 콘솔 로그에서 cloud-init 실행 결과를 확인했다. 원본에 남은 핵심 문구를 정리하면 다음과 같다. 실제 공개키나 지문은 제외한다.

```text
Authorized keys from /home/ubuntu/.ssh/authorized_keys for user ubuntu
Generated-by-Nova
cloud-init finished
```

로그는 ubuntu 사용자의 authorized_keys와 Nova에서 전달된 키에 관한 초기화 정보가 기록되었다는 근거다. 하지만 클라이언트가 실제로 같은 키를 제시했는지, 파일 소유권·권한 및 sshd 정책이 모두 올바른지는 별도로 확인해야 한다.

복습용 점검 순서는 다음과 같다. 실제 운영 환경에서 재현할 때의 읽기 중심 예시이며 당시 모두 실행한 명령은 아니다.

| 확인 위치 | 점검 내용 |
| --- | --- |
| 클라이언트 | 올바른 Floating IP, 사용자, IdentityFile, ssh-agent |
| Horizon/Nova | 선택한 Key Pair, 콘솔 로그 |
| Guest OS | authorized_keys의 지문, 파일 권한과 소유권 |
| SSH 서버 | sshd 로그와 인증 정책 |

클라이언트에서 명시적으로 키를 선택하고 상세 인증 로그를 확인하는 예시다. 실제 키 경로와 할당된 주소를 사용해야 한다.

```bash
ssh -v -o IdentitiesOnly=yes -i /path/to/private-key ubuntu@192.0.2.180
```

IdentitiesOnly는 설정하거나 명시한 인증 ID만 사용하도록 제한하는 옵션이다. 디버그 로그에 환경 정보가 들어갈 수 있으므로 공유하기 전에 검토한다. 호스트 키 검증을 끄거나 비밀번호 인증을 무조건 활성화하는 방식으로 문제를 우회하지 않는다.

## 24. 오류별 판단 기준과 재생성 결과

![ubuntu2 최초 생성 후 Active/Running 및 ping 응답을 확인했지만 SSH 공개키 인증이 실패했다. cloud-init 로그는 키 초기화 정보이며 동일 키 사용 증거가 아니다. 재생성 후 새로운 주소로 SSH에 성공했지만 최초 장애 근본 원인은 미확정이다.](../../images/kt-cloud-bootcamp-20260612/ssh-publickey-recreation.svg)

실습 시간상 기존 ubuntu2를 삭제하고 동일한 이름으로 다시 생성했다. 재생성한 VM에는 이전과 다른 Fixed IP와 Floating IP가 할당되었다. 이후 MobaXterm에서 ubuntu 계정으로 SSH 접속에 성공했다.

| 인스턴스 | 문서용 Fixed IP | 문서용 Floating IP | 결과 |
| --- | --- | --- | --- |
| ubuntu1 | 198.51.100.150 | 192.0.2.179 | SSH 성공 |
| ubuntu2 최초 | 198.51.100.107 | 192.0.2.184 | ping 성공, SSH 인증 실패 |
| ubuntu2 재생성 | 198.51.100.157 | 192.0.2.180 | SSH 성공 |

Windows PC에서도 최종 두 인스턴스의 Floating IP로 ping을 보냈고 원본 기록에는 손실 0%가 남아 있다.

> [!TROUBLESHOOT]
> 재생성 후 정상 접속을 확인했지만 최초 인스턴스의 인증 실패가 특정 개인키 선택 오류 때문인지, 다른 설정 때문인지는 확정하지 못했다. 재생성으로 정상 상태를 확보한 것과 근본 원인을 해결한 것은 구분한다.

| SSH 증상 | 우선 확인할 항목 |
| --- | --- |
| Connection timed out | 경로, Router, Floating IP, Security Group, 방화벽 |
| Connection refused | 포트 Listener, 방화벽의 거부 응답, sshd 상태 |
| Permission denied (publickey) | 계정, 클라이언트 키, 서버 공개키, 권한과 인증 정책 |
| Host key verification failed | 대상 서버의 신원, 키 변경 사유, known_hosts |

이 표는 진단 시작점을 좁히는 기준이지 각 메시지의 유일한 원인을 의미하지 않는다. ping 성공은 ICMP 응답 확인이고 TCP 22, TCP 80 및 애플리케이션 동작까지 보장하지 않는다.

## 25. 오전 실습의 확인 범위와 정리

오전에는 인증된 CLI로 서비스와 Flavor를 조회하고 Glance 이미지를 등록했다. 외부망과 두 내부망을 구성하고 Router를 연결한 뒤 두 Ubuntu 인스턴스를 생성하여 최종 외부 ping과 SSH 접속을 확인했다.

| 학습·실습 항목 | 확인 범위 |
| --- | --- |
| 설치 완료 VM | 강사 제공 환경 사용, 서비스 컨테이너 목록 확인 |
| CLI | 인증 설정 적용 후 서비스 목록 조회 |
| 사용자 및 권한 | member 계정의 관리자 메뉴 비표시 |
| Flavor 및 Glance | 사양 조회와 이미지 Active 상태 확인 |
| Neutron | 외부망·내부망·Router 연결 |
| 인스턴스 | ubuntu1 및 재생성한 ubuntu2 실행 |
| 외부 접속 | 최종 두 VM의 SSH·ping 확인 |
| 최초 ubuntu2 인증 실패 | 재생성으로 정상 접속, 근본 원인 미확정 |
| nginx 웹 접속 | 이후 예정된 시험으로 기록, 성공 증거 없음 |

nginx를 설치한 뒤 HTTP 접속을 확인한다는 계획도 있었으나 오전 기록에는 실제 설치·브라우저 접속 완료 증거가 없다.

오후 실습을 준비하며 인스턴스 정리 방향도 학습했다. Floating IP 연결 해제, 주소 반환, 인스턴스 삭제는 서로 다른 작업이다. 삭제 전 데이터 및 연결된 볼륨을 확인해야 하며 실제 정리 완료 여부는 이 기록에서 확정하지 않는다.


## 26. IaaS에서 DBaaS로 학습 범위 확장

오후에는 오전에 사용한 인증·컴퓨팅·네트워크에 스토리지와 관리형 데이터베이스를 더해 OpenStack 서비스를 조합하는 방법을 학습했다. 먼저 Trove를 위한 환경을 준비하고, Cinder 볼륨을 이용한 부팅과 추가 볼륨 연결을 실습한 다음 Trove 데이터베이스 인스턴스 생성에 도전했다.

Trove(트로브)는 OpenStack의 DBaaS(Database as a Service, 서비스형 데이터베이스) 구성 요소다. 사용자가 데이터베이스 서버의 설치 절차를 매번 직접 수행하는 대신, API 또는 대시보드로 필요한 데이터베이스 인스턴스를 요청할 수 있게 한다.

| 운영 방식 | 인프라 준비 | 데이터베이스 운영 |
| --- | --- | --- |
| Bare Metal | 물리 서버와 OS를 직접 준비 | 엔진 설치·패치·백업·복구 직접 구성 |
| IaaS | 클라우드에서 VM·네트워크·디스크 생성 | VM 내부 DBMS 설치 및 관리 |
| DBaaS | 서비스가 DB용 자원 생성 흐름을 제공 | 지원하는 관리 기능을 이용하고 데이터·접근 정책 관리 |

DBMS(Database Management System, 데이터베이스 관리 시스템)는 데이터를 저장·조회하고 일관성·동시성 등을 관리하는 소프트웨어다. IaaS(Infrastructure as a Service, 서비스형 인프라)에서는 VM을 제공받더라도 VM 안의 DBMS 운영은 사용자 몫이다. DBaaS는 데이터베이스 제공과 수명주기 관리 일부를 서비스로 자동화한다.

강사는 Amazon RDS(Relational Database Service, 관계형 데이터베이스 서비스)를 예로 들어 DBaaS를 설명했다. Trove와 RDS는 사용자 경험과 목적이 유사한 부분이 있지만, 지원 엔진·기능·가용성·백업 및 운영 책임까지 동일하다고 볼 수 없다.

| 비교 기준 | Amazon RDS | OpenStack Trove |
| --- | --- | --- |
| 서비스 형태 | AWS의 관리형 관계형 DB | OpenStack DBaaS |
| DB 엔진과 버전 | Engine, Engine Version | Datastore, Datastore Version |
| 사용자 생성 대상 | DB Instance | Database Instance |
| 하부 자원 | AWS가 관리하는 서비스 인프라 | Nova·Glance·Cinder·Neutron 등과 연동 |
| 운영 책임 | 서비스 제공 범위에 따라 AWS와 사용자 분담 | OpenStack 운영자와 DB 사용자 간 분담 |

관리형이라는 표현이 데이터 백업 정책, 복원 시험, 계정 권한, 네트워크 접근 통제 및 애플리케이션 쿼리 튜닝의 책임까지 사라진다는 뜻은 아니다. 운영자가 직접 배포하는 OpenStack에서는 Trove의 제어 서비스와 메시징·컴퓨팅·스토리지의 안정성도 운영해야 한다.

## 27. Trove의 서비스 의존 관계

![Trove 개념도: API와 TaskManager가 Nova·Glance·Cinder·Neutron 등의 서비스에 의존하며 Guest Agent와 DB 준비는 실제 성공이 확인되지 않았다.](../../images/kt-cloud-bootcamp-20260612/trove-service-dependencies.svg)

Trove는 독립적으로 가상머신과 저장장치를 구현하는 서비스가 아니다. 기존 OpenStack 서비스의 API를 사용하여 DB 인스턴스에 필요한 자원을 조합한다.

| 서비스 | DBaaS 구성에서의 역할 |
| --- | --- |
| Keystone | 사용자와 서비스 인증 |
| Trove API | 데이터베이스 자원 요청 접수 |
| Trove TaskManager | 생성·삭제 등 비동기 작업 조정 |
| Nova | DB용 Guest VM의 생성 및 배치 |
| Glance | Guest Image 관리 |
| Cinder | 설정에 따른 DB 데이터 볼륨 제공 |
| Neutron | 관리 및 데이터 통신에 필요한 네트워크 |
| Guest Agent | Guest VM 내부의 DB 구성과 상태 처리 |
| Trove Conductor | Guest Agent의 상태 등 제어 계층 처리 |
| RabbitMQ | 배포 구성에 따른 서비스 간 메시지 전달 |

Guest(게스트)는 가상화 환경에서 실행되는 VM을 의미하고 Agent(에이전트)는 특정 작업을 대신 수행하는 프로세스를 의미한다. TaskManager는 DB 인스턴스 생성 작업을 관리하며 Guest Agent는 VM 내부에서 데이터베이스에 필요한 작업을 처리한다.

DB 생성 요청에서 API 응답, 하부 자원 준비, VM 부팅, Guest Agent 동작, DB 초기화와 접속 가능 상태까지 여러 단계가 있다. 아래 흐름은 의존 관계를 이해하기 위한 개념 예시이며 모든 릴리스에서 자원 생성 순서가 동일하거나 각 단계가 직렬이라는 뜻은 아니다.

```text
DB 인스턴스 생성 요청
  -> Trove API / TaskManager
  -> Nova 서버 생성 및 하부 자원 준비
     Glance Image / Cinder Volume / Neutron Network
  -> Guest VM 부팅과 Guest Agent 초기화
  -> DB 구성 및 상태 확인
  -> 사용자 접속
```

> [!NOTE]
> Trove에서 생성 상태가 오류로 표시될 때 Trove만 조사하면 하부 서비스에서 발생한 실패를 놓칠 수 있다. 이 날도 DB 메뉴와 버전 등록 자체는 정상적으로 확인했지만 이후 Nova 요청 처리 단계에서 문제가 발생했다.

## 28. Guest Image와 클라이언트 준비

일반 Ubuntu Cloud Image에는 운영체제를 부팅하기 위한 기본 구성이 들어 있다. Trove Guest Image(게스트 이미지)는 여기에 Trove의 Guest Agent 및 지원 데이터베이스를 준비하기 위한 구성이 필요하다. DB 엔진의 실제 설치·컨테이너 사용 방식은 Trove 릴리스와 이미지 제작 방식에 따라 달라진다.

| 구분 | 일반 Cloud Image | Trove Guest Image |
| --- | --- | --- |
| 목적 | 일반 서버 부팅 | DBaaS 인스턴스 준비 |
| 예시 | ubuntu2404 | trove-guest-ubuntu |
| 필요한 추가 구성 | 사용 목적에 맞게 사용자 설정 | Guest Agent, 관리 통신, DB 준비 구성 |
| 주의점 | OS·아키텍처·부팅 호환성 | Trove 서버·Agent·DB 버전 및 통신 호환성 |

당시 원본에서는 Ubuntu 22.04 Jammy 계열의 Trove 테스트용 Guest Image를 내려받았다. 오전의 Ubuntu 24.04 일반 이미지와 다른 파일이다.

```bash
wget https://tarballs.opendev.org/openstack/trove/images/trove-master-guest-ubuntu-jammy.qcow2
```

위 주소와 파일명은 수업 당시 기록이다. master 경로는 내용이 바뀔 수 있으며, 현재 다운로드 가능 여부나 당시 파일의 정확한 체크섬은 이번 복습에서 확인하지 않았다. 운영에 사용할 이미지는 배포 릴리스와 맞는 빌드 및 체크섬·출처·지원 엔진을 검증해야 한다.

Trove 명령을 사용하기 위해 Python 가상환경에서 python-troveclient를 설치했다. 이 패키지는 OpenStackClient에서 데이터베이스 및 Datastore 관련 명령을 사용할 수 있게 하는 플러그인을 제공한다.

```bash
# 당시 교육 환경의 가상환경에서 실행
pip install python-troveclient
```

운영 환경에서는 시스템 Python에 임의로 설치하거나 기존 클라이언트를 무계획으로 업그레이드하지 않는다. 해당 OpenStack 릴리스에 맞는 제약 파일과 플러그인 버전을 확인한다.

## 29. Trove Guest Image 등록

다운로드한 이미지를 Glance에 등록했다. 일반 이미지와 같은 qcow2/bare 조합을 사용하고 trove 및 mariadb 태그를 지정했다.

```bash
openstack image create trove-guest-ubuntu \
  --file trove-master-guest-ubuntu-jammy.qcow2 \
  --disk-format qcow2 \
  --container-format bare \
  --public --tag trove --tag mariadb
```

| 옵션 | 의미 |
| --- | --- |
| --file | 등록할 Guest Image 파일 |
| --disk-format qcow2 | 이미지의 디스크 형식 |
| --container-format bare | 별도 패키징을 하지 않은 형식 |
| --public | 이미지의 공용 가시성 |
| --tag trove | Trove 관련 이미지 분류 |
| --tag mariadb | MariaDB 관련 이미지 분류 |

Tag는 이미지에 부여하는 분류용 메타데이터다. 이미지에 mariadb 태그가 있다고 실제 MariaDB 엔진의 설치와 실행 가능성이 검증된 것은 아니다. Datastore Version 설정과 해당 릴리스의 이미지 선택 정책을 함께 확인해야 한다.

> [!WARNING]
> 공용 이미지 등록은 당시 교육 환경의 설정이다. 운영용 이미지에 기존 사용자 데이터나 내부 접속 정보가 포함되어 있지 않은지 확인하고, 필요한 프로젝트만 접근할 수 있도록 가시성과 공유 범위를 결정한다.

## 30. Kolla-Ansible에서 Trove 활성화

Trove 서비스를 배포 대상으로 포함하기 위해 /etc/kolla/globals.yml의 관련 설정을 변경했다. 아래는 수업 당시 기록에 남은 항목만 발췌한 것이다.

```yaml
enable_trove: true
trove_guest_image_name: "trove-guest-ubuntu"
```

관련 Horizon 설정도 수업에서 확인했다.

```yaml
enable_horizon_trove: "{{ enable_trove | bool }}"
```

| 설정 | 당시 학습 내용 |
| --- | --- |
| enable_trove | Trove 서비스 배포 활성화 |
| trove_guest_image_name | Guest Image 이름 관련 설정 |
| enable_horizon_trove | Horizon의 Trove 기능 활성화 관련 설정 |

이 설정은 당시 구성 기록이며 정확한 변수 지원 여부와 우선순위는 사용한 Kolla-Ansible 릴리스의 defaults, role 및 템플릿에서 확인해야 한다. 특히 Datastore Version에 등록된 이미지 선택 정보와 배포 도구의 Guest Image 관련 변수를 같은 기능으로 단정하지 않는다.

설정 적용 과정에서 OVS 재구성을 시도하고 성공하면 deploy를 실행하며 실패하면 반복하는 스크립트를 사용했다. 반복 제한이 없는 스크립트를 그대로 복습용 실행 코드로 싣지 않았다. 실제 운영에서는 변경 전 설정 백업, 대상 인벤토리 및 영향 범위 확인, prechecks, 제한된 재시도, 중단 조건과 복구 절차가 필요하다.

이후 Trove 컨테이너의 프로세스와 Horizon 데이터베이스 메뉴, Datastore 명령 사용 및 등록 결과가 기록되었다. 이 결과는 기능이 사용 가능한 범위까지 활성화된 근거다. 모든 서비스의 통합 정상화와 DB 생성 성공은 별도 확인 사항이다.

## 31. Cinder와 블록 스토리지

Cinder(신더)는 OpenStack의 Block Storage(블록 스토리지) 서비스다. VM에 디스크처럼 연결할 수 있는 볼륨을 제공한다. 블록 장치는 일정 크기의 블록 단위로 데이터에 접근하며 파일시스템을 구성하거나 애플리케이션이 블록 장치를 직접 사용할 수 있다.

| 저장소 유형 | 접근 방식 | OpenStack 서비스 예 |
| --- | --- | --- |
| Block Storage | 디스크·블록 장치 | Cinder |
| File Storage | 공유 파일 및 디렉터리 | Manila |
| Object Storage | API를 통한 객체 및 메타데이터 | Swift |

Manila와 Swift는 서비스 역할을 비교한 것이며 이날 두 서비스를 실제 배포하거나 사용한 것은 아니다.

오전에는 일반 이미지로 VM을 만들었다. 오후에는 Glance 이미지를 기반으로 Cinder 볼륨을 만들고 이를 VM의 루트 디스크로 사용했다. 별도의 빈 볼륨도 연결해 운영체제에서 추가 디스크로 나타나는지 확인했다.

Cinder 볼륨을 컴퓨팅 리소스와 별개로 관리할 수 있다는 점은 데이터 보존과 운영에 유용하다. 그러나 물리 디스크 장애에 대한 내구성, 다중 노드 재연결 가능 여부, 암호화, 스냅샷과 백업은 스토리지 백엔드와 정책에 따라 다르다.

## 32. 이미지 기반 부팅 볼륨 만들기

Horizon의 프로젝트 볼륨 메뉴에서 ubuntu2404 이미지를 소스로 선택하여 ubuntu3이라는 이름의 Cinder 볼륨을 생성했다.

| 입력 항목 | 당시 설정 |
| --- | --- |
| 볼륨 이름 | ubuntu3 |
| 소스 | 이미지 ubuntu2404 |
| 볼륨 유형 | __DEFAULT__ |
| 크기 | 10 GiB |
| 가용 구역 | nova |

가용 구역(Availability Zone)은 사용자가 자원 배치 영역을 선택할 수 있게 하는 논리적인 구분이다. Nova와 Cinder에서 같은 이름의 영역이 표시되더라도 물리 구성이나 실패 도메인이 동일하다는 뜻은 아니다.

생성 결과에서 Available, Bootable Yes, 연결 대상 없음 및 암호화 No를 확인했다. __DEFAULT__ 유형의 이름만으로 실제 저장소의 내구성·성능·암호화 설정을 일반화할 수는 없다.

> [!RESULT]
> ubuntu2404 이미지 기반의 10 GiB 부팅 가능 볼륨이 생성되었다. 이 단계에서 ubuntu3은 Cinder 볼륨이며 아직 실행 중인 Nova 인스턴스가 아니다.

볼륨과 인스턴스의 이름을 동일하게 사용하더라도 각각 다른 서비스에서 관리하는 자원이다. 운영 작업에서는 이름뿐 아니라 자원 종류와 ID를 확인해야 한다.

## 33. Boot from Volume과 삭제 정책

다음으로 Horizon의 인스턴스 생성 화면에서 소스 유형을 볼륨으로 선택하고 앞서 생성한 ubuntu3 볼륨을 지정했다.

| 설정 | 당시 값 |
| --- | --- |
| 인스턴스 이름 | ubuntu3 |
| 부팅 소스 | Cinder 볼륨 ubuntu3 |
| Flavor | t2.small |
| Network | webnet |
| Security Group | 오전에 생성한 그룹 |
| Key Pair | 오전에 생성한 키페어 |
| 인스턴스 삭제 시 볼륨 삭제 | 예 |

Boot from Volume(볼륨 부팅)은 Cinder 볼륨을 인스턴스의 부팅 장치로 이용하는 방식이다. 이번 실습에서 t2.small의 Flavor Disk 값은 20 GiB였지만, 선택한 부팅 볼륨은 10 GiB였다. 볼륨 부팅에서는 Flavor의 Disk 값이 해당 기존 볼륨의 용량을 그대로 결정하는 것으로 해석하면 안 된다.

> [!WARNING]
> 당시에는 인스턴스 삭제 시 볼륨도 삭제하는 옵션을 선택했다. 운영에서 루트 볼륨을 보존해야 한다면 Delete on Termination 정책을 확인한다. 컴퓨팅과 스토리지를 분리한 구조라도 삭제 정책을 잘못 선택하면 필요한 데이터까지 제거될 수 있다.

인스턴스 생성 결과 Active/Running과 볼륨 연결 정보를 확인했다. Floating IP를 연결하고 SSH 접속에 성공했다.

## 34. 부팅 결과와 Image 표시 확인

![Cinder 볼륨 부팅 실습: ubuntu2404 이미지로 10 GiB 부팅 가능 볼륨을 만들고 ubuntu3을 부팅하여 SSH 및 외부 ping 3/3까지 확인했다.](../../images/kt-cloud-bootcamp-20260612/cinder-volume-boot.svg)

ubuntu3 인스턴스 내부에서 외부 도메인으로 ping을 실행했다. 당시 결과는 다음과 같다.

```bash {class="copy-code"}
ping www.google.com -c 3
```

```text
3 packets transmitted, 3 received, 0% packet loss
```

이 결과는 당시 해당 도메인에 대한 이름 해석과 ICMP 요청·응답 경로를 확인한 것이다. 모든 외부 서비스나 TCP 포트, DNS 서버의 장기적인 정상 동작까지 검증했다는 의미는 아니다.

Nova 인스턴스 목록에서는 Image 항목이 다음과 같이 표시되었다.

```text
N/A (booted from volume)
```

이 표시는 이미지가 사라진 오류가 아니라 인스턴스가 볼륨을 부팅 소스로 사용했다는 정보다. 원본 OS 데이터는 Glance 이미지로부터 준비한 볼륨에 들어 있다.

| 비교 항목 | 오전 ubuntu1/ubuntu2 | 오후 ubuntu3 |
| --- | --- | --- |
| 부팅 소스 | Glance Image | Cinder Volume |
| CLI Image 표시 | ubuntu2404 | N/A (booted from volume) |
| 루트 저장소 | 인스턴스 이미지 기반 디스크 | Cinder ubuntu3 |
| 관찰한 게스트 장치 | 별도 Cinder 루트 볼륨 아님 | /dev/vda |

게스트에서 보이는 장치명은 하이퍼바이저의 디스크 연결 방식과 OS에 따라 다를 수 있다. 특정 환경에서 /dev/vda로 보였다고 다른 환경에서도 동일한 장치명을 보장하지 않는다.

## 35. 게스트 내부의 디스크와 파티션 확인

SSH로 접속한 ubuntu3에서 추가 볼륨 연결 전에 디스크 장치와 마운트 상태를 확인했다.

```bash {class="copy-code"}
ls /dev/vd*
df -h
```

당시 기록에 나온 장치와 마운트 위치를 정리하면 다음과 같다.

| 장치 | 의미 또는 관찰한 마운트 위치 |
| --- | --- |
| /dev/vda | 루트 디스크 전체 |
| /dev/vda1 | / |
| /dev/vda14 | 파티션 존재 확인 |
| /dev/vda15 | /boot/efi |
| /dev/vda16 | /boot |

EFI(Extensible Firmware Interface, 확장 가능한 펌웨어 인터페이스)는 부팅 과정에서 사용하는 펌웨어 인터페이스 계열이다. /boot/efi는 EFI 시스템 파티션을 마운트하는 일반적인 경로 중 하나다.

디스크 자체와 파티션, 파일시스템, 마운트 위치는 서로 다른 개념이다. df는 마운트된 파일시스템의 용량을 보여주고, lsblk는 블록 장치 구조를 확인하는 데 적합하다.

## 36. 추가 데이터 볼륨 생성과 연결

Horizon에서 extra1이라는 1 GiB 빈 볼륨을 생성했다. 처음에는 부팅 불가능, Available, 연결 대상 없음으로 표시되었다. 실행 중인 ubuntu3에 연결한 뒤 볼륨 목록을 다시 확인했다.

| 볼륨 | 크기 | 연결 전 | 연결 후 |
| --- | ---: | --- | --- |
| ubuntu3 | 10 GiB | In-use | In-use, /dev/vda |
| extra1 | 1 GiB | Available | In-use, /dev/vdb |

다음 조회 명령으로 볼륨 상태와 연결 대상을 확인했다.

```bash {class="copy-code"}
openstack volume list
```

실제 목록에 extra1이 ubuntu3의 /dev/vdb에 연결되었다는 정보가 표시되었다. 이어서 인스턴스 내부에서도 장치를 다시 확인했다.

```bash {class="copy-code"}
ls /dev/vd*
```

```text
/dev/vda
/dev/vda1
/dev/vda14
/dev/vda15
/dev/vda16
/dev/vdb
```

> [!RESULT]
> Cinder와 Nova 쪽 볼륨 연결 정보뿐 아니라 Guest OS 내부에 새 블록 장치가 표시되는 것까지 확인했다. 추가 볼륨이 운영체제에 인식되었지만 아직 파일시스템 생성이나 파일 기록까지 성공했다는 의미는 아니다.

볼륨 연결 작업은 제어 계층의 상태와 Guest OS에서 보이는 실제 장치를 모두 확인해야 한다. 연결된 장치 이름이 예상과 다를 수도 있으므로 크기, 식별 정보 및 마운트 상태를 함께 대조한다.

## 37. 파티션·파일시스템·마운트의 관계

![extra1의 1 GiB 볼륨 연결 및 /dev/vdb 인식은 확인됐고, 파티션·파일시스템·마운트·파일 기록은 미실행 복습 절차다.](../../images/kt-cloud-bootcamp-20260612/cinder-extra-volume.svg)

강사는 빈 블록 장치를 실제 파일 저장소로 사용하려면 파티션을 만들고 파일시스템을 생성한 후 마운트하는 과정이 필요하다고 설명했다. 이 절은 당시 설명과 복습용 예시이며 실제 수행 결과가 아니다.

| 단계 | 사용 명령 예 | 역할 |
| --- | --- | --- |
| 장치 식별 | lsblk, blkid, findmnt | 대상 디스크와 기존 사용 상태 확인 |
| 파티셔닝 | fdisk | 디스크 안에 파티션 구성 |
| 파일시스템 생성 | mkfs.ext4 | ext4 파일시스템 생성 |
| 마운트 | mount | 파일시스템을 디렉터리 트리에 연결 |
| 확인 | lsblk, df -h, findmnt | 장치 및 마운트 결과 확인 |

파일시스템(File System)은 파일과 디렉터리의 이름·위치·권한 등을 관리하는 구조다. Mount(마운트)는 파일시스템을 운영체제의 디렉터리 트리에 연결하는 작업이다. 모든 블록 장치에 반드시 파티션을 만들어야 하는 것은 아니며 애플리케이션과 운영 정책에 따라 전체 장치나 다른 볼륨 관리 방식을 사용할 수 있다.

> [!WARNING]
> 아래 과정에서 fdisk의 파티션 테이블 쓰기와 mkfs는 기존 데이터를 손상시키거나 삭제할 수 있다. 새로 생성된 빈 볼륨이라는 사실을 자원 ID·장치 크기·기존 서명·마운트 여부까지 확인하기 전에는 실행하지 않는다. /dev/vdb라는 이름만 믿고 포맷하면 안 된다.

먼저 인스턴스 내부에서 읽기 전용으로 대상 장치를 확인하는 복습 예시다.

```bash {class="copy-code"}
lsblk -f
sudo blkid
findmnt
```

확인 결과에 따라 새 빈 디스크라는 전제가 충족되면 관리자가 파티션 구성, 포맷 및 마운트를 진행할 수 있다. 예를 들어 확인된 장치가 /dev/vdb이고 그 첫 번째 파티션이 /dev/vdb1인 경우의 설명용 흐름은 다음과 같다.

```bash
# 설명용 예시. 대상 확인 및 승인 전 실행 금지
sudo fdisk /dev/vdb
# 파티션 생성 및 저장 후 다시 장치 확인
lsblk -f
# 새 빈 파티션임이 확인된 경우에만 파일시스템 생성
sudo mkfs.ext4 /dev/vdb1
sudo mkdir -p /data
sudo mount /dev/vdb1 /data
findmnt /data
df -h /data
```

파일 쓰기 시험은 마운트가 실제로 완료되어 /data가 올바른 볼륨을 가리킬 때 진행한다. 그렇지 않으면 루트 파일시스템의 /data에 잘못 기록할 수 있다.

재부팅 후 자동 마운트를 유지하려면 일반적으로 파일시스템 UUID 등의 안정적인 식별자를 이용하여 /etc/fstab을 구성하고 재부팅 전 설정을 검증한다. 이날 실제 포맷·마운트·파일 쓰기 및 재부팅 후 영속성 시험은 확인하지 못했다.

## 38. 루트 볼륨과 데이터 볼륨의 수명주기

| 항목 | ubuntu3 루트 볼륨 | extra1 데이터 볼륨 |
| --- | --- | --- |
| 크기 | 10 GiB | 1 GiB |
| 생성 소스 | ubuntu2404 이미지 | 빈 볼륨 |
| Bootable | Yes | No |
| 게스트 장치 | /dev/vda | /dev/vdb |
| 역할 | 운영체제 부팅 | 별도 데이터 저장 공간 |
| 실제 확인 | 부팅 및 SSH·외부 ping | 연결 상태와 장치 인식 |
| 미확인 | 삭제 후 보존·복구 | 파일시스템·마운트·파일 저장 |

볼륨을 인스턴스와 분리하면 컴퓨팅 재구성과 데이터 저장소 운영을 독립적으로 설계할 수 있다. 그러나 인스턴스 삭제 시 볼륨 삭제 여부, 볼륨 유형 및 접근 모드에 따라 결과가 달라진다.

볼륨 연결 장애를 조사할 때는 Cinder 상태, Nova 인스턴스 및 Attachment(어태치먼트, 연결 정보), 가용 구역 정책, 백엔드 상태를 확인한다. 볼륨이 이미 다른 서버에서 사용 중인 경우에는 다중 연결 지원 여부와 데이터 일관성까지 고려해야 한다. 상태 표시만 강제로 변경하거나 연결된 볼륨을 바로 삭제하지 않는다.

## 39. Datastore와 Datastore Version

Cinder 실습 이후 Trove를 이용하여 DB 인스턴스 생성을 준비했다. Datastore(데이터스토어)는 Trove가 제공할 데이터베이스 엔진의 유형을 표현하는 관리 자원이다. Datastore Version은 엔진의 구체적인 버전과 이미지 선택·관리 설정을 연결하는 자원이다.

| 개념 | 당시 예시 | 의미 |
| --- | --- | --- |
| Datastore | mariadb | 데이터베이스 종류 |
| Datastore Version | mariadb-10.4 | 제공할 버전의 관리 항목 |
| Version Number | 10.4 | 엔진 버전 표기 |
| Manager | mariadb | Guest Agent 측 엔진 관리 유형 |
| Guest Image | trove-guest-ubuntu | DB용 VM 준비 이미지 |

수업에서 등록한 MariaDB 10.4는 당시 실습 기록이다. 관리 자원이 등록된다는 사실과 해당 엔진이 실제 Guest Image 및 Trove 릴리스에서 정상적으로 설치·지원되는지는 별도로 검증한다. 운영에서는 DB 엔진의 지원 수명과 보안 업데이트 및 호환성을 확인해야 한다.

먼저 Glance에 등록한 Guest Image ID를 조회하고 변수에 저장했다. 실제 자원 ID는 공개하지 않는다.

```bash
IMAGE_ID=$(openstack image show trove-guest-ubuntu -f value -c id)
```

-f value는 값 중심으로 결과를 출력하고 -c id는 id 필드를 선택한다. 동일 이름의 이미지가 중복되거나 조회가 실패하면 등록 명령을 진행하지 않고 먼저 대상이 유일한지 확인한다.

## 40. Datastore Version 등록 결과

![Trove 준비 및 Datastore 등록 흐름: Guest Image 등록, 설정 반영, Datastore Version 조회와 Horizon 선택지 표시까지 확인했으며 DB 생성 성공과는 별개다.](../../images/kt-cloud-bootcamp-20260612/trove-setup-datastore.svg)

당시 교육용 CLI에서 실행한 등록 명령은 다음과 같다. 사용한 플러그인에서 지원한 인자 형식이며 현재 모든 릴리스에서 동일하다고 가정하지 않는다. 관리 권한과 이미지 등록이 선행되어야 한다.

```bash
openstack datastore version create \
  mariadb-10.4 \
  mariadb \
  mariadb \
  "$IMAGE_ID" \
  --active \
  --default \
  --version-number 10.4
```

| 인자 또는 옵션 | 의미 |
| --- | --- |
| mariadb-10.4 | Datastore Version 이름 |
| 첫 번째 mariadb | Datastore 이름 |
| 두 번째 mariadb | Datastore Manager |
| IMAGE_ID 변수 | 연결할 Glance 이미지 ID |
| --active | 사용 가능한 버전으로 활성화 |
| --default | 기본 버전으로 지정 |
| --version-number | 엔진 버전 번호 |

이미지 ID 직접 지정과 이미지 태그 기반 선택 방식의 지원 범위는 버전에 따라 다를 수 있다. 현재 환경에서는 설치된 python-troveclient의 도움말과 해당 Trove 릴리스의 관리 문서를 확인한다.

등록 후 CLI에서 목록을 조회했다.

```bash {class="copy-code"}
openstack datastore version list mariadb
```

| Name | Version |
| --- | --- |
| mariadb-10.4 | 10.4 |

Horizon의 DB 인스턴스 시작 화면에도 mariadb - mariadb-10.4 선택지가 나타났다.

> [!RESULT]
> Datastore Version 등록과 사용자 화면의 버전 선택지 표시를 확인했다. 이 결과는 DB 인스턴스 생성 완료, MariaDB 프로세스 실행 또는 SQL 접속 성공을 의미하지 않는다.

## 41. DB 인스턴스 생성 요청과 실패

Horizon 데이터베이스 인스턴스 시작 화면에서 mydb1 생성을 요청했다.

| 설정 | 당시 값 |
| --- | --- |
| DB 인스턴스 | mydb1 |
| Datastore Version | mariadb-10.4 |
| Flavor | t2.small |
| 볼륨 | 10GB (당시 화면 표기) |
| 볼륨 유형 | __DEFAULT__ |
| Network | dbnet |
| Location Policy | None |
| Public | 활성화 |
| Allowed CIDRs | 모든 IPv4 출발지 허용 |
| 초기 DB 및 사용자 | 설정 입력, 실제 인증정보 생략 |
| 복제 개수 | 1 (입력값) |

> [!WARNING]
> Public과 전체 출발지 허용은 교육 환경의 입력값이지 운영 권장 설정이 아니다. DB는 필요한 내부 네트워크와 승인된 애플리케이션 접근 경로로 제한한다. Public 옵션이 실제로 인터넷에서 접근 가능하다는 뜻도 아니며, 이번 요청은 실패했으므로 외부 DB 접속 성공은 확인되지 않았다. 복제 개수 입력만으로 실제 Replica가 만들어졌다고 볼 수도 없다.

생성 요청 후 Horizon에는 Error가 표시되었다. 원본의 fault 메시지는 다음과 같다.

```text
Server not active, status: ERROR, fault message: MessagingTimeout
```

이 오류에서 중요한 것은 Trove가 요청한 Nova 서버가 정상 실행 상태에 도달하지 못했다는 점이다. Datastore Version을 다시 등록하는 것만으로 해결할 수 있는 문제라고 단정하지 않고 하부 자원과 메시지 처리 상태를 확인했다.

## 42. Trove에서 Nova 서버까지 추적

우선 Trove의 DB 인스턴스 상세를 조회했다.

```bash
openstack database instance show mydb1
```

| 주요 필드 | 확인된 값 |
| --- | --- |
| name | mydb1 |
| datastore | mariadb |
| datastore_version | mariadb-10.4 |
| status | ERROR |
| fault | Server not active, status: ERROR, fault message: MessagingTimeout |
| server_id | 존재, 실제 ID 생략 |
| volume_id | 존재, 실제 ID 생략 |

Trove 자원에 server_id와 volume_id가 기록되어 있었다. 이것은 Nova 및 Cinder 자원의 생성 흐름이 진행되었다는 단서다. 각각의 자원이 성공적으로 연결되거나 준비되었다는 의미는 아니다.

관리 권한을 가진 교육 환경에서 전체 프로젝트의 Nova 서버 목록을 조회했다. Trove 서비스가 만드는 VM은 일반 사용자 프로젝트와 다른 서비스 프로젝트에 있을 수 있으므로 이름만으로 추적하지 않는다.

```bash
openstack server list --all-projects
```

mydb1 서버는 ERROR였으며, 일반 인스턴스 ubuntu3은 ACTIVE로 표시되었다. 다음으로 DB 인스턴스 상세에서 확인한 정확한 서버 ID를 이용해 Nova 서버를 조회했다.

```bash
# SERVER_ID: 해당 Trove 인스턴스에서 검증한 실제 서버 ID
openstack server show "$SERVER_ID"
```

| Nova 주요 필드 | 관찰된 상태 |
| --- | --- |
| status | ERROR |
| vm_state | error |
| host | None |
| hypervisor_hostname | None |
| root_device_name | None |
| addresses | 비어 있음 |
| image | trove-guest-ubuntu |
| fault.code | 500 |
| fault.message | MessagingTimeout |

하이퍼바이저(Hypervisor)는 VM에 가상화 자원을 제공하고 실행을 관리하는 소프트웨어 계층이다. host와 hypervisor_hostname이 할당되지 않은 상태는 배치 또는 생성 흐름의 문제를 조사해야 할 근거가 된다.

## 43. MessagingTimeout의 실패 경계

![mydb1 장애 증거: Datastore 등록 성공 뒤 Trove 및 Nova ERROR, Scheduling RPC MessagingTimeout, 호스트 미할당, Cinder reserved 및 연결 없음, Neutron 연결 포트 조회 없음. 근본 원인 미확정.](../../images/kt-cloud-bootcamp-20260612/trove-messaging-timeout.svg)

Nova 서버 상세의 fault traceback에는 conductor의 schedule_and_build_instances, scheduler 호출, oslo_messaging 및 응답 시간 초과 관련 내용이 있었다. 원본에 기록된 핵심 문구를 실제 환경 정보 없이 요약했다.

```text
MessagingTimeout
nova/conductor/manager.py
schedule_and_build_instances
nova/scheduler
oslo_messaging
Timed out waiting for a reply
```

RPC(Remote Procedure Call, 원격 프로시저 호출)는 다른 프로세스나 서비스에 작업을 요청하는 통신 방식이다. oslo.messaging은 OpenStack 서비스에서 RPC 및 알림 메시징을 구현하는 공통 라이브러리다. RabbitMQ는 이번 배포 환경에서 사용한 메시지 브로커다.

Nova Conductor는 여러 컴퓨팅 작업을 조정하고, Scheduler는 인스턴스를 배치할 후보를 선택한다. Placement는 자원 공급자 및 가용 자원 정보를 관리하여 배치 판단에 사용된다. 이 관계를 고려하면 RPC 응답을 기다리는 중 발생한 타임아웃은 DB 엔진 내부의 SQL 오류와 다른 계층의 증상이다.

| 구분 | 의미 |
| --- | --- |
| 관찰된 실패 | Nova scheduling/build 관련 RPC 응답 시간 초과 |
| 당시 초기 가설 | DB Guest VM의 Guest Agent 통신 문제 |
| 추가 근거 | 서버 ERROR, host 미할당, 포트 연결 없음 |
| 더 타당한 조사 범위 | Nova Conductor·Scheduler 요청 처리와 메시징 경로 |
| 미확정 원인 | 브로커 연결·큐 상태·서비스 지연·배치 의존성·버전 또는 설정 문제 |

> [!TROUBLESHOOT]
> MessagingTimeout은 정해진 시간 안에 기대한 응답을 받지 못했다는 오류다. 요청을 받은 서비스가 느렸는지, 메시지 전달이나 응답 경로에 문제가 있었는지, 의존 서비스에서 지연되었는지는 해당 오류만으로 구분할 수 없다. RabbitMQ 프로세스가 중단되었다거나 DB 이미지 버전이 원인이라고 확정하지 않는다.

## 44. Cinder와 Neutron의 잔여 자원 확인

Trove에서 확인한 volume_id를 이용하여 데이터 볼륨을 조회했다.

```bash
# VOLUME_ID: 앞서 확인한 해당 DB 인스턴스의 실제 볼륨 ID
openstack volume show "$VOLUME_ID"
```

| 볼륨 필드 | 관찰된 값 |
| --- | --- |
| size | 10 |
| status | reserved |
| bootable | False |
| attachments | 빈 목록 |
| backend | LVM 계열 백엔드로 표시 |

reserved는 해당 볼륨이 작업 흐름에서 예약된 상태일 수 있음을 나타낸다. attachments가 비어 있다는 관찰과 함께 보면 당시 VM에 연결된 저장장치로 정상 사용되고 있지 않았다는 판단이 가능하다. Nova 쪽 블록 장치 매핑이 존재하더라도 실제 연결 성공과 같지 않다.

Neutron 포트를 확인하는 과정에서는 처음 사용한 --all-projects 옵션이 당시 CLI에서 인식되지 않았다.

```text
openstack port list: error: unrecognized arguments: --all-projects
```

CLI 명령의 옵션은 서비스별로 다를 수 있다. server list에서 사용할 수 있는 옵션이 port list에도 반드시 존재하는 것은 아니다.

이후 프로젝트 기준과 서버 ID 기준으로 포트를 조회했다. 실제 값은 각각 대상 서비스 프로젝트와 서버의 검증된 ID로 대체한다.

```bash
openstack port list --project "$PROJECT_ID"
openstack port list --device-id "$SERVER_ID"
```

서버 ID 기준 조회 결과 해당 서버에 연결된 포트가 표시되지 않았다. 프로젝트 전체 포트가 없는지와 해당 서버의 포트가 없는지는 다른 질문이며, 권한에 따른 조회 범위도 고려해야 한다.

이 결과는 host 미할당 및 scheduling/build traceback과 함께 Guest Agent 초기화까지 정상 진행하지 못했을 가능성을 높인다. 조회 시점 이전에 포트가 생성되었다가 정리되었는지까지는 당시 기록만으로 확인할 수 없다.

## 45. 컨테이너 및 Compute 상태와 실제 기능의 차이

Nova와 RabbitMQ 관련 컨테이너의 상태를 확인했다.

```bash {class="copy-code"}
docker ps --format "table {{.Names}}\t{{.Status}}" | grep -E 'nova|rabbit'
openstack compute service list
openstack hypervisor list
```

| 확인 대상 | 당시 관찰 |
| --- | --- |
| Nova API·Scheduler·Conductor·Compute 등 | Up/healthy |
| RabbitMQ | Up/healthy |
| nova-scheduler | enabled/up |
| nova-conductor | enabled/up |
| nova-compute | enabled/up |
| QEMU Hypervisor | enabled/up |
| 일반 인스턴스 ubuntu3 | ACTIVE 및 앞선 접속 성공 |
| Trove mydb1 | ERROR |

**컨테이너 Healthcheck**(헬스체크)는 정해진 조건으로 서비스 상태를 확인하는 검사다. 서비스가 `healthy`라는 것은 해당 검사를 통과했다는 의미이며 모든 RPC 요청과 서비스 간 의존 경로의 정상 응답을 증명하지 않는다.

**Compute 서비스**의 `enabled`는 운영 상태 정책이고 `up`은 서비스 상태 보고에 관련된 정보다. 이 값도 해당 인스턴스 생성 요청의 성공을 보장하지 않는다.

**이날의 증거만으로 모든 Compute 기능이 중단되었다고 볼 수 없다.** 반대로 앞서 ubuntu3이 성공했다고 mydb1 실패 시점에도 일반 인스턴스 생성이 반드시 성공했을 것이라고 단정할 수도 없다. 동일 조건의 비교 재현이 필요하다.

## 46. Trove 로그와 콘솔 로그의 한계

Trove TaskManager, Conductor, API 컨테이너 로그를 확인했다. 당시에는 다음과 같은 조회 명령을 이용했다.

```bash
docker logs trove_taskmanager --tail 100
docker logs trove_conductor --tail 100
docker logs trove_api --tail 100
```

로그에서 각 프로세스가 시작된 정보와 EventletDeprecationWarning이 확인되었다. Eventlet은 Python의 동시성 처리에 사용되는 라이브러리다. 해당 경고는 폐기 예정 기능 등에 대한 알림일 수 있지만, 경고가 함께 출력되었다는 사실만으로 MessagingTimeout의 원인이라고 볼 수 없다.

Kolla 환경에서는 서비스 로그가 별도의 파일에도 기록될 수 있다. docker logs에 표시되지 않는다고 오류가 없다고 판단하지 않고 릴리스에 맞는 실제 로그 경로와 수집 설정을 확인한다. 로그에는 토큰·내부 주소·요청 식별자 등이 포함될 수 있으므로 외부 공유 전에 검토한다.

이어서 실패한 Nova 서버의 콘솔 로그를 조회했지만 다음 메시지가 반환되었다. 실제 서버 ID는 제외했다.

```text
ConflictException: 409
Instance [ID] is not ready
```

이 결과는 당시 콘솔 로그를 조회할 수 있는 상태가 아니었다는 근거다. Guest Agent 내부에서 무슨 일이 발생했는지 직접 관찰한 증거로 해석하지 않는다.

## 47. 장애 분석과 후속 대응 순서

Trove의 DB 자원과 하부 Nova 서버, Cinder 볼륨, Neutron 포트 상태를 함께 정리했다.

| 자원·검사 | 확인된 결과 | 판단 |
| --- | --- | --- |
| Guest Image | 등록 | 이미지 자원 준비 |
| Datastore Version | mariadb-10.4 등록 | 버전 관리 항목 준비 |
| Trove Instance | ERROR | DB 서비스 생성 미완료 |
| Nova Server | ERROR, host 미할당 | 배치·생성 요청 단계 조사 |
| Nova Fault | MessagingTimeout | RPC 응답 시간 초과 확인 |
| Cinder Volume | reserved, attachments 없음 | 연결 미완료 상태 조사 |
| Neutron Port | 해당 서버 연결 포트 조회 없음 | 네트워크 연결 완료 증거 없음 |
| 서비스 상태 | Up/healthy, enabled/up | 제한적인 상태 검사 통과 |
| Console Log | 409, Instance is not ready | Guest 내부 관찰 불가 |

강사도 동일 증상을 경험했다. 공통 환경에서 발생한 문제일 가능성은 고려할 수 있지만, 동일한 근본 원인이라는 증명은 아니다. 당시에는 강사 확인을 기다리기로 했으며 DB 인스턴스를 복구하거나 강제 정리한 결과는 남아 있지 않다.

운영에서 후속 조사를 수행한다면 다음 순서가 합리적이다.

1. 오류 발생 시각과 요청 식별자를 보존하고 Trove 및 Nova Fault를 대조한다.
2. Nova Conductor·Scheduler 로그와 Placement 요청, RabbitMQ의 연결·큐·소비자·자원 상태를 같은 시각 기준으로 확인한다.
3. 동일 프로젝트·네트워크·Flavor·이미지 조건에서 승인된 일반 Nova 생성 시험과 Trove 요청의 차이를 좁힌다.
4. 자원 정리가 필요하면 Trove가 소유한 Nova·Cinder·Neutron 자원의 참조 관계와 실제 사용 상태를 확인한 뒤 지원되는 삭제·복구 절차를 선택한다.
5. 근본 원인에 맞는 변경을 적용하고 DB 인스턴스 ACTIVE, Guest Agent 및 DB 접속까지 재검증한다.

> [!WARNING]
> 원본에는 실패 자원 삭제, 볼륨 상태 강제 변경 및 RabbitMQ·Nova 재시작이 후속 대응 후보로 기록되어 있다. 당시 수행된 조치가 아니며 일괄 재시작이나 상태 강제 변경을 해결책으로 제시하지 않는다. 서비스 중단과 데이터 손실, 참조 불일치 위험이 있으므로 운영 승인·의존 관계·로그 보존·복구 가능성을 먼저 확인해야 한다.

실제 재시도에서는 필요 이상으로 DB를 외부에 노출하지 않고 단순한 내부망 구성부터 검증할 수 있다. DB 인스턴스의 ACTIVE 상태 이후에도 제한된 네트워크에서 인증 및 SQL 조회, 스토리지 사용, 백업과 복구 같은 사용자 관점의 검증이 남는다.

## 48. 6월 12일 전체 학습 결과

전날에는 직접 OpenStack을 구축하는 과정에서 오류를 경험했고, 이날은 강사가 준비한 환경을 사용하여 각 기능을 직접 구성하고 관찰했다. 클라우드 플랫폼 설치와 설치 이후 기능 실습을 같은 성공 결과로 기록하지 않는다.

| 학습 영역 | 이날 확인한 결과 |
| --- | --- |
| 인증과 권한 | OpenRC 적용, 서비스 조회, member 화면 차이 |
| Flavor·Glance | 두 Flavor와 CirrOS·Ubuntu 이미지 등록 |
| Neutron | 외부망 및 webnet/dbnet, Router 구성 |
| Nova | ubuntu1·재생성한 ubuntu2 및 ubuntu3 생성·접속 |
| SSH 장애 대응 | 최초 ubuntu2 인증 실패, 재생성 후 접속 확인 |
| Cinder | 10 GiB 볼륨 부팅, 1 GiB 추가 볼륨 인식 |
| 볼륨 활용 | 파티션·파일시스템·마운트는 설명·예상 절차 |
| Trove | Guest Image·활성화 및 Datastore Version 등록 |
| DBaaS | mydb1 생성 실패, Nova RPC 응답 시간 초과 관찰 |
| 후속 대응 | 강사 확인 대기, 근본 원인·복구 결과 미확정 |

이번 실습의 핵심은 VM 생성 화면에서 시작하여 인증, 배치, 네트워크, 저장소 및 서비스형 DB까지 각 구성 요소의 관계를 확인한 것이다. 동일한 서비스가 화면에 등록되어 있거나 컨테이너가 정상으로 표시되어도 실제 기능이 성공했다고 판단하기는 어렵다. 성공 기준은 요청한 자원의 상태, 서비스 간 의존 관계, 게스트 내부와 사용자 접속 결과를 함께 대조해야 한다.

오전 이미지 업로드 오류, SSH 인증 실패, 오후 Trove 장애는 서로 다른 계층에서 발생했다. 증상만 보고 한 가지 해결 방법을 적용하기보다 어떤 단계까지 성공했는지 확인하고 오류가 발생한 범위를 좁히는 접근을 학습했다.

## 참고 자료

- [OpenStackClient 인증](https://docs.openstack.org/python-openstackclient/2026.1/cli/authentication.html)
- [Nova Flavor](https://docs.openstack.org/nova/2026.1/user/flavors.html)
- [Glance 디스크·컨테이너 포맷](https://docs.openstack.org/glance/2026.1/user/formats.html)
- [OpenStack 이미지 다운로드 안내](https://docs.openstack.org/image-guide/obtain-images.html)
- [OpenStackClient Image 명령](https://docs.openstack.org/python-openstackclient/latest/cli/command-objects/image/v2/index.html)
- [Neutron 네트워크 기본 개념](https://docs.openstack.org/neutron/2026.1/admin/intro-os-networking.html)
- [Neutron Open vSwitch Self-service Network](https://docs.openstack.org/neutron/2026.1/admin/deploy-ovs-selfservice.html)
- [cloud-init 모듈](https://docs.cloud-init.io/en/latest/reference/modules.html)
- [OpenSSH 클라이언트 설정](https://man.openbsd.org/ssh_config)
- [Amazon RDS 서비스 개요](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html)
- [Trove 운영 구성과 서비스 관계](https://docs.openstack.org/trove/2026.1/admin/run_trove_in_production.html)
- [Trove Guest Image 제작](https://docs.openstack.org/trove/2026.1/admin/building_guest_images.html)
- [Trove Datastore 및 버전](https://docs.openstack.org/trove/2026.1/admin/datastore.html)
- [OpenStackClient Trove 명령](https://docs.openstack.org/python-openstackclient/latest/cli/plugin-commands/trove.html)
- [Kolla-Ansible 배포 및 설정](https://docs.openstack.org/kolla-ansible/2026.1/user/quickstart.html)
- [Kolla-Ansible 운영 명령](https://docs.openstack.org/kolla-ansible/2026.1/user/operating-kolla.html)
- [Nova 볼륨 부팅](https://docs.openstack.org/nova/2026.1/user/launch-instance-from-volume.html)
- [Cinder 볼륨 관리](https://docs.openstack.org/cinder/2026.1/cli/cli-manage-volumes.html)
- [Nova Conductor](https://docs.openstack.org/nova/2026.1/reference/conductor.html)
- [Nova Scheduling](https://docs.openstack.org/nova/2026.1/reference/scheduling.html)
- [oslo.messaging RPC Client](https://docs.openstack.org/oslo.messaging/2026.1/reference/rpcclient.html)
- [oslo.messaging 예외](https://docs.openstack.org/oslo.messaging/latest/reference/exceptions.html)
