---
title: "08.10 - Terraform Lifecycle·Provisioner와 다중 인스턴스"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.10"
description: "OpenStack 자원의 변경·교체를 비교하고 User Data, Remote Exec, count로 서버 생성과 초기화를 자동화했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "daily"
study_date: "2026-08-10"
slug: "kt-cloud-bootcamp-20260810"
tags: ["Terraform", "OpenStack", "Lifecycle", "Provisioner"]
---

지난 실습 환경을 다시 생성한 뒤 Security Group, Flavor, Key Pair의 변경에 따라 인스턴스가 어떻게 달라지는지 확인했다. 서버 내부 초기화와 여러 서버를 반복 생성하는 방법까지 관리 범위를 넓혔다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Security Group도 코드로 관리하기

Lab2를 다시 적용하자 관리 리소스 7개가 생성됐다. 이전에는 사람이 만든 Security Group을 이름으로 참조했지만 이번에는 Terraform Resource로 선언하고 인스턴스에서 해당 값을 참조했다.

SSH·HTTP·ICMP를 허용하는 실습 정책은 기능 확인용이었다. 운영에서는 관리 포트를 승인된 관리망이나 Bastion 등 필요한 경로로 제한해야 한다.

## 2. Flavor 변경과 Nova Resize

Flavor는 Compute 자원의 CPU·RAM·Disk 규격이다. 실습에서 m1.medium을 m1.small로 변경하자 이미지가 요구하는 최소 Disk 20GB보다 작은 10GB 규격 때문에 Nova API가 HTTP 400으로 Resize를 거부했다.

오류에 나온 수치는 10,737,418,240 bytes와 21,474,836,480 bytes(각각 10GiB, 20GiB)였다. HCL 파싱 오류가 아니라 Nova가 이미지와 Flavor의 호환 조건을 검사하는 단계에서 거부한 것이다. OpenStack 인증 환경에서 아래처럼 이미지와 대상 Flavor의 정보를 조회해 비교할 수 있다.

~~~bash
openstack image show ubuntu
openstack flavor show 1
~~~

m1.large로 변경하면서 Confirm or Revert Resize/Migrate 상태를 거쳐 Active로 돌아오는 흐름을 확인했다. CPU와 RAM만 확인해서는 Right-Sizing을 판단할 수 없다. 이미지의 최소 Disk, 현재 저장소 및 서비스 중단 영향도 함께 고려해야 한다.

## 3. Lifecycle과 교체 영향

| 변경 | 관찰된 동작 |
| --- | --- |
| Security Group | 제자리 변경 |
| Flavor | Nova Resize |
| Key Pair | 인스턴스 교체 |

실제 `Unsupported block type` 오류는 `openstack_compute_instance_v2`의 닫는 중괄호 밖에 lifecycle을 작성하면서 발생했다. Resource 내부의 Network Block과 같은 깊이로 옮긴 뒤 정상적으로 설정을 처리하고 교체 실습을 이어 갔다. 인스턴스 정의 전체가 아닌 위치를 보여주는 발췌다.

~~~hcl
resource "openstack_compute_instance_v2" "ubuntu1" {
  # 인스턴스 및 네트워크 설정 생략
  lifecycle {
    create_before_destroy = true
  }
}
~~~

복습 시 초기화된 작업 디렉터리에서 `terraform validate`로 설정 오류를 점검하고, `terraform plan`으로 실제 교체 여부와 생성·삭제 순서를 확인한다. Plan에는 인증 및 클라우드 접근이 필요할 수 있다.

위 설정은 교체 시 새 자원을 먼저 생성하는 방식이다. 동시에 유지할 Quota와 이름 충돌을 검토해야 한다. prevent_destroy는 설정에 남아 있는 리소스의 의도치 않은 삭제를 제한하며, ignore_changes는 지정한 속성의 변경을 무시한다. 설정 제거 또는 외부 삭제까지 막는 기능은 아니다.

## 4. User Data와 Remote Exec

User Data는 인스턴스 최초 초기화에 사용할 데이터를 전달한다. 실습에서는 새 Ubuntu에 /test.txt가 생성된 것을 확인했다.

Remote Exec Provisioner는 원격 접속으로 명령을 실행한다. terraform_data와 connection을 활용해 inline 명령과 외부 script를 실행했고 두 파일에 hello terraform 내용이 생성됐음을 확인했다.

| 구분 | User Data | Remote Exec |
| --- | --- | --- |
| 시점 | 초기화 도구의 부팅 처리 | Terraform 리소스 생성 등 트리거 시 |
| 접속 | 직접 SSH 불필요 | 대상 연결 및 인증 필요 |
| 검증 | 부팅 로그·결과 파일 | 실행 결과·원격 상태 |

매 apply에서 자동 반복되는 것은 아니다. 지속적인 OS 구성은 Ansible 같은 도구와 분리하는 편이 관리하기 쉽다. SSH Host Key 확인과 개인키 보호도 필요하다.

## 5. count로 다중 서버 구성

Lab3에서는 count = 2로 Ubuntu와 Floating IP를 각각 두 개 생성하고 같은 Index끼리 연결했다.

![Terraform의 같은 인덱스 인스턴스와 Floating IP 연결](../../images/kt-cloud-bootcamp-20260810/count-instance-pairs.svg)

count.index는 0부터 시작한다. Splat 표현식으로 주소 목록을 출력할 수 있다. 순서가 달라지면 리소스 주소와 실제 대상이 달라질 수 있으므로 목록 변경 시 Plan을 확인한다.

실제 Apply에서 10 added를 확인했고 Horizon에서 두 Ubuntu가 Active 상태로 나타났다.

다음은 당시 Floating IP와 Instance 연결 Resource의 핵심 코드다. 두 Resource가 각각 count=2로 정의되어 있어야 한다.

~~~hcl
resource "openstack_compute_floatingip_associate_v2" "fip_1" {
  count = 2

  floating_ip = openstack_networking_floatingip_v2.fip_1[count.index].address
  instance_id = openstack_compute_instance_v2.ubuntu1[count.index].id
}
~~~

## 6. Nginx 후처리 퀴즈

강사 예시는 각 Floating IP의 연결 이후 SSH로 Nginx를 설치하고 SERVER 1과 SERVER 2의 응답을 구분하도록 구성했다. depends_on은 명시적인 의존 관계를 추가하며 연결 완료가 애플리케이션 준비까지 보장하는 것은 아니다.

두 서버 생성은 직접 확인했지만 Nginx 퀴즈의 개인 Apply와 브라우저 응답은 확인되지 않았다. Nginx 실행, 포트, Security Group, Router와 Floating IP를 단계별로 검증해야 한다.

## 참고자료

- [Terraform lifecycle](https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle)
