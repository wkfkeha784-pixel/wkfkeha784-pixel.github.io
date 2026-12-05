---
title: "06.05 - Ansible AWS EC2 자동화 및 Docker 컨테이너 입문"
date: 2026-12-04
draft: false
record_period: "학습일 2026.06.05"
description: "Ansible AWS EC2 생성과 SSH 검증, Docker Engine 설치, Runtime·Namespace·cgroup, 이미지·컨테이너 관리, Docker Hub 및 WordPress·MySQL 실습."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 4주차"]
record_type: "daily"
study_date: "2026-06-05"
tags: ["KT Cloud Bootcamp", "Ansible", "AWS", "EC2", "Docker", "Linux", "Container", "Registry", "MySQL", "WordPress"]
---

전날에는 Ansible로 AWS VPC와 Subnet을 생성했다. 이번에는 인터넷 연결에 필요한 네트워크 설정을 추가하고 EC2 인스턴스까지 생성해 SSH 접속을 확인했다. AWS 실습 환경을 정리한 뒤에는 Docker Engine을 설치하고 웹서버와 데이터베이스를 컨테이너로 실행했다. 이미지의 저장 구조와 컨테이너 실행 원리를 학습한 후 Docker Hub에 이미지를 배포하고 WordPress와 MySQL을 연결했다.

당시 학습기록에 남아 있는 결과와 이후 복습을 위한 보완 예제를 구분한다. 실제 실습 주소·계정·자원 ID·인증정보는 공개하지 않으며, 예제 이름과 주소는 설명용이다. 기술 용어의 한국어 발음은 근사 표기다.

[부트캠프 4주차 학습기록](../kt-cloud-bootcamp-week-04/) · [전체 목차](../kt-cloud-bootcamp/)

## 1. 인프라 자동화에서 컨테이너 배포까지

![인프라 생성부터 애플리케이션 실행까지의 학습 흐름](../../images/kt-cloud-bootcamp-20260605/automation-to-container.svg)

| 구분 | 오전 AWS 실습 | 이후 Docker 실습 |
| --- | --- | --- |
| 관리 대상 | 네트워크와 가상 서버 | 애플리케이션 실행 환경 |
| 주요 도구 | Ansible, AWS API | Docker Engine, Docker Hub |
| 생성 단위 | VPC, Subnet, EC2 등 | Image, Container, Network, Volume |
| 검증 | 자원 상태와 SSH 접속 | 프로세스, 포트, HTTP, DB 연결 |
| 정리 | AWS 자원 의존 관계 | 컨테이너와 영속 데이터 구분 |

IaC(Infrastructure as Code, 아이에이씨)는 인프라 구성을 코드로 관리하는 방식이다. 이미지 기반 컨테이너 배포는 OS 전체가 아니라 애플리케이션 실행에 필요한 파일과 설정을 패키징한다. 둘은 대체 관계가 아니다. 인프라 자동화로 실행 기반을 만들고 그 위에 컨테이너 워크로드를 배포할 수 있다.

## 2. Ansible로 AWS 네트워크 구성

![AWS 리소스 생성 의존 관계](../../images/kt-cloud-bootcamp-20260605/aws-resource-dependencies.svg)

EC2(Elastic Compute Cloud, 이씨투)는 AWS의 가상 서버 서비스다. EC2를 생성하기 위해서는 서버가 속할 네트워크와 보안 규칙, 이미지 및 인스턴스 유형 등을 결정해야 한다. 전날 실습의 VPC와 Subnet 생성 내용을 이어 다음 작업을 진행했다.

| 리소스 | 역할 | 다음 작업에서 필요한 정보 |
| --- | --- | --- |
| VPC(Virtual Private Cloud) | 논리적으로 분리된 리전 네트워크 | VPC ID |
| Subnet | 가용 영역 안의 주소 구역 | Subnet ID |
| IGW(Internet Gateway) | VPC의 인터넷 통신 경로 | Gateway ID |
| Route Table | 목적지 주소에 따른 다음 경로 | 연결할 Subnet, IGW |
| Security Group | 인스턴스 등 ENI의 상태 기반 필터 | Group ID |
| Key Pair | SSH 공개키 인증에 사용할 키 | Key 이름 |
| EC2 Instance | 실제 가상 서버 | Instance ID, 주소 |

ENI(Elastic Network Interface, 이엔아이)는 VPC의 가상 네트워크 인터페이스다. 보안 그룹은 ENI에 적용되는 규칙으로 서버의 파일 권한이나 사용자 인증을 대신하지 않는다.

원본 실습은 각 생성 task의 결과를 `register`로 저장해 다음 모듈의 입력값에 연결했다. AWS API(Application Programming Interface)는 요청과 응답으로 AWS 서비스를 제어하는 인터페이스다. Ansible AWS 모듈은 Python SDK를 이용하며 반환 결과에는 여러 속성과 목록이 포함될 수 있다.

```yaml
# 앞선 VPC 생성 task의 결과를 사용한 부분 예제
- name: Create approved lab subnet
  amazon.aws.ec2_vpc_subnet:
    vpc_id: "{{ vpc_create_result.vpc.id }}"
    cidr: "{{ lab_subnet_cidr }}"
    az: "{{ lab_az }}"
    region: "{{ aws_region }}"
    profile: "{{ aws_profile }}"
    state: present
    tags:
      Name: ansible-study-subnet
    purge_tags: false
  register: subnet_create_result
```

위 코드는 전체 Playbook이 아니다. 전날 생성한 VPC 결과와 계정·리전·가용 영역에 대한 검증이 먼저 필요하다. `register` 값이 존재하지 않거나 다른 호스트에 귀속되어 있으면 참조에 실패한다. 별도의 Playbook 실행 사이에 자동으로 유지되는 영속 State 파일도 아니다.

## 3. Public Subnet과 SSH 접속 경로

![EC2 SSH 접속에 필요한 네트워크 조건](../../images/kt-cloud-bootcamp-20260605/ec2-ssh-path.svg)

VPC와 Subnet만 생성한 상태에서는 인터넷에서 EC2로 접속할 수 있다는 보장이 없다. 이번 수업에서는 IGW를 VPC에 연결하고 Route Table에 기본 경로를 추가했다.

```text
목적지 CIDR       대상
VPC 내부 CIDR     local
0.0.0.0/0        Internet Gateway
```

CIDR(Classless Inter-Domain Routing, 사이더)은 주소와 prefix 길이로 네트워크 범위를 표시하는 방법이다. `0.0.0.0/0`은 IPv4 전체 주소 범위를 나타낸다. 라우팅 테이블에서 이 값은 다른 더 구체적인 경로가 없을 때 사용할 기본 경로다. 모든 출발지의 트래픽을 허용한다는 보안 그룹 규칙과는 의미가 다르다.

Public Subnet은 연결된 라우팅 테이블에 인터넷 게이트웨이로 향하는 경로가 있는 Subnet이다. IPv4 인터넷 직접 연결에는 인스턴스의 공인 IPv4 주소 또는 Elastic IP도 필요하다. IGW는 해당 공인 주소와 인스턴스의 사설 주소 사이의 변환을 제공한다.

| 확인 위치 | 확인할 사항 |
| --- | --- |
| 클라이언트 | 인터넷 연결, SSH 대상 주소, 개인키 |
| VPC | IGW 연결, 올바른 Route Table |
| Subnet | 올바른 Route Table 연결, NACL 정책 |
| EC2 ENI | 공인 주소 할당, Security Group |
| 게스트 OS | sshd 동작, 사용자명, authorized_keys |

NACL(Network Access Control List, 네트워크 ACL)은 Subnet 단위의 상태 비저장 접근 제어다. Security Group은 상태 기반이므로 허용된 연결의 반환 트래픽이 상태에 따라 처리되지만 NACL은 양방향 규칙을 각각 고려한다. 게스트 OS 방화벽과 sshd도 별도의 검증 대상이다.

> [!WARNING]
> 수업에서는 SSH와 HTTP 포트를 전체 IPv4 출발지에 허용하는 실습 설정이 사용되었다. 실제 운영에서는 필요한 서비스와 승인된 출발지에만 접근을 허용한다. 아래는 전용 실습 그룹의 규칙을 명시하는 보완 예시다.

```yaml
- name: Configure lab SSH security group
  amazon.aws.ec2_security_group:
    name: ansible-study-ssh
    description: Restricted SSH for an isolated study environment
    vpc_id: "{{ vpc_create_result.vpc.id }}"
    region: "{{ aws_region }}"
    profile: "{{ aws_profile }}"
    rules:
      - proto: tcp
        from_port: 22
        to_port: 22
        cidr_ip: "{{ approved_ssh_cidr }}"
    state: present
  register: security_group_result
```

`approved_ssh_cidr`에는 관리자 접속망 또는 승인된 출발지의 범위를 넣어야 한다. 전체 인터넷을 허용하는 값을 기본으로 주지 않는다. 모듈의 기존 규칙 purge 동작을 확인하지 않은 채 공유 보안 그룹에 적용해서는 안 된다. 위 예제는 신규 전용 그룹을 전제로 하며 실제 운영에서는 Session Manager 등 공개 SSH 포트를 사용하지 않는 접근 방식도 검토한다.

## 4. Key Pair와 EC2 생성

Key Pair(키 페어)는 공개키와 개인키의 쌍을 이용한 인증 구조다. 공개키는 AWS에 등록하고 개인키는 관리자가 안전하게 보관한다. Key Pair를 생성했다고 기존 모든 인스턴스에 자동으로 공개키가 등록되는 것은 아니다. 인스턴스의 초기 부팅 과정과 이미지 설정에 따라 게스트 OS의 authorized_keys에 적용된다.

AMI(Amazon Machine Image, 에이엠아이)는 인스턴스 생성에 필요한 OS 이미지와 관련 메타데이터를 제공한다. 동일한 OS 이름이라도 리전, 아키텍처, 배포판 버전에 따라 AMI ID가 다를 수 있다. 인터넷 예시의 AMI ID를 무조건 재사용하지 않는다.

| 입력 | 확인 기준 |
| --- | --- |
| image_id | 승인된 리전·아키텍처·OS 이미지 |
| instance_type | 실습 목적과 비용·CPU·메모리 |
| vpc_subnet_id | 앞에서 생성 또는 검증한 Subnet |
| security_group | 해당 VPC의 승인된 Group ID |
| key_name | 리전에 등록된 공개키 이름 |
| network 설정 | 공인 주소 필요 여부 |
| tags | 실습 환경 및 소유권 구분 |

원본 수업에서는 `network_interfaces` 옵션을 사용한 인터넷 예제를 적용했을 때 설치된 모듈이 지원하지 않는다는 오류가 발생했다. 당시에는 `network:` 아래 `assign_public_ip: true`를 두는 형태로 변경했다. 최신 문서에 있는 파라미터가 모든 컬렉션 버전에서 사용 가능한 것은 아니다. 2026년 12월 4일 확인한 amazon.aws 12.1.0 문서에 따르면 network_interfaces는 8.2.0부터 제공되며 기존 network 옵션은 deprecated 상태이고 2026년 12월 1일 이후 릴리스에서 제거될 예정이다. 두 옵션을 동시에 사용하지 않는다.

```bash {class="copy-code"}
ansible --version
ansible-galaxy collection list amazon.aws
ansible-doc amazon.aws.ec2_instance
ansible-doc amazon.aws.ec2_security_group
ansible-doc amazon.aws.ec2_vpc_route_table
```

다음은 수업에서 사용한 network 자료형을 설명하는 부분 예시다. 현재 설치된 amazon.aws 버전에서 지원 여부를 확인해야 한다.

```yaml
# 수업 당시 모듈이 받아들인 형태의 일부
network:
  assign_public_ip: true
```

```yaml
# 당시 오류가 난 형태: dict가 필요한 위치에 list를 입력
network:
  - assign_public_ip: true
```

YAML에서 들여쓰기와 하이픈은 단순한 디자인 요소가 아니다. 위의 두 표현은 각각 mapping과 sequence라는 다른 자료형으로 파싱된다. 모듈에서 요구하는 자료형을 확인하고 구성해야 한다.

FQCN(Fully Qualified Collection Name, 에프큐씨엔)은 컬렉션을 포함한 모듈의 전체 이름이다. `amazon.aws.ec2_instance`처럼 사용하면 어떤 컬렉션의 모듈을 호출하는지 명확해진다. 단, 해당 컬렉션 설치와 버전 호환성이 선행되어야 한다.

### 현재 문서 기준 EC2 task 예시

```yaml
# 전용 실습 계정·리전·자원 ID 및 생성 승인 확인 후 사용할 부분 예제
- name: Start approved lab instance
  amazon.aws.ec2_instance:
    name: ansible-study-ec2
    profile: "{{ aws_profile }}"
    region: "{{ aws_region }}"
    image_id: "{{ approved_ami_id }}"
    instance_type: "{{ approved_instance_type }}"
    vpc_subnet_id: "{{ subnet_create_result.subnet.id }}"
    security_group: "{{ security_group_result.group_id }}"
    key_name: "{{ approved_key_name }}"
    network_interfaces:
      - assign_public_ip: true
    metadata_options:
      http_tokens: required
    state: started
    wait: true
    tags:
      Purpose: ansible-study
  register: instance_result
  when: lab_create_approved | default(false) | bool
```

최신 모듈의 입력 구조를 설명하는 예제다. 실행 전 같은 이름·태그·AMI·Subnet의 기존 인스턴스와 계정·리전을 조회하고 승인된 대상만 관리한다. 승인 변수가 false이면 task가 건너뛰어지므로 후속 결과 검증도 같은 승인 조건으로 제한한다. `state: started`와 `wait: true`는 EC2 상태 검사를 기다리지만 SSH나 서비스 준비 완료를 보장하지 않는다. 실제 실행은 하지 않았다.

## 5. 실행 결과와 인스턴스 식별

수업 중 Playbook을 여러 차례 실행하면서 같은 Name 태그를 가진 인스턴스가 여러 개 생성된 기록이 있다. Name 태그는 사람이 알아보기 쉬운 표시값이지 고유 식별자가 아니다. AWS가 할당한 Instance ID가 개별 EC2를 구분하는 기준이다.

| 항목 | 의미 |
| --- | --- |
| Name 태그 | 사람이 보는 이름, 중복 가능 |
| Instance ID | 인스턴스의 고유 식별자 |
| Public IP | 현재 외부 접근 주소, 변경 가능 |
| Private IP | VPC 내부 주소 |
| register | 이번 task의 반환 결과 |

Ansible 모듈의 `count`와 `exact_count`는 동일한 의미가 아니다. 현재 ec2_instance 문서에서 count를 지정하면 새 인스턴스를 생성하며, exact_count는 필터와 일치하는 실행 인스턴스 수를 맞추는 옵션이다. 두 옵션은 함께 사용할 수 없다. 기존 자원에 영향을 줄 수 있고 목표 수보다 많은 인스턴스를 종료할 수 있으므로, 공유 환경에서는 필터 범위와 영향 검토 없이 사용하지 않는다. 이름 하나만으로 자원 존재 여부를 판단하는 것도 피한다.

원본에서 또 발생한 오류는 반환된 instances가 리스트인데 바로 private_ip_address 속성을 읽으려 했던 것이다.

```yaml
# 반환 구조를 설명하기 위한 합성 데이터
instance_result:
  instances:
    - instance_id: i-example
      private_ip_address: 10.40.1.20
      public_ip_address: 192.0.2.20
```

```yaml
- name: Ensure an unambiguous instance result
  ansible.builtin.assert:
    that:
      - instance_result.instances is defined
      - instance_result.instances | length == 1

- name: Show selected instance information
  ansible.builtin.debug:
    msg:
      instance_id: "{{ instance_result.instances[0].instance_id }}"
      private_ip: "{{ instance_result.instances[0].private_ip_address }}"
      public_ip: "{{ instance_result.instances[0].public_ip_address | default('unassigned') }}"
```

`instances[0]`은 리스트 첫 요소를 읽는다. 실제 값이 한 개 이상인지 확인하지 않고 접근하면 빈 목록 오류가 발생할 수 있고, 여러 개라면 첫 번째가 원하는 자원이라는 보장도 없다. 반환 키는 설치된 컬렉션 문서에서 확인한다. 예제의 192.0.2.20은 문서용 주소로 실제 접속하지 않는다.

## 6. SSH 접속과 AWS 자원 정리

EC2 생성 성공과 SSH 접속 성공은 검증 단계가 다르다. 원본 기록에는 Amazon Linux 2023 계열 인스턴스에 Public IP를 사용해 SSH 접속을 확인한 내용이 있다. 기본 사용자명은 AMI에 따라 다르며 Amazon Linux와 Ubuntu는 서로 다를 수 있다.

```bash
# 승인된 키 경로와 실제 접속 대상을 지정한 경우에만 실행
chmod 600 "$LAB_KEY_FILE"
ssh -i "$LAB_KEY_FILE" "ec2-user@$LAB_PUBLIC_IP"
```

개인키 파일의 권한을 제한하고 서버 호스트 키의 지문을 신뢰할 수 있는 경로로 검증한다. 호스트 키 검사를 무조건 끄는 방식은 사용하지 않는다. 접속 성공으로 SSH 경로가 확인되더라도 다른 애플리케이션 포트와 전체 보안 정책까지 검증된 것은 아니다.

![AWS 자원 삭제 시 고려해야 하는 의존 관계](../../images/kt-cloud-bootcamp-20260605/aws-cleanup-order.svg)

실습 후에는 EC2, Key Pair, Security Group, VPC 및 관련 리소스를 삭제한 기록이 있다. AWS 콘솔의 VPC 삭제 과정에서 일부 하위 구성 요소를 함께 정리할 수 있지만 모든 연결 자원과 비용이 자동으로 사라진다고 가정하면 안 된다.

| 정리 대상 | 확인할 내용 |
| --- | --- |
| EC2 | 정확한 Instance ID, 종료 상태 |
| EBS | DeleteOnTermination 설정, 남은 볼륨·스냅샷 |
| ENI | 연결 중인 인터페이스 및 다른 서비스 종속성 |
| Security Group | 타 그룹 참조, 연결 자원 |
| Route Table / Subnet | 연결 해제 및 종속 자원 |
| IGW / VPC | 인터넷 연결 해제, 잔여 리소스 |
| Key Pair | VPC와 별개인 리전 자원 |
| 공인 주소 | 별도 할당된 Elastic IP 및 과금 여부 |

EBS(Elastic Block Store, 이비에스)는 EC2 등에 연결하는 블록 스토리지다. 인스턴스를 종료해도 설정에 따라 볼륨이나 스냅샷이 남을 수 있다. 리소스 삭제에는 의존 관계를 고려해야 하며 실제 계정의 자원 소유권을 먼저 확인한다.

```bash
aws sts get-caller-identity --profile lab
aws ec2 describe-instances --profile lab --region us-west-2 \
  --filters Name=tag:Purpose,Values=ansible-study \
  --query 'Reservations[].Instances[].{ID:InstanceId,State:State.Name}'
aws ec2 describe-volumes --profile lab --region us-west-2 \
  --filters Name=tag:Purpose,Values=ansible-study
```

위 명령은 승인된 프로필을 이용한 조회 예제이며 삭제 명령은 포함하지 않는다. 태그 필터는 태그가 누락된 자원을 발견하지 못할 수 있으므로 생성 당시 기록한 ID와 계정 전체의 허용된 조회 범위를 함께 사용한다. 수업 당일의 삭제 기록은 현재 계정에 과금 자원이 없음을 증명하지 않는다.

### AWS 실습에서 발생한 오류 정리

| 증상 | 원인 | 해결 방향 |
| --- | --- | --- |
| could not find expected ':' | routes 콜론 누락 | YAML 문법 확인 |
| couldn't resolve module/action | 모듈명·컬렉션 문제 | FQCN 및 설치 상태 |
| cidr_ip unsupported parameter | rules 내부 들여쓰기 오류 | 모듈 스키마 비교 |
| network_interfaces 미지원 | 컬렉션 버전 차이 | 설치 버전의 ansible-doc 확인 |
| network list/dict 오류 | YAML 자료형 불일치 | 요구 자료형으로 수정 |
| list object has no attribute | 반환 리스트 직접 속성 접근 | 목록 길이·요소 검증 |
| 같은 Name의 EC2 여러 개 | 생성 대상 식별 조건 부족 | ID·필터·생성 정책 확인 |

## 7. Docker와 VM의 차이

![Bare Metal, VM, Container 실행 계층 비교](../../images/kt-cloud-bootcamp-20260605/vm-container-comparison.svg)

오후에는 Docker 실습으로 넘어갔다. Docker(도커)는 이미지를 만들고 공유하며 컨테이너를 실행하고 관리하는 도구 생태계다. Container(컨테이너)는 호스트의 커널 기능을 이용해 프로세스의 실행 환경을 분리한 단위다.

| 항목 | 가상머신(VM) | Linux 컨테이너 |
| --- | --- | --- |
| 실행 기반 | 가상 하드웨어 위의 게스트 OS | 실행 호스트의 Linux 커널 |
| 커널 | 게스트별 독립 커널 | 같은 실행 호스트의 커널 공유 |
| 배포 단위 | VM 디스크 이미지 등 | 컨테이너 이미지 |
| 시작 과정 | 게스트 OS 부팅 | 컨테이너 프로세스 시작 |
| 격리 경계 | 하이퍼바이저와 게스트 OS | Namespace, cgroup, 보안 정책 |

컨테이너가 항상 VM보다 빠르거나 보안성이 낮다는 단정은 적절하지 않다. 워크로드 특성, I/O 경로, 가상화 방식, 보안 정책에 따라 결과가 달라진다. Linux 컨테이너를 Windows나 macOS Docker Desktop에서 실행할 때에도 Linux 실행 환경이 필요하며 일반적으로 별도 VM 또는 지원되는 가상화 계층에서 Linux 커널을 사용한다.

Image(이미지)는 애플리케이션 실행에 필요한 파일·라이브러리·설정·실행 메타데이터를 담은 배포 단위다. Container는 이미지를 이용해 생성된 실행 환경이다. 하나의 이미지에서 여러 컨테이너를 만들 수 있고, 컨테이너는 실행 중이거나 중지된 상태로 존재할 수 있다.

## 8. Ubuntu에 Docker Engine 설치

수업에서는 Ubuntu 실습 노드에 공식 Docker 저장소를 이용해 Docker Engine을 설치했다. 설치 흐름은 기존 충돌 패키지 확인, 공식 저장소 등록, 패키지 설치, 서비스 확인으로 구성된다.

| 패키지 | 역할 |
| --- | --- |
| docker-ce | Docker Engine |
| docker-ce-cli | Docker CLI |
| containerd.io | 런타임 및 관련 구성 요소 |
| docker-buildx-plugin | BuildKit 기반 빌드 도구 |
| docker-compose-plugin | Compose CLI 플러그인 |

> [!WARNING]
> 운영 환경에서 기존 docker.io, containerd, runc 등을 제거할 경우 기존 워크로드나 Kubernetes에 영향을 줄 수 있다. 실습 VM과 실제 운영 서버를 구분하고 패키지 의존 관계를 확인한다.

```bash {class="copy-code"}
# Ubuntu 실습 노드: 현재 OS 및 설치된 패키지 확인
cat /etc/os-release
dpkg --print-architecture
dpkg-query -W docker-ce docker.io containerd containerd.io runc 2>/dev/null
```

공식 Ubuntu 설치 문서의 GPG 키와 apt 저장소 등록 절차를 사용하고, 지원되는 OS 버전과 CPU 아키텍처인지 확인한다. GPG(GNU Privacy Guard)는 패키지 저장소 서명 검증에 사용하는 도구다. 저장소 등록 후 설치할 패키지 버전을 확인한다.

```bash
# 공식 apt 저장소 등록이 완료된 전용 실습 VM에서
apt-cache policy docker-ce
apt-cache madison docker-ce
sudo apt-get update
sudo apt-get install docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin
```

실제 운영에서는 설치 시점의 최신 패키지를 무조건 선택하기보다 검증한 호환 버전을 기록한다. 설치 후 다음 명령으로 데몬과 클라이언트 상태를 확인한다.

```bash
sudo systemctl status docker --no-pager
sudo docker version
sudo docker info
sudo docker run --rm hello-world
```

`hello-world` 실행은 이미지 다운로드와 간단한 컨테이너 실행을 확인한다. 이 성공만으로 모든 애플리케이션 이미지, 저장소, 방화벽, 운영 보안이 정상이라고 단정하지 않는다.

## 9. apt/dpkg 잠금 장애와 권한 관리

Docker 설치 중 unattended-upgrade가 dpkg 잠금을 보유해 설치가 지연되었다. unattended-upgrade는 Ubuntu에서 자동 업데이트를 수행하는 구성 요소다. 잠금은 동시에 여러 프로세스가 패키지 데이터베이스를 변경하지 못하게 하는 장치다.

```bash
# 잠금 보유 프로세스와 패키지 상태 확인
ps -ef | grep '[u]nattended'
sudo lsof /var/lib/dpkg/lock-frontend
sudo dpkg --audit
```

당시 실습에는 잠금 프로세스를 강제 종료하고 dpkg 설정을 복구한 기록이 있다. 일반적인 운영 절차에서는 정상적인 업데이트가 종료될 때까지 기다리는 것이 우선이다. 강제 종료는 해당 프로세스가 정말 멈췄는지 판단하고 복구 계획을 마련한 뒤 승인된 범위에서만 고려한다.

```bash
# 다른 패키지 관리 프로세스가 종료된 뒤, 중단된 설정 작업이 있는 경우
sudo dpkg --configure -a
sudo apt-get update
```

> [!WARNING]
> 잠금 파일을 임의로 삭제하거나 여러 apt 명령을 병렬로 실행하지 않는다. 복구 이후 패키지 상태 및 Docker 서비스 상태를 다시 확인한다.

수업에서는 실습 사용자를 docker 그룹에 추가해 sudo 없이 Docker 명령을 사용할 수 있도록 했다. 일반적인 rootful Docker에서 이 그룹은 Docker 소켓을 통해 호스트의 높은 권한으로 이어질 수 있다. 따라서 단순 편의성을 위한 일반 사용자 권한으로 간주하면 안 된다.

```bash
# 관리자가 현재 계정 및 소켓 권한만 확인
id
getent group docker
ls -l /var/run/docker.sock
```

`usermod -aG docker 사용자명`의 -a는 기존 보조 그룹을 보존하며 추가한다는 의미다. 실제로 변경하려면 관리자의 승인과 대상 사용자 확인이 필요하다. 새 로그인 세션 또는 newgrp를 통해 변경된 그룹을 적용할 수 있다. Docker 소켓을 모든 사용자에게 쓰기 가능하게 변경하지 않는다. 보안 요구에 따라 Rootless Docker도 검토할 수 있지만 기존 실행 환경과의 차이를 확인해야 한다.

## 10. 첫 컨테이너 실행과 포트 매핑

![호스트 포트와 컨테이너 포트 연결](../../images/kt-cloud-bootcamp-20260605/port-publishing.svg)

당시 Ubuntu, nginx, httpd, mysql:5.7 이미지를 이용했다. nginx와 httpd는 각각 다른 호스트 포트를 통해 브라우저로 확인했고, MySQL은 호스트의 33061 포트를 컨테이너의 3306 포트로 매핑해 HeidiSQL에서 접속했다.

| 실습 대상 | 호스트 포트 | 컨테이너 포트 |
| --- | ---: | ---: |
| nginx | 8001 | 80 |
| httpd | 8002 | 80 |
| MySQL | 33061 | 3306 |

Port Publishing(포트 퍼블리싱)은 호스트의 포트에 들어온 트래픽을 컨테이너의 포트로 전달하는 설정이다. `-p 8001:80`의 왼쪽은 호스트 포트, 오른쪽은 컨테이너 포트다. 두 웹서버 모두 내부에서 80번을 사용해도 서로 다른 호스트 포트로 공개할 수 있다. 반대로 같은 호스트 주소와 포트를 두 컨테이너가 동시에 사용하려 하면 충돌할 수 있다.

```bash
# 로컬 전용 복습 예시: 검증한 이미지 참조를 사전 지정
docker run -d --name study-nginx \
  -p 127.0.0.1:8001:80 "$NGINX_IMAGE"

docker run -d --name study-httpd \
  -p 127.0.0.1:8002:80 "$HTTPD_IMAGE"

docker ps
docker port study-nginx
curl -fsS http://127.0.0.1:8001/
curl -fsS http://127.0.0.1:8002/
```

`NGINX_IMAGE`와 `HTTPD_IMAGE`는 미리 검증한 버전 또는 Digest 참조를 설정한 환경변수다. 위 예시는 격리된 Docker 호스트에서 실행하며 로컬 주소에 바인딩한다. Docker Engine 28.0.0 미만에서는 같은 L2 네트워크의 다른 호스트가 localhost에 공개한 포트에도 접근할 수 있었으므로 버전과 실제 노출 범위를 확인한다. 실제 원격 브라우저 접속이 필요하면 승인된 네트워크와 주소 바인딩, 방화벽 규칙을 검토한다. Docker의 패킷 필터링 규칙이 ufw와 상호 작용할 수 있으므로 호스트 방화벽 설정만 보고 외부 노출 여부를 추정하지 않는다.

| run 옵션 | 기능 |
| --- | --- |
| -d | 백그라운드 실행 |
| -i | 표준 입력 유지 |
| -t | 가상 터미널 할당 |
| --name | 컨테이너 이름 |
| -p | 호스트 포트 공개 |
| -e | 환경변수 전달 |
| --restart | 종료나 데몬 재시작 상황의 재시작 정책 |
| --rm | 종료 시 컨테이너 자동 제거 |

`--restart always`는 재시작 정책이지 애플리케이션 상태 점검이나 데이터 복구 기능이 아니다. 실행 프로세스가 살아 있어도 HTTP 요청에 응답하지 않을 수 있다. 수동으로 중지한 상태와 데몬 재시작 시의 정책 동작도 구분한다.

MySQL처럼 외부에 노출할 필요가 없는 서비스는 기본적으로 호스트 포트를 공개하지 않는 편이 적절하다. 당시 HeidiSQL 직접 접속 실습과 마지막 WordPress의 내부 DB 연결 실습은 서로 다른 구성이다.

## 11. Docker Runtime 내부 구조

![Docker CLI에서 Linux 커널까지의 실행 계층](../../images/kt-cloud-bootcamp-20260605/docker-runtime.svg)

Runtime(런타임)은 컨테이너 생성과 실행, 생명주기 관리에 필요한 실행 구성 요소다. 대표적인 Linux Docker Engine 환경에서는 CLI, dockerd, containerd, shim, runc가 서로 다른 역할을 수행한다.

| 구성 요소 | 역할 |
| --- | --- |
| Docker CLI | 사용자의 명령을 Engine API 요청으로 전달 |
| dockerd | Docker API, 이미지·네트워크·볼륨 등 관리 |
| containerd | 컨테이너 실행·이미지 등 런타임 생명주기 |
| containerd-shim | 컨테이너 프로세스와 상위 관리 프로세스 연결 |
| runc | OCI 규격을 이용한 Linux 컨테이너 생성·실행 |
| Linux Kernel | Namespace, cgroup, 파일시스템 등 실제 기능 |

OCI(Open Container Initiative, 오씨아이)는 컨테이너 이미지와 런타임 등 상호 운용 규격을 정의하는 프로젝트다. runc는 OCI 런타임 규격을 구현하는 대표적인 저수준 런타임이다. 런타임 종류와 containerd 플러그인 구성에 따라 세부 프로세스 구조가 달라질 수 있다.

```bash
# 실행 호스트에서 관련 프로세스와 설정 확인
docker info
ps -eo pid,ppid,comm,args | grep -E '[d]ockerd|[c]ontainerd|[r]unc'
```

runc가 장기간 실행되는 프로세스로 반드시 표시되는 것은 아니다. 일반적인 구조에서 컨테이너 생성·시작 등 요청 처리 후 종료될 수 있으며 shim이 컨테이너 프로세스 관리에 관여한다.

Kubernetes는 CRI(Container Runtime Interface, 씨알아이)를 통해 호환되는 컨테이너 런타임과 통신한다. Docker Engine 자체를 Kubernetes가 항상 직접 사용하는 것은 아니며 containerd나 CRI-O 같은 런타임을 사용할 수 있다. 이 내용은 이후 Kubernetes 학습과의 연결 설명이며 당시 Kubernetes 클러스터를 구축한 결과는 아니다.

## 12. Namespace와 커널 공유

![Namespace에 의한 프로세스 관점 분리](../../images/kt-cloud-bootcamp-20260605/linux-namespaces.svg)

Namespace(네임스페이스)는 Linux에서 특정 커널 자원의 관점을 분리하는 기능이다. 컨테이너마다 프로세스 목록, 네트워크 인터페이스, 파일시스템 마운트 등 일부 자원을 독립된 것처럼 볼 수 있게 한다.

| Namespace | 분리하는 관점 |
| --- | --- |
| PID | 프로세스 ID 공간 |
| NET | 네트워크 인터페이스·라우팅 등 |
| MNT | 파일시스템 마운트 |
| UTS | 호스트명·도메인명 |
| IPC | 프로세스 간 통신 자원 |
| USER | 사용자·그룹 ID 매핑 |

PID(Process Identifier, 피아이디)는 프로세스를 식별하는 숫자다. 같은 프로세스가 호스트와 컨테이너 내부에서 서로 다른 PID로 보일 수 있다. UTS Namespace는 hostname 등 식별 정보를 분리하지만 커널 자체를 별도로 제공하지는 않는다.

당시 rockylinux:8 컨테이너의 `uname -a`에서 Ubuntu 실습 호스트의 커널 정보가 나타났다. 컨테이너의 사용자 공간은 Rocky이고 실제 실행하는 커널은 Ubuntu 호스트의 Linux 커널이기 때문이다.

```bash
# 실행 호스트
uname -r
cat /etc/os-release

# 격리된 실습 환경의 Rocky 컨테이너
docker run --rm rockylinux:8 sh -c 'cat /etc/os-release; uname -r'
```

`/etc/os-release`는 배포판 사용자 공간의 식별 정보를 제공하고 `uname -r`은 현재 시스템 호출을 처리하는 커널 버전을 보여준다. 이 코드는 수업 내용을 비교하기 위한 재현 예시이며 실제 이번 작성 작업에서 실행하지 않았다.

컨테이너 내부 root가 항상 호스트의 모든 권한을 갖는 것은 아니지만 rootful Docker의 컨테이너 root UID는 호스트 UID 0에 대응할 수 있다. Linux capabilities, User Namespace, seccomp, AppArmor·SELinux, 마운트 및 네트워크 정책 등 여러 경계가 함께 작용한다. privileged 모드나 Docker 소켓·호스트 루트 디렉터리 마운트는 격리를 크게 약화시킬 수 있다.

## 13. cgroup과 자원 사용량 관리

![여러 컨테이너의 CPU 및 메모리 제한](../../images/kt-cloud-bootcamp-20260605/cgroup-limits.svg)

cgroup(Control Groups, 씨그룹)은 Linux에서 프로세스 그룹의 자원 사용을 계측하고 제어하는 기능이다. Namespace가 무엇을 볼 수 있는지 분리한다면 cgroup은 얼마나 자원을 사용할 수 있는지를 관리한다.

```bash
# 사전에 검증한 이미지로 제한된 실습 컨테이너 실행
docker run -d --name limited-web \
  --cpus 0.5 --memory 256m --pids-limit 128 \
  -p 127.0.0.1:8003:80 "$NGINX_IMAGE"

docker stats --no-stream limited-web
docker inspect --format '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}}' limited-web
```

| 옵션 | 의미 |
| --- | --- |
| --cpus 0.5 | CPU 사용량을 제한하는 설정 |
| --memory 256m | 메모리 사용 상한 |
| --pids-limit 128 | 프로세스 수 제한 |
| docker stats | 실제 자원 사용 현황 조회 |

OOM(Out Of Memory, 오오엠)은 메모리 부족 상황을 뜻한다. 메모리 제한을 초과한 프로세스는 커널의 OOM 처리에 의해 종료될 수 있다. 제한값만 설정한다고 안정성이 확보되지는 않는다. 서비스의 정상 사용량과 피크 사용량을 측정한 뒤 한도를 정해야 한다.

기본적으로 제한을 명시하지 않은 컨테이너는 호스트 정책이 허용하는 자원을 많이 사용할 수 있다. cgroup v1/v2에 따라 호스트에서 확인하는 경로와 파일 형식도 달라진다. 실제 상태는 docker info 및 해당 호스트의 cgroup 설정을 기준으로 확인한다.

## 14. 이미지 이름, 태그, ID와 Digest

![같은 이미지에 여러 태그가 붙는 구조](../../images/kt-cloud-bootcamp-20260605/image-tag-identity.svg)

Tag(태그)는 이미지 이름의 버전이나 배포 대상을 나타내는 참조다. 수업에서 mysql:5.7에 다른 로컬 태그를 붙이자 두 이름의 IMAGE ID가 같게 표시되었다. 태그를 추가한 것이지 이미지 데이터를 한 벌 더 복사한 것은 아니다.

```bash
# 수업의 태그 개념을 재현하는 예제
docker image ls
docker tag mysql:5.7 study-db:historical
docker image ls mysql
docker image ls study-db
```

이 예제는 당시 이미지가 로컬에 존재할 때 태그 구조를 확인하기 위한 것이며 MySQL 5.7을 새 운영 환경에 설치하라는 의미가 아니다. 버전이 오래된 이미지에 보안 업데이트가 제공되는지 확인해야 한다.

```text
registry.example.invalid/team/web:release
| registry | namespace / repository | tag |

registry.example.invalid/team/web@sha256:<검증된 digest>
```

Registry(레지스트리)는 이미지를 저장하고 조회하는 서비스다. Repository(리포지터리)는 특정 이미지 이름 아래 여러 참조를 관리하는 공간이다. Digest(다이제스트)는 이미지 매니페스트 등 콘텐츠의 해시를 기반으로 특정 콘텐츠를 식별한다.

| 구분 | 의미 |
| --- | --- |
| Repository:tag | 사람이 쓰는 변경 가능한 참조 |
| IMAGE ID | 로컬 이미지의 식별 정보 |
| RepoDigest | Registry 매니페스트 등 콘텐츠의 Digest 참조 |
| Container ID | 이미지에서 생성한 개별 컨테이너 식별자 |

Docker 이미지 ID와 Registry Digest가 항상 같은 해시라는 뜻은 아니다. 멀티플랫폼 이미지의 인덱스 Digest와 특정 플랫폼 매니페스트 Digest도 구별해야 한다. `latest`는 최신 버전을 자동 보장하는 특별한 규칙이 아니라 기본적으로 사용되는 태그 이름이다. 재현 가능한 운영 배포에서는 검증한 버전과 필요한 경우 Digest를 함께 기록하고 업데이트 시 다시 검증한다.

## 15. 이미지 Layer와 컨테이너 쓰기 계층

![여러 read-only 이미지 계층의 공유](../../images/kt-cloud-bootcamp-20260605/image-layers.svg)

Layer(레이어)는 이미지 파일시스템의 변경 집합이다. 여러 이미지가 공통된 계층을 공유할 수 있어 매번 동일한 파일들을 새로 내려받지 않아도 된다. 수업에서 ISO와 qcow2 같은 VM 관련 이미지 형식과 비교하여 Docker의 계층 구조를 학습했다.

Docker 이미지의 각 파일시스템 레이어는 일반적으로 읽기 전용으로 사용된다. 컨테이너를 생성하면 이미지 위에 해당 컨테이너가 사용할 쓰기 가능한 계층이 추가된다.

![Copy-on-write와 컨테이너별 쓰기 계층](../../images/kt-cloud-bootcamp-20260605/container-writable-layer.svg)

Copy-on-write(카피 온 라이트)는 공유 중인 파일을 변경해야 할 때 별도의 쓰기 영역에 변경 내용을 반영하는 방식이다. 동일 이미지에서 시작한 컨테이너 A와 B가 각각 다른 파일을 변경해도 각 컨테이너의 쓰기 계층에 저장될 수 있다.

| 동작 | 일반적인 파일 데이터 변화 |
| --- | --- |
| docker pull | 필요한 이미지 콘텐츠 다운로드 |
| docker tag | 같은 이미지에 참조 추가 |
| docker create / run | 컨테이너 쓰기 계층 생성 |
| docker stop | 프로세스 중지, 컨테이너 상태 유지 |
| docker rm | 컨테이너 쓰기 계층 제거 |
| 이미지 재빌드 | 새로운 이미지 구성·레이어 생성 |

이미지 목록에서 같은 크기를 가진 태그가 두 줄 표시되어도 그 용량을 단순 합산하면 실제 디스크 사용량과 다를 수 있다. 공유 레이어가 존재하기 때문이다.

```bash
docker image ls
docker image history "$NGINX_IMAGE"
docker image inspect --format '{{.Id}} {{json .RepoDigests}}' "$NGINX_IMAGE"
docker system df -v
```

`docker image history`는 이미지 빌드 이력 및 레이어 관련 정보를 이해하는 데 도움이 되지만 모든 내부 파일의 완전한 목록은 아니다. 빌드 과정에 비밀정보를 포함하면 이미지 레이어나 빌드 기록에 남을 수 있다. 후속 레이어에서 파일을 삭제하더라도 이전 레이어에 있던 내용이 배포물에서 제거되었다고 가정하면 안 된다.

Dockerfile은 이미지 생성 과정을 정의하는 파일이다. COPY는 빌드 컨텍스트 등의 파일을 이미지에 넣는 데 사용하며, ADD는 추가적인 기능을 제공한다. 원본 이미지의 내부 저장 디렉터리를 직접 수정하는 것이 아니라 Dockerfile을 변경하고 재빌드하는 방식으로 관리한다. Dockerfile 상세 실습은 이후 학습 범위다.

## 16. OverlayFS와 실제 저장 위치

OverlayFS(오버레이 에프에스)는 여러 디렉터리 계층을 하나의 파일시스템 뷰로 결합하는 Linux 기능이다. Docker의 classic overlay2 드라이버에서 하위 이미지 계층과 상위 쓰기 계층을 합친 merged 뷰를 컨테이너에 제공한다.

| 항목 | 설명 |
| --- | --- |
| lowerdir | 읽기 전용 하위 계층 |
| upperdir | 변경 사항이 저장되는 상위 계층 |
| merged | 컨테이너에서 보는 합쳐진 뷰 |
| workdir | OverlayFS의 내부 작업 디렉터리 |

당시 수업에서는 /var/lib/docker 아래의 rootfs/overlayfs 관련 경로를 확인하는 기록이 있다. 이 경로를 모든 Docker 환경의 고정 저장 위치로 외우면 안 된다. Docker Engine 29.0 이후 신규 설치의 기본 이미지 저장 방식은 containerd image store이며 snapshotter를 사용한다. 기존 설치의 업그레이드나 사용자 설정에 따라 classic overlay2가 유지될 수 있다.

```bash
docker info
docker info --format '{{.DockerRootDir}}'
docker info --format '{{.Driver}}'
docker system df
```

containerd image store 구성에서는 이미지 콘텐츠와 스냅샷이 /var/lib/containerd 등 별도 위치에 저장될 수 있으며 data-root나 containerd 설정을 변경한 환경도 존재한다. 실제 드라이버와 구성은 명령 결과 및 공식 문서로 확인한다. 내부 저장 디렉터리를 수동으로 삭제하거나 수정하면 이미지와 컨테이너 메타데이터가 불일치할 수 있으므로 Docker의 관리 명령을 사용한다.

## 17. 컨테이너 접속: run, exec, attach

![exec와 attach의 프로세스 연결 차이](../../images/kt-cloud-bootcamp-20260605/exec-attach.svg)

수업에서는 Rocky 컨테이너를 실행한 뒤 shell에 접속하고 hostname, ping, uname 등의 명령을 확인했다. 처음 잘못된 이미지 이름으로 pull access denied가 발생했고 rockylinux:8을 이용했다. 이미지 이름 오류와 Registry 인증 문제는 별도로 조사해야 한다.

```bash
docker run -it --name rocky-study rockylinux:8 /bin/bash
```

위 명령은 컨테이너를 만들고 bash를 실행한다. 내부 shell에서 hostname과 uname으로 상태를 확인한다. 이미지에 ping, ip, systemctl 등 명령이 반드시 설치되어 있다는 보장은 없다. 명령을 찾지 못한 결과가 곧 네트워크 장애나 Docker 장애를 뜻하는 것은 아니다.

| 명령 | 동작 |
| --- | --- |
| docker run | 새 컨테이너 생성 및 실행 |
| docker start | 중지된 기존 컨테이너 시작 |
| docker exec | 실행 중인 컨테이너에 새 프로세스 실행 |
| docker attach | 기존 주 프로세스의 입출력에 연결 |
| Ctrl+P, Ctrl+Q | 지원되는 터미널 연결에서 detach |

```bash
docker ps -a
docker exec -it rocky-study /bin/bash
docker attach rocky-study
```

Exec(이그젝)는 실행 중인 컨테이너에서 새로운 명령을 실행한다. Attach(어태치)는 이미 실행 중인 컨테이너 주 프로세스의 입출력에 연결한다. 주 프로세스가 shell인 경우 해당 shell에서 exit를 실행하면 컨테이너가 종료될 수 있다. exec로 시작한 별도 shell을 종료하는 경우에는 일반적으로 주 프로세스가 계속 실행된다. attach에서 Ctrl+C 등의 신호 전달 여부도 실행 옵션과 프로세스 특성에 따라 달라진다.

실습에서는 Exited (127) 상태도 확인했다. 127은 일반적으로 shell에서 명령을 찾지 못했을 때의 종료 코드다. 다만 종료 코드만으로 정확한 원인을 확정할 수는 없고 실행 명령과 로그를 함께 확인한다.

## 18. 컨테이너 생명주기와 정리 범위

![컨테이너 상태 전이](../../images/kt-cloud-bootcamp-20260605/container-lifecycle.svg)

컨테이너는 단순히 실행 중인 프로세스만을 뜻하지 않는다. Docker는 생성되었지만 시작하지 않은 컨테이너, 실행 중인 컨테이너, 종료된 컨테이너 등 여러 상태를 관리한다.

```bash
docker ps
docker ps -a
docker inspect --format '{{.State.Status}} {{.State.ExitCode}}' rocky-study
docker logs --tail 50 rocky-study
```

| 조작 | 의미 | 데이터 영향 |
| --- | --- | --- |
| stop | 정상 종료 신호 후 필요 시 강제 종료 | 쓰기 계층 유지 |
| start | 기존 컨테이너 재실행 | 기존 쓰기 계층 사용 |
| restart | 중지 후 다시 실행 | 일반적으로 쓰기 계층 유지 |
| rm | 중지된 컨테이너 제거 | 쓰기 계층 제거 |
| rm -f | 실행 중 컨테이너도 강제 제거 | 데이터 손실 위험 |

실습에서 실행 중인 컨테이너를 바로 rm 하려다가 오류가 발생했다. 일반적인 정리 방법은 애플리케이션이 정상 종료할 시간을 주고 상태를 확인한 뒤 제거하는 것이다.

```bash
# 전용 실습 컨테이너임을 확인한 경우에만
docker inspect --format '{{.Name}} {{.State.Status}} {{json .Mounts}}' rocky-study
docker stop rocky-study
docker rm rocky-study
```

수업에서는 명령 치환을 이용해 전체 컨테이너 ID를 모아 정리하는 방법도 학습했다. `docker container ls -aq`는 모든 컨테이너 ID를 출력하므로 범위가 넓다. 이를 강제 삭제 명령과 무조건 결합하면 DB·서비스 컨테이너까지 삭제할 수 있다. 실무에서는 이름, ID, 소유권 태그, 볼륨 및 실행 중인 워크로드를 먼저 확인하며 일괄 삭제 명령은 그대로 제공하지 않는다.

Named Volume은 일반적인 컨테이너 제거와 수명주기가 분리되어 있지만 volume prune 또는 명시적 볼륨 삭제 등으로 지워질 수 있다. 익명 볼륨의 처리도 실행 옵션에 따라 달라진다. 데이터베이스를 정리하기 전 백업과 복원 검증을 별도로 수행한다.

## 19. Docker Hub와 Registry 인증

![Registry 이미지 이름 지정과 인증·Push 흐름](../../images/kt-cloud-bootcamp-20260605/registry-push.svg)

Docker Hub는 이미지를 저장하고 배포할 수 있는 대표적인 Registry 서비스다. 이번 수업에서는 Docker Hub Repository를 생성하고 로컬 nginx 이미지에 해당 Repository를 가리키는 태그를 붙였다.

| 단계 | 작업 |
| --- | --- |
| Repository 준비 | 소유권·공개 범위·권한 확인 |
| 로컬 이미지 선택 | 이미지 ID와 출처 확인 |
| Tag 지정 | Registry의 경로와 태그에 맞춤 |
| 인증 | 승인된 사용자 또는 서비스 계정 |
| Push | 업로드 및 Digest 확인 |
| 검증 | Registry 화면과 로컬 기록 대조 |

처음 Push할 때 insufficient_scope: authorization failed 오류가 발생했다. 로그인에 성공했는지와 해당 Repository에 Push할 권한이 있는지는 별개다.

PAT(Personal Access Token, 피에이티)은 계정의 비밀번호 대신 사용할 수 있는 제한된 접근 토큰이다. 수업에서는 PAT를 발급해 Docker CLI 인증에 사용한 뒤 Push 성공을 확인했다. 실제 계정명과 토큰, 실습 Repository 주소는 공개하지 않는다.

```bash
# 사전에 지정한 전용 Registry, Repository와 이미지 참조를 사용
# 터미널에서 승인된 토큰을 직접 입력하는 방식
docker login --username "$REGISTRY_USER" "$REGISTRY_HOST"
docker tag "$SOURCE_IMAGE" "$TARGET_IMAGE"
docker push "$TARGET_IMAGE"
```

토큰을 명령행 인자로 직접 전달하거나 Git 저장소에 넣지 않는다. 자동화에서는 승인된 Secret 저장소에서 값을 가져와 --password-stdin 또는 해당 플랫폼의 인증 기능을 사용한다. 일반적인 Docker 자격 증명 설정 파일은 적절한 credential helper가 없으면 안전한 암호화 저장을 보장하지 않는다. 운영 토큰은 최소 권한·만료 정책·폐기 절차를 둔다.

AAA는 Authentication(인증), Authorization(인가), Accounting(사용 기록 및 책임 추적)을 뜻한다. 인증은 누구인지, 인가는 어떤 행위가 허용되는지, Accounting은 행위와 사용 내역을 어떻게 기록하는지에 관한 개념이다. Registry의 과금과 사용량 정책은 Accounting과 관련될 수 있지만 AAA의 Accounting을 단순히 결제 요금이라고만 설명하는 것은 부정확하다.

## 20. Push 결과와 Layer 재사용

![Registry에서 공통 Layer가 재사용되는 흐름](../../images/kt-cloud-bootcamp-20260605/registry-layer-reuse.svg)

수업에서 Push 결과에 Mounted from library/nginx 메시지가 나타났다. Registry가 이미 보유한 콘텐츠를 조건에 따라 다른 Repository에서 재사용하도록 처리한 것이다. 모든 레이어를 네트워크로 다시 업로드할 필요가 없을 수 있다.

| Push 출력 또는 상태 | 해석 |
| --- | --- |
| Layer already exists | 해당 콘텐츠가 이미 존재할 수 있음 |
| Mounted from | 다른 Repository 콘텐츠 재사용 |
| Pushed | 해당 레이어 업로드 완료 |
| digest | 게시된 매니페스트 등 콘텐츠 참조 |
| insufficient_scope | 해당 작업 권한 부족 가능성 |

Push 성공은 지정한 Registry에 이미지 참조가 등록되었음을 확인하는 단계다. 모든 플랫폼에서 실행이 정상인지, 이미지에 취약점이나 비밀정보가 없는지까지 검증한 것은 아니다. 이후 배포에서는 이미지 서명, SBOM(Software Bill of Materials, 소프트웨어 구성 명세), 취약점 검사 및 배포 승인 같은 절차를 연결할 수 있다.

수업에서는 temporary 태그가 Docker Hub 화면에서 등록된 것을 확인했다. 현재 해당 Repository가 존재하는지나 공개 상태가 유지되는지는 이번 기록에서 다시 조회하지 않았다.

## 21. WordPress와 MySQL 멀티 컨테이너 구성

![WordPress와 MySQL의 역할 및 내부 연결](../../images/kt-cloud-bootcamp-20260605/wordpress-mysql-network.svg)

마지막 실습은 WordPress와 MySQL을 별개 컨테이너로 실행해 웹 애플리케이션과 데이터베이스를 연결하는 것이었다. WordPress는 웹 요청을 처리하고 MySQL은 사이트 데이터 저장을 담당한다.

| 대상 | 당시 실습 |
| --- | --- |
| DB 이미지 | mysql:5.7 |
| Web 이미지 | wordpress |
| DB 포트 | 컨테이너 내부 3306, 호스트 포트 미공개 |
| Web 포트 | 호스트 8888 → 컨테이너 80 |
| 연결 | 기본 Bridge Network의 --link |
| 저장 | WordPress /var/www/html에 Named Volume |

Bridge Network(브리지 네트워크)는 동일 Docker 호스트에 연결된 컨테이너 사이의 네트워크를 제공하는 방식이다. DB 컨테이너에 -p 옵션을 사용하지 않았어도 같은 네트워크에 연결된 Web 컨테이너가 DB 서비스 포트에 접근할 수 있다. 이것이 DB가 호스트나 다른 모든 컨테이너로부터 완전히 격리되었다는 뜻은 아니다.

당시 사용한 `--link wpdb:mysqldb`는 기존 기본 bridge 연결 방식이다. 원본에는 WordPress의 DB 호스트 변수로 wpdb가 사용된 기록도 있어 연결 별칭과 일치하지 않는 부분이 있다. 공식 문서에 따르면 legacy link는 지정 별칭 외에도 조건에 따라 연결 대상의 컨테이너 이름과 hostname을 /etc/hosts에 등록할 수 있다. 따라서 두 값이 다르다는 이유만으로 당시 연결이 실패했다고 판단하지 않는다. 설치 화면이 나타났다는 실제 관찰을 유지하되 어느 이름 해석 경로로 연결되었는지까지 증명된 것으로 보지 않는다. 2026년 12월 4일 확인한 Docker 공식 문서에서는 legacy link가 권장되지 않는 기존 기능이며, 특히 legacy link가 제공하는 환경변수는 Engine 28.4에서 폐기 예정으로 지정되어 29.0에서 기본 비활성화되었고 30.0에서 제거될 예정이다. 이 일정은 --link 기능 전체의 제거 일정과 구분한다.

사용자 정의 bridge 네트워크에서는 Docker의 내장 DNS를 이용해 컨테이너 이름이나 지정한 네트워크 별칭으로 연결할 수 있다. 새 구축에서는 legacy link 대신 명시적인 네트워크를 사용하는 편이 관리하기 쉽다.

## 22. 사용자 정의 Network와 데이터베이스 권한

당시 MySQL 5.7 및 DB root 계정을 이용한 학습 방식은 원본 그대로 설명하되 신규 구축에서는 지원되는 MySQL 릴리스와 애플리케이션 전용 계정을 검토한다. MySQL 8.4는 LTS(Long-Term Support, 장기 지원) 계열의 예다. 기존 5.7 데이터 디렉터리를 8.4 컨테이너에 바로 연결하지 않는다. MySQL 공식 업그레이드 경로는 5.7에서 8.0을 거쳐 8.4로 이동하는 방식이며, 각 단계의 지원 버전과 사전 점검 및 백업·복원을 확인해야 한다.

아래는 새로운 격리 실습 환경에서 CLI로 구성하는 보완 예시다. 원본에서 실제로 사용한 --link 실습과 구분한다. Docker 호스트에 승인된 이미지 참조, 전용 비밀 파일 두 개를 준비해야 한다. 비밀 파일의 읽기 권한은 서비스의 실행 사용자와 필요한 범위에 맞게 제한한다.

```bash
# 새 전용 네트워크와 데이터 볼륨
docker network create study-wp-net
docker volume create study-wp-db-data
docker volume create study-wp-files
```

```bash
# MYSQL_IMAGE: 검증한 지원 버전 또는 Digest
# WP_ROOT_SECRET, WP_APP_SECRET: Docker 호스트의 절대 파일 경로
docker run -d --name study-db \
  --network study-wp-net \
  --mount type=volume,src=study-wp-db-data,dst=/var/lib/mysql \
  --mount "type=bind,src=$WP_ROOT_SECRET,dst=/run/secrets/db-root,readonly" \
  --mount "type=bind,src=$WP_APP_SECRET,dst=/run/secrets/db-app,readonly" \
  -e MYSQL_ROOT_PASSWORD_FILE=/run/secrets/db-root \
  -e MYSQL_DATABASE=wordpress \
  -e MYSQL_USER=wp_app \
  -e MYSQL_PASSWORD_FILE=/run/secrets/db-app \
  "$MYSQL_IMAGE"
```

이 예시는 MySQL 공식 이미지의 _FILE 지원을 이용해 비밀값을 직접 명령행에 포함하지 않는다. 호스트 파일의 접근 권한과 컨테이너 내부 접근 권한을 검증해야 하며 Docker 관리자 권한이 있는 사용자에게까지 비밀을 감추는 보안 경계는 아니다. MySQL의 초기화용 환경변수는 일반적으로 비어 있는 데이터 디렉터리를 최초 초기화할 때 동작한다. 기존 볼륨을 사용하면 값 변경만으로 DB 계정 비밀번호가 자동 변경되지 않을 수 있다.

DB 컨테이너의 프로세스가 시작된 뒤 실제 연결을 받을 준비가 될 때까지 확인한다. 시작 순서와 준비 완료는 다르다.

```bash
docker logs --tail 50 study-db
# 컨테이너 내부에서 전용 사용자로 인증 및 쿼리 확인
docker exec -it study-db mysql -u wp_app -p -D wordpress -e 'SELECT 1;'
```

`-p` 뒤에 비밀번호를 직접 붙이지 않고 프롬프트에 입력한다. 이 명령으로 DB 계정의 로컬 쿼리 접근을 확인할 수 있으나 다른 컨테이너에서의 연결 검증은 별도다.

```bash
# WORDPRESS_IMAGE: 검증한 공식 Apache 계열 WordPress 이미지 참조
docker run -d --name study-wp \
  --network study-wp-net \
  -p 127.0.0.1:8888:80 \
  --mount type=volume,src=study-wp-files,dst=/var/www/html \
  --mount "type=bind,src=$WP_APP_SECRET,dst=/run/secrets/db-app,readonly" \
  -e WORDPRESS_DB_HOST=study-db:3306 \
  -e WORDPRESS_DB_USER=wp_app \
  -e WORDPRESS_DB_PASSWORD_FILE=/run/secrets/db-app \
  -e WORDPRESS_DB_NAME=wordpress \
  "$WORDPRESS_IMAGE"
```

DB root 비밀 파일은 Web 컨테이너에 마운트하지 않는다. DB의 앱 계정은 해당 데이터베이스에 필요한 권한만 부여받도록 구성한다. 이 예제는 학습용이며 공개 인터넷 서비스로 운영하려면 TLS, 백업, 이미지 업데이트, 접근 통제, 상태 점검, 자원 제한 등을 추가로 설계해야 한다.

## 23. Volume과 Bind Mount

![컨테이너 쓰기 계층, Named Volume 및 Bind Mount 비교](../../images/kt-cloud-bootcamp-20260605/volume-bind-mount.svg)

Volume(볼륨)은 Docker가 관리하는 영속 데이터 저장 공간이다. Bind Mount(바인드 마운트)는 Docker 호스트의 지정된 경로를 컨테이너에 연결한다. 둘 다 컨테이너 쓰기 계층 외부에 데이터를 저장할 수 있지만 관리 책임과 경로 지정 방법이 다르다.

| 구분 | Named Volume | Bind Mount |
| --- | --- | --- |
| 관리 | Docker | 호스트 경로 관리자 |
| 지정 | 볼륨 이름 | 호스트 파일·디렉터리 |
| 대표 용도 | 서비스 데이터 보존 | 개발 파일, 설정, 승인된 파일 연결 |
| 주의 | 명시 삭제, 백업·복원 | 호스트 파일 변경·권한·경로 결합 |

```text
-v study-wp-files:/var/www/html
-v /srv/study-config:/etc/study-config:ro
```

첫 번째는 이름이 있는 볼륨, 두 번째는 호스트 절대 경로에 대한 읽기 전용 Bind Mount 예시다. --mount를 이용하면 type, source, target을 더 명시적으로 표현할 수 있다.

당시 WordPress의 웹 파일 경로에 Named Volume을 연결했다. 이 사실은 WordPress 웹 파일의 저장 공간을 분리했다는 의미이지 DB 데이터 백업이나 복구 시험까지 완료했다는 의미는 아니다. 위 보완 예제에서는 웹 파일과 MySQL 데이터 디렉터리를 서로 다른 Named Volume에 저장한다.

```bash
docker volume ls
docker volume inspect study-wp-files
docker volume inspect study-wp-db-data
docker inspect --format '{{json .Mounts}}' study-db
docker inspect --format '{{json .Mounts}}' study-wp
```

데이터베이스가 실행 중인 상태에서 파일을 단순 복사하면 일관성 있는 백업이 되지 않을 수 있다. DB의 백업 도구 또는 적절한 스냅샷 절차를 사용하고 복원 시험을 수행한다. 볼륨 마운트 자체는 백업이 아니다. 호스트 장애나 볼륨 삭제에 대비하여 별도의 백업 위치도 필요하다.

## 24. WordPress 접속과 장애 확인

수업 마지막에 브라우저에서 WordPress 설치 페이지를 확인했다. 호스트 8888 포트에서 웹 컨테이너에 도달하고 초기 설치 단계가 표시되었다는 관찰이다. 설치 완료, 관리자 로그인, 데이터 작성, 컨테이너 재생성 후 데이터 유지까지 확인했다는 기록은 없다.

```bash
docker ps --filter name=study-wp
docker ps --filter name=study-db
docker network inspect study-wp-net
docker port study-wp
docker logs --tail 50 study-wp
curl -sS -o /dev/null -w '%{http_code}\n' \
  http://127.0.0.1:8888/wp-admin/install.php
```

로그에는 내부 경로나 인증 관련 정보가 포함될 수 있으므로 그대로 외부에 공개하지 않는다. HTTP 상태는 성공적인 페이지 전달의 일부 증거다. 로그인 및 실제 DB 쓰기 검증과는 구분한다.

| 증상 | 조사 순서 |
| --- | --- |
| 브라우저 연결 불가 | 컨테이너 상태, 포트 바인딩, 호스트 방화벽 |
| DB hostname 해석 실패 | Network 연결, 서비스 이름, DNS |
| Access denied | 앱 계정, 비밀번호, DB 권한, 기존 볼륨 초기화 상태 |
| DB connection refused | DB 준비 여부, 3306 리스너, 내부 네트워크 |
| 설정 변경 미반영 | 환경변수·마운트·기존 구성 파일 |
| 데이터가 사라짐 | 실제 Mounts, 볼륨 존재 여부, 백업·복원 |

Docker 명령의 성공, 컨테이너 Up 상태, 애플리케이션 준비 완료, HTTP 응답, DB 연결·쓰기 및 데이터 보존은 각각 다른 검증 단계다. Docker Compose는 이후 여러 컨테이너, 네트워크, 볼륨의 선언적 구성을 관리하는 도구로 연결할 수 있다. 이번 원본의 실행 방식은 CLI이며 Compose를 이용해 동일 서비스를 배포했다고 기록하지 않는다.

## 25. 오늘의 실습 결과와 검증 경계

| 학습 범위 | 원본 기록에서 확인한 내용 |
| --- | --- |
| AWS 네트워크·EC2 | VPC/Subnet, IGW/Route Table, 보안 그룹, Key Pair, EC2 실습 |
| SSH | Public IP를 이용한 실제 접속 기록 |
| 리소스 정리 | EC2·Key Pair·Security Group·VPC 관련 삭제 기록 |
| Docker 설치 | apt 잠금 장애 복구 및 설치·권한 설정 |
| Web 컨테이너 | nginx 8001, httpd 8002 포트로 브라우저 접속 |
| DB 컨테이너 | MySQL 5.7, 호스트 33061, HeidiSQL 접속 |
| 커널 공유 | Rocky 사용자 공간에서 Ubuntu 호스트 커널 확인 |
| 이미지 | 동일 IMAGE ID에 태그 추가, 레이어 구조 학습 |
| 컨테이너 관리 | run, exec, attach, detach, stop, rm 및 오류 확인 |
| Registry | 인증·권한 오류 해결 후 Push, temporary 태그 및 레이어 재사용 관찰 |
| WordPress | MySQL 연결 구성, 8888 포트 설치 화면 확인 |
| 영속성 | WordPress 웹 파일 경로에 Named Volume 지정 |

이번 글의 보완 예제는 당시 기록의 오해를 줄이고 운영 관점에서 재현 방법을 이해하기 위한 것이다. 현재 AWS 자원 상태, Docker 이미지 버전의 모든 호환 조합, 실제 Ansible 및 Docker 명령 실행, WordPress 설치 완료, DB 쓰기와 복원 시험을 새로 확인한 것은 아니다.

4주차 학습 흐름은 Shell Script로 반복 작업을 자동화한 뒤 Ansible로 서버 구성과 AWS 인프라를 관리하고 Docker로 애플리케이션 실행 환경을 배포하는 단계까지 이어졌다. 이후에는 이미지를 직접 빌드하고 여러 컨테이너의 구성을 코드화하며 서비스 배포와 운영을 학습하는 방향으로 연결된다.

## 참고 자료

- [AWS - Internet gateway](https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html)
- [AWS - Add internet access to a subnet](https://docs.aws.amazon.com/vpc/latest/userguide/working-with-igw.html)
- [AWS - Delete a VPC](https://docs.aws.amazon.com/vpc/latest/userguide/delete-vpc.html)
- [Ansible - amazon.aws.ec2_vpc_subnet](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_vpc_subnet_module.html)
- [Ansible - amazon.aws.ec2_instance](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_instance_module.html)
- [Ansible - amazon.aws.ec2_security_group](https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_security_group_module.html)
- [Docker - Install Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [Docker - Linux post-installation](https://docs.docker.com/engine/install/linux-postinstall/)
- [Docker - Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/)
- [Docker - Port publishing and mapping](https://docs.docker.com/engine/network/port-publishing/)
- [Docker - Storage drivers](https://docs.docker.com/engine/storage/drivers/)
- [Docker - containerd image store](https://docs.docker.com/engine/storage/containerd/)
- [Docker - Container exec](https://docs.docker.com/reference/cli/docker/container/exec/)
- [Docker - Container attach](https://docs.docker.com/reference/cli/docker/container/attach/)
- [Docker - docker login](https://docs.docker.com/reference/cli/docker/login/)
- [Docker - Bridge network driver](https://docs.docker.com/engine/network/drivers/bridge/)
- [Docker - Legacy container links](https://docs.docker.com/engine/network/links/)
- [Docker - Volumes](https://docs.docker.com/engine/storage/volumes/)
- [Docker - Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/)
- [MySQL - LTS and Innovation releases](https://dev.mysql.com/doc/refman/8.4/en/mysql-releases.html)
- [MySQL - Upgrade paths](https://dev.mysql.com/doc/refman/8.4/en/upgrade-paths.html)
- [Docker Official Image - MySQL](https://hub.docker.com/_/mysql)
- [Docker Official Image - WordPress](https://hub.docker.com/_/wordpress)
