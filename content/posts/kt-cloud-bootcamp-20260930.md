---
title: 09.30 - 네트워크 가상화와 OSPF 동적 라우팅
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: 학습일 2026.09.30
description: GNS3에서 OSPF 이웃, 경로 학습, 링크 장애와 패킷 캡처를 확인한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 19주차
record_type: daily
study_date: '2026-09-30'
slug: kt-cloud-bootcamp-20260930
tags:
- SDN
- SD-WAN
- OSPF
- GNS3
- Wireshark
- MPLS
---

클라우드의 VNet과 부하 분산 뒤에는 여러 네트워크가 서로 목적지 경로를 학습하는 과정이 있다. 이날은 네트워크 가상화와 동적 라우팅을 연결해 학습하고, GNS3에서 OSPF 이웃 관계와 경로 변경을 관찰했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 네트워크 가상화의 분류

NFV(Network Functions Virtualization)는 라우터나 방화벽 등의 기능을 전용 장비 대신 소프트웨어 형태로 구현하는 접근이다. SDN(Software-Defined Networking)은 제어와 패킷 전달 기능을 구분하고 제어를 프로그램으로 관리하는 접근이며, SD-WAN은 여러 WAN 경로의 연결과 정책을 소프트웨어로 관리하는 방식이다.

VyOS 같은 소프트웨어 라우터는 일반 서버나 VM 위에서 라우팅 기능을 구현할 수 있다. 이들 기술은 경쟁 제품 하나를 선택하는 관계라기보다 구현 방식, 제어 모델, 적용 범위가 서로 다르다.

## 2. 라우팅 정보가 생기는 방법

| 종류 | 경로 획득 방법 | 특징 |
| --- | --- | --- |
| Connected | 인터페이스에 직접 연결된 네트워크 | 별도 학습 없이 생성 |
| Static | 운영자가 목적지와 다음 홉 지정 | 단순하지만 변경 수동 대응 |
| Dynamic | 라우터끼리 프로토콜로 경로 정보 교환 | 토폴로지 변화에 맞춰 재계산 |

Classless 라우팅은 주소와 함께 Prefix 길이를 사용하여 네트워크 크기를 구분한다. IGP(Interior Gateway Protocol)는 하나의 AS 내부에서 경로를 학습하며 OSPF가 대표적이다. EGP 범주에 속하는 BGP는 AS 사이 경로 교환에 사용된다.

## 3. OSPF의 동작

OSPF(Open Shortest Path First)는 링크 상태 정보를 교환하고, 각 라우터가 이를 기반으로 SPF 계산을 수행하는 IGP다. 경로의 비용은 링크 cost의 합을 기준으로 계산한다.

Cisco IOS 구성에서 Process ID는 라우터 내부의 OSPF 프로세스 식별자이며 이웃과 반드시 같은 값을 사용할 필요는 없다. Router ID는 OSPF에서 라우터를 식별하는 값으로 중복되지 않도록 관리한다. Area는 링크 상태 정보의 범위를 구분하고, wildcard mask는 Cisco의 network 선언에서 대상 인터페이스 주소를 선택하는 데 사용한다.

## 4. GNS3에서 이웃과 경로 확인

![4대 라우터 다이아몬드 토폴로지의 정상 경로와 우회 가능 경로](../../images/kt-cloud-bootcamp-20260930/ospf-diamond.svg)

수업에서는 R1~R4를 다이아몬드 형태로 연결했다. OSPF 구성 전에는 직접 연결된 네트워크가 중심이었고, 구성 후에는 라우팅 테이블에서 OSPF로 학습한 경로를 확인했다.

Cisco IOS에서 상태를 확인하는 명령은 다음과 같다.

```text
show ip ospf neighbor
show ip route
show ip ospf database
```

R2의 이웃 목록에서 R1과 R4의 FULL 상태를 확인했다. PC1(`172.16.1.100`)에서 PC2(`172.16.4.100`)로 ping과 traceroute를 수행한 장면에서는 R1→R3→R4 경로로 전달됐다.

Wireshark에서는 OSPF Hello의 멀티캐스트 주소 `224.0.0.5`, Link State Update 및 Acknowledgment를 관찰했다. Hello는 이웃 발견·유지에 사용되고, LSA 교환은 링크 상태 데이터베이스의 동기화를 위한 과정이다.

## 5. 장애 발생 시 확인할 정보

수업에서 R3 인터페이스를 shutdown하자 이웃 관계가 FULL에서 DOWN으로 바뀌는 장면과 토폴로지 변경을 확인했다. 다이아몬드 형태에는 R2를 경유하는 다른 경로가 있지만, 장애 후 PC 간 traceroute가 실제로 그 경로를 사용했다는 결과까지는 확인하지 않았다.

장애 대응 시에는 이웃 상태가 바뀌었다는 것과 서비스가 정상화되었다는 것을 구분한다. 링크 상태, 이웃 관계, OSPF 데이터베이스, 라우팅 테이블, 실제 ping과 traceroute를 순서대로 비교해야 한다.

## 6. WAN 확장: MPLS와 DMVPN

MPLS(Multiprotocol Label Switching)는 패킷에 Label을 부착해 전달하는 방식이다. Label Stack Entry는 32비트이며 그중 Label 값이 20비트다. 통신사업자 망에서 고객과 접하는 PE(Provider Edge), 내부 P(Provider) 라우터의 역할을 구분할 수 있다.

DMVPN(Dynamic Multipoint VPN)은 mGRE와 NHRP를 이용해 여러 사이트 간 터널을 구성하는 기술이며, IPsec이 설정되면 터널의 트래픽을 보호할 수 있다. MPLS와 DMVPN의 상세 구현은 이후 학습 주제로 이어졌다.

## 참고자료

- [RFC 2328 — OSPF Version 2](https://www.rfc-editor.org/rfc/rfc2328)
- [RFC 3032 — MPLS Label Stack Encoding](https://www.rfc-editor.org/rfc/rfc3032)
- [Cisco — Dynamic Multipoint VPN Configuration Guide](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/sec_conn_dmvpn/configuration/15-mt/sec-conn-dmvpn-15-mt-book.pdf)
