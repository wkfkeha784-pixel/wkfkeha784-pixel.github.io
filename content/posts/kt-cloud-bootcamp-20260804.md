---
title: "08.04 - Istio 조건부 Routing과 HTTPS Gateway"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.04"
description: "버전별 트래픽 분리, Header 조건부 Routing과 Gateway의 TLS 종료 및 인증서 검증을 정리했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 13주차"]
record_type: "daily"
study_date: "2026-08-04"
slug: "kt-cloud-bootcamp-20260804"
tags: ["Istio", "Canary", "TLS", "PKI", "Gateway"]
---

휴가 중 강사 자료를 바탕으로 학습한 내용이다. Catalog 새 버전에 일부 요청을 전달하고 외부 진입점을 HTTPS로 보호하는 흐름을 정리했다. 이 날짜의 Routing과 TLS 실습은 직접 실행하지 않았다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. 배포와 트래픽 전환

Catalog v2 Deployment를 추가해도 v2를 사용할 요청이 자동으로 제한되는 것은 아니다. 두 버전을 Service가 선택하고 있다면 원하는 트래픽 정책을 별도로 정의해야 한다.

DestinationRule에서 Pod 라벨에 따라 v1·v2 Subset을 정의하고 VirtualService에서 선택한다. 처음에는 모든 요청을 v1으로 지정한 뒤 조건에 맞는 요청만 v2로 보내는 방법을 학습했다.

## 2. 조건부 Routing과 Dark Launch

Canary가 일정 비율로 신규 버전을 노출한다면 조건부 Routing은 Header 등 요청 속성으로 대상을 선택한다. Dark Launch는 일반 사용자가 아닌 제한된 집단에 기능을 노출하는 데 활용할 수 있다.

~~~yaml
# 구조 예시: 실제 강사 파일의 조건값은 확인되지 않음
http:
  - match:
      - headers:
          x-preview:
            exact: enabled
    route:
      - destination:
          host: catalog
          subset: v2
  - route:
      - destination:
          host: catalog
          subset: v1
~~~

구체적인 조건을 먼저 평가하고 기본 경로를 마지막에 둔다. 단순 Header 일치만으로 인증을 대신해서는 안 된다. 실제 사용자 권한은 애플리케이션 또는 검증된 인증·인가 정책으로 확인한다.

## 3. Domain 기반 Gateway

Gateway에서 수신할 Host와 포트, 프로토콜을 정의하고 VirtualService를 연결한다. 실습에 사용한 사설 Domain은 Client의 hosts 파일로 임시 해석하도록 구성한다. 운영 DNS와 달리 수정한 장비에서만 이름 해석에 영향을 준다.

| 점검 | 의미 |
| --- | --- |
| DNS 또는 hosts | 요청을 올바른 IP로 보냄 |
| Gateway | Host와 포트 수신 |
| VirtualService | 내부 경로 지정 |
| Endpoint | 실제 요청을 처리할 Pod |

## 4. TLS와 인증서의 역할

TLS(Transport Layer Security)는 전송 내용을 보호하고 인증서로 상대 신원을 검증할 수 있게 한다. PKI(Public Key Infrastructure)는 인증서 발급과 신뢰 관계를 관리하는 체계다.

Root CA는 신뢰의 출발점이며 Intermediate CA가 서버 인증서에 서명하는 계층을 구성할 수 있다. Client는 인증서 유효 기간, 서명 체인, Hostname 등을 확인한다. Private Key는 서버의 비밀로 유지한다.

![클라이언트가 인증서를 검증하고 HTTPS Gateway가 Webapp으로 연결하는 흐름](../../images/kt-cloud-bootcamp-20260804/https-gateway-path.svg)

## 5. TLS Secret과 HTTPS 종료

Kubernetes TLS Secret은 tls.crt와 tls.key를 담는다. Istio Gateway의 credentialName으로 참조해 HTTPS Server를 설정한다. Gateway에서 TLS를 종료한다면 내부 Mesh 통신의 보안 정책은 별도로 확인해야 한다.

Secret의 Base64 인코딩은 암호화가 아니다. 접근 제어와 저장 시 암호화, 인증서 만료 관리가 필요하다. 인증서 갱신 자동화는 이번 강사 자료의 검증 범위에 포함되지 않았다.

## 6. CA 검증과 HTTP Redirect

사설 CA 인증서를 신뢰하려면 Client가 적절한 신뢰 기준을 가져야 한다. 아래는 예시 도메인과 CA 파일을 사용한 검사 방식이다.

~~~bash
curl -I http://webapp.example.com
curl -vL --cacert ca-chain.pem http://webapp.example.com
~~~

--cacert는 지정된 CA로 인증서를 검증하는 옵션이다. -k는 인증서 검증을 건너뛰므로 신뢰 검증의 성공으로 볼 수 없다. HTTP에서 HTTPS로 이동하는 Location과 최종 TLS 검증 및 응답을 확인한다. 실제 Redirect 상태 코드는 확인되지 않았다.

## 7. 장애 진단 순서

Domain 해석 실패는 Client의 DNS와 hosts부터 확인한다. HTTP는 동작하는데 HTTPS가 실패한다면 443 포트, Gateway TLS 설정, Secret 위치와 참조 이름, 인증서 SAN 및 CA Chain을 점검한다. Redirect Loop가 발생하면 Gateway와 Application의 리다이렉트 정책을 함께 확인한다.

## 참고자료

- [Istio Traffic Management](https://istio.io/latest/docs/concepts/traffic-management/)
