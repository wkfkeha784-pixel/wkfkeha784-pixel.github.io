---
title: "08.07 - Terraform State·Graph와 OpenStack 네트워크 자동화"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.07"
description: "Terraform 버전과 상태 관리, OpenStack Network·Subnet·Instance·Floating IP·Key Pair의 의존 관계와 실제 생명주기를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 13주차"]
record_type: "daily"
study_date: "2026-08-07"
slug: "kt-cloud-bootcamp-20260807"
tags: ["Terraform", "OpenStack", "State", "Networking", "Floating IP"]
---

전날 인스턴스 하나의 생명주기를 확인한 데 이어 이번에는 가상 네트워크부터 인스턴스의 외부 접속 구조까지 직접 구성했다. Terraform이 관리하는 자원과 기존 자원을 참조하는 방식을 구분했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. CLI와 Provider 버전 관리

required_version은 Terraform CLI의 버전 조건이고 required_providers의 version은 Provider Plugin 조건이다. 실습은 OpenStack Provider 1.42.0을 사용했다.

| Constraint | 허용 범위 |
| --- | --- |
| = 1.42.0 | 정확히 1.42.0 |
| ~> 1.42.0 | 1.42.0 이상, 1.43.0 미만 |
| ~> 1.42 | 1.42 이상, 2.0 미만 |

.terraform.lock.hcl은 선택된 Provider 버전과 체크섬을 기록한다. State 동시 쓰기를 막는 잠금과는 다르다. 협업 시 코드와 의존성 Lock File은 함께 관리하고 State와 인증정보는 접근이 제한된 별도 저장소로 분리한다. Remote Backend가 State Locking을 지원하는지도 확인해야 한다.

## 2. Root Module과 Dependency Graph

동일 디렉터리의 .tf 파일은 하나의 Root Module로 처리된다. 파일명을 기준으로 순서대로 실행하지 않는다. Resource Reference로 다른 자원의 속성을 참조하면 Terraform이 의존 관계를 구성한다.

~~~bash
terraform state list
terraform graph
~~~

Graph는 생성과 삭제의 관계를 이해하는 데 도움이 된다. -target은 특정 파일만 실행하는 옵션이 아니며 예외적인 복구에 제한적으로 사용한다.

## 3. Network와 Subnet 생성

새 lab2 디렉터리를 준비해 Provider를 초기화했다. Network는 가상 L2 공간이며 Subnet은 주소 대역, Gateway, DHCP, DNS 정보를 정의한다.

새 Network를 생성한 뒤 Horizon에서 Active와 UP 상태를 확인했다. Subnet은 Network의 ID를 직접 참조하여 연결했다. Network만 생성한다고 다른 네트워크까지 연결되는 것은 아니다.

## 4. 기존 Router 조회와 연결

Data Source는 기존 객체의 속성을 읽는 방식이고 Resource는 Terraform이 생명주기를 관리할 대상을 선언한다. 기존 Router는 Data Source로 조회하고 새 Router Interface를 Resource로 만들어 Subnet과 연결했다.

![기존 Router와 Image를 참조하고 신규 Network·Instance·Floating IP를 연결하는 Terraform 의존 구조](../../images/kt-cloud-bootcamp-20260807/openstack-dependencies.svg)

이름이 중복되거나 Project·Region 범위가 맞지 않으면 조회가 실패할 수 있다. 적절한 유일 조건이나 UUID가 필요하다.

수업에서 기존 Router를 조회하고 새 Subnet을 Router에 연결한 설정이다. 기존 Router 이름은 예시로 바꿨다. Network와 Subnet은 앞 단계에서 작성한 리소스다.

~~~hcl
data "openstack_networking_router_v2" "router" {
  name = "example-router"
}

resource "openstack_networking_router_interface_v2" "mynet2_subnet_interface" {
  router_id = data.openstack_networking_router_v2.router.id
  subnet_id = openstack_networking_subnet_v2.mynet2_subnet.id
}
~~~

이렇게 참조하면 Router가 존재하더라도 Terraform의 삭제 대상은 신규 Interface이며, 기존 Router 자체는 data로 조회하는 대상이다.

## 5. Instance와 Invalid Key Name 오류

기존 Ubuntu Image를 Data Source로 조회하고 Flavor는 ID로 지정했다. 생성 과정에서 Nova가 지정한 Key Pair를 유효하게 처리하지 못해 Invalid key_name provided 오류가 발생했다.

실제 첫 설정에는 `key_pair = "mykey"`가 있었고 Plan은 1개 생성으로 계산됐지만 Nova 생성 단계에서 실패했다. Key Pair 설정을 제외한 강사 코드로 수정한 뒤 인스턴스 생성에 성공했다. Validate 또는 Plan에서 모든 원격 API 전제 조건을 검증하는 것은 아니다. 실제 Key Pair의 존재와 소유 범위를 확인해야 한다.

## 6. Floating IP와 SSH 접속 조건

Floating IP를 외부 Pool에서 할당하고 Instance의 Fixed IP와 연결했다.

| 요소 | 역할 |
| --- | --- |
| Floating IP | 외부 접근 주소 |
| Fixed IP | 내부 네트워크의 인스턴스 주소 |
| Security Group | SSH 등 허용 트래픽 설정 |
| Key Pair | SSH 인증에 사용할 공개키 등록 |

로컬에서 생성한 SSH 키의 Public Key를 OpenStack에 등록하고 Private Key는 접근을 제한했다. 외부 SSH의 성공에는 라우팅, 보안 규칙, 게스트 OS와 사용자·키도 맞아야 한다. 강사 자료에서는 SSH 성공 화면이 있었지만 개인 접속 결과는 확인하지 못했다.

## 7. Key Pair 변경에 따른 Replace

이후 실제 생성한 Key Pair Resource를 직접 참조하도록 바꿨다.

~~~hcl
key_pair = openstack_compute_keypair_v2.ubuntukey.name
~~~

Key Pair를 인스턴스 생성 설정에 반영하자 기존 Instance와 Floating IP Association이 교체되었다. 새 Instance는 다른 Fixed IP를 할당받았고 Floating IP는 새 대상에 연결됐다. 실행 기록은 3 added, 2 destroyed였다.

Output에 Floating IP를 추가했을 때는 실제 인프라 변경 없이 0 added, 0 changed, 0 destroyed로 State 출력만 갱신됐다.

## 8. Destroy와 관리 범위

마지막에는 Terraform으로 관리한 리소스 7개를 삭제했다. Horizon Topology에서 새 Network는 사라졌지만 Data Source로 조회한 기존 Router와 기존 Network는 남아 있었다.

삭제 전에는 Plan에서 관리 객체와 예상 영향을 확인해야 한다. State에서 제외된 객체가 자동으로 정리되는 것은 아니며 별도 데이터 Backup도 필요할 수 있다.

다음 학습에서는 여러 Instance, Security Group, 웹 서버와 Octavia Load Balancer를 코드로 구성하는 방향으로 확장할 예정이다.

## 참고자료

- [Terraform Dependency Graph](https://developer.hashicorp.com/terraform/internals/graph)
- [terraform graph command](https://developer.hashicorp.com/terraform/cli/commands/graph)
