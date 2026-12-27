---
title: "08.24 - Terraform AWS VPC·Private ASG·Bastion"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.24"
description: "Terraform으로 Public·Private Subnet 및 NAT 경로를 구성하고 Private ASG와 Bastion 관리 접속 구조를 만들었다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 15주차"]
record_type: "daily"
study_date: "2026-08-24"
slug: "kt-cloud-bootcamp-20260824"
tags: ["Terraform", "AWS", "VPC", "NAT Gateway", "Auto Scaling", "Bastion"]
---

AWS에서 기본 VPC에 서버를 배치하는 실습을 넘어 네트워크 자체를 Terraform으로 구성했다. 외부와 연결되는 진입점과 Private Subnet에 배치한 서버의 관리 접속 경로를 분리했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. VPC와 Subnet 구분

VPC(Virtual Private Cloud)는 AWS에서 독립적인 가상 네트워크 범위를 제공한다. Subnet은 VPC 주소 공간의 일부이며 하나의 Availability Zone에 속한다.

실습 VPC는 172.18.0.0/16이고 두 AZ에 각각 Public·Private Subnet을 만들었다.

| Subnet | CIDR | 분류 |
| --- | --- | --- |
| public1 | 172.18.1.0/24 | Public |
| private1 | 172.18.2.0/24 | Private |
| public2 | 172.18.11.0/24 | Public |
| private2 | 172.18.12.0/24 | Private |

Public이라는 이름 자체가 외부 접속을 허용하지는 않는다. Internet Gateway로 향하는 Route와 공인 IP, 접근 정책이 필요하다.

## 2. IGW와 NAT Gateway

IGW(Internet Gateway)는 VPC와 인터넷의 연결을 제공한다. Public NAT Gateway는 Private Subnet에서 시작한 IPv4 인터넷 통신을 외부로 보내는 경로로 사용할 수 있다. 외부에서 시작한 임의 연결을 Private 서버로 전달하는 방식은 아니다.

| Route Table | Destination | Target |
| --- | --- | --- |
| Public | 0.0.0.0/0 | IGW |
| Private | 0.0.0.0/0 | NAT Gateway |
| 두 테이블 | VPC CIDR | local |

실습에서는 public2에 NAT Gateway 하나를 만들고 두 Private Subnet이 이를 사용하도록 구성했다. 운영에서는 AZ 장애 범위와 교차 AZ 비용을 고려한다. Subnet별 Route Table Association을 확인해야 실제 경로를 알 수 있다.

![Private ASG의 인터넷 송신과 Bastion 관리 접속 경로 구분](../../images/kt-cloud-bootcamp-20260824/private-asg-bastion.svg)

## 3. Terraform 의존 관계

VPC ID를 Subnet과 IGW 설정에 참조하고 NAT Gateway의 정보는 Private Route에 참조한다. Terraform은 이런 참조로 Dependency Graph를 구성한다. 명시적 depends_on은 참조만으로 드러나지 않는 의존성이 있을 때 사용한다.

수업에서 작성한 Private Route Table과 Subnet 연결의 핵심은 다음과 같다. VPC, NAT Gateway, 두 Subnet은 별도 리소스 정의를 전제한다.

~~~hcl
resource "aws_route_table" "private" {
  vpc_id = aws_vpc.new_vpc.id
  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.name.id
  }
}

resource "aws_route_table_association" "private1" {
  subnet_id      = aws_subnet.private1.id
  route_table_id = aws_route_table.private.id
}
~~~

private2도 같은 테이블에 연결했다. NAT Gateway에는 Public Subnet과 IGW 방향 경로가 필요하다. Route를 선언하는 것뿐 아니라 Subnet별로 실제 연결되어 있는지를 확인한다.

## 4. Private Auto Scaling Group

Launch Template에 AMI, Key Pair, Security Group 등 서버 생성 규격을 정의하고 ASG를 두 Private Subnet에 연결했다.

| 설정 | 실습값 |
| --- | ---: |
| Min | 1 |
| Desired | 2 |
| Max | 3 |

콘솔에서 서로 다른 두 AZ에 EC2 두 대가 배치되고 Public IPv4 없이 Private IPv4만 보유한 상태를 확인했다. Private 서버의 외부 패키지 다운로드는 NAT와 Route, Egress 정책에 의존한다.

ASG에서 연결한 Private Subnet은 다음 두 리소스 참조로 지정했다.

~~~hcl
vpc_zone_identifier = [
  aws_subnet.private1.id,
  aws_subnet.private2.id
]
~~~

이 설정과 Launch Template의 Public IP 설정 및 Subnet 설정이 함께 맞아야 의도한 사설 배치를 구현할 수 있다.

## 5. 인스턴스 Tag와 Data Source

ASG의 인스턴스는 교체될 수 있으므로 IP를 고정된 식별자로 가정하지 않는다. Name Tag를 새 인스턴스에 전파하고 aws_instances Data Source로 현재 주소를 조회했다. 두 Private IP가 Output에 표시된 것을 확인했다.

Tag만으로 조회하면 다른 자원이 포함될 수 있으므로 운영에서는 VPC·상태·애플리케이션 식별 조건도 확인한다. 실습에서 초기화 목적으로 전체 자원을 재생성했지만 운영에서 습관적으로 destroy를 실행해서는 안 된다.

## 6. Bastion과 SSH Proxy

Bastion은 관리자가 Private 서버에 접속하기 위한 중계 호스트다. public1에 Bastion을 만들고 Public IP를 Output으로 확인했다.

SSH Config에서는 Bastion을 경유해 목적지 Host의 SSH 포트로 연결하도록 설정했다. 실제 주소와 키 경로를 예시 값으로 변경한 복습 설정이다. Bastion에는 문서용 공인 IP, Private 서버에는 예시 사설 IP를 사용했다. 실제 대상과 Host Key를 확인한 후에만 접속한다.

~~~text
Host bastion
    HostName 192.0.2.10
    User ec2-user
    IdentityFile ~/.ssh/example-key.pem

Host server1
    HostName 172.18.2.10
    User ec2-user
    IdentityFile ~/.ssh/example-key.pem
    ProxyCommand ssh bastion -W %h:%p
~~~

로컬 SSH 클라이언트에서 `ssh server1`로 접속하면 Bastion을 경유한다. Bastion에 개인키를 복사할 필요는 없다.

-W는 지정한 Host와 Port로 SSH 연결을 통해 표준 입출력을 전달한다. 개인키는 로컬에서 보호하고 Host Key 검증을 유지한다. 관리용 TCP 22는 허용된 관리자 주소나 VPN, Bastion 보안 그룹 등으로 제한한다.

## 7. 확인 범위와 진단

Bastion 구성과 SSH Config 작성까지 진행했다. 실제 Private 서버 SSH 접속 성공은 이후 기록에서도 확인되지 않았다.

접속 실패 시 Bastion의 접근 가능 여부, Private 서버의 IP, Security Group과 Route, SSH 사용자·Key Pair, Host Key를 순서대로 점검한다. NAT Gateway는 인터넷 송신 경로이며 Bastion은 관리 접속 경로다.

## 참고자료

- [AWS VPC Route Table Options](https://docs.aws.amazon.com/vpc/latest/userguide/route-table-options.html)
