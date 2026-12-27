---
title: "08.11 - Terraform Octavia Load Balancer와 Cinder Boot Volume"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.11"
description: "두 서버를 Octavia로 연결하고 Cinder Volume에서 인스턴스를 부팅하는 수업 실습을 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 14주차"]
record_type: "daily"
study_date: "2026-08-11"
slug: "kt-cloud-bootcamp-20260811"
tags: ["Terraform", "OpenStack", "Octavia", "Cinder", "Load Balancer"]
---

전날 준비한 다중 서버를 하나의 서비스 진입점에 연결하고 Compute와 Boot Storage를 분리하는 구성을 배웠다. 이번 결과는 수업 시연 화면 기준이며 개인 Lab에서 동일하게 재현했는지는 확인되지 않았다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 변수와 다중 Backend

instance_count 변수로 서버와 Member 생성 개수를 연결했다. Provider에서 Octavia를 사용하는 설정을 준비한다. Load Balancer용 Network와 Subnet은 실제 환경에서 조회해 지정한다.

## 2. Octavia 구성 요소

| 구성 | 기능 |
| --- | --- |
| Load Balancer | VIP를 가진 서비스 접근 지점 |
| Listener | 수신 Protocol·Port |
| Pool | Backend 집합과 분산 알고리즘 |
| Member | Backend 주소와 Port |
| Health Monitor | Backend 상태 검사 |

Health Monitor와 Member는 같은 Pool에 연결되는 별개 리소스다. 트래픽이 Health Monitor를 먼저 거치는 직렬 경로가 아니다.

![Octavia 요청 전달과 Pool의 별도 Health Monitor](../../images/kt-cloud-bootcamp-20260811/octavia-pool-flow.svg)

## 3. Floating IP와 응답 확인

각 Ubuntu의 Fixed IP와 포트 80을 Member로 등록하고 Load Balancer VIP Port에 Floating IP를 연결했다. 개별 서버의 Floating IP와 서비스 VIP는 목적이 다르다.

시연에서는 Apply 7 added 이후 동일한 LB 주소로 SERVER 1과 SERVER 2가 표시됐다. 생성 성공 외에 요청이 실제 Backend로 전달되는지를 확인한 사례다.

## 4. Cinder Boot from Volume

Cinder는 OpenStack Block Storage 서비스다. Boot from Volume은 Instance를 Volume의 데이터에서 부팅하는 구성이다. Image로 Volume과 Instance를 한 흐름에서 생성하거나 기존 Volume을 지정해 부팅할 수 있다.

| 설정 | 의미 |
| --- | --- |
| source_type | Image 또는 Volume 등 출발점 |
| destination_type | Volume과 같은 대상 종류 |
| boot_index = 0 | 부팅 장치 |
| delete_on_termination | 인스턴스 종료 시 Volume 삭제 정책 |

Volume의 보존이 필요한 서비스에서는 마지막 옵션을 명확히 확인해야 한다. 보존 정책은 백업 자체를 대신하지 않는다.

## 5. Volume 생성과 부팅 검증

수업의 Lab4에서는 Ubuntu Image로 vol1 20GiB를 만들고 이를 Source로 vol2 25GiB를 별도 생성했다. vol1을 ubuntu1의 Boot Volume으로 지정했다. 실제 Lab4는 blockstorage Volume v3 리소스를 사용했다.

| Volume | 화면 상태 | 연결 |
| --- | --- | --- |
| vol1 20GiB | In-use | ubuntu1 /dev/vda |
| vol2 25GiB | Available | 미연결 |

SSH 이후 df -h에서 /dev/vda1이 루트 파일시스템에 연결된 시연을 확인했다. vol2가 Available이라는 것은 생성 실패가 아니라 사용 중인 인스턴스가 없다는 의미다. 추가 Data Volume 연결과 파일시스템 확장 실습 결과는 확인되지 않았다.

![이미지에서 vol1을 생성하고 ubuntu1 부팅과 vol2 생성으로 나뉘는 구조](../../images/kt-cloud-bootcamp-20260811/cinder-boot-volume.svg)

수업 HCL의 Volume 두 개를 연결한 핵심 부분이다. Ubuntu Image 조회 Data Source는 앞선 설정에 존재한다.

~~~hcl
resource "openstack_blockstorage_volume_v3" "vol1" {
  name     = "vol1"
  size     = 20
  image_id = data.openstack_images_image_v2.ubuntu.id
}

resource "openstack_blockstorage_volume_v3" "vol2" {
  name          = "vol2"
  size          = 25
  source_vol_id = openstack_blockstorage_volume_v3.vol1.id
}
~~~

Compute Resource 내부에서는 다음 Boot Device를 지정했다.

~~~hcl
block_device {
  uuid                  = openstack_blockstorage_volume_v3.vol1.id
  source_type           = "volume"
  boot_index            = 0
  destination_type      = "volume"
  delete_on_termination = true
}
~~~

마지막 값은 실제 수업 설정이다. 인스턴스 삭제 시 Boot Volume도 삭제될 수 있는 정책이므로 운영 데이터 보존이 필요한 경우 무심코 복사하지 않는다. 데이터 보존 정책을 명시하고 삭제 영향과 복구 경로를 확인해야 한다. vol2의 백엔드 복제 방식과 실제 추가 마운트 성공은 확인하지 않았다.

## 6. 서비스와 데이터의 생명주기

Load Balancer 뒤의 Backend는 상태에 따라 교체할 수 있지만 데이터가 있는 Volume은 삭제 정책과 백업을 별도로 관리해야 한다. LB Health와 실제 서비스 응답, Volume 연결과 실제 파일시스템은 각각 검증한다.

## 참고자료

- [OpenStack Octavia Basic Load Balancing Cookbook](https://docs.openstack.org/octavia/train/user/guides/basic-cookbook.html)
