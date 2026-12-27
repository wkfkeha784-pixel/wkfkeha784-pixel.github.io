---
title: "08.03 - Istio 설치, Sidecar·Gateway와 Retry"
draft: false
date: 2026-12-27T00:00:00+09:00
record_period: "학습일 2026.08.03"
description: "Istio의 설치와 Service DNS, Sidecar, Gateway 및 Retry 정책을 정리하고 8월 6일 보강 실습에서 실제 연결을 확인했다."
categories: ["Learning"]
series: ["KT Cloud 부트캠프"]
weeks: ["KT Cloud 부트캠프 13주차"]
record_type: "daily"
study_date: "2026-08-03"
slug: "kt-cloud-bootcamp-20260803"
tags: ["Istio", "Kubernetes", "Envoy", "Service Mesh", "Retry"]
---

휴가로 참석하지 못한 수업은 강사 자료로 보충했다. 자료의 구분을 기준으로 8월 3일 학습 범위를 정리하고, 8월 6일 직접 구성한 Istio 환경의 결과는 별도로 기록한다.

[전체 학습기록](../kt-cloud-bootcamp/)

## 1. Service Mesh와 Istio 설치

Kubernetes는 Pod 배치와 복구, Service를 관리한다. Istio는 서비스 사이의 트래픽에 라우팅, 보안, 장애 대응 정책을 적용하는 Service Mesh다. Control Plane인 istiod가 설정을 전달하고 Envoy Proxy가 통신을 처리한다.

강사 예시는 Istio 1.19.0의 demo Profile을 사용했다. 보강 환경은 Kubernetes 1.31.14와 Istio 1.29.6이었다. 설치 전 버전 호환성 및 현재 Context, 노드 자원을 확인해야 한다. demo는 학습용이며 운영 환경에 그대로 적용할 구성이 아니다.

| 단계 | 확인할 내용 |
| --- | --- |
| CLI 준비 | 실행 파일과 PATH, Client 버전 |
| 설치 | CRD와 istiod, Gateway |
| Proxy 연결 | istiod와 Proxy 동기화 |
| 기능 | 내부 Service 및 외부 HTTP 응답 |

## 2. Service DNS

Pod IP는 재생성될 때 바뀔 수 있다. Service를 사용하면 안정적인 이름으로 연결할 수 있다. CoreDNS는 클러스터 DNS 질의를 처리하며 Service는 Endpoint 정보를 바탕으로 접근 지점을 제공한다.

예를 들어 catalog.prod.svc.cluster.local은 Service, Namespace, svc, Cluster Domain으로 구성된 FQDN(Fully Qualified Domain Name)이다. 동일 Namespace에서는 짧은 이름, 다른 Namespace에서는 catalog.prod처럼 범위를 지정한다. 실제 Cluster Domain은 환경 설정에 따라 달라진다.

## 3. DestinationRule과 VirtualService

하나의 catalog Service가 v1과 v2 Pod를 포함할 수 있다. DestinationRule에 버전 라벨로 Subset을 정의하고 VirtualService에서 해당 Subset을 선택한다. Canary는 새 버전에 일부 요청을 보내는 방식이며 90:10 설정도 요청 표본마다 정확히 그 비율이 되는 것은 아니다.

| 리소스 | 역할 |
| --- | --- |
| Service | 접근 이름과 Endpoint |
| DestinationRule | Subset 정의와 대상 트래픽 정책 |
| VirtualService | 요청 조건과 목적지 선택 |
| PeerAuthentication | 수신 측 mTLS 정책 |

mTLS(Mutual TLS)는 양쪽 통신 주체를 인증해 경로를 보호한다. 전송 암호화와 애플리케이션 권한은 별개다.

## 4. Sidecar와 Gateway

Namespace에 자동 주입 라벨을 붙이면 새 Pod 생성 요청의 Admission Webhook을 통해 istio-proxy가 추가된다. 기존 Pod는 자동으로 변경되지 않는다. 재생성 전 서비스 영향도를 고려한다.

![외부 요청이 Gateway와 Webapp을 거쳐 Catalog로 이어지는 경로](../../images/kt-cloud-bootcamp-20260803/istio-request-path.svg)

Gateway는 외부 포트와 프로토콜, Host 등을 정의하고 VirtualService는 요청을 내부 목적지로 연결한다. App과 Proxy가 모두 Ready인 것과 실제 응답이 정상인 것은 다른 검증 단계다.

## 5. HTTP 500과 Retry

강사 자료에서는 Catalog가 HTTP 500을 100% 또는 50% 반환하도록 구성하고 반복 요청으로 장애를 관찰했다. Retry는 동일 요청을 다시 시도해 일시적인 실패를 줄일 수 있지만 지속 장애를 해결하지 못한다.

강사 자료는 최대 3회 재시도 설정을 적용한 뒤 같은 경로로 반복 요청해 실패 빈도를 비교하는 흐름이었다. 응답이 200인 비율뿐 아니라 응답 시간도 함께 보면 Retry가 실패를 줄이는 대신 지연을 늘리는지 판단할 수 있다. 모든 요청이 계속 실패한다면 Backend 상태와 VirtualService가 실제 Host에 반영됐는지 먼저 확인한다.

재시도 횟수, 전체 Timeout과 각 시도 Timeout을 함께 제한하고 비멱등 요청의 중복 처리 위험을 고려해야 한다. 장애 중 재시도가 집중되면 정상 자원까지 고갈될 수 있다. HTTP 500·Retry는 개인 환경에서 재현하지 않았다.

## 6. 8월 6일 보강 실습 결과

Istio 1.29.6 demo Profile로 istiod 및 Ingress·Egress Gateway가 모두 1/1 Running이었다. 이전 강사 자료의 verify-install 대신 설치 시 --verify 옵션과 리소스 상태 및 Proxy 연결을 점검했다. 기존 Prometheus·Grafana 환경을 보존하기 위해 Sample Addon은 적용하지 않았다.

다음은 보강 결과를 확인한 명령의 주요 형태다.

~~~bash
kubectl get pod,svc -n istio-system
istioctl version
istioctl proxy-status
kubectl get pod,svc -n istioinaction
~~~

Catalog·Webapp·mesh-curl은 2/2 Running이었고 내부 Catalog·Webapp 요청과 Ingress Gateway 외부 요청에서 HTTP 200을 확인했다. 당시 환경에서 검증한 범위는 설치, Sidecar 연결과 HTTP 통신이며 Canary·Retry·TLS는 별도 학습 범위다.

## 참고자료

- [Istio Traffic Management](https://istio.io/latest/docs/concepts/traffic-management/)
