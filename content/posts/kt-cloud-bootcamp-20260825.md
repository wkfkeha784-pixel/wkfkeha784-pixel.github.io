---
title: "08.25 - Terraform count·for_each와 Resource Identity"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.25"
description: "Terraform의 Index 기반 반복과 Key 기반 반복을 비교하고 Sensitive Output과 Template for를 학습했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 15주차"]
record_type: "daily"
study_date: "2026-08-25"
slug: "kt-cloud-bootcamp-20260825"
tags: ["Terraform", "count", "for_each", "State", "OpenStack", "IAM"]
---

여러 리소스를 생성하는 방법에 따라 Terraform이 각 대상을 어떻게 식별하는지 비교했다. 단순 반복 생성에서 벗어나 자원 이름과 역할을 안정적으로 유지하는 관리 방식을 학습했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. count로 IAM User 반복 생성

AWS 실습에서는 count = 5로 IAM User 다섯 명을 만들고 동일 Index의 Login Profile을 연결했다. count.index는 0부터 시작하는 숫자다. Splat 표현식으로 여러 인스턴스의 같은 속성을 모아 출력할 수 있다.

계정 생성과 초기 비밀번호의 전달은 분리해서 관리해야 한다. 다량의 장기 자격증명을 생성하는 수업 예시는 운영 권장 방식과 다르다.

## 2. Sensitive Output의 한계

Output에 sensitive = true를 지정하면 일반 CLI 결과에서 값 표시를 제한할 수 있다. 하지만 State와 Plan 등에 값이 저장될 수 있으며 별도 암호화와 접근 제어가 필요하다. 민감한 Output 값 자체도 외부에 노출하지 않는다.

## 3. Index 기반 식별자의 위험

count를 사용하는 Resource의 주소는 숫자 Index를 포함한다. 예를 들어 web, was, db 순서의 목록에서 was를 제거하면 db의 Index가 2에서 1로 바뀐다.

이때 Terraform이 실제로 수정하거나 교체할 자원은 Plan과 Provider의 변경 동작에 따라 달라진다. 단순히 목록에서 하나를 지웠다고 대응하는 실제 VM만 삭제된다고 단정할 수 없다.

![count의 숫자 주소와 for_each의 문자열 Key 주소 비교](../../images/kt-cloud-bootcamp-20260825/terraform-resource-identity.svg)

## 4. for_each로 VM 관리

for_each는 Map 또는 문자열 Set의 Key를 이용해 각 Resource Instance를 관리한다. 이번 OpenStack 실습에서는 web, was, db 이름을 toset으로 변환하여 VM을 생성했다.

예를 들어 각 주소는 instance["web"], instance["was"], instance["db"]처럼 표현된다. 실제로 was Key를 제거했을 때 해당 VM만 Destroy되는 것을 확인했다.

| 항목 | count | for_each |
| --- | --- | --- |
| 식별자 | 숫자 Index | 문자열 Key |
| 입력 | 개수 | Map 또는 문자열 Set |
| 적합한 경우 | 같은 규격을 단순 반복 | 개별 역할·이름을 구분 |

기존 count를 for_each로 전환하는 것은 Resource Address 변경이므로 단순 수정으로 처리하지 않는다. 필요한 경우 moved Block 등 상태 매핑을 설계하고 Plan을 검증한다.

수업 HCL에서 핵심 부분만 발췌하면 다음과 같다. 나머지 Image·Flavor·Network 등 필수 설정은 기존 환경을 전제한다.

~~~hcl
variable "instance_name" {
  type    = list(string)
  default = ["web", "was", "db"]
}

resource "openstack_compute_instance_v2" "each_vm" {
  for_each = toset(var.instance_name)
  name     = each.value
  # 기타 인스턴스 설정 생략
}
~~~

Set에서는 값 자체가 Key가 된다. Map을 사용하면 each.key와 each.value의 역할을 별도로 지정할 수 있다. was를 제거한 뒤 Plan에서 each_vm["was"]만 삭제 대상인지 확인한다. 실제 수업에서는 그 VM만 삭제되었다.

## 5. OpenStack Project와 User

OpenStack의 Project와 User 생성에도 for_each를 적용했다. Project는 자원 관리 범위이며 User는 인증 주체다. Project에 User를 지정하는 것과 Role Assignment를 통해 실제 사용 권한을 부여하는 것은 별개다.

## 6. Template for와 Output

Heredoc 및 Template Directive의 for는 문자열을 반복 구성할 수 있다. 이는 Resource를 반복 생성하는 count·for_each와 다르다. 마지막 퀴즈에서는 생성된 VM의 이름·상태·사설 IP를 여러 줄로 출력하는 방식을 확인했다.

| 반복 방식 | 목적 |
| --- | --- |
| count | 개수 기준 Resource 생성 |
| for_each | Key 기준 Resource 생성 |
| Template for | 문자열 등 출력 구성 |

복습 예시로 다음처럼 for_each 리소스의 이름 목록을 문자열로 구성할 수 있다. 이는 새로운 VM을 만들지 않는다.

~~~hcl
output "vm_names" {
  value = <<-EOT
%{ for key, vm in openstack_compute_instance_v2.each_vm ~}
${key}: ${vm.name}
%{ endfor ~}
EOT
}
~~~

실제 VM 목록과 State를 비교해 각 Key가 연결하는 자원을 확인해야 한다. 전날 Bastion을 통한 개인 SSH 접속의 성공 기록은 이번 학습 원본에서 확인되지 않았다.

## 참고자료

- [Terraform for_each](https://developer.hashicorp.com/terraform/language/meta-arguments/for_each)
