---
title: 10.01 - RIP·OSPF 경로 선택과 eBGP·iBGP
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: 학습일 2026.10.01
description: AD와 경로 선택, Spine-Leaf, BGP 반환 경로 및 Next-Hop-Self를 정리한다.
categories:
- Learning
series:
- KT Cloud 부트캠프
weeks:
- KT Cloud 부트캠프 19주차
record_type: daily
study_date: '2026-10-01'
slug: kt-cloud-bootcamp-20261001
tags:
- RIP
- OSPF
- BGP
- Spine-Leaf
- GNS3
---

같은 목적지의 경로를 여러 프로토콜로 학습했을 때 라우터는 무엇을 선택할까? 오늘은 RIP와 OSPF를 함께 구성하고, BGP의 경로 교환과 반환 경로, AS 내부의 Next Hop 문제까지 이어서 살펴봤다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. RIP와 OSPF의 경로 선택

RIP는 홉 수를, OSPF는 링크 비용을 기준으로 프로토콜 내부의 경로를 선택한다. 서로 다른 프로토콜의 메트릭은 같은 단위가 아니므로 직접 비교하지 않는다. Cisco IOS에서는 동일 Prefix를 서로 다른 경로 원천에서 받으면 Administrative Distance(AD)를 사용해 신뢰도를 평가한다.

| 경로 원천 | Cisco IOS 기본 AD |
| --- | ---: |
| Connected | 0 |
| Static | 1 |
| eBGP | 20 |
| OSPF | 110 |
| RIP | 120 |
| iBGP | 200 |

수업에서는 RIPv2로 통신한 뒤 OSPF를 추가하고 라우팅 테이블에 OSPF 경로가 설치되는 것을 확인했다. AD는 구현별 설정이므로 다른 장비에 그대로 적용해서는 안 된다.

패킷 전달 시에는 설치된 경로 가운데 목적지와 가장 길게 일치하는 Prefix(Longest Prefix Match)를 찾는다. 예를 들어 /16 경로의 AD가 낮더라도 해당 목적지에 대해 /24 경로가 설치되어 있다면 /24가 먼저 선택된다. 경로 후보의 선택과 실제 패킷 전달을 구분해야 한다.

## 2. 데이터센터의 Spine-Leaf

Spine-Leaf는 Leaf가 서버나 서비스에 접속하고 Spine이 여러 Leaf를 연결하는 패브릭 구조다. Leaf 간 트래픽은 Spine을 통해 이동하고 여러 동일 비용 경로는 ECMP(Equal Cost Multipath)로 활용할 수 있다.

![Spine-Leaf 패브릭과 동등 비용 경로 예시](../../images/kt-cloud-bootcamp-20261001/spine-leaf.svg)

데이터센터 내부 서버 간 East-West 트래픽이 많을 때 Leaf 사이에 일정한 홉 수와 여러 경로를 제공한다. 패브릭 구성만으로 장애 복구가 보장되지는 않으며 라우팅 설계, 이중화, 링크 용량이 함께 필요하다.

## 3. eBGP와 AS_PATH

AS(Autonomous System)는 하나의 관리 정책 아래 있는 네트워크 집합이다. BGP는 AS 사이에 도달 가능한 Prefix와 경로 속성을 교환하며, eBGP는 서로 다른 AS 사이 세션을 의미한다.

수업에서는 AS 1~4의 라우터를 연결하고 Loopback Prefix를 광고했다. 경로가 중간 AS를 통과하면서 AS_PATH에 해당 AS 번호가 추가되는 것을 확인했다. AS 1 쪽에서 볼 때 실습 예시의 경로는 `2`, `2 3`, `2 3 4`와 같이 나타났다.

AS_PATH는 루프 방지 및 경로 선택에 사용하는 속성 중 하나다. BGP는 정책 기반 프로토콜이므로 AS_PATH 길이가 항상 모든 경로 결정에 우선하는 것은 아니다.

## 4. 목적지 경로와 반환 경로

라우터에서 ping을 전송할 때 목적지 경로가 있더라도 상대가 출발지 IP로 응답을 보내는 경로가 없으면 ping은 실패할 수 있다. 수업에서는 일반 ping이 실패하는 상황에서 광고한 Loopback을 출발지로 지정해 성공하는 장면을 확인했다.

이 차이는 송신 방향만 점검해서는 충분하지 않음을 보여준다. 라우팅 테이블을 양쪽에서 확인하고, 어떤 인터페이스 주소가 출발지로 선택됐는지 살펴야 한다.

## 5. iBGP Full Mesh와 Next-Hop-Self

![iBGP Full Mesh와 eBGP Next Hop 도달성 문제](../../images/kt-cloud-bootcamp-20261001/ibgp-next-hop.svg)

같은 AS 내부의 BGP 세션은 iBGP다. 일반적인 iBGP에서는 iBGP 이웃에게서 배운 경로를 다른 iBGP 이웃에게 재광고하지 않는다. 이를 해결하는 방법으로 Full Mesh가 있으며, 큰 네트워크에서는 Route Reflector 등을 활용한다.

수업에서는 AS 234 내부에 OSPF를 구성하고 iBGP로 외부 경로를 전달했다. Full Mesh를 만든 뒤에도 외부 Next Hop인 `12.12.12.1`에 대한 도달성 문제가 남았다. R2의 iBGP 광고에 `next-hop-self`를 적용해 AS 내부에서 접근 가능한 다음 홉으로 바꾼 뒤 R4 ping이 100% 성공하는 결과를 확인했다.

Full Mesh는 경로 광고 범위 문제를 해결하고, Next-Hop-Self는 다음 홉 도달성 문제를 해결한다. 둘은 서로 다른 원인에 대한 조치다.

## 6. 경로가 있어도 통신되지 않을 때

```text
show ip route
show ip bgp
show ip bgp summary
```

Cisco IOS 기준으로 이웃 세션, 수신 Prefix와 선택된 BGP 경로, IP 라우팅 테이블의 Next Hop, 실제 출발지와 반환 경로를 순서대로 확인한다. 경로 재분배나 정책을 추가하기 전 어느 단계에서 정보가 누락됐는지 판단하는 것이 중요하다.

## 참고자료

- [RFC 4271 — BGP-4](https://www.rfc-editor.org/rfc/rfc4271)
- [RFC 2328 — OSPF Version 2](https://www.rfc-editor.org/rfc/rfc2328)
- [Cisco — Understand Administrative Distance](https://www.cisco.com/c/en/us/support/docs/ip/border-gateway-protocol-bgp/15986-admin-distance.html)
