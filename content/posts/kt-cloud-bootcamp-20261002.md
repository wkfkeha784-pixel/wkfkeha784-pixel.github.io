---
title: 10.02 - MPLS L3VPN·VRF·MP-BGP와 SD-WAN
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: 학습일 2026.10.02
description: 고객별 VRF, RD·RT, LDP·VPNv4 경로 전달과 실습 검증을 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 19주차
record_type: daily
study_date: '2026-10-02'
slug: kt-cloud-bootcamp-20261002
tags:
- MPLS
- VRF
- MP-BGP
- LDP
- SD-WAN
---

전날에는 BGP로 외부 경로를 받아 AS 내부에 전달했다. 이날은 MP-BGP와 MPLS를 이용해 서로 다른 고객의 네트워크가 같은 통신사업자 망을 사용하더라도 각자의 라우팅 정보를 유지하도록 구성했다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. MPLS L3VPN과 고객 네트워크 분리

| 구성 요소 | 역할 |
| --- | --- |
| CE (Customer Edge) | 고객 측 라우터 |
| PE (Provider Edge) | 고객 망과 통신사업자 망 연결, 고객별 VRF 관리 |
| P (Provider) | 통신사업자 Core에서 Label 기반 전달 |
| VRF (Virtual Routing and Forwarding) | 고객별 라우팅·포워딩 컨텍스트 분리 |

VLAN은 L2 브로드캐스트 영역을 분리하는 기술이고 VRF는 L3 라우팅 컨텍스트를 분리한다. IP Prefix가 같더라도 각 VRF에서 별도로 경로를 조회할 수 있다. MPLS VPN은 고객 트래픽을 논리적으로 분리하지만, 자체적으로 Payload를 암호화하는 기술은 아니다.

## 2. RD와 RT는 서로 다른 정보

![동일 IPv4 Prefix를 구분하는 RD와 VPN 경로 전달 정책을 결정하는 RT](../../images/kt-cloud-bootcamp-20261002/rd-rt-vrf.svg)

Route Distinguisher(RD)는 8바이트 식별자를 IPv4 Prefix에 결합해 서로 다른 VPN 경로를 구분한다. Route Target(RT)은 BGP Extended Community로 경로의 Export/Import 정책을 결정한다. 예를 들어 두 고객이 같은 Prefix를 사용하면 RD가 서로 다른 VPNv4 경로를 구분하고 각 VRF의 RT 정책이 어떤 경로를 받아들일지 결정한다.

수업에서 CUSTOMER1은 RD `120:12`, RT `12:120`, CUSTOMER2는 RD `500:20`, RT `20:500`으로 설정했다. 숫자 형식이 비슷하지만 역할은 다르다.

## 3. Provider Core와 MP-BGP

![고객 경로 광고와 두 종류의 MPLS Label을 사용하는 전달 흐름](../../images/kt-cloud-bootcamp-20261002/mpls-control-data.svg)

| 제어 프로토콜 | 주로 전달하는 정보 |
| --- | --- |
| Provider OSPF | Core 라우터 및 PE Loopback 도달 경로 |
| LDP | Core에서 사용할 Transport Label 바인딩 |
| MP-BGP VPNv4 | 고객 VPN 경로, RT, VPN Label |

Ingress PE는 고객 측 VRF에서 목적지 경로를 조회한다. 일반적인 MPLS L3VPN 구성에서는 원격 PE까지 도달하기 위한 Transport Label과 원격 PE에서 사용할 VPN Label로 패킷을 전달한다. Core P 라우터는 고객별 전체 VRF를 보유하지 않고 Transport Label을 기준으로 전달할 수 있다. Penultimate Hop Popping 등이 적용되면 캡처 위치에 따라 보이는 Label 수는 달라진다.

RIB(Routing Information Base)는 경로 제어 정보, FIB(Forwarding Information Base)는 실제 송신에 사용할 전달 정보를 나타낸다. MPLS에서는 Label 기반 전달 상태도 함께 확인한다.

## 4. GNS3 구성 순서

수업에서는 R6, R7, R8로 Provider 망을 구성했다. CUSTOMER1은 EIGRP AS 12, CUSTOMER2는 OSPF를 사용했다. Provider BGP AS는 65535였다.

1. Provider 내부 OSPF로 라우터 간 IP 도달성을 확보한다.
2. Provider 링크에 MPLS와 LDP를 설정해 Label 경로를 구성한다.
3. PE 사이에 MP-BGP VPNv4 세션을 구성한다.
4. 고객별 VRF와 RD·RT를 설정하고 CE 연결 인터페이스를 해당 VRF에 연결한다.
5. CE-PE 사이의 고객 라우팅 프로토콜을 구성한다.
6. 필요한 고객 경로를 BGP와 EIGRP 또는 OSPF 사이에서 재분배한다.

재분배는 원격 고객 경로를 전달하지만 설정에 따라 루프와 잘못된 경로 광고를 유발할 수 있으므로 실제 운영에서는 필터와 태깅 정책을 함께 검토한다.

## 5. VRF별 통신 검증

Cisco IOS 실습에서 VRF 지정 Ping을 사용한 강의 결과는 다음과 같다.

| 확인 항목 | 결과 |
| --- | --- |
| `ping vrf CUSTOMER1 172.31.0.10` | 80% (4/5) |
| `ping vrf CUSTOMER2 172.31.0.14` | 80% (4/5) |
| `ping 192.168.2.1 source lo1` | 100% (5/5) |

두 고객이 같은 Loopback 주소를 사용해도 각자의 원격 Site로 Ping이 성공하는 장면을 확인했다. VRF별 통신 결과는 확인했지만, 최초 1개 손실의 원인은 단정할 수 없다.

Wireshark 캡처에서는 MPLS Label 19, S 비트 1, TTL 254가 관찰됐다. 이 값은 해당 패킷의 관측 결과이지 모든 MPLS 망의 고정 Label 값은 아니다.

운영 점검에서는 `show ip route vrf CUSTOMER1` 등으로 VRF별 경로를 확인하고, Provider 도달성, LDP Neighbor, MPLS Forwarding Table, VPNv4 경로와 RT, CE 측 반환 경로를 차례로 확인한다. 고객 간 분리 정책도 별도의 부정 테스트로 검증해야 한다.

## 6. SD-WAN으로 확장

MPLS 전용 회선은 운영 정책과 서비스 품질을 관리하는 선택지지만 연결 비용과 변경 유연성을 함께 고려해야 한다. SD-WAN은 MPLS, 인터넷, 모바일 회선 등을 Underlay로 사용하고 Overlay 터널과 애플리케이션 정책을 관리할 수 있다. MPLS를 반드시 제거해야 하는 것은 아니다.

수업 후반에는 DMVPN과 OpenDaylight·ONOS 같은 SDN Controller, VyOS 연동 가능성을 검토했다. MPLS L3VPN 실습과 달리 이들의 실제 연동 구축 결과까지 확인한 것은 아니다.

## 참고자료

- [RFC 4364 — BGP/MPLS IP VPNs](https://www.rfc-editor.org/rfc/rfc4364)
- [RFC 3032 — MPLS Label Stack Encoding](https://www.rfc-editor.org/rfc/rfc3032)
